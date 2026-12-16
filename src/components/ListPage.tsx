/**
 * ListPage — the LIST (pilot) styling scope for the pilot-flow pages.
 *
 * In `uiProfile=pilot` it wraps the page in `.list-page`, which the shared LIST CSS in `index.css`
 * targets (square corners, hairline borders, mono uppercase labels, LIST buttons/tables/cards/forms).
 * In `uiProfile=current` it renders its children unchanged (a fragment), so the current profile is
 * untouched. Presentation only — no logic, fields, validation or API change.
 */
import type { ReactNode } from 'react';
import { useUiMode } from '../context/UiModeContext';

export default function ListPage({ children }: { children: ReactNode }) {
    const { pilotShell } = useUiMode();
    if (!pilotShell) return <>{children}</>;
    return <div className="list-page">{children}</div>;
}
