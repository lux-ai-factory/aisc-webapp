/**
 * Adapters — the whole adapter catalogue (ADR 0009), for reference.
 *
 * Lists every adapter the platform can run: the standard library shipped in
 * `aisc-plugin-interface` and the ones discovered by the plugin-manager in
 * plugin packages. They are distinguished by source, and each shows what it
 * reads/produces (data) or speaks/serves (endpoint) plus its config schema.
 */
import { useQuery } from '@tanstack/react-query';
import {
    Accordion, AccordionDetails, AccordionSummary, Box, Card, CardContent, Chip, Divider,
    Stack, Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { getAdapterCatalogue, AdapterCatalogue, AdapterManifest } from '../api/api.tsx';

export interface AdapterRow {
    source: string;
    sourceLabel: string;
    packageName: string;
    packageVersion: string;
    adapter: AdapterManifest;
}

function sourceLabelFor(source: string): string {
    switch (source) {
        case 'builtin': return 'Standard (plugin-interface)';
        case 'local': return 'Plugin (local)';
        case 'registry': return 'Plugin (registry)';
        default: return source || 'Unknown';
    }
}

/** Flatten the catalogue to one row per adapter, standard first. */
export function adapterRows(catalogue: AdapterCatalogue | undefined): AdapterRow[] {
    if (!catalogue?.packages) return [];
    const rows: AdapterRow[] = [];
    for (const [packageName, versions] of Object.entries(catalogue.packages)) {
        for (const [packageVersion, entry] of Object.entries(versions)) {
            const source = entry.source ?? 'unknown';
            for (const adapter of entry.adapters ?? []) {
                rows.push({
                    source,
                    sourceLabel: sourceLabelFor(source),
                    packageName,
                    packageVersion,
                    adapter,
                });
            }
        }
    }
    const rank = (s: string) => (s === 'builtin' ? 0 : 1);
    return rows.sort((a, b) => rank(a.source) - rank(b.source)
        || a.packageName.localeCompare(b.packageName)
        || a.adapter.id.localeCompare(b.adapter.id));
}

function schemaFields(adapter: AdapterManifest): { name: string; type: string; required: boolean }[] {
    const schema = adapter.config_schema as { properties?: Record<string, { type?: string }>; required?: string[] } | undefined;
    const required = new Set(schema?.required ?? []);
    return Object.entries(schema?.properties ?? {}).map(([name, prop]) => ({
        name,
        type: prop?.type ?? 'any',
        required: required.has(name),
    }));
}

function AdapterDetails({ row }: { row: AdapterRow }) {
    const { adapter } = row;
    const isData = adapter.kind === 'data';
    const fields = schemaFields(adapter);
    const capabilities = Object.entries(adapter.capabilities ?? {}).filter(([, v]) => v).map(([k]) => k);

    return (
        <Accordion disableGutters variant="outlined" sx={{ '&:before': { display: 'none' } }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: 'wrap', rowGap: 0.5, minWidth: 0 }}>
                    <Typography fontWeight={600} sx={{ mr: 0.5 }}>{adapter.label || adapter.id}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>{adapter.id}</Typography>
                    <Chip size="small" label={isData ? 'Data' : 'Endpoint'}
                        color={isData ? 'info' : 'secondary'} variant="filled" />
                    <Chip size="small" label={row.sourceLabel}
                        color={row.source === 'builtin' ? 'default' : 'primary'} variant="outlined" />
                    {row.source !== 'builtin' && (
                        <Typography variant="caption" color="text.secondary">{row.packageName} v{row.packageVersion}</Typography>
                    )}
                </Stack>
            </AccordionSummary>
            <AccordionDetails>
                <Stack spacing={0.75}>
                    {isData ? (
                        <Typography variant="body2">
                            <b>reads</b> {adapter.reads?.length ? adapter.reads.join(', ') : '—'}
                            {'  →  '}
                            <b>produces</b> {adapter.produces?.length ? adapter.produces.join(', ') : '—'}
                        </Typography>
                    ) : (
                        <>
                            <Typography variant="body2">
                                <b>speaks</b> {adapter.speaks || '—'}
                                {'  →  '}
                                <b>serves</b> {adapter.serves?.length ? adapter.serves.join(', ') : '—'}
                                {adapter.passthrough ? '  ·  passthrough' : ''}
                            </Typography>
                            {capabilities.length > 0 && (
                                <Stack direction="row" spacing={0.5} alignItems="center" sx={{ flexWrap: 'wrap' }}>
                                    <Typography variant="caption" color="text.secondary">capabilities:</Typography>
                                    {capabilities.map(c => <Chip key={c} size="small" label={c} variant="outlined" />)}
                                </Stack>
                            )}
                        </>
                    )}
                    <Divider sx={{ my: 0.5 }} />
                    <Typography variant="caption" color="text.secondary">Configuration</Typography>
                    {fields.length === 0 ? (
                        <Typography variant="body2">No configuration — this adapter takes none.</Typography>
                    ) : (
                        <Stack spacing={0.25}>
                            {fields.map(f => (
                                <Typography key={f.name} variant="body2" sx={{ fontFamily: 'monospace' }}>
                                    {f.name}: {f.type}{f.required ? ' (required)' : ''}
                                </Typography>
                            ))}
                        </Stack>
                    )}
                    {adapter.module && (
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
                            {adapter.module}{adapter.class ? `.${adapter.class}` : ''}
                        </Typography>
                    )}
                </Stack>
            </AccordionDetails>
        </Accordion>
    );
}

export default function AdaptersSection() {
    const { data, isPending, error } = useQuery({
        queryKey: ['adapterCatalogue'],
        queryFn: getAdapterCatalogue,
    });

    const rows = adapterRows(data);
    const builtin = rows.filter(r => r.source === 'builtin');
    const plugins = rows.filter(r => r.source !== 'builtin');

    return (
        <Box sx={{ mt: 6 }}>
            <Typography component="h2" variant="h4" gutterBottom>Adapters</Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 2 }}>
                Every adapter the platform can run: the standard library shipped with the plugin
                interface, and the ones discovered in plugin packages. An adapter turns a file into
                the value a plugin reads (data), or a target's protocol into the face a plugin speaks
                (endpoint).
                {data?.abi_version && (
                    <Chip size="small" label={`ABI ${data.abi_version}`} sx={{ ml: 1 }} variant="outlined" />
                )}
            </Typography>

            {isPending && <Typography color="text.secondary">Loading adapters…</Typography>}
            {error && <Typography color="error">Could not load the adapter catalogue.</Typography>}

            {!isPending && !error && (
                <Stack spacing={2}>
                    <Box>
                        <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 0.5 }}>
                            Standard ({builtin.length})
                        </Typography>
                        <Card variant="outlined" className="gradient-card">
                            <CardContent sx={{ py: 1 }}>
                                <Stack spacing={1}>
                                    {builtin.map(r => <AdapterDetails key={`${r.packageName}:${r.adapter.id}`} row={r} />)}
                                </Stack>
                            </CardContent>
                        </Card>
                    </Box>
                    <Box>
                        <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 0.5 }}>
                            Plugin packages ({plugins.length})
                        </Typography>
                        {plugins.length === 0 ? (
                            <Typography color="text.secondary">No plugin ships an adapter.</Typography>
                        ) : (
                            <Card variant="outlined" className="gradient-card">
                                <CardContent sx={{ py: 1 }}>
                                    <Stack spacing={1}>
                                        {plugins.map(r => <AdapterDetails key={`${r.packageName}:${r.adapter.id}`} row={r} />)}
                                    </Stack>
                                </CardContent>
                            </Card>
                        )}
                    </Box>
                </Stack>
            )}
        </Box>
    );
}
