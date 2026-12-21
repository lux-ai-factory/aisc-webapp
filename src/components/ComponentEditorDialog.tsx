import { useCallback, useEffect, useRef, useState } from "react";
import {
    Box, Button, Chip, CircularProgress,
    Divider, List,
    MenuItem, Stack, TextField, Tooltip, Typography,
} from "@mui/material";
import Grid from "@mui/material/Grid2";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import toast from "react-hot-toast";
import { useProject } from "../context/ProjectContext";
import {
    AdapterOption, AdapterInputManifest, AdapterProtocol, adaptersFromCatalogue,
    DataAdapterOption, dataAdaptersFromCatalogue,
    SourceAdapterOption, sourceAdaptersFromCatalogue,
    protocolsFromCatalogue, createProjectConfig,
    deriveFeaturesFromDataset, getProjectConfigs, getProjectModelsStatus, pollModelListing,
    validateSource, adapterOrigin,
    type ModelListingResponse, type SourceValidation,
} from "../api/api";
import keycloak from "../auth/keycloak";
import { API_VERSION_PREFIX } from "../config";
import {
    AIComponent, ProjectConfig, COMPONENT_ROLE_SLUG_RE, SUGGESTED_COMPONENT_ROLES,
    componentRoleLabel, normalizeComponentRole,
} from "../models/models";
import AppDialog from "./AppDialog";
import "../styles/common.css";

const API_URL = import.meta.env.VITE_API_URL + API_VERSION_PREFIX;

/** A file's lowercase suffix, without the dot (the component's `format`). */
function fileFormat(file?: File): string {
    if (!file) return "";
    const name = file.name.toLowerCase();
    const dot = name.lastIndexOf(".");
    return dot >= 0 ? name.slice(dot + 1) : "";
}

async function uploadWithProgress(url: string, formData: FormData, onProgress: (percent: number) => void): Promise<void> {
    if (keycloak.authenticated) {
        try {
            await keycloak.updateToken(30);
        } catch {
            keycloak.authenticated = false;
        }
    }
    const bearer = keycloak.authenticated && keycloak.token ? `Bearer ${keycloak.token}` : "";
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", url, true);
        if (bearer) {
            xhr.setRequestHeader("Authorization", bearer);
        }
        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
                onProgress(Math.round((e.loaded / e.total) * 100));
            }
        };
        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                resolve();
            } else {
                reject(new Error(`Upload failed (HTTP ${xhr.status})`));
            }
        };
        xhr.onerror = () => reject(new Error("Upload network error"));
        xhr.send(formData);
    });
}

/** The Add-component shortcuts (ADR 0016), in user terms. Each pre-fills both
 *  columns; the component type is DERIVED from the facet, not chosen here. */
export type ComponentKind =
    | "dataset" | "model" | "datashape"
    | "llm" | "agent" | "model_api" | "rest" | "custom";

const COMPONENT_TYPES: { value: ComponentKind; label: string }[] = [
    { value: "dataset", label: "Dataset" },
    { value: "model", label: "Model" },
    { value: "datashape", label: "DataShape (from a dataset)" },
    { value: "llm", label: "LLM / chat endpoint" },
    { value: "agent", label: "Agent (A2A)" },
    { value: "rest", label: "REST API" },
    { value: "custom", label: "Custom adapter…" },
];

/** Optional shortcut (guided only) for an OIP model endpoint. */
const MODEL_API_SHORTCUT: { value: ComponentKind; label: string } = {
    value: "model_api",
    label: "Model API (OIP)",
};

/** The **descriptor** of a data component's source (ADR 0014/0018): its declared
 *  config inputs plus its URL. A source URL uses a ``target="url"`` input, so it
 *  lands on ``draft.url`` rather than in ``draft.adapterConfig``. */
function sourceDescriptor(draft: AdapterInputDraft): Record<string, unknown> {
    const descriptor: Record<string, unknown> = { ...draft.adapterConfig };
    const url = draft.url.trim();
    if (url) descriptor.url = url;
    else delete descriptor.url;
    return descriptor;
}

/** A standard endpoint choice: the adapter+protocol it derives (hidden in the
 *  form) and, for an existing preset, the id that keeps its friendly label. */
const STANDARD_ENDPOINTS: Partial<Record<ComponentKind, { adapter: string; protocol: string; preset?: string }>> = {
    llm: { adapter: "openai", protocol: "openai-chat", preset: "llm" },
    agent: { adapter: "a2a", protocol: "agent", preset: "agent" },
    // Current backends removed the `model-api` preset (ADR 0011): adapter + protocol only.
    model_api: { adapter: "oip", protocol: "oip-v2" },
    rest: { adapter: "rest", protocol: "rest" },
};

/** The inputs that belong under "Advanced" for a standard endpoint (noise for the
 *  common case). REST keeps path/method/response_path visible; A2A keeps only
 *  url/secret/model visible (path/version under Advanced). */
function advancedKeysFor(adapterId: string): Set<string> {
    if (adapterId === "rest") return new Set(["body_template", "refusal", "headers", "secret_header"]);
    if (adapterId === "a2a") return new Set(["path", "protocol_version", "headers", "secret_header"]);
    return new Set(["headers", "secret_header"]);
}

/** The declared inputs of an adapter, or a schema-derived fallback for an older
 *  catalogue entry that predates `inputs` (ADR 0010). Works for endpoint and
 *  data adapters alike (both expose `inputs`/`config_schema`). */
function adapterInputs(adapter: { inputs?: AdapterInputManifest[]; config_schema?: Record<string, unknown> } | undefined): AdapterInputManifest[] {
    if (adapter?.inputs && adapter.inputs.length > 0) return adapter.inputs;
    const properties = ((adapter?.config_schema?.properties ?? {}) as Record<string, unknown>);
    return Object.entries(properties).map(([key, raw]) => {
        const prop = (raw ?? {}) as { title?: string; type?: string; enum?: string[] };
        const widget: AdapterInputManifest["widget"] =
            prop.enum ? "select" : prop.type === "integer" || prop.type === "number" ? "number"
            : prop.type === "boolean" ? "boolean" : prop.type === "object" || prop.type === "array" ? "json"
            : "text";
        return { key, label: prop.title || key, target: "config", widget, options: prop.enum ?? null };
    });
}

function configValueText(value: unknown): string {
    if (value === undefined || value === null) return "";
    if (typeof value === "string") return value;
    try { return JSON.stringify(value, null, 2); } catch { return String(value); }
}

/** A JSON config field (ADR 0010). It keeps the raw text while typing, parses on
 *  change, shows an inline error, and **never emits a value that does not parse**
 *  (it keeps the last valid one). The adapter's pydantic ``Config`` stays the
 *  validation source of truth; this only makes a bad value visible before submit. */
function JsonField({ label, value, onChange, help, required }: {
    label: string;
    value: unknown;
    onChange: (next: unknown) => void;
    help?: string;
    required?: boolean;
}) {
    const [text, setText] = useState(() => configValueText(value));
    const [error, setError] = useState<string | null>(null);
    // What we last handed the parent, so our own emit does not reformat the text
    // under the caret. An external change (e.g. the adapter was switched) re-seeds.
    const emitted = useRef(JSON.stringify(value ?? null));
    useEffect(() => {
        const incoming = JSON.stringify(value ?? null);
        if (incoming !== emitted.current) {
            emitted.current = incoming;
            setText(configValueText(value));
            setError(null);
        }
    }, [value]);
    const handle = (next: string) => {
        setText(next);
        const trimmed = next.trim();
        if (!trimmed) {
            setError(null);
            emitted.current = JSON.stringify("");
            onChange("");
            return;
        }
        try {
            const parsed = JSON.parse(trimmed);
            setError(null);
            emitted.current = JSON.stringify(parsed);
            onChange(parsed);
        } catch (e) {
            setError(e instanceof Error ? e.message : "invalid JSON");
        }
    };
    const normalise = () => {
        const trimmed = text.trim();
        if (!trimmed) return;
        try { setText(JSON.stringify(JSON.parse(trimmed), null, 2)); } catch { /* keep the text */ }
    };
    return (
        <TextField label={label} multiline minRows={3} fullWidth value={text}
            onChange={(e) => handle(e.target.value)} onBlur={normalise}
            required={required} error={Boolean(error)}
            helperText={error ? `Invalid JSON: ${error}` : help}
            sx={{ mt: 1 }} />
    );
}

/** The values a declared adapter input writes (ADR 0010), shared by the endpoint
 *  and the data-adapter forms: the component's url/secret columns plus the
 *  adapter's config. */
interface AdapterInputDraft {
    url: string;
    secret: string;
    /** A stored project secret's key; when set the typed key is ignored. */
    secretKey: string;
    /** The selected adapter's config, shaped by its declared inputs (ADR 0010). */
    adapterConfig: Record<string, unknown>;
}

const EMPTY_ADAPTER_INPUT: AdapterInputDraft = {
    url: "", secret: "", secretKey: "", adapterConfig: {},
};

interface EndpointDraft extends AdapterInputDraft {
    protocol: string;
    adapter: string;
}

const EMPTY_ENDPOINT: EndpointDraft = {
    ...EMPTY_ADAPTER_INPUT,
    protocol: "rest", adapter: "",
};

interface ModelListing {
    models: string[];
    error: string | null;
    loading: boolean;
    loaded: boolean;
    /** The worker is preparing the adapter (a cold build); the UI polls. */
    warming: boolean;
}

const EMPTY_MODEL_LISTING: ModelListing = {
    models: [], error: null, loading: false, loaded: false, warming: false,
};

/** A project-secret key derived from the component name. */
function secretKeyFor(name: string): string {
    let key = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    if (!key) return "";
    if (/^[0-9]/.test(key)) key = `secret_${key}`;
    return key;
}

/** The secret part shared by every endpoint kind (ADR 0009).
 *
 * A stored secret is referenced by key; a typed key is stored on the component.
 * The top-level `secret` is what the backend's secret store reads, while
 * `fields.secret` keeps the preset form's value. Clearing `secret_key` when a
 * key is typed keeps a shared project secret from being overwritten by the
 * component's own key.
 */
function endpointSecretPayload(draft: AdapterInputDraft): Record<string, unknown> {
    const payload: Record<string, unknown> = {};
    if (draft.secretKey) payload.secret_key = draft.secretKey;
    else if (draft.secret) payload.secret_key = "";
    if (draft.secret) payload.secret = draft.secret;
    return payload;
}

/** The built-in endpoint **address** source (ADR 0017). */
const DEFAULT_ENDPOINT_SOURCE_ID = "url";

function endpointPayload(kind: ComponentKind, translator: EndpointDraft, source: AdapterInputDraft, sourceId = DEFAULT_ENDPOINT_SOURCE_ID): Record<string, unknown> {
    const secret = endpointSecretPayload(source);
    // A standard kind derives its adapter+protocol; custom uses the picker's value.
    const standard = STANDARD_ENDPOINTS[kind];
    const adapter = (standard?.adapter ?? translator.adapter).trim();
    const protocol = (standard?.protocol ?? translator.protocol).trim();
    // The address is the source's (ADR 0017/0018); `url` stays a back-compat mirror.
    const address = source.url.trim();
    return {
        component_type: "endpoint",
        source: sourceId || DEFAULT_ENDPOINT_SOURCE_ID,
        source_config: { url: address },
        url: address,
        protocol,
        adapter,
        adapter_config: translator.adapterConfig,
        // Keep the friendly label for an existing preset (llm/agent).
        ...(standard?.preset ? { preset: standard.preset } : {}),
        ...secret,
    };
}

/** The built-in upload source id (ADR 0014). */
const UPLOAD_SOURCE_ID = "upload";

/** The extension of a filename/URL path (lowercased) if it looks like a format. */
function rawExtension(value: string): string {
    const clean = (value || "").split(/[?#]/)[0].toLowerCase();
    const dot = clean.lastIndexOf(".");
    if (dot < 0) return "";
    const ext = clean.slice(dot + 1);
    return ext.length <= 32 && /^[a-z0-9]+$/.test(ext) ? ext : "";
}

/** The format a source descriptor implies, and where it came from: its filename
 *  first, then its URL. */
function descriptorFormatInfo(descriptor: Record<string, unknown>): { format: string; from: string } {
    for (const [key, label] of [["filename", "the file name"], ["url", "the URL"]] as const) {
        const fmt = rawExtension(String(descriptor[key] ?? ""));
        if (fmt) return { format: fmt, from: label };
    }
    return { format: "", from: "" };
}

/** The read-only derived format (ADR 0014). The format is not a user choice: it
 *  comes from the file name/URL and is what the reader is auto-picked from. */
function FormatCaption({ format, from }: { format: string; from: string }) {
    return (
        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: "block" }}>
            {format ? `Format: ${format} — from ${from}` : "Format: (unknown)"}
        </Typography>
    );
}

/** What a **facet** consumes from its source (ADR 0018/0019): a **reader** reads
 *  **bytes**, a **translator** talks to an **address**. A source `yields` bytes
 *  and/or an address, so a facet fits a source when `source.yields` contains the
 *  facet's input kind. */
type FacetKind = "reader" | "translator";
const FACET_CONSUMES: Record<FacetKind, "bytes" | "address"> = {
    reader: "bytes",
    translator: "address",
};
const FACET_ORDER: FacetKind[] = ["reader", "translator"];

/** The facet kinds a source can feed: its `yields` ∩ each facet's `consumes`. */
function compatibleFacets(source: SourceAdapterOption | undefined): FacetKind[] {
    if (!source) return FACET_ORDER;
    return FACET_ORDER.filter((k) => source.yields.includes(FACET_CONSUMES[k]));
}

/** A source's produced kinds, for a small label (ADR 0018). */
function yieldsLabel(source: SourceAdapterOption | undefined): string {
    return source ? source.yields.join(", ") : "";
}

/** A basic shape check for a URL source (ADR 0019): a required URL must be a full
 *  http(s) address, so an obvious typo is caught before Add/Save. */
function urlShapeError(url: string): string | null {
    const value = url.trim();
    if (!value) return null;
    return /^https?:\/\/\S+$/i.test(value) ? null : "Enter a full http(s):// URL";
}

/** A guardrail for a source descriptor vs its facet (ADR 0019). A **file** address
 *  cannot feed a translator; a live **endpoint** cannot feed a format reader. A
 *  definite mismatch is an `error` (it blocks Add/Save); an uncertain one is a
 *  `warning`. Returns null when there is nothing to flag (no URL / no check yet). */
type SourceIssue = { level: "error" | "warning"; message: string };

function sourceIssue(
    check: SourceValidation | null,
    facet: FacetKind,
    url: string,
    readerFormat: string,
    hasExplicitReader: boolean,
): SourceIssue | null {
    const shape = urlShapeError(url);
    if (shape) return { level: "error", message: shape };
    if (!check) return null;
    const fmt = check.format;
    if (facet === "translator") {
        if (check.kind === "file" || fmt) {
            const fileWord = fmt ? `${fmt} file` : "file";
            return {
                level: "error",
                message: `This address looks like a ${fileWord}; a translator expects a live service. Use a reader, or fix the URL.`,
            };
        }
        return check.exists
            ? null
            : { level: "warning", message: "The address is not reachable — check it before adding." };
    }
    // A reader consumes **bytes**: a live, extension-less service is suspicious.
    if (check.kind === "endpoint") {
        const word = fmt || readerFormat;
        const message = `This address doesn't look like a ${word ? `${word} file` : "data file"}; did you mean an endpoint?`;
        return hasExplicitReader ? { level: "error", message } : { level: "warning", message };
    }
    return check.exists
        ? null
        : { level: "warning", message: "The address is not reachable — check it before adding." };
}

/** The source control (ADR 0014/0018). When only ONE source is compatible with the
 *  chosen facet it is shown as **read-only** info (like the endpoint protocol); a
 *  dropdown appears only when there is a real choice. */
function SourcePicker({ sources, sourceId, onSourceChange, helperText, fallbackYields }: {
    sources: SourceAdapterOption[];
    sourceId: string;
    onSourceChange: (id: string) => void;
    helperText?: string;
    /** The yields to assume for a source id the catalogue omits (partial catalogue). */
    fallbackYields?: ('bytes' | 'address')[];
}) {
    // Keep the current value selectable even if the catalogue omits it, so MUI
    // never sees an out-of-range value.
    const options = sources.some((s) => s.id === sourceId)
        ? sources
        : [{ id: sourceId, label: sourceId, source: "", yields: fallbackYields ?? ["bytes"], inputs: [] } as SourceAdapterOption, ...sources];
    if (options.length <= 1) {
        const only = options[0];
        return (
            <Typography variant="body2" sx={{ mt: 1 }} data-testid="source-readonly">
                Source: <b>{only ? `${only.label} (${only.id})` : "(none)"}</b>
            </Typography>
        );
    }
    return (
        <TextField select fullWidth label="Source" value={sourceId}
            onChange={(e) => onSourceChange(e.target.value)}
            helperText={helperText} sx={{ mt: 1 }}>
            {options.map((s) => <MenuItem key={s.id} value={s.id}>{s.label} ({s.id})</MenuItem>)}
        </TextField>
    );
}

/** The small "Yields: …" label under a source (ADR 0018). */
function YieldsCaption({ source }: { source: SourceAdapterOption | undefined }) {
    const label = yieldsLabel(source);
    if (!label) return null;
    return (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
            Yields: {label}
        </Typography>
    );
}

/** The small "Consumes: …" label for a facet column (ADR 0018/0019). */
function ConsumesCaption({ facet }: { facet: FacetKind }) {
    return (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
            Consumes: {FACET_CONSUMES[facet]}
        </Typography>
    );
}

/** The source control shared by the Add and Edit data forms (ADR 0014). The source
 *  is a source-adapter id; its declared Inputs render through the same widget
 *  registry as an endpoint. ``upload`` keeps the file picker. */
/** The provenance of a selected adapter (ADR 0016): package · class · version,
 *  visible in the common case so the user knows what is backing a picker. */
function ProvenanceCaption({ option }: { option?: { packageName?: string; className?: string; packageVersion?: string } }) {
    const origin = option ? adapterOrigin(option) : "";
    if (!origin) return null;
    return (
        <Typography variant="caption" color="text.secondary"
            sx={{ display: "block", mt: 0.5, fontFamily: "monospace", wordBreak: "break-all" }}>
            {origin}
        </Typography>
    );
}

/** The SOURCE column (ADR 0014/0018), shared by the Add and Edit forms and by
 *  both facets: the source picker (read-only when only one source is compatible)
 *  + the source's declared inputs (URL/key, or the upload file picker) with its
 *  provenance. A data component's source yields **bytes**; an endpoint's yields an
 *  **address**. */
function SourceFields({ sources, sourceId, onSourceChange, secrets, draft, onDraftChange, file, onChooseFile, componentName, onSaveSecret, savingSecret, onDescriptorBlur, onTest, testing, testDisabled, canList, onRefreshModels, secretSet, fallbackYields, helperText, status }: {
    sources: SourceAdapterOption[];
    sourceId: string;
    onSourceChange: (id: string) => void;
    secrets: ProjectConfig[];
    draft: AdapterInputDraft;
    onDraftChange: (patch: Partial<AdapterInputDraft>) => void;
    file?: File;
    onChooseFile?: () => void;
    componentName?: string;
    onSaveSecret?: () => void;
    savingSecret?: boolean;
    /** Fires when focus leaves the descriptor fields (for the reachability check). */
    onDescriptorBlur?: () => void;
    /** Runs the reachability check from the explicit "Test" button. */
    onTest?: () => void;
    testing?: boolean;
    testDisabled?: boolean;
    /** Whether the translator can list models yet; drives the model auto-refresh. */
    canList?: boolean;
    onRefreshModels?: (force?: boolean) => void;
    secretSet?: boolean;
    fallbackYields?: ('bytes' | 'address')[];
    helperText?: string;
    status?: React.ReactNode;
}) {
    const source = sources.find((s) => s.id === sourceId);
    const isUpload = sourceId === UPLOAD_SOURCE_ID;
    const onGroupBlur = (e: React.FocusEvent<HTMLDivElement>) => {
        // Only when focus leaves the descriptor group, not moving between its fields.
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        onDescriptorBlur?.();
    };
    return (
        <>
            <SourcePicker sources={sources} sourceId={sourceId} onSourceChange={onSourceChange}
                fallbackYields={fallbackYields} helperText={helperText} />
            <ProvenanceCaption option={source} />
            <YieldsCaption source={source} />
            {isUpload && onChooseFile ? (
                <Button variant="outlined" startIcon={<CloudUploadIcon />} onClick={onChooseFile} sx={{ mt: 1 }}>
                    {file ? file.name : "Choose file"}
                </Button>
            ) : source && (
                <Box onBlur={onGroupBlur}>
                    <AdapterInputFields inputs={adapterInputs(source)} draft={draft}
                        onChange={onDraftChange} keyPrefix={`source:${sourceId}`} canList={canList}
                        secretSet={secretSet} componentName={componentName} secrets={secrets}
                        onSaveSecret={onSaveSecret} savingSecret={savingSecret}
                        onTest={onTest} testing={testing} testDisabled={testDisabled}
                        onRefreshModels={onRefreshModels} />
                </Box>
            )}
            {status}
        </>
    );
}

/** The data-adapter part of a dataset/model payload (ADR 0009/0010): the override
 *  (empty = keep the auto rule) and the chosen adapter's config. */
function dataAdapterPayload(override: string, draft: AdapterInputDraft): Record<string, unknown> {
    const payload: Record<string, unknown> = {};
    if (override) payload.adapter = override;
    if (Object.keys(draft.adapterConfig).length > 0) payload.adapter_config = draft.adapterConfig;
    return payload;
}

async function listEndpointModels(
    projectUUID: string,
    url: string,
    secret: string,
    secretKey: string,
    adapter?: string,
    adapterConfig?: Record<string, unknown>,
    refresh = false,
): Promise<ModelListingResponse> {
    const body: Record<string, unknown> = { url };
    if (secret) body.secret = secret;
    else if (secretKey) body.secret_key = secretKey;
    // A chosen adapter resolves the models server-side: a bespoke adapter returns
    // its static models with no key, a standard one discovers them (ADR 0009).
    if (adapter) {
        body.adapter = adapter;
        body.adapter_config = adapterConfig ?? {};
    }
    // An explicit "Refresh models" forces a fresh worker listing; an automatic
    // load takes the backend's cached answer (ADR 0009).
    if (refresh) body.refresh = true;
    const res = await fetch(`${API_URL}/projects/${projectUUID}/components/list-models`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    if (!res.ok && res.status !== 202) {
        const detail = (await res.json().catch(() => null)) as { detail?: string } | null;
        return {
            status: "error",
            models: [],
            error: detail?.detail ?? `Could not list models (HTTP ${res.status})`,
            job_id: null,
        };
    }
    const data = (await res.json()) as Partial<ModelListingResponse>;
    return {
        status: data.status ?? "ready",
        models: data.models ?? [],
        error: data.error ?? null,
        job_id: data.job_id ?? null,
    };
}

const SEMANTIC_TYPES = ["numeric", "categorical", "datetime", "text", "boolean"];
const ROLES = ["feature", "target", "date", "ignore"];

export interface FeatureDraft {
    name: string;
    dtype?: string;
    semantic_type?: string;
    role?: string;
    category_mapping?: Record<string, string>;
    categories?: unknown[];
    /** Example values from the source column (ADR 0013); read-only, kept on edit. */
    samples?: unknown[];
}

/** One sample value as compact text (objects/arrays as JSON). */
function formatSample(sample: unknown): string {
    if (sample === null || sample === undefined) return "—";
    if (typeof sample === "object") {
        try { return JSON.stringify(sample); } catch { return String(sample); }
    }
    return String(sample);
}

export function DataShapeFeaturesEditor({ value, onChange }: {
    value: { features?: FeatureDraft[] } | undefined;
    onChange: (v: { features: FeatureDraft[] }) => void;
}) {
    const features = value?.features ?? [];
    const update = (i: number, patch: Partial<FeatureDraft>) => {
        const next = features.map((f, idx) => idx === i ? { ...f, ...patch } : f);
        onChange({ features: next });
    };
    const updateLabel = (i: number, raw: string, label: string) => {
        const f = features[i];
        const mapping = { ...(f.category_mapping ?? {}) };
        mapping[raw] = label;
        update(i, { category_mapping: mapping });
    };

    if (features.length === 0) {
        return <Typography color="text.secondary">No features extracted yet.</Typography>;
    }

    return (
        <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Extracted features ({features.length})</Typography>
            <List sx={{ maxHeight: 400, overflowY: "auto", border: "1px solid", borderColor: "divider", borderRadius: 1 }}>
                {features.map((f, i) => (
                    <Box key={i} sx={{ p: 1.5, borderBottom: "1px solid", borderColor: "divider" }}>
                        <Stack direction="row" alignItems="center" justifyContent="space-between">
                            <Typography variant="body2" fontWeight={600}>{f.name} <Chip size="small" label={f.dtype ?? ''} /></Typography>
                        </Stack>
                        {f.samples && f.samples.length > 0 && (
                            <Tooltip title={`${f.name}: ${f.samples.map(formatSample).join(", ")}`} arrow>
                                <Typography variant="caption" color="text.secondary"
                                    sx={{ display: "block", mt: 0.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" }}>
                                    Examples: {f.samples.map(formatSample).join(", ")}
                                </Typography>
                            </Tooltip>
                        )}
                        <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: "wrap" }}>
                            <TextField select size="small" label="Type" value={f.semantic_type ?? "numeric"} sx={{ minWidth: 140 }}
                                onChange={(e) => update(i, { semantic_type: e.target.value })}>
                                {SEMANTIC_TYPES.map(t => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                            </TextField>
                            <TextField select size="small" label="Role" value={f.role ?? "feature"} sx={{ minWidth: 120 }}
                                onChange={(e) => update(i, { role: e.target.value })}>
                                {ROLES.map(r => <MenuItem key={r} value={r}>{r}</MenuItem>)}
                            </TextField>
                        </Stack>
                        {f.semantic_type === "categorical" && (
                            <Box sx={{ mt: 1 }}>
                                <Typography variant="caption" color="text.secondary">Category labels</Typography>
                                {(f.category_mapping ? Object.entries(f.category_mapping) : []).map(([raw, label]) => (
                                    <Stack key={raw} direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
                                        <Typography variant="body2" sx={{ minWidth: 40 }}>{raw}</Typography>
                                        <TextField size="small" value={label} onChange={(e) => updateLabel(i, raw, e.target.value)} fullWidth sx={{ maxWidth: 260 }} />
                                    </Stack>
                                ))}
                            </Box>
                        )}
                    </Box>
                ))}
            </List>
        </Box>
    );
}

/** The declared-input form (ADR 0010), shared by the endpoint form and the
 *  data-adapter form: it renders url/secret/config controls from an adapter's
 *  ``inputs``. */
function AdapterInputFields({ inputs, draft, onChange, keyPrefix, canList, secretSet, componentName, secrets, onSaveSecret, savingSecret, onTest, testing, testDisabled, models, modelsLoading, modelsError, modelsLoaded, modelsWarming, onRefreshModels }: {
    inputs: AdapterInputManifest[];
    draft: AdapterInputDraft;
    onChange: (patch: Partial<AdapterInputDraft>) => void;
    /** Distinguishes the JsonField's remount when the adapter changes. */
    keyPrefix?: string;
    canList?: boolean;
    secretSet?: boolean;
    componentName?: string;
    secrets?: ProjectConfig[];
    onSaveSecret?: () => void;
    savingSecret?: boolean;
    /** Runs the reachability check for a URL input (the explicit "Test" button). */
    onTest?: () => void;
    testing?: boolean;
    testDisabled?: boolean;
    models?: string[];
    modelsLoading?: boolean;
    modelsError?: string | null;
    modelsLoaded?: boolean;
    modelsWarming?: boolean;
    onRefreshModels?: (force?: boolean) => void;
}) {
    const secretRows = secrets ?? [];
    const listedModels = models ?? [];
    const knownSecret = Boolean(draft.secretKey) && !secretRows.some((s) => s.key === draft.secretKey);
    const setConfig = (key: string, value: unknown) =>
        onChange({ adapterConfig: { ...draft.adapterConfig, [key]: value } });
    const refreshOnBlur = () => { if (canList) onRefreshModels?.(); };

    // One secret picker, shown only when an input targets the component's key.
    // The wrapper is a column flex so every nested control stretches to the form
    // width (the picker is not a direct child of the dialog's Stack).
    const secretPicker = (
        <Box key="secret" sx={{ display: "flex", flexDirection: "column" }}>
            <TextField select fullWidth label="API key" value={draft.secretKey}
                onChange={(e) => onChange({ secretKey: e.target.value, secret: "" })}
                onBlur={refreshOnBlur} sx={{ mt: 1 }}>
                <MenuItem value="">Enter a new key</MenuItem>
                {secretRows.map((s) => (
                    <MenuItem key={s.pid} value={s.key}>
                        {s.name || s.key}{s.masked_value ? ` · ${s.masked_value}` : ''}
                    </MenuItem>
                ))}
                {knownSecret && <MenuItem value={draft.secretKey}>{draft.secretKey} (current)</MenuItem>}
            </TextField>
            {!draft.secretKey && (
                <Stack direction="row" spacing={1} alignItems="flex-start">
                    <TextField fullWidth label={secretSet ? "API key (leave blank to keep)" : "API key"} type="password" value={draft.secret}
                        onChange={(e) => onChange({ secret: e.target.value })}
                        onBlur={refreshOnBlur} sx={{ flexGrow: 1, mt: 1 }} />
                    <Button variant="outlined" onClick={onSaveSecret} size="small"
                        disabled={Boolean(savingSecret) || !(componentName ?? "").trim() || !draft.secret.trim()}
                        sx={{ whiteSpace: "nowrap", flexShrink: 0, height: 40, mt: 1.5 }}>
                        {savingSecret ? "Saving…" : "Save as secret"}
                    </Button>
                </Stack>
            )}
        </Box>
    );

    // The model widget: pick a listed model (with the worker-backed refresh) or type
    // one. The refresh control only appears for an endpoint (no `onRefreshModels`
    // on the data-adapter form).
    const renderModel = (input: AdapterInputManifest, configKey: string) => {
        const value = String(draft.adapterConfig[configKey] ?? "");
        return (
            <Box key={input.key}>
                <Stack direction="row" spacing={1} alignItems="flex-start">
                    {listedModels.length > 0 && !modelsError ? (
                        <TextField select label={input.label} value={value}
                            onChange={(e) => setConfig(configKey, e.target.value)} sx={{ flexGrow: 1, mt: 1 }}>
                            {value && !listedModels.includes(value) && (
                                <MenuItem value={value}>{value} (current)</MenuItem>
                            )}
                            {listedModels.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
                        </TextField>
                    ) : (
                        <TextField label={input.label} value={value}
                            onChange={(e) => setConfig(configKey, e.target.value)}
                            placeholder="e.g. gpt-4o-mini" sx={{ flexGrow: 1, mt: 1 }} />
                    )}
                    {onRefreshModels && (
                        <Button variant="outlined" onClick={() => onRefreshModels(true)}
                            disabled={Boolean(modelsLoading) || !canList}
                            sx={{ whiteSpace: "nowrap", height: 56, mt: 1 }}>
                            {modelsLoading ? <CircularProgress size={18} /> : "Refresh models"}
                        </Button>
                    )}
                </Stack>
                {onRefreshModels && (
                    <Typography variant="caption" color={modelsError ? "error" : "text.secondary"}
                        sx={{ display: "block", mt: 0.5 }}>
                        {modelsWarming
                            ? "Preparing the adapter (first time only)…"
                            : modelsLoading
                                ? "Loading models..."
                                : modelsError
                                    ? modelsError
                                    : modelsLoaded
                                        ? `${listedModels.length} model${listedModels.length === 1 ? "" : "s"} loaded`
                                        : "Refresh to load models from the endpoint."}
                    </Typography>
                )}
            </Box>
        );
    };

    const renderInput = (input: AdapterInputManifest) => {
        const configKey = input.config_key || input.key;
        if (input.target === "url") {
            return (
                <Stack key={input.key} direction="row" spacing={1} alignItems="flex-start" sx={{ mt: 1 }}>
                    <TextField fullWidth label={input.label} value={draft.url}
                        onChange={(e) => onChange({ url: e.target.value })} onBlur={refreshOnBlur}
                        placeholder="https://api.openai.com/v1" required={input.required}
                        helperText={input.help || "Opened from the run's worker, not your browser. Another container → its service name; a host service → http://host.docker.internal:<port> (a private/LAN host must be added under Allowed internal hosts)."} />
                    {onTest && (
                        <Button variant="outlined" onClick={onTest} disabled={Boolean(testing) || Boolean(testDisabled)}
                            sx={{ whiteSpace: "nowrap", flexShrink: 0, height: 56 }}>
                            {testing ? "Testing…" : "Test"}
                        </Button>
                    )}
                </Stack>
            );
        }
        if (input.target === "secret" || input.widget === "secret") return secretPicker;
        if (input.widget === "model") return renderModel(input, configKey);
        const value = draft.adapterConfig[configKey];
        if (input.widget === "select") {
            return (
                <TextField key={input.key} select fullWidth label={input.label} value={String(value ?? "")}
                    onChange={(e) => setConfig(configKey, e.target.value)} required={input.required}
                    helperText={input.help} sx={{ mt: 1 }}>
                    {(input.options ?? []).map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)}
                </TextField>
            );
        }
        if (input.widget === "boolean") {
            return (
                <TextField key={input.key} select fullWidth label={input.label} value={value ? "true" : "false"}
                    onChange={(e) => setConfig(configKey, e.target.value === "true")}
                    helperText={input.help} sx={{ mt: 1 }}>
                    <MenuItem value="true">Yes</MenuItem>
                    <MenuItem value="false">No</MenuItem>
                </TextField>
            );
        }
        if (input.widget === "json") {
            return (
                <JsonField key={`${keyPrefix ?? ""}:${input.key}`} label={input.label} value={value}
                    onChange={(next) => setConfig(configKey, next)}
                    help={input.help} required={input.required} />
            );
        }
        if (input.widget === "textarea") {
            // Plain multi-line text (a JSON field is its own widget above).
            return (
                <TextField key={input.key} label={input.label} multiline minRows={3} fullWidth
                    value={typeof value === "string" ? value : (value == null ? "" : String(value))}
                    onChange={(e) => setConfig(configKey, e.target.value)}
                    helperText={input.help} sx={{ mt: 1 }} />
            );
        }
        if (input.widget === "number") {
            return (
                <TextField key={input.key} fullWidth label={input.label} type="number"
                    value={value === undefined || value === null || value === "" ? "" : String(value)}
                    onChange={(e) => setConfig(configKey, e.target.value === "" ? undefined : Number(e.target.value))}
                    helperText={input.help} sx={{ mt: 1 }} />
            );
        }
        return (
            <TextField key={input.key} fullWidth label={input.label} value={String(value ?? "")}
                onChange={(e) => setConfig(configKey, e.target.value)} required={input.required}
                helperText={input.help} sx={{ mt: 1 }} />
        );
    };

    if (inputs.length === 0) {
        return (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                This adapter takes no configuration.
            </Typography>
        );
    }
    return <>{inputs.map(renderInput)}</>;
}

/** The data adapter a format is auto-picked by (its ``reads``, else the ``*`` raw
 *  file adapter). Mirrors the backend's ``resolve_data_adapter``. */
function autoDataAdapter(format: string, adapters: DataAdapterOption[]): DataAdapterOption | undefined {
    const f = (format || "").toLowerCase();
    const exact = f ? adapters.find((a) => a.reads.includes(f)) : undefined;
    return exact ?? adapters.find((a) => a.reads.includes("*"));
}

/** The data adapters that may read this format (the restricted reader select). */
function dataAdaptersForFormat(format: string, adapters: DataAdapterOption[]): DataAdapterOption[] {
    const f = (format || "").toLowerCase();
    return adapters.filter((a) => a.reads.includes(f) || a.reads.includes("*"));
}

/** The component type a reader derives (ADR 0016): a reader that produces a model
 *  value type (``onnx-session``) is a **model**; otherwise a **dataset**. The
 *  stored ``component_type`` is this derived value, kept for slot-fit. */
function dataTypeFor(reader: DataAdapterOption | undefined): "model" | "dataset" {
    return reader?.produces?.includes("onnx-session") ? "model" : "dataset";
}

/** The reader (data facet) control (ADR 0009/0010/0019): the reader the format
 *  auto-picks is the default and is overridable. In the **generic** form (Custom
 *  adapter) **any** reader is offered; in a standard dataset/model shortcut the
 *  list is restricted to readers that read the format (the pre-generic override).
 *  The chosen adapter's declared inputs render through the shared registry. */
function DataAdapterFields({ format, override, onOverrideChange, draft, onChange, dataAdapters, restrictToFormat, secretSet, componentName, secrets, onSaveSecret, savingSecret }: {
    format: string;
    override: string;
    onOverrideChange: (id: string) => void;
    draft: AdapterInputDraft;
    onChange: (patch: Partial<AdapterInputDraft>) => void;
    dataAdapters: DataAdapterOption[];
    /** Restrict the reader list to the format's readers (a standard shortcut); the
     *  generic form lists every reader (ADR 0019). */
    restrictToFormat?: boolean;
    secretSet?: boolean;
    componentName?: string;
    secrets?: ProjectConfig[];
    onSaveSecret?: () => void;
    savingSecret?: boolean;
}) {
    const [showAdvanced, setShowAdvanced] = useState(false);
    const auto = autoDataAdapter(format, dataAdapters);
    // Default the select to the auto-picked reader; an explicit choice becomes the
    // stored override (otherwise the backend keeps auto-picking by format).
    const chosenId = override || auto?.id || "";
    const chosen = dataAdapters.find((a) => a.id === chosenId);
    const inputs = adapterInputs(chosen);
    const options = restrictToFormat ? dataAdaptersForFormat(format, dataAdapters) : dataAdapters;
    if (options.length === 0) return null;
    return (
        <>
            <TextField select fullWidth label="Data adapter" value={chosenId}
                // Force the outline label to shrink so it never overlaps the value.
                slotProps={{ inputLabel: { shrink: true } }}
                onChange={(e) => onOverrideChange(e.target.value)}
                helperText={auto ? `Auto-picked from the format: ${auto.label}` : (restrictToFormat ? "Reads this format" : "Pick a reader for this source")}
                sx={{ mt: 1 }}>
                {!restrictToFormat && <MenuItem value=""><em>Auto (from the format)</em></MenuItem>}
                {options.map((a) => <MenuItem key={a.id} value={a.id}>{a.label} ({a.id})</MenuItem>)}
            </TextField>
            <ProvenanceCaption option={chosen} />
            {chosen && !restrictToFormat && (
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                    reads {chosen.reads.join(", ") || "any"} → produces {chosen.produces.join(", ")}
                </Typography>
            )}
            {inputs.length > 0 && (
                <Box sx={{ mt: 0.5 }}>
                    <Button size="small" onClick={() => setShowAdvanced(v => !v)}>
                        {showAdvanced ? "Hide advanced" : "Advanced"}
                    </Button>
                    {showAdvanced && (
                        <AdapterInputFields inputs={inputs} draft={draft} onChange={onChange}
                            keyPrefix={chosenId} canList={false}
                            secretSet={secretSet} componentName={componentName} secrets={secrets}
                            onSaveSecret={onSaveSecret} savingSecret={savingSecret} />
                    )}
                </Box>
            )}
        </>
    );
}

function EndpointFields({ draft, onChange, adapters, protocols, mode, secretSet, componentName, secrets, onSaveSecret, savingSecret, models, modelsLoading, modelsError, modelsLoaded, modelsWarming, onRefreshModels, canList: canListProp, section: sectionProp }: {
    draft: EndpointDraft;
    onChange: (patch: Partial<EndpointDraft>) => void;
    adapters: AdapterOption[];
    protocols: AdapterProtocol[];
    /** "standard" hides the adapter picker (derived from the choice); "custom"
     *  shows it and the full declared form (ADR 0011). */
    mode: "standard" | "custom";
    secretSet?: boolean;
    componentName?: string;
    secrets?: ProjectConfig[];
    onSaveSecret?: () => void;
    savingSecret?: boolean;
    models?: string[];
    modelsLoading?: boolean;
    modelsError?: string | null;
    modelsLoaded?: boolean;
    modelsWarming?: boolean;
    onRefreshModels?: (force?: boolean) => void;
    /** Whether the translator can list models yet (the source has a url + a key
     *  or the adapter has static models). Passed from the caller, since the url/key
     *  live on the source draft (ADR 0018), not this translator draft. */
    canList?: boolean;
    /** Which column to render (ADR 0016): the endpoint's **source** (url/key) or
     *  its **translator** (adapter/protocol/config). "all" keeps the legacy layout. */
    section?: "all" | "source" | "translator";
}) {
    const [showAdvanced, setShowAdvanced] = useState(false);
    const hasKey = Boolean(draft.secret.trim() || draft.secretKey);
    // The url/key are the source's (ADR 0018); fall back to this draft for the
    // legacy single-column form.
    const canList = canListProp ?? Boolean(draft.url.trim() && (hasKey || draft.adapter.trim()));
    // The adapter declares the form (ADR 0010); its inputs drive the controls.
    const inputs = adapterInputs(adapters.find(a => a.id === draft.adapter));
    // The two-column translator always shows the picker; the legacy "custom" shows
    // it too. A standard adapter hides its noise under Advanced; the legacy custom
    // form (the edit dialog) keeps showing everything.
    const section = sectionProp ?? "all";
    // The adapter picker is only for the **generic** (Custom adapter) composer and
    // the Edit form; a standard shortcut fixes its translator (ADR 0019).
    const showAdapterPicker = mode === "custom";
    const advanced = mode === "custom" && section !== "translator"
        ? new Set<string>() : advancedKeysFor(draft.adapter);
    const primary = inputs.filter((i) => !advanced.has(i.key));
    const extra = inputs.filter((i) => advanced.has(i.key));
    // The source inputs are the address/key (targets url/secret); the rest are the
    // translator's config. ADR 0016 splits the endpoint into the two columns.
    const isSourceInput = (i: AdapterInputManifest) => i.target === "url" || i.target === "secret";
    const shared = {
        draft, onChange,
        secretSet, componentName, secrets, onSaveSecret, savingSecret,
        models, modelsLoading, modelsError, modelsLoaded, modelsWarming, onRefreshModels,
    };
    // The protocol is derived from the chosen adapter (ADR 0009) and is never a
    // user choice: show it read-only instead of a select.
    const protocolLabel = protocols.find(p => p.id === draft.protocol)?.label ?? draft.protocol;
    // "Custom adapter…" offers only the non-standard (plugin-shipped) adapters
    // (ADR 0011/0012); the standard ones have their own type entries. Keep the
    // component's current adapter visible when editing a standard one.
    const customAdapters = adapters.filter(a => a.source !== "builtin" || a.id === draft.adapter);
    // The two-column translator lists every adapter (the user picks the facet);
    // the legacy "Custom adapter…" list keeps the non-standard filter (ADR 0011).
    const selectableAdapters = section === "translator" ? adapters : customAdapters;
    const showSource = section !== "translator";
    const showTranslator = section !== "source";
    const sourceInputs = primary.filter(isSourceInput);
    const configInputs = primary.filter(i => !isSourceInput(i));
    const translator = adapters.find(a => a.id === draft.adapter);
    return (
        <>
            {showTranslator && showAdapterPicker && (
                <TextField select fullWidth label="Adapter" value={draft.adapter}
                    slotProps={{ inputLabel: { shrink: true } }}
                    onChange={(e) => {
                    // Picking an adapter sets the target protocol to the one it
                    // speaks (one adapter speaks exactly one protocol, ADR 0009).
                    // The config resets so a stale key from another adapter is
                    // never submitted.
                    const picked = adapters.find(a => a.id === e.target.value);
                    onChange(picked && picked.speaks
                        ? { adapter: e.target.value, protocol: picked.speaks, adapterConfig: {} }
                        : { adapter: e.target.value, adapterConfig: {} });
                }} sx={{ mt: 1 }}>
                    <MenuItem value="">default for the protocol</MenuItem>
                    {selectableAdapters.map(a => <MenuItem key={a.id} value={a.id}>{a.label} ({a.id})</MenuItem>)}
                </TextField>
            )}
            {showTranslator && showAdapterPicker && <ProvenanceCaption option={translator} />}
            {showTranslator && draft.adapter ? (
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                    Protocol: {protocolLabel}
                </Typography>
            ) : showTranslator && mode === "custom" ? (
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                    Protocol: chosen automatically from the adapter
                </Typography>
            ) : null}
            {showSource && <AdapterInputFields inputs={sourceInputs} keyPrefix={`${draft.adapter}:src`} canList={canList} {...shared} />}
            {showTranslator && <AdapterInputFields inputs={configInputs} keyPrefix={draft.adapter} canList={canList} {...shared} />}
            {showTranslator && extra.length > 0 && (
                <Box sx={{ mt: 0.5 }}>
                    <Button size="small" onClick={() => setShowAdvanced(v => !v)}>
                        {showAdvanced ? "Hide advanced" : "Advanced"}
                    </Button>
                    {showAdvanced && (
                        <AdapterInputFields inputs={extra} keyPrefix={`${draft.adapter}:adv`} canList={canList} {...shared} />
                    )}
                </Box>
            )}
        </>
    );
}


/** Multi-valued component roles editor (ADR 0024): suggested-role toggles plus
 *  custom slug input. Roles are orthogonal to the component's source+facet. */
function ComponentRolesEditor({ value, onChange }: {
    value: string[];
    onChange: (next: string[]) => void;
}) {
    const [custom, setCustom] = useState("");
    const [error, setError] = useState<string | null>(null);
    const toggle = (role: string) => {
        onChange(value.includes(role) ? value.filter((r) => r !== role) : [...value, role]);
    };
    const addCustom = () => {
        const slug = normalizeComponentRole(custom);
        if (!slug) {
            setError("Enter a role slug");
            return;
        }
        if (!COMPONENT_ROLE_SLUG_RE.test(slug)) {
            setError("Use lowercase letters, digits, _ or - (1–32 chars)");
            return;
        }
        setError(null);
        if (!value.includes(slug)) onChange([...value, slug]);
        setCustom("");
    };
    const extras = value.filter((role) => !(SUGGESTED_COMPONENT_ROLES as readonly string[]).includes(role));
    return (
        <Box data-testid="component-roles-editor">
            <Typography variant="body2" component="label" sx={{ display: "block", fontWeight: 600 }}>
                Roles
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
                Roles define where the component can be used; multiple are allowed.
                {" "}<b>assessed</b> = part of the assessed system. The tool-family
                roles — <b>tool</b>, <b>judge</b>, <b>attacker</b>, <b>grader</b>,
                {" "}<b>embedder</b>, <b>generator</b> — mark configurator, test-tool,
                judge or other helper models, and require an OpenAI-compatible LLM endpoint.
            </Typography>
            <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", rowGap: 0.75, alignItems: "center" }}>
                {SUGGESTED_COMPONENT_ROLES.map((role) => {
                    const selected = value.includes(role);
                    return (
                        <Chip
                            key={role}
                            size="small"
                            label={componentRoleLabel(role)}
                            data-testid={`role-toggle-${role}`}
                            aria-pressed={selected}
                            variant={selected ? "filled" : "outlined"}
                            color={selected ? "primary" : "default"}
                            onClick={() => toggle(role)}
                        />
                    );
                })}
                {extras.map((role) => (
                    <Chip
                        key={role}
                        size="small"
                        label={componentRoleLabel(role)}
                        data-testid={`role-selected-${role}`}
                        color="primary"
                        onDelete={() => toggle(role)}
                    />
                ))}
            </Stack>
            <Stack direction="row" spacing={1} alignItems="flex-start" sx={{ mt: 1 }}>
                <TextField
                    size="small"
                    label="Add custom role"
                    value={custom}
                    onChange={(e) => { setCustom(e.target.value); setError(null); }}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            e.preventDefault();
                            addCustom();
                        }
                    }}
                    error={Boolean(error)}
                    helperText={error}
                    placeholder="e.g. generator"
                    sx={{ maxWidth: 240 }}
                />
                <Button variant="outlined" size="small" onClick={addCustom} disabled={!custom.trim()} sx={{ mt: 0.25 }}>
                    Add role
                </Button>
            </Stack>
        </Box>
    );
}

export interface ComponentEditorInfo {
    mode: "create" | "edit";
    uploaded: boolean;
}

export interface ComponentEditorDialogProps {
    open: boolean;
    mode: "create" | "edit";
    projectPid: string;
    /** The project's system components (for datashape source choices). */
    components: AIComponent[];
    editTarget?: AIComponent | null;
    /** Prefill for a new component (e.g. the assessed card component's name). */
    initialName?: string;
    /** Shortcut/kind for a new component (e.g. inferred from the card type). */
    initialShortcut?: ComponentKind;
    /** Offer the guided-only Model API (OIP) shortcut. */
    enableModelApi?: boolean;
    /** Restrict the create shortcuts (e.g. `["llm"]` for configurator/test tools). */
    allowedShortcuts?: ComponentKind[];
    /** Initial role slugs for a new component (ADR 0024; default ["assessed"]). */
    initialRoles?: string[];
    title?: string;
    submitLabel?: string;
    saveLabel?: string;
    onClose: () => void;
    /** Fires after a component is created/edited and after an upload finishes. */
    onChanged?: () => void;
    /** Fires after the full save (including any file upload) completes. */
    onSaved?: (component: AIComponent, info: ComponentEditorInfo) => void | Promise<void>;
    onUploadError?: (component: AIComponent, error: unknown) => void;
    onUploadProgress?: (componentPid: string, percent: number) => void;
}

export default function ComponentEditorDialog({
    open,
    mode,
    projectPid,
    components,
    editTarget: editTargetProp,
    initialName,
    initialShortcut,
    enableModelApi = false,
    allowedShortcuts,
    initialRoles,
    title,
    submitLabel,
    saveLabel,
    onClose,
    onChanged,
    onSaved,
    onUploadError,
    onUploadProgress,
}: ComponentEditorDialogProps) {
    const { addFileUploadingPid, removeFileUploadingPid } = useProject();
    const projectUUID = projectPid;

    // add-dialog state
    const [name, setName] = useState("");
    const [addRoles, setAddRoles] = useState<string[]>(["assessed"]);
    const [type, setType] = useState<ComponentKind>("dataset");
    const [file, setFile] = useState<File | undefined>();
    const [addEndpoint, setAddEndpoint] = useState<EndpointDraft>(EMPTY_ENDPOINT);
    const [addModels, setAddModels] = useState<ModelListing>(EMPTY_MODEL_LISTING);
    const [secrets, setSecrets] = useState<ProjectConfig[]>([]);
    const [savingSecret, setSavingSecret] = useState(false);
    const [adapters, setAdapters] = useState<AdapterOption[]>([]);
    const [dataAdapters, setDataAdapters] = useState<DataAdapterOption[]>([]);
    const [sourceAdapters, setSourceAdapters] = useState<SourceAdapterOption[]>([]);
    const [protocols, setProtocols] = useState<AdapterProtocol[]>([]);
    const [addDataAdapter, setAddDataAdapter] = useState<AdapterInputDraft>(EMPTY_ADAPTER_INPUT);
    const [addDataAdapterId, setAddDataAdapterId] = useState("");
    const [addSourceId, setAddSourceId] = useState<string>(UPLOAD_SOURCE_ID);
    // Which facet the component composes (ADR 0016/0019): a reader (bytes → data)
    // or a translator (address → endpoint). The type is derived from it.
    const [addFacet, setAddFacet] = useState<FacetKind>("reader");
    const [addSourceDraft, setAddSourceDraft] = useState<AdapterInputDraft>(EMPTY_ADAPTER_INPUT);
    const [addSourceCheck, setAddSourceCheck] = useState<SourceValidation | null>(null);
    const [addChecking, setAddChecking] = useState(false);
    const [sourceDatasetPid, setSourceDatasetPid] = useState("");
    const [addJsonValue, setAddJsonValue] = useState<{ features?: FeatureDraft[] }>({});
    const [addDeriving, setAddDeriving] = useState(false);
    const [addDeriveError, setAddDeriveError] = useState<string | null>(null);
    const [addImported, setAddImported] = useState(false);
    const [saving, setSaving] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const datashapeFileInputRef = useRef<HTMLInputElement>(null);

    // edit-dialog state
    const editTarget = editTargetProp ?? null;
    const [editName, setEditName] = useState("");
    const [editRoles, setEditRoles] = useState<string[]>([]);
    const [editFile, setEditFile] = useState<File | undefined>();
    const [editEndpoint, setEditEndpoint] = useState<EndpointDraft>(EMPTY_ENDPOINT);
    const [editDataAdapter, setEditDataAdapter] = useState<AdapterInputDraft>(EMPTY_ADAPTER_INPUT);
    const [editDataAdapterId, setEditDataAdapterId] = useState("");
    const [editSourceId, setEditSourceId] = useState<string>(UPLOAD_SOURCE_ID);
    const [editSourceDraft, setEditSourceDraft] = useState<AdapterInputDraft>(EMPTY_ADAPTER_INPUT);
    const [editSourceCheck, setEditSourceCheck] = useState<SourceValidation | null>(null);
    const [editChecking, setEditChecking] = useState(false);
    const [editModels, setEditModels] = useState<ModelListing>(EMPTY_MODEL_LISTING);
    const [editSecretSet, setEditSecretSet] = useState(false);
    const [editSourceDatasetPid, setEditSourceDatasetPid] = useState("");
    const [editJsonValue, setEditJsonValue] = useState<{ features?: FeatureDraft[] }>({});
    const [editSaving, setEditSaving] = useState(false);
    const editFileInputRef = useRef<HTMLInputElement>(null);

    const baseShortcuts = enableModelApi
        ? [...COMPONENT_TYPES, MODEL_API_SHORTCUT]
        : COMPONENT_TYPES;
    const availableShortcuts = allowedShortcuts && allowedShortcuts.length > 0
        ? baseShortcuts.filter((t) => allowedShortcuts.includes(t.value))
        : baseShortcuts;
    const llmOnlyEdit = Boolean(
        allowedShortcuts && allowedShortcuts.length === 1 && allowedShortcuts[0] === "llm",
    );
    const initKey = `${mode}:${editTargetProp?.pid ?? ""}:${initialName ?? ""}:${initialShortcut ?? ""}:${allowedShortcuts?.join(",") ?? ""}:${(initialRoles ?? []).join(",")}`;
    const lastInitKeyRef = useRef("");
    useEffect(() => {
        if (!open) {
            lastInitKeyRef.current = "";
            return;
        }
        if (lastInitKeyRef.current === initKey) return;
        lastInitKeyRef.current = initKey;
        if (mode === "create") {
            setName(initialName ?? "");
            setAddRoles(initialRoles !== undefined ? [...initialRoles] : ["assessed"]);
            const requested = initialShortcut && availableShortcuts.some((t) => t.value === initialShortcut)
                ? initialShortcut
                : (availableShortcuts[0]?.value ?? "llm");
            setType(requested);
            setFile(undefined);
            setAddEndpoint(EMPTY_ENDPOINT);
            setAddModels(EMPTY_MODEL_LISTING);
            setAddDataAdapter(EMPTY_ADAPTER_INPUT);
            setAddDataAdapterId("");
            setAddSourceId(UPLOAD_SOURCE_ID);
            setAddSourceDraft(EMPTY_ADAPTER_INPUT);
            setAddSourceCheck(null);
            setAddChecking(false);
            setSourceDatasetPid("");
            setAddJsonValue({});
            setAddDeriveError(null);
            setAddDeriving(false);
            setAddImported(false);
            setAddFacet("reader");
            const standard = STANDARD_ENDPOINTS[requested];
            if (standard) {
                setAddFacet("translator");
                setAddSourceId(DEFAULT_ENDPOINT_SOURCE_ID);
                const picked = adapters.find((a) => a.id === standard.adapter);
                setAddEndpoint({
                    ...EMPTY_ENDPOINT,
                    adapter: standard.adapter,
                    protocol: picked?.speaks ?? standard.protocol,
                    adapterConfig: {},
                });
            } else if (requested === "custom") {
                setAddFacet("translator");
                setAddSourceId(DEFAULT_ENDPOINT_SOURCE_ID);
                setAddEndpoint({ ...EMPTY_ENDPOINT, adapter: "", protocol: "rest", adapterConfig: {} });
            }
        } else if (editTargetProp) {
            const c = editTargetProp;
            setEditName(c.name);
            setEditRoles(Array.isArray(c.roles) ? [...c.roles] : []);
            setEditFile(undefined);
            setEditSecretSet(Boolean(c.has_secret));
            setEditEndpoint({
                url: "",
                secret: "",
                secretKey: "",
                protocol: c.protocol || "rest",
                adapter: c.adapter ?? "",
                adapterConfig: (c.adapter_config ?? {}) as Record<string, unknown>,
            });
            setEditModels(EMPTY_MODEL_LISTING);
            setEditDataAdapter({
                url: c.url ?? "",
                secret: "",
                secretKey: c.secret_key ?? "",
                adapterConfig: (c.adapter_config ?? {}) as Record<string, unknown>,
            });
            setEditDataAdapterId(c.adapter ?? "");
            setEditSourceId(c.source || UPLOAD_SOURCE_ID);
            setEditSourceDraft({
                url: String((c.source_config?.url as string) ?? ""),
                secret: "",
                secretKey: c.secret_key ?? "",
                adapterConfig: (c.source_config ?? {}) as Record<string, unknown>,
            });
            setEditSourceCheck(null);
            setEditChecking(false);
            setEditSourceDatasetPid(c.source_dataset_pid ?? "");
            setEditJsonValue((c.json_value as { features?: FeatureDraft[] }) ?? {});
        }
    }, [open, mode, editTargetProp, initialName, initialShortcut, initialRoles, enableModelApi, allowedShortcuts, initKey, availableShortcuts, adapters]);

    const datasetComponents = components.filter(c => c.component_type === "dataset");
    // The source for the current facet (ADR 0018): a reader consumes **bytes**, a
    // translator consumes an **address**. Only compatible sources are offered.
    const addSource = sourceAdapters.find((s) => s.id === addSourceId);
    const addCompatibleSources = sourceAdapters.filter((s) => s.yields.includes(FACET_CONSUMES[addFacet]));
    const addCompatibleFacets = compatibleFacets(addSource);
    // Only the **generic** (Custom adapter) shortcut offers a source choice + the
    // Reader/Translator toggle; a standard shortcut fixes its source (upload for a
    // dataset/model, the read-only url for an endpoint) and its facet (ADR 0019).
    const isGeneric = type === "custom";
    const addFixedSourceIds = addFacet === "reader" ? [UPLOAD_SOURCE_ID] : [DEFAULT_ENDPOINT_SOURCE_ID];
    const addSourceOptions = isGeneric
        ? addCompatibleSources
        : sourceAdapters.filter((s) => addFixedSourceIds.includes(s.id));
    const addShowToggle = isGeneric && addCompatibleFacets.length > 1;

    // The reader (a data adapter) is auto-picked from the format (ADR 0014): the
    // file suffix for an upload, the source descriptor's filename/URL otherwise.
    // The format is derived, not chosen; the reader control defaults to it but the
    // user may always override it (generic composition, ADR 0019).
    const addReaderInfo = addSourceId === UPLOAD_SOURCE_ID
        ? { format: fileFormat(file), from: "the file name" }
        : descriptorFormatInfo(sourceDescriptor(addSourceDraft));
    const addReaderFormat = addReaderInfo.format;
    const addReaderAuto = autoDataAdapter(addReaderFormat, dataAdapters);
    const addReaderError = addReaderFormat && !addReaderAuto && !addDataAdapterId
        ? (isGeneric
            ? "No reader fits this format — pick one below"
            : "No adapter exists for this filetype")
        : null;
    // The chosen reader (a data adapter): the override, else the auto-pick.
    const addReader = dataAdapters.find(
        (a) => a.id === (addDataAdapterId || addReaderAuto?.id || ""),
    );
    // The component type is DERIVED from the chosen facet (ADR 0016/0019): a reader
    // → dataset/model (by `produces`); a translator → endpoint.
    const addDerivedType: "dataset" | "model" | "endpoint" | "datashape" =
        type === "datashape" ? "datashape"
        : addFacet === "translator" ? "endpoint"
        : dataTypeFor(addReader);
    // The translator can list models once its source has a url and a key (or the
    // adapter has static models). ADR 0009/0018.
    const addCanList = addFacet === "translator"
        && Boolean(addSourceDraft.url.trim() && (addSourceDraft.secret.trim() || addSourceDraft.secretKey || addEndpoint.adapter.trim()));
    const addSourceIssue = sourceIssue(
        addSourceCheck, addFacet, addSourceDraft.url, addReaderFormat, Boolean(addDataAdapterId),
    );
    const addSourceHasUrl = addSourceId !== UPLOAD_SOURCE_ID
        && Boolean(String(sourceDescriptor(addSourceDraft).url ?? "").trim());

    const editReaderInfo = editSourceId === UPLOAD_SOURCE_ID
        ? { format: editFile ? fileFormat(editFile) : (editTarget?.format ?? ""), from: "the file name" }
        : descriptorFormatInfo(sourceDescriptor(editSourceDraft));
    const editReaderFormat = editReaderInfo.format;
    const editReaderAuto = autoDataAdapter(editReaderFormat, dataAdapters);
    const editReaderError = editReaderFormat && !editReaderAuto && !editDataAdapterId
        ? "No reader fits this format — pick one below" : null;
    // The edit form's facet is fixed by the stored component type (ADR 0016/0019).
    const editFacet: FacetKind = editTarget?.component_type === "endpoint" ? "translator" : "reader";
    const editCompatibleSources = sourceAdapters.filter(
        (s) => s.yields.includes(FACET_CONSUMES[editFacet])
            && (!llmOnlyEdit || s.id === DEFAULT_ENDPOINT_SOURCE_ID),
    );
    const editAdapterOptions = llmOnlyEdit
        ? adapters.filter((a) => a.id === "openai")
        : adapters;
    const editCanList = editFacet === "translator"
        && Boolean(editSourceDraft.url.trim() && (editSourceDraft.secret.trim() || editSourceDraft.secretKey || editEndpoint.adapter.trim()));
    const editSourceIssue = sourceIssue(
        editSourceCheck, editFacet, editSourceDraft.url, editReaderFormat, Boolean(editDataAdapterId),
    );
    const editSourceHasUrl = editSourceId !== UPLOAD_SOURCE_ID
        && Boolean(String(sourceDescriptor(editSourceDraft).url ?? "").trim());

    const loadSecrets = useCallback(async (): Promise<ProjectConfig[]> => {
        if (!projectUUID) return [];
        const all = await getProjectConfigs(projectUUID);
        const rows = all.filter((config) => config.category === "secrets");
        setSecrets(rows);
        return rows;
    }, [projectUUID]);

    // The secret picker needs the project's stored secrets whenever a dialog is
    // open. A failed load leaves the picker empty but the typed-key path works.
    useEffect(() => {
        if (!projectUUID || !open) return;
        let cancelled = false;
        loadSecrets().catch(() => { if (!cancelled) setSecrets([]); });
        return () => { cancelled = true; };
    }, [projectUUID, open, loadSecrets]);

    // The adapter catalogue (ADR 0009/0010): the endpoint adapters, the data
    // adapters (for the dataset/model form) and the protocol registry.
    useEffect(() => {
        fetch(`${API_URL}/adapters`)
            .then((res) => (res.ok ? res.json() : null))
            .then((body) => {
                if (!body) return;
                setAdapters(adaptersFromCatalogue(body));
                setDataAdapters(dataAdaptersFromCatalogue(body));
                setSourceAdapters(sourceAdaptersFromCatalogue(body));
                setProtocols(protocolsFromCatalogue(body));
            })
            .catch(() => { /* the dropdown simply stays empty */ });
    }, []);

    // When a source dataset is picked in the add-dialog (datashape), derive the
    // data shape and let the user inspect/edit it BEFORE creating the component.
    useEffect(() => {
        if (addImported) return;
        if (type !== "datashape" || !sourceDatasetPid || !projectUUID) {
            setAddJsonValue({});
            setAddDeriveError(null);
            setAddDeriving(false);
            return;
        }
        let cancelled = false;
        setAddDeriving(true);
        setAddDeriveError(null);
        deriveFeaturesFromDataset(projectUUID, sourceDatasetPid)
            .then((res) => {
                if (cancelled) return;
                setAddJsonValue({ features: (res.features ?? []) as FeatureDraft[] });
            })
            .catch(() => {
                if (cancelled) return;
                setAddDeriveError("Could not derive the data shape from this dataset.");
            })
            .finally(() => {
                if (!cancelled) setAddDeriving(false);
            });
        return () => { cancelled = true; };
    }, [type, sourceDatasetPid, projectUUID, addImported]);

    const refreshModels = useCallback(async (
        source: AdapterInputDraft,
        translator: EndpointDraft,
        setListing: (next: ModelListing | ((prev: ModelListing) => ModelListing)) => void,
        force = false,
    ) => {
        const url = source.url.trim();
        const secret = source.secret.trim();
        const secretKey = source.secretKey;
        const adapter = translator.adapter.trim();
        // A static-model adapter lists without a key; a standard one needs one.
        if (!projectUUID || !url || (!secret && !secretKey && !adapter)) return;
        setListing({ models: [], error: null, loading: true, loaded: false, warming: false });
        try {
            const first = await listEndpointModels(
                projectUUID, url, secret, secretKey, adapter, translator.adapterConfig, force,
            );
            // A cold worker build returns a warming handle; poll until ready.
            const result = first.status === "warming" && first.job_id
                ? await pollModelListing(
                    () => getProjectModelsStatus(projectUUID, first.job_id as string),
                    () => setListing((prev) => ({ ...prev, warming: true })),
                )
                : first;
            setListing({
                models: result.models, error: result.error, loading: false, loaded: true, warming: false,
            });
        } catch (error) {
            setListing({
                models: [],
                error: error instanceof Error ? error.message : "Could not list models",
                loading: false,
                loaded: true,
                warming: false,
            });
        }
    }, [projectUUID]);

    const refreshAddModels = useCallback((force?: boolean) => {
        void refreshModels(addSourceDraft, addEndpoint, setAddModels, force);
    }, [refreshModels, addSourceDraft, addEndpoint]);

    const refreshEditModels = useCallback((force?: boolean) => {
        void refreshModels(editSourceDraft, editEndpoint, setEditModels, force);
    }, [refreshModels, editSourceDraft, editEndpoint]);

    const saveSecret = async <T extends AdapterInputDraft>(
        componentName: string,
        draft: AdapterInputDraft,
        setDraft: (update: (prev: T) => T) => void,
    ) => {
        const trimmedName = componentName.trim();
        const key = secretKeyFor(trimmedName);
        if (!projectUUID || !draft.secret.trim()) return;
        // A name with no letters/numbers cannot yield a key: say so instead of
        // silently doing nothing (a "button does nothing" bug, ADR 0019).
        if (!trimmedName || !key) {
            toast.error("Add a name with letters or numbers, so a secret key can be derived.", { position: "bottom-right" });
            return;
        }
        setSavingSecret(true);
        try {
            const created = await createProjectConfig(projectUUID, {
                category: "secrets",
                name: trimmedName,
                key,
                value: draft.secret,
            });
            await loadSecrets();
            setDraft((prev) => ({ ...prev, secretKey: created.key || key, secret: "" }));
            toast.success(`Saved as project secret "${created.name || trimmedName}"`, { position: "bottom-right" });
        } catch (error) {
            const status = (error as { status?: number }).status;
            const message = error instanceof Error ? error.message : "Could not save the project secret";
            toast.error(
                status === 409
                    ? `${message}. Pick a distinct name, or reuse the existing secret.`
                    : message,
                { position: "bottom-right" },
            );
        } finally {
            setSavingSecret(false);
        }
    };

    // The secret is a **source** field (ADR 0017/0018): a component has one key,
    // set on the source draft, for both facets. A **reader/translator** input may
    // also declare its own secret (`kaggle`), saved from *its* draft — so the
    // button always saves the draft whose field it is next to.
    const saveAddSecret = () => {
        void saveSecret(name, addSourceDraft, setAddSourceDraft);
    };

    const saveEditSecret = () => {
        void saveSecret(editName, editSourceDraft, setEditSourceDraft);
    };

    const saveAddDataSecret = () => {
        void saveSecret(name, addDataAdapter, setAddDataAdapter);
    };

    const saveEditDataSecret = () => {
        void saveSecret(editName, editDataAdapter, setEditDataAdapter);
    };

    const saveAddEndpointSecret = () => {
        void saveSecret(name, addEndpoint, setAddEndpoint);
    };

    const saveEditEndpointSecret = () => {
        void saveSecret(editName, editEndpoint, setEditEndpoint);
    };

    // Check a source descriptor's target is reachable (ADR 0014/0019). It runs for
    // BOTH facets (a URL can feed a reader or a translator) and is skipped only for
    // the upload source (no URL). The token is the draft's typed value or a stored key.
    const checkAddSource = async () => {
        if (!projectUUID || addSourceId === UPLOAD_SOURCE_ID) return;
        const descriptor = sourceDescriptor(addSourceDraft);
        if (!String(descriptor.url ?? "").trim()) {
            setAddChecking(false);
            setAddSourceCheck(null);
            return;
        }
        setAddChecking(true);
        try {
            const result = await validateSource(projectUUID, {
                source: addSourceId,
                source_config: descriptor,
                component_type: type,
                secret: addSourceDraft.secret || undefined,
                secret_key: addSourceDraft.secretKey || undefined,
            });
            setAddSourceCheck(result);
        } catch (error) {
            setAddSourceCheck({
                exists: false, status: null, format: null, kind: "unknown",
                error: error instanceof Error ? error.message : "Could not check the source",
            });
        } finally {
            setAddChecking(false);
        }
    };

    const checkEditSource = async () => {
        if (!projectUUID || editSourceId === UPLOAD_SOURCE_ID) return;
        const descriptor = sourceDescriptor(editSourceDraft);
        if (!String(descriptor.url ?? "").trim()) {
            setEditChecking(false);
            setEditSourceCheck(null);
            return;
        }
        setEditChecking(true);
        try {
            const result = await validateSource(projectUUID, {
                source: editSourceId,
                source_config: descriptor,
                component_type: editTarget?.component_type,
                secret: editSourceDraft.secret || undefined,
                secret_key: editSourceDraft.secretKey || undefined,
            });
            setEditSourceCheck(result);
        } catch (error) {
            setEditSourceCheck({
                exists: false, status: null, format: null, kind: "unknown",
                error: error instanceof Error ? error.message : "Could not check the source",
            });
        } finally {
            setEditChecking(false);
        }
    };

    /** A shortcut (ADR 0016) pre-fills both columns: the source (upload for a
     *  file, the URL for an endpoint) and the facet (a reader or a translator).
     *  The component type is DERIVED from the facet, never chosen here. */
    const applyShortcut = (next: ComponentKind) => {
        setType(next);
        const standard = STANDARD_ENDPOINTS[next];
        if (standard) {
            // LLM / Agent / REST: an address source + a translator.
            setAddFacet("translator");
            setAddSourceId(DEFAULT_ENDPOINT_SOURCE_ID);
            setAddSourceCheck(null);
            const picked = adapters.find(a => a.id === standard.adapter);
            setAddEndpoint(prev => ({
                ...prev,
                adapter: standard.adapter,
                protocol: picked?.speaks ?? standard.protocol,
                adapterConfig: {},
            }));
        } else if (next === "custom") {
            // "Custom adapter…": compose freely — start from the URL source (it
            // yields both bytes and an address) with the translator facet; the
            // Reader/Translator toggle switches to any data reader.
            setAddFacet("translator");
            setAddSourceId(DEFAULT_ENDPOINT_SOURCE_ID);
            setAddSourceCheck(null);
            setAddEndpoint(prev => ({ ...prev, adapter: "", protocol: "rest", adapterConfig: {} }));
        } else if (next === "dataset" || next === "model") {
            // Source = upload; the reader derives from the file, and the component
            // type derives from the reader's `produces` (ADR 0016).
            setAddFacet("reader");
            setAddSourceId(UPLOAD_SOURCE_ID);
            setAddSourceDraft(EMPTY_ADAPTER_INPUT);
            setAddSourceCheck(null);
            setAddDataAdapter(EMPTY_ADAPTER_INPUT);
            setAddDataAdapterId("");
        }
    };

    const handleDatashapeImport = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const text = String(reader.result ?? "");
                const parsed = JSON.parse(text);
                const features = Array.isArray((parsed as { features?: unknown })?.features) ? (parsed as { features: unknown[] }).features : Array.isArray(parsed) ? parsed : null;
                if (!features) throw new Error("Missing features array");
                setAddJsonValue({ features: features as FeatureDraft[] });
                setAddDeriveError(null);
                setAddImported(true);
                toast.success("Datashape imported", { position: 'bottom-right' });
            } catch {
                toast.error("Invalid datashape JSON", { position: 'bottom-right' });
            } finally {
                e.target.value = "";
            }
        };
        reader.readAsText(file);
    };

    const addComponent = async () => {
        if (!projectUUID || name.trim().length < 1) return;
        const isDatashape = type === "datashape";
        const isEndpoint = !isDatashape && addFacet === "translator";
        const isData = !isDatashape && addFacet === "reader";
        const isUpload = addSourceId === UPLOAD_SOURCE_ID;
        const needsFile = isData && isUpload;
        if (isEndpoint && !addSourceDraft.url.trim()) return;
        if (isDatashape && !sourceDatasetPid) return;
        if (needsFile && !file) return;
        if (isData && !addReader) return;
        setSaving(true);
        try {
            let payload: Record<string, unknown> = { name: name.trim(), roles: addRoles };
            if (isEndpoint) {
                payload = { ...payload, ...endpointPayload(type, addEndpoint, addSourceDraft, addSourceId) };
            } else {
                // The stored type is DERIVED from the facet (ADR 0016).
                payload.component_type = addDerivedType;
                if (addDerivedType === "datashape") {
                    payload.source_dataset_pid = sourceDatasetPid;
                    payload.json_value = { features: addJsonValue.features ?? [] };
                }
                if (isData) {
                    payload.source = addSourceId;
                    if (!isUpload) {
                        payload.source_config = sourceDescriptor(addSourceDraft);
                        payload.format = addReaderFormat;
                        if (addSourceDraft.secretKey) payload.secret_key = addSourceDraft.secretKey;
                    }
                    payload = { ...payload, ...dataAdapterPayload(addDataAdapterId, addDataAdapter) };
                }
            }
            const res = await fetch(`${API_URL}/projects/${projectUUID}/components`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            if (!res.ok) {
                const body = (await res.json().catch(() => null)) as { detail?: string } | null;
                toast.error(body?.detail ?? "Could not add the component", { position: "bottom-right" });
                return;
            }
            const created = await res.json();
            // Close the dialog immediately so the UI is not blocked while the
            // file uploads; callers hear when upload finishes so a card link can
            // be refreshed against the uploaded component.
            onClose();
            onChanged?.();
            if (needsFile && file) {
                const formData = new FormData();
                formData.append("file", file);
                addFileUploadingPid(created.pid);
                onUploadProgress?.(created.pid, 0);
                try {
                    await uploadWithProgress(
                        `${API_URL}/components/${created.pid}/data`,
                        formData,
                        (percent) => onUploadProgress?.(created.pid, percent),
                    );
                    removeFileUploadingPid(created.pid);
                    onChanged?.();
                    toast.success(`Component \`${created.name}\` uploaded`, { position: 'bottom-right' });
                    await onSaved?.(created, { mode: "create", uploaded: true });
                } catch (uploadError) {
                    removeFileUploadingPid(created.pid);
                    onChanged?.();
                    toast.error(`Failed to upload \`${created.name}\``, { position: 'bottom-right' });
                    onUploadError?.(created, uploadError);
                }
            } else {
                await onSaved?.(created, { mode: "create", uploaded: false });
            }
        } finally {
            setSaving(false);
        }
    };

    const saveEdit = async () => {
        if (!editTarget || editName.trim().length < 1) return;
        if (editTarget.component_type === "datashape" && !editSourceDatasetPid) return;
        // A definite source mismatch blocks Save (ADR 0019).
        if (editSourceIssue?.level === "error") return;
        setEditSaving(true);
        try {
            let payload: Record<string, unknown> = { name: editName.trim(), roles: editRoles };
            if (editTarget.component_type === "endpoint") {
                // Editing keeps the component's stored adapter/protocol exactly
                // (kind "custom" -> the draft's values, no preset override).
                payload = { ...payload, ...endpointPayload("custom", editEndpoint, editSourceDraft, editSourceId) };
            } else if (editTarget.component_type === "datashape") {
                payload.source_dataset_pid = editSourceDatasetPid;
                const current = (editTarget.json_value ?? {}) as Record<string, unknown>;
                payload.json_value = { ...current, features: editJsonValue.features ?? [] };
            } else if (editTarget.component_type === "model" || editTarget.component_type === "dataset") {
                payload.source = editSourceId;
                if (editSourceId !== UPLOAD_SOURCE_ID) {
                    payload.source_config = sourceDescriptor(editSourceDraft);
                    payload.format = editReaderFormat;
                    payload.secret_key = editSourceDraft.secretKey;
                }
                payload = { ...payload, ...dataAdapterPayload(editDataAdapterId, editDataAdapter) };
            }
            const res = await fetch(`${API_URL}/components/${editTarget.pid}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            if (!res.ok) {
                const body = (await res.json().catch(() => null)) as { detail?: string } | null;
                toast.error(body?.detail ?? "Could not save the component", { position: "bottom-right" });
                return;
            }
            const updated = await res.json().catch(() => ({ ...editTarget, name: editName.trim() })) as AIComponent;
            onClose();
            onChanged?.();
            if ((editTarget.component_type === "model" || editTarget.component_type === "dataset") && editFile) {
                const formData = new FormData();
                formData.append("file", editFile);
                addFileUploadingPid(editTarget.pid);
                onUploadProgress?.(editTarget.pid, 0);
                try {
                    await uploadWithProgress(
                        `${API_URL}/components/${editTarget.pid}/data`,
                        formData,
                        (percent) => onUploadProgress?.(editTarget.pid, percent),
                    );
                    removeFileUploadingPid(editTarget.pid);
                    onChanged?.();
                    toast.success(`Component \`${editTarget.name}\` updated`, { position: 'bottom-right' });
                } catch (uploadError) {
                    removeFileUploadingPid(editTarget.pid);
                    onChanged?.();
                    toast.error(`Failed to upload \`${editTarget.name}\``, { position: 'bottom-right' });
                    onUploadError?.(updated, uploadError);
                    return;
                }
            }
            await onSaved?.(updated, {
                mode: "edit",
                uploaded: Boolean(
                    (editTarget.component_type === "model" || editTarget.component_type === "dataset") && editFile,
                ),
            });
        } finally {
            setEditSaving(false);
        }
    };

    const sourceStatusNode = (checking: boolean, check: SourceValidation | null, facet: FacetKind, issue: SourceIssue | null) => {
        const bits: React.ReactNode[] = [];
        if (checking) {
            bits.push(
                <Box key="checking" sx={{ mt: 0.5, display: "flex", alignItems: "center", gap: 0.5 }}>
                    <CircularProgress size={14} />
                    <Typography variant="caption" color="text.secondary">Testing…</Typography>
                </Box>,
            );
        } else if (check) {
            // The test answers **reachability** no matter the target kind; keep the
            // file wording when a reader is in play (ADR 0019).
            const fileWording = facet === "reader";
            const label = check.exists
                ? (fileWording ? (check.format ? `File found (${check.format})` : "File found") : "Reachable")
                : (fileWording ? "File not found" : "Not reachable");
            const detail = [check.status ? `HTTP ${check.status}` : "", !check.exists && check.error ? check.error : ""]
                .filter(Boolean).join(" · ");
            bits.push(
                <Box key="status" sx={{ mt: 0.5, display: "flex", alignItems: "center", gap: 0.5 }}>
                    {check.exists
                        ? <CheckCircleIcon fontSize="small" color="success" />
                        : <ErrorOutlineIcon fontSize="small" color="error" />}
                    <Typography variant="caption" color={check.exists ? "success.main" : "error.main"}>
                        {label}{detail ? ` · ${detail}` : ""}
                    </Typography>
                </Box>,
            );
        }
        if (issue) {
            bits.push(
                <Box key="issue" sx={{ mt: 0.5, display: "flex", alignItems: "flex-start", gap: 0.5 }}>
                    <ErrorOutlineIcon fontSize="small" color={issue.level === "error" ? "error" : "warning"} />
                    <Typography variant="caption" color={issue.level === "error" ? "error.main" : "warning.main"}>
                        {issue.message}
                    </Typography>
                </Box>,
            );
        }
        return bits.length ? <>{bits}</> : null;
    };

    const canAdd = name.trim().length > 0
        && !(type !== "datashape" && addFacet === "reader" && addSourceId === UPLOAD_SOURCE_ID && !file)
        && !(type !== "datashape" && addFacet === "reader" && !addReader)
        && !(type !== "datashape" && addFacet === "translator" && !addSourceDraft.url.trim())
        // A **definite** source mismatch blocks Add (ADR 0019); a warning does not.
        && addSourceIssue?.level !== "error"
        && !(type === "datashape" && (!sourceDatasetPid || (!addImported && (addDeriving || addDeriveError !== null))));


    return (
        <>
            {/* Add dialog */}
            <AppDialog
                open={open && mode === "create"}
                onClose={onClose}
                maxWidth="lg"
                fullWidth
                sx={{ "& .MuiDialog-paper": { minHeight: "80vh", maxHeight: "92vh" } }}
                title={title ?? "Add component"}
                actions={
                    <>
                        <Button onClick={onClose}>Cancel</Button>
                        <Button variant="contained" className="gradient-btn" onClick={addComponent} disabled={saving || !canAdd}>
                            {saving ? "Adding..." : (submitLabel ?? "Add")}
                        </Button>
                    </>
                }
            >
                <Stack spacing={2}>
                        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
                        <ComponentRolesEditor value={addRoles} onChange={setAddRoles} />
                        {/* Shortcuts pre-fill both columns (ADR 0016); the type is derived. */}
                        <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", rowGap: 0.75, alignItems: "center" }}>
                            <Typography variant="caption" color="text.secondary" sx={{ mr: 0.5 }}>Start from:</Typography>
                            {availableShortcuts.map((t) => (
                                <Chip key={t.value} size="small" label={t.label}
                                    variant={type === t.value ? "filled" : "outlined"}
                                    color={type === t.value ? "primary" : "default"}
                                    onClick={() => applyShortcut(t.value)} />
                            ))}
                        </Stack>
                        <Typography variant="body2" color="text.secondary">
                            A component is a <b>source</b> (where it is reached) + a <b>facet</b> — a <b>reader</b>
                            {" "}(parses bytes) or a <b>translator</b> (talks to a live service). The type follows from the facet.
                        </Typography>
                        {type !== "datashape" && (
                            <Grid container spacing={2}>
                                <Grid size={{ xs: 12, md: 6 }}>
                                    <Box sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 1, height: "100%" }}>
                                        <Typography variant="subtitle2">Source</Typography>
                                        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
                                            {addFacet === "translator" ? "The address it is reached at." : "Where the bytes come from."}
                                        </Typography>
                                        <SourceFields
                                            sources={addSourceOptions}
                                            sourceId={addSourceId}
                                            onSourceChange={(id) => {
                                                setAddSourceId(id);
                                                setAddSourceDraft(EMPTY_ADAPTER_INPUT);
                                                setAddSourceCheck(null);
                                            }}
                                            secrets={secrets}
                                            draft={addSourceDraft}
                                            onDraftChange={(patch) => {
                                                setAddSourceDraft(prev => ({ ...prev, ...patch }));
                                                // A changed URL/key invalidates the previous check.
                                                if ("url" in patch || "secret" in patch || "secretKey" in patch) setAddSourceCheck(null);
                                            }}
                                            file={file}
                                            onChooseFile={() => fileInputRef.current?.click()}
                                            componentName={name}
                                            onSaveSecret={saveAddSecret}
                                            savingSecret={savingSecret}
                                            onDescriptorBlur={checkAddSource}
                                            onTest={checkAddSource}
                                            testing={addChecking}
                                            testDisabled={!addSourceHasUrl}
                                            canList={addCanList}
                                            onRefreshModels={addFacet === "translator" ? refreshAddModels : undefined}
                                            fallbackYields={[FACET_CONSUMES[addFacet]]}
                                            helperText={addFacet === "translator" ? "The address the endpoint is reached at." : "Where the bytes come from."}
                                            status={addSourceHasUrl ? sourceStatusNode(addChecking, addSourceCheck, addFacet, addSourceIssue) : null}
                                        />
                                    </Box>
                                </Grid>
                                <Grid size={{ xs: 12, md: 6 }}>
                                    <Box sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 1, height: "100%" }}>
                                        <Stack direction="row" alignItems="center" spacing={1} sx={{ justifyContent: "space-between" }}>
                                            <Typography variant="subtitle2">{addFacet === "translator" ? "Translator" : "Reader"}</Typography>
                                            {/* Only the generic (Custom adapter) form offers the
                                                Reader/Translator toggle (ADR 0019). */}
                                            {addShowToggle && (
                                                <Stack direction="row" spacing={0.5}>
                                                    <Chip size="small" label="Reader"
                                                        variant={addFacet === "reader" ? "filled" : "outlined"}
                                                        color={addFacet === "reader" ? "primary" : "default"}
                                                        onClick={() => setAddFacet("reader")} />
                                                    <Chip size="small" label="Translator"
                                                        variant={addFacet === "translator" ? "filled" : "outlined"}
                                                        color={addFacet === "translator" ? "primary" : "default"}
                                                        onClick={() => setAddFacet("translator")} />
                                                </Stack>
                                            )}
                                        </Stack>
                                        <ConsumesCaption facet={addFacet} />
                                        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
                                            {addFacet === "translator" ? "How the plugin talks to the target." : "How the bytes are read."}
                                            {" "}Component type: <b>{addDerivedType}</b>.
                                        </Typography>
                                        {addFacet === "reader" ? (
                                            <>
                                                <FormatCaption format={addReaderFormat} from={addReaderInfo.from} />
                                                {addReaderError && (
                                                    <Typography variant="caption" color="error" sx={{ mt: 0.5, display: "block" }}>
                                                        {addReaderError}
                                                    </Typography>
                                                )}
                                                <DataAdapterFields
                                                    format={addReaderFormat}
                                                    override={addDataAdapterId}
                                                    onOverrideChange={(id) => {
                                                        setAddDataAdapterId(id);
                                                        setAddDataAdapter(prev => ({ ...prev, adapterConfig: {} }));
                                                    }}
                                                    draft={addDataAdapter}
                                                    onChange={(patch) => setAddDataAdapter(prev => ({ ...prev, ...patch }))}
                                                    dataAdapters={dataAdapters}
                                                    restrictToFormat={!isGeneric}
                                                    componentName={name}
                                                    secrets={secrets}
                                                    onSaveSecret={saveAddDataSecret}
                                                    savingSecret={savingSecret}
                                                />
                                            </>
                                        ) : (
                                            <EndpointFields
                                                draft={addEndpoint}
                                                onChange={(patch) => setAddEndpoint(prev => ({ ...prev, ...patch }))}
                                                adapters={adapters}
                                                protocols={protocols}
                                                mode={isGeneric ? "custom" : "standard"}
                                                section="translator"
                                                componentName={name}
                                                secrets={secrets}
                                                onSaveSecret={saveAddEndpointSecret}
                                                savingSecret={savingSecret}
                                                models={addModels.models}
                                                modelsLoading={addModels.loading}
                                                modelsError={addModels.error}
                                                modelsLoaded={addModels.loaded}
                                                modelsWarming={addModels.warming}
                                                onRefreshModels={refreshAddModels}
                                                canList={addCanList}
                                            />
                                        )}
                                    </Box>
                                </Grid>
                            </Grid>
                        )}
                        {type === "datashape" && (
                            <>
                                <Stack direction="row" spacing={1} alignItems="flex-start">
                                    <TextField select label="Source dataset" value={sourceDatasetPid} onChange={(e) => { setAddImported(false); setSourceDatasetPid(e.target.value); }} sx={{ flexGrow: 1 }}>
                                        {datasetComponents.map(d => <MenuItem key={d.pid} value={d.pid}>{d.name}</MenuItem>)}
                                    </TextField>
                                    <Button variant="outlined" startIcon={<CloudUploadIcon />} onClick={() => datashapeFileInputRef.current?.click()} sx={{ whiteSpace: "nowrap", height: 56 }}>
                                        <Stack sx={{ alignItems: "center", lineHeight: 1.1 }}>
                                            <span>Import JSON</span>
                                            <Typography component="span" variant="caption" color="text.secondary">optional</Typography>
                                        </Stack>
                                    </Button>
                                </Stack>
                                <Divider />
                                {addDeriving ? (
                                    <Stack direction="row" spacing={1} alignItems="center">
                                        <CircularProgress size={20} />
                                        <Typography color="text.secondary" variant="body2">Deriving data shape...</Typography>
                                    </Stack>
                                ) : addDeriveError ? (
                                    <Typography color="error" variant="body2">{addDeriveError}</Typography>
                                ) : (
                                    <DataShapeFeaturesEditor value={addJsonValue} onChange={setAddJsonValue} />
                                )}
                            </>
                        )}
                        <input ref={fileInputRef} hidden type="file" onChange={(e) => { setFile(e.target.files?.[0]); setAddDataAdapterId(""); }} />
                        <input ref={datashapeFileInputRef} hidden type="file" accept=".json,application/json" onChange={handleDatashapeImport} />
                    </Stack>
            </AppDialog>

            {/* Edit dialog */}
            <AppDialog
                open={open && mode === "edit" && editTarget !== null}
                onClose={onClose}
                maxWidth="lg"
                fullWidth
                sx={{ "& .MuiDialog-paper": { minHeight: "80vh", maxHeight: "92vh" } }}
                title={title ?? "Edit component"}
                actions={
                    <>
                        <Button onClick={onClose}>Cancel</Button>
                        <Button variant="contained" className="gradient-btn" onClick={saveEdit} disabled={editSaving || editName.trim().length < 1 || editSourceIssue?.level === "error" || (editTarget?.component_type === "datashape" && !editSourceDatasetPid)}>
                            {editSaving ? "Saving..." : (saveLabel ?? "Save")}
                        </Button>
                    </>
                }
            >
                    {editTarget && (
                        <Stack spacing={2}>
                            <TextField label="Name" value={editName} onChange={(e) => setEditName(e.target.value)} required />
                            <ComponentRolesEditor value={editRoles} onChange={setEditRoles} />
                            {(editTarget.component_type === "model" || editTarget.component_type === "dataset") && (
                                <>
                                    <SourceFields
                                        sources={editCompatibleSources}
                                        sourceId={editSourceId}
                                        onSourceChange={(id) => {
                                            setEditSourceId(id);
                                            setEditSourceDraft(EMPTY_ADAPTER_INPUT);
                                            setEditSourceCheck(null);
                                        }}
                                        secrets={secrets}
                                        draft={editSourceDraft}
                                        onDraftChange={(patch) => {
                                            setEditSourceDraft(prev => ({ ...prev, ...patch }));
                                            if ("url" in patch || "secret" in patch || "secretKey" in patch) setEditSourceCheck(null);
                                        }}
                                        file={editFile}
                                        onChooseFile={() => editFileInputRef.current?.click()}
                                        componentName={editName}
                                        onSaveSecret={saveEditSecret}
                                        savingSecret={savingSecret}
                                        onDescriptorBlur={checkEditSource}
                                        onTest={checkEditSource}
                                        testing={editChecking}
                                        testDisabled={!editSourceHasUrl}
                                        fallbackYields={["bytes"]}
                                        helperText="Where the bytes come from."
                                        status={editSourceHasUrl ? sourceStatusNode(editChecking, editSourceCheck, "reader", editSourceIssue) : null}
                                    />
                                    <ConsumesCaption facet="reader" />
                                    <FormatCaption format={editReaderFormat} from={editReaderInfo.from} />
                                    {editReaderError && (
                                        <Typography variant="caption" color="error" sx={{ mt: 0.5, display: "block" }}>
                                            {editReaderError}
                                        </Typography>
                                    )}
                                    <DataAdapterFields
                                        format={editReaderFormat}
                                        override={editDataAdapterId}
                                        onOverrideChange={(id) => {
                                            setEditDataAdapterId(id);
                                            setEditDataAdapter(prev => ({ ...prev, adapterConfig: {} }));
                                        }}
                                        draft={editDataAdapter}
                                        onChange={(patch) => setEditDataAdapter(prev => ({ ...prev, ...patch }))}
                                        dataAdapters={dataAdapters}
                                        componentName={editName}
                                        secrets={secrets}
                                        onSaveSecret={saveEditDataSecret}
                                        savingSecret={savingSecret}
                                    />
                                </>
                            )}
                            {editTarget.component_type === "endpoint" && (
                                <>
                                    <SourceFields
                                        sources={editCompatibleSources}
                                        sourceId={editSourceId}
                                        onSourceChange={(id) => {
                                            setEditSourceId(id);
                                            setEditSourceDraft(prev => ({ ...prev, url: "", secret: "", secretKey: "" }));
                                            setEditSourceCheck(null);
                                        }}
                                        secrets={secrets}
                                        draft={editSourceDraft}
                                        onDraftChange={(patch) => {
                                            setEditSourceDraft(prev => ({ ...prev, ...patch }));
                                            if ("url" in patch || "secret" in patch || "secretKey" in patch) setEditSourceCheck(null);
                                        }}
                                        componentName={editName}
                                        onSaveSecret={saveEditSecret}
                                        savingSecret={savingSecret}
                                        secretSet={editSecretSet}
                                        onRefreshModels={refreshEditModels}
                                        onDescriptorBlur={checkEditSource}
                                        onTest={checkEditSource}
                                        testing={editChecking}
                                        testDisabled={!editSourceHasUrl}
                                        canList={editCanList}
                                        fallbackYields={["address"]}
                                        helperText="The address the endpoint is reached at."
                                        status={editSourceHasUrl ? sourceStatusNode(editChecking, editSourceCheck, "translator", editSourceIssue) : null}
                                    />
                                    <ConsumesCaption facet="translator" />
                                    <EndpointFields
                                        draft={editEndpoint}
                                        onChange={(patch) => setEditEndpoint(prev => ({ ...prev, ...patch }))}
                                        adapters={editAdapterOptions}
                                        protocols={protocols}
                                        mode="custom"
                                        section="translator"
                                        secretSet={editSecretSet}
                                        componentName={editName}
                                        secrets={secrets}
                                        onSaveSecret={saveEditEndpointSecret}
                                        savingSecret={savingSecret}
                                        models={editModels.models}
                                        modelsLoading={editModels.loading}
                                        modelsError={editModels.error}
                                        modelsLoaded={editModels.loaded}
                                        modelsWarming={editModels.warming}
                                        onRefreshModels={refreshEditModels}
                                        canList={editCanList}
                                    />
                                </>
                            )}
                            {editTarget.component_type === "datashape" && (
                                <>
                                    <TextField select label="Source dataset" value={editSourceDatasetPid} onChange={(e) => setEditSourceDatasetPid(e.target.value)}>
                                        {datasetComponents.map(d => <MenuItem key={d.pid} value={d.pid}>{d.name}</MenuItem>)}
                                    </TextField>
                                    <Divider />
                                    <DataShapeFeaturesEditor value={editJsonValue} onChange={setEditJsonValue} />
                                </>
                            )}
                            <input ref={editFileInputRef} hidden type="file" onChange={(e) => setEditFile(e.target.files?.[0])} />
                        </Stack>
                    )}
            </AppDialog>

        </>
    );
}
