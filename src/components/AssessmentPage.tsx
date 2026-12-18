/**
 * AssessmentPage — a pure presentational page-scope wrapper (`.assessment-page`).
 *
 * Owned/used by an interface via `defineInterface({ pageScope: AssessmentPage })`;
 * never reads a global mode. Presentation only — no logic or API change.
 */
import type { ReactNode } from 'react';

export default function AssessmentPage({ children }: { children: ReactNode }) {
    return <div className="assessment-page">{children}</div>;
}
