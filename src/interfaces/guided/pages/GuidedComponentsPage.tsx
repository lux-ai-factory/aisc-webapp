import { useCallback, useEffect, useMemo, useState } from 'react';
import AppDialog from '../../../components/AppDialog';
import AISystemSettings from '../../../components/AISystemSettings';
import ComponentEditorDialog, {
    type ComponentEditorInfo,
    type ComponentKind,
} from '../../../components/ComponentEditorDialog';
import { useProject } from '../../../context/ProjectContext';
import {
    cloneLlmComponent,
    createProjectConfig,
    deleteComponent,
    getAdapters,
    getAISystem,
    getProjectConfigs,
    getProjectEndpoints,
    updateProjectConfig,
    type AdapterOption,
} from '../../../api/api';
import {
    linkCardComponent,
    listCardComponents,
    listQualifications,
    type CardComponentLink,
    type Qualification,
} from '../../../lib/qualification';
import type { AIComponent, ProjectConfig } from '../../../models/models';
import './GuidedComponentsPage.css';

const ASSISTANT_KEY = 'ai_assistant';
const LLM_ADAPTER = 'openai';
const LLM_PROTOCOL = 'openai-chat';

const FALLBACK_ADAPTERS: AdapterOption[] = [
    { id: 'openai', label: 'OpenAI-compatible / LLM', speaks: 'openai-chat', serves: ['openai-chat'], source: 'builtin', inputs: [] },
    { id: 'a2a', label: 'Agent (A2A)', speaks: 'agent', serves: ['openai-chat'], source: 'builtin', inputs: [] },
    { id: 'oip', label: 'Model API (OIP)', speaks: 'oip-v2', serves: ['openai-chat'], source: 'builtin', inputs: [] },
    { id: 'rest', label: 'REST', speaks: 'rest', serves: ['openai-chat', 'agent'], source: 'builtin', inputs: [] },
];

const ADAPTER_LABELS: Record<string, string> = {
    openai: 'OpenAI-compatible / LLM',
    a2a: 'Agent (A2A)',
    oip: 'Model API (OIP)',
    rest: 'REST',
};

type ConnectionScope = 'configurator' | 'test_tool';

interface AssessedEditorState {
    mode: 'create' | 'edit';
    key: string;
    linkKey: string;
    title: string;
    name?: string;
    shortcut?: ComponentKind;
    component?: AIComponent;
}

interface ProjectEndpointEditorState {
    scope: ConnectionScope;
    mode: 'create' | 'edit';
    key: string;
    title: string;
    component?: AIComponent;
}

interface PendingDelete {
    scope: 'assessed' | ConnectionScope;
    component: AIComponent;
    linkKey?: string;
}

function isLlmComponent(c: AIComponent): boolean {
    return (
        c.component_type === 'endpoint' &&
        c.adapter === LLM_ADAPTER &&
        c.protocol === LLM_PROTOCOL
    );
}

function defaultShortcutForCard(link: CardComponentLink): ComponentKind {
    const type = (link.component_type || '').toLowerCase();
    if (type.includes('llm') || type === 'endpoint') return 'llm';
    if (type === 'model') return 'model';
    if (type === 'datashape' || type === 'data_shape') return 'datashape';
    return 'dataset';
}

/** Guided Components & connections page (pilot-style assessed / configurator / test tools). */
export default function GuidedComponentsPage() {
    const { projectUUID: pid } = useProject();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [qualification, setQualification] = useState<Qualification | null>(null);
    const [links, setLinks] = useState<CardComponentLink[]>([]);
    const [systemComponents, setSystemComponents] = useState<AIComponent[]>([]);
    const [endpoints, setEndpoints] = useState<AIComponent[]>([]);
    const [configs, setConfigs] = useState<ProjectConfig[]>([]);
    const [adapters, setAdapters] = useState<AdapterOption[]>(FALLBACK_ADAPTERS);
    const [refreshToken, setRefreshToken] = useState(0);
    const [assessedEditor, setAssessedEditor] = useState<AssessedEditorState | null>(null);
    const [endpointEditor, setEndpointEditor] = useState<ProjectEndpointEditorState | null>(null);
    const [linkExistingTarget, setLinkExistingTarget] = useState<CardComponentLink | null>(null);
    const [linkingExisting, setLinkingExisting] = useState(false);
    const [linkExistingError, setLinkExistingError] = useState<string | null>(null);
    const [useExistingScope, setUseExistingScope] = useState<ConnectionScope | null>(null);
    const [movingExisting, setMovingExisting] = useState(false);
    const [useExistingError, setUseExistingError] = useState<string | null>(null);
    const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
    const [deleting, setDeleting] = useState(false);

    const adapterList = adapters.length > 0 ? adapters : FALLBACK_ADAPTERS;

    const load = useCallback(async (opts?: { silent?: boolean }) => {
        if (!pid) return;
        if (!opts?.silent) {
            setLoading(true);
            setError(null);
        }
        try {
            const [quals, system, eps, cfgs, adapterCatalogue] = await Promise.all([
                listQualifications(pid),
                getAISystem(pid),
                getProjectEndpoints(pid),
                getProjectConfigs(pid),
                getAdapters().catch(() => [] as AdapterOption[]),
            ]);
            const latest =
                quals.find((q) => q.status === 'completed' && q.system_version) ??
                quals.find((q) => q.status === 'completed') ??
                null;
            let cardLinks: CardComponentLink[] = [];
            if (latest) {
                try {
                    cardLinks = await listCardComponents(pid, latest.pid);
                } catch {
                    cardLinks = [];
                }
            }
            setQualification(latest);
            setLinks(Array.isArray(cardLinks) ? cardLinks : []);
            setSystemComponents(Array.isArray(system.components) ? system.components : []);
            setEndpoints(Array.isArray(eps) ? eps : []);
            setConfigs(Array.isArray(cfgs) ? cfgs : []);
            setAdapters(
                Array.isArray(adapterCatalogue) && adapterCatalogue.length > 0
                    ? adapterCatalogue
                    : FALLBACK_ADAPTERS,
            );
        } catch (e) {
            if (!opts?.silent) {
                setError(e instanceof Error ? e.message : 'could not load components');
            }
        } finally {
            if (!opts?.silent) setLoading(false);
        }
    }, [pid]);

    useEffect(() => {
        void load();
    }, [load]);

    const settingRow = configs.find((c) => c.key === ASSISTANT_KEY);
    const configuratorPid =
        typeof settingRow?.json_value?.value === 'string'
            ? (settingRow.json_value.value as string)
            : '';
    const configurator =
        endpoints.find((c) => c.pid === configuratorPid && isLlmComponent(c)) ?? null;
    const projectLlmEndpoints = endpoints.filter(isLlmComponent);
    const testTools = projectLlmEndpoints.filter(
        (c) => c.pid !== configuratorPid,
    );

    const linkedPids = useMemo(
        () => new Set(links.map((l) => l.engine_component_pid).filter(Boolean)),
        [links],
    );
    const unlinkedSystemComponents = systemComponents.filter((c) => !linkedPids.has(c.pid));
    const useExistingCandidates = useExistingScope ? projectLlmEndpoints : [];
    const systemLlmEndpoints = systemComponents.filter(isLlmComponent);

    const adapterLabel = (id: string | undefined) => {
        const found = adapterList.find((a) => a.id === id);
        return found?.label || (id ? ADAPTER_LABELS[id] ?? id : 'endpoint');
    };

    const summary = (c: AIComponent, includeName = false) => {
        const name = includeName ? c.name : null;
        if (c.component_type === 'dataset' || c.component_type === 'model') {
            const label = c.component_type === 'dataset' ? 'Dataset' : 'Model';
            const format = c.format || '';
            const sourceUrl =
                typeof c.source_config?.url === 'string'
                    ? c.source_config.url
                    : c.url || '';
            const source =
                c.source && c.source !== 'upload'
                    ? `URL ${sourceUrl}`.trim()
                    : c.data || c.source === 'upload'
                      ? 'Uploaded'
                      : 'no source';
            return [name, label, format, source].filter(Boolean).join(' · ');
        }
        if (c.component_type === 'datashape') {
            const source = c.source_dataset_pid
                ? systemComponents.find((d) => d.pid === c.source_dataset_pid)?.name ||
                  c.source_dataset_pid
                : 'no dataset';
            return [name, 'DataShape', `from ${source}`].filter(Boolean).join(' · ');
        }
        const model = typeof c.adapter_config?.model === 'string' ? c.adapter_config.model : '';
        const parts = [
            name,
            adapterLabel(c.adapter),
            c.url || 'no endpoint',
            model ? `model ${model}` : null,
            c.has_secret ? 'key set' : 'no key',
        ].filter(Boolean);
        return parts.join(' · ');
    };

    const writeConfigurator = async (value: string) => {
        if (!pid) return;
        const row = configs.find((c) => c.key === ASSISTANT_KEY);
        const json_value = { type: 'string', value };
        if (row) {
            await updateProjectConfig(pid, row.pid, { json_value });
        } else if (value) {
            await createProjectConfig(pid, {
                category: 'variables',
                key: ASSISTANT_KEY,
                name: 'AI assistant model',
                json_value,
            });
        }
    };

    const openCreateForCard = (link: CardComponentLink) => {
        setError(null);
        setAssessedEditor({
            mode: 'create',
            key: `create:${link.component_key}`,
            linkKey: link.component_key,
            title: `Create connection · ${link.name || link.component_key}`,
            name: link.name || link.component_key,
            shortcut: defaultShortcutForCard(link),
        });
    };

    const openEditAssessed = (component: AIComponent, linkKey: string) => {
        setError(null);
        setAssessedEditor({
            mode: 'edit',
            key: `edit:${component.pid}:${linkKey}`,
            linkKey,
            title: `Edit connection · ${component.name}`,
            component,
        });
    };

    const openLinkExisting = (link: CardComponentLink) => {
        setLinkExistingError(null);
        setError(null);
        setLinkExistingTarget(link);
    };

    const handleAssessedChanged = () => {
        setRefreshToken((token) => token + 1);
        void load({ silent: true });
    };

    const handleAssessedSaved = async (
        component: AIComponent,
        info: ComponentEditorInfo,
        editor: AssessedEditorState | null,
    ) => {
        if (!pid || !qualification || !editor) return;
        try {
            await linkCardComponent(pid, qualification.pid, editor.linkKey, component.pid);
            setNotice(
                info.mode === 'create'
                    ? `Connection created for ${component.name}.`
                    : 'Connection updated.',
            );
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not link the card component');
        }
        setAssessedEditor(null);
        setRefreshToken((token) => token + 1);
        await load({ silent: true });
    };

    const handleAssessedUploadError = async (component: AIComponent) => {
        setError(
            `Connection “${component.name}” was created, but the file upload failed. Open the advanced component editor to retry the upload.`,
        );
        setAssessedEditor(null);
        setRefreshToken((token) => token + 1);
        await load({ silent: true });
    };

    const openCreateProjectEndpoint = (scope: ConnectionScope) => {
        setError(null);
        setEndpointEditor({
            scope,
            mode: 'create',
            key: `create:${scope}`,
            title: scope === 'configurator' ? 'Add configurator LLM' : 'Add test tool LLM',
        });
    };

    const openEditProjectEndpoint = (component: AIComponent, scope: ConnectionScope) => {
        setError(null);
        setEndpointEditor({
            scope,
            mode: 'edit',
            key: `edit:${component.pid}:${scope}`,
            title: `Edit ${scope === 'configurator' ? 'configurator LLM' : 'test tool LLM'}`,
            component,
        });
    };

    const handleProjectEndpointSaved = async (
        component: AIComponent,
        info: ComponentEditorInfo,
        editor: ProjectEndpointEditorState | null,
    ) => {
        if (!pid || !editor) return;
        try {
            if (editor.scope === 'configurator' && info.mode === 'create') {
                await writeConfigurator(component.pid);
                setNotice('Configurator LLM added.');
            } else if (editor.scope === 'configurator') {
                setNotice('Connection updated.');
            } else {
                setNotice(info.mode === 'create' ? 'Test tool LLM added.' : 'Connection updated.');
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not save the connection');
        }
        setEndpointEditor(null);
        await load({ silent: true });
    };

    const handleProjectEndpointError = async (component: AIComponent) => {
        setError(`Could not finish saving “${component.name}”.`);
        setEndpointEditor(null);
        await load({ silent: true });
    };

    const openUseExisting = (scope: ConnectionScope) => {
        setUseExistingError(null);
        setError(null);
        setUseExistingScope(scope);
    };

    const moveExistingEndpoint = async (component: AIComponent) => {
        if (!pid || !useExistingScope) return;
        setMovingExisting(true);
        setUseExistingError(null);
        try {
            if (useExistingScope === 'configurator') {
                await writeConfigurator(component.pid);
                setNotice(`${component.name} is now the configurator LLM.`);
            } else {
                await writeConfigurator('');
                setNotice(`${component.name} moved to test tools.`);
            }
            setUseExistingScope(null);
            await load({ silent: true });
        } catch (e) {
            setUseExistingError(
                e instanceof Error ? e.message : 'could not update the project endpoints',
            );
        } finally {
            setMovingExisting(false);
        }
    };

    const copyAssessedEndpoint = async (component: AIComponent) => {
        if (!pid || !useExistingScope) return;
        setMovingExisting(true);
        setUseExistingError(null);
        try {
            const cloned = await cloneLlmComponent(component.pid, { scope: useExistingScope });
            if (useExistingScope === 'configurator') {
                await writeConfigurator(cloned.pid);
                setNotice(`Copied “${component.name}” into a configurator LLM.`);
            } else {
                setNotice(`Copied “${component.name}” into a test tool LLM.`);
            }
            setUseExistingScope(null);
            await load({ silent: true });
        } catch (e) {
            setUseExistingError(
                e instanceof Error ? e.message : 'could not copy the assessed component',
            );
        } finally {
            setMovingExisting(false);
        }
    };

    const linkExisting = async (component: AIComponent) => {
        if (!pid || !qualification || !linkExistingTarget) return;
        setLinkingExisting(true);
        setLinkExistingError(null);
        try {
            await linkCardComponent(
                pid,
                qualification.pid,
                linkExistingTarget.component_key,
                component.pid,
            );
            setNotice(`Linked ${component.name}.`);
            setLinkExistingTarget(null);
            await load({ silent: true });
        } catch (e) {
            setLinkExistingError(
                e instanceof Error ? e.message : 'could not link the existing component',
            );
        } finally {
            setLinkingExisting(false);
        }
    };

    const confirmDelete = async () => {
        if (!pendingDelete || !pid) return;
        setDeleting(true);
        setError(null);
        try {
            const component = pendingDelete.component;
            const wasConfigurator = component.pid === configuratorPid;
            await deleteComponent(component.pid);
            if (pendingDelete.scope === 'configurator' || wasConfigurator) {
                await writeConfigurator('');
            }
            setPendingDelete(null);
            setNotice('Connection deleted.');
            setRefreshToken((token) => token + 1);
            await load({ silent: true });
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not delete the connection');
        } finally {
            setDeleting(false);
        }
    };

    const useAsConfigurator = async (component: AIComponent) => {
        if (!pid) return;
        setError(null);
        try {
            await writeConfigurator(component.pid);
            setNotice(`${component.name} is now the configurator LLM.`);
            await load({ silent: true });
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not update the configurator');
        }
    };

    const clearConfigurator = async () => {
        if (!pid) return;
        setError(null);
        try {
            await writeConfigurator('');
            setNotice('Configurator LLM cleared.');
            await load({ silent: true });
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not clear the configurator');
        }
    };

    if (loading) {
        return (
            <div className="guided-components-page" data-testid="guided-components-page">
                <p className="guided-components-hint">Loading components…</p>
            </div>
        );
    }

    return (
        <div className="guided-components-page" data-testid="guided-components-page">
            <div className="guided-components-head">
                <div>
                    <span className="guided-components-kicker">Components &amp; connections</span>
                    <h2>Components and connections</h2>
                    <p>
                        Connect the assessed AI card components, the configurator&apos;s own LLM,
                        and the LLM endpoints plugins use as test tools.
                    </p>
                </div>
                <button
                    type="button"
                    className="guided-components-btn guided-components-btn--ghost"
                    onClick={() => void load()}
                >
                    Refresh
                </button>
            </div>

            {error && <p className="guided-components-error" role="alert">{error}</p>}
            {notice && <p className="guided-components-notice" role="status">{notice}</p>}

            <section className="guided-components-section" data-testid="guided-components-assessed">
                <div className="guided-components-section-head">
                    <div>
                        <h3>Assessed system components</h3>
                        <p>
                            What an assessment can be about. Components come from the AI card in
                            Step 1 · Qualify; each card component gets a connection here.
                        </p>
                    </div>
                    {qualification && (
                        <span className="guided-components-badge guided-components-badge--assessed">
                            Assessed
                            {qualification.system_version?.number != null
                                ? ` · AI card v${qualification.system_version.number}`
                                : ''}
                        </span>
                    )}
                </div>

                {!qualification ? (
                    <p className="guided-components-hint" data-testid="card-components-empty">
                        No completed AI card yet. Complete Step 1 · Qualify to list its components.
                    </p>
                ) : links.length === 0 ? (
                    <p className="guided-components-hint" data-testid="card-components-empty">
                        The AI card has no components yet.
                    </p>
                ) : (
                    <div className="guided-components-list">
                        {links.map((link) => {
                            const component = link.engine_component_pid
                                ? systemComponents.find((c) => c.pid === link.engine_component_pid)
                                : undefined;
                            return (
                                <article
                                    key={link.component_key}
                                    className="guided-components-row"
                                    data-testid={`card-component-${link.component_key}`}
                                >
                                    <div className="guided-components-row-main">
                                        <div className="guided-components-row-title">
                                            <strong>{link.name || link.component_key}</strong>
                                            <span className="guided-components-badge guided-components-badge--assessed">
                                                Assessed
                                            </span>
                                            {(link.component_type || link.role) && (
                                                <span className="guided-components-meta">
                                                    {[link.component_type, link.role]
                                                        .filter(Boolean)
                                                        .join(' · ')}
                                                </span>
                                            )}
                                        </div>
                                        {link.changed && (
                                            <p className="guided-components-flag">
                                                Changed in the engine since the card was saved.
                                            </p>
                                        )}
                                        {link.missing && (
                                            <p className="guided-components-flag">
                                                Not in the engine.
                                            </p>
                                        )}
                                    </div>
                                    <div className="guided-components-row-connection">
                                        {component ? (
                                            <>
                                                <span
                                                    className="guided-components-connection-text"
                                                    data-testid={`connection-summary-${link.component_key}`}
                                                >
                                                    {summary(component, true)}
                                                </span>
                                                <div className="guided-components-row-actions">
                                                    <button
                                                        type="button"
                                                        className="guided-components-btn guided-components-btn--ghost"
                                                        onClick={() =>
                                                            openEditAssessed(
                                                                component,
                                                                link.component_key,
                                                            )
                                                        }
                                                    >
                                                        Edit connection
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="guided-components-btn guided-components-btn--danger"
                                                        onClick={() =>
                                                            setPendingDelete({
                                                                scope: 'assessed',
                                                                component,
                                                                linkKey: link.component_key,
                                                            })
                                                        }
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <span className="guided-components-status">
                                                    Not connected
                                                </span>
                                                <div className="guided-components-row-actions">
                                                    <button
                                                        type="button"
                                                        className="guided-components-btn guided-components-btn--primary"
                                                        onClick={() => openCreateForCard(link)}
                                                    >
                                                        Create connection
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="guided-components-btn guided-components-btn--ghost"
                                                        onClick={() => openLinkExisting(link)}
                                                    >
                                                        Use existing component
                                                    </button>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}

            </section>

            <section className="guided-components-section" data-testid="guided-components-configurator">
                <div className="guided-components-section-head">
                    <div>
                        <h3>Configurator</h3>
                        <p>
                            The AI assistant model used by the configurator itself for its AI
                            calls (risk mapper, card agent) — formerly the Assistant models tab.
                            Only OpenAI-compatible LLM endpoints qualify.
                        </p>
                    </div>
                    <div className="guided-components-row-actions">
                        <button
                            type="button"
                            className="guided-components-btn guided-components-btn--ghost"
                            onClick={() => openUseExisting('configurator')}
                        >
                            Use existing component
                        </button>
                        <button
                            type="button"
                            className="guided-components-btn guided-components-btn--primary"
                            onClick={() => openCreateProjectEndpoint('configurator')}
                        >
                            Add configurator LLM
                        </button>
                    </div>
                </div>
                {configurator ? (
                    <article
                        className="guided-components-row"
                        data-testid={`configurator-${configurator.pid}`}
                    >
                        <div className="guided-components-row-main">
                            <div className="guided-components-row-title">
                                <strong>{configurator.name}</strong>
                                <span className="guided-components-badge guided-components-badge--configurator">
                                    Configurator
                                </span>
                            </div>
                            <p
                                className="guided-components-connection-text"
                                data-testid="configurator-summary"
                            >
                                {summary(configurator)}
                            </p>
                        </div>
                        <div className="guided-components-row-actions">
                            <button
                                type="button"
                                className="guided-components-btn guided-components-btn--ghost"
                                onClick={() => openEditProjectEndpoint(configurator, 'configurator')}
                            >
                                Edit connection
                            </button>
                            <button
                                type="button"
                                className="guided-components-btn guided-components-btn--ghost"
                                onClick={() => void clearConfigurator()}
                            >
                                Clear configurator
                            </button>
                            <button
                                type="button"
                                className="guided-components-btn guided-components-btn--danger"
                                onClick={() =>
                                    setPendingDelete({
                                        scope: 'configurator',
                                        component: configurator,
                                    })
                                }
                            >
                                Delete
                            </button>
                        </div>
                    </article>
                ) : (
                    <p className="guided-components-hint" data-testid="configurator-empty">
                        No configurator LLM yet. Add one to power the risk mapper and card agent.
                    </p>
                )}
            </section>

            <section className="guided-components-section" data-testid="guided-components-test-tools">
                <div className="guided-components-section-head">
                    <div>
                        <h3>Test tools</h3>
                        <p>
                            LLM helper, judge and tool endpoints plugins can use, not the
                            system being assessed. Only OpenAI-compatible LLM endpoints qualify.
                        </p>
                    </div>
                    <div className="guided-components-row-actions">
                        <button
                            type="button"
                            className="guided-components-btn guided-components-btn--ghost"
                            onClick={() => openUseExisting('test_tool')}
                        >
                            Use existing component
                        </button>
                        <button
                            type="button"
                            className="guided-components-btn guided-components-btn--primary"
                            onClick={() => openCreateProjectEndpoint('test_tool')}
                        >
                            Add test tool LLM
                        </button>
                    </div>
                </div>
                {testTools.length === 0 ? (
                    <p className="guided-components-hint" data-testid="test-tools-empty">
                        No test tool LLMs yet.
                    </p>
                ) : (
                    <div className="guided-components-list">
                        {testTools.map((c) => (
                            <article
                                key={c.pid}
                                className="guided-components-row"
                                data-testid={`test-tool-${c.pid}`}
                            >
                                <div className="guided-components-row-main">
                                    <div className="guided-components-row-title">
                                        <strong>{c.name}</strong>
                                        <span className="guided-components-badge guided-components-badge--test-tool">
                                            Test tool
                                        </span>
                                    </div>
                                    <p className="guided-components-connection-text">{summary(c)}</p>
                                </div>
                                <div className="guided-components-row-actions">
                                    <button
                                        type="button"
                                        className="guided-components-btn guided-components-btn--ghost"
                                        onClick={() => openEditProjectEndpoint(c, 'test_tool')}
                                    >
                                        Edit connection
                                    </button>
                                    <button
                                        type="button"
                                        className="guided-components-btn guided-components-btn--ghost"
                                        onClick={() => void useAsConfigurator(c)}
                                    >
                                        Use as configurator
                                    </button>
                                    <button
                                        type="button"
                                        className="guided-components-btn guided-components-btn--danger"
                                        onClick={() =>
                                            setPendingDelete({ scope: 'test_tool', component: c })
                                        }
                                    >
                                        Delete
                                    </button>
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </section>

            <details className="guided-components-advanced" data-testid="guided-components-advanced">
                <summary>Advanced component editor</summary>
                <p className="guided-components-hint">
                    Datasets, file-backed models, datashapes and custom adapters.
                </p>
                <AISystemSettings
                    presentation="assessment"
                    refreshToken={refreshToken}
                    onChanged={() => {
                        void load({ silent: true });
                    }}
                />
            </details>

            {assessedEditor && (
                <ComponentEditorDialog
                    open
                    mode={assessedEditor.mode}
                    projectPid={pid ?? ''}
                    components={systemComponents}
                    editTarget={assessedEditor.component ?? null}
                    initialName={assessedEditor.mode === 'create' ? assessedEditor.name : undefined}
                    initialShortcut={
                        assessedEditor.mode === 'create' ? assessedEditor.shortcut : undefined
                    }
                    enableModelApi
                    scope={assessedEditor.mode === 'create' ? 'assessed' : undefined}
                    title={assessedEditor.title}
                    submitLabel="Create connection"
                    saveLabel="Save changes"
                    onClose={() => setAssessedEditor(null)}
                    onChanged={handleAssessedChanged}
                    onSaved={(component, info) =>
                        void handleAssessedSaved(component, info, assessedEditor)
                    }
                    onUploadError={(component) => void handleAssessedUploadError(component)}
                />
            )}

            {endpointEditor && (
                <ComponentEditorDialog
                    open
                    mode={endpointEditor.mode}
                    projectPid={pid ?? ''}
                    components={systemComponents}
                    editTarget={endpointEditor.component ?? null}
                    initialName=""
                    initialShortcut="llm"
                    allowedShortcuts={['llm']}
                    scope={endpointEditor.mode === 'create' ? endpointEditor.scope : undefined}
                    title={endpointEditor.title}
                    submitLabel={
                        endpointEditor.scope === 'configurator'
                            ? 'Add configurator LLM'
                            : 'Add test tool LLM'
                    }
                    saveLabel="Save changes"
                    onClose={() => setEndpointEditor(null)}
                    onSaved={(component, info) =>
                        void handleProjectEndpointSaved(component, info, endpointEditor)
                    }
                    onUploadError={(component) => void handleProjectEndpointError(component)}
                />
            )}

            <AppDialog
                open={useExistingScope !== null}
                onClose={() => {
                    if (!movingExisting) setUseExistingScope(null);
                }}
                maxWidth="sm"
                fullWidth
                title="Use existing component"
                actions={
                    <>
                        <button
                            type="button"
                            className="guided-components-btn guided-components-btn--ghost"
                            disabled={movingExisting}
                            onClick={() => setUseExistingScope(null)}
                        >
                            Cancel
                        </button>
                    </>
                }
            >
                <div className="guided-components-form" data-testid="project-use-existing-dialog">
                    {useExistingError && (
                        <p className="guided-components-error" role="alert">
                            {useExistingError}
                        </p>
                    )}
                    {useExistingCandidates.length === 0 && systemLlmEndpoints.length === 0 ? (
                        <p
                            className="guided-components-hint"
                            data-testid="project-use-existing-empty"
                        >
                            No existing project-level or assessed LLM components yet — add one
                            first.
                        </p>
                    ) : (
                        <>
                            {useExistingCandidates.length > 0 && (
                                <div>
                                    <h4 className="guided-components-subhead">
                                        Project-level components
                                    </h4>
                                    <div className="guided-components-list">
                                        {useExistingCandidates.map((c) => {
                                            const isCurrentConfigurator = c.pid === configuratorPid;
                                            let label: string;
                                            let disabled: boolean;
                                            if (useExistingScope === 'configurator') {
                                                if (isCurrentConfigurator) {
                                                    label = 'Current configurator';
                                                    disabled = true;
                                                } else {
                                                    label = movingExisting ? 'Updating…' : 'Use as configurator';
                                                    disabled = movingExisting;
                                                }
                                            } else if (isCurrentConfigurator) {
                                                label = movingExisting ? 'Updating…' : 'Move to test tools';
                                                disabled = movingExisting;
                                            } else {
                                                label = 'Already a test tool';
                                                disabled = true;
                                            }
                                            return (
                                                <article
                                                    key={c.pid}
                                                    className="guided-components-row"
                                                    data-testid={`project-use-existing-${c.pid}`}
                                                >
                                                    <div className="guided-components-row-main">
                                                        <div className="guided-components-row-title">
                                                            <strong>{c.name}</strong>
                                                            <span className="guided-components-meta">
                                                                {c.component_type}
                                                            </span>
                                                        </div>
                                                        <p className="guided-components-connection-text">
                                                            {summary(c)}
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        className="guided-components-btn guided-components-btn--primary"
                                                        disabled={disabled}
                                                        onClick={() => void moveExistingEndpoint(c)}
                                                    >
                                                        {label}
                                                    </button>
                                                </article>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                            {systemLlmEndpoints.length > 0 && (
                                <div>
                                    <h4 className="guided-components-subhead">
                                        Assessed connections (copy to use)
                                    </h4>
                                    <p
                                        className="guided-components-hint"
                                        data-testid="assessed-use-existing-hint"
                                    >
                                        Assessed connections are linked to AI card targets; copying
                                        creates a separate project-level LLM so the assessed link
                                        stays intact.
                                    </p>
                                    <div className="guided-components-list">
                                        {systemLlmEndpoints.map((c) => (
                                            <article
                                                key={c.pid}
                                                className="guided-components-row"
                                                data-testid={`assessed-use-existing-${c.pid}`}
                                            >
                                                <div className="guided-components-row-main">
                                                    <div className="guided-components-row-title">
                                                        <strong>{c.name}</strong>
                                                        <span className="guided-components-badge guided-components-badge--assessed">
                                                            Assessed
                                                        </span>
                                                    </div>
                                                    <p className="guided-components-connection-text">
                                                        {summary(c)}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    className="guided-components-btn guided-components-btn--primary"
                                                    disabled={movingExisting}
                                                    onClick={() => void copyAssessedEndpoint(c)}
                                                >
                                                    {movingExisting
                                                        ? 'Copying…'
                                                        : useExistingScope === 'configurator'
                                                          ? 'Copy & use as configurator'
                                                          : 'Copy & use as test tool'}
                                                </button>
                                            </article>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </AppDialog>

            <AppDialog
                open={linkExistingTarget !== null}
                onClose={() => {
                    if (!linkingExisting) setLinkExistingTarget(null);
                }}
                maxWidth="sm"
                fullWidth
                title="Use existing component"
                actions={
                    <>
                        <button
                            type="button"
                            className="guided-components-btn guided-components-btn--ghost"
                            disabled={linkingExisting}
                            onClick={() => setLinkExistingTarget(null)}
                        >
                            Cancel
                        </button>
                    </>
                }
            >
                <div className="guided-components-form" data-testid="link-existing-dialog">
                    {linkExistingError && (
                        <p className="guided-components-error" role="alert">
                            {linkExistingError}
                        </p>
                    )}
                    {unlinkedSystemComponents.length === 0 ? (
                        <p
                            className="guided-components-hint"
                            data-testid="link-existing-empty"
                        >
                            No unlinked system components are available. Create a connection
                            first, then link it here.
                        </p>
                    ) : (
                        <div className="guided-components-list">
                            {unlinkedSystemComponents.map((c) => (
                                <article
                                    key={c.pid}
                                    className="guided-components-row"
                                    data-testid={`link-existing-${c.pid}`}
                                >
                                    <div className="guided-components-row-main">
                                        <div className="guided-components-row-title">
                                            <strong>{c.name}</strong>
                                            <span className="guided-components-meta">
                                                {c.component_type}
                                            </span>
                                        </div>
                                        <p className="guided-components-connection-text">
                                            {summary(c)}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        className="guided-components-btn guided-components-btn--primary"
                                        disabled={linkingExisting}
                                        aria-label={`Link ${c.name}`}
                                        onClick={() => void linkExisting(c)}
                                    >
                                        {linkingExisting ? 'Linking…' : 'Link'}
                                    </button>
                                </article>
                            ))}
                        </div>
                    )}
                </div>
            </AppDialog>

            <AppDialog
                open={pendingDelete !== null}
                onClose={() => {
                    if (!deleting) setPendingDelete(null);
                }}
                maxWidth="xs"
                fullWidth
                title="Delete connection"
                actions={
                    <>
                        <button
                            type="button"
                            className="guided-components-btn guided-components-btn--ghost"
                            disabled={deleting}
                            onClick={() => setPendingDelete(null)}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="guided-components-btn guided-components-btn--danger"
                            disabled={deleting}
                            onClick={() => void confirmDelete()}
                        >
                            {deleting ? 'Deleting…' : 'Delete'}
                        </button>
                    </>
                }
            >
                <p>
                    Delete the connection “{pendingDelete?.component.name}”? This cannot be undone.
                </p>
            </AppDialog>
        </div>
    );
}
