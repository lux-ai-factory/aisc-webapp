/**
 * Which installed plugins can use a component (ADR 0009/0016).
 *
 * The one compatibility rule, mirroring the backend's `compat.data_fits` /
 * `endpoint_fits` plus role fit (ADR 0024): a plugin is compatible when **any**
 * of its input slots accepts the component and the component has every role the
 * slot requires (empty roles = any compatible component) —
 *  - an **endpoint** component through the face its adapter `serves`
 *    (`serves ∩ accepts`);
 *  - a **dataset** or **model** component through the value types its reader
 *    `produces` (`produces ∩ accepts`);
 *  - a **datashape** through its value type (`json`).
 *
 * It is computed client-side from the adapter catalogue (`adapter.serves`,
 * `reader.produces`) and the plugin input definitions, so the component card can
 * say *which* plugins can use it and *why*.
 */
import { AdapterOption, DataAdapterOption } from '../api/api.tsx';
import { AIComponent, Plugin, PluginInputDefinition, effectiveComponentRoles } from '../models/models.tsx';

/** The slot's accepted value types / face protocols (an LLM slot defaults to
 *  `openai-chat` for an older serialised definition that omits `accepts`). */
export function acceptsOf(def: PluginInputDefinition): string[] {
    if ((!def.accepts || def.accepts.length === 0) && def.input_type === 'llm') return ['openai-chat'];
    return def.accepts ?? [];
}

/** The endpoint adapter that serves a face the slot accepts (ADR 0009): the
 *  component's own adapter when it names one, else any installed adapter. */
function endpointAdapterFor(c: AIComponent, accepts: string[], adapters: AdapterOption[]): AdapterOption | undefined {
    const pool = c.adapter ? adapters.filter(a => a.id === c.adapter) : adapters;
    return pool.find(a =>
        a.serves.some(s => accepts.includes(s)) && (!c.protocol || c.protocol === a.speaks),
    );
}

/** The reader whose `produces` the slot can take (data/format, ADR 0016). */
function dataReaderFor(c: AIComponent, accepts: string[], dataAdapters: DataAdapterOption[]): { reader: DataAdapterOption; overlap: string[] } | undefined {
    const readerId = c.adapter || c.data_adapter || '';
    const reader = readerId ? dataAdapters.find(a => a.id === readerId) : undefined;
    if (!reader) return undefined;
    const overlap = (reader.produces ?? []).filter(p => accepts.includes(p));
    return overlap.length > 0 ? { reader, overlap } : undefined;
}

/** The reason the component fits this slot, or `null` if it does not. The plugin
 *  name prefixes it in {@link componentUsage}. */
function slotReason(c: AIComponent, def: PluginInputDefinition, adapters: AdapterOption[], dataAdapters: DataAdapterOption[]): string | null {
    const requiredRoles = def.roles ?? [];
    if (requiredRoles.length > 0) {
        const haveRoles = effectiveComponentRoles(c);
        if (requiredRoles.some((role) => !haveRoles.includes(role))) return null;
    }
    const accepts = acceptsOf(def);
    if (c.component_type === 'endpoint') {
        const adapter = endpointAdapterFor(c, accepts, adapters);
        if (!adapter) return null;
        const serves = adapter.serves.filter(s => accepts.includes(s));
        return `${def.name} accepts ${accepts.join(', ')} — this endpoint's \`${adapter.id}\` adapter serves ${serves.join(', ')}`;
    }
    if (c.component_type === 'datashape') {
        return accepts.includes('json')
            ? `${def.name} accepts ${accepts.join(', ')} — this datashape's value type is json`
            : null;
    }
    if (c.component_type === 'dataset' || c.component_type === 'model') {
        const found = dataReaderFor(c, accepts, dataAdapters);
        if (!found) return null;
        return `${def.name} accepts ${accepts.join(', ')} — this ${c.component_type}'s \`${found.reader.id}\` reader produces ${found.overlap.join(', ')}`;
    }
    return null;
}

export interface ComponentUsage {
    plugin: Plugin;
    /** One reason per matching slot: `"<Plugin>.<slot> accepts …"`. */
    reasons: string[];
}

/** The plugins that can consume a component, with the reason per matching slot. */
export function componentUsage(
    component: AIComponent,
    pluginSlots: { plugin: Plugin; defs: PluginInputDefinition[] }[],
    adapters: AdapterOption[],
    dataAdapters: DataAdapterOption[],
): ComponentUsage[] {
    const byPlugin = new Map<string, ComponentUsage>();
    for (const { plugin, defs } of pluginSlots) {
        for (const def of defs) {
            const reason = slotReason(component, def, adapters, dataAdapters);
            if (!reason) continue;
            const text = `${plugin.name}.${reason}`;
            const entry = byPlugin.get(plugin.pid);
            if (entry) entry.reasons.push(text);
            else byPlugin.set(plugin.pid, { plugin, reasons: [text] });
        }
    }
    return Array.from(byPlugin.values());
}

export { endpointAdapterFor as _endpointAdapterFor, dataReaderFor as _dataReaderFor };
