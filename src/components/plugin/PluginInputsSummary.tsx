/**
 * Compact summary of the inputs a plugin expects, for its card on the plugins
 * page. One chip per declared input slot (its label, with a tooltip naming the
 * accepted value types/faces). Shares the react-query cache with the evaluation
 * form (`['inputDefinitions', pid]`), so it fetches once per plugin.
 */
import { useQuery } from '@tanstack/react-query';
import { Box, Chip, Stack, Tooltip, Typography } from '@mui/material';
import { getPluginInputDefinitions } from '../../api/api.tsx';
import { PluginInputDefinition } from '../../models/models.tsx';

function tooltipFor(def: PluginInputDefinition): string {
    const accepts = def.accepts && def.accepts.length > 0 ? ` · accepts ${def.accepts.join(', ')}` : '';
    const roles = def.roles && def.roles.length > 0 ? ` · roles ${def.roles.join(', ')}` : '';
    return `${def.name} · ${def.input_type}${accepts}${roles}${def.required ? ' · required' : ' · optional'}`;
}

export default function PluginInputsSummary({ pluginPid }: { pluginPid?: string }) {
    const { data: definitions } = useQuery({
        queryKey: ['inputDefinitions', pluginPid],
        queryFn: () => getPluginInputDefinitions(pluginPid!!),
        enabled: !!pluginPid,
        staleTime: 60_000,
    });

    if (!definitions) return null;

    return (
        <Box sx={{ mt: 0.5 }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                Inputs ({definitions.length})
            </Typography>
            {definitions.length === 0 ? (
                <Typography variant="caption" color="text.secondary">No inputs.</Typography>
            ) : (
                <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
                    {definitions.map((def) => (
                        <Tooltip key={def.name} title={tooltipFor(def)} placement="top" arrow>
                            <Chip
                                size="small"
                                label={`${def.label || def.name}${def.required ? ' *' : ''}`}
                                variant={def.required ? 'filled' : 'outlined'}
                                color={def.required ? 'primary' : 'default'}
                                sx={{ height: 22, fontWeight: 500 }}
                            />
                        </Tooltip>
                    ))}
                </Stack>
            )}
        </Box>
    );
}
