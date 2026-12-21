import { useCallback, useEffect, useMemo, useState } from 'react';
import AppDialog from '../../../components/AppDialog';
import AISystemSettings from '../../../components/AISystemSettings';
import { useProject } from '../../../context/ProjectContext';
import {
    createComponent,
    createProjectConfig,
    deleteComponent,
    deriveFeaturesFromDataset,
    getAdapters,
    getAISystem,
    getProjectConfigs,
    getProjectEndpoints,
    updateComponent,
    updateProjectConfig,
    uploadComponentFile,
    type AdapterOption,
} from '../../../api/api';
import {
    linkCardComponent,
    listCardComponents,
    listQualifications,
    type CardComponentLink,
    type Qualification,
} from '../../../lib/qualification';
import type { AIComponent, AIComponentType, ProjectConfig } from '../../../models/models';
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

type ConnectionScope = 'assessed' | 'configurator' | 'test_tool';
type ComponentKind =
    | 'dataset'
    | 'model'
    | 'datashape'
    | 'llm'
    | 'agent'
    | 'model_api'
    | 'rest'
    | 'custom';

const COMPONENT_TYPE_OPTIONS: { value: ComponentKind; label: string }[] = [
    { value: 'dataset', label: 'Dataset' },
    { value: 'model', label: 'Model' },
    { value: 'datashape', label: 'DataShape (from a dataset)' },
    { value: 'llm', label: 'LLM / chat endpoint' },
    { value: 'agent', label: 'Agent (A2A)' },
    { value: 'model_api', label: 'Model API (OIP)' },
    { value: 'rest', label: 'REST API' },
    { value: 'custom', label: 'Custom adapter…' },
];

const STANDARD_ENDPOINTS: Partial<
    Record<ComponentKind, { adapter: string; protocol: string; preset?: string }>
> = {
    llm: { adapter: 'openai', protocol: 'openai-chat', preset: 'llm' },
    agent: { adapter: 'a2a', protocol: 'agent', preset: 'agent' },
    // Current backends removed the `model-api` preset (ADR 0011), so OIP is
    // created from its adapter + spoken protocol without a preset override.
    model_api: { adapter: 'oip', protocol: 'oip-v2' },
    rest: { adapter: 'rest', protocol: 'rest' },
};

function isEndpointKind(kind: ComponentKind): boolean {
    return (
        kind === 'llm' ||
        kind === 'agent' ||
        kind === 'model_api' ||
        kind === 'rest' ||
        kind === 'custom'
    );
}

function fallbackProtocol(adapterId: string): string {
    switch (adapterId) {
        case 'openai':
            return 'openai-chat';
        case 'a2a':
            return 'agent';
        case 'oip':
            return 'oip-v2';
        case 'rest':
            return 'rest';
        default:
            return '';
    }
}

function defaultKindForCard(link: CardComponentLink): ComponentKind {
    const type = (link.component_type || '').toLowerCase();
    if (type.includes('llm') || type === 'endpoint') return 'llm';
    if (type === 'model') return 'model';
    if (type === 'datashape' || type === 'data_shape') return 'datashape';
    return 'dataset';
}

/** The file extension of a URL's path, lowercased, when it has one. */
function formatFromUrl(value: string): string {
    const url = value.trim();
    if (!url) return '';
    let path = url;
    try {
        path = new URL(url).pathname;
    } catch {
        path = url.split(/[?#]/, 1)[0];
    }
    const name = path.replace(/\/+$/, '').split('/').pop() || '';
    const dot = name.lastIndexOf('.');
    if (dot < 0) return '';
    const ext = name.slice(dot + 1).toLowerCase();
    return /^[a-z0-9]{1,32}$/.test(ext) ? ext : '';
}

interface ConnectionForm {
    mode: 'create' | 'edit';
    scope: ConnectionScope;
    title: string;
    linkKey?: string;
    componentPid?: string;
    componentType?: AIComponentType;
    name: string;
    kind: ComponentKind;
    url: string;
    model: string;
    secret: string;
    adapterId: string;
    configJson: string;
    hasSecret?: boolean;
    sourceKind: 'upload' | 'url';
    file: File | null;
    format?: string;
    originalSource?: string;
    sourceDatasetPid: string;
    derivedFeatures: unknown[] | null;
    deriveError: string | null;
    deriving: boolean;
}

interface PendingDelete {
    scope: ConnectionScope;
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

function configWithoutModel(c: AIComponent, adapterId: string, adapters: AdapterOption[]): string {
    const config = { ...(c.adapter_config ?? {}) } as Record<string, unknown>;
    const speaks = adapters.find((a) => a.id === adapterId)?.speaks;
    if (adapterId === 'openai' || adapterId === 'oip' || speaks === 'openai-chat') {
        delete config.model;
    }
    return JSON.stringify(config, null, 2);
}

function endpointSelection(
    form: ConnectionForm,
    adapters: AdapterOption[],
): { adapterId: string; protocol: string; preset?: string } {
    if (form.scope !== 'assessed') {
        return {
            adapterId: LLM_ADAPTER,
            protocol: adapters.find((a) => a.id === LLM_ADAPTER)?.speaks || LLM_PROTOCOL,
            preset: 'llm',
        };
    }
    if (form.mode === 'create') {
        if (form.kind === 'custom') {
            const adapterId = form.adapterId.trim();
            return {
                adapterId,
                protocol:
                    adapters.find((a) => a.id === adapterId)?.speaks ||
                    fallbackProtocol(adapterId),
            };
        }
        const standard = STANDARD_ENDPOINTS[form.kind];
        if (!standard) {
            return { adapterId: form.adapterId, protocol: LLM_PROTOCOL };
        }
        return {
            adapterId: standard.adapter,
            protocol:
                adapters.find((a) => a.id === standard.adapter)?.speaks ||
                standard.protocol,
            preset: standard.preset,
        };
    }
    const adapterId = form.adapterId.trim() || LLM_ADAPTER;
    const protocol =
        adapters.find((a) => a.id === adapterId)?.speaks || fallbackProtocol(adapterId);
    return {
        adapterId,
        protocol,
        preset:
            adapterId === LLM_ADAPTER && protocol === LLM_PROTOCOL ? 'llm' : undefined,
    };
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
    const [form, setForm] = useState<ConnectionForm | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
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
            setError(e instanceof Error ? e.message : 'could not load components');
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
    const testTools = endpoints.filter(
        (c) => isLlmComponent(c) && c.pid !== configuratorPid,
    );

    const linkedPids = useMemo(
        () => new Set(links.map((l) => l.engine_component_pid).filter(Boolean)),
        [links],
    );
    const otherSystemComponents = systemComponents.filter((c) => !linkedPids.has(c.pid));
    const datasetOptions = systemComponents.filter((c) => c.component_type === 'dataset');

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
        setFormError(null);
        const kind = defaultKindForCard(link);
        const standard = STANDARD_ENDPOINTS[kind];
        setForm({
            mode: 'create',
            scope: 'assessed',
            title: `Create connection · ${link.name || link.component_key}`,
            linkKey: link.component_key,
            name: link.name || link.component_key,
            kind,
            url: '',
            model: '',
            secret: '',
            adapterId:
                standard?.adapter ??
                (kind === 'custom' ? adapterList[0]?.id || LLM_ADAPTER : LLM_ADAPTER),
            configJson: '{}',
            sourceKind: 'upload',
            file: null,
            sourceDatasetPid: '',
            derivedFeatures: null,
            deriveError: null,
            deriving: false,
        });
    };

    const openEditConnection = (
        component: AIComponent,
        scope: ConnectionScope,
        linkKey?: string,
    ) => {
        setFormError(null);
        const isEndpoint = component.component_type === 'endpoint';
        const adapterId = component.adapter || LLM_ADAPTER;
        const model =
            typeof component.adapter_config?.model === 'string'
                ? component.adapter_config.model
                : '';
        let kind: ComponentKind;
        if (!isEndpoint) {
            kind = component.component_type as ComponentKind;
        } else if (adapterId === 'openai' && (component.protocol || LLM_PROTOCOL) === LLM_PROTOCOL) {
            kind = 'llm';
        } else if (adapterId === 'a2a') {
            kind = 'agent';
        } else if (adapterId === 'oip') {
            kind = 'model_api';
        } else if (adapterId === 'rest') {
            kind = 'rest';
        } else {
            kind = 'custom';
        }
        const sourceUrl =
            typeof component.source_config?.url === 'string'
                ? component.source_config.url
                : component.url ?? '';
        setForm({
            mode: 'edit',
            scope,
            title:
                scope === 'assessed'
                    ? `Edit connection · ${component.name}`
                    : `Edit ${scope === 'configurator' ? 'configurator LLM' : 'test tool LLM'}`,
            linkKey,
            componentPid: component.pid,
            componentType: component.component_type,
            name: component.name,
            kind,
            url: sourceUrl,
            model,
            secret: '',
            adapterId: scope === 'assessed' ? adapterId : LLM_ADAPTER,
            configJson: configWithoutModel(
                component,
                scope === 'assessed' ? adapterId : LLM_ADAPTER,
                adapterList,
            ),
            hasSecret: Boolean(component.has_secret),
            sourceKind:
                isEndpoint || !component.source || component.source === 'upload' ? 'upload' : 'url',
            file: null,
            format: component.format ?? '',
            originalSource: component.source ?? 'upload',
            sourceDatasetPid: component.source_dataset_pid ?? '',
            derivedFeatures: null,
            deriveError: null,
            deriving: false,
        });
    };

    const openCreateLlm = (scope: 'configurator' | 'test_tool') => {
        setFormError(null);
        setForm({
            mode: 'create',
            scope,
            title: scope === 'configurator' ? 'Add configurator LLM' : 'Add test tool LLM',
            name: '',
            kind: 'llm',
            url: '',
            model: '',
            secret: '',
            adapterId: LLM_ADAPTER,
            configJson: '{}',
            sourceKind: 'upload',
            file: null,
            sourceDatasetPid: '',
            derivedFeatures: null,
            deriveError: null,
            deriving: false,
        });
    };

    const formEndpoint = form ? endpointSelection(form, adapterList) : null;
    const supportsModel = Boolean(
        form &&
            (form.scope !== 'assessed' || isEndpointKind(form.kind)) &&
            formEndpoint &&
            (formEndpoint.adapterId === 'openai' ||
                formEndpoint.adapterId === 'oip' ||
                formEndpoint.protocol === 'openai-chat'),
    );

    const updateForm = (patch: Partial<ConnectionForm>) => {
        setForm((prev) => (prev ? { ...prev, ...patch } : prev));
    };

    const changeKind = (kind: ComponentKind) => {
        setForm((prev) => {
            if (!prev) return prev;
            const prevEndpoint = isEndpointKind(prev.kind);
            const nextEndpoint = isEndpointKind(kind);
            const standard = STANDARD_ENDPOINTS[kind];
            const adapterId =
                standard?.adapter ??
                (kind === 'custom'
                    ? prev.adapterId || adapterList[0]?.id || LLM_ADAPTER
                    : prev.adapterId);
            return {
                ...prev,
                kind,
                adapterId,
                url: prevEndpoint === nextEndpoint ? prev.url : '',
                model: nextEndpoint ? prev.model : '',
                secret: nextEndpoint ? prev.secret : '',
                configJson: nextEndpoint ? prev.configJson : '{}',
                sourceKind: nextEndpoint ? 'upload' : prev.sourceKind,
                file: null,
                derivedFeatures: null,
                deriveError: null,
                deriving: false,
            };
        });
    };

    const deriveForDataset = async (sourceDatasetPid: string) => {
        if (!pid) return;
        updateForm({
            sourceDatasetPid,
            derivedFeatures: null,
            deriveError: null,
            deriving: true,
        });
        try {
            const result = await deriveFeaturesFromDataset(pid, sourceDatasetPid);
            const features = Array.isArray(result?.features) ? result.features : [];
            setForm((prev) =>
                prev && prev.sourceDatasetPid === sourceDatasetPid
                    ? { ...prev, derivedFeatures: features, deriveError: null, deriving: false }
                    : prev,
            );
        } catch (e) {
            setForm((prev) =>
                prev && prev.sourceDatasetPid === sourceDatasetPid
                    ? {
                          ...prev,
                          derivedFeatures: null,
                          deriveError:
                              e instanceof Error
                                  ? e.message
                                  : 'Could not derive the data shape.',
                          deriving: false,
                      }
                    : prev,
            );
        }
    };

    const submitConnection = async () => {
        if (!form || !pid) return;
        const name = form.name.trim();
        if (!name) {
            setFormError('Name is required.');
            return;
        }
        setSaving(true);
        setFormError(null);
        setError(null);
        try {
            if (form.mode === 'create') {
                let payload: Record<string, unknown>;
                let uploadFile: File | null = null;

                if (form.scope === 'assessed' && form.kind === 'datashape') {
                    if (!form.sourceDatasetPid) {
                        throw new Error('Choose a source dataset.');
                    }
                    let features = form.derivedFeatures;
                    if (!features) {
                        try {
                            const result = await deriveFeaturesFromDataset(
                                pid,
                                form.sourceDatasetPid,
                            );
                            features = Array.isArray(result?.features) ? result.features : [];
                        } catch (e) {
                            throw new Error(
                                e instanceof Error
                                    ? `Could not derive features: ${e.message}`
                                    : 'Could not derive features from the source dataset.',
                            );
                        }
                    }
                    payload = {
                        name,
                        component_type: 'datashape',
                        source_dataset_pid: form.sourceDatasetPid,
                        json_value: { features },
                        scope: 'assessed',
                    };
                } else if (
                    form.scope === 'assessed' &&
                    (form.kind === 'dataset' || form.kind === 'model')
                ) {
                    if (form.sourceKind === 'url') {
                        const url = form.url.trim();
                        if (!url) throw new Error('A URL is required.');
                        const format = formatFromUrl(url);
                        payload = {
                            name,
                            component_type: form.kind,
                            source: 'url',
                            source_config: { url },
                            ...(format ? { format } : {}),
                            scope: 'assessed',
                        };
                    } else {
                        if (!form.file) throw new Error('Choose a file to upload.');
                        uploadFile = form.file;
                        payload = {
                            name,
                            component_type: form.kind,
                            source: 'upload',
                            scope: 'assessed',
                        };
                    }
                } else {
                    const url = form.url.trim();
                    if (!url) throw new Error('A base URL is required.');
                    let config: Record<string, unknown> = {};
                    try {
                        const parsed = form.configJson.trim() ? JSON.parse(form.configJson) : {};
                        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                            throw new Error('not an object');
                        }
                        config = parsed as Record<string, unknown>;
                    } catch {
                        throw new Error('Adapter config must be a JSON object.');
                    }
                    const selection = endpointSelection(form, adapterList);
                    if (!selection.adapterId) throw new Error('Choose an adapter.');
                    const adapterSupportsModel =
                        selection.adapterId === 'openai' ||
                        selection.adapterId === 'oip' ||
                        selection.protocol === 'openai-chat';
                    if (adapterSupportsModel) {
                        if (form.model.trim()) config.model = form.model.trim();
                        else delete config.model;
                    }
                    payload = {
                        name,
                        component_type: 'endpoint',
                        source: 'url',
                        source_config: { url },
                        url,
                        protocol: selection.protocol,
                        adapter: selection.adapterId,
                        adapter_config: config,
                        ...(selection.preset ? { preset: selection.preset } : {}),
                        scope: form.scope,
                    };
                    if (form.secret) payload.secret = form.secret;
                }

                const created = await createComponent(pid, payload);
                if (uploadFile) {
                    try {
                        await uploadComponentFile(created.pid, uploadFile);
                    } catch (uploadError) {
                        setError(
                            `Connection “${name}” was created, but the file upload failed: ${
                                uploadError instanceof Error
                                    ? uploadError.message
                                    : 'unknown upload error'
                            }`,
                        );
                        setForm(null);
                        await load({ silent: true });
                        return;
                    }
                }
                if (form.scope === 'assessed' && form.linkKey && qualification) {
                    await linkCardComponent(pid, qualification.pid, form.linkKey, created.pid);
                }
                if (form.scope === 'configurator') {
                    await writeConfigurator(created.pid);
                }
                setNotice(
                    form.scope === 'assessed'
                        ? `Connection created for ${name}.`
                        : form.scope === 'configurator'
                          ? 'Configurator LLM added.'
                          : 'Test tool LLM added.',
                );
            } else {
                const componentType = form.componentType ?? form.kind;
                let updated: AIComponent;
                let uploadFile: File | null = null;
                if (componentType === 'datashape') {
                    updated = await updateComponent(form.componentPid!, { name });
                } else if (componentType === 'dataset' || componentType === 'model') {
                    if (form.sourceKind === 'url') {
                        const url = form.url.trim();
                        if (!url) throw new Error('A URL is required.');
                        const format = formatFromUrl(url);
                        updated = await updateComponent(form.componentPid!, {
                            name,
                            source: 'url',
                            source_config: { url },
                            ...(format ? { format } : {}),
                        });
                    } else {
                        if (form.originalSource !== 'upload' && !form.file) {
                            throw new Error('Choose a file to upload.');
                        }
                        uploadFile = form.file;
                        updated = await updateComponent(form.componentPid!, {
                            name,
                            source: 'upload',
                        });
                    }
                } else {
                    const url = form.url.trim();
                    if (!url) throw new Error('A base URL is required.');
                    let config: Record<string, unknown> = {};
                    try {
                        const parsed = form.configJson.trim() ? JSON.parse(form.configJson) : {};
                        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                            throw new Error('not an object');
                        }
                        config = parsed as Record<string, unknown>;
                    } catch {
                        throw new Error('Adapter config must be a JSON object.');
                    }
                    const selection = endpointSelection(form, adapterList);
                    if (!selection.adapterId) throw new Error('Choose an adapter.');
                    const adapterSupportsModel =
                        selection.adapterId === 'openai' ||
                        selection.adapterId === 'oip' ||
                        selection.protocol === 'openai-chat';
                    if (adapterSupportsModel) {
                        if (form.model.trim()) config.model = form.model.trim();
                        else delete config.model;
                    }
                    updated = await updateComponent(form.componentPid!, {
                        name,
                        component_type: 'endpoint',
                        source: 'url',
                        source_config: { url },
                        url,
                        protocol: selection.protocol,
                        adapter: selection.adapterId,
                        adapter_config: config,
                        ...(selection.preset ? { preset: selection.preset } : {}),
                        ...(form.secret ? { secret: form.secret } : {}),
                    });
                }
                if (uploadFile) {
                    try {
                        await uploadComponentFile(form.componentPid!, uploadFile);
                    } catch (uploadError) {
                        setError(
                            `Connection “${name}” was saved, but the file upload failed: ${
                                uploadError instanceof Error
                                    ? uploadError.message
                                    : 'unknown upload error'
                            }`,
                        );
                        setForm(null);
                        await load({ silent: true });
                        return;
                    }
                }
                if (form.scope === 'assessed' && form.linkKey && qualification) {
                    await linkCardComponent(pid, qualification.pid, form.linkKey, updated.pid);
                }
                setNotice('Connection updated.');
            }
            setForm(null);
            await load({ silent: true });
        } catch (e) {
            setFormError(e instanceof Error ? e.message : 'could not save the connection');
        } finally {
            setSaving(false);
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

    const submitLabel = form
        ? form.mode === 'edit'
            ? 'Save changes'
            : form.scope === 'assessed'
              ? 'Create connection'
              : form.scope === 'configurator'
                ? 'Add configurator LLM'
                : 'Add test tool LLM'
        : 'Save';

    const showEndpointFields =
        form !== null && (form.scope !== 'assessed' || isEndpointKind(form.kind));
    const selectedDataset = form?.sourceDatasetPid
        ? systemComponents.find((c) => c.pid === form.sourceDatasetPid)
        : undefined;
    const cannotSubmit = Boolean(
        saving ||
            (form?.scope === 'assessed' &&
                form.mode === 'create' &&
                form.kind === 'datashape' &&
                (datasetOptions.length === 0 || !form.sourceDatasetPid)),
    );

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
                                                            openEditConnection(
                                                                component,
                                                                'assessed',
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
                                                <button
                                                    type="button"
                                                    className="guided-components-btn guided-components-btn--primary"
                                                    onClick={() => openCreateForCard(link)}
                                                >
                                                    Create connection
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}

                {otherSystemComponents.length > 0 && (
                    <div className="guided-components-other" data-testid="other-system-components">
                        <h4>Other system components</h4>
                        <p className="guided-components-hint">
                            System components not referenced by the AI card (edit or remove them in
                            the advanced component editor below).
                        </p>
                        <ul>
                            {otherSystemComponents.map((c) => (
                                <li key={c.pid}>
                                    <strong>{c.name}</strong>
                                    <span className="guided-components-meta">
                                        {c.component_type}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </section>

            <section className="guided-components-section" data-testid="guided-components-configurator">
                <div className="guided-components-section-head">
                    <div>
                        <h3>Configurator</h3>
                        <p>
                            LLM connection used by the configurator itself for its AI calls (risk
                            mapper, card agent). Only OpenAI-compatible LLM endpoints qualify.
                        </p>
                    </div>
                    <button
                        type="button"
                        className="guided-components-btn guided-components-btn--primary"
                        onClick={() => openCreateLlm('configurator')}
                    >
                        Add configurator LLM
                    </button>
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
                                onClick={() => openEditConnection(configurator, 'configurator')}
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
                            LLM connections used by plugins for other purposes, not the system
                            being assessed. Only OpenAI-compatible LLM endpoints qualify.
                        </p>
                    </div>
                    <button
                        type="button"
                        className="guided-components-btn guided-components-btn--primary"
                        onClick={() => openCreateLlm('test_tool')}
                    >
                        Add test tool LLM
                    </button>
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
                                        onClick={() => openEditConnection(c, 'test_tool')}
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
                <AISystemSettings presentation="assessment" />
            </details>

            <AppDialog
                open={form !== null}
                onClose={() => {
                    if (!saving) setForm(null);
                }}
                maxWidth="sm"
                fullWidth
                title={form?.title ?? 'Connection'}
                actions={
                    <>
                        <button
                            type="button"
                            className="guided-components-btn guided-components-btn--ghost"
                            disabled={saving}
                            onClick={() => setForm(null)}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="guided-components-btn guided-components-btn--primary"
                            disabled={cannotSubmit}
                            onClick={() => void submitConnection()}
                        >
                            {saving ? 'Saving…' : submitLabel}
                        </button>
                    </>
                }
            >
                {form && (
                    <div className="guided-components-form">
                        {formError && (
                            <p className="guided-components-error" role="alert">
                                {formError}
                            </p>
                        )}
                        <label className="guided-components-field">
                            <span>Name</span>
                            <input
                                aria-label="Name"
                                value={form.name}
                                onChange={(e) => updateForm({ name: e.target.value })}
                            />
                        </label>

                        {form.scope === 'assessed' && form.mode === 'create' && (
                            <label className="guided-components-field">
                                <span>Component type</span>
                                <select
                                    aria-label="Component type"
                                    value={form.kind}
                                    onChange={(e) => changeKind(e.target.value as ComponentKind)}
                                >
                                    {COMPONENT_TYPE_OPTIONS.map((option) => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )}

                        {showEndpointFields && (
                            <>
                                {form.scope === 'assessed' &&
                                    (form.mode === 'edit' || form.kind === 'custom') && (
                                        <label className="guided-components-field">
                                            <span>Adapter</span>
                                            <select
                                                aria-label="Adapter"
                                                value={form.adapterId}
                                                onChange={(e) =>
                                                    updateForm({ adapterId: e.target.value })
                                                }
                                            >
                                                {adapterList.map((a) => (
                                                    <option key={a.id} value={a.id}>
                                                        {a.label || a.id} ({a.id})
                                                    </option>
                                                ))}
                                            </select>
                                        </label>
                                    )}
                                <label className="guided-components-field">
                                    <span>Base URL</span>
                                    <input
                                        aria-label="Base URL"
                                        value={form.url}
                                        placeholder="https://api.openai.com/v1"
                                        onChange={(e) => updateForm({ url: e.target.value })}
                                    />
                                </label>
                                {supportsModel && (
                                    <label className="guided-components-field">
                                        <span>Model</span>
                                        <input
                                            aria-label="Model"
                                            value={form.model}
                                            placeholder="e.g. gpt-4o-mini"
                                            onChange={(e) => updateForm({ model: e.target.value })}
                                        />
                                    </label>
                                )}
                                <label className="guided-components-field">
                                    <span>API key</span>
                                    <input
                                        aria-label="API key"
                                        type="password"
                                        value={form.secret}
                                        placeholder={
                                            form.hasSecret
                                                ? 'Key set — leave blank to keep'
                                                : 'Optional'
                                        }
                                        onChange={(e) => updateForm({ secret: e.target.value })}
                                    />
                                </label>
                                {form.scope === 'assessed' && (
                                    <label className="guided-components-field">
                                        <span>Adapter config (JSON)</span>
                                        <textarea
                                            aria-label="Adapter config (JSON)"
                                            rows={3}
                                            value={form.configJson}
                                            onChange={(e) =>
                                                updateForm({ configJson: e.target.value })
                                            }
                                        />
                                    </label>
                                )}
                            </>
                        )}

                        {form.scope === 'assessed' &&
                            !showEndpointFields &&
                            (form.kind === 'dataset' || form.kind === 'model') && (
                                <>
                                    <label className="guided-components-field">
                                        <span>Source</span>
                                        <select
                                            aria-label="Source"
                                            value={form.sourceKind}
                                            onChange={(e) =>
                                                updateForm({
                                                    sourceKind: e.target.value as
                                                        | 'upload'
                                                        | 'url',
                                                    file: null,
                                                })
                                            }
                                        >
                                            <option value="upload">Upload file</option>
                                            <option value="url">URL</option>
                                        </select>
                                    </label>
                                    {form.sourceKind === 'upload' ? (
                                        <label className="guided-components-field">
                                            <span>File</span>
                                            <input
                                                aria-label="File"
                                                type="file"
                                                onChange={(e) =>
                                                    updateForm({
                                                        file: e.target.files?.[0] ?? null,
                                                    })
                                                }
                                            />
                                            {form.mode === 'edit' &&
                                                form.originalSource === 'upload' && (
                                                    <span className="guided-components-hint">
                                                        Current file:
                                                        {form.format
                                                            ? ` ${form.format}`
                                                            : ' uploaded'}
                                                    </span>
                                                )}
                                        </label>
                                    ) : (
                                        <label className="guided-components-field">
                                            <span>URL</span>
                                            <input
                                                aria-label="URL"
                                                value={form.url}
                                                placeholder="https://example.test/data.csv"
                                                onChange={(e) => updateForm({ url: e.target.value })}
                                            />
                                            {formatFromUrl(form.url) && (
                                                <span className="guided-components-hint">
                                                    Detected format: {formatFromUrl(form.url)}
                                                </span>
                                            )}
                                        </label>
                                    )}
                                </>
                            )}

                        {form.scope === 'assessed' &&
                            !showEndpointFields &&
                            form.kind === 'datashape' && (
                                <>
                                    {form.mode === 'create' ? (
                                        <>
                                            {datasetOptions.length === 0 ? (
                                                <p
                                                    className="guided-components-hint"
                                                    data-testid="datashape-no-datasets"
                                                >
                                                    No dataset components in the system yet. Add a
                                                    dataset first.
                                                </p>
                                            ) : (
                                                <label className="guided-components-field">
                                                    <span>Source dataset</span>
                                                    <select
                                                        aria-label="Source dataset"
                                                        value={form.sourceDatasetPid}
                                                        onChange={(e) =>
                                                            void deriveForDataset(e.target.value)
                                                        }
                                                    >
                                                        <option value="">
                                                            Choose a dataset…
                                                        </option>
                                                        {datasetOptions.map((d) => (
                                                            <option key={d.pid} value={d.pid}>
                                                                {d.name}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </label>
                                            )}
                                            {form.deriving && (
                                                <p className="guided-components-hint">
                                                    Deriving features…
                                                </p>
                                            )}
                                            {form.deriveError && (
                                                <p
                                                    className="guided-components-error"
                                                    role="alert"
                                                >
                                                    {form.deriveError}
                                                </p>
                                            )}
                                            {form.derivedFeatures && (
                                                <p
                                                    className="guided-components-hint"
                                                    data-testid="datashape-derived-hint"
                                                >
                                                    Derived {form.derivedFeatures.length} feature
                                                    {form.derivedFeatures.length === 1 ? '' : 's'} from{' '}
                                                    {selectedDataset?.name || 'the dataset'}.
                                                </p>
                                            )}
                                        </>
                                    ) : (
                                        <p className="guided-components-hint">
                                            Derived from{' '}
                                            {selectedDataset?.name ||
                                                form.sourceDatasetPid ||
                                                'the source dataset'}
                                            . Rename the connection without re-deriving.
                                        </p>
                                    )}
                                </>
                            )}
                    </div>
                )}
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
