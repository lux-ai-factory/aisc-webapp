import {API_VERSION_PREFIX} from "../config.tsx";
import {Project, PluginFeatureFlags, PluginInputDefinition, Package,
AIComponent, AISystem,
ProjectStatsOverview,
    MetricScoreSummary,
    PluginUsageSummary,
    PluginRunDuration,} from "../models/models.tsx";
import { ProjectConfig, ValidationReport } from "../models/models.tsx";

const API_URL = import.meta.env.VITE_API_URL + API_VERSION_PREFIX;


export const getPlugins = async () => {
    const res = await fetch(`${API_URL}/plugins`);
    return await res.json() as Package[];
};

export const getProject = async (project_uuid: string) => {
    if (!project_uuid) throw new Error('Invalid uuid');
    const res = await fetch(`${API_URL}/projects/${project_uuid}`);
    return await res.json() as Project;
};

export const getPluginFeatureFlags = async (plugin_pid: string) => {
    if (!plugin_pid) throw new Error("Plugin PID is required");

    const res = await fetch(`${API_URL}/plugins/${plugin_pid}/feature_flags`);
    if (!res.ok) throw new Error('Network response was not ok');

    return await res.json() as PluginFeatureFlags;
};

export const getPluginInputDefinitions = async (plugin_pid: string) => {
    if (!plugin_pid) throw new Error("Plugin PID is required");

    const res = await fetch(`${API_URL}/plugins/${plugin_pid}/input_definitions`);
    if (!res.ok) throw new Error('Network response was not ok');

    return await res.json() as PluginInputDefinition[];
};

export const getPluginProjectConfigDefinitions = async (plugin_pid: string) => {
    const res = await fetch(`${API_URL}/plugins/${plugin_pid}/project_config_definitions`);
    if (!res.ok) throw new Error('Failed to fetch plugin project config definitions');
    return await res.json();
};

/** The model-listing response (ADR 0009): a cached list, or a warming handle. */
export interface ModelListingResponse {
    status: 'ready' | 'warming' | 'error';
    models: string[];
    error: string | null;
    job_id: string | null;
}

export const getComponentModels = async (
    component_pid: string,
    refresh = false,
): Promise<ModelListingResponse> => {
    const query = refresh ? "?refresh=true" : "";
    const res = await fetch(`${API_URL}/components/${component_pid}/models${query}`);
    if (!res.ok && res.status !== 202) throw new Error('Failed to fetch component models');
    return await res.json();
};

export const getComponentModelsStatus = async (
    component_pid: string,
    job_id: string,
): Promise<ModelListingResponse> => {
    const res = await fetch(
        `${API_URL}/components/${component_pid}/models/status?job_id=${encodeURIComponent(job_id)}`,
    );
    if (!res.ok) throw new Error('Failed to fetch the model listing status');
    return await res.json();
};

export const getProjectModelsStatus = async (
    projectPid: string,
    job_id: string,
): Promise<ModelListingResponse> => {
    const res = await fetch(
        `${API_URL}/projects/${projectPid}/components/list-models/status?job_id=${encodeURIComponent(job_id)}`,
    );
    if (!res.ok) throw new Error('Failed to fetch the model listing status');
    return await res.json();
};

/** Poll a warming listing until it is ready (or errors), then return it. */
export async function pollModelListing(
    fetchStatus: () => Promise<ModelListingResponse>,
    onWarming?: () => void,
    intervalMs = 3000,
    timeoutMs = 900000,
): Promise<ModelListingResponse> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        const result = await fetchStatus();
        if (result.status !== 'warming') return result;
        onWarming?.();
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }
    return { status: 'error', models: [], error: 'Timed out preparing the adapter', job_id: null };
}

/** One field of an adapter's declared form (ADR 0010). */
export interface AdapterInputManifest {
    key: string;
    label: string;
    target: 'url' | 'secret' | 'config';
    widget: 'text' | 'textarea' | 'number' | 'boolean' | 'select' | 'json' | 'url' | 'secret' | 'model';
    required?: boolean;
    secret?: boolean;
    default?: unknown;
    help?: string;
    options?: string[] | null;
    config_key?: string;
}

/** One endpoint adapter from the catalogue (ADR 0009/0010): its id, the target
 *  protocol it speaks, the face protocols it serves, the JSON schema of the
 *  config it accepts, and the form it declares (``inputs``). */
export interface AdapterOption {
    id: string;
    label: string;
    speaks: string;
    serves: string[];
    /** Where the adapter comes from: ``builtin`` (the standard library) or a
     *  plugin package (``local``/``registry``). ADR 0011/0012. */
    source: string;
    /** The defining class name (e.g. ``OpenAiEndpointAdapter``). */
    className?: string;
    /** The package that ships it (e.g. ``aisc-plugin-interface``). */
    packageName?: string;
    /** The package version. */
    packageVersion?: string;
    config_schema?: Record<string, unknown>;
    inputs: AdapterInputManifest[];
}

/** Flatten the adapter catalogue (GET /adapters) to its endpoint adapters. */
export function adaptersFromCatalogue(body: unknown): AdapterOption[] {
    return flattenAdapters(body, "endpoint").map((a) => ({
        id: a.id,
        label: a.label,
        speaks: a.speaks || "",
        serves: a.serves || [],
        source: a.source || "",
        className: a.className,
        packageName: a.packageName,
        packageVersion: a.packageVersion,
        config_schema: a.config_schema,
        inputs: a.inputs ?? [],
    }));
}

/** One data adapter from the catalogue (ADR 0009/0010): what it reads, what it
 *  produces, and the form it declares (``inputs``). */
export interface DataAdapterOption {
    id: string;
    label: string;
    reads: string[];
    produces: string[];
    /** Where the adapter comes from: ``builtin`` or a plugin package. */
    source: string;
    /** The defining class name (e.g. ``CsvDataAdapter``). */
    className?: string;
    /** The package that ships it (e.g. ``aisc-plugin-interface``). */
    packageName?: string;
    /** The package version. */
    packageVersion?: string;
    config_schema?: Record<string, unknown>;
    inputs: AdapterInputManifest[];
}

/** Flatten the adapter catalogue (GET /adapters) to its data adapters. */
export function dataAdaptersFromCatalogue(body: unknown): DataAdapterOption[] {
    return flattenAdapters(body, "reader").map((a) => ({
        id: a.id,
        label: a.label,
        reads: a.reads ?? [],
        produces: a.produces ?? [],
        source: a.source || "",
        className: a.className,
        packageName: a.packageName,
        packageVersion: a.packageVersion,
        config_schema: a.config_schema,
        inputs: a.inputs ?? [],
    }));
}

/** One **source** adapter from the catalogue (ADR 0014/0017): a data component's
 *  origin (``upload``/``http``/…) or an endpoint's **address** (``url``), plus its
 *  descriptor form (``inputs``). */
export interface SourceAdapterOption {
    id: string;
    label: string;
    /** Where the adapter comes from: ``builtin`` or a plugin package. */
    source: string;
    /** What it can yield (ADR 0017/0018): ``"bytes"`` (a reader reads them) and/or
     *  ``"address"`` (a translator talks to it). A URL source yields both. */
    yields: ('bytes' | 'address')[];
    /** The defining class name (e.g. ``HttpSourceAdapter``). */
    className?: string;
    /** The package that ships it (e.g. ``aisc-plugin-interface``). */
    packageName?: string;
    /** The package version. */
    packageVersion?: string;
    config_schema?: Record<string, unknown>;
    inputs: AdapterInputManifest[];
}

/** Normalise a source's ``yields`` (a string, a list, or absent) to a list of the
 *  known values; default to ``["bytes"]``. ADR 0017/0018. */
function normalizeYields(value: unknown): ('bytes' | 'address')[] {
    const raw = Array.isArray(value) ? value : value == null ? [] : [value];
    const out = raw.filter((v): v is 'bytes' | 'address' => v === 'bytes' || v === 'address');
    return out.length ? out : ['bytes'];
}

/** Flatten the adapter catalogue (GET /adapters) to its source adapters. */
export function sourceAdaptersFromCatalogue(body: unknown): SourceAdapterOption[] {
    return flattenAdapters(body, "source").map((a) => ({
        id: a.id,
        label: a.label,
        source: a.source || "",
        yields: normalizeYields(a.yields),
        className: a.className,
        packageName: a.packageName,
        packageVersion: a.packageVersion,
        config_schema: a.config_schema,
        inputs: a.inputs ?? [],
    }));
}

/** The provenance of an adapter option: package · class · version (ADR 0016). */
export function adapterOrigin(a: { packageName?: string; className?: string; packageVersion?: string }): string {
    return [a.packageName, a.className, a.packageVersion].filter(Boolean).join(" · ");
}

interface RawAdapterManifest {
    id?: string;
    kind?: string;
    /** Every role this adapter fills (ADR 0016); falls back to ``[kind]``. */
    roles?: string[];
    /** A source's output(s): ``"bytes"`` and/or ``"address"`` (ADR 0017/0018). */
    yields?: string | string[];
    label?: string;
    /** The defining class name (the plugin-manager emits it as ``class``). */
    class?: string;
    speaks?: string;
    serves?: string[];
    reads?: string[];
    produces?: string[];
    /** The package's source (``builtin``/``local``/``registry``), from the entry. */
    source?: string;
    /** The manifest's own package/version (the entry keys are the fallback). */
    package?: string;
    package_version?: string;
    config_schema?: Record<string, unknown>;
    inputs?: AdapterInputManifest[];
}

/** Every role an adapter manifest fills (ADR 0016): its ``roles`` else its ``kind``
 *  (``data`` normalised to the ``reader`` role). A composite adapter fills several,
 *  so it is offered in each matching column. */
function manifestRoles(a: RawAdapterManifest): string[] {
    const raw = a.roles?.length ? a.roles : [a.kind ?? ""];
    return raw.map((r) => (r === "data" ? "reader" : r));
}

interface FlattenedAdapter extends RawAdapterManifest {
    id: string;
    label: string;
    className: string;
    packageName: string;
    packageVersion: string;
}

/** Every adapter manifest with the given role, from every package/version. */
function flattenAdapters(body: unknown, role: string): FlattenedAdapter[] {
    const packages = (body as { packages?: Record<string, Record<string, { source?: string; adapters?: unknown[] }>> })?.packages ?? {};
    const out: FlattenedAdapter[] = [];
    for (const [packageName, versions] of Object.entries(packages)) {
        for (const [packageVersion, entry] of Object.entries(versions)) {
            for (const raw of entry.adapters ?? []) {
                const a = raw as RawAdapterManifest;
                if (a.id && manifestRoles(a).includes(role)) {
                    out.push({
                        ...a,
                        source: entry.source || "",
                        id: a.id,
                        label: a.label || a.id,
                        className: a.class || "",
                        packageName: a.package || packageName,
                        packageVersion: a.package_version || packageVersion,
                    });
                }
            }
        }
    }
    return out;
}

/** A face's run-time parameter (ADR 0010): an option a run sets per bound slot. */
export interface FaceParameterManifest {
    key: string;
    label: string;
    widget: string;
    required?: boolean;
    default?: unknown;
    help?: string;
    options?: string[] | null;
}

export interface FaceManifest {
    id: string;
    parameters: FaceParameterManifest[];
}

/** The face catalogue (GET /faces): each face's run-time parameters (ADR 0010). */
export const getFaces = async (): Promise<FaceManifest[]> => {
    const res = await fetch(`${API_URL}/faces`);
    if (!res.ok) throw new Error('Failed to fetch the face catalogue');
    const body = (await res.json()) as { faces?: FaceManifest[] };
    return body.faces ?? [];
};

/** The endpoint adapters the platform can run (ADR 0009). */
export const getAdapters = async (): Promise<AdapterOption[]> => {
    const res = await fetch(`${API_URL}/adapters`);
    if (!res.ok) throw new Error('Failed to fetch adapters');
    return adaptersFromCatalogue(await res.json());
};

/** A target protocol from the registry (ADR 0009): the values a component's
 *  Protocol may take. `face` marks a protocol a plugin can be handed. */
export interface AdapterProtocol {
    id: string;
    label: string;
    face?: boolean;
}

/** The protocol registry carried by the adapter catalogue (GET /adapters). */
export function protocolsFromCatalogue(body: unknown): AdapterProtocol[] {
    return ((body as { protocols?: AdapterProtocol[] })?.protocols ?? []);
}

/** One adapter's manifest from the catalogue (GET /adapters). */
export interface AdapterManifest {
    id: string;
    class?: string;
    module?: string;
    label?: string;
    /** The adapter role (ADR 0015): a source (fetches bytes), a reader (`data`:
     *  parses bytes) or an endpoint (talks to a live service). ``kind`` is the
     *  primary role, for back-compat. */
    kind: 'data' | 'endpoint' | 'source';
    /** Every role the adapter fills (ADR 0016): any of ``source``/``reader``/
     *  ``endpoint``. A class may fill several (a source + reader, or a source +
     *  translator). Falls back to ``[kind]`` for an older manifest. */
    roles?: string[];
    version?: string;
    package?: string;
    package_version?: string;
    source?: string;
    // data adapters
    reads?: string[];
    produces?: string[];
    // endpoint adapters
    speaks?: string;
    serves?: string[];
    passthrough?: boolean;
    capabilities?: Record<string, boolean>;
    // the declared form (ADR 0010)
    inputs?: AdapterInputManifest[];
    config_schema?: Record<string, unknown>;
}

export interface AdapterCatalogueEntry {
    source?: string;
    adapters?: AdapterManifest[];
    presets?: unknown[];
}

export interface AdapterCatalogue {
    abi_version?: string;
    protocols?: AdapterProtocol[];
    packages: Record<string, Record<string, AdapterCatalogueEntry>>;
}

/** The whole adapter catalogue (built-in + plugin-shipped), unflattened. */
export const getAdapterCatalogue = async (): Promise<AdapterCatalogue> => {
    const res = await fetch(`${API_URL}/adapters`);
    if (!res.ok) throw new Error('Failed to fetch adapters');
    return await res.json() as AdapterCatalogue;
};

export const getEvaluationInputsTemplate = async (
    project_pid: string,
): Promise<Record<string, Record<string, { component_pid: string; value?: Record<string, unknown> }>>> => {
    const res = await fetch(`${API_URL}/projects/${project_pid}/evaluation-inputs-template`);
    if (!res.ok) throw new Error('Failed to fetch previous evaluation inputs');
    return await res.json();
};

export const getProjectConfigs = async (projectPid: string): Promise<ProjectConfig[]> => {
    const res = await fetch(`${API_URL}/project/settings/${projectPid}`);
    if (!res.ok) throw new Error('Failed to fetch project settings');
    return await res.json();
};

/** The project's assessed AISystem and its system-attached components. */
export const getAISystem = async (projectPid: string): Promise<AISystem> => {
    const res = await fetch(`${API_URL}/projects/${projectPid}/aisystem`);
    if (!res.ok) throw new Error('Failed to fetch the AI system');
    return await res.json();
};

export const createComponent = async (
    projectPid: string,
    data: Record<string, unknown>,
): Promise<AIComponent> => {
    const res = await fetch(`${API_URL}/projects/${projectPid}/components`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string } | null;
        throw new Error(body?.detail ?? 'Could not add the component');
    }
    return await res.json();
};

export const updateComponent = async (
    componentPid: string,
    data: Record<string, unknown>,
): Promise<AIComponent> => {
    const res = await fetch(`${API_URL}/components/${componentPid}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string } | null;
        throw new Error(body?.detail ?? 'Could not save the component');
    }
    return await res.json();
};

export const uploadComponentFile = async (
    componentPid: string,
    file: File,
): Promise<{ file_name?: string; file_size?: number }> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${API_URL}/components/${componentPid}/data`, {
        method: 'PUT',
        body: formData,
    });
    if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string } | null;
        throw new Error(body?.detail ?? 'Could not upload the component file');
    }
    return (await res.json().catch(() => ({}))) as { file_name?: string; file_size?: number };
};

export const cloneLlmComponent = async (
    componentPid: string,
    data: { scope: 'configurator' | 'test_tool'; name?: string },
): Promise<AIComponent> => {
    const res = await fetch(`${API_URL}/components/${componentPid}/clone-llm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { detail?: string } | null;
        throw new Error(body?.detail ?? 'Could not copy the LLM component');
    }
    return await res.json();
};

export const deleteComponent = async (componentPid: string): Promise<void> => {
    const res = await fetch(`${API_URL}/components/${componentPid}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Could not delete the component');
};

export const getProjectEndpoints = async (projectPid: string): Promise<AIComponent[]> => {
    const res = await fetch(`${API_URL}/projects/${projectPid}/endpoints`);
    if (!res.ok) throw new Error('Failed to fetch the project endpoints');
    return await res.json();
};

export const createProjectConfig = async (projectPid: string, data: object): Promise<ProjectConfig> => {
    const res = await fetch(`${API_URL}/project/settings/${projectPid}`, { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data) });
    if (!res.ok) {
        const error = new Error(
            res.status === 409
                ? 'A secret with this key already exists'
                : 'Failed to create project setting',
        ) as Error & { status?: number };
        error.status = res.status;
        throw error;
    }
    return await res.json();
};

export const updateProjectConfig = async (projectPid: string, settingPid: string, data: object): Promise<ProjectConfig> => {
    const res = await fetch(`${API_URL}/project/settings/${projectPid}/${settingPid}`, { method: 'PATCH', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data) });
    if (!res.ok) throw new Error('Failed to update project setting');
    return await res.json();
};

export const deleteProjectConfig = async (projectPid: string, settingPid: string) => {
    const res = await fetch(`${API_URL}/project/settings/${projectPid}/${settingPid}`, {method: 'DELETE'});
    if (!res.ok) throw new Error('Failed to delete project setting');
};

/** The result of a source-descriptor reachability check (ADR 0014/0019). */
export interface SourceValidation {
    exists: boolean;
    status: number | null;
    format: string | null;
    /** What the address looks like (ADR 0019): a **file**, a live **endpoint**, or
     *  **unknown** (no reachability/file signal). */
    kind: 'file' | 'endpoint' | 'unknown';
    /** The target's ``Content-Type`` from the HEAD, when it answered. */
    content_type?: string | null;
    error: string | null;
}

/** Check a source descriptor's target exists (a UI affordance). The token is the
 *  typed value or a stored project secret's key; the backend decrypts it. */
export const validateSource = async (
    projectPid: string,
    body: { source: string; source_config: Record<string, unknown>; component_type?: string; secret?: string; secret_key?: string },
): Promise<SourceValidation> => {
    const res = await fetch(`${API_URL}/projects/${projectPid}/sources/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        const detail = (await res.json().catch(() => null)) as { detail?: string } | null;
        throw new Error(detail?.detail ?? `Could not validate the source (HTTP ${res.status})`);
    }
    return await res.json() as SourceValidation;
};

export const deriveFeaturesFromDataset = async (projectPid: string, sourceDatasetPid: string): Promise<{ features?: unknown[] }> => {
    const res = await fetch(`${API_URL}/project/settings/${projectPid}/derive-features?source_dataset_pid=${sourceDatasetPid}`, {method: 'POST'});
    if (!res.ok) throw new Error('Failed to derive datashape');
    return await res.json();
};

export const validateDatasetAgainstDatashape = async (projectPid: string, settingPid: string, datasetPid: string): Promise<ValidationReport> => {
    const res = await fetch(`${API_URL}/project/settings/${projectPid}/${settingPid}/validate`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({dataset_pid: datasetPid})});
    if (!res.ok) throw new Error('Failed to validate dataset');
    return await res.json();
};

// Stats API

export const getProjectStatsOverview = async (projectPid: string): Promise<ProjectStatsOverview> => {
    const res = await fetch(`${API_URL}/stats/projects/${projectPid}/overview`);
    if (!res.ok) throw new Error('Failed to fetch project stats overview');
    return await res.json();
};

export const getProjectMetricBreakdown = async (projectPid: string): Promise<{ metrics: MetricScoreSummary[] }> => {
    const res = await fetch(`${API_URL}/stats/projects/${projectPid}/metrics`);
    if (!res.ok) throw new Error('Failed to fetch metric breakdown');
    return await res.json();
};

export const getProjectPluginUsage = async (projectPid: string): Promise<{ plugins: PluginUsageSummary[] }> => {
    const res = await fetch(`${API_URL}/stats/projects/${projectPid}/plugins`);
    if (!res.ok) throw new Error('Failed to fetch plugin usage');
    return await res.json();
};

export const getProjectPluginDurations = async (projectPid: string): Promise<{ runs: PluginRunDuration[] }> => {
    const res = await fetch(`${API_URL}/stats/projects/${projectPid}/plugin-durations`);
    if (!res.ok) throw new Error('Failed to fetch plugin durations');
    return await res.json();
};

// Measurements Aggregation API

export const getEvaluationDimensionKeys = async (
    evaluationPid: string, 
    evaluationPluginPid?: string,
    metricName?: string
): Promise<{ keys: string[] }> => {
    const res = await fetch(`${API_URL}/evaluations/${evaluationPid}/measurements/dimension-keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            evaluation_plugin_pid: evaluationPluginPid,
            metric_name: metricName
        }),
    });
    if (!res.ok) throw new Error('Failed to fetch dimension keys');
    return await res.json();
};

export const getEvaluationDimensionValues = async (
    evaluationPid: string, 
    key: string,
    evaluationPluginPid?: string,
    metricName?: string
): Promise<{ key: string, values: any[] }> => {
    const res = await fetch(`${API_URL}/evaluations/${evaluationPid}/measurements/dimension-values/${key}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            evaluation_plugin_pid: evaluationPluginPid,
            metric_name: metricName
        }),
    });
    if (!res.ok) throw new Error('Failed to fetch dimension values');
    return await res.json();
};

export const getEvaluationMetricNames = async (
    evaluationPid: string,
    evaluationPluginPid?: string
): Promise<{ names: string[] }> => {
    const res = await fetch(`${API_URL}/evaluations/${evaluationPid}/measurements/metric-names`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            evaluation_plugin_pid: evaluationPluginPid
        }),
    });
    if (!res.ok) throw new Error('Failed to fetch metric names');
    return await res.json();
}

export const aggregateEvaluationMeasurements = async (evaluationPid: string, aggregationRequest: {
    evaluation_plugin_pid?: string,
    plugin_name?: string,
    metric_name?: string,
    group_by?: string[],
    filters?: Record<string, any>,
    aggregations?: string[]
}): Promise<{ results: any[] }> => {
    const res = await fetch(`${API_URL}/evaluations/${evaluationPid}/measurements/aggregate`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify(aggregationRequest),
    });
    if (!res.ok) throw new Error('Failed to aggregate measurements');
    return await res.json();
};

/** A project member (backend MemberOut): subject is the stable identity key. */
export interface ProjectMember {
    subject: string;
    email: string | null;
    role: string;
}

async function errorDetail(res: Response, fallback: string): Promise<string> {
    try {
        const body = await res.json();
        if (body && typeof body.detail === 'string' && body.detail) return body.detail;
    } catch {
        /* not JSON */
    }
    return `${fallback} (HTTP ${res.status})`;
}

export const listProjectMembers = async (projectPid: string): Promise<ProjectMember[]> => {
    const res = await fetch(`${API_URL}/projects/${projectPid}/members`);
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not load members'));
    return (await res.json()) as ProjectMember[];
};

export const addProjectMember = async (
    projectPid: string,
    data: { subject: string; email?: string | null; role: string },
): Promise<ProjectMember> => {
    const res = await fetch(`${API_URL}/projects/${projectPid}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not add member'));
    return (await res.json()) as ProjectMember;
};

export const setProjectMemberRole = async (
    projectPid: string,
    subject: string,
    role: string,
): Promise<ProjectMember> => {
    const res = await fetch(`${API_URL}/projects/${projectPid}/members/${encodeURIComponent(subject)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not change role'));
    return (await res.json()) as ProjectMember;
};

export const removeProjectMember = async (projectPid: string, subject: string): Promise<void> => {
    const res = await fetch(`${API_URL}/projects/${projectPid}/members/${encodeURIComponent(subject)}`, {
        method: 'DELETE',
    });
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not remove member'));
};

/** Delete a project and its project-owned rows (owners/admins; backend enforces). */
export const deleteProject = async (projectPid: string): Promise<void> => {
    if (!projectPid) throw new Error('Invalid project id');
    const res = await fetch(`${API_URL}/projects/${projectPid}`, { method: 'DELETE' });
    if (!res.ok) throw new Error(await errorDetail(res, 'Could not delete project'));
};
