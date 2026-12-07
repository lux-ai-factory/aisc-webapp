/**
 * Adapters — the whole adapter catalogue (ADR 0009/0014/0015), for reference.
 *
 * There is ONE adapter ABI with three ROLES: a **source** fetches bytes (an
 * origin), a **reader** (a `data` adapter) parses bytes (a file format), and an
 * **endpoint** talks to a live service. A data component composes a source + a
 * reader; an endpoint stands alone. The list groups each package's adapters by
 * role, so it is obvious that some adapters are sources only, some readers only,
 * some endpoints.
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

/** The three adapter roles (ADR 0015): source | reader (data) | endpoint. */
export type AdapterRole = 'endpoint' | 'reader' | 'source';

/** The role an adapter kind plays. `data` adapters are **readers**. */
export function roleOf(kind: string | undefined): AdapterRole {
    if (kind === 'endpoint') return 'endpoint';
    if (kind === 'source') return 'source';
    return 'reader';
}

const ROLE_ORDER: AdapterRole[] = ['endpoint', 'reader', 'source'];

const ROLE_META: Record<AdapterRole, { label: string; color: 'secondary' | 'info' | 'success'; blurb: string }> = {
    endpoint: { label: 'Endpoint', color: 'secondary', blurb: 'talks to a live service' },
    reader: { label: 'Reader', color: 'info', blurb: 'parses bytes (a file format)' },
    source: { label: 'Source', color: 'success', blurb: 'fetches bytes (an origin)' },
};

function sourceLabelFor(source: string): string {
    switch (source) {
        case 'builtin': return 'Standard (plugin-interface)';
        case 'local': return 'Local package';
        case 'registry': return 'Registry package';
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

/** The declared form (ADR 0010): the adapter's explicit `inputs`, else the inferred
 *  config-schema fields. */
function declaredInputs(adapter: AdapterManifest): { key: string; label: string; type: string; required: boolean; secret: boolean }[] {
    if (adapter.inputs?.length) {
        return adapter.inputs.map(i => ({
            key: i.key,
            label: i.label || i.key,
            type: i.widget,
            required: Boolean(i.required),
            secret: i.target === 'secret' || Boolean(i.secret),
        }));
    }
    return schemaFields(adapter).map(f => ({ key: f.name, label: f.name, type: f.type, required: f.required, secret: false }));
}

function AdapterDetails({ row }: { row: AdapterRow }) {
    const { adapter } = row;
    const role = roleOf(adapter.kind);
    const meta = ROLE_META[role];
    const capabilities = Object.entries(adapter.capabilities ?? {}).filter(([, v]) => v).map(([k]) => k);
    const inputs = declaredInputs(adapter);

    return (
        <Accordion disableGutters variant="outlined" sx={{ '&:before': { display: 'none' } }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: 'wrap', rowGap: 0.5, minWidth: 0 }}>
                    <Typography fontWeight={600} sx={{ mr: 0.5 }}>{adapter.label || adapter.id}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>{adapter.id}</Typography>
                    <Chip size="small" label={meta.label} color={meta.color} variant="filled" />
                    <Chip size="small" label={row.sourceLabel}
                        color={row.source === 'builtin' ? 'default' : 'primary'} variant="outlined" />
                    {row.source !== 'builtin' && (
                        <Typography variant="caption" color="text.secondary">{row.packageName} v{row.packageVersion}</Typography>
                    )}
                </Stack>
            </AccordionSummary>
            <AccordionDetails>
                <Stack spacing={0.75}>
                    <Typography variant="caption" color="text.secondary">{meta.blurb}</Typography>
                    {role === 'endpoint' && (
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
                    {role === 'reader' && (
                        <Typography variant="body2">
                            <b>reads</b> {adapter.reads?.length ? adapter.reads.join(', ') : '—'}
                            {'  →  '}
                            <b>produces</b> {adapter.produces?.length ? adapter.produces.join(', ') : '—'}
                        </Typography>
                    )}
                    {role === 'source' && (
                        <Typography variant="body2">
                            <b>fetches bytes</b> — a data component's <b>origin</b> (an upload, a URL, a
                            plugin's own downloader). It has no reads/speaks of its own; the component's
                            <b> reader</b> is chosen separately from the file format.
                        </Typography>
                    )}
                    <Divider sx={{ my: 0.5 }} />
                    <Typography variant="caption" color="text.secondary">{inputs.length > 0 ? 'Declared inputs' : 'Configuration'}</Typography>
                    {inputs.length === 0 ? (
                        <Typography variant="body2">No configuration — this adapter takes none.</Typography>
                    ) : (
                        <Stack spacing={0.25}>
                            {inputs.map(f => (
                                <Typography key={f.key} variant="body2" sx={{ fontFamily: 'monospace' }}>
                                    {f.label}: {f.type}{f.required ? ' (required)' : ''}{f.secret ? ' · secret' : ''}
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

/** The composition the roles express (ADR 0014/0015), stated up front. */
function CompositionExplainer() {
    return (
        <Card variant="outlined" sx={{ mb: 2 }}>
            <CardContent sx={{ py: 1.5 }}>
                <Typography variant="subtitle2" gutterBottom>
                    A data component is a SOURCE + a READER
                </Typography>
                <Stack spacing={0.5}>
                    <Typography variant="body2">
                        <b>Source</b> — fetches the bytes (an <i>origin</i>): an uploaded file, a URL, a
                        plugin's own downloader.
                    </Typography>
                    <Typography variant="body2">
                        <b>Reader</b> — parses those bytes (a <i>file format</i>): CSV, Parquet, ONNX, ….
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        The reader is <b>derived from the file format</b> when the source does not pin one,
                        and can be overridden later; a reader with no source is fed by the component's
                        source. An <b>endpoint</b> is different: it talks to a live service during a run
                        (via the run door) and is never composed with a reader.
                    </Typography>
                </Stack>
            </CardContent>
        </Card>
    );
}

/** The adapters of one package section, grouped by role. */
function RoleGroups({ rows }: { rows: AdapterRow[] }) {
    return (
        <Stack spacing={1.5}>
            {ROLE_ORDER.map(role => {
                const group = rows.filter(r => roleOf(r.adapter.kind) === role);
                if (group.length === 0) return null;
                const meta = ROLE_META[role];
                return (
                    <Box key={role}>
                        <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mb: 0.75 }}>
                            <Chip size="small" label={meta.label} color={meta.color} variant="filled" />
                            <Typography variant="caption" color="text.secondary">
                                {group.length} · {meta.blurb}
                            </Typography>
                        </Stack>
                        <Stack spacing={1}>
                            {group.map(r => <AdapterDetails key={`${r.packageName}:${r.adapter.id}`} row={r} />)}
                        </Stack>
                    </Box>
                );
            })}
        </Stack>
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
                One adapter ABI with three roles. A <b>reader</b> parses a file into the value a plugin
                reads; a <b>source</b> fetches the bytes (a data component's origin); an <b>endpoint</b>
                turns a target's protocol into the face a plugin speaks. They are grouped by role below.
                {data?.abi_version && (
                    <Chip size="small" label={`ABI ${data.abi_version}`} sx={{ ml: 1 }} variant="outlined" />
                )}
            </Typography>

            <CompositionExplainer />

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
                                <RoleGroups rows={builtin} />
                            </CardContent>
                        </Card>
                    </Box>
                    <Box>
                        <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 0.5 }}>
                            Packages ({plugins.length})
                        </Typography>
                        {plugins.length === 0 ? (
                            <Typography color="text.secondary">No package ships an adapter.</Typography>
                        ) : (
                            <Card variant="outlined" className="gradient-card">
                                <CardContent sx={{ py: 1 }}>
                                    <RoleGroups rows={plugins} />
                                </CardContent>
                            </Card>
                        )}
                    </Box>
                </Stack>
            )}
        </Box>
    );
}
