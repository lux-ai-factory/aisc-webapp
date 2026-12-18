// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

import EvaluationsOverviewPage from './EvaluationsOverviewPage';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../context/ProjectContext', () => ({
    useProject: () => ({
        projectUUID: 'p1',
        projectName: 'demo',
        setProjectUUID: () => {},
        setProjectName: () => {},
        fileUploadingPids: new Set<string>(),
        addFileUploadingPid: () => {},
        removeFileUploadingPid: () => {},
    }),
}));

const overview = {
    total_evaluations: 3,
    evaluations_by_status: [{ status: 'Done', count: 2 }],
    success_rate: 67,
    avg_evaluation_duration_seconds: 12.5,
    std_evaluation_duration_seconds: 2.0,
    last_evaluation_date: '2026-12-17T10:00:00Z',
    total_measurements: 42,
    avg_score: 0.8,
    avg_uncertainty: 0.1,
    error_rate: 0,
    unique_metrics_used: 1,
    feature_coverage: 50,
    total_datasets: 2,
    total_models: 1,
    datasets_evaluated: 1,
    models_evaluated: 1,
    active_plugins: 1,
    total_artifacts: 4,
    num_configs: 2,
};

let container: HTMLElement;
let root: Root;

beforeEach(() => {
    vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation((url: string) => {
            const json = (payload: unknown) =>
                Promise.resolve({ ok: true, status: 200, json: async () => payload });
            if (url.includes('/stats/projects/p1/overview')) return json(overview);
            if (url.includes('/stats/projects/p1/metrics')) {
                return json({
                    metrics: [
                        {
                            metric_pid: 'm1',
                            metric_name: 'Accuracy',
                            plugin_name: 'agentdojo',
                            avg_score: 0.9,
                            min_score: 0.8,
                            max_score: 1.0,
                            std_score: 0.05,
                            measurement_count: 3,
                        },
                    ],
                });
            }
            if (url.includes('/stats/projects/p1/plugins')) {
                return json({
                    plugins: [
                        {
                            plugin_name: 'agentdojo',
                            usage_count: 3,
                            artifact_count: 1,
                            avg_duration_seconds: 1.5,
                            successful_runs: 2,
                            failed_runs: 1,
                        },
                    ],
                });
            }
            if (url.includes('/plugins/pl1/display_icon')) {
                return Promise.resolve({ ok: false, status: 404, json: async () => '' });
            }
            if (url.endsWith('/projects/p1')) {
                return json({
                    plugins: [{ name: 'agentdojo', pid: 'pl1', display_name: 'AgentDojo' }],
                    components: [],
                });
            }
            return json([]);
        }),
    );
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
});

async function render() {
    await act(async () => {
        root.render(<EvaluationsOverviewPage />);
    });
    for (let i = 0; i < 60; i += 1) {
        if ((document.body.textContent ?? '').includes('Total Datasets')) return;
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 10));
        });
    }
}

describe('EvaluationsOverviewPage', () => {
    it('renders the classic Overview header + SummaryTable KPIs, All runs and Metric Details', async () => {
        await render();
        const text = document.body.textContent ?? '';
        expect(document.querySelector('.page-header-title')?.textContent).toBe('Overview');
        expect(text).toContain('Total Datasets');
        expect(text).toContain('Total Models');
        expect(text).toContain('Total Evaluations');
        expect(text).toContain('Success Rate');
        expect(text).toContain('All runs');
        expect(text).toContain('Metric Details');
        expect(text).toContain('Accuracy');
        expect(text).toContain('AgentDojo');
    });
});
