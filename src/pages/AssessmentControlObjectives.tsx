/**
 * Step 2 — control objectives, assessment look.
 *
 * One frame (header + left sidenav) with four URL subroutes:
 *   /control-objectives            Assessments (the workbench)
 *   /control-objectives/catalogue  Objective catalogue
 *   /control-objectives/sets       Custom objective sets
 *   /control-objectives/profiles   Objective profiles
 *
 * In the standard `app` profile all four routes render the existing
 * ControlObjectivesPage unchanged (presentation switch only; the route table is
 * shared, I4).
 */
import type { ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { useUiMode } from '../context/UiModeContext';
import ControlObjectivesPage from './ControlObjectivesPage';
import AssessmentControlAssessments from '../components/assessment/AssessmentControlAssessments';
import AssessmentObjectiveCatalogue from '../components/assessment/AssessmentObjectiveCatalogue';
import AssessmentObjectiveSets from '../components/assessment/AssessmentObjectiveSets';
import AssessmentObjectiveProfiles from '../components/assessment/AssessmentObjectiveProfiles';
import { ControlObjectivesSidenav } from '../components/assessment/controlObjectivesUi';

function Frame({ sub, children }: { sub: string; children: ReactNode }) {
    const { assessmentShell } = useUiMode();
    const { project_name } = useParams<{ project_name: string }>();
    if (!assessmentShell) return <ControlObjectivesPage />;
    const base = `/projects/${project_name ?? ''}/control-objectives`;
    return (
        <div className="assessment-qual-page assessment-co-page">
            <div className="assessment-qual-top">
                <div>
                    <span className="assessment-qual-kicker">
                        Step 2 · Control objectives
                    </span>
                    <h2 className="assessment-qual-title">Control objectives</h2>
                    <p className="assessment-qual-sub">{sub}</p>
                </div>
            </div>
            <div className="assessment-qual-layout">
                <ControlObjectivesSidenav base={base} />
                <div className="assessment-qual-main assessment-co-main">{children}</div>
            </div>
        </div>
    );
}

export function AssessmentControlObjectivesAssessments() {
    return (
        <Frame sub="Rate the risks of the saved AI card and link the control objectives that mitigate them.">
            <AssessmentControlAssessments />
        </Frame>
    );
}

export function AssessmentObjectiveCataloguePage() {
    return (
        <Frame sub="Browse the requirements and add your project's own objectives.">
            <AssessmentObjectiveCatalogue />
        </Frame>
    );
}

export function AssessmentObjectiveSetsPage() {
    return (
        <Frame sub="Write custom objectives, publish numbered versions and apply them to the project.">
            <AssessmentObjectiveSets />
        </Frame>
    );
}

export function AssessmentObjectiveProfilesPage() {
    return (
        <Frame sub="Choose the objectives this project's assessment works with.">
            <AssessmentObjectiveProfiles />
        </Frame>
    );
}
