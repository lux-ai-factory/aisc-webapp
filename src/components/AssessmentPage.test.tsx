// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import AssessmentPage from './AssessmentPage';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
});

async function render() {
    await act(async () => {
        root.render(
            <AssessmentPage>
                <div data-testid="page">page-content</div>
            </AssessmentPage>,
        );
    });
    await act(async () => {});
}

describe('AssessmentPage', () => {
    it('is a pure presentational .assessment-page wrapper', async () => {
        await render();
        const wrapper = document.querySelector('.assessment-page');
        expect(wrapper).toBeTruthy();
        expect(wrapper?.querySelector('[data-testid="page"]')?.textContent).toBe('page-content');
    });
});
