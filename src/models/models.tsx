export type AIComponentType = 'dataset' | 'model' | 'datashape' | 'endpoint';

/** Core component role slugs (ADR 0024). Roles are multi-valued and orthogonal
 * to the component's source+facet type. `assessed` = part of the assessed AI
 * system; `tool` and the pilot helper roles (`judge`, `attacker`, `grader`,
 * `embedder`, `generator`) form the tool family, valid only on OpenAI-compatible
 * LLM endpoints. Helper roles effectively grant `tool` for matching/eligibility,
 * while stored/API roles stay exactly as submitted. */
export const ROLE_ASSESSED = 'assessed';
export const ROLE_TOOL = 'tool';
export const HELPER_COMPONENT_ROLES = ['judge', 'attacker', 'grader', 'embedder', 'generator'] as const;
export const TOOL_FAMILY_ROLES = ['tool', ...HELPER_COMPONENT_ROLES] as const;
export const SUGGESTED_COMPONENT_ROLES = [
    'assessed', 'tool', 'judge', 'attacker', 'grader', 'embedder', 'generator',
] as const;
export const COMPONENT_ROLE_SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;

const COMPONENT_ROLE_LABELS: Record<string, string> = {
    assessed: 'Assessed',
    tool: 'Tool',
    judge: 'Judge',
    attacker: 'Attacker',
    grader: 'Grader',
    embedder: 'Embedder',
    generator: 'Generator',
};

/** Human-readable label for a component role slug (unknown slugs are shown as-is). */
export function componentRoleLabel(role: string): string {
    return COMPONENT_ROLE_LABELS[role] ?? role;
}

/** Normalize one custom role slug typed by a user. */
export function normalizeComponentRole(raw: string): string {
    return raw.trim().toLowerCase();
}

/** All roles of a component, treating an older fixture without `roles` as assessed. */
export function componentRoles(c: Pick<AIComponent, 'roles'> | null | undefined): string[] {
    if (Array.isArray(c?.roles) && c.roles.length > 0) return c.roles;
    return c?.roles === undefined ? [ROLE_ASSESSED] : [];
}

/** Add a role to a component's role list, preserving existing roles. */
export function withComponentRole(roles: string[] | undefined, role: string): string[] {
    const current = roles ?? [];
    return current.includes(role) ? [...current] : [...current, role];
}

/** Whether a role slug belongs to the tool family (generic `tool` or helper). */
export function isToolFamilyRole(role: string): boolean {
    return (TOOL_FAMILY_ROLES as readonly string[]).includes(role);
}

/** Whether a role slug is a pilot helper role (judge/attacker/grader/embedder/generator). */
export function isHelperComponentRole(role: string): boolean {
    return (HELPER_COMPONENT_ROLES as readonly string[]).includes(role);
}

/** Effective component roles for matching/eligibility: raw stored roles plus
 * `tool` when any helper role is present. Does not mutate or expand display roles. */
export function effectiveComponentRoles(
    input: string[] | Pick<AIComponent, 'roles'> | null | undefined,
): string[] {
    const roles = Array.isArray(input) ? input : (input?.roles ?? []);
    if (roles.some(isHelperComponentRole) && !roles.includes(ROLE_TOOL)) {
        return [...roles, ROLE_TOOL];
    }
    return [...roles];
}

/** Whether the component effectively carries a role (helper → effective tool). */
export function componentHasEffectiveRole(
    component: Pick<AIComponent, 'roles'> | null | undefined,
    role: string,
): boolean {
    return effectiveComponentRoles(component).includes(role);
}

export interface AIComponent {
    pid: string;
    name: string;
    description: string;
    component_type: AIComponentType;
    data: string;
    file_size: number | null;
    format?: string;
    /** A data component's origin (ADR 0014): a source-adapter id. */
    source?: string;
    /** The source adapter's descriptor (e.g. `{"url": ...}`). */
    source_config?: Record<string, unknown>;
    source_dataset_pid?: string | null;
    json_value?: Record<string, unknown>;
    // endpoint components (ADR 0009)
    url?: string;
    protocol?: string;
    adapter?: string;
    /** A file component's auto-picked data adapter (its `format` → adapter). */
    data_adapter?: string;
    adapter_version?: string;
    adapter_config?: Record<string, unknown>;
    preset?: string;
    secret_key?: string;
    has_secret?: boolean;
    secret_headers?: string[];
    /** Multi-valued role slugs (ADR 0024): assessed, tool, judge/generator/custom. */
    roles?: string[];
}

/** A model/dataset component whose bytes come from a remote URL (ADR 0013) rather
 * than an uploaded artifact. The origin is `source`; `data` is empty. */
export function isReferenceComponent(c: AIComponent): boolean {
    return (c.component_type === 'model' || c.component_type === 'dataset')
        && !c.data
        && (!!c.source && c.source !== 'upload');
}

export interface AISystem {
    pid: string;
    name: string;
    description: string;
    components: AIComponent[];
}

export interface Project {
    pid: string;
    name: string;
    description?: string;
    created_at?: string;
    plugins: Plugin[];
    components: AIComponent[];
}

export interface Evaluation {
    pid: string;
    project: Project
    status: string;
    evaluation_plugins: Plugin[];
    task: string;
}

export interface Package {
    package_name: string;
    version: string;
    source: string;
}

export interface Plugin {
    pid: string;
    name: string;
    config: object
    display_icon: string;
    plugin_config?: PluginConfig | null;
    /** the plugin's current configuration, when it has one */
    plugin_config_id?: number | null;
    package_name: string;
    version: string;
    display_name: string;
    plugin_pid: string;
    enabled: boolean;
    status: string;
}

export interface TaskProgress {
    progress: number;
    extra: object
}

export interface ProjectPluginConfigState {
    plugin_config_id?: number | null;
    /** the name its author gave the current configuration ("" for none) */
    name?: string;
    config?: object | null;
    formSchema: object;
    uiSchema: object
    project_config_definitions?: ProjectConfigDefinition[];
    project_config_selections?: ProjectConfigSelection[];
    project_configs?: ProjectConfig[];
    description?: string;
}

export type SettingCategory = 'secrets' | 'datashape' | 'variables' | 'api_endpoint';
export type EndpointType = 'openai_compatible' | 'rest';
export type SettingValueType = 'string' | 'number' | 'boolean' | 'json';

export interface ProjectConfigDefinition {
    key: string;
    name: string;
    category: SettingCategory;
    value_type?: SettingValueType | null;
    required: boolean;
}

export interface ProjectConfig {
    pid: string;
    category: SettingCategory;
    key: string;
    name: string;
    masked_value: string;
    json_value: Record<string, unknown>;
    endpoint_type?: EndpointType | null;
    url?: string;
    created_at: string;
    updated_at: string;
}

export interface ProjectConfigSelection {
    plugin_config_key: string;
    project_config_pid: string;
}

export interface ValidationReport {
    errors: string[];
    warnings: string[];
}

export interface PluginConfig {
    id: number;
    /** the name its author gave it at save time ("" for none) */
    name?: string;
    /** when a run last used this configuration (ISO), or null if never */
    last_used_at?: string | null;
    config: object;
    created_at: string;
}

export interface PluginFeatureFlags {
    can_parse_config_from_dataset: boolean;
    show_dimensions_visualisation: boolean;
    extra: object;
}

export interface PluginInputDefinition {
    name: string;
    label: string;
    input_type: string;
    required: boolean;
    /** The value types (data) or face protocols (endpoint) the slot accepts
     *  (ADR 0009). Older serialised definitions omit it. */
    accepts?: string[];
    /** Required component roles (ADR 0024): all must match; empty/omitted means
     *  any compatible component. Legacy optional for older definitions. */
    roles?: string[];
}

export interface PluginInputValue {
    pid: string;
    name: string;
    input_type: string;
    datashape_pid?: string;
    value?: Record<string, unknown>;
}

export interface Measurement {
    name: string;
    description?: string | null;
    unit?: string | null;
    score: number;
    direction?: string | null;
    time: string;
    error?: string | null;
    dimensions?: Record<string, string | number | boolean>;
    created_at: string;
}

export interface MetricVisualization {
    chart_type: string;
    metrics: string[];
    title?: string | null;
    description?: string | null;
    filter_dimensions?: Record<string, (string | number | boolean)[]> | null;
    metric_label_dimension?: string | null;
    group_by_dimensions?: string[] | null;
    /** Split the chart into one plot per value of the given dimensions
     *  ("iterate" a dimension); within each plot, group_by_dimensions remain
     *  the series. */
    facet_by_dimension?: string[] | null;
}

export interface ZippedFile {
    file_name: string;
    file_size: number;
}

export interface ArtifactPreview {
  type: string;
  data: string | string[][] | ZippedFile[] | undefined;
}

export interface Artifact {
  preview: ArtifactPreview;
  name: string;
  data: string;
}

// Stats types

export interface EvaluationStatusBreakdown {
    status: string;
    count: number;
}

export interface ProjectStatsOverview {
    total_evaluations: number;
    evaluations_by_status: EvaluationStatusBreakdown[];
    success_rate: number;
    avg_evaluation_duration_seconds: number | null;
    std_evaluation_duration_seconds: number | null;
    last_evaluation_date: string | null;
    total_measurements: number;
    avg_score: number | null;
    avg_uncertainty: number | null;
    error_rate: number;
    unique_metrics_used: number;
    feature_coverage: number;
    total_datasets: number;
    total_models: number;
    datasets_evaluated: number;
    models_evaluated: number;
    active_plugins: number;
    total_artifacts: number;
    num_configs: number;
}

export interface MetricScoreSummary {
    metric_pid: string;
    metric_name: string;
    plugin_name: string;
    avg_score: number;
    min_score: number;
    max_score: number;
    std_score: number;
    measurement_count: number;
}

export interface PluginUsageSummary {
    plugin_name: string;
    usage_count: number;
    artifact_count: number;
    avg_duration_seconds: number | null;
    successful_runs: number;
    failed_runs: number;
}

export interface PluginRunDuration {
    plugin_name: string;
    run_index: number;
    duration_seconds: number;
}
