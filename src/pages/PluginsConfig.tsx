import {useQuery, useQueryClient} from '@tanstack/react-query'
import {API_VERSION_PREFIX} from "../config.tsx";
import {useProject} from '../context/ProjectContext';
import {useParams} from "react-router-dom";
import PluginConfigForm from "../components/plugin/PluginConfigForm.tsx";
import {forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState} from "react";
import {AIComponent, ProjectPluginConfigState} from "../models/models.tsx";
import toast from 'react-hot-toast';
import {getPluginFeatureFlags, getProject} from "../api/api.tsx";
import {InputLabel, MenuItem, Select, SelectChangeEvent, TextField, Typography, Box, Button, Icon, Tooltip} from "@mui/material";
import InfoBanner from "../components/InfoBanner.tsx";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';
import './PluginsConfig.css';
import '../styles/common.css';

const API_URL = import.meta.env.VITE_API_URL + API_VERSION_PREFIX;


const postPluginConfig = async (plugin_pid: string, formData: object, projectSettingSelections: object[], name: string) => {
    if (!plugin_pid) throw new Error("Plugin name is required");

    const data = {
        config: formData,
        project_config_selections: projectSettingSelections,
        name,
    }
    const response = await fetch(`${API_URL}/plugins/${plugin_pid}/config`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
    });

    if (!response.ok) {
        toast.error('Failed to save plugin config', {position: "bottom-right"});
        throw new Error('Failed to save plugin config');
    }
    toast.success('Plugin config saved', {position: "bottom-right"});
    return await response.json();
};

const parseConfigStateFromDataset = async (plugin_pid: string, dataset_uuid: string) => {
    if (!plugin_pid) throw new Error("Plugin PID is required");
    if (!dataset_uuid) throw new Error('Invalid dataset uuid');

    const res = await fetch(`${API_URL}/plugins/${plugin_pid}/parse_dataset/${dataset_uuid}/config/state`);
    if (!res.ok) {
        toast.error('Failed to parse config from dataset', {position: "bottom-right"});
        throw new Error('Failed to submit form');
    }

    toast.success('Config parsed from dataset', {position: "bottom-right"});
    return await res.json() as ProjectPluginConfigState;
};

const getProjectPluginConfigState = async (plugin_pid: string) => {
    if (!plugin_pid) throw new Error("Plugin PID is required");

    const res = await fetch(`${API_URL}/plugins/${plugin_pid}/config/state`);
    if (!res.ok) throw new Error('Network response was not ok');

    return await res.json() as ProjectPluginConfigState;
};


export interface PluginConfigHandle {
    submit: () => void;
    exportJson: () => void;
    importClick: () => void;
    /** reload the form from the plugin's (restored) current config */
    reloadState: () => Promise<void>;
}

interface PluginConfigProps {
    pluginName?: string;
    /** hide the in-content Export/Import/Save toolbar (when actions live in a drawer footer) */
    showToolbar?: boolean;
    /** hide the in-content plugin name header (when the drawer already shows the title) */
    showHeader?: boolean;
    /** called after the config is saved successfully (e.g. close the drawer) */
    onSaved?: () => void;
}

const PluginConfig = forwardRef<PluginConfigHandle, PluginConfigProps>(function PluginConfig(
    { pluginName: propPluginName, showToolbar = true, showHeader = true, onSaved }: PluginConfigProps,
    ref,
) {
    const {plugin_name: paramPluginName} = useParams();
    const plugin_name = propPluginName ?? paramPluginName;
    const {projectUUID} = useProject();
    const queryClient = useQueryClient();

    const [configOverride, setConfigOverride] = useState<ProjectPluginConfigState | null>(null);
    // the name the next Save gives the configuration: the current one's, until its author changes it
    const [configName, setConfigName] = useState('');
    const [selectedDataset, setSelectedDataset] = useState('');
    const lastDatasetPluginPid = useRef<string | undefined>();

    const {data: project, isPending: isProjectPending} = useQuery({
        queryKey: ['project', projectUUID],
        queryFn: () => getProject(projectUUID!!),
        enabled: !!projectUUID
    })

    // Find plugin PID from name
    const plugin = project?.plugins.find(p => p.name === plugin_name);
    const plugin_pid = plugin?.pid;

    const {data: projectPluginConfigState, isPending: isProjectPluginConfigStatePending, error} = useQuery({
        queryKey: ['projectPluginConfig', projectUUID, plugin_pid],
        // the form opens on the plugin's current (newest) configuration: an empty
        // form would show the schema defaults, and Save would store them as if chosen
        queryFn: () => getProjectPluginConfigState(plugin_pid!!),
        enabled: !!projectUUID && !!plugin_pid,
    })

    const {data: featureFlags} = useQuery({
        queryKey: ['featureFlags', plugin_pid],
        queryFn: () => getPluginFeatureFlags(plugin_pid!!),
        enabled: !!plugin_pid
    })

    const configState = configOverride ?? projectPluginConfigState;

    // a saved or restored configuration becomes current: its name is offered again
    const currentConfigId = projectPluginConfigState?.plugin_config_id;
    useEffect(() => {
        setConfigName(projectPluginConfigState?.name ?? '');
    }, [currentConfigId, projectPluginConfigState?.name]);

    useLayoutEffect(() => {
        if (lastDatasetPluginPid.current && lastDatasetPluginPid.current !== plugin_pid) {
            setSelectedDataset('');
            setConfigOverride(null);
        }
        lastDatasetPluginPid.current = plugin_pid;
    }, [plugin_pid]);

    const isPending = isProjectPending || isProjectPluginConfigStatePending;

    const formRef = useRef<any>(null);

    useImperativeHandle(ref, () => ({
        submit: () => formRef.current?.submit(),
        exportJson: () => formRef.current?.exportJson(),
        importClick: () => formRef.current?.importClick(),
        reloadState: async () => {
            if (!plugin_pid) return;
            try {
                const state = await getProjectPluginConfigState(plugin_pid);
                setConfigOverride(state);
            } catch (e) {
                toast.error(e instanceof Error ? e.message : 'Failed to reload config', {
                    position: 'bottom-right',
                });
            }
        },
    }));

    if (isPending) return <span>Loading...</span>
    if (error) return <span>Oops!</span>

    const handleDatasetChange = async (e: SelectChangeEvent<any>) => {
        const dataset_uuid = e.target.value as string;
        if (!dataset_uuid || !plugin_pid) return;
        setSelectedDataset(dataset_uuid);
        const parsed = await parseConfigStateFromDataset(plugin_pid, dataset_uuid);
        setConfigOverride(parsed);
    };

    const onSubmit = async (data: object, projectSettingSelections: object[]) => {
        await postPluginConfig(plugin_pid ?? "", data, projectSettingSelections, configName.trim());

        // Refresh config history
        await queryClient.invalidateQueries({ queryKey: ['pluginConfigHistory', plugin_pid] });

        // Refresh project so LeftBar updates instantly
        await queryClient.invalidateQueries({ queryKey: ['project', projectUUID] });

        onSaved?.();
    };


    return (

        <Box>
            {showHeader && (
                <Box className="plugin-config-header">
                    <Box>
                        <Typography component="h2" variant="h4" sx={{ lineHeight: 1.2 }}>
                            {plugin?.display_name || plugin_name}
                        </Typography>
                        <Typography variant="subtitle1" color="text.secondary" sx={{ fontWeight: 500, mt: 0.25 }}>
                            Configuration
                        </Typography>
                    </Box>

                {showToolbar && (
                    <Box sx={{display: "flex", gap: 1.5}}>
                        <Tooltip title="Export">
                            <Button
                                variant="outlined"
                                sx={{borderRadius: "10px", textTransform: "none", fontSize: "0.9rem", fontWeight: 600, minWidth: {xs: '44px', md: 'auto'}, px: {xs: 1.5, md: 2}}}
                                onClick={() => formRef.current?.exportJson()}
                            >
                                <Icon sx={{fontSize: '1.25rem'}}>file_download</Icon>
                                <Box component="span" sx={{display: {xs: 'none', md: 'inline'}, ml: 0.5}}>
                                    Export
                                </Box>
                            </Button>
                        </Tooltip>
                        <Tooltip title="Import">
                            <Button
                                variant="outlined"
                                sx={{borderRadius: "10px", textTransform: "none", fontSize: "0.9rem", fontWeight: 600, minWidth: {xs: '44px', md: 'auto'}, px: {xs: 1.5, md: 2}}}
                                onClick={() => formRef.current?.importClick()}
                            >
                                <Icon sx={{fontSize: '1.25rem'}}>file_upload</Icon>
                                <Box component="span" sx={{display: {xs: 'none', md: 'inline'}, ml: 0.5}}>
                                    Import
                                </Box>
                            </Button>
                        </Tooltip>
                        <Tooltip title="Save Configuration">
                            <Button
                                variant="contained"
                                className="gradient-btn"
                                sx={{
                                    minWidth: {xs: '44px', md: 'auto'},
                                    px: {xs: 1.5, md: 2},
                                }}
                                onClick={() => formRef.current?.submit()}
                            >
                                <Icon sx={{fontSize: '1.25rem'}}>save</Icon>
                                <Box component="span" sx={{display: {xs: 'none', md: 'inline'}, ml: 0.5}}>
                                    Save
                                </Box>
                            </Button>
                        </Tooltip>
                    </Box>
                )}
                </Box>
                )}

            {/* the config history lives in the drawer header; the name typed here is saved with it */}
            <TextField
                name="configuration-name"
                label="Configuration name"
                helperText="Saved with the configuration when you press Save; the run form and Config History show it."
                value={configName}
                onChange={(e) => setConfigName(e.target.value)}
                inputProps={{ maxLength: 255 }}
                fullWidth
                size="small"
                sx={{ mt: 2, mb: 3 }}
            />

            {configState?.description && (
                <Box
                    className="plugin-description"
                    sx={{
                        border: '1px solid',
                        borderColor: 'grey.300',
                        borderRadius: 2,
                        bgcolor: 'grey.100',
                        px: 2.5,
                        py: 1.5,
                        mb: 3,
                        fontFamily: 'monospace',
                    }}
                >
                    <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
                        {configState.description}
                    </ReactMarkdown>
                </Box>
            )}

            {featureFlags?.can_parse_config_from_dataset &&
                <Box sx={{ mt: 2 }}>
                    <InfoBanner message={"Select a dataset to derive the plugin config from."}/>
                    <InputLabel id="dataset-select-label">Dataset</InputLabel>
                    <Select
                        labelId="dataset-select-label"
                        fullWidth
                        className="plugin-config-select"
                        sx={{
                            '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                                borderColor: 'primary.main',
                            },
                        }}
                        MenuProps={{
                            PaperProps: {
                                className: 'plugin-config-menu',
                            },
                        }}
                        value={selectedDataset}
                        onChange={(e) => handleDatasetChange(e)}
                    >
                        {(project?.components ?? []).filter(c => c.component_type === 'dataset').map((dataset: AIComponent) => (
                            <MenuItem key={dataset.pid} value={dataset.pid}>{dataset.name}</MenuItem>
                        ))}
                    </Select>
                </Box>
            }

            {configState && plugin_pid &&
                <Box sx={{ mt: 2 }}>
                    <PluginConfigForm
                        ref={formRef}
                        key={plugin_pid + projectUUID}
                        pluginPID={plugin_pid}
                        pluginDisplayName={plugin?.display_name}
                        formSchema={configState.formSchema}
                        uiSchema={configState.uiSchema}
                        config={configState.config ?? {}}
                        projectConfigDefinitions={configState.project_config_definitions ?? []}
                        projectSettings={configState.project_configs ?? []}
                        projectSettingSelections={configState.project_config_selections ?? []}
                        onFormUpdate={(state) => setConfigOverride(prev => ({ ...(prev ?? projectPluginConfigState), ...state }))}
                        onSubmit={onSubmit}
                    />
                </Box>
            }
        </Box>
    );
});

export default PluginConfig
