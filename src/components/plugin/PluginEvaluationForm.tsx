import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from "react-hot-toast";
import { getPluginInputDefinitions, getProject, getComponentModels, getEvaluationInputsTemplate } from "../../api/api.tsx";
import { getHelperModels, getProjectHelpers, lastRunHelper } from "../../api/projectHelpers.ts";
import { Plugin, PluginConfig, PluginInputDefinition, AIComponent, PluginInputValue } from "../../models/models.tsx";
import { Box, Icon, FormControl, InputLabel, MenuItem, Select, TextField, Card, CardContent, Chip, Typography, Tooltip } from "@mui/material";
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CircleOutlinedIcon from '@mui/icons-material/CircleOutlined';
import { useProject } from "../../context/ProjectContext.tsx";
import { currentPlatformProject, connectivityPageUrl } from "../../platform/currentProject.ts";
import { launcherUrl } from "../../deployment";
import { useState, useEffect, useRef } from "react";
import './PluginEvaluationForm.css';
import { inUse } from "../../models/retired.ts";

const API_URL = import.meta.env.VITE_API_URL + '/api/v1';

const HELPER_INPUT = 'helper';
const HELPER_PREFIX = 'helper:';

interface PluginEvaluationFormProps {
    plugin: Plugin;
    isConfigured: boolean;
    isActive: boolean;
    className?: string;
    selections: PluginInputValue[];
    onToggle: () => void;
    onUnselect?: () => void;
    onSelectionChange: (item: PluginInputValue | null, inputName: string) => void;
    onValidationChange?: (valid: boolean) => void;
    /** why the test cannot be launched yet (a test that calls its target while no target has a connection):
     *  the card is greyed out, says why, and cannot be ticked */
    blockedReason?: string;
}

interface ModelSelectProps {
    def: PluginInputDefinition;
    component?: AIComponent;
    value: string;
    models: string[];
    error: string;
    selectMenuProps: object;
    onChange: (model: string) => void;
}

function ModelSelect({ def, value, models, error, selectMenuProps, onChange }: ModelSelectProps) {
    const options = [...new Set([...(value ? [value] : []), ...models])];
    // a list only when the endpoint listed models: a name typed into the text box is not a list to pick from
    if (models.length > 0) {
        return (
            <FormControl fullWidth size="small" sx={{ mt: 1 }}>
                <InputLabel>Model</InputLabel>
                <Select
                    label="Model"
                    value={value}
                    MenuProps={selectMenuProps}
                    onChange={(e) => onChange(e.target.value)}
                >
                    {options.map(m => (
                        <MenuItem key={m} value={m}>{m}</MenuItem>
                    ))}
                </Select>
                {error && (
                    <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
                        {error}
                    </Typography>
                )}
            </FormControl>
        );
    }
    return (
        <TextField
            fullWidth
            size="small"
            label="Model"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={def.label || def.name}
            helperText={error || 'Endpoint did not list any models — type a model name'}
            sx={{ mt: 1 }}
        />
    );
}

interface HelperInputProps {
    def: PluginInputDefinition;
    projectUUID: string;
    selection: PluginInputValue | undefined;
    selectMenuProps: object;
    onSelectionChange: (item: PluginInputValue | null, inputName: string) => void;
}

/** A helper model's input: one of the project's helper models allowed for the role, and the model it runs. */
function HelperInput({ def, projectUUID, selection, selectMenuProps, onSelectionChange }: HelperInputProps) {
    const role = def.name.slice(HELPER_PREFIX.length);
    const { data: helpers, isPending, isError } = useQuery({
        queryKey: ['projectHelpers', projectUUID, role],
        queryFn: () => getProjectHelpers(projectUUID, role),
    });
    const chosenRef = selection?.helper_ref ?? '';
    // the chosen tool's models, listed live by the platform with its own connection
    const modelsOfChosen = useQuery({
        queryKey: ['helperModels', projectUUID, chosenRef],
        queryFn: () => getHelperModels(projectUUID, chosenRef),
        enabled: chosenRef !== '',
    });

    if (isPending) return <Typography variant="caption" color="text.secondary">Loading helper models...</Typography>;
    if (isError) {
        return <Typography variant="caption" color="error">Helper models could not be loaded.</Typography>;
    }
    if (helpers.length === 0) {
        return (
            <Typography variant="body2" color="text.secondary">
                {def.label || def.name}: No connection has the {role} role yet. Give one the role under
                Manage &gt; Connectivity, Connections tab: tick {role} and press Save roles.{' '}
                <a href={connectivityPageUrl(launcherUrl(), currentPlatformProject())}>Open Connectivity</a>
            </Typography>
        );
    }
    const chosen = helpers.find(h => h.ref === selection?.helper_ref);
    const model = typeof selection?.value?.model === 'string' ? selection.value.model : '';
    const listed = modelsOfChosen.data;

    return (
        <Box>
            <FormControl fullWidth size="small">
                <InputLabel id={`label-${def.name}`}>{def.label || def.name}</InputLabel>
                <Select
                    labelId={`label-${def.name}`}
                    label={def.label || def.name}
                    required={def.required}
                    MenuProps={selectMenuProps}
                    value={chosen?.ref ?? ''}
                    onChange={(e) => {
                        const ref = e.target.value;
                        if (ref === '') {
                            onSelectionChange(null, def.name);
                        } else {
                            onSelectionChange({ name: def.name, input_type: HELPER_INPUT, helper_ref: ref, value: { model: '' } }, def.name);
                        }
                    }}
                >
                    {!def.required && <MenuItem value=""><em>None</em></MenuItem>}
                    {helpers.map(h => <MenuItem key={h.ref} value={h.ref}>{h.label}</MenuItem>)}
                </Select>
            </FormControl>
            {chosen && modelsOfChosen.isPending && (
                <Typography variant="caption" color="text.secondary">Listing the models at {chosen.endpoint_host}...</Typography>
            )}
            {chosen && !modelsOfChosen.isPending && (
                <ModelSelect
                    def={def}
                    value={model}
                    models={listed?.models ?? []}
                    error={listed?.error ?? (modelsOfChosen.isError ? 'The models could not be listed' : '')}
                    selectMenuProps={selectMenuProps}
                    onChange={(value) => onSelectionChange(
                        { name: def.name, input_type: HELPER_INPUT, helper_ref: chosen.ref, value: { model: value } },
                        def.name,
                    )}
                />
            )}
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
    onValidationChange,
    blockedReason,
}: PluginEvaluationFormProps) {
    const { projectUUID } = useProject();
    const queryClient = useQueryClient();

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

    const { data: configs } = useQuery({
        queryKey: ['pluginConfigHistory', plugin.pid],
        queryFn: () => fetch(`${API_URL}/plugins/${plugin.pid}/configs`).then(r => r.json()) as Promise<PluginConfig[]>,
        enabled: !!plugin.pid && isActive,
    });

    // the configuration runs use: a run always takes the plugin's current one, so the card shows that one
    const { data: configState } = useQuery({
        queryKey: ['projectPluginConfig', projectUUID, plugin.pid],
        queryFn: () => fetch(`${API_URL}/plugins/${plugin.pid}/config/state`)
            .then(r => r.ok ? r.json() : null) as Promise<{ plugin_config_id?: number | null } | null>,
        enabled: !!plugin.pid && isActive,
    });

    // choosing another configuration makes it the current one, as Config History does
    const makeCurrent = useMutation({
        mutationFn: async (configId: number) => {
            const res = await fetch(`${API_URL}/plugins/${plugin.pid}/configs/${configId}/restore`, { method: 'POST' });
            if (!res.ok) throw new Error('Failed to restore config');
        },
        onSuccess: async () => {
            toast.success('Config restored', { position: 'bottom-right' });
            await queryClient.invalidateQueries({ queryKey: ['projectPluginConfig'] });
        },
        onError: () => {
            toast.error('Failed to restore config', { position: 'bottom-right' });
        },
    });

    const { data: inputsTemplate } = useQuery({
        queryKey: ['evaluationInputsTemplate', projectUUID],
        queryFn: () => getEvaluationInputsTemplate(projectUUID!!),
        enabled: !!projectUUID && isActive,
    });

    const [modelsByComponent, setModelsByComponent] = useState<Record<string, string[]>>({});
    const [modelsError, setModelsError] = useState<Record<string, string>>({});

    useEffect(() => {
        if (!isActive || !inputDefinitions) return;
        for (const def of inputDefinitions) {
            if (def.input_type !== 'llm') continue;
            const sel = selections.find(s => s.name === def.name);
            const pid = sel?.pid;
            if (!pid) continue;
            if (modelsByComponent[pid] !== undefined) continue;
            getComponentModels(pid)
                .then(res => {
                    setModelsByComponent(prev => ({ ...prev, [pid]: res.models }));
                    setModelsError(prev => ({ ...prev, [pid]: res.error ?? '' }));
                })
                .catch(() => {
                    setModelsByComponent(prev => ({ ...prev, [pid]: [] }));
                    setModelsError(prev => ({ ...prev, [pid]: 'Failed to list models' }));
                });
        }
    }, [isActive, inputDefinitions, selections, modelsByComponent]);

    // helper inputs whose last-run helper is being looked up, so a re-render does not look it up twice
    const helpersRestoring = useRef(new Set<string>());

    useEffect(() => {
        if (!isActive || !inputsTemplate || !inputDefinitions) return;
        const template = inputsTemplate[plugin.name];
        if (!template) return;
        for (const def of inputDefinitions) {
            const entry = template[def.name];
            if (!entry) continue;
            if (selections.some(s => s.name === def.name)) continue;
            // the last run's helper model (its judge...) comes back while the project still offers it for the role
            if (def.input_type === HELPER_INPUT) {
                if (!projectUUID || helpersRestoring.current.has(def.name)) continue;
                helpersRestoring.current.add(def.name);
                lastRunHelper(projectUUID, def.name, entry).then(helper => {
                    if (helper) onSelectionChange(helper, def.name);
                });
                continue;
            }
            // the last run's choice comes back only while it is in use: a retired dataset is chosen again by hand
            const component = inUse(project?.components ?? []).find(
                c => c.pid === entry.component_pid && c.component_type === def.input_type,
            );
            if (!component) continue;
            onSelectionChange({
                pid: component.pid,
                name: def.name,
                input_type: def.input_type,
                value: entry.value ?? {},
            }, def.name);
        }
    }, [isActive, inputsTemplate, inputDefinitions, project, plugin.name, selections, onSelectionChange, projectUUID]);

    const sortedConfigs = configs
        ? [...configs].sort(
            (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        )
        : [];
    const configLocalIndex = new Map(sortedConfigs.map((cfg, i) => [cfg.id, i + 1]));
    const latestConfig = sortedConfigs.length > 0 ? sortedConfigs[sortedConfigs.length - 1] : null;
    const currentConfigId = configState?.plugin_config_id ?? null;
    const shownConfigId = makeCurrent.isPending ? makeCurrent.variables : currentConfigId;
    const configValue = (shownConfigId && configs?.some(cfg => cfg.id === shownConfigId) ? shownConfigId : latestConfig?.id) ?? '';

    // a helper model's input is filled once it names the model the helper runs
    const isFilled = (def: PluginInputDefinition) => selections.some(s => s.name === def.name
        && (def.input_type !== HELPER_INPUT || (typeof s.value?.model === 'string' && s.value.model.trim() !== '')));
    // a helper picked with no model is unfinished whether or not its role is required
    const isHelperWithoutModel = (def: PluginInputDefinition) => def.input_type === HELPER_INPUT
        && selections.some(s => s.name === def.name) && !isFilled(def);
    const allMandatoryFilled = !!inputDefinitions && inputDefinitions.every(
        def => (def.required ? isFilled(def) : !isHelperWithoutModel(def))
    );
    const onValidationChangeRef = useRef(onValidationChange);
    onValidationChangeRef.current = onValidationChange;

    useEffect(() => {
        onValidationChangeRef.current?.(allMandatoryFilled);
    }, [allMandatoryFilled]);

    const someMandatoryFilled = !!inputDefinitions && inputDefinitions.some(
        def => def.required && isFilled(def)
    );

    const isReady = isConfigured && allMandatoryFilled;
    const backendConfigured = plugin.config !== null;
    const blocked = !!blockedReason;
    const clickable = backendConfigured && !blocked;

    if (isDefinitionsPending || isProjectPending) return <span>Loading...</span>;

    const findLabel = (def: PluginInputDefinition): string => {
        const sel = selections.find(s => s.name === def.name);
        if (!sel) return '';
        if (sel.helper_ref) return `${sel.helper_ref.split('/').pop()} (${String(sel.value?.model ?? '')})`;
        const pool = (project?.components ?? []).filter(c => c.component_type === def.input_type);
        const obj = pool?.find((o: AIComponent) => o.pid === sel.pid);
        return obj?.name ?? (sel.pid ?? '').slice(0, 8);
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
        blocked && 'plugin-eval-card--blocked',
        isActive && 'plugin-eval-card--active',
        isConfigured && !isActive && 'plugin-eval-card--configured',
        isReady && 'plugin-eval-card--ready',
    ].filter(Boolean).join(' ');

    const card = (
        <Card
            className={cardClasses}
            data-plugin-card
            aria-disabled={blocked || undefined}
            onClick={(e: React.MouseEvent) => {
                if (!clickable) return;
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
                ...(clickable && {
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
                        {blocked && (
                            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
                                {blockedReason}
                            </Typography>
                        )}
                    </Box>
                    {blocked ? (
                        <Tooltip title={blockedReason}>
                            <Icon sx={{ color: 'action.disabled', alignSelf: 'center', fontSize: 24 }}>link_off</Icon>
                        </Tooltip>
                    ) : isReady ? (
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
                            if (def.input_type === HELPER_INPUT) {
                                return (
                                    <HelperInput
                                        key={def.name}
                                        def={def}
                                        projectUUID={projectUUID!!}
                                        selection={selections.find(s => s.name === def.name)}
                                        selectMenuProps={selectMenuProps}
                                        onSelectionChange={onSelectionChange}
                                    />
                                );
                            }
                            const isLLM = def.input_type === 'llm';
                            const options = inUse(project?.components ?? []).filter(c => c.component_type === def.input_type);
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
                                                        onSelectionChange({
                                                            pid: selectedObj.pid,
                                                            name: def.name,
                                                            input_type: def.input_type,
                                                            value: {},
                                                        }, def.name);
                                                    }
                                                }
                                            }}
                                        >
                                            {!def.required && <MenuItem value=""><em>None</em></MenuItem>}
                                            {options?.map((item: AIComponent) => (
                                                <MenuItem key={item.pid} value={item.pid}>{item.name}</MenuItem>
                                            ))}
                                        </Select>
                                    </FormControl>
                                    {!def.required && (
                                        <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                                            (Optional)
                                        </Typography>
                                    )}

                                    {isLLM && selectedComponent && (
                                        <ModelSelect
                                            def={def}
                                            component={selectedComponent}
                                            value={modelValue}
                                            models={modelsByComponent[selectedComponent.pid] ?? []}
                                            error={modelsError[selectedComponent.pid] ?? ''}
                                            selectMenuProps={selectMenuProps}
                                            onChange={(model) =>
                                                onSelectionChange({
                                                    ...currentSelection!,
                                                    value: { ...(currentSelection!.value ?? {}), model },
                                                }, def.name)
                                            }
                                        />
                                    )}
                                </Box>
                            );
                        })}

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
                                        const chosen = Number(e.target.value);
                                        if (chosen && chosen !== currentConfigId) makeCurrent.mutate(chosen);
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
                    </Box>
                )}
            </CardContent>
        </Card>
    );

    if (!backendConfigured) {
        return (
            <Tooltip title="Plugin not configured" placement="top">
                {card}
            </Tooltip>
        );
    }
    return blocked ? (
        <Tooltip title={blockedReason} placement="top">
            {card}
        </Tooltip>
    ) : card;
}
