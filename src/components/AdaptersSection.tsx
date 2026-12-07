/**
 * Adapters — the whole adapter catalogue (ADR 0009/0014/0015/0016), for reference.
 *
 * There is ONE adapter ABI with three ROLES: a **source** fetches the bytes /
 * holds a live address, a **reader** (a `data` adapter) parses bytes, and a
 * **translator** (an `endpoint` adapter) talks to a live service. A component
 * composes a source + a facet. The list is ordered by **role** (source → reader →
 * translator), then by package + class; each entry is named by its **class**
 * (with the adapter's label as a subtitle) and, when a class fills both roles,
 * shows its **Source** part and its **Reader/Translator** part separately and
 * labelled.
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
    className: string;
    roles: AdapterRole[];
    adapter: AdapterManifest;
}

/** The three adapter roles (ADR 0016): source | reader | endpoint (Translator). */
export type AdapterRole = 'source' | 'reader' | 'endpoint';

/** The display order of the roles (source → reader → translator). */
const SECTION_ORDER: AdapterRole[] = ['source', 'reader', 'endpoint'];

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

const ROLE_META: Record<AdapterRole, { label: string; section: string; color: 'secondary' | 'info' | 'success'; blurb: string }> = {
    source: { label: 'Source', section: 'Sources', color: 'success', blurb: 'fetches the bytes / holds a live address (the origin)' },
    reader: { label: 'Reader', section: 'Readers', color: 'info', blurb: 'parses the bytes (a file format)' },
    endpoint: { label: 'Translator', section: 'Translators', color: 'secondary', blurb: 'talks to a live service' },
};

/** The section an entry belongs to: its **facet** role (reader/translator) when it
 *  has one, else `source`. So a source + reader composite sits under Readers, a
 *  source-only origin under Sources. */
export function sectionRoleOf(row: AdapterRow): AdapterRole {
    return row.roles.find((r) => r === 'reader' || r === 'endpoint') ?? 'source';
}

function sourceLabelFor(source: string): string {
    switch (source) {
        case 'builtin': return 'Standard (plugin-interface)';
        case 'local': return 'Local package';
        case 'registry': return 'Registry package';
        default: return source || 'Unknown';
    }
}

/** Flatten the catalogue to **one row per adapter class**, ordered by role
 *  (source → reader → translator), then package + class. */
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
                    className: adapter.class || '',
                    roles: adapterRoles(adapter),
                    adapter,
                });
            }
        }
    }
    // Exactly one entry per class (a class is defined once).
    const seen = new Set<string>();
    const unique = rows.filter((r) => {
        const key = r.className || r.adapter.id;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
    const rank = (s: string) => (s === 'builtin' ? 0 : 1);
    const roleRank = (r: AdapterRow) => SECTION_ORDER.indexOf(sectionRoleOf(r));
    return unique.sort((a, b) => roleRank(a) - roleRank(b)
        || rank(a.source) - rank(b.source)
        || a.packageName.localeCompare(b.packageName)
        || (a.className || a.adapter.id).localeCompare(b.className || b.adapter.id));
}

/** The catalogue as the three role sections (source → reader → translator). */
export function adapterRoleSections(rows: AdapterRow[]): { role: AdapterRole; label: string; rows: AdapterRow[] }[] {
    return SECTION_ORDER
        .map((role) => ({ role, label: ROLE_META[role].section, rows: rows.filter((r) => sectionRoleOf(r) === role) }))
        .filter((section) => section.rows.length > 0);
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

/** The role-appropriate detail line. */
function RoleLine({ adapter, role }: { adapter: AdapterManifest; role: AdapterRole }) {
    if (role === 'endpoint') {
        const capabilities = Object.entries(adapter.capabilities ?? {}).filter(([, v]) => v).map(([k]) => k);
        return (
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
        );
    }
    if (role === 'reader') {
        return (
            <Typography variant="body2">
                <b>reads</b> {adapter.reads?.length ? adapter.reads.join(', ') : '—'}
                {'  →  '}
                <b>produces</b> {adapter.produces?.length ? adapter.produces.join(', ') : '—'}
            </Typography>
        );
    }
    return (
        <Typography variant="body2">
            <b>fetches bytes</b> — a component's <b>origin</b> (an upload, a URL, a plugin's own
            downloader).
        </Typography>
    );
}

/** One labelled role block (Source / Reader / Translator). */
function RoleBlock({ adapter, role }: { adapter: AdapterManifest; role: AdapterRole }) {
    const meta = ROLE_META[role];
    return (
        <Box>
            <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.25, flexWrap: 'wrap' }}>
                <Chip size="small" label={meta.label} color={meta.color} variant="filled" />
                <Typography variant="caption" color="text.secondary">{meta.blurb}</Typography>
            </Stack>
            <RoleLine adapter={adapter} role={role} />
        </Box>
    );
}

/** One adapter class entry: named by its **class**, with the label as a subtitle.
 *  A class that fills both roles shows its Source part and its facet part
 *  separately and labelled. */
function AdapterClass({ row }: { row: AdapterRow }) {
    const { adapter } = row;
    const inputs = declaredInputs(adapter);
    const hasSource = row.roles.includes('source');
    const facet = row.roles.find((r) => r === 'reader' || r === 'endpoint');
    const composite = hasSource && facet !== undefined;
    const orderedRoles = SECTION_ORDER.filter((r) => row.roles.includes(r));
    return (
        <Accordion disableGutters variant="outlined" sx={{ '&:before': { display: 'none' } }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Stack direction="row" spacing={1} alignItems="baseline" sx={{ flexWrap: 'wrap', rowGap: 0.5, minWidth: 0 }}>
                    {/* The class name is the primary entry name; the label is a subtitle. */}
                    <Typography fontWeight={700} sx={{ fontFamily: 'monospace' }}>{row.className || adapter.id}</Typography>
                    {adapter.label && (
                        <Typography variant="caption" color="text.secondary">{adapter.label}</Typography>
                    )}
                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                        {row.packageName} · {row.packageVersion}
                    </Typography>
                    {orderedRoles.map((r) => (
                        <Chip key={r} size="small" label={ROLE_META[r].label} color={ROLE_META[r].color} variant="outlined" />
                    ))}
                </Stack>
            </AccordionSummary>
            <AccordionDetails>
                <Stack spacing={0.75}>
                    {composite ? (
                        <>
                            <RoleBlock adapter={adapter} role="source" />
                            <Divider><Chip size="small" label="+ facet" variant="outlined" /></Divider>
                            <RoleBlock adapter={adapter} role={facet} />
                        </>
                    ) : (
                        <RoleBlock adapter={adapter} role={orderedRoles[0] ?? 'reader'} />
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
                        <Typography variant="caption" color="text.secondary">
                            {adapter.module}{adapter.class ? `.${adapter.class}` : ''}
                        </Typography>
                    )}
                </Stack>
            </AccordionDetails>
        </Accordion>
    );
}

/** The composition the roles express (ADR 0016), stated up front. */
function CompositionExplainer() {
    return (
        <Card variant="outlined" sx={{ mb: 2 }}>
            <CardContent sx={{ py: 1.5 }}>
                <Typography variant="subtitle2" gutterBottom>
                    A component is a SOURCE + a FACET (a READER or a TRANSLATOR)
                </Typography>
                <Stack spacing={0.5}>
                    <Typography variant="body2">
                        <b>Source</b> — fetches the bytes / holds a live address: an uploaded file, a URL,
                        a plugin's own downloader.
                    </Typography>
                    <Typography variant="body2">
                        <b>Reader</b> — parses those bytes (a <i>file format</i>: CSV, Parquet, ONNX, …);
                        a <b>translator</b> — talks to a live service (OpenAI, A2A, REST, …).
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        The reader is <b>derived from the file format</b> and the translator from the
                        protocol. An adapter class may fill <b>one or both roles</b>; a class that fills both
                        shows its <b>Source</b> and its <b>Reader/Translator</b> parts side by side.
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

    const sections = adapterRoleSections(adapterRows(data));

    return (
        <Box sx={{ mt: 6 }}>
            <Typography component="h2" variant="h4" gutterBottom>Adapters</Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 2 }}>
                One adapter ABI, ordered by role: <b>sources</b> first, then <b>readers</b>, then
                {' '}<b>translators</b>; within a role, by package and class. Each entry is named by its
                class; an adapter class may fill one role or several.
                {data?.abi_version && (
                    <Chip size="small" label={`ABI ${data.abi_version}`} sx={{ ml: 1 }} variant="outlined" />
                )}
            </Typography>

            <CompositionExplainer />

            {isPending && <Typography color="text.secondary">Loading adapters…</Typography>}
            {error && <Typography color="error">Could not load the adapter catalogue.</Typography>}

            {!isPending && !error && (
                <Stack spacing={2.5}>
                    {sections.map((section) => (
                        <Box key={section.role}>
                            <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 0.5 }}>
                                {section.label} ({section.rows.length})
                            </Typography>
                            <Card variant="outlined" className="gradient-card">
                                <CardContent sx={{ py: 1 }}>
                                    <Stack spacing={1}>
                                        {section.rows.map(r => <AdapterClass key={`${r.packageName}:${r.className || r.adapter.id}`} row={r} />)}
                                    </Stack>
                                </CardContent>
                            </Card>
                        </Box>
                    ))}
                </Stack>
            )}
        </Box>
    );
}
