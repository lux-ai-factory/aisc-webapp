import { useCallback, useEffect, useRef, useState } from "react";
import {
    Box, Button, Card, CardContent, Chip, CircularProgress,
    Icon, IconButton, Stack, Tooltip, Typography,
} from "@mui/material";
import Grid from "@mui/material/Grid2";
import AddIcon from "@mui/icons-material/Add";
import toast from "react-hot-toast";
import { useProject } from "../context/ProjectContext";
import {
    AdapterOption, DataAdapterOption, adaptersFromCatalogue, dataAdaptersFromCatalogue,
    getPluginInputDefinitions, getProject,
} from "../api/api";
import { API_VERSION_PREFIX } from "../config";
import { AIComponent, AIComponentType, Plugin, PluginInputDefinition, isReferenceComponent } from "../models/models";
import { ComponentUsage, componentUsage } from "../lib/componentCompat";
import AppDialog from "./AppDialog";
import ComponentEditorDialog from "./ComponentEditorDialog";
import "../styles/common.css";

export { DataShapeFeaturesEditor } from "./ComponentEditorDialog";
export type { FeatureDraft } from "./ComponentEditorDialog";

const API_URL = import.meta.env.VITE_API_URL + API_VERSION_PREFIX;

function formatBytes(bytes?: number | null): string {
    if (bytes === null || bytes === undefined || bytes <= 0) return "";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let value = bytes;
    let unitIndex = 0;
    while (value >= 1024 && unitIndex < units.length - 1) {
        value /= 1024;
        unitIndex++;
    }
    return `${value.toFixed(value >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

function endpointLabel(component: AIComponent): string {
    if (component.component_type !== "endpoint") return component.component_type;
    if (component.preset === "llm") return "LLM";
    if (component.preset === "agent") return "Agent";
    if (component.preset === "model-api") return "Model API";
    if (component.protocol === "rest") return "REST";
    return "Custom";
}

/** Which installed plugins can use a component (ADR 0009): a compact list of the
 *  compatible plugin names. Client-side from the adapter catalogue + the plugin
 *  input definitions. */
function UsableBy({ usage }: { usage: ComponentUsage[] }) {
    return (
        <Box sx={{ mt: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", fontWeight: 600 }}>
                Usable by
            </Typography>
            {usage.length === 0 ? (
                <Typography variant="caption" color="text.secondary">
                    No installed plugin can use this component yet.
                </Typography>
            ) : (
                <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap", gap: 0.5, mt: 0.25 }}>
                    {usage.map((u) => (
                        <Chip key={u.plugin.pid} label={u.plugin.display_name || u.plugin.name} size="small" color="primary" variant="outlined" />
                    ))}
                </Stack>
            )}
        </Box>
    );
}

export default function AISystemSettings({
    presentation = 'app',
    refreshToken,
    onChanged,
}: {
    presentation?: 'app' | 'assessment';
    /** Increment/change to refetch the system component list. */
    refreshToken?: string | number;
    /** Fires after this editor creates, uploads, edits or deletes a component. */
    onChanged?: () => void;
} = {}) {
    const { projectUUID, fileUploadingPids } = useProject();
    const assessmentPresentation = presentation === 'assessment';
    const [systemInfo, setSystemInfo] = useState<{ pid: string; name: string } | null>(null);
    const [components, setComponents] = useState<AIComponent[]>([]);
    const [loading, setLoading] = useState(true);
    const [open, setOpen] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
    const [pendingDelete, setPendingDelete] = useState<AIComponent | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [editTarget, setEditTarget] = useState<AIComponent | null>(null);
    const [adapters, setAdapters] = useState<AdapterOption[]>([]);
    const [dataAdapters, setDataAdapters] = useState<DataAdapterOption[]>([]);
    const [pluginSlots, setPluginSlots] = useState<{ plugin: Plugin; defs: PluginInputDefinition[] }[]>([]);

    const datasetComponents = components.filter(c => c.component_type === "dataset");

    const fetchData = useCallback(async () => {
        if (!projectUUID) return;
        const res = await fetch(`${API_URL}/projects/${projectUUID}/aisystem`);
        if (res.ok) {
            const data = await res.json();
            setSystemInfo({ pid: data.pid, name: data.name });
            setComponents(data.components ?? []);
        }
    }, [projectUUID]);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            await fetchData();
        } finally {
            setLoading(false);
        }
    }, [fetchData]);

    // Silent background refresh: only shows the spinner on the first load so
    // that upload progress/cards are not replaced by a loading placeholder.
    const refresh = useCallback(() => {
        fetchData().catch(() => { /* keep current data on failure */ });
    }, [fetchData]);

    useEffect(() => { load(); }, [load]);

    const lastRefreshToken = useRef(refreshToken);
    useEffect(() => {
        if (lastRefreshToken.current === refreshToken) return;
        lastRefreshToken.current = refreshToken;
        refresh();
    }, [refreshToken, refresh]);

    const handleChanged = useCallback(() => {
        refresh();
        onChanged?.();
    }, [refresh, onChanged]);

    // The adapter catalogue (ADR 0009/0010): needed by the "usable by" chips and
    // passed through to the shared component editor.
    useEffect(() => {
        fetch(`${API_URL}/adapters`)
            .then((res) => (res.ok ? res.json() : null))
            .then((body) => {
                if (!body) return;
                setAdapters(adaptersFromCatalogue(body));
                setDataAdapters(dataAdaptersFromCatalogue(body));
            })
            .catch(() => { /* the dropdown simply stays empty */ });
    }, []);

    // The project's installed plugins and their input slots (ADR 0009), for the
    // component card's "usable by". A plugin whose definitions cannot be loaded
    // simply contributes nothing.
    useEffect(() => {
        if (!projectUUID) return;
        let cancelled = false;
        (async () => {
            try {
                const project = await getProject(projectUUID);
                const plugins = (project?.plugins ?? []).filter((p) => p.enabled !== false);
                const entries = await Promise.all(plugins.map(async (plugin) => {
                    try {
                        return { plugin, defs: await getPluginInputDefinitions(plugin.pid) };
                    } catch {
                        return { plugin, defs: [] as PluginInputDefinition[] };
                    }
                }));
                if (!cancelled) setPluginSlots(entries);
            } catch {
                if (!cancelled) setPluginSlots([]);
            }
        })();
        return () => { cancelled = true; };
    }, [projectUUID]);

    const remove = async () => {
        if (!pendingDelete) return;
        setDeleting(true);
        try {
            const res = await fetch(`${API_URL}/components/${pendingDelete.pid}`, { method: "DELETE" });
            if (!res.ok) {
                toast.error(`Could not delete \`${pendingDelete.name}\``, { position: 'bottom-right' });
                return;
            }
            setPendingDelete(null);
            toast.success(`Component \`${pendingDelete.name}\` deleted`, { position: 'bottom-right' });
            handleChanged();
        } finally {
            setDeleting(false);
        }
    };

    if (loading) return <CircularProgress />;

    const componentMetadata = (c: AIComponent) => {
        const json = (c.json_value ?? {}) as Record<string, unknown>;
        switch (c.component_type) {
            case "model": case "dataset":
                if (c.source && c.source !== "upload") {
                    const cfg = (c.source_config ?? {}) as Record<string, unknown>;
                    return `${c.source}: ${String(cfg.url ?? cfg.repo_id ?? "(none)")}${c.format ? ` · ${c.format}` : ""}`;
                }
                if (c.data) return `file: ${c.data}`;
                if (json.repo_id) return `Hugging Face: ${String(json.repo_id)}`;
                if (json.url) return `URL: ${String(json.url)}`;
                return "no file";
            case "endpoint":
                return `${c.url || "no endpoint"} · ${c.adapter || "no adapter"}${c.has_secret ? " · key set" : " · no key"}`;
            case "datashape": {
                const features = (json.features as unknown[]) ?? [];
                return c.source_dataset_pid ? `${features.length} features from dataset` : "no source dataset";
            }
            default:
                return c.component_type;
        }
    };

    const componentTypeColor: Record<AIComponentType, { bg: string; fg: string }> = {
        dataset: { bg: "#bbdefb", fg: "#0d47a1" },
        model: { bg: "#f3e5f5", fg: "#7b1fa2" },
        endpoint: { bg: "#c8e6c9", fg: "#1b5e20" },
        datashape: { bg: "#ffe0b2", fg: "#e65100" },
    };

    const handleCardDownload = async (c: AIComponent) => {
        if (c.component_type === "datashape") {
            const blob = new Blob([JSON.stringify(c.json_value ?? {}, null, 2)], { type: "application/json" });
            const url = window.URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = `${c.name}.json`;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            window.URL.revokeObjectURL(url);
            return;
        }
        try {
            const response = await fetch(`${API_URL}/components/${c.pid}/data`);
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = c.name;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            window.URL.revokeObjectURL(url);
        } catch {
            toast.error('Download failed', { position: 'bottom-right' });
        }
    };

    return (
        <Box>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mt: 6, mb: 1 }}>
                <Box>
                    <Typography component="h3" variant="h5" gutterBottom sx={{ mb: 0 }}>{assessmentPresentation ? 'System and components' : 'AI System'}</Typography>
                    <Typography variant="body1" sx={{ mt: 1 }}>
                        The assessed AI product/system and its components.
                    </Typography>
                </Box>
                <Button variant={assessmentPresentation ? "outlined" : "contained"} startIcon={<AddIcon />} onClick={() => setOpen(true)} className={assessmentPresentation ? undefined : "gradient-btn"}>Add component</Button>
            </Box>

            {!assessmentPresentation && (
                <Card variant="outlined" className="gradient-card" sx={{ mb: 2 }}>
                    <CardContent>
                        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
                            <Typography fontWeight={700}>{systemInfo?.name || "AI System"}</Typography>
                            {systemInfo && <Chip size="small" label={`id: ${systemInfo.pid}`} variant="outlined" />}
                        </Stack>
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
                            Components drive what can be assessed in this project.
                        </Typography>
                    </CardContent>
                </Card>
            )}

            {components.length === 0 ? (
                <Typography color="text.secondary">{assessmentPresentation ? 'No components yet. Declare them from the AI card in step 1 (Qualify).' : 'No components yet. Add one to get started.'}</Typography>
            ) : (
                <Grid container spacing={2}>
                    {components.map((c) => {
                        const uploaded = Boolean(c.data);
                        const uploading = fileUploadingPids.has(c.pid);
                        const isFileComponent = c.component_type === "model" || c.component_type === "dataset";
                        const reference = isReferenceComponent(c);
                        const progress = uploadProgress[c.pid];
                        return (
                            <Grid key={c.pid} size={{ xs: 12, md: 6, lg: 4 }}>
                                <Card variant="outlined" className="gradient-card" sx={{ height: "100%" }}>
                                    <CardContent sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
                                        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ gap: 1 }}>
                                            <Tooltip title={c.pid} placement="top">
                                                <Typography variant="subtitle1" fontWeight={600} noWrap sx={{ minWidth: 0, flex: 1 }}>
                                                    {c.name}
                                                </Typography>
                                            </Tooltip>
                                            <Stack direction="row" sx={{ alignItems: "center", gap: 0.5, flexShrink: 0 }}>
                                                {(uploaded || c.component_type === "datashape") && (
                                                    <Tooltip title="Download file" placement="top">
                                                        <IconButton size="small" color="primary" aria-label={`Download ${c.name}`} onClick={() => handleCardDownload(c)}>
                                                            <Icon fontSize="small">download</Icon>
                                                        </IconButton>
                                                    </Tooltip>
                                                )}
                                                <IconButton size="small" aria-label={`Edit ${c.name}`} onClick={() => setEditTarget(c)}><Icon fontSize="small">edit</Icon></IconButton>
                                                <IconButton size="small" color="error" aria-label={`Delete ${c.name}`} onClick={() => setPendingDelete(c)}><Icon fontSize="small">delete</Icon></IconButton>
                                            </Stack>
                                        </Stack>

                                        <Typography variant="body2" color="text.secondary" sx={{ mt: "auto", pt: 2 }}>
                                            {componentMetadata(c)}
                                        </Typography>

                                        <Stack direction="row" spacing={0.5} sx={{ mt: 1, flexWrap: "wrap", alignItems: "center" }}>
                                            <Chip
                                                label={endpointLabel(c)}
                                                size="small"
                                                variant="filled"
                                                sx={{ height: 22, fontWeight: 600, bgcolor: componentTypeColor[c.component_type].bg, color: componentTypeColor[c.component_type].fg }}
                                            />
                                            {isFileComponent && (
                                                <Chip
                                                    label={reference ? 'Reference' : uploading ? 'Uploading' : uploaded ? 'Uploaded' : 'Not uploaded'}
                                                    size="small"
                                                    color={reference ? 'info' : uploading ? 'warning' : uploaded ? 'success' : 'default'}
                                                    variant={reference || uploaded || uploading ? 'filled' : 'outlined'}
                                                    sx={{ height: 22, fontWeight: 600 }}
                                                />
                                            )}
                                            {uploaded && c.file_size != null && (
                                                <Chip label={formatBytes(c.file_size)} size="small" variant="filled" sx={{ height: 22, fontWeight: 500, bgcolor: "#fff9c4" }} />
                                            )}
                                            {c.component_type === "datashape" && c.source_dataset_pid && (
                                                <Chip
                                                    label={`source: ${datasetComponents.find(d => d.pid === c.source_dataset_pid)?.name ?? c.source_dataset_pid}`}
                                                    size="small"
                                                    variant="filled"
                                                    sx={{ height: 22, fontWeight: 500, bgcolor: "grey.300", color: "text.secondary" }}
                                                />
                                            )}
                                            {isFileComponent && uploading && (
                                                <CircularProgress variant="determinate" value={progress ?? 0} size={20} />
                                            )}
                                        </Stack>
                                        <UsableBy usage={componentUsage(c, pluginSlots, adapters, dataAdapters)} />
                                    </CardContent>
                                </Card>
                            </Grid>
                        );
                    })}
                </Grid>
            )}

            <ComponentEditorDialog
                open={open}
                mode="create"
                projectPid={projectUUID ?? ""}
                components={components}
                onClose={() => setOpen(false)}
                onChanged={handleChanged}
                onUploadProgress={(componentPid, percent) =>
                    setUploadProgress(prev => ({ ...prev, [componentPid]: percent }))
                }
            />

            <ComponentEditorDialog
                open={editTarget !== null}
                mode="edit"
                projectPid={projectUUID ?? ""}
                components={components}
                editTarget={editTarget}
                onClose={() => setEditTarget(null)}
                onChanged={handleChanged}
                onUploadProgress={(componentPid, percent) =>
                    setUploadProgress(prev => ({ ...prev, [componentPid]: percent }))
                }
            />

            {/* Delete confirmation */}
            <AppDialog
                open={pendingDelete !== null}
                onClose={() => setPendingDelete(null)}
                maxWidth="xs"
                fullWidth
                title="Delete component"
                actions={
                    <>
                        <Button onClick={() => setPendingDelete(null)} variant="outlined" disabled={deleting}>
                            Cancel
                        </Button>
                        <Button variant="contained" color="error" disabled={deleting} onClick={() => void remove()}>
                            {deleting ? "Deleting..." : "Delete"}
                        </Button>
                    </>
                }
            >
                <Typography>
                    Delete "{pendingDelete?.name}"? This cannot be undone.
                </Typography>
            </AppDialog>
        </Box>
    );
}
