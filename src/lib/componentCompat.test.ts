import { describe, it, expect } from 'vitest';
import { componentUsage } from './componentCompat';
import type { AdapterOption, DataAdapterOption } from '../api/api.tsx';
import type { AIComponent, Plugin, PluginInputDefinition } from '../models/models.tsx';

const plugin = (pid: string, name: string): Plugin => ({
    pid, name, config: {}, display_icon: '', package_name: 'pkg', version: '1',
    display_name: name, plugin_pid: pid, enabled: true, status: 'ok',
});

const adapters: AdapterOption[] = [
    { id: 'openai', label: 'OpenAI', speaks: 'openai-chat', serves: ['openai-chat'], source: 'builtin', inputs: [] },
];
const dataAdapters: DataAdapterOption[] = [];

const endpoint = (roles?: string[]): AIComponent => ({
    pid: 'e1', name: 'Endpoint', description: '', component_type: 'endpoint',
    data: '', file_size: null, adapter: 'openai', protocol: 'openai-chat', roles,
});

const slot = (roles?: string[]): PluginInputDefinition => ({
    name: 'target', label: 'Target', input_type: 'llm', required: true,
    accepts: ['openai-chat'], roles,
});

describe('componentCompat role fit (ADR 0024)', () => {
    it('requires every slot role on the component', () => {
        expect(componentUsage(endpoint(['assessed']), [
            { plugin: plugin('p1', 'Chat'), defs: [slot(['assessed'])] },
        ], adapters, dataAdapters)).toHaveLength(1);
        expect(componentUsage(endpoint(['tool']), [
            { plugin: plugin('p1', 'Chat'), defs: [slot(['assessed'])] },
        ], adapters, dataAdapters)).toHaveLength(0);
        expect(componentUsage(endpoint(['tool', 'judge']), [
            { plugin: plugin('p1', 'Chat'), defs: [slot(['tool', 'judge'])] },
        ], adapters, dataAdapters)).toHaveLength(1);
    });

    it('uses effective roles: helper roles satisfy tool, tool alone does not satisfy judge', () => {
        expect(componentUsage(endpoint(['judge']), [
            { plugin: plugin('p1', 'Chat'), defs: [slot(['tool'])] },
        ], adapters, dataAdapters)).toHaveLength(1);
        expect(componentUsage(endpoint(['judge']), [
            { plugin: plugin('p1', 'Chat'), defs: [slot(['tool', 'judge'])] },
        ], adapters, dataAdapters)).toHaveLength(1);
        expect(componentUsage(endpoint(['tool']), [
            { plugin: plugin('p1', 'Chat'), defs: [slot(['judge'])] },
        ], adapters, dataAdapters)).toHaveLength(0);
    });

    it('accepts any compatible component when the slot requires no roles', () => {
        expect(componentUsage(endpoint([]), [
            { plugin: plugin('p1', 'Chat'), defs: [slot()] },
        ], adapters, dataAdapters)).toHaveLength(1);
        expect(componentUsage(endpoint(undefined), [
            { plugin: plugin('p1', 'Chat'), defs: [slot([])] },
        ], adapters, dataAdapters)).toHaveLength(1);
    });
});
