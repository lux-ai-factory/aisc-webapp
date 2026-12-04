// @vitest-environment jsdom
import { it, expect } from 'vitest';
import { buildEffectiveUiSchema } from './PluginConfigForm';

// The RJSF form itself is unresolvable under vitest (pre-existing packaging
// issue); the advanced-grouping is a pure uiSchema transform, tested directly.
const SCHEMA = {
    type: 'object',
    properties: {
        prompt: { type: 'string', title: 'Prompt' },
        system_prompt: { type: 'string', title: 'System prompt' },
        temperature: { type: 'number', title: 'Temperature' },
        max_tokens: { type: 'integer', title: 'Max tokens' },
        mcp_servers: { type: 'array', items: { type: 'string' }, title: 'MCP Servers' },
    },
};

it('hides the advanced fields and hints the MCP server URL by default', () => {
    const { uiSchema, hasAdvanced } = buildEffectiveUiSchema(SCHEMA, {}, false);
    expect(hasAdvanced).toBe(true);
    expect(uiSchema.system_prompt).toMatchObject({ 'ui:widget': 'hidden' });
    expect(uiSchema.temperature).toMatchObject({ 'ui:widget': 'hidden' });
    expect(uiSchema.max_tokens).toMatchObject({ 'ui:widget': 'hidden' });
    expect(uiSchema.mcp_servers).toMatchObject({ 'ui:help': 'MCP server URL, e.g. http://dev-targets:8090/mcp' });
    // A primary field is untouched.
    expect(uiSchema.prompt).toBeUndefined();
});

it('shows the advanced fields when Advanced is on, keeping the MCP hint', () => {
    const { uiSchema } = buildEffectiveUiSchema(SCHEMA, {}, true);
    expect(uiSchema.system_prompt).not.toMatchObject({ 'ui:widget': 'hidden' });
    expect(uiSchema.temperature).not.toMatchObject({ 'ui:widget': 'hidden' });
    expect(uiSchema.mcp_servers).toMatchObject({ 'ui:help': 'MCP server URL, e.g. http://dev-targets:8090/mcp' });
});

it('is a no-op when the schema has none of the known keys', () => {
    const { uiSchema, hasAdvanced } = buildEffectiveUiSchema(
        { type: 'object', properties: { prompt: { type: 'string' } } },
        { prompt: { 'ui:widget': 'textarea' } },
        false,
    );
    expect(hasAdvanced).toBe(false);
    expect(uiSchema).toEqual({ prompt: { 'ui:widget': 'textarea' } });
});
