// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import AICardView, { type AICardSource } from './AICardView';

vi.mock('./CardGraph', () => ({ default: () => null }));

async function renderCard(card: AICardSource) {
    const host = document.createElement('div');
    const root = createRoot(host);
    await act(async () => root.render(<AICardView card={card} />));
    return host;
}

describe('AICardView', () => {
    it('renders each About-the-system row as a block: title + tag chip + answer', async () => {
        const host = await renderCard({
            system_card: {
                view: {
                    summary: { label: 'Test AI card' },
                    system: {},
                    counts: {},
                    rows: [
                        {
                            label: 'Deployers',
                            property: 'isDeployedBy',
                            nodes: [
                                { id: 'n1', label: 'node', vair: 'AIOperator', cls: 'AIOperator', fullText: 'Acme AI' },
                                { id: 'n2', label: 'node2', vair: 'AIOperator', cls: 'AIOperator', fullText: 'Retail bank' },
                            ],
                        },
                    ],
                    chains: [],
                    answers: [],
                },
            },
            system_version: { number: 1 },
        });
        const block = host.querySelector('.ai-card-block');
        expect(block).toBeTruthy();
        // title + answer text
        expect(block?.textContent ?? '').toContain('Deployers');
        expect(block?.textContent ?? '').toContain('Acme AI');
        expect(block?.textContent ?? '').toContain('Retail bank');
        // the type is its own chip in the block header, not glued to an answer
        const tagChips = Array.from(block!.querySelectorAll('.MuiChip-root')).map((c) =>
            c.textContent?.trim(),
        );
        expect(tagChips).toEqual(['AIOperator']);
        expect((block?.textContent ?? '').replace(/\s+/g, ' ')).not.toContain('AIOperator · Acme AI');
        // the tag chip is brand blue (primary), not MUI's purple secondary
        expect(block!.querySelector('.MuiChip-colorSecondary')).toBeFalsy();
        expect(block!.querySelector('.MuiChip-colorPrimary')).toBeTruthy();
    });

    it('renders each risk step as a row with its own tag chip', async () => {
        const host = await renderCard({
            system_card: {
                view: {
                    summary: { label: 'Test AI card' },
                    system: {},
                    counts: {},
                    rows: [],
                    chains: [
                        {
                            risk: { fullText: 'Data leak', label: 'risk' },
                            source: { fullText: 'Weak firewall', vair: 'AISource', cls: 'AISource' },
                            consequence: { fullText: 'Breach', vair: 'Impact', cls: 'Impact' },
                            areas: [{ fullText: 'Privacy', vair: 'AreaOfImpact', cls: 'AreaOfImpact' }],
                        },
                    ],
                    answers: [],
                },
            },
            system_version: { number: 1 },
        });
        const riskBlock = host.querySelector('.ai-card-block');
        expect(riskBlock).toBeTruthy();
        const riskText = (riskBlock?.textContent ?? '').replace(/\s+/g, ' ');
        expect(riskText).toContain('Risk 1: Data leak');
        // each step is its own two-line block: label + tag chip, then the answer
        expect(riskText).toContain('caused by');
        expect(riskText).toContain('Weak firewall');
        expect(riskBlock!.querySelectorAll('.ai-card-block-step').length).toBeGreaterThan(0);
        const tagChips = Array.from(riskBlock!.querySelectorAll('.MuiChip-root')).map((c) =>
            c.textContent?.trim(),
        );
        expect(tagChips).toContain('AISource');
        expect(tagChips).toContain('Impact');
        expect(tagChips).toContain('AreaOfImpact');
        // no tag glued inside an answer, and the tags stay brand blue
        expect(riskText).not.toContain('AISource · Weak firewall');
        expect(riskBlock!.querySelector('.MuiChip-colorSecondary')).toBeFalsy();
    });

    it('renders one tag chip per distinct answer type in a row', async () => {
        const host = await renderCard({
            system_card: {
                view: {
                    summary: { label: 'Test AI card' },
                    system: {},
                    counts: {},
                    rows: [
                        {
                            label: 'Deployers',
                            property: 'isDeployedBy',
                            nodes: [
                                { id: 'n1', label: 'node1', vair: 'AIOperator', cls: 'AIOperator', fullText: 'Acme AI' },
                                { id: 'n2', label: 'node2', vair: 'Domain', cls: 'Domain', fullText: 'Health' },
                            ],
                        },
                    ],
                    chains: [],
                    answers: [],
                },
            },
            system_version: { number: 1 },
        });
        const block = host.querySelector('.ai-card-block');
        const chips = Array.from(block!.querySelectorAll('.MuiChip-root')).map((c) =>
            c.textContent?.trim(),
        );
        expect(chips).toEqual(['AIOperator', 'Domain']);
    });

    it('renders the graph nodes as collapsible blocks (label + type chip)', async () => {
        const host = await renderCard({
            system_card: {
                jsonld: JSON.stringify([
                    { '@id': '_:a', '@type': 'https://example.org#SomeClass', label: 'Node A' },
                    { '@id': '_:b', '@type': 'https://example.org#OtherClass', label: 'Node B' },
                ]),
                view: {
                    summary: { label: 'Test AI card' },
                    system: {},
                    counts: {},
                    rows: [],
                    chains: [],
                    answers: [],
                },
            },
            system_version: { number: 1 },
        });
        // each node is a styled block with its label + a type chip
        const blocks = host.querySelectorAll('.ai-card-node-block');
        expect(blocks.length).toBe(2);
        expect(blocks[0].textContent ?? '').toContain('Node A');
        expect(blocks[0].textContent ?? '').toContain('SomeClass');
        expect(blocks[0].querySelector('.MuiChip-colorPrimary')).toBeTruthy();
        // the section header is a native toggle button with aria-expanded
        const toggle = host.querySelector('.ai-card-section-toggle') as HTMLButtonElement;
        expect(toggle).toBeTruthy();
        expect(toggle.tagName).toBe('BUTTON'); // keyboard-activatable by the browser
        expect(toggle.getAttribute('aria-expanded')).toBe('false'); // collapsed by default
        // clicking expands / collapses
        await act(async () => { toggle.click(); });
        await act(async () => {});
        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        await act(async () => { toggle.click(); });
        await act(async () => {});
        expect(toggle.getAttribute('aria-expanded')).toBe('false');
    });
});
