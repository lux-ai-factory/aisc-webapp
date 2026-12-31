import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import AppDialog from '../components/AppDialog';
import {
    DEFAULT_LOGO_LIMIT,
    FONT_CHOICES,
    MARKING_CHOICES,
} from '../components/ReportSettings';
import { useProject } from '../context/ProjectContext';
import {
    cleanSections,
    createReportLayout,
    createReportLook,
    deleteReport,
    deleteReportLayout,
    deleteReportLook,
    downloadJsonFile,
    downloadReportDocument,
    downloadReportPdf,
    duplicateReportLayout,
    exportReportLayout,
    exportReportLook,
    generateReport,
    getReportBlockTypes,
    getReportSettings,
    importReportLayout,
    importReportLook,
    listReportLayouts,
    listReportLooks,
    listReports,
    listSystemVersions,
    openReportDocument,
    previewReportLayout,
    setReportSettings,
    updateReportLayout,
    updateReportLook,
    type BlockType,
    type BlockTypeGroup,
    type LayoutPreview,
    type PastReport,
    type ReportBlock,
    type ReportLayout,
    type ReportLook,
    type ReportLookPayload,
    type ReportSettings,
} from '../lib/report';
import type { SystemVersion } from '../lib/qualification';
import { listAllRuns, type SandboxRun } from '../lib/sandbox';
import './ReportPage.css';
import ReportSettingsForm, { type ReportSettingsDraft } from '../components/ReportSettings';

interface DraftLayout {
    id?: string;
    name: string;
    description: string;
    blocks: ReportBlock[];
    show_index: boolean;
    numbering: boolean;
    look_id: string;
    built_in: boolean;
}

interface DraftLook extends ReportLookPayload {
    id?: string;
}

type ConfirmState = {
    title: string;
    message: string;
    action: () => Promise<void>;
};

const newInstanceId = (): string =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

function settingsToDraft(settings: ReportSettings | null): ReportSettingsDraft {
    const fmt = settings?.default_format;
    return {
        default_format: fmt === 'docx' || fmt === 'html' ? fmt : 'pdf',
        default_sections: cleanSections(settings?.default_sections ?? []),
        report_title: settings?.report_title ?? '',
        subtitle: settings?.subtitle ?? '',
        primary_color: settings?.primary_color ?? '#000fdf',
        accent_color: settings?.accent_color ?? '#ff007e',
        font: settings?.font ?? 'inter',
        font_size_pt: settings?.font_size_pt ?? 11,
        header_text: settings?.header_text ?? '',
        footer_text: settings?.footer_text ?? '',
        marking: settings?.marking ?? 'none',
        show_document_id: settings?.show_document_id ?? false,
        logo: settings?.logo ?? null,
    };
}

function layoutToDraft(layout: ReportLayout): DraftLayout {
    return {
        id: layout.id,
        name: layout.name,
        description: layout.description ?? '',
        blocks: (layout.blocks ?? []).map((b) => ({ ...b, options: { ...(b.options ?? {}) } })),
        show_index: layout.show_index,
        numbering: layout.numbering,
        look_id: layout.look_id ?? '',
        built_in: Boolean(layout.built_in),
    };
}

function emptyLook(): DraftLook {
    return {
        name: '',
        font: 'inter',
        font_size_pt: 10,
        primary_color: '#000fdf',
        accent_color: '#ff007e',
        header_text: '',
        footer_text: '',
        marking: 'none',
        show_document_id: false,
        logo: null,
    };
}

function lookToDraft(look: ReportLook): DraftLook {
    return {
        id: look.id,
        name: look.name,
        font: look.font,
        font_size_pt: look.font_size_pt,
        primary_color: look.primary_color,
        accent_color: look.accent_color,
        header_text: look.header_text ?? '',
        footer_text: look.footer_text ?? '',
        marking: look.marking || 'none',
        show_document_id: Boolean(look.show_document_id),
        logo: look.logo ?? null,
    };
}

function readFileText(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('could not read the file'));
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.readAsText(file);
    });
}

function readLogo(file: File): Promise<{ mime: string; data_base64: string }> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('could not read the logo'));
        reader.onload = () => {
            const dataUrl = String(reader.result ?? '');
            resolve({
                mime: file.type || 'image/png',
                data_base64: dataUrl.slice(dataUrl.indexOf(',') + 1),
            });
        };
        reader.readAsDataURL(file);
    });
}

function filenameFor(name: string, fallback: string): string {
    const base = (name || fallback).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return `${base || fallback}.json`;
}

function runText(run: SandboxRun): string {
    const plugins = (run.evaluation_plugins ?? [])
        .map((p) => p.display_name || p.name)
        .filter((n): n is string => Boolean(n));
    return plugins.length > 0 ? plugins.join(', ') : run.task || 'Evaluation';
}

function fontLabel(id: string): string {
    return FONT_CHOICES.find((f) => f.id === id)?.label ?? id;
}

function markingLabel(id: string): string {
    return MARKING_CHOICES.find((m) => m.id === id)?.label ?? id;
}

function ReportLookSample({ look }: { look: Pick<ReportLook, 'name' | 'font' | 'font_size_pt' | 'primary_color' | 'accent_color' | 'logo' | 'header_text' | 'footer_text' | 'marking'> }) {
    return (
        <div
            className="guided-report-look-sample"
            style={{ '--look-primary': look.primary_color, '--look-accent': look.accent_color } as CSSProperties}
        >
            {look.logo && (
                <img
                    src={`data:${look.logo.mime};base64,${look.logo.data_base64}`}
                    alt={`${look.name || 'Look'} logo`}
                    className="guided-report-look-logo"
                />
            )}
            <h3>{look.name || 'Untitled look'}</h3>
            <p className="guided-report-look-meta">
                {fontLabel(look.font)} · {look.font_size_pt} pt · {markingLabel(look.marking)}
            </p>
            <p className="guided-report-swatches">
                <span className="guided-report-swatch" style={{ background: look.primary_color }} />
                {look.primary_color}
                <span className="guided-report-swatch" style={{ background: look.accent_color }} />
                {look.accent_color}
            </p>
            <p className="guided-report-look-summary">
                {look.header_text ? `Header: ${look.header_text}` : 'Default header'}
                {' · '}
                {look.footer_text ? `Footer: ${look.footer_text}` : 'Default footer'}
            </p>
        </div>
    );
}

function ReportsList({
    reports,
    onOpen,
    onDownloadPdf,
    onDownloadPrimary,
    onDelete,
}: {
    reports: PastReport[];
    onOpen: (report: PastReport) => void;
    onDownloadPdf: (report: PastReport) => void;
    onDownloadPrimary: (report: PastReport) => void;
    onDelete: (report: PastReport) => void;
}) {
    return (
        <section className="guided-report-panel" data-testid="guided-report-history">
            <div className="guided-report-panel-head">
                <h2>Generated reports</h2>
            </div>
            {reports.length === 0 ? (
                <p className="guided-report-hint">No report generated yet.</p>
            ) : (
                <div className="guided-report-report-grid">
                    {reports.map((report) => {
                        const pending = report.status === 'pending';
                        const failed = report.status === 'failed';
                        const openable = !pending && !failed;
                        const label = report.period || 'Report';
                        const fmt = (report.format || 'pdf').toLowerCase();
                        return (
                            <article
                                key={report.pid}
                                className="guided-report-report-card"
                                data-testid={`report-card-${report.pid}`}
                            >
                                <div className="guided-report-report-card-head">
                                    <h3>{label}</h3>
                                    <div className="guided-report-chips">
                                        {typeof report.version === 'number' && (
                                            <span className="guided-report-chip">v{report.version}</span>
                                        )}
                                        <span className="guided-report-chip guided-report-chip--format">
                                            {fmt.toUpperCase()}
                                        </span>
                                        {pending && (
                                            <span className="guided-report-chip guided-report-chip--pending">
                                                Generating…
                                            </span>
                                        )}
                                        {failed && (
                                            <span className="guided-report-chip guided-report-chip--error">
                                                Failed
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <p className="guided-report-caption">
                                    {report.status}
                                    {' · '}
                                    {(report.created_at ?? '').replace('T', ' ').slice(0, 16)}
                                </p>
                                {report.evaluations && report.evaluations.length > 0 && (
                                    <div className="guided-report-chips">
                                        {report.evaluations.slice(0, 4).map((ev) => (
                                            <span key={ev.pid} className="guided-report-chip">
                                                #{ev.pid.slice(0, 8)}
                                            </span>
                                        ))}
                                        {report.evaluations.length > 4 && (
                                            <span className="guided-report-chip">
                                                +{report.evaluations.length - 4}
                                            </span>
                                        )}
                                    </div>
                                )}
                                <div className="guided-report-report-actions">
                                    <button
                                        type="button"
                                        className="guided-report-btn guided-report-btn--ghost guided-report-btn--small"
                                        disabled={!openable}
                                        onClick={() => onOpen(report)}
                                        aria-label={`Open report ${label}`}
                                    >
                                        Open
                                    </button>
                                    <button
                                        type="button"
                                        className="guided-report-btn guided-report-btn--ghost guided-report-btn--small"
                                        disabled={!openable}
                                        onClick={() => onDownloadPdf(report)}
                                        aria-label={`Download PDF ${label}`}
                                    >
                                        Download PDF
                                    </button>
                                    {fmt !== 'pdf' && (
                                        <button
                                            type="button"
                                            className="guided-report-btn guided-report-btn--ghost guided-report-btn--small"
                                            disabled={!openable}
                                            onClick={() => onDownloadPrimary(report)}
                                            aria-label={`Download ${fmt.toUpperCase()} ${label}`}
                                        >
                                            Download {fmt.toUpperCase()}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        className="guided-report-btn guided-report-btn--danger guided-report-btn--small"
                                        onClick={() => onDelete(report)}
                                        aria-label={`Delete ${label}`}
                                    >
                                        Delete
                                    </button>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
        </section>
    );
}

export type ReportPageProps = {
    presentation?: 'app' | 'assessment';
};

export default function ReportPage({ presentation = 'app' }: ReportPageProps = {}) {
    const { projectUUID: pid, projectName } = useProject();
    const projectLabel = projectName || 'Project';
    const [view, setView] = useState<'layouts' | 'looks'>(() => {
        try {
            return new URLSearchParams(window.location.search).get('view') === 'looks' ? 'looks' : 'layouts';
        } catch {
            return 'layouts';
        }
    });

    const [runs, setRuns] = useState<SandboxRun[]>([]);
    const [reports, setReports] = useState<PastReport[]>([]);
    const [settings, setSettings] = useState<ReportSettingsDraft | null>(null);
    const [layouts, setLayouts] = useState<ReportLayout[]>([]);
    const [looks, setLooks] = useState<ReportLook[]>([]);
    const [groups, setGroups] = useState<BlockTypeGroup[]>([]);
    const [versions, setVersions] = useState<SystemVersion[]>([]);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const loadId = useRef(0);

    const [draft, setDraft] = useState<DraftLayout | null>(null);
    const [preview, setPreview] = useState<LayoutPreview | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [previewAutoRefresh, setPreviewAutoRefresh] = useState(true);
    const [versionPid, setVersionPid] = useState('');
    const [period, setPeriod] = useState('');
    const [busy, setBusy] = useState(false);
    const previewSeq = useRef(0);

    const [lookDraft, setLookDraft] = useState<DraftLook | null>(null);

    const [picked, setPicked] = useState<string[]>([]);
    const [generating, setGenerating] = useState(false);
    const [generateOpen, setGenerateOpen] = useState(false);
    const [generateLayoutId, setGenerateLayoutId] = useState('');
    const [generateLookId, setGenerateLookId] = useState('');

    const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
    const [confirmBusy, setConfirmBusy] = useState(false);

    const refreshReports = useCallback(async () => {
        if (!pid) return;
        try {
            const all = await listReports(pid);
            setReports(Array.isArray(all) ? all : []);
        } catch {
            /* keep the previous list */
        }
    }, [pid]);

    const refreshLayouts = useCallback(async () => {
        if (!pid) return;
        try {
            const list = await listReportLayouts(pid);
            setLayouts(Array.isArray(list) ? list : []);
        } catch {
            /* keep previous layouts */
        }
    }, [pid]);

    const refreshLooks = useCallback(async () => {
        if (!pid) return;
        try {
            const list = await listReportLooks(pid);
            setLooks(Array.isArray(list) ? list : []);
        } catch {
            /* keep previous looks */
        }
    }, [pid]);

    const refreshAll = useCallback(async () => {
        if (!pid) return;
        const id = ++loadId.current;
        setLoading(true);
        setError(null);
        const safe = <T,>(p: Promise<T>, fallback: T): Promise<T> => p.catch(() => fallback);
        try {
            const [allRuns, allReports, reportSettings, allLayouts, allLooks, blockTypes, allVersions] =
                await Promise.all([
                    safe(listAllRuns(pid), [] as SandboxRun[]),
                    safe(listReports(pid), [] as PastReport[]),
                    safe(getReportSettings(pid), null),
                    safe(listReportLayouts(pid), [] as ReportLayout[]),
                    safe(listReportLooks(pid), [] as ReportLook[]),
                    safe(getReportBlockTypes(pid), { groups: [], max_blocks: 50 }),
                    safe(listSystemVersions(pid), [] as SystemVersion[]),
                ]);
            if (id !== loadId.current) return;
            setRuns(Array.isArray(allRuns) ? allRuns : []);
            setReports(Array.isArray(allReports) ? allReports : []);
            setSettings(settingsToDraft(reportSettings));
            setLayouts(Array.isArray(allLayouts) ? allLayouts : []);
            setLooks(Array.isArray(allLooks) ? allLooks : []);
            setGroups(Array.isArray(blockTypes?.groups) ? blockTypes.groups : []);
            const versionsList = Array.isArray(allVersions) ? allVersions : [];
            setVersions(versionsList);
            if (versionsList[0]) setVersionPid((current) => current || versionsList[0]!.pid);
        } catch (e) {
            if (id === loadId.current) {
                setError(e instanceof Error ? e.message : 'failed to load reports');
            }
        } finally {
            if (id === loadId.current) setLoading(false);
        }
    }, [pid]);

    useEffect(() => {
        setRuns([]);
        setReports([]);
        setSettings(null);
        setLayouts([]);
        setLooks([]);
        setGroups([]);
        setVersions([]);
        setDraft(null);
        setLookDraft(null);
        setPreview(null);
        setPreviewError(null);
        setVersionPid('');
        setPeriod('');
        setPicked([]);
        setGenerateLayoutId('');
        setGenerateLookId('');
        setNotice(null);
        setError(null);
        void refreshAll();
    }, [refreshAll]);

    const hasPending = reports.some((r) => r.status === 'pending');
    useEffect(() => {
        if (!hasPending) return;
        const timer = setInterval(() => {
            void refreshReports();
        }, 2000);
        return () => clearInterval(timer);
    }, [hasPending, refreshReports]);

    const blockTypes = useMemo(() => {
        const map = new Map<string, BlockType>();
        groups.forEach((g) => g.types.forEach((t) => map.set(t.type_id, t)));
        return map;
    }, [groups]);

    const orderedLayouts = useMemo(
        () => [...layouts.filter((l) => l.built_in), ...layouts.filter((l) => !l.built_in)],
        [layouts],
    );

    const fetchPreview = useCallback(
        async (
            target: DraftLayout,
            overrides?: { versionPid?: string; period?: string },
        ) => {
            if (!pid) return;
            const seq = ++previewSeq.current;
            setPreviewLoading(true);
            setPreviewError(null);
            try {
                const payload: {
                    version_pid?: string;
                    period?: string;
                    blocks?: ReportBlock[];
                    look_id?: string;
                } = {
                    version_pid: (overrides?.versionPid ?? versionPid) || undefined,
                    period: overrides?.period ?? period,
                };
                if (!target.built_in) payload.blocks = target.blocks;
                if (target.look_id) payload.look_id = target.look_id;
                const result = await previewReportLayout(pid, target.id || 'draft', payload);
                if (seq !== previewSeq.current) return;
                setPreview(result);
            } catch (e) {
                if (seq !== previewSeq.current) return;
                setPreviewError(e instanceof Error ? e.message : 'preview failed');
            } finally {
                if (seq === previewSeq.current) setPreviewLoading(false);
            }
        },
        [pid, versionPid, period],
    );

    useEffect(() => {
        if (!draft || !previewAutoRefresh) return;
        const timer = setTimeout(() => {
            void fetchPreview(draft);
        }, 500);
        return () => clearTimeout(timer);
    }, [draft, versionPid, period, previewAutoRefresh, fetchPreview]);

    const openDraft = useCallback(
        (next: DraftLayout, previewImmediately = true) => {
            setDraft(next);
            setPreview(null);
            setPreviewError(null);
            setNotice(null);
            setError(null);
            if (previewImmediately) void fetchPreview(next);
        },
        [fetchPreview],
    );

    if (!pid) {
        return <p className="guided-report-hint">Select a project to open reports.</p>;
    }

    const selectView = (next: 'layouts' | 'looks') => {
        setView(next);
        try {
            const url = new URL(window.location.href);
            if (next === 'looks') url.searchParams.set('view', 'looks');
            else url.searchParams.delete('view');
            window.history.replaceState({}, '', url.toString());
        } catch {
            /* URL state is a convenience only */
        }
    };

    const openGenerate = () => {
        const layoutId = draft?.id || layouts[0]?.id || '';
        const selected = layouts.find((l) => l.id === layoutId) ?? layouts[0];
        setGenerateLayoutId(selected?.id ?? layoutId);
        setGenerateLookId(selected?.look_id ?? '');
        setGenerateOpen(true);
    };

    const togglePicked = (id: string) => {
        setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const doneRuns = runs.filter((run) => run.status === 'Done');

    const openLayout = (layout: ReportLayout) => {
        openDraft(layoutToDraft(layout), true);
    };

    const startNewLayout = () => {
        const cover = blockTypes.get('cover');
        openDraft(
            {
                name: 'New layout',
                description: '',
                blocks: cover
                    ? [{ instance_id: newInstanceId(), block_type: 'cover', options: { ...cover.default_options } }]
                    : [],
                show_index: true,
                numbering: true,
                look_id: '',
                built_in: false,
            },
            false,
        );
    };

    const saveDraft = async () => {
        if (!draft || draft.built_in) return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            const body = {
                name: draft.name,
                description: draft.description,
                blocks: draft.blocks,
                show_index: draft.show_index,
                numbering: draft.numbering,
                look_id: draft.look_id,
            };
            const saved = draft.id
                ? await updateReportLayout(pid, draft.id, body)
                : await createReportLayout(pid, body);
            const next = layoutToDraft(saved);
            setDraft(next);
            setNotice('Layout saved.');
            await refreshLayouts();
            void fetchPreview(next);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not save the layout');
        } finally {
            setBusy(false);
        }
    };

    const removeLayout = (layout: { id: string; name: string }) => {
        setConfirmState({
            title: 'Delete layout',
            message: `Delete the layout ${layout.name}? Its generated reports stay.`,
            action: async () => {
                try {
                    await deleteReportLayout(pid, layout.id);
                    if (draft?.id === layout.id) {
                        setDraft(null);
                        setPreview(null);
                        setPreviewError(null);
                    }
                    setNotice('Layout deleted.');
                    await refreshLayouts();
                } catch (e) {
                    setError(e instanceof Error ? e.message : 'could not delete the layout');
                }
            },
        });
    };

    const duplicateLayout = async (layout: ReportLayout) => {
        setBusy(true);
        setError(null);
        try {
            const copy = await duplicateReportLayout(pid, layout.id);
            setNotice(`Duplicated as “${copy.name}”.`);
            await refreshLayouts();
            openDraft(layoutToDraft(copy), true);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not duplicate the layout');
        } finally {
            setBusy(false);
        }
    };

    const exportLayout = async (layout: ReportLayout) => {
        setError(null);
        try {
            const data = await exportReportLayout(pid, layout.id);
            downloadJsonFile(filenameFor(layout.name, 'report-layout'), data);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not export the layout');
        }
    };

    const importLayoutFile = async (file: File | null) => {
        if (!file) return;
        setError(null);
        try {
            const text = await readFileText(file);
            const parsed = JSON.parse(text) as Record<string, unknown>;
            const imported = await importReportLayout(pid, parsed);
            setNotice(`Imported “${imported.name}”.`);
            await refreshLayouts();
            openDraft(layoutToDraft(imported), true);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not import the layout');
        }
    };

    const addBlock = (typeId: string) => {
        if (!draft || draft.built_in) return;
        const type = blockTypes.get(typeId);
        setDraft({
            ...draft,
            blocks: [
                ...draft.blocks,
                {
                    instance_id: newInstanceId(),
                    block_type: typeId,
                    options: { ...(type?.default_options ?? {}) },
                },
            ],
        });
    };

    const moveBlock = (index: number, delta: number) => {
        if (!draft || draft.built_in) return;
        const next = [...draft.blocks];
        const target = index + delta;
        if (target < 0 || target >= next.length) return;
        [next[index], next[target]] = [next[target]!, next[index]!];
        setDraft({ ...draft, blocks: next });
    };

    const removeBlock = (index: number) => {
        if (!draft || draft.built_in) return;
        setDraft({ ...draft, blocks: draft.blocks.filter((_, i) => i !== index) });
    };

    const setBlockOption = (index: number, key: string, value: unknown) => {
        if (!draft || draft.built_in) return;
        const blocks = draft.blocks.map((b, i) =>
            i === index ? { ...b, options: { ...b.options, [key]: value } } : b,
        );
        setDraft({ ...draft, blocks });
    };

    // --- looks -----------------------------------------------------------

    const startNewLook = () => {
        setLookDraft(emptyLook());
        setNotice(null);
        setError(null);
    };

    const editLook = (look: ReportLook) => {
        setLookDraft(lookToDraft(look));
        setNotice(null);
        setError(null);
    };

    const setLookField = <K extends keyof DraftLook>(key: K, value: DraftLook[K]) => {
        setLookDraft((current) => (current ? { ...current, [key]: value } : current));
    };

    const pickLookLogo = async (file: File | null) => {
        if (!file) return;
        if (!['image/png', 'image/jpeg', 'image/svg+xml'].includes(file.type)) {
            setError('Logo must be a PNG, JPEG or SVG image.');
            return;
        }
        if (file.size > DEFAULT_LOGO_LIMIT) {
            setError('Logo must be 1 MB or smaller.');
            return;
        }
        try {
            const logo = await readLogo(file);
            setLookField('logo', logo);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not read the logo');
        }
    };

    const saveLook = async () => {
        if (!lookDraft) return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            const payload: ReportLookPayload = {
                name: lookDraft.name,
                font: lookDraft.font,
                font_size_pt: lookDraft.font_size_pt,
                primary_color: lookDraft.primary_color,
                accent_color: lookDraft.accent_color,
                header_text: lookDraft.header_text,
                footer_text: lookDraft.footer_text,
                marking: lookDraft.marking,
                show_document_id: lookDraft.show_document_id,
                logo: lookDraft.logo,
            };
            const saved = lookDraft.id
                ? await updateReportLook(pid, lookDraft.id, payload)
                : await createReportLook(pid, payload);
            setLookDraft(lookToDraft(saved));
            setNotice('Look saved.');
            await Promise.all([refreshLooks(), refreshLayouts()]);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not save the look');
        } finally {
            setBusy(false);
        }
    };

    const removeLook = (look: { id: string; name: string }) => {
        setConfirmState({
            title: 'Delete look',
            message: `Delete the look ${look.name}? Layouts using it switch to the platform look.`,
            action: async () => {
                try {
                    await deleteReportLook(pid, look.id);
                    if (lookDraft?.id === look.id) setLookDraft(null);
                    if (draft?.look_id === look.id) setDraft({ ...draft, look_id: '' });
                    setNotice('Look deleted.');
                    await Promise.all([refreshLooks(), refreshLayouts()]);
                } catch (e) {
                    setError(e instanceof Error ? e.message : 'could not delete the look');
                }
            },
        });
    };

    const exportLook = async (look: ReportLook) => {
        setError(null);
        try {
            const data = await exportReportLook(pid, look.id);
            downloadJsonFile(filenameFor(look.name, 'report-look'), data);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not export the look');
        }
    };

    const importLookFile = async (file: File | null) => {
        if (!file) return;
        setError(null);
        try {
            const text = await readFileText(file);
            const parsed = JSON.parse(text) as Record<string, unknown>;
            const imported = await importReportLook(pid, parsed);
            setNotice(`Imported “${imported.name}”.`);
            await Promise.all([refreshLooks(), refreshLayouts()]);
            setLookDraft(lookToDraft(imported));
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not import the look');
        }
    };

    // --- reports ---------------------------------------------------------

    const generate = async () => {
        if (!settings) return;
        setGenerating(true);
        setError(null);
        try {
            // the form's current values become the defaults the next report starts from
            const saved = await setReportSettings(pid, settings);
            await generateReport(pid, {
                period,
                format: saved.default_format,
                evaluation_pids: picked,
                sections: cleanSections(saved.default_sections ?? []),
                layout_id: generateLayoutId || layouts[0]?.id || undefined,
                look_id: generateLookId,
                version_pid: versionPid || undefined,
            });
            await refreshReports();
            setGenerateOpen(false);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'generation failed');
        } finally {
            setGenerating(false);
        }
    };

    const generateAndDownload = async (format: 'pdf' | 'docx') => {
        if (!draft?.id) return;
        setBusy(true);
        setError(null);
        setNotice(null);
        try {
            const created = await generateReport(pid, {
                period,
                format,
                evaluation_pids: [],
                sections: [],
                layout_id: draft.id,
                look_id: draft.look_id || undefined,
                version_pid: versionPid || undefined,
            });
            let current = created;
            for (let i = 0; i < 20 && current?.status === 'pending'; i += 1) {
                await new Promise((resolve) => setTimeout(resolve, 1000));
                const all = await listReports(pid);
                current = all.find((r) => r.pid === created.pid) ?? current;
            }
            await refreshReports();
            if (!current || current.status === 'failed') {
                throw new Error('report generation failed');
            }
            if (format === 'pdf') {
                await downloadReportPdf(pid, current.pid);
            } else {
                await downloadReportDocument(pid, current.pid, format);
            }
            setNotice(`Generated and downloaded ${format.toUpperCase()} report.`);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not generate the report');
        } finally {
            setBusy(false);
        }
    };

    const removeReport = (report: PastReport) => {
        setConfirmState({
            title: 'Delete report',
            message: `Delete “${report.period || 'Report'}”? This cannot be undone.`,
            action: async () => {
                try {
                    await deleteReport(pid, report.pid);
                    setNotice('Report deleted.');
                    await refreshReports();
                } catch (e) {
                    setError(e instanceof Error ? e.message : 'could not delete the report');
                }
            },
        });
    };

    const runConfirm = async () => {
        if (!confirmState) return;
        setConfirmBusy(true);
        try {
            await confirmState.action();
        } finally {
            setConfirmBusy(false);
            setConfirmState(null);
        }
    };

    const openReport = (report: PastReport) => {
        void openReportDocument(pid, report.pid).catch(() => {
            setError('Could not open report.');
        });
    };

    const downloadPdf = (report: PastReport) => {
        void downloadReportPdf(pid, report.pid).catch(() => {
            setError('Could not download report.');
        });
    };

    const downloadPrimary = (report: PastReport) => {
        void downloadReportDocument(pid, report.pid, report.format || 'pdf').catch(() => {
            setError('Could not download report.');
        });
    };

    const selectedLookName = (lookId: string) => {
        if (!lookId) return 'Platform look';
        return looks.find((l) => l.id === lookId)?.name ?? 'Platform look';
    };

    const editingNew = Boolean(draft && !draft.id);
    const readOnly = Boolean(draft?.built_in);

    const renderLayoutsView = () => {
        if (draft) {
            return (
                <div className="guided-report-editor" data-testid="guided-report-editor">
                    <button
                        type="button"
                        className="guided-report-back"
                        onClick={() => {
                            setDraft(null);
                            setPreview(null);
                            setPreviewError(null);
                            setNotice(null);
                        }}
                    >
                        ← Report layouts
                    </button>
                    <div className="guided-report-editor-head">
                        <div>
                            <span className="guided-report-eyebrow">
                                {readOnly ? 'Built-in layout' : editingNew ? 'New layout' : 'Report layout'}
                            </span>
                            <h2>{editingNew ? 'New layout' : draft.name}</h2>
                            {readOnly && (
                                <p className="guided-report-hint">
                                    Built-in layouts are shared by every project and cannot be changed:
                                    download a report with it as it is, or duplicate it to adapt it.
                                </p>
                            )}
                        </div>
                        {readOnly && (
                            <div className="guided-report-actions">
                                <button
                                    type="button"
                                    className="guided-report-btn"
                                    disabled={busy}
                                    onClick={() => void duplicateLayout(layouts.find((l) => l.id === draft.id) ?? (draft as unknown as ReportLayout))}
                                >
                                    Duplicate
                                </button>
                                <button
                                    type="button"
                                    className="guided-report-btn guided-report-btn--ghost"
                                    onClick={() => {
                                        const source = layouts.find((l) => l.id === draft.id);
                                        if (source) void exportLayout(source);
                                    }}
                                >
                                    Export
                                </button>
                            </div>
                        )}
                    </div>

                    <div className="guided-report-editor-toolbar">
                        <label className="guided-report-field guided-report-field--name">
                            <span>Name</span>
                            <input
                                value={draft.name}
                                disabled={readOnly}
                                maxLength={120}
                                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                            />
                        </label>
                        <label className="guided-report-field">
                            <span>Look</span>
                            <select
                                value={draft.look_id}
                                disabled={readOnly}
                                onChange={(e) => setDraft({ ...draft, look_id: e.target.value })}
                            >
                                <option value="">Platform look</option>
                                {looks.map((look) => (
                                    <option key={look.id} value={look.id}>
                                        {look.name}
                                    </option>
                                ))}
                            </select>
                        </label>
                        {!readOnly && (
                            <button
                                type="button"
                                className="guided-report-link-btn"
                                onClick={() => selectView('looks')}
                            >
                                Manage report looks
                            </button>
                        )}
                        <label className="guided-report-check">
                            <input
                                type="checkbox"
                                checked={draft.show_index}
                                disabled={readOnly}
                                onChange={(e) => setDraft({ ...draft, show_index: e.target.checked })}
                            />
                            Table of contents
                        </label>
                        <label className="guided-report-check">
                            <input
                                type="checkbox"
                                checked={draft.numbering}
                                disabled={readOnly}
                                onChange={(e) => setDraft({ ...draft, numbering: e.target.checked })}
                            />
                            Numbering
                        </label>
                        {!readOnly && (
                            <div className="guided-report-toolbar-actions">
                                <button
                                    type="button"
                                    className="guided-report-btn"
                                    disabled={busy}
                                    onClick={() => void saveDraft()}
                                >
                                    {editingNew ? 'Create layout' : 'Save'}
                                </button>
                                <button
                                    type="button"
                                    className="guided-report-btn guided-report-btn--ghost"
                                    onClick={() => {
                                        setDraft(null);
                                        setPreview(null);
                                        setPreviewError(null);
                                    }}
                                >
                                    Cancel
                                </button>
                                {draft.id && (
                                    <button
                                        type="button"
                                        className="guided-report-btn guided-report-btn--danger"
                                        onClick={() => removeLayout({ id: draft.id!, name: draft.name })}
                                    >
                                        Delete
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                    {!draft.look_id && looks.length === 0 && (
                        <p className="guided-report-notice">
                            Reports use the platform look until you create one of your own.{' '}
                            <button
                                type="button"
                                className="guided-report-link-btn"
                                onClick={() => selectView('looks')}
                            >
                                Create a look
                            </button>{' '}
                            to give reports your own font, colours and logo.
                        </p>
                    )}

                    <div className="guided-report-editor-grid">
                        <div className="guided-report-editor-main">
                            {!readOnly && (
                                <section className="guided-report-panel">
                                    <h3>Add a section</h3>
                                    <p className="guided-report-hint">
                                        Add a section, then move it up and down; a Chapter groups the
                                        sections after it.
                                    </p>
                                    <div className="guided-report-palette" data-testid="section-palette">
                                        {groups.map((group) => (
                                            <div key={group.group} className="guided-report-palette-group">
                                                <h4>{group.group}</h4>
                                                {group.types.map((type) => (
                                                    <button
                                                        key={type.type_id}
                                                        type="button"
                                                        onClick={() => addBlock(type.type_id)}
                                                    >
                                                        + {type.label}
                                                    </button>
                                                ))}
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}
                            <section className="guided-report-panel">
                                <h3>Sections, in order</h3>
                                <ol className="guided-report-blocks" data-testid="block-outline">
                                    {draft.blocks.map((block, index) => {
                                        const type = blockTypes.get(block.block_type);
                                        return (
                                            <li key={block.instance_id} data-testid={`block-${index}`}>
                                                <div className="guided-report-block-head">
                                                    <span className="guided-report-block-num">{index + 1}</span>
                                                    <strong>{type?.label ?? block.block_type}</strong>
                                                    {!readOnly && (
                                                        <span className="guided-report-block-controls">
                                                            <button
                                                                type="button"
                                                                aria-label="Move up"
                                                                onClick={() => moveBlock(index, -1)}
                                                            >
                                                                ↑
                                                            </button>
                                                            <button
                                                                type="button"
                                                                aria-label="Move down"
                                                                onClick={() => moveBlock(index, 1)}
                                                            >
                                                                ↓
                                                            </button>
                                                            <button
                                                                type="button"
                                                                aria-label="Remove"
                                                                onClick={() => removeBlock(index)}
                                                            >
                                                                Remove
                                                            </button>
                                                        </span>
                                                    )}
                                                </div>
                                                {!readOnly && type && (
                                                    <details className="guided-report-block-options">
                                                        <summary>Options</summary>
                                                        <div className="guided-report-options-grid">
                                                            {Object.entries(type.options_schema.properties).map(
                                                                ([key, spec]) => {
                                                                    const value =
                                                                        block.options[key] ?? spec.default;
                                                                    const label = spec.label ?? key;
                                                                    if (spec.type === 'boolean') {
                                                                        return (
                                                                            <label
                                                                                key={key}
                                                                                className="guided-report-check"
                                                                            >
                                                                                <input
                                                                                    type="checkbox"
                                                                                    checked={Boolean(value)}
                                                                                    onChange={(e) =>
                                                                                        setBlockOption(
                                                                                            index,
                                                                                            key,
                                                                                            e.target.checked,
                                                                                        )
                                                                                    }
                                                                                />
                                                                                {label}
                                                                            </label>
                                                                        );
                                                                    }
                                                                    if (spec.enum) {
                                                                        return (
                                                                            <label
                                                                                key={key}
                                                                                className="guided-report-field"
                                                                            >
                                                                                <span>{label}</span>
                                                                                <select
                                                                                    value={String(value ?? '')}
                                                                                    onChange={(e) =>
                                                                                        setBlockOption(
                                                                                            index,
                                                                                            key,
                                                                                            e.target.value,
                                                                                        )
                                                                                    }
                                                                                >
                                                                                    {spec.enum.map((option) => (
                                                                                        <option
                                                                                            key={option}
                                                                                            value={option}
                                                                                        >
                                                                                            {option}
                                                                                        </option>
                                                                                    ))}
                                                                                </select>
                                                                            </label>
                                                                        );
                                                                    }
                                                                    if (key === 'text' || spec.type === 'text') {
                                                                        return (
                                                                            <label
                                                                                key={key}
                                                                                className="guided-report-field"
                                                                            >
                                                                                <span>{label}</span>
                                                                                <textarea
                                                                                    rows={3}
                                                                                    value={String(value ?? '')}
                                                                                    onChange={(e) =>
                                                                                        setBlockOption(
                                                                                            index,
                                                                                            key,
                                                                                            e.target.value,
                                                                                        )
                                                                                    }
                                                                                />
                                                                            </label>
                                                                        );
                                                                    }
                                                                    return (
                                                                        <label
                                                                            key={key}
                                                                            className="guided-report-field"
                                                                        >
                                                                            <span>{label}</span>
                                                                            <input
                                                                                value={String(value ?? '')}
                                                                                onChange={(e) =>
                                                                                    setBlockOption(
                                                                                        index,
                                                                                        key,
                                                                                        e.target.value,
                                                                                    )
                                                                                }
                                                                            />
                                                                        </label>
                                                                    );
                                                                },
                                                            )}
                                                        </div>
                                                    </details>
                                                )}
                                            </li>
                                        );
                                    })}
                                    {draft.blocks.length === 0 && (
                                        <li className="guided-report-empty-block">
                                            No sections yet. Add one from the palette.
                                        </li>
                                    )}
                                </ol>
                            </section>
                        </div>

                        <aside className="guided-report-panel guided-report-preview" aria-label="Preview">
                            <h3>Preview</h3>
                            <div className="guided-report-preview-controls">
                                <label className="guided-report-field">
                                    <span>AI card version</span>
                                    <select
                                        value={versionPid}
                                        onChange={(e) => setVersionPid(e.target.value)}
                                    >
                                        {versions.length === 0 && <option value="">No version</option>}
                                        {versions.map((v) => (
                                            <option key={v.pid} value={v.pid}>
                                                Version {v.number}
                                                {v.name ? ` · ${v.name}` : ''}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="guided-report-field">
                                    <span>Period</span>
                                    <input
                                        value={period}
                                        placeholder="2026-Q3"
                                        onChange={(e) => setPeriod(e.target.value)}
                                    />
                                </label>
                                <button
                                    type="button"
                                    className="guided-report-btn guided-report-btn--ghost guided-report-btn--small"
                                    disabled={previewLoading}
                                    onClick={() => void fetchPreview(draft)}
                                >
                                    Preview
                                </button>
                                <label className="guided-report-check">
                                    <input
                                        type="checkbox"
                                        checked={previewAutoRefresh}
                                        onChange={(e) => setPreviewAutoRefresh(e.target.checked)}
                                    />
                                    Auto-refresh
                                </label>
                            </div>
                            <p className="guided-report-hint">
                                Preview of {editingNew ? 'the new layout' : readOnly ? 'the built-in layout' : `revision ${layouts.find((l) => l.id === draft.id)?.revision ?? 1}`}
                                {draft.look_id ? ` · Look: ${selectedLookName(draft.look_id)}` : ' · Platform look'}.
                                The preview&apos;s version and period are not saved in the layout.
                            </p>
                            {draft.id && (
                                <div className="guided-report-download-row">
                                    <span className="guided-report-caption">Generate and download</span>
                                    <button
                                        type="button"
                                        className="guided-report-btn guided-report-btn--ghost guided-report-btn--small"
                                        disabled={busy}
                                        onClick={() => void generateAndDownload('pdf')}
                                    >
                                        Generate and download PDF
                                    </button>
                                    <button
                                        type="button"
                                        className="guided-report-btn guided-report-btn--ghost guided-report-btn--small"
                                        disabled={busy}
                                        onClick={() => void generateAndDownload('docx')}
                                    >
                                        Generate and download Word
                                    </button>
                                </div>
                            )}
                            {previewLoading && (
                                <p className="guided-report-caption" role="status">
                                    Rendering preview…
                                </p>
                            )}
                            {previewError && (
                                <p className="guided-report-error" role="alert">
                                    {previewError}
                                </p>
                            )}
                            <iframe
                                title="Report preview"
                                data-testid="report-preview"
                                srcDoc={preview?.html ?? ''}
                                sandbox=""
                            />
                        </aside>
                    </div>

                    <ReportsList
                        reports={reports}
                        onOpen={openReport}
                        onDownloadPdf={downloadPdf}
                        onDownloadPrimary={downloadPrimary}
                        onDelete={removeReport}
                    />
                </div>
            );
        }

        return (
            <div className="guided-report-layouts" data-testid="guided-report-layouts">
                <section className="guided-report-panel">
                    <div className="guided-report-panel-head">
                        <h2>Report layouts</h2>
                        <div className="guided-report-actions">
                            <button
                                type="button"
                                className="guided-report-btn"
                                onClick={startNewLayout}
                            >
                                Create layout
                            </button>
                            <label className="guided-report-btn guided-report-btn--ghost guided-report-file-btn">
                                Import from file
                                <input
                                    type="file"
                                    aria-label="Import layout from file"
                                    accept=".json,application/json"
                                    className="guided-report-visually-hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0] ?? null;
                                        void importLayoutFile(file);
                                        e.target.value = '';
                                    }}
                                />
                            </label>
                        </div>
                    </div>
                    <p className="guided-report-hint">
                        A layout is a report&apos;s structure: its sections, their order and its look.
                        Open one to inspect it and preview it with an AI card version; the data is
                        chosen when you generate the report. To adapt a built-in layout, duplicate it;
                        or create your own.
                    </p>
                    <div className="guided-report-table-wrap">
                        <table className="guided-report-table">
                            <thead>
                                <tr>
                                    <th>Layout</th>
                                    <th>Look</th>
                                    <th>Revision</th>
                                    <th>Blocks</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                {orderedLayouts.map((layout) => (
                                    <tr
                                        key={layout.id}
                                        data-testid={`layout-${layout.id}`}
                                        className={layout.built_in ? 'guided-report-built-in' : undefined}
                                    >
                                        <td>
                                            <button
                                                type="button"
                                                className="guided-report-name-link"
                                                onClick={() => openLayout(layout)}
                                            >
                                                {layout.name}
                                            </button>
                                            {layout.built_in && (
                                                <span className="guided-report-badge">Built-in</span>
                                            )}
                                            {layout.description && (
                                                <span className="guided-report-row-help">
                                                    {layout.description}
                                                </span>
                                            )}
                                        </td>
                                        <td className="guided-report-muted">
                                            {layout.look_name || selectedLookName(layout.look_id ?? '')}
                                        </td>
                                        <td className="guided-report-muted">
                                            {layout.built_in ? 'built-in' : `Revision ${layout.revision}`}
                                        </td>
                                        <td className="guided-report-muted">
                                            {(layout.blocks ?? []).length} blocks
                                        </td>
                                        <td className="guided-report-row-actions">
                                            <button
                                                type="button"
                                                className="guided-report-btn guided-report-btn--ghost guided-report-btn--small"
                                                onClick={() => openLayout(layout)}
                                            >
                                                Open
                                            </button>
                                            <button
                                                type="button"
                                                className="guided-report-btn guided-report-btn--ghost guided-report-btn--small"
                                                disabled={busy}
                                                onClick={() => void duplicateLayout(layout)}
                                            >
                                                Duplicate
                                            </button>
                                            <button
                                                type="button"
                                                className="guided-report-btn guided-report-btn--ghost guided-report-btn--small"
                                                onClick={() => void exportLayout(layout)}
                                            >
                                                Export
                                            </button>
                                            {!layout.built_in && (
                                                <button
                                                    type="button"
                                                    className="guided-report-btn guided-report-btn--danger guided-report-btn--small"
                                                    onClick={() =>
                                                        removeLayout({ id: layout.id, name: layout.name })
                                                    }
                                                >
                                                    Delete
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {orderedLayouts.filter((l) => !l.built_in).length === 0 && (
                        <p className="guided-report-hint">
                            This project has no layout of its own yet. Duplicate a built-in one, or
                            start with Create layout.
                        </p>
                    )}
                </section>
                <ReportsList
                    reports={reports}
                    onOpen={openReport}
                    onDownloadPdf={downloadPdf}
                    onDownloadPrimary={downloadPrimary}
                    onDelete={removeReport}
                />
            </div>
        );
    };

    const renderLooksView = () => (
        <div className="guided-report-looks" data-testid="guided-report-looks">
            <div className={`guided-report-looks-workspace${lookDraft ? ' with-editor' : ''}`}>
                <section className="guided-report-panel">
                    <div className="guided-report-panel-head">
                        <h2>Report looks</h2>
                        <div className="guided-report-actions">
                            <button
                                type="button"
                                className="guided-report-btn"
                                onClick={startNewLook}
                            >
                                Create look
                            </button>
                            <label className="guided-report-btn guided-report-btn--ghost guided-report-file-btn">
                                Import from file
                                <input
                                    type="file"
                                    aria-label="Import look from file"
                                    accept=".json,application/json"
                                    className="guided-report-visually-hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0] ?? null;
                                        void importLookFile(file);
                                        e.target.value = '';
                                    }}
                                />
                            </label>
                        </div>
                    </div>
                    <p className="guided-report-hint">
                        A look is a report&apos;s font, font size, colours, logo, header, footer and
                        marking. A layout without a look of its own uses the platform look. Export a
                        look to use it in another project, and import it there.
                    </p>
                    {looks.length === 0 ? (
                        <div className="guided-report-empty-state">
                            <h3>No looks yet</h3>
                            <p>
                                Reports use the platform look until a layout picks one of its own.
                                Create one with Create look, or import a file exported from another
                                project.
                            </p>
                        </div>
                    ) : (
                        <div className="guided-report-look-grid">
                            {looks.map((look) => (
                                <article
                                    key={look.id}
                                    className={`guided-report-look-card${lookDraft?.id === look.id ? ' is-editing' : ''}`}
                                    data-testid={`look-card-${look.id}`}
                                >
                                    <ReportLookSample look={look} />
                                    <div className="guided-report-look-actions">
                                        {lookDraft?.id === look.id ? (
                                            <span className="guided-report-editing-badge">
                                                Editing
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                className="guided-report-btn guided-report-btn--ghost guided-report-btn--small"
                                                onClick={() => editLook(look)}
                                            >
                                                Edit
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            className="guided-report-btn guided-report-btn--ghost guided-report-btn--small"
                                            onClick={() => void exportLook(look)}
                                        >
                                            Export
                                        </button>
                                        <button
                                            type="button"
                                            className="guided-report-btn guided-report-btn--danger guided-report-btn--small"
                                            onClick={() => removeLook({ id: look.id, name: look.name })}
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>

                {lookDraft && (
                    <aside className="guided-report-panel guided-report-look-editor" aria-label="Look editor">
                        <span className="guided-report-eyebrow">
                            {lookDraft.id ? 'Editing look' : 'New look'}
                        </span>
                        <h2>{lookDraft.id ? lookDraft.name : 'New look'}</h2>
                        <div className="guided-report-look-form">
                            <label className="guided-report-field">
                                <span>Name</span>
                                <input
                                    value={lookDraft.name}
                                    maxLength={120}
                                    onChange={(e) => setLookField('name', e.target.value)}
                                />
                            </label>
                            <div className="guided-report-field-row">
                                <label className="guided-report-field">
                                    <span>Font</span>
                                    <select
                                        value={lookDraft.font}
                                        onChange={(e) => setLookField('font', e.target.value)}
                                    >
                                        {FONT_CHOICES.map((f) => (
                                            <option key={f.id} value={f.id}>
                                                {f.label}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label className="guided-report-field">
                                    <span>Font size (pt)</span>
                                    <input
                                        type="number"
                                        min={8}
                                        max={16}
                                        step={0.5}
                                        value={lookDraft.font_size_pt}
                                        onChange={(e) =>
                                            setLookField('font_size_pt', Number(e.target.value || 8))
                                        }
                                    />
                                </label>
                                <label className="guided-report-field">
                                    <span>Primary colour</span>
                                    <input
                                        type="color"
                                        value={lookDraft.primary_color}
                                        onChange={(e) => setLookField('primary_color', e.target.value)}
                                    />
                                </label>
                                <label className="guided-report-field">
                                    <span>Accent colour</span>
                                    <input
                                        type="color"
                                        value={lookDraft.accent_color}
                                        onChange={(e) => setLookField('accent_color', e.target.value)}
                                    />
                                </label>
                            </div>
                            <div className="guided-report-field">
                                <span className="guided-report-field-label">
                                    Logo (PNG, JPEG or SVG, up to 1 MB)
                                </span>
                                <div className="guided-report-logo-row">
                                    <label className="guided-report-btn guided-report-btn--ghost guided-report-btn--small guided-report-file-btn">
                                        Upload logo
                                        <input
                                            type="file"
                                            aria-label="Upload look logo"
                                            accept="image/png,image/jpeg,image/svg+xml"
                                            className="guided-report-visually-hidden"
                                            onChange={(e) => {
                                                const file = e.target.files?.[0] ?? null;
                                                void pickLookLogo(file);
                                                e.target.value = '';
                                            }}
                                        />
                                    </label>
                                    {lookDraft.logo && (
                                        <>
                                            <img
                                                className="guided-report-logo-preview"
                                                alt="Look logo preview"
                                                src={`data:${lookDraft.logo.mime};base64,${lookDraft.logo.data_base64}`}
                                            />
                                            <button
                                                type="button"
                                                className="guided-report-btn guided-report-btn--danger guided-report-btn--small"
                                                onClick={() => setLookField('logo', null)}
                                            >
                                                Remove logo
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                            <label className="guided-report-field">
                                <span>Header text</span>
                                <input
                                    value={lookDraft.header_text}
                                    maxLength={120}
                                    placeholder="{project}, Version {version}"
                                    onChange={(e) => setLookField('header_text', e.target.value)}
                                />
                            </label>
                            <label className="guided-report-field">
                                <span>Footer text</span>
                                <input
                                    value={lookDraft.footer_text}
                                    maxLength={120}
                                    onChange={(e) => setLookField('footer_text', e.target.value)}
                                />
                            </label>
                            <label className="guided-report-field">
                                <span>Marking</span>
                                <select
                                    value={lookDraft.marking}
                                    onChange={(e) => setLookField('marking', e.target.value)}
                                >
                                    {MARKING_CHOICES.map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="guided-report-check">
                                <input
                                    type="checkbox"
                                    checked={lookDraft.show_document_id}
                                    onChange={(e) =>
                                        setLookField('show_document_id', e.target.checked)
                                    }
                                />
                                Show document id
                            </label>
                        </div>
                        <div className="guided-report-look-editor-actions">
                            <button
                                type="button"
                                className="guided-report-btn"
                                disabled={busy}
                                onClick={() => void saveLook()}
                            >
                                {lookDraft.id ? 'Save changes' : 'Create look'}
                            </button>
                            <button
                                type="button"
                                className="guided-report-btn guided-report-btn--ghost"
                                onClick={() => setLookDraft(null)}
                            >
                                Cancel
                            </button>
                            {lookDraft.id && (
                                <button
                                    type="button"
                                    className="guided-report-btn guided-report-btn--danger"
                                    onClick={() =>
                                        removeLook({ id: lookDraft.id!, name: lookDraft.name })
                                    }
                                >
                                    Delete
                                </button>
                            )}
                        </div>
                    </aside>
                )}
            </div>
        </div>
    );

    const assessment = presentation === 'assessment';

    return (
        <div
            className={`guided-report-page report-page report-page--${presentation}${assessment ? ' assessment-qual-page' : ''}`}
            data-testid={assessment ? 'guided-report-page' : 'report-page'}
        >
            <div className="guided-report-top">
                <div>
                    {assessment ? (
                        <span className="guided-report-eyebrow">Step 4 · Report</span>
                    ) : (
                        <span className="guided-report-eyebrow">Reports</span>
                    )}
                    <h1 className="guided-report-title">
                        {assessment
                            ? view === 'looks'
                                ? `Report looks of ${projectLabel}`
                                : `Report layouts of ${projectLabel}`
                            : view === 'looks'
                              ? 'Report looks'
                              : 'Report'}
                    </h1>
                    <p className="guided-report-lead">
                        {view === 'looks'
                            ? 'A look is a report’s font, font size, colours, logo, header, footer and marking. A layout without a look of its own uses the platform look.'
                            : 'Build a report’s structure from sections and order, pick a look, preview it with an AI card version, and generate PDF or Word reports.'}
                    </p>
                </div>
                <div className="guided-report-actions">
                    <button
                        type="button"
                        className="guided-report-btn guided-report-btn--primary"
                        disabled={generating}
                        onClick={openGenerate}
                    >
                        Generate report
                    </button>
                </div>
            </div>

            <div className="guided-report-tabs" role="tablist" aria-label="Report views">
                <button
                    type="button"
                    role="tab"
                    aria-selected={view === 'layouts'}
                    className={view === 'layouts' ? 'is-active' : undefined}
                    onClick={() => selectView('layouts')}
                >
                    Report layouts
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={view === 'looks'}
                    className={view === 'looks' ? 'is-active' : undefined}
                    onClick={() => selectView('looks')}
                >
                    Report looks
                </button>
            </div>

            {error && (
                <p className="guided-report-error" role="alert">
                    {error}
                </p>
            )}
            {notice && (
                <p className="guided-report-notice guided-report-notice--ok" role="status">
                    {notice}
                </p>
            )}
            {loading && <p className="guided-report-hint">Loading reports…</p>}

            {view === 'looks' ? renderLooksView() : renderLayoutsView()}

            <AppDialog
                open={generateOpen}
                onClose={() => setGenerateOpen(false)}
                maxWidth="md"
                fullWidth
                title="Generate report"
                actions={
                    <>
                        <button
                            type="button"
                            className="guided-report-btn guided-report-btn--ghost"
                            disabled={generating}
                            onClick={() => setGenerateOpen(false)}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="guided-report-btn guided-report-btn--primary"
                            disabled={generating || settings === null}
                            onClick={() => void generate()}
                        >
                            {generating ? 'Generating...' : 'Generate'}
                        </button>
                    </>
                }
            >
                <div className="guided-report-generate-form">
                    <section className="guided-report-generate-section">
                        <h3>Layout &amp; version</h3>
                        <div className="guided-report-field-row">
                            <label className="guided-report-field">
                                <span>Layout</span>
                                <select
                                    value={generateLayoutId || layouts[0]?.id || ''}
                                    onChange={(e) => {
                                        const nextId = e.target.value;
                                        setGenerateLayoutId(nextId);
                                        const nextLayout = layouts.find((l) => l.id === nextId);
                                        setGenerateLookId(nextLayout?.look_id ?? '');
                                    }}
                                >
                                    {orderedLayouts.map((layout) => (
                                        <option key={layout.id} value={layout.id}>
                                            {layout.name}
                                            {layout.built_in ? ' (built-in)' : ''}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            <label className="guided-report-field">
                                <span>AI card version</span>
                                <select
                                    value={versionPid}
                                    onChange={(e) => setVersionPid(e.target.value)}
                                >
                                    {versions.map((v) => (
                                        <option key={v.pid} value={v.pid}>
                                            Version {v.number}
                                            {v.name ? ` · ${v.name}` : ''}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </div>
                    </section>
                    <section className="guided-report-generate-section">
                        <h3>Evaluations</h3>
                        <p className="guided-report-hint">None selected means the whole project.</p>
                        <div className="guided-report-run-list">
                            {doneRuns.map((run) => (
                                <label key={run.pid} className="guided-report-run-option">
                                    <input
                                        type="checkbox"
                                        checked={picked.includes(run.pid)}
                                        onChange={() => togglePicked(run.pid)}
                                    />
                                    <span>
                                        {runText(run)}
                                        <small>
                                            {run.status}
                                            {run.created_at
                                                ? ` · ${run.created_at.replace('T', ' ').slice(0, 16)}`
                                                : ''}
                                        </small>
                                    </span>
                                </label>
                            ))}
                            {doneRuns.length === 0 && (
                                <p className="guided-report-hint">No completed evaluations yet.</p>
                            )}
                        </div>
                    </section>
                    <section className="guided-report-generate-section">
                        <h3>Period &amp; look</h3>
                        <div className="guided-report-field-row">
                            <label className="guided-report-field">
                                <span>Period</span>
                                <input
                                    value={period}
                                    placeholder="2026-Q3"
                                    onChange={(e) => setPeriod(e.target.value)}
                                />
                            </label>
                            <label className="guided-report-field">
                                <span>Look</span>
                                <select
                                    value={generateLookId}
                                    onChange={(e) => setGenerateLookId(e.target.value)}
                                >
                                    <option value="">Platform look</option>
                                    {looks.map((look) => (
                                        <option key={look.id} value={look.id}>
                                            {look.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </div>
                        <p className="guided-report-hint">
                            The chosen look applies to the generated report. Manage looks in the
                            Report looks tab.
                        </p>
                    </section>
                    <section className="guided-report-generate-section" data-testid="report-settings-section">
                        <h3>Report customisation</h3>
                        {settings === null ? (
                            <p className="guided-report-hint">Loading report settings…</p>
                        ) : (
                            <div className="guided-report-report-settings">
                                <ReportSettingsForm value={settings} onChange={setSettings} />
                            </div>
                        )}
                    </section>
                </div>
            </AppDialog>

            <AppDialog
                open={confirmState !== null}
                onClose={() => setConfirmState(null)}
                maxWidth="xs"
                fullWidth
                title={confirmState?.title}
                actions={
                    <>
                        <button
                            type="button"
                            className="guided-report-btn guided-report-btn--ghost"
                            disabled={confirmBusy}
                            onClick={() => setConfirmState(null)}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="guided-report-btn guided-report-btn--danger"
                            disabled={confirmBusy}
                            onClick={() => void runConfirm()}
                        >
                            {confirmBusy ? 'Deleting...' : 'Delete'}
                        </button>
                    </>
                }
            >
                <p>{confirmState?.message}</p>
            </AppDialog>
        </div>
    );
}

export const GUIDED_REPORT_LOOK_DEFAULTS = emptyLook();
export const GUIDED_REPORT_LAYOUT_TO_DRAFT = layoutToDraft;
export const REPORT_LOOK_DEFAULTS = GUIDED_REPORT_LOOK_DEFAULTS;
export const REPORT_LAYOUT_TO_DRAFT = GUIDED_REPORT_LAYOUT_TO_DRAFT;
export { emptyLook, layoutToDraft };
