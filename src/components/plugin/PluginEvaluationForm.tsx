import { useQuery } from '@tanstack/react-query';
import { AdapterOption, FaceManifest, getAdapters, getPluginInputDefinitions, getProject, getProjectEndpoints, getComponentModels, getComponentModelsStatus, pollModelListing, getFaces, getEvaluationInputsTemplate } from "../../api/api.tsx";
import { Plugin, PluginConfig, PluginInputDefinition, AIComponent, PluginInputValue, componentRoleLabel, effectiveComponentRoles, isReferenceComponent } from "../../models/models.tsx";
import { Box, Button, Icon, IconButton, CircularProgress, FormControl, InputLabel, MenuItem, Select, Stack, TextField, Card, CardContent, Chip, Typography, Tooltip } from "@mui/material";
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CircleOutlinedIcon from '@mui/icons-material/CircleOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useProject } from "../../context/ProjectContext.tsx";
import { useState, useEffect, useRef, useMemo } from "react";
import AppDialog from "../AppDialog";
import PluginConfigPage, { PluginConfigHandle } from "../../pages/PluginsConfig";
import './PluginEvaluationForm.css';

const API_URL = import.meta.env.VITE_API_URL + '/api/v1';

// Which components may fill a slot (ADR 0009), by the one compatibility rule:
// an adapter fits an endpoint component to a slot when the adapter speaks the
// component's protocol (or the component leaves it open) and serves a face the
// slot accepts. For an `llm` slot the face is `openai-chat`, so a bespoke
// `website` endpoint whose `website-chat` adapter serves `openai-chat` fits,
// while a plain `protocol === 'openai-chat'` check would wrongly reject it.
// Kept module-level so the prefill effect can reuse it before the early return.
function endpointFitsSlot(c: AIComponent, accepts: string[], adapters: AdapterOption[]): boolean {
    if (c.component_type !== 'endpoint') return false;
    // A component that names an adapter is judged only by that adapter; one
    // that names none may be served by any installed endpoint adapter.
    const pool = c.adapter ? adapters.filter(a => a.id === c.adapter) : adapters;
    return pool.some(a =>
        a.serves.some(s => accepts.includes(s)) &&
        (!c.protocol || c.protocol === a.speaks),
    );
}

// A model/dataset component that points at a source (a Hugging Face repo or a
// download URL) instead of carrying an uploaded file: see `isReferenceComponent`.


function matchesSlot(def: PluginInputDefinition, c: AIComponent, adapters: AdapterOption[]): boolean {
    // Role fit (ADR 0024): every role the slot requires must be present on the
    // component; empty/omitted required roles match any compatible component.
    const requiredRoles = def.roles ?? [];
    const haveRoles = effectiveComponentRoles(c);
    if (requiredRoles.some(role => !haveRoles.includes(role))) return false;
    if (def.input_type === 'llm') {
        // Older serialised slots omit `accepts`; an LLM slot is openai-chat.
        const accepts = def.accepts && def.accepts.length > 0 ? def.accepts : ['openai-chat'];
        return endpointFitsSlot(c, accepts, adapters);
    }
    if (def.input_type === 'model' || def.input_type === 'dataset') {
        // A file-backed component carries `data`; a reference (a Hugging Face or
        // download-URL model) carries its descriptor in `json_value` and has no
        // file, so either counts as filling the slot (ADR 0009).
        return c.component_type === def.input_type && (Boolean(c.data) || isReferenceComponent(c));
    }
    return c.component_type === def.input_type;
}

// The model an `llm` slot should start on: the endpoint's configured default
// (`adapter_config.model`) wins; failing that, a single listed model is used.
function defaultModelFor(component: AIComponent, models: string[]): string {
    const configured = component.adapter_config?.model;
    if (typeof configured === 'string' && configured !== '') return configured;
    if (models.length === 1) return models[0];
    return '';
}

interface PluginEvaluationFormProps {
    plugin: Plugin;
    isConfigured: boolean;
    isActive: boolean;
    className?: string;
    selections: PluginInputValue[];
    onToggle: () => void;
    onUnselect?: () => void;
    onSelectionChange: (item: PluginInputValue | null, inputName: string) => void;
    onConfigChange?: (configId: number | null) => void;
    onValidationChange?: (valid: boolean) => void;
    /** the config id the page already holds for this plugin (null on first visit) */
    selectedConfigId?: number | null;
}

interface ModelSelectProps {
    def: PluginInputDefinition;
    component: AIComponent;
    value: string;
    models: string[];
    error: string;
    selectMenuProps: object;
    onChange: (model: string) => void;
    /** Force a fresh worker listing (ADR 0009); the automatic load uses the cache. */
    onRefresh?: () => void;
    refreshing?: boolean;
}

function ModelSelect({ def, value, models, error, selectMenuProps, onChange, onRefresh, refreshing }: ModelSelectProps) {
    const options = [...new Set([...(value ? [value] : []), ...models])];
    const refreshButton = onRefresh ? (
        <Tooltip title="Refresh models">
            <span>
                <IconButton size="small" onClick={onRefresh} disabled={Boolean(refreshing)}>
                    {refreshing ? <CircularProgress size={16} /> : <RefreshIcon fontSize="small" />}
                </IconButton>
            </span>
        </Tooltip>
    ) : null;
    if (models.length > 0 || value) {
        return (
            <FormControl fullWidth size="small" sx={{ mt: 1 }}>
                <InputLabel>Model</InputLabel>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                    <Select
                        label="Model"
                        value={value}
                        MenuProps={selectMenuProps}
                        onChange={(e) => onChange(e.target.value)}
                        sx={{ flexGrow: 1 }}
                    >
                        {options.map(m => (
                            <MenuItem key={m} value={m}>{m}</MenuItem>
                        ))}
                    </Select>
                    {refreshButton}
                </Box>
                {error && (
                    <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
                        {error}
                    </Typography>
                )}
            </FormControl>
        );
    }
    return (
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5, mt: 1 }}>
            <TextField
                fullWidth
                size="small"
                label="Model"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={def.label || def.name}
                helperText={error || 'Endpoint did not list any models — type a model name'}
            />
            {refreshButton}
        </Box>
    );
}

export default function PluginEvaluationForm({
    plugin,
    isConfigured,
    isActive,
    className,
    selections,
    onToggle,
    onUnselect,
    onSelectionChange,
    onConfigChange,
    onValidationChange,
    selectedConfigId,
}: PluginEvaluationFormProps) {
    const { projectUUID } = useProject();
    const [selectedConfig, setSelectedConfig] = useState<number | null>(selectedConfigId ?? null);
    // Inline "Edit config": the plugin's config form in a dialog, no page bounce.
    const [editConfigOpen, setEditConfigOpen] = useState(false);
    const configFormRef = useRef<PluginConfigHandle>(null);

    const { data: displayIcon } = useQuery({
        queryKey: ['pluginDisplayIcon', plugin.pid],
        queryFn: () => fetch(`${API_URL}/plugins/${plugin.pid}/display_icon`).then(r => r.ok ? r.json() : Promise.resolve('extension')),
        enabled: !!plugin.pid,
    });

    const { data: inputDefinitions, isPending: isDefinitionsPending } = useQuery({
        queryKey: ['inputDefinitions', plugin.pid],
        queryFn: () => getPluginInputDefinitions(plugin.pid),
        enabled: !!plugin.pid
    });

    const { data: project, isPending: isProjectPending } = useQuery({
        queryKey: ['project', projectUUID],
        queryFn: () => getProject(projectUUID!!),
        enabled: !!projectUUID
    });

    // `/projects/{pid}` now returns all project components with their roles
    // (ADR 0024); merge `/projects/{pid}/endpoints` (tool-role endpoints) as a
    // harmless fallback for older payloads or a failed project fetch.
    const { data: projectEndpoints } = useQuery({
        queryKey: ['projectEndpoints', projectUUID],
        queryFn: async () => {
            if (!projectUUID) return [] as AIComponent[];
            try {
                const rows = await getProjectEndpoints(projectUUID);
                return Array.isArray(rows) ? rows : [];
            } catch {
                return [] as AIComponent[];
            }
        },
        enabled: !!projectUUID,
    });

    const mergedComponents = useMemo(() => {
        const seen = new Set<string>();
        const out: AIComponent[] = [];
        for (const c of [...(project?.components ?? []), ...(projectEndpoints ?? [])]) {
            if (seen.has(c.pid)) continue;
            seen.add(c.pid);
            out.push(c);
        }
        return out;
    }, [project?.components, projectEndpoints]);

    // The adapter catalogue: what a bespoke endpoint's adapter speaks/serves,
    // so a slot offers it on the compatibility rule rather than the raw protocol.
    const { data: adapters } = useQuery({
        queryKey: ['adapters'],
        queryFn: getAdapters,
        enabled: !!plugin.pid,
    });

    const { data: configs } = useQuery({
        queryKey: ['pluginConfigHistory', plugin.pid],
        queryFn: () => fetch(`${API_URL}/plugins/${plugin.pid}/configs`).then(r => r.json()) as Promise<PluginConfig[]>,
        enabled: !!plugin.pid && isActive,
    });

    const { data: inputsTemplate } = useQuery({
        queryKey: ['evaluationInputsTemplate', projectUUID],
        queryFn: () => getEvaluationInputsTemplate(projectUUID!!),
        enabled: !!projectUUID && isActive,
    });

    // The face catalogue (ADR 0010): a slot's face declares its run-time options.
    const { data: faces } = useQuery({
        queryKey: ['faces'],
        queryFn: getFaces,
        enabled: isActive,
    });

    // The face a slot's bound endpoint is reached through: the accepted face
    // protocol the bound component's adapter serves (an `llm` slot is openai-chat).
    // The face declares its run-time options (ADR 0010). If the catalogue has not
    // loaded (or predates it), an `llm` slot still gets the openai-chat model
    // option, so the model select never silently disappears.
    const slotFace = (def: PluginInputDefinition): FaceManifest | undefined => {
        const accepts = def.accepts && def.accepts.length > 0
            ? def.accepts
            : (def.input_type === 'llm' ? ['openai-chat'] : []);
        const face = (faces ?? []).find(f => accepts.includes(f.id));
        if (face) return face;
        return def.input_type === 'llm'
            ? { id: 'openai-chat', parameters: [{ key: 'model', label: 'Model', widget: 'model' }] }
            : undefined;
    };

    const [modelsByComponent, setModelsByComponent] = useState<Record<string, string[]>>({});
    const [modelsError, setModelsError] = useState<Record<string, string>>({});
    const [refreshingModels, setRefreshingModels] = useState<Record<string, boolean>>({});

    // Load a component's models; a cold worker listing returns a warming handle
    // that is polled until ready (ADR 0009). ``force`` bypasses the cache.
    const loadComponentModels = (pid: string, force: boolean) => {
        if (force) setRefreshingModels(prev => ({ ...prev, [pid]: true }));
        getComponentModels(pid, force)
            .then(async first => {
                const res = first.status === 'warming' && first.job_id
                    ? await pollModelListing(
                        () => getComponentModelsStatus(pid, first.job_id as string),
                        () => setRefreshingModels(prev => ({ ...prev, [pid]: true })),
                    )
                    : first;
                setModelsByComponent(prev => ({ ...prev, [pid]: res.models }));
                setModelsError(prev => ({ ...prev, [pid]: res.error ?? '' }));
            })
            .catch(() => {
                setModelsByComponent(prev => ({ ...prev, [pid]: [] }));
                setModelsError(prev => ({ ...prev, [pid]: 'Failed to list models' }));
            })
            .finally(() => setRefreshingModels(prev => ({ ...prev, [pid]: false })));
    };

    const refreshComponentModels = (pid: string) => loadComponentModels(pid, true);

    useEffect(() => {
        if (!isActive || !inputDefinitions) return;
        for (const def of inputDefinitions) {
            if (def.input_type !== 'llm') continue;
            const sel = selections.find(s => s.name === def.name);
            if (!sel?.pid) continue;
            if (modelsByComponent[sel.pid] !== undefined) continue;
            loadComponentModels(sel.pid, false);
        }
    }, [isActive, inputDefinitions, selections, modelsByComponent]);

    // Prefill an empty slot from the last evaluation's inputs for this plugin,
    // so the model (and any other input) starts where the last run left it.
    // Only empty slots are filled and only when the referenced component is
    // still offered for the slot; a choice made this session is never overridden.
    useEffect(() => {
        if (!isActive || !inputsTemplate || !inputDefinitions || !project) return;
        const template = inputsTemplate[plugin.name];
        if (!template) return;
        for (const def of inputDefinitions) {
            const entry = template[def.name];
            if (!entry) continue;
            if (selections.some(s => s.name === def.name)) continue;
            const component = mergedComponents.find(
                c => c.pid === entry.component_pid && matchesSlot(def, c, adapters ?? []),
            );
            if (!component) continue;
            onSelectionChange({
                pid: component.pid,
                name: def.name,
                input_type: def.input_type,
                value: entry.value ?? {},
            }, def.name);
        }
    }, [isActive, inputsTemplate, inputDefinitions, project, mergedComponents, adapters, plugin.name, selections, onSelectionChange]);

    // Give an `llm` slot with no model a sensible default: the endpoint's
    // configured default model, else its single listed model. A remembered or
    // user-chosen model is left untouched.
    useEffect(() => {
        if (!isActive || !inputDefinitions || !project) return;
        for (const def of inputDefinitions) {
            if (def.input_type !== 'llm') continue;
            const sel = selections.find(s => s.name === def.name);
            if (!sel?.pid) continue;
            if (typeof sel.value?.model === 'string' && sel.value.model !== '') continue;
            const component = mergedComponents.find(c => c.pid === sel.pid);
            if (!component) continue;
            const models = modelsByComponent[sel.pid];
            if (models === undefined) continue; // still listing the endpoint's models
            const model = defaultModelFor(component, models);
            if (!model) continue;
            onSelectionChange({ ...sel, value: { ...(sel.value ?? {}), model } }, def.name);
        }
    }, [isActive, inputDefinitions, selections, modelsByComponent, project, mergedComponents, onSelectionChange]);


    const sortedConfigs = configs
        ? [...configs].sort(
            (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        )
        : [];
    const configLocalIndex = new Map(sortedConfigs.map((cfg, i) => [cfg.id, i + 1]));
    const latestConfig = sortedConfigs.length > 0 ? sortedConfigs[sortedConfigs.length - 1] : null;
    // The run form opens on the configuration the plugin last ran with; with
    // none used, the newest. But if a configuration was created *after* that
    // last run, it is newer than what the run used, so prefer the newest.
    const usedConfigs = sortedConfigs.filter(cfg => cfg.last_used_at);
    const lastUsedConfig = usedConfigs.length > 0
        ? usedConfigs.reduce((a, b) =>
            new Date(a.last_used_at!).getTime() >= new Date(b.last_used_at!).getTime() ? a : b)
        : null;
    const lastRunAt = lastUsedConfig?.last_used_at
        ? new Date(lastUsedConfig.last_used_at).getTime()
        : null;
    const newerThanLastRun = lastRunAt != null && sortedConfigs.some(
        cfg => new Date(cfg.created_at).getTime() > lastRunAt,
    );
    const lastUsedOrNewest = (newerThanLastRun ? latestConfig : null) ?? lastUsedConfig ?? latestConfig;
    const configValue = selectedConfig ?? lastUsedOrNewest?.id ?? '';
    const defaultConfigId = lastUsedOrNewest?.id ?? null;

    // The run form opens on the config the plugin last ran with (else the newest)
    // and tells the page, so an untouched form still runs that config instead of
    // falling back to the plugin's current config.
    useEffect(() => {
        if (!isActive || selectedConfig != null || defaultConfigId == null) return;
        setSelectedConfig(defaultConfigId);
        onConfigChange?.(defaultConfigId);
    }, [isActive, selectedConfig, defaultConfigId, onConfigChange]);

    const allMandatoryFilled = !!inputDefinitions && inputDefinitions.every(
        def => !def.required || selections.some(s => s.name === def.name)
    );
    const onValidationChangeRef = useRef(onValidationChange);
    onValidationChangeRef.current = onValidationChange;

    useEffect(() => {
        onValidationChangeRef.current?.(allMandatoryFilled);
    }, [allMandatoryFilled]);

    const someMandatoryFilled = !!inputDefinitions && inputDefinitions.some(
        def => def.required && selections.some(s => s.name === def.name)
    );

    const isReady = isConfigured && allMandatoryFilled;
    const backendConfigured = plugin.config !== null;

    if (isDefinitionsPending || isProjectPending) return <span>Loading...</span>;

    // Which components may fill a slot (ADR 0009): an `llm` slot takes an
    // `endpoint` whose adapter serves `openai-chat` (a bespoke protocol counts,
    // if its adapter converts to that face); a file slot takes its own kind,
    // with an uploaded file. The adapter itself is defaulted server-side.
    const componentOptions = (def: PluginInputDefinition) =>
        mergedComponents.filter(c => matchesSlot(def, c, adapters ?? []));

    const findLabel = (def: PluginInputDefinition): string => {
        const sel = selections.find(s => s.name === def.name);
        if (!sel) return '';
        const pool = componentOptions(def);
        const obj = pool?.find((o: AIComponent) => o.pid === sel.pid);
        return obj?.name ?? sel.pid.slice(0, 8);
    };

    const selectMenuProps = {
        disablePortal: false,
        PaperProps: {
            className: 'plugin-evaluation-form__select-paper',
            sx: {
                mt: 0.5,
                borderRadius: 1.5,
            },
        },
        MenuListProps: {
            dense: true,
        },
    };

    const cardClasses = [
        className,
        !backendConfigured && 'plugin-eval-card--unconfigured',
        isActive && 'plugin-eval-card--active',
        isConfigured && !isActive && 'plugin-eval-card--configured',
        isReady && 'plugin-eval-card--ready',
    ].filter(Boolean).join(' ');

    const card = (
        <Card
            className={cardClasses}
            data-plugin-card
            onClick={(e: React.MouseEvent) => {
                if (!backendConfigured) return;
                e.stopPropagation();
                if (!isActive) {
                    onToggle();
                }
            }}
            sx={{
                ...(isReady && {
                    border: '2px solid',
                    borderColor: 'rgba(25, 118, 210, 0.55)',
                }),
                ...(backendConfigured && {
                    '&:hover': {
                        boxShadow: 4,
                        ...(isReady && { borderColor: 'rgba(25, 118, 210, 0.9)' }),
                    },
                }),
            }}
        >
            <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
                    <Icon sx={{ fontSize: 32, color: 'primary.main', alignSelf: 'center' }}>
                        {displayIcon}
                    </Icon>
                    <Box sx={{ flex: 1 }}>
                        <Typography variant="subtitle1" fontWeight={600} color="text.primary">
                            {plugin.display_name || plugin.name}
                        </Typography>
                        <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
                            <Chip label={plugin.package_name} size="small" color="primary" variant="filled" />
                            <Chip label={`v${plugin.version}`} size="small" color="info" variant="outlined" />
                        </Box>
                    </Box>
                    {isReady ? (
                        <Tooltip title="Unselect plugin">
                            <CheckCircleIcon
                                sx={{ color: 'success.main', alignSelf: 'center', fontSize: 24, cursor: 'pointer' }}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onUnselect?.();
                                }}
                            />
                        </Tooltip>
                    ) : isConfigured && someMandatoryFilled ? (
                        <Tooltip title="Missing required fields">
                            <Icon sx={{ color: 'warning.main', alignSelf: 'center', fontSize: 24 }}>warning</Icon>
                        </Tooltip>
                    ) : !backendConfigured ? (
                        <Tooltip title="Plugin not configured">
                            <Icon sx={{ color: 'error.main', alignSelf: 'center', fontSize: 24 }}>error</Icon>
                        </Tooltip>
                    ) : (
                        <Tooltip title="Plugin not selected">
                            <CircleOutlinedIcon sx={{ color: 'action.disabled', alignSelf: 'center', fontSize: 24 }} />
                        </Tooltip>
                    )}
                </Box>

                {isConfigured && !isActive && selections.length > 0 && (
                    <Box sx={{ mt: 1.5, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                        {selections.map(sel => {
                            const def = inputDefinitions?.find(d => d.name === sel.name);
                            if (!def) return null;
                            const label = findLabel(def!);
                            return (
                                <Typography key={sel.name} variant="caption" color="text.secondary">
                                    {sel.name}: {label}
                                </Typography>
                            );
                        })}
                    </Box>
                )}

                {isActive && (
                    <Box sx={{ mt: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }} onClick={e => e.stopPropagation()}>
                        {/* Input definitions: one select per input, filtered by exact component type */}
                        {inputDefinitions?.map((def: PluginInputDefinition) => {
                            const isLLM = def.input_type === 'llm';
                            const options = componentOptions(def);
                            const currentSelection = selections.find(s => s.name === def.name);
                            const selectedComponent = currentSelection?.pid
                                ? options.find((o: AIComponent) => o.pid === currentSelection.pid)
                                : undefined;
                            const modelValue = (
                                currentSelection?.value && typeof currentSelection.value.model === 'string'
                            ) ? currentSelection.value.model : '';

                            return (
                                <Box key={def.name}>
                                    <FormControl
                                        fullWidth
                                        size="small"
                                        className="plugin-evaluation-form__form-control"
                                        sx={{
                                            '& .MuiOutlinedInput-root': {
                                                borderRadius: 1.5,
                                                '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                                                    borderColor: 'primary.main',
                                                },
                                            },
                                        }}
                                    >
                                        {Boolean(currentSelection?.pid) && (
                                            <InputLabel
                                                id={`label-${def.name}`}
                                                className="plugin-evaluation-form__input-label"
                                            >
                                                {def.label || def.name}
                                            </InputLabel>
                                        )}
                                        <Select
                                            labelId={currentSelection?.pid ? `label-${def.name}` : undefined}
                                            label={currentSelection?.pid ? (def.label || def.name) : undefined}
                                            required={def.required}
                                            MenuProps={selectMenuProps}
                                            value={currentSelection?.pid || ""}
                                            displayEmpty
                                            renderValue={(value) => {
                                                if (!value) {
                                                    return (
                                                        <Typography component="span" sx={{color: 'text.secondary'}}>
                                                            {def.label || def.name}
                                                        </Typography>
                                                    );
                                                }
                                                const selectedObj = options?.find((o: AIComponent) => o.pid === value);
                                                return selectedObj?.name || String(value);
                                            }}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                if (val === "") {
                                                    onSelectionChange(null, def.name);
                                                } else {
                                                    const selectedObj = options?.find((o: AIComponent) => o.pid === val);
                                                    if (selectedObj) {
                                                        // Seed the endpoint's default model so the
                                                        // submitted run carries a model without a pick.
                                                        const seed = isLLM
                                                            ? defaultModelFor(selectedObj, modelsByComponent[selectedObj.pid] ?? [])
                                                            : '';
                                                        onSelectionChange({
                                                            pid: selectedObj.pid,
                                                            name: def.name,
                                                            input_type: def.input_type,
                                                            value: seed ? { model: seed } : {},
                                                        }, def.name);
                                                    }
                                                }
                                            }}
                                        >
                                            {!def.required && <MenuItem value=""><em>None</em></MenuItem>}
                                            {options?.map((item: AIComponent) => (
                                                <MenuItem key={item.pid} value={item.pid}>
                                                    <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }}>
                                                        <span>{item.name}</span>
                                                        {(item.roles ?? []).map((role) => (
                                                            <Chip
                                                                key={role}
                                                                size="small"
                                                                label={componentRoleLabel(role)}
                                                                variant="outlined"
                                                                data-testid={`option-role-${item.pid}-${role}`}
                                                                sx={{ height: 18, fontSize: 10 }}
                                                            />
                                                        ))}
                                                    </Box>
                                                </MenuItem>
                                            ))}
                                        </Select>
                                    </FormControl>
                                    {(def.roles?.length ?? 0) > 0 && (
                                        <Typography
                                            variant="caption"
                                            color="text.secondary"
                                            sx={{ ml: 1 }}
                                            data-testid={`slot-roles-hint-${def.name}`}
                                        >
                                            Needs role{(def.roles?.length ?? 0) === 1 ? '' : 's'}: {def.roles!.map(componentRoleLabel).join(', ')}
                                        </Typography>
                                    )}
                                    {!def.required && (
                                        <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                                            (Optional)
                                        </Typography>
                                    )}

                                    {selectedComponent && (slotFace(def)?.parameters ?? []).map(param => {
                                        const setParam = (next: string) => onSelectionChange({
                                            ...currentSelection!,
                                            value: { ...(currentSelection!.value ?? {}), [param.key]: next },
                                        }, def.name);
                                        if (param.widget === 'model') {
                                            return (
                                                <ModelSelect
                                                    key={param.key}
                                                    def={def}
                                                    component={selectedComponent}
                                                    value={modelValue}
                                                    models={modelsByComponent[selectedComponent.pid] ?? []}
                                                    error={modelsError[selectedComponent.pid] ?? ''}
                                                    selectMenuProps={selectMenuProps}
                                                    onChange={setParam}
                                                    onRefresh={() => refreshComponentModels(selectedComponent.pid)}
                                                    refreshing={Boolean(refreshingModels[selectedComponent.pid])}
                                                />
                                            );
                                        }
                                        const raw = currentSelection?.value?.[param.key];
                                        return (
                                            <TextField
                                                key={param.key}
                                                fullWidth
                                                size="small"
                                                label={param.label}
                                                value={typeof raw === 'string' ? raw : ''}
                                                onChange={(e) => setParam(e.target.value)}
                                                helperText={param.help}
                                                sx={{ mt: 1 }}
                                            />
                                        );
                                    })}
                                </Box>
                            );
                        })}

                        {isActive && (
                        <Stack direction="row" spacing={1} alignItems="flex-start">
                        {configs && configs.length > 0 && (
                            <FormControl
                                fullWidth
                                size="small"
                                className="plugin-evaluation-form__form-control"
                                sx={{
                                    '& .MuiOutlinedInput-root': {
                                        borderRadius: 1.5,
                                        '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                                            borderColor: 'primary.main',
                                        },
                                    },
                                }}
                            >
                                {Boolean(configValue) && (
                                    <InputLabel
                                        id="plugin-config-label"
                                        className="plugin-evaluation-form__input-label"
                                    >
                                        Config
                                    </InputLabel>
                                )}
                                <Select
                                    labelId={configValue ? 'plugin-config-label' : undefined}
                                    label={configValue ? 'Config' : undefined}
                                    MenuProps={selectMenuProps}
                                    value={configValue}
                                    renderValue={(value) => {
                                        const selected = configs.find((cfg: PluginConfig) => cfg.id === Number(value));
                                        if (!selected) {
                                            return 'Config';
                                        }
                                        return `${selected.name || `Config #${configLocalIndex.get(selected.id) ?? selected.id}`} (${new Date(selected.created_at).toLocaleDateString()})`;
                                    }}
                                    onChange={(e) => {
                                        const next = e.target.value ? Number(e.target.value) : null;
                                        setSelectedConfig(next);
                                        onConfigChange?.(next);
                                    }}
                                >
                                    {configs.map((cfg: PluginConfig) => (
                                        <MenuItem key={cfg.id} value={cfg.id}>
                                            {cfg.name || `Config #${configLocalIndex.get(cfg.id) ?? cfg.id}`} ({new Date(cfg.created_at).toLocaleDateString()})
                                        </MenuItem>
                                    ))}
                                </Select>
                            </FormControl>
                        )}
                        <Button variant="outlined" size="small"
                            sx={{ whiteSpace: 'nowrap', height: 40, mt: 0.5 }}
                            onClick={() => setEditConfigOpen(true)}>
                            {configs && configs.length > 0 ? 'Edit config' : 'Add config'}
                        </Button>
                        </Stack>
                        )}
                    </Box>
                )}
            </CardContent>
        </Card>
    );

    // The inline config editor (reuses the PluginsConfig form): no page bounce.
    const configDialog = (
        <AppDialog
            open={editConfigOpen}
            onClose={() => setEditConfigOpen(false)}
            maxWidth="md"
            fullWidth
            title={`${plugin.display_name || plugin.name} configuration`}
            actions={
                <>
                    <Button onClick={() => setEditConfigOpen(false)}>Cancel</Button>
                    <Button variant="contained" className="gradient-btn" onClick={() => configFormRef.current?.submit()}>
                        Save
                    </Button>
                </>
            }
        >
            <PluginConfigPage
                ref={configFormRef}
                pluginName={plugin.name}
                showToolbar={false}
                showHeader={false}
                onSaved={() => setEditConfigOpen(false)}
            />
        </AppDialog>
    );

    return (
        <>
            {backendConfigured ? card : (
                <Tooltip title="Plugin not configured" placement="top">
                    {card}
                </Tooltip>
            )}
            {configDialog}
        </>
    );
}
