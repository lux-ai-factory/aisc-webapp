import { useCallback, useEffect, useRef, useState } from "react";
import {
    Box, Button, Card, CardContent, Chip, CircularProgress,
    Divider, Icon, IconButton, List,
    MenuItem, Stack, TextField, Tooltip, Typography,
} from "@mui/material";
import Grid from "@mui/material/Grid2";
import AddIcon from "@mui/icons-material/Add";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import LinkIcon from "@mui/icons-material/Link";
import validator from "@rjsf/validator-ajv8";
import type { IChangeEvent } from "@rjsf/core";
import toast from "react-hot-toast";
import { useProject } from "../context/ProjectContext";
import {
    AdapterOption, adaptersFromCatalogue, createProjectConfig,
    deriveFeaturesFromDataset, getProjectConfigs, getProjectModelsStatus, pollModelListing,
    type ModelListingResponse,
} from "../api/api";
import keycloak from "../auth/keycloak";
import { API_VERSION_PREFIX } from "../config";
import { AIComponent, AIComponentType, ProjectConfig, isReferenceComponent } from "../models/models";
import AppDialog from "./AppDialog";
import Form from "./plugin/CustomFormTemplates";
import "../styles/common.css";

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

async function uploadWithProgress(url: string, formData: FormData, onProgress: (percent: number) => void): Promise<void> {
    if (keycloak.authenticated) {
        try {
            await keycloak.updateToken(30);
        } catch {
            keycloak.authenticated = false;
        }
    }
    const bearer = keycloak.authenticated && keycloak.token ? `Bearer ${keycloak.token}` : "";
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", url, true);
        if (bearer) {
            xhr.setRequestHeader("Authorization", bearer);
        }
        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
                onProgress(Math.round((e.loaded / e.total) * 100));
            }
        };
        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                resolve();
            } else {
                reject(new Error(`Upload failed (HTTP ${xhr.status})`));
            }
        };
        xhr.onerror = () => reject(new Error("Upload network error"));
        xhr.send(formData);
    });
}

type ComponentKind =
    | "model" | "dataset" | "datashape" | "resource"
    | "llm" | "agent" | "model-api" | "endpoint";

const COMPONENT_TYPES: { value: ComponentKind; label: string }[] = [
    { value: "model", label: "Model (file or reference)" },
    { value: "dataset", label: "Dataset (file upload)" },
    { value: "datashape", label: "DataShape (from dataset)" },
    { value: "resource", label: "Resource (generic reference)" },
    { value: "llm", label: "LLM (OpenAI-compatible)" },
    { value: "agent", label: "Agent (A2A)" },
    { value: "model-api", label: "Model API (OIP)" },
    { value: "endpoint", label: "Custom endpoint" },
];

/** A task-shaped preset (ADR 0009 D-10); "Custom" is the advanced payload. */
const PRESET_OF: Partial<Record<ComponentKind, string>> = {
    llm: "llm", agent: "agent", "model-api": "model-api",
};
const ENDPOINT_KINDS: ComponentKind[] = ["llm", "agent", "model-api", "endpoint"];

interface EndpointDraft {
    url: string;
    secret: string;
    /** A stored project secret's key; when set the typed key is ignored. */
    secretKey: string;
    model: string;
    /** The model is typed rather than picked from the listed models. */
    modelCustom: boolean;
    protocol: string;
    adapter: string;
    /** The selected adapter's config, shaped by its `config_schema`. */
    adapterConfig: Record<string, unknown>;
}

const EMPTY_ENDPOINT: EndpointDraft = {
    url: "", secret: "", secretKey: "", model: "", modelCustom: false,
    protocol: "rest", adapter: "", adapterConfig: {},
};

interface ModelListing {
    models: string[];
    error: string | null;
    loading: boolean;
    loaded: boolean;
    /** The worker is preparing the adapter (a cold build); the UI polls. */
    warming: boolean;
}

const EMPTY_MODEL_LISTING: ModelListing = {
    models: [], error: null, loading: false, loaded: false, warming: false,
};

/** A project-secret key derived from the component name. */
function secretKeyFor(name: string): string {
    let key = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    if (!key) return "";
    if (/^[0-9]/.test(key)) key = `secret_${key}`;
    return key;
}

/** The secret part shared by every endpoint kind (ADR 0009).
 *
 * A stored secret is referenced by key; a typed key is stored on the component.
 * The top-level `secret` is what the backend's secret store reads, while
 * `fields.secret` keeps the preset form's value. Clearing `secret_key` when a
 * key is typed keeps a shared project secret from being overwritten by the
 * component's own key.
 */
function endpointSecretPayload(draft: EndpointDraft): Record<string, unknown> {
    const payload: Record<string, unknown> = {};
    if (draft.secretKey) payload.secret_key = draft.secretKey;
    else if (draft.secret) payload.secret_key = "";
    if (draft.secret) payload.secret = draft.secret;
    return payload;
}

function endpointPayload(kind: ComponentKind, draft: EndpointDraft): Record<string, unknown> {
    const secret = endpointSecretPayload(draft);
    if (kind === "llm" || kind === "agent" || kind === "model-api") {
        const fields: Record<string, unknown> = { url: draft.url.trim() };
        if (draft.secret) fields.secret = draft.secret;
        if (draft.model.trim()) fields.model = draft.model.trim();
        return { preset: PRESET_OF[kind], fields, ...secret };
    }
    return {
        component_type: "endpoint",
        url: draft.url.trim(),
        protocol: draft.protocol.trim(),
        adapter: draft.adapter.trim(),
        adapter_config: draft.adapterConfig,
        ...secret,
    };
}

/** Where a model component's bytes come from (ADR 0009). A reference (Hugging
 * Face or a download URL) carries a descriptor instead of a stored file. */
type ReferenceSource = "file" | "hf" | "url";

interface ReferenceDraft {
    source: ReferenceSource;
    repoId: string;
    filename: string;
    url: string;
    /** A stored project secret's key, exported to the run as AISC_SECRET_<KEY>. */
    tokenKey: string;
}

const EMPTY_REFERENCE: ReferenceDraft = {
    source: "file", repoId: "", filename: "", url: "", tokenKey: "",
};

/** The create payload for a reference model: no file, a format and a descriptor.
 *
 * The optional token names a project secret (its `key`), which the worker exports
 * to the plugin as ``AISC_SECRET_<KEY>`` — the plugin reads it via
 * ``get_secret(token_env)``.
 */
function referencePayload(draft: ReferenceDraft): Record<string, unknown> {
    const json: Record<string, unknown> = draft.source === "hf"
        ? { repo_id: draft.repoId.trim(), filename: draft.filename.trim() }
        : { url: draft.url.trim() };
    if (draft.tokenKey) json.token_env = draft.tokenKey;
    return {
        component_type: "model",
        format: draft.source === "hf" ? "hf" : "url",
        json_value: json,
        data: "",
    };
}

async function listEndpointModels(
    projectUUID: string,
    url: string,
    secret: string,
    secretKey: string,
    adapter?: string,
    adapterConfig?: Record<string, unknown>,
    refresh = false,
): Promise<ModelListingResponse> {
    const body: Record<string, unknown> = { url };
    if (secret) body.secret = secret;
    else if (secretKey) body.secret_key = secretKey;
    // A chosen adapter resolves the models server-side: a bespoke adapter returns
    // its static models with no key, a standard one discovers them (ADR 0009).
    if (adapter) {
        body.adapter = adapter;
        body.adapter_config = adapterConfig ?? {};
    }
    // An explicit "Refresh models" forces a fresh worker listing; an automatic
    // load takes the backend's cached answer (ADR 0009).
    if (refresh) body.refresh = true;
    const res = await fetch(`${API_URL}/projects/${projectUUID}/components/list-models`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    if (!res.ok && res.status !== 202) {
        const detail = (await res.json().catch(() => null)) as { detail?: string } | null;
        return {
            status: "error",
            models: [],
            error: detail?.detail ?? `Could not list models (HTTP ${res.status})`,
            job_id: null,
        };
    }
    const data = (await res.json()) as Partial<ModelListingResponse>;
    return {
        status: data.status ?? "ready",
        models: data.models ?? [],
        error: data.error ?? null,
        job_id: data.job_id ?? null,
    };
}

function endpointLabel(component: AIComponent): string {
    if (component.component_type !== "endpoint") return component.component_type;
    if (component.preset === "llm") return "LLM";
    if (component.preset === "agent") return "Agent";
    if (component.preset === "model-api") return "Model API";
    if (component.protocol === "rest") return "REST";
    return "Custom";
}

const SEMANTIC_TYPES = ["numeric", "categorical", "datetime", "text", "boolean"];
const ROLES = ["feature", "target", "date", "ignore"];

interface FeatureDraft {
    name: string;
    dtype?: string;
    semantic_type?: string;
    role?: string;
    category_mapping?: Record<string, string>;
    categories?: unknown[];
}

function DataShapeFeaturesEditor({ value, onChange }: {
    value: { features?: FeatureDraft[] } | undefined;
    onChange: (v: { features: FeatureDraft[] }) => void;
}) {
    const features = value?.features ?? [];
    const update = (i: number, patch: Partial<FeatureDraft>) => {
        const next = features.map((f, idx) => idx === i ? { ...f, ...patch } : f);
        onChange({ features: next });
    };
    const updateLabel = (i: number, raw: string, label: string) => {
        const f = features[i];
        const mapping = { ...(f.category_mapping ?? {}) };
        mapping[raw] = label;
        update(i, { category_mapping: mapping });
    };

    if (features.length === 0) {
        return <Typography color="text.secondary">No features extracted yet.</Typography>;
    }

    return (
        <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Extracted features ({features.length})</Typography>
            <List sx={{ maxHeight: 400, overflowY: "auto", border: "1px solid", borderColor: "divider", borderRadius: 1 }}>
                {features.map((f, i) => (
                    <Box key={i} sx={{ p: 1.5, borderBottom: "1px solid", borderColor: "divider" }}>
                        <Stack direction="row" alignItems="center" justifyContent="space-between">
                            <Typography variant="body2" fontWeight={600}>{f.name} <Chip size="small" label={f.dtype ?? ''} /></Typography>
                        </Stack>
                        <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: "wrap" }}>
                            <TextField select size="small" label="Type" value={f.semantic_type ?? "numeric"} sx={{ minWidth: 140 }}
                                onChange={(e) => update(i, { semantic_type: e.target.value })}>
                                {SEMANTIC_TYPES.map(t => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                            </TextField>
                            <TextField select size="small" label="Role" value={f.role ?? "feature"} sx={{ minWidth: 120 }}
                                onChange={(e) => update(i, { role: e.target.value })}>
                                {ROLES.map(r => <MenuItem key={r} value={r}>{r}</MenuItem>)}
                            </TextField>
                        </Stack>
                        {f.semantic_type === "categorical" && (
                            <Box sx={{ mt: 1 }}>
                                <Typography variant="caption" color="text.secondary">Category labels</Typography>
                                {(f.category_mapping ? Object.entries(f.category_mapping) : []).map(([raw, label]) => (
                                    <Stack key={raw} direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
                                        <Typography variant="body2" sx={{ minWidth: 40 }}>{raw}</Typography>
                                        <TextField size="small" value={label} onChange={(e) => updateLabel(i, raw, e.target.value)} fullWidth sx={{ maxWidth: 260 }} />
                                    </Stack>
                                ))}
                            </Box>
                        )}
                    </Box>
                ))}
            </List>
        </Box>
    );
}

function EndpointFields({ kind, draft, onChange, adapters, secretSet, componentName, secrets, onSaveSecret, savingSecret, models, modelsLoading, modelsError, modelsLoaded, modelsWarming, onRefreshModels }: {
    kind: ComponentKind;
    draft: EndpointDraft;
    onChange: (patch: Partial<EndpointDraft>) => void;
    adapters: AdapterOption[];
    secretSet?: boolean;
    componentName?: string;
    secrets?: ProjectConfig[];
    onSaveSecret?: () => void;
    savingSecret?: boolean;
    models?: string[];
    modelsLoading?: boolean;
    modelsError?: string | null;
    modelsLoaded?: boolean;
    modelsWarming?: boolean;
    onRefreshModels?: (force?: boolean) => void;
}) {
    const isCustom = kind === "endpoint";
    const isLlm = kind === "llm";
    const showModel = kind === "llm" || kind === "model-api";
    const secretRows = secrets ?? [];
    const listedModels = models ?? [];
    const hasKey = Boolean(draft.secret.trim() || draft.secretKey);
    // A custom adapter may declare its models in code and need no key, so it can
    // list as soon as a URL and an adapter are chosen (ADR 0009).
    const canList = Boolean(draft.url.trim() && (hasKey || (isCustom && draft.adapter.trim())));
    const knownSecret = Boolean(draft.secretKey) && !secretRows.some((s) => s.key === draft.secretKey);
    // The selected adapter's `config_schema` drives the config form (ADR 0009).
    const configSchema = (adapters.find(a => a.id === draft.adapter)?.config_schema ?? {}) as Record<string, unknown>;
    const configProperties = (configSchema.properties ?? {}) as Record<string, unknown>;
    // The model lives in the adapter config when it declares a `model` field;
    // otherwise it is the free-text draft value (not submitted for custom).
    const hasModelConfig = Boolean(configProperties.model);
    // A custom adapter that declares `model` gets the dedicated "Default model"
    // field (with the listing dropdown); the property is then hidden from the
    // generic config form so there is one control for it (ADR 0009).
    const customModelField = isCustom && hasModelConfig;
    const formSchema: Record<string, unknown> = customModelField
        ? {
            ...configSchema,
            properties: Object.fromEntries(
                Object.entries(configProperties).filter(([name]) => name !== "model"),
            ),
            required: ((configSchema.required as string[] | undefined) ?? []).filter(r => r !== "model"),
        }
        : configSchema;
    const hasConfigFields = Object.keys((formSchema.properties ?? {}) as Record<string, unknown>).length > 0;
    const customModelValue = hasModelConfig
        ? String((draft.adapterConfig.model as string | undefined) ?? "")
        : draft.model;
    const setCustomModel = (value: string) => {
        if (hasModelConfig) onChange({ adapterConfig: { ...draft.adapterConfig, model: value } });
        else onChange({ model: value });
    };
    // The "Default model" control, shared by the llm preset and a custom adapter
    // whose config declares `model`: pick a listed model or type one.
    const renderDefaultModel = (
        value: string,
        setValue: (next: string) => void,
        customFlag: boolean,
        setCustomFlag: (next: boolean) => void,
    ) => (
        <Box>
            <Stack direction="row" spacing={1} alignItems="flex-start">
                {listedModels.length > 0 && !modelsError && !customFlag ? (
                    <TextField select label="Default model" value={value}
                        helperText="Optional — pre-selected at Start Evaluation; overridable per run."
                        onChange={(e) => {
                            if (e.target.value === "__custom__") {
                                setValue("");
                                setCustomFlag(true);
                            } else {
                                setValue(e.target.value);
                                setCustomFlag(false);
                            }
                        }}
                        sx={{ flexGrow: 1 }}>
                        {value && !listedModels.includes(value) && (
                            <MenuItem value={value}>{value} (current)</MenuItem>
                        )}
                        {listedModels.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
                        <MenuItem value="__custom__">Other (enter manually)</MenuItem>
                    </TextField>
                ) : (
                    <TextField label="Default model" value={value}
                        helperText="Optional — pre-selected at Start Evaluation; overridable per run."
                        onChange={(e) => setValue(e.target.value)}
                        placeholder="e.g. gpt-4o-mini" sx={{ flexGrow: 1 }} />
                )}
                <Button variant="outlined" onClick={() => onRefreshModels?.(true)}
                    disabled={Boolean(modelsLoading) || !canList}
                    sx={{ whiteSpace: "nowrap", height: 56 }}>
                    {modelsLoading ? <CircularProgress size={18} /> : "Refresh models"}
                </Button>
            </Stack>
            <Typography variant="caption" color={modelsError ? "error" : "text.secondary"}
                sx={{ display: "block", mt: 0.5 }}>
                {modelsWarming
                    ? "Preparing the adapter (first time only)…"
                    : modelsLoading
                        ? "Loading models..."
                        : modelsError
                            ? modelsError
                            : modelsLoaded
                                ? `${listedModels.length} model${listedModels.length === 1 ? "" : "s"} loaded`
                                : "Refresh to load models from the endpoint."}
            </Typography>
        </Box>
    );
    const refreshOnBlur = () => {
        if (canList) onRefreshModels?.();
    };
    return (
        <>
            <TextField label="Endpoint URL" value={draft.url} onChange={(e) => onChange({ url: e.target.value })}
                onBlur={refreshOnBlur}
                placeholder="https://api.openai.com/v1" required
                helperText="Opened from the run's worker, not your browser. Another container → its service name (e.g. http://dev-targets:8090); a service on the host → http://host.docker.internal:<port> (a private/LAN host must be added under Allowed internal hosts)." />
            {/* One secret picker for every endpoint kind: choose a stored
                project secret, or type a new key and save it as one. */}
            <TextField select label="API key" value={draft.secretKey}
                onChange={(e) => onChange({ secretKey: e.target.value, secret: "" })}
                onBlur={refreshOnBlur}>
                <MenuItem value="">Enter a new key</MenuItem>
                {secretRows.map((s) => (
                    <MenuItem key={s.pid} value={s.key}>{s.name || s.key}</MenuItem>
                ))}
                {knownSecret && <MenuItem value={draft.secretKey}>{draft.secretKey} (current)</MenuItem>}
            </TextField>
            {!draft.secretKey && (
                <Stack direction="row" spacing={1} alignItems="flex-start">
                    <TextField label={secretSet ? "API key (leave blank to keep)" : "API key"} type="password" value={draft.secret}
                        onChange={(e) => onChange({ secret: e.target.value })}
                        onBlur={refreshOnBlur} sx={{ flexGrow: 1 }} />
                    <Button variant="outlined" onClick={onSaveSecret}
                        disabled={Boolean(savingSecret) || !(componentName ?? "").trim() || !draft.secret.trim()}
                        sx={{ whiteSpace: "nowrap", height: 56 }}>
                        {savingSecret ? "Saving..." : "Save as project secret"}
                    </Button>
                </Stack>
            )}
            {isLlm ? (
                renderDefaultModel(
                    draft.model,
                    (next) => onChange({ model: next }),
                    draft.modelCustom,
                    (next) => onChange({ modelCustom: next }),
                )
            ) : customModelField ? (
                renderDefaultModel(
                    customModelValue,
                    setCustomModel,
                    draft.modelCustom,
                    (next) => onChange({ modelCustom: next }),
                )
            ) : showModel ? (
                <TextField label="Model" value={draft.model} onChange={(e) => onChange({ model: e.target.value })}
                    placeholder={kind === "model-api" ? "required" : "e.g. gpt-4o-mini"} />
            ) : null}
            {isCustom && (
                <>
                    <Stack direction="row" spacing={2}>
                        <TextField label="Protocol" value={draft.protocol} onChange={(e) => onChange({ protocol: e.target.value })} sx={{ minWidth: 160 }} />
                        <TextField select label="Adapter" value={draft.adapter} onChange={(e) => {
                            // Picking an adapter defaults the target protocol to the
                            // one it speaks (ADR 0009); the field stays editable.
                            const picked = adapters.find(a => a.id === e.target.value);
                            onChange(picked && picked.speaks
                                ? { adapter: e.target.value, protocol: picked.speaks }
                                : { adapter: e.target.value });
                        }} sx={{ flexGrow: 1 }}>
                            <MenuItem value="">default for the protocol</MenuItem>
                            {adapters.map(a => <MenuItem key={a.id} value={a.id}>{a.label} ({a.id})</MenuItem>)}
                        </TextField>
                    </Stack>
                    {hasConfigFields ? (
                        <Form
                            key={draft.adapter}
                            schema={formSchema}
                            validator={validator}
                            formData={draft.adapterConfig}
                            onChange={(e: IChangeEvent) => onChange({ adapterConfig: (e.formData ?? {}) as Record<string, unknown> })}
                        />
                    ) : (
                        <Typography variant="body2" color="text.secondary">
                            This adapter takes no configuration.
                        </Typography>
                    )}
                    {draft.adapter && (
                        <Box>
                            <Stack direction="row" spacing={1} alignItems="flex-start">
                                {listedModels.length > 0 && !modelsError ? (
                                    <TextField select label="Model" value={customModelValue}
                                        onChange={(e) => setCustomModel(e.target.value)} sx={{ flexGrow: 1 }}>
                                        {customModelValue && !listedModels.includes(customModelValue) && (
                                            <MenuItem value={customModelValue}>{customModelValue} (current)</MenuItem>
                                        )}
                                        {listedModels.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
                                    </TextField>
                                ) : (
                                    <TextField label="Model" value={customModelValue}
                                        onChange={(e) => setCustomModel(e.target.value)}
                                        placeholder="e.g. model-name" sx={{ flexGrow: 1 }} />
                                )}
                                <Button variant="outlined" onClick={() => onRefreshModels?.(true)}
                                    disabled={Boolean(modelsLoading) || !canList}
                                    sx={{ whiteSpace: "nowrap", height: 56 }}>
                                    {modelsLoading ? <CircularProgress size={18} /> : "Refresh models"}
                                </Button>
                            </Stack>
                            <Typography variant="caption" color={modelsError ? "error" : "text.secondary"}
                                sx={{ display: "block", mt: 0.5 }}>
                                {modelsWarming
                                    ? "Preparing the adapter (first time only)…"
                                    : modelsLoading
                                        ? "Loading models..."
                                        : modelsError
                                            ? modelsError
                                            : modelsLoaded
                                                ? `${listedModels.length} model${listedModels.length === 1 ? "" : "s"} loaded`
                                                : "Refresh to load models from the endpoint."}
                            </Typography>
                        </Box>
                    )}
                </>
            )}
        </>
    );
}

export default function AISystemSettings() {
    const { projectUUID, fileUploadingPids, addFileUploadingPid, removeFileUploadingPid } = useProject();
    const [systemInfo, setSystemInfo] = useState<{ pid: string; name: string } | null>(null);
    const [components, setComponents] = useState<AIComponent[]>([]);
    const [loading, setLoading] = useState(true);
    const [open, setOpen] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});

    // add-dialog state
    const [name, setName] = useState("");
    const [type, setType] = useState<ComponentKind>("model");
    const [file, setFile] = useState<File | undefined>();
    const [addEndpoint, setAddEndpoint] = useState<EndpointDraft>(EMPTY_ENDPOINT);
    const [addReference, setAddReference] = useState<ReferenceDraft>(EMPTY_REFERENCE);
    const [addModels, setAddModels] = useState<ModelListing>(EMPTY_MODEL_LISTING);
    const [secrets, setSecrets] = useState<ProjectConfig[]>([]);
    const [savingSecret, setSavingSecret] = useState(false);
    const [adapters, setAdapters] = useState<AdapterOption[]>([]);
    const [addResourceValue, setAddResourceValue] = useState("");
    const [sourceDatasetPid, setSourceDatasetPid] = useState("");
    const [addJsonValue, setAddJsonValue] = useState<{ features?: FeatureDraft[] }>({});
    const [addDeriving, setAddDeriving] = useState(false);
    const [addDeriveError, setAddDeriveError] = useState<string | null>(null);
    const [addImported, setAddImported] = useState(false);
    const [saving, setSaving] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const datashapeFileInputRef = useRef<HTMLInputElement>(null);

    // delete confirmation
    const [pendingDelete, setPendingDelete] = useState<AIComponent | null>(null);
    const [deleting, setDeleting] = useState(false);

    // edit-dialog state
    const [editTarget, setEditTarget] = useState<AIComponent | null>(null);
    const [editName, setEditName] = useState("");
    const [editFile, setEditFile] = useState<File | undefined>();
    const [editEndpoint, setEditEndpoint] = useState<EndpointDraft>(EMPTY_ENDPOINT);
    const [editModels, setEditModels] = useState<ModelListing>(EMPTY_MODEL_LISTING);
    const [editSecretSet, setEditSecretSet] = useState(false);
    const [editResourceValue, setEditResourceValue] = useState("");
    const [editSourceDatasetPid, setEditSourceDatasetPid] = useState("");
    const [editJsonValue, setEditJsonValue] = useState<{ features?: FeatureDraft[] }>({});
    const [editSaving, setEditSaving] = useState(false);
    const editFileInputRef = useRef<HTMLInputElement>(null);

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

    const loadSecrets = useCallback(async (): Promise<ProjectConfig[]> => {
        if (!projectUUID) return [];
        const all = await getProjectConfigs(projectUUID);
        const rows = all.filter((config) => config.category === "secrets");
        setSecrets(rows);
        return rows;
    }, [projectUUID]);

    // The secret picker needs the project's stored secrets whenever a dialog is
    // open. A failed load leaves the picker empty but the typed-key path works.
    useEffect(() => {
        if (!projectUUID || (!open && !editTarget)) return;
        let cancelled = false;
        loadSecrets().catch(() => { if (!cancelled) setSecrets([]); });
        return () => { cancelled = true; };
    }, [projectUUID, open, editTarget, loadSecrets]);

    // The adapter catalogue for the "Custom endpoint" form (ADR 0009).
    useEffect(() => {
        fetch(`${API_URL}/adapters`)
            .then((res) => (res.ok ? res.json() : null))
            .then((body) => { if (body) setAdapters(adaptersFromCatalogue(body)); })
            .catch(() => { /* the dropdown simply stays empty */ });
    }, []);

    // When a source dataset is picked in the add-dialog (datashape), derive the
    // data shape and let the user inspect/edit it BEFORE creating the component.
    useEffect(() => {
        if (addImported) return;
        if (type !== "datashape" || !sourceDatasetPid || !projectUUID) {
            setAddJsonValue({});
            setAddDeriveError(null);
            setAddDeriving(false);
            return;
        }
        let cancelled = false;
        setAddDeriving(true);
        setAddDeriveError(null);
        deriveFeaturesFromDataset(projectUUID, sourceDatasetPid)
            .then((res) => {
                if (cancelled) return;
                setAddJsonValue({ features: (res.features ?? []) as FeatureDraft[] });
            })
            .catch(() => {
                if (cancelled) return;
                setAddDeriveError("Could not derive the data shape from this dataset.");
            })
            .finally(() => {
                if (!cancelled) setAddDeriving(false);
            });
        return () => { cancelled = true; };
    }, [type, sourceDatasetPid, projectUUID, addImported]);

    const refreshModels = useCallback(async (
        draft: EndpointDraft,
        setListing: (next: ModelListing | ((prev: ModelListing) => ModelListing)) => void,
        force = false,
    ) => {
        const url = draft.url.trim();
        const secret = draft.secret.trim();
        const secretKey = draft.secretKey;
        const adapter = draft.adapter.trim();
        // A static-model adapter lists without a key; a standard one needs one.
        if (!projectUUID || !url || (!secret && !secretKey && !adapter)) return;
        setListing({ models: [], error: null, loading: true, loaded: false, warming: false });
        try {
            const first = await listEndpointModels(
                projectUUID, url, secret, secretKey, adapter, draft.adapterConfig, force,
            );
            // A cold worker build returns a warming handle; poll until ready.
            const result = first.status === "warming" && first.job_id
                ? await pollModelListing(
                    () => getProjectModelsStatus(projectUUID, first.job_id as string),
                    () => setListing((prev) => ({ ...prev, warming: true })),
                )
                : first;
            setListing({
                models: result.models, error: result.error, loading: false, loaded: true, warming: false,
            });
        } catch (error) {
            setListing({
                models: [],
                error: error instanceof Error ? error.message : "Could not list models",
                loading: false,
                loaded: true,
                warming: false,
            });
        }
    }, [projectUUID]);

    const refreshAddModels = useCallback((force?: boolean) => {
        void refreshModels(addEndpoint, setAddModels, force);
    }, [refreshModels, addEndpoint]);

    const refreshEditModels = useCallback((force?: boolean) => {
        void refreshModels(editEndpoint, setEditModels, force);
    }, [refreshModels, editEndpoint]);

    const saveSecret = async (
        componentName: string,
        draft: EndpointDraft,
        setDraft: (update: (prev: EndpointDraft) => EndpointDraft) => void,
    ) => {
        const key = secretKeyFor(componentName);
        if (!projectUUID || !componentName.trim() || !key || !draft.secret.trim()) return;
        setSavingSecret(true);
        try {
            const created = await createProjectConfig(projectUUID, {
                category: "secrets",
                name: componentName.trim(),
                key,
                value: draft.secret,
            });
            await loadSecrets();
            setDraft((prev) => ({ ...prev, secretKey: created.key || key, secret: "" }));
            toast.success(`Saved as project secret "${created.name || componentName.trim()}"`, { position: "bottom-right" });
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not save the project secret", { position: "bottom-right" });
        } finally {
            setSavingSecret(false);
        }
    };

    const saveAddSecret = () => {
        void saveSecret(name, addEndpoint, setAddEndpoint);
    };

    const saveEditSecret = () => {
        void saveSecret(editName, editEndpoint, setEditEndpoint);
    };

    const openDialog = async () => {
        setName("");
        setType("model");
        setFile(undefined);
        setAddEndpoint(EMPTY_ENDPOINT);
        setAddReference(EMPTY_REFERENCE);
        setAddModels(EMPTY_MODEL_LISTING);
        setAddResourceValue("");
        setSourceDatasetPid("");
        setAddJsonValue({});
        setAddDeriveError(null);
        setAddDeriving(false);
        setAddImported(false);
        setOpen(true);
    };

    const handleDatashapeImport = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const text = String(reader.result ?? "");
                const parsed = JSON.parse(text);
                const features = Array.isArray((parsed as { features?: unknown })?.features) ? (parsed as { features: unknown[] }).features : Array.isArray(parsed) ? parsed : null;
                if (!features) throw new Error("Missing features array");
                setAddJsonValue({ features: features as FeatureDraft[] });
                setAddDeriveError(null);
                setAddImported(true);
                toast.success("Datashape imported", { position: 'bottom-right' });
            } catch {
                toast.error("Invalid datashape JSON", { position: 'bottom-right' });
            } finally {
                e.target.value = "";
            }
        };
        reader.readAsText(file);
    };

    const addComponent = async () => {
        if (!projectUUID || name.trim().length < 1) return;
        const isEndpoint = ENDPOINT_KINDS.includes(type);
        const isReferenceModel = type === "model" && addReference.source !== "file";
        const needsFile = type === "dataset" || (type === "model" && addReference.source === "file");
        if (isEndpoint && !addEndpoint.url.trim()) return;
        if (type === "resource" && !addResourceValue.trim()) return;
        if (type === "datashape" && !sourceDatasetPid) return;
        if (needsFile && !file) return;
        if (type === "model" && addReference.source === "hf"
            && !(addReference.repoId.trim() && addReference.filename.trim())) return;
        if (type === "model" && addReference.source === "url" && !addReference.url.trim()) return;
        setSaving(true);
        try {
            let payload: Record<string, unknown> = { name: name.trim() };
            if (isEndpoint) {
                payload = { ...payload, ...endpointPayload(type, addEndpoint) };
            } else if (isReferenceModel) {
                payload = { ...payload, ...referencePayload(addReference) };
            } else {
                payload.component_type = type;
                if (type === "resource") {
                    payload.json_value = { value: addResourceValue.trim() };
                }
                if (type === "datashape") {
                    payload.source_dataset_pid = sourceDatasetPid;
                    payload.json_value = { features: addJsonValue.features ?? [] };
                }
            }
            const res = await fetch(`${API_URL}/projects/${projectUUID}/components`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            if (!res.ok) {
                const body = (await res.json().catch(() => null)) as { detail?: string } | null;
                toast.error(body?.detail ?? "Could not add the component", { position: "bottom-right" });
                return;
            }
            const created = await res.json();
            // Close the dialog immediately so the UI is not blocked while the
            // file uploads in the background.
            setOpen(false);
            refresh();
            if (needsFile && file) {
                const formData = new FormData();
                formData.append("file", file);
                addFileUploadingPid(created.pid);
                setUploadProgress(prev => ({ ...prev, [created.pid]: 0 }));
                uploadWithProgress(
                    `${API_URL}/components/${created.pid}/data`,
                    formData,
                    (percent) => setUploadProgress(prev => ({ ...prev, [created.pid]: percent })),
                ).then(() => {
                    removeFileUploadingPid(created.pid);
                    refresh();
                    toast.success(`Component \`${created.name}\` uploaded`, { position: 'bottom-right' });
                }).catch(() => {
                    removeFileUploadingPid(created.pid);
                    toast.error(`Failed to upload \`${created.name}\``, { position: 'bottom-right' });
                });
            }
        } finally {
            setSaving(false);
        }
    };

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
            refresh();
        } finally {
            setDeleting(false);
        }
    };

    const startEdit = (c: AIComponent) => {
        setEditTarget(c);
        setEditName(c.name);
        setEditFile(undefined);
        setEditSecretSet(Boolean(c.has_secret));
        setEditEndpoint({
            url: c.url ?? "",
            secret: "",
            secretKey: c.secret_key ?? "",
            model: String((c.adapter_config ?? {}).model ?? ""),
            modelCustom: false,
            protocol: c.protocol || "rest",
            adapter: c.adapter ?? "",
            adapterConfig: (c.adapter_config ?? {}) as Record<string, unknown>,
        });
        setEditModels(EMPTY_MODEL_LISTING);
        setEditResourceValue(
            typeof (c.json_value ?? {}).value === "string"
                ? String((c.json_value as Record<string, unknown>).value)
                : "",
        );
        setEditSourceDatasetPid(c.source_dataset_pid ?? "");
        setEditJsonValue((c.json_value as { features?: FeatureDraft[] }) ?? {});
    };

    const saveEdit = async () => {
        if (!editTarget || editName.trim().length < 1) return;
        if (editTarget.component_type === "datashape" && !editSourceDatasetPid) return;
        setEditSaving(true);
        try {
            let payload: Record<string, unknown> = { name: editName.trim() };
            if (editTarget.component_type === "endpoint") {
                const kind = (editTarget.preset || "endpoint") as ComponentKind;
                payload = { ...payload, ...endpointPayload(kind, editEndpoint) };
            } else if (editTarget.component_type === "resource") {
                payload.json_value = { value: editResourceValue };
            } else if (editTarget.component_type === "datashape") {
                payload.source_dataset_pid = editSourceDatasetPid;
                const current = (editTarget.json_value ?? {}) as Record<string, unknown>;
                payload.json_value = { ...current, features: editJsonValue.features ?? [] };
            }
            const res = await fetch(`${API_URL}/components/${editTarget.pid}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            if (!res.ok) {
                const body = (await res.json().catch(() => null)) as { detail?: string } | null;
                toast.error(body?.detail ?? "Could not save the component", { position: "bottom-right" });
                return;
            }
            // Close the edit dialog immediately and stream any replacement
            // file in the background so the UI is not blocked.
            setEditTarget(null);
            if ((editTarget.component_type === "model" || editTarget.component_type === "dataset") && editFile) {
                const formData = new FormData();
                formData.append("file", editFile);
                addFileUploadingPid(editTarget.pid);
                setUploadProgress(prev => ({ ...prev, [editTarget.pid]: 0 }));
                uploadWithProgress(
                    `${API_URL}/components/${editTarget.pid}/data`,
                    formData,
                    (percent) => setUploadProgress(prev => ({ ...prev, [editTarget.pid]: percent })),
                ).then(() => {
                    removeFileUploadingPid(editTarget.pid);
                    refresh();
                    toast.success(`Component \`${editTarget.name}\` updated`, { position: 'bottom-right' });
                }).catch(() => {
                    removeFileUploadingPid(editTarget.pid);
                    toast.error(`Failed to upload \`${editTarget.name}\``, { position: 'bottom-right' });
                });
            } else {
                refresh();
            }
        } finally {
            setEditSaving(false);
        }
    };

    if (loading) return <CircularProgress />;

    const componentMetadata = (c: AIComponent) => {
        const json = (c.json_value ?? {}) as Record<string, unknown>;
        switch (c.component_type) {
            case "model": case "dataset":
                if (c.data) return `file: ${c.data}`;
                if (json.repo_id) return `Hugging Face: ${String(json.repo_id)}`;
                if (json.url) return `URL: ${String(json.url)}`;
                return "no file";
            case "endpoint":
                return `${c.url || "no endpoint"} · ${c.adapter || "no adapter"}${c.has_secret ? " · key set" : " · no key"}`;
            case "resource":
                return json.value ? `value: ${String(json.value)}` : "no value";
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
        resource: { bg: "#b2dfdb", fg: "#004d40" },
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

    const canAdd = name.trim().length > 0
        && !(type === "dataset" && !file)
        && !(type === "model" && addReference.source === "file" && !file)
        && !(type === "model" && addReference.source === "hf"
            && !(addReference.repoId.trim() && addReference.filename.trim()))
        && !(type === "model" && addReference.source === "url" && !addReference.url.trim())
        && !(ENDPOINT_KINDS.includes(type) && !addEndpoint.url.trim())
        && !(type === "resource" && !addResourceValue.trim())
        && !(type === "datashape" && (!sourceDatasetPid || (!addImported && (addDeriving || addDeriveError !== null))));

    return (
        <Box>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mt: 6, mb: 1 }}>
                <Box>
                    <Typography component="h3" variant="h5" gutterBottom sx={{ mb: 0 }}>AI System</Typography>
                    <Typography variant="body1" sx={{ mt: 1 }}>
                        The assessed AI product/system and its components.
                    </Typography>
                </Box>
                <Button variant="contained" startIcon={<AddIcon />} onClick={openDialog} className="gradient-btn">Add component</Button>
            </Box>

            <Card variant="outlined" className="gradient-card" sx={{ mb: 2 }}>
                <CardContent>
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
                        <LinkIcon sx={{ color: "primary.main" }} />
                        <Typography fontWeight={700}>{systemInfo?.name || "AI System"}</Typography>
                        {systemInfo && <Chip size="small" label={`id: ${systemInfo.pid}`} variant="outlined" />}
                    </Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
                        Components drive what can be assessed in this project.
                    </Typography>
                </CardContent>
            </Card>

            {components.length === 0 ? (
                <Typography color="text.secondary">No components yet. Add one to get started.</Typography>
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
                                                <IconButton size="small" aria-label={`Edit ${c.name}`} onClick={() => startEdit(c)}><Icon fontSize="small">edit</Icon></IconButton>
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
                                    </CardContent>
                                </Card>
                            </Grid>
                        );
                    })}
                </Grid>
            )}

            {/* Add dialog */}
            <AppDialog
                open={open}
                onClose={() => setOpen(false)}
                maxWidth="md"
                fullWidth
                title="Add component"
                actions={
                    <>
                        <Button onClick={() => setOpen(false)}>Cancel</Button>
                        <Button variant="contained" className="gradient-btn" onClick={addComponent} disabled={saving || !canAdd}>
                            {saving ? "Adding..." : "Add"}
                        </Button>
                    </>
                }
            >
                <Stack spacing={2}>
                        <Stack direction="row" spacing={2}>
                            <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus sx={{ flexGrow: 1, minWidth: 0 }} />
                            <TextField select label="Type" value={type} onChange={(e) => setType(e.target.value as ComponentKind)} sx={{ minWidth: 180 }}>
                                {COMPONENT_TYPES.map(t => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
                            </TextField>
                        </Stack>
                        {type === "model" && (
                            <TextField select label="Source" value={addReference.source}
                                onChange={(e) => setAddReference(prev => ({ ...prev, source: e.target.value as ReferenceSource }))}
                                helperText="Upload a file, or point at a Hugging Face repo or a download URL.">
                                <MenuItem value="file">Upload file</MenuItem>
                                <MenuItem value="hf">Hugging Face</MenuItem>
                                <MenuItem value="url">Download URL</MenuItem>
                            </TextField>
                        )}
                        {((type === "model" && addReference.source === "file") || type === "dataset") && (
                            <Button variant="outlined" startIcon={<CloudUploadIcon />} onClick={() => fileInputRef.current?.click()}>
                                {file ? file.name : "Choose file"}
                            </Button>
                        )}
                        {type === "model" && addReference.source === "hf" && (
                            <Stack spacing={2}>
                                <TextField label="Repository id" value={addReference.repoId}
                                    onChange={(e) => setAddReference(prev => ({ ...prev, repoId: e.target.value }))}
                                    placeholder="e.g. onnx-community/model" required />
                                <TextField label="Filename" value={addReference.filename}
                                    onChange={(e) => setAddReference(prev => ({ ...prev, filename: e.target.value }))}
                                    placeholder="e.g. model.onnx" required />
                                <TextField select label="Access token (optional)" value={addReference.tokenKey}
                                    onChange={(e) => setAddReference(prev => ({ ...prev, tokenKey: e.target.value }))}
                                    helperText="A project secret, exported to the run as AISC_SECRET_<KEY>.">
                                    <MenuItem value="">None</MenuItem>
                                    {secrets.map((s) => (
                                        <MenuItem key={s.pid} value={s.key}>{s.name || s.key}</MenuItem>
                                    ))}
                                </TextField>
                            </Stack>
                        )}
                        {type === "model" && addReference.source === "url" && (
                            <Stack spacing={2}>
                                <TextField label="Download URL" value={addReference.url}
                                    onChange={(e) => setAddReference(prev => ({ ...prev, url: e.target.value }))}
                                    placeholder="https://example.com/model.onnx" required />
                                <TextField select label="Access token (optional)" value={addReference.tokenKey}
                                    onChange={(e) => setAddReference(prev => ({ ...prev, tokenKey: e.target.value }))}
                                    helperText="A project secret, exported to the run as AISC_SECRET_<KEY>.">
                                    <MenuItem value="">None</MenuItem>
                                    {secrets.map((s) => (
                                        <MenuItem key={s.pid} value={s.key}>{s.name || s.key}</MenuItem>
                                    ))}
                                </TextField>
                            </Stack>
                        )}
                        {ENDPOINT_KINDS.includes(type) && (
                            <EndpointFields
                                kind={type}
                                draft={addEndpoint}
                                onChange={(patch) => setAddEndpoint(prev => ({ ...prev, ...patch }))}
                                adapters={adapters}
                                componentName={name}
                                secrets={secrets}
                                onSaveSecret={saveAddSecret}
                                savingSecret={savingSecret}
                                models={addModels.models}
                                modelsLoading={addModels.loading}
                                modelsError={addModels.error}
                                modelsLoaded={addModels.loaded}
                                modelsWarming={addModels.warming}
                                onRefreshModels={refreshAddModels}
                            />
                        )}
                        {type === "resource" && (
                            <TextField label="Resource reference" value={addResourceValue} onChange={(e) => setAddResourceValue(e.target.value)}
                                placeholder="e.g. user/hf-model-name" />
                        )}
                        {type === "datashape" && (
                            <>
                                <Stack direction="row" spacing={1} alignItems="flex-start">
                                    <TextField select label="Source dataset" value={sourceDatasetPid} onChange={(e) => { setAddImported(false); setSourceDatasetPid(e.target.value); }} sx={{ flexGrow: 1 }}>
                                        {datasetComponents.map(d => <MenuItem key={d.pid} value={d.pid}>{d.name}</MenuItem>)}
                                    </TextField>
                                    <Button variant="outlined" startIcon={<CloudUploadIcon />} onClick={() => datashapeFileInputRef.current?.click()} sx={{ whiteSpace: "nowrap", height: 56 }}>
                                        <Stack sx={{ alignItems: "center", lineHeight: 1.1 }}>
                                            <span>Import JSON</span>
                                            <Typography component="span" variant="caption" color="text.secondary">optional</Typography>
                                        </Stack>
                                    </Button>
                                </Stack>
                                <Divider />
                                {addDeriving ? (
                                    <Stack direction="row" spacing={1} alignItems="center">
                                        <CircularProgress size={20} />
                                        <Typography color="text.secondary" variant="body2">Deriving data shape...</Typography>
                                    </Stack>
                                ) : addDeriveError ? (
                                    <Typography color="error" variant="body2">{addDeriveError}</Typography>
                                ) : (
                                    <DataShapeFeaturesEditor value={addJsonValue} onChange={setAddJsonValue} />
                                )}
                            </>
                        )}
                        <input ref={fileInputRef} hidden type="file" onChange={(e) => setFile(e.target.files?.[0])} />
                        <input ref={datashapeFileInputRef} hidden type="file" accept=".json,application/json" onChange={handleDatashapeImport} />
                    </Stack>
            </AppDialog>

            {/* Edit dialog */}
            <AppDialog
                open={!!editTarget}
                onClose={() => setEditTarget(null)}
                maxWidth="md"
                fullWidth
                title="Edit component"
                actions={
                    <>
                        <Button onClick={() => setEditTarget(null)}>Cancel</Button>
                        <Button variant="contained" className="gradient-btn" onClick={saveEdit} disabled={editSaving || editName.trim().length < 1 || (editTarget?.component_type === "datashape" && !editSourceDatasetPid)}>
                            {editSaving ? "Saving..." : "Save"}
                        </Button>
                    </>
                }
            >
                    {editTarget && (
                        <Stack spacing={2}>
                            <TextField label="Name" value={editName} onChange={(e) => setEditName(e.target.value)} required />
                            {(editTarget.component_type === "model" || editTarget.component_type === "dataset") && (
                                <Button variant="outlined" startIcon={<CloudUploadIcon />} onClick={() => editFileInputRef.current?.click()}>
                                    {editFile ? editFile.name : (editTarget.data ? "Replace file" : "Choose file")}
                                </Button>
                            )}
                            {editTarget.component_type === "endpoint" && (
                                <EndpointFields
                                    kind={(editTarget.preset || "endpoint") as ComponentKind}
                                    draft={editEndpoint}
                                    onChange={(patch) => setEditEndpoint(prev => ({ ...prev, ...patch }))}
                                    adapters={adapters}
                                    secretSet={editSecretSet}
                                    componentName={editName}
                                    secrets={secrets}
                                    onSaveSecret={saveEditSecret}
                                    savingSecret={savingSecret}
                                    models={editModels.models}
                                    modelsLoading={editModels.loading}
                                    modelsError={editModels.error}
                                    modelsLoaded={editModels.loaded}
                                    modelsWarming={editModels.warming}
                                    onRefreshModels={refreshEditModels}
                                />
                            )}
                            {editTarget.component_type === "resource" && (
                                <TextField label="Resource reference" value={editResourceValue} onChange={(e) => setEditResourceValue(e.target.value)}
                                    placeholder="e.g. user/hf-model-name" />
                            )}
                            {editTarget.component_type === "datashape" && (
                                <>
                                    <TextField select label="Source dataset" value={editSourceDatasetPid} onChange={(e) => setEditSourceDatasetPid(e.target.value)}>
                                        {datasetComponents.map(d => <MenuItem key={d.pid} value={d.pid}>{d.name}</MenuItem>)}
                                    </TextField>
                                    <Divider />
                                    <DataShapeFeaturesEditor value={editJsonValue} onChange={setEditJsonValue} />
                                </>
                            )}
                            <input ref={editFileInputRef} hidden type="file" onChange={(e) => setEditFile(e.target.files?.[0])} />
                        </Stack>
                    )}
            </AppDialog>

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
