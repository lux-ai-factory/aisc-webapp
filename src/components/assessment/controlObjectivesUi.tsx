/**
 * Shared presentation helpers for the assessment-look control-objectives pages.
 * Plain semantic HTML + assessment-qual-* / assessment-co-* classes only; no
 * app-profile components or MUI, so the standard look stays untouched.
 */
import { NavLink } from 'react-router-dom';
import type { ObjectiveCatalogueItem } from '../../lib/qualification';

export const CONTROL_OBJECTIVES_NAV = [
    { key: 'assessments', label: 'Assessments', path: '' },
    { key: 'catalogue', label: 'Objective catalogue', path: '/catalogue' },
    { key: 'sets', label: 'Custom objective sets', path: '/sets' },
    { key: 'profiles', label: 'Objective profiles', path: '/profiles' },
] as const;

/** The left sidenav shared by the four assessment control-objectives pages. */
export function ControlObjectivesSidenav({ base }: { base: string }) {
    return (
        <nav
            className="assessment-section-nav assessment-qual-nav assessment-co-nav"
            aria-label="Control objectives"
        >
            <span className="assessment-qual-nav-title">Control objectives</span>
            {CONTROL_OBJECTIVES_NAV.map((item) => (
                <NavLink
                    key={item.key}
                    to={`${base}${item.path}`}
                    end={item.key === 'assessments'}
                    className={({ isActive }) => (isActive ? 'is-active' : undefined)}
                >
                    {item.label}
                </NavLink>
            ))}
        </nav>
    );
}

export type RiskBandTone = 'low' | 'medium' | 'high' | 'critical' | 'unrated';

/** Impact x likelihood, banded Low 1-4 / Medium 5-9 / High 10-16 / Critical 17-25. */
export function riskBand(
    impact: number | null | undefined,
    likelihood: number | null | undefined,
): { rating: number; label: string; tone: RiskBandTone } {
    if (impact == null || likelihood == null) {
        return { rating: 0, label: 'Not rated', tone: 'unrated' };
    }
    const rating = impact * likelihood;
    if (rating <= 4) return { rating, label: 'Low', tone: 'low' };
    if (rating <= 9) return { rating, label: 'Medium', tone: 'medium' };
    if (rating <= 16) return { rating, label: 'High', tone: 'high' };
    return { rating, label: 'Critical', tone: 'critical' };
}

/** Group rows by their macro requirement, keeping the catalogue's order. */
export function groupByMacro<T extends { macro_requirement: string }>(
    items: T[],
): { macro: string; items: T[] }[] {
    const groups: { macro: string; items: T[] }[] = [];
    const byMacro = new Map<string, T[]>();
    for (const item of items) {
        const macro = (item.macro_requirement || '').trim() || 'Uncategorised';
        let bucket = byMacro.get(macro);
        if (!bucket) {
            bucket = [];
            byMacro.set(macro, bucket);
            groups.push({ macro, items: bucket });
        }
        bucket.push(item);
    }
    return groups;
}

export function objectiveDisplayName(item: ObjectiveCatalogueItem): string {
    return item.sub_requirement_label || item.text || item.id;
}

export function errorText(error: unknown, fallback: string): string {
    return error instanceof Error && error.message ? error.message : fallback;
}

/** The short code shown beside a macro requirement (`REQ1 ...` -> `REQ1`). */
export function macroCode(macro: string): string {
    return (macro.trim().split(/\s+/)[0] ?? '').toUpperCase();
}
