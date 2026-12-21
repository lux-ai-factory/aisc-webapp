import { useCallback, useEffect, useMemo, useState } from 'react';
import AppDialog from '../../../components/AppDialog';
import ComponentEditorDialog, {
    type ComponentEditorInfo,
    type ComponentKind,
} from '../../../components/ComponentEditorDialog';
import { useProject } from '../../../context/ProjectContext';
import {
    createProjectConfig,
    deleteComponent,
    getAdapters,
    getProject,
    getProjectConfigs,
    updateComponent,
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
import {
    componentRoleLabel,
    componentRoles,
    effectiveComponentRoles,
    ROLE_ASSESSED,
    ROLE_TOOL,
    SUGGESTED_COMPONENT_ROLES,
    withComponentRole,
    type AIComponent,
    type ProjectConfig,
} from '../../../models/models';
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

interface AssessedEditorState {
    mode: 'create' | 'edit';
    key: string;
    linkKey: string;
    title: string;
    name?: string;
    shortcut?: ComponentKind;
    component?: AIComponent;
}

interface PendingDelete {
    component: AIComponent;
    linkKey?: string;
}

interface RoleGroup {
    role: string;
    label: string;
    components: AIComponent[];
}

function isLlmComponent(c: AIComponent): boolean {
    return (
        c.component_type === 'endpoint' &&
        c.adapter === LLM_ADAPTER &&
        c.protocol === LLM_PROTOCOL
    );
}

function RoleBadges({ component }: { component: AIComponent }) {
    return (
        <>
            {componentRoles(component).map((role) => (
                <span
                    key={role}
                    className="guided-components-badge"
                    data-testid={`component-role-${role}`}
                >
                    {componentRoleLabel(role)}
                </span>
            ))}
        </>
    );
}

function defaultShortcutForCard(link: CardComponentLink): ComponentKind {
    const type = (link.component_type || '').toLowerCase();
    if (type.includes('llm') || type === 'endpoint') return 'llm';
    if (type === 'model') return 'model';
    if (type === 'datashape' || type === 'data_shape') return 'datashape';
    return 'dataset';
}

/** Guided Components page: AI-card connections plus the role-grouped inventory. */
export default function GuidedComponentsPage() {
    const { projectUUID: pid } = useProject();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [qualification, setQualification] = useState<Qualification | null>(null);
    const [links, setLinks] = useState<CardComponentLink[]>([]);
    const [components, setComponents] = useState<AIComponent[]>([]);
    const [configs, setConfigs] = useState<ProjectConfig[]>([]);
    const [adapters, setAdapters] = useState<AdapterOption[]>(FALLBACK_ADAPTERS);
    const [assessedEditor, setAssessedEditor] = useState<AssessedEditorState | null>(null);
    const [addOpen, setAddOpen] = useState(false);
    const [editComponent, setEditComponent] = useState<AIComponent | null>(null);
    const [linkExistingTarget, setLinkExistingTarget] = useState<CardComponentLink | null>(null);
    const [linkingExisting, setLinkingExisting] = useState(false);
    const [linkExistingError, setLinkExistingError] = useState<string | null>(null);
    const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [busyConfigPid, setBusyConfigPid] = useState<string | null>(null);

    const adapterList = adapters.length > 0 ? adapters : FALLBACK_ADAPTERS;

    const load = useCallback(async (opts?: { silent?: boolean }) => {
        if (!pid) return;
        if (!opts?.silent) {
            setLoading(true);
            setError(null);
        }
        try {
            const [quals, project, cfgs, adapterCatalogue] = await Promise.all([
                listQualifications(pid),
                getProject(pid),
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
            setComponents(Array.isArray(project?.components) ? project.components : []);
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

    const assessedComponents = useMemo(
        () => components.filter((c) => componentRoles(c).includes(ROLE_ASSESSED)),
        [components],
    );

    const linkedPids = useMemo(
        () => new Set(links.map((l) => l.engine_component_pid).filter(Boolean)),
        [links],
    );
    const unlinkedAssessedComponents = assessedComponents.filter((c) => !linkedPids.has(c.pid));

    const roleGroups = useMemo<RoleGroup[]>(() => {
        const byRole = new Map<string, AIComponent[]>();
        const customRoles = new Set<string>();
        const add = (role: string, component: AIComponent) => {
            const rows = byRole.get(role);
            if (rows) rows.push(component);
            else byRole.set(role, [component]);
        };
        for (const component of components) {
            const roles = componentRoles(component);
            if (roles.length === 0) {
                add('none', component);
                continue;
            }
            for (const role of roles) {
                add(role, component);
                if (!(SUGGESTED_COMPONENT_ROLES as readonly string[]).includes(role)) {
                    customRoles.add(role);
                }
            }
        }
        const groups: RoleGroup[] = [];
        for (const role of SUGGESTED_COMPONENT_ROLES) {
            const rows = byRole.get(role);
            if (rows && rows.length > 0) {
                groups.push({ role, label: componentRoleLabel(role), components: rows });
            }
        }
        for (const role of Array.from(customRoles).sort()) {
            groups.push({ role, label: componentRoleLabel(role), components: byRole.get(role) ?? [] });
        }
        const unassigned = byRole.get('none');
        if (unassigned && unassigned.length > 0) {
            groups.push({ role: 'none', label: 'Unassigned', components: unassigned });
        }
        return groups;
    }, [components]);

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
                ? components.find((d) => d.pid === c.source_dataset_pid)?.name ||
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

    const handleListChanged = () => {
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
        await load({ silent: true });
    };

    const handleAssessedUploadError = async (component: AIComponent) => {
        setError(
            `Connection “${component.name}” was created, but the file upload failed. Edit the component to retry the upload.`,
        );
        setAssessedEditor(null);
        await load({ silent: true });
    };

    const openAddComponent = () => {
        setError(null);
        setAddOpen(true);
    };

    const handleAddSaved = async (component: AIComponent, info: ComponentEditorInfo) => {
        setNotice(info.mode === 'create' ? `Component “${component.name}” added.` : 'Component updated.');
        setAddOpen(false);
        await load({ silent: true });
    };

    const openEditComponent = (component: AIComponent) => {
        setError(null);
        setEditComponent(component);
    };

    const handleEditSaved = async (component: AIComponent, info: ComponentEditorInfo) => {
        setNotice(
            info.mode === 'create' ? `Component “${component.name}” added.` : `Component “${component.name}” updated.`,
        );
        setEditComponent(null);
        await load({ silent: true });
    };

    const handleEditorError = async (component: AIComponent) => {
        setError(`Could not finish saving “${component.name}”.`);
        setAddOpen(false);
        setEditComponent(null);
        await load({ silent: true });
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
            if (wasConfigurator) {
                await writeConfigurator('');
            }
            setPendingDelete(null);
            setNotice('Component deleted.');
            await load({ silent: true });
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not delete the component');
        } finally {
            setDeleting(false);
        }
    };

    const useAsConfigurator = async (component: AIComponent) => {
        if (!pid) return;
        setError(null);
        setBusyConfigPid(component.pid);
        try {
            // Configurator resolution accepts any tool-family endpoint; promote an
            // assessed-only LLM in place by adding generic `tool` (preserving its
            // existing roles). Helper-role endpoints already satisfy the family.
            if (!effectiveComponentRoles(component).includes(ROLE_TOOL)) {
                await updateComponent(component.pid, {
                    roles: withComponentRole(componentRoles(component), ROLE_TOOL),
                });
            }
            await writeConfigurator(component.pid);
            setNotice(`${component.name} is now the configurator LLM.`);
            await load({ silent: true });
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not update the configurator');
        } finally {
            setBusyConfigPid(null);
        }
    };

    const clearConfigurator = async (component?: AIComponent) => {
        if (!pid) return;
        setError(null);
        if (component) setBusyConfigPid(component.pid);
        try {
            await writeConfigurator('');
            setNotice('Configurator LLM cleared.');
            await load({ silent: true });
        } catch (e) {
            setError(e instanceof Error ? e.message : 'could not clear the configurator');
        } finally {
            if (component) setBusyConfigPid(null);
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
                        Connect the assessed AI card components and manage every project component.
                        Roles define where a component can be used: <b>assessed</b> marks the
                        assessed system, while tool-family roles (<b>tool</b>, <b>judge</b>,
                        {" "}<b>attacker</b>, <b>grader</b>, <b>embedder</b>, <b>generator</b>)
                        mark configurator, test-tool and helper models.
                    </p>
                </div>
                <div className="guided-components-row-actions">
                    <button
                        type="button"
                        className="guided-components-btn guided-components-btn--ghost"
                        onClick={() => void load()}
                    >
                        Refresh
                    </button>
                    <button
                        type="button"
                        className="guided-components-btn guided-components-btn--primary"
                        onClick={openAddComponent}
                    >
                        Add component
                    </button>
                </div>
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
                                ? components.find((c) => c.pid === link.engine_component_pid)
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

            <section className="guided-components-section" data-testid="guided-components-list">
                <div className="guided-components-section-head">
                    <div>
                        <h3>All components</h3>
                        <p>
                            Every project component, grouped by role. A component with several roles
                            appears under each role; use a tool-family LLM as the configurator here.
                        </p>
                    </div>
                </div>
                {components.length === 0 ? (
                    <p className="guided-components-hint" data-testid="all-components-empty">
                        No components yet. Add one to get started.
                    </p>
                ) : (
                    <div className="guided-components-role-groups">
                        {roleGroups.map((group) => (
                            <div
                                key={group.role}
                                className="guided-components-role-group"
                                data-testid={`component-role-group-${group.role}`}
                            >
                                <div className="guided-components-role-group-head">
                                    <h4>
                                        {group.label}{' '}
                                        <span className="guided-components-meta">
                                            {group.components.length}
                                        </span>
                                    </h4>
                                </div>
                                <div className="guided-components-list">
                                    {group.components.map((c) => {
                                        const isConfigurator = c.pid === configuratorPid;
                                        const busy = busyConfigPid === c.pid;
                                        return (
                                            <article
                                                key={`${group.role}:${c.pid}`}
                                                className="guided-components-row"
                                                data-testid={`component-role-row-${group.role}-${c.pid}`}
                                            >
                                                <div className="guided-components-row-main">
                                                    <div className="guided-components-row-title">
                                                        <strong>{c.name}</strong>
                                                        <RoleBadges component={c} />
                                                        {isConfigurator && (
                                                            <span
                                                                className="guided-components-badge guided-components-badge--configurator"
                                                                data-testid={`configurator-badge-${c.pid}`}
                                                            >
                                                                Configurator
                                                            </span>
                                                        )}
                                                        <span className="guided-components-meta">
                                                            {c.component_type}
                                                        </span>
                                                    </div>
                                                    <p className="guided-components-connection-text">
                                                        {summary(c)}
                                                    </p>
                                                </div>
                                                <div className="guided-components-row-actions">
                                                    {isLlmComponent(c) && (
                                                        isConfigurator ? (
                                                            <button
                                                                type="button"
                                                                className="guided-components-btn guided-components-btn--ghost"
                                                                disabled={busy}
                                                                onClick={() => void clearConfigurator(c)}
                                                            >
                                                                {busy ? 'Updating…' : 'Clear configurator'}
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                className="guided-components-btn guided-components-btn--primary"
                                                                disabled={busy}
                                                                data-testid={`use-as-configurator-${group.role}-${c.pid}`}
                                                                onClick={() => void useAsConfigurator(c)}
                                                            >
                                                                {busy ? 'Updating…' : 'Use as configurator'}
                                                            </button>
                                                        )
                                                    )}
                                                    <button
                                                        type="button"
                                                        className="guided-components-btn guided-components-btn--ghost"
                                                        onClick={() => openEditComponent(c)}
                                                    >
                                                        Edit
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="guided-components-btn guided-components-btn--danger"
                                                        onClick={() => setPendingDelete({ component: c })}
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            </article>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {assessedEditor && (
                <ComponentEditorDialog
                    open
                    mode={assessedEditor.mode}
                    projectPid={pid ?? ''}
                    components={components}
                    editTarget={assessedEditor.component ?? null}
                    initialName={assessedEditor.mode === 'create' ? assessedEditor.name : undefined}
                    initialShortcut={
                        assessedEditor.mode === 'create' ? assessedEditor.shortcut : undefined
                    }
                    enableModelApi
                    initialRoles={assessedEditor.mode === 'create' ? ['assessed'] : undefined}
                    title={assessedEditor.title}
                    submitLabel="Create connection"
                    saveLabel="Save changes"
                    onClose={() => setAssessedEditor(null)}
                    onChanged={handleListChanged}
                    onSaved={(component, info) =>
                        void handleAssessedSaved(component, info, assessedEditor)
                    }
                    onUploadError={(component) => void handleAssessedUploadError(component)}
                />
            )}

            {addOpen && (
                <ComponentEditorDialog
                    open
                    mode="create"
                    projectPid={pid ?? ''}
                    components={components}
                    enableModelApi
                    initialRoles={['assessed']}
                    title="Add component"
                    submitLabel="Add component"
                    onClose={() => setAddOpen(false)}
                    onChanged={handleListChanged}
                    onSaved={(component, info) => void handleAddSaved(component, info)}
                    onUploadError={(component) => void handleEditorError(component)}
                />
            )}

            {editComponent && (
                <ComponentEditorDialog
                    open
                    mode="edit"
                    projectPid={pid ?? ''}
                    components={components}
                    editTarget={editComponent}
                    title={`Edit component · ${editComponent.name}`}
                    saveLabel="Save changes"
                    onClose={() => setEditComponent(null)}
                    onChanged={handleListChanged}
                    onSaved={(component, info) => void handleEditSaved(component, info)}
                    onUploadError={(component) => void handleEditorError(component)}
                />
            )}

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
                    {unlinkedAssessedComponents.length === 0 ? (
                        <p
                            className="guided-components-hint"
                            data-testid="link-existing-empty"
                        >
                            No unlinked assessed components are available. Create a connection
                            first, then link it here.
                        </p>
                    ) : (
                        <div className="guided-components-list">
                            {unlinkedAssessedComponents.map((c) => (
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
                title="Delete component"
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
                    Delete the component “{pendingDelete?.component.name}”? This cannot be undone.
                </p>
            </AppDialog>
        </div>
    );
}
