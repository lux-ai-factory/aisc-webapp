/**
 * Adapters — the whole adapter catalogue (ADR 0009/0014/0015/0016), for reference.
 *
 * There is ONE adapter ABI with three ROLES laid out as **two columns**: a
 * **source** (column 1) fetches the bytes / holds a live address; a **reader**
 * (column 2, a `data` adapter) parses bytes or a **translator** (column 2, an
 * `endpoint` adapter) talks to a live service. A component composes one source +
 * one facet. An adapter may fill **both** columns (one class, two roles): it is
 * shown on one row spanning the two columns, marked as defined together in its
 * package.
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

/** The three adapter roles (ADR 0016): source | reader | endpoint (Translator). */
export type AdapterRole = 'source' | 'reader' | 'endpoint';

/** A raw role/kind string as a UI role. `data` adapters are **readers**. */
function normalizeRole(role: string | undefined): AdapterRole {
    if (role === 'endpoint') return 'endpoint';
    if (role === 'source') return 'source';
    return 'reader';
}

/** The role an adapter kind plays (the primary role; back-compat). */
export function roleOf(kind: string | undefined): AdapterRole {
    return normalizeRole(kind ?? 'data');
}

/** Every role an adapter fills (ADR 0016): its declared `roles`, else `[kind]`. */
export function adapterRoles(adapter: AdapterManifest): AdapterRole[] {
    const raw = adapter.roles?.length ? adapter.roles : [adapter.kind];
    return Array.from(new Set(raw.map(normalizeRole)));
}

/** The facet role of an adapter (reader/translator), if any. */
function facetRole(roles: AdapterRole[]): AdapterRole | undefined {
    return roles.find((r) => r === 'reader' || r === 'endpoint');
}

const ROLE_META: Record<AdapterRole, { label: string; color: 'secondary' | 'info' | 'success'; blurb: string }> = {
    source: { label: 'Source', color: 'success', blurb: 'fetches the bytes / holds a live address (the origin)' },
    reader: { label: 'Reader', color: 'info', blurb: 'parses the bytes (a file format)' },
    endpoint: { label: 'Translator', color: 'secondary', blurb: 'talks to a live service' },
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

/** The package marker: where this adapter comes from (always visible). */
function PackageLine({ row }: { row: AdapterRow }) {
    return (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            {row.sourceLabel}
            {row.source !== 'builtin' ? ` · ${row.packageName} v${row.packageVersion}` : ''}
        </Typography>
    );
}

/** One role's card: the role chip, the role-appropriate detail and, on the
 *  primary card, the declared inputs. */
function AdapterCard({ row, role, showInputs, composite }: { row: AdapterRow; role: AdapterRole; showInputs: boolean; composite?: boolean }) {
    const { adapter } = row;
    const meta = ROLE_META[role];
    const capabilities = Object.entries(adapter.capabilities ?? {}).filter(([, v]) => v).map(([k]) => k);
    const inputs = declaredInputs(adapter);

    return (
        <Accordion disableGutters variant="outlined" sx={{ '&:before': { display: 'none' }, height: '100%' }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: 'wrap', rowGap: 0.5, minWidth: 0 }}>
                    <Typography fontWeight={600} sx={{ mr: 0.5 }}>{adapter.label || adapter.id}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>{adapter.id}</Typography>
                    <Chip size="small" label={meta.label} color={meta.color} variant="filled" />
                    {composite && <Chip size="small" label="both columns" color="primary" variant="outlined" />}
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
                            <b>fetches bytes</b> — the component's <b>origin</b> (an upload, a URL, a
                            plugin's own downloader){composite ? ', and parses them too' : ''}. The facet
                            {' '}(reader / translator) is chosen from the other column.
                        </Typography>
                    )}
                    {showInputs && (
                        <>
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
                        </>
                    )}
                    <Divider sx={{ my: 0.5 }} />
                    <PackageLine row={row} />
                    {adapter.module && (
                        <Typography variant="caption" color="text.secondary">
                            {adapter.module}{adapter.class ? `.${adapter.class}` : ''}
                        </Typography>
                    )}
                </Stack>
            </AccordionDetails>
        </Accordion>
    );
}

/** One adapter as a row of the two-column grid: the source on the left, the
 *  facet on the right. A composite adapter fills both cells and is marked as one
 *  class (defined together in its package). */
function AdapterRowView({ row }: { row: AdapterRow }) {
    const roles = adapterRoles(row.adapter);
    const hasSource = roles.includes('source');
    const facet = facetRole(roles);
    const composite = hasSource && facet !== undefined;
    return (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1, alignItems: 'stretch' }}>
            {composite && (
                <Typography variant="caption" color="primary" sx={{ gridColumn: '1 / -1' }}>
                    {row.adapter.label || row.adapter.id} — one adapter, two columns · defined together in {row.packageName}
                </Typography>
            )}
            <Box sx={{ minWidth: 0 }}>
                {hasSource && <AdapterCard row={row} role="source" showInputs composite={composite} />}
            </Box>
            <Box sx={{ minWidth: 0 }}>
                {facet && <AdapterCard row={row} role={facet} showInputs={!hasSource} composite={composite} />}
            </Box>
        </Box>
    );
}

/** The two-column header (SOURCE | READER / TRANSLATOR). */
function ColumnHeader() {
    return (
        <Box sx={{ display: { xs: 'none', md: 'grid' }, gridTemplateColumns: '1fr 1fr', gap: 1, mb: 0.5 }}>
            <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ letterSpacing: 0.5 }}>SOURCE</Typography>
            <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ letterSpacing: 0.5 }}>READER / TRANSLATOR</Typography>
        </Box>
    );
}

function AdapterPackageCard({ rows }: { rows: AdapterRow[] }) {
    return (
        <Card variant="outlined" className="gradient-card">
            <CardContent sx={{ py: 1 }}>
                <ColumnHeader />
                <Stack spacing={1}>
                    {rows.map(r => <AdapterRowView key={`${r.packageName}:${r.adapter.id}`} row={r} />)}
                </Stack>
            </CardContent>
        </Card>
    );
}

/** The composition the columns express (ADR 0016), stated up front. */
function CompositionExplainer() {
    return (
        <Card variant="outlined" sx={{ mb: 2 }}>
            <CardContent sx={{ py: 1.5 }}>
                <Typography variant="subtitle2" gutterBottom>
                    A component is a SOURCE + a FACET (a READER or a TRANSLATOR)
                </Typography>
                <Stack spacing={0.5}>
                    <Typography variant="body2">
                        <b>Source</b> (column 1) — fetches the bytes / holds a live address: an uploaded
                        file, a URL, a plugin's own downloader.
                    </Typography>
                    <Typography variant="body2">
                        <b>Reader</b> — parses those bytes (a <i>file format</i>: CSV, Parquet, ONNX, …);
                        a <b>translator</b> — talks to a live service (OpenAI, A2A, REST, …).
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        The reader is <b>derived from the file format</b> and the translator from the
                        protocol. An adapter may define <b>one or both columns</b>; when it defines both,
                        it appears on one row spanning the two columns, marked as defined together in its
                        package.
                    </Typography>
                </Stack>
            </CardContent>
        </Card>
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
                One adapter ABI, shown as two columns. A <b>source</b> fetches the bytes; a <b>reader</b>
                {' '}parses a file and a <b>translator</b> talks to a live service. An adapter may fill
                one column or both.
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
                        <AdapterPackageCard rows={builtin} />
                    </Box>
                    <Box>
                        <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 0.5 }}>
                            Packages ({plugins.length})
                        </Typography>
                        {plugins.length === 0 ? (
                            <Typography color="text.secondary">No package ships an adapter.</Typography>
                        ) : (
                            <AdapterPackageCard rows={plugins} />
                        )}
                    </Box>
                </Stack>
            )}
        </Box>
    );
}
