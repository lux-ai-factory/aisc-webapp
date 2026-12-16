/**
 * AssessmentPage — the assessment-look styling scope for the assessment-flow pages.
 *
 * In `uiProfile=assessment` it wraps the page in `.assessment-page`, which the shared assessment CSS in
 * `index.css` targets (square corners, hairline borders, mono uppercase labels, assessment
 * buttons/tables/cards/forms). In `uiProfile=app` it renders its children unchanged (a fragment), so the
 * standard profile is untouched. Presentation only — no logic, fields, validation or API change.
 */
import type { ReactNode } from 'react';
import { useUiMode } from '../context/UiModeContext';

export default function AssessmentPage({ children }: { children: ReactNode }) {
    const { assessmentShell } = useUiMode();
    if (!assessmentShell) return <>{children}</>;
    return <div className="assessment-page">{children}</div>;
}
