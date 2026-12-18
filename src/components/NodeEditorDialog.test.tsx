// @vitest-environment jsdom
//
// The shared node editor keeps the classic app-profile wording/fields in the
// standard look and the pilot wording/fields in the assessment look.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import NodeEditorDialog, { type EditorNode } from './NodeEditorDialog';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const ui = vi.hoisted(() => ({ assessmentShell: false }));

vi.mock('../context/UiModeContext', () => ({
    useUiMode: () => ({
        mode: ui.assessmentShell ? 'guided' : 'classic',
        uiProfile: ui.assessmentShell ? 'assessment' : 'app',
        assessmentMode: ui.assessmentShell ? 'compliance' : 'runner',
        assessmentShell: ui.assessmentShell,
        complianceFlow: ui.assessmentShell,
        projectId: 'p1',
        setMode: () => {},
    }),
}));

const node: EditorNode = {
    id: 'n1',
    label: 'Model',
    cls: 'Risk',
    vair: 'OldTerm',
    fullText: 'The card says the model is used for referrals.',
    reviewNote: 'Checked by the assessor.',
    termNotApplicable: false,
};

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    ui.assessmentShell = false;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
});

async function render(vocab: Record<string, string[]>, override: Partial<EditorNode> = {}) {
    await act(async () => {
        root.render(
            <NodeEditorDialog
                node={{ ...node, ...override }}
                vocab={vocab}
                busy={false}
                error={null}
                onCancel={() => {}}
                onSave={() => {}}
            />,
        );
    });
    await act(async () => {});
}

function text(): string {
    return document.body.textContent ?? '';
}

async function optionTexts(): Promise<string[]> {
    const combo = document.querySelector('[role="combobox"]') as HTMLElement | null;
    if (!combo) return [];
    await act(async () => {
        combo.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    await act(async () => {});
    return Array.from(document.querySelectorAll('[role="option"]')).map(
        (o) => (o.textContent ?? '').trim(),
    );
}

describe('NodeEditorDialog — profile-aware wording and fields', () => {
    it('classic app profile keeps Full text / Label / VAIR term / Review note and Remove type', async () => {
        await render({ Risk: ['T1', 'T2'] });
        expect(text()).toContain('Full text');
        expect(text()).toContain('Label');
        expect(text()).toContain('VAIR term');
        expect(text()).toContain('Review note (optional)');
        expect(text()).toContain('Currently: OldTerm');
        expect(text()).not.toContain('Vocabulary term');
        expect(text()).not.toContain('Why (recorded on the card)');
        expect(text()).not.toContain('Source text (Full text)');
        const options = await optionTexts();
        expect(options).toContain('Keep as is');
        expect(options).toContain('Remove type');
        expect(options).not.toContain('None (remove term)');
    });

    it('classic app profile hides the VAIR term field when the class has no terms', async () => {
        await render({}, { cls: 'Purpose', vair: null });
        expect(text()).toContain('Full text');
        expect(text()).toContain('Label');
        expect(text()).toContain('Review note (optional)');
        expect(text()).not.toContain('VAIR term');
        expect(text()).not.toContain('Vocabulary term');
        expect(text()).not.toContain('defines no vocabulary terms');
        expect(text()).not.toContain('Currently:');
        expect(document.querySelector('[role="combobox"]')).toBeNull();
    });

    it('assessment look keeps Source text (Full text) / Name / Vocabulary term / Why', async () => {
        ui.assessmentShell = true;
        await render({ Risk: ['T1', 'T2'] });
        expect(text()).toContain('Source text (Full text)');
        expect(text()).toContain('Name');
        expect(text()).toContain('Vocabulary term');
        expect(text()).toContain('Why (recorded on the card)');
        expect(text()).toContain('Currently: OldTerm');
        expect(text()).toContain('No vocabulary term applies to this node');
        expect(text()).not.toContain('VAIR term');
        expect(text()).not.toContain('Review note (optional)');
        const options = await optionTexts();
        expect(options).toContain('Keep as is');
        expect(options).toContain('None (remove term)');
        expect(options).not.toContain('Remove type');
    });

    it('assessment look always shows Vocabulary term and explains a termless class', async () => {
        ui.assessmentShell = true;
        await render({}, { cls: 'Purpose', vair: null });
        expect(text()).toContain('Vocabulary term');
        expect(text()).toContain(
            'Currently: no term · Purpose defines no vocabulary terms',
        );
        expect(text()).toContain('Name');
        expect(text()).not.toContain('VAIR term');
        const options = await optionTexts();
        expect(options).toEqual(['Keep as is']);
    });
});
