/**
 * Guided — the assessment/launcher look and compliance workflow.
 *
 * Owns its AssessmentShell chrome, its guided route pages (report composer,
 * Step 2 control objectives, checklists) and the embedded runner routes
 * (shared runner pages rendered inside its embedded LeftBar workspace).
 */
import { defineInterface } from "../../core/interfaces/defineInterface";
import AssessmentPage from "../../components/AssessmentPage";
import AssessmentShell from "./shell/AssessmentShell";
import GuidedReportPage from "./pages/GuidedReportPage";
import GuidedGlobalHome from "./pages/GuidedGlobalHome";
import GuidedProjectHome from "./pages/GuidedProjectHome";
import GuidedEvidenceHub from "./pages/GuidedEvidenceHub";
import GuidedLogsPage from "./pages/GuidedLogsPage";
import GuidedQualificationPage from "./pages/GuidedQualificationPage";
import GuidedSettingsPage from "./pages/GuidedSettingsPage";
import GuidedRiskRegisterPage from "./pages/GuidedRiskRegisterPage";
import AssessmentChecklists from "./pages/AssessmentChecklists";
import {
    AssessmentControlObjectivesAssessments,
    AssessmentObjectiveCataloguePage,
    AssessmentObjectiveProfilesPage,
    AssessmentObjectiveSetsPage,
} from "./pages/AssessmentControlObjectives";

export default defineInterface({
    id: "guided",
    name: "Guided",
    description: "The assessment landing, four-step plan and assessment look.",
    order: 2,
    look: { profile: "assessment", assessmentMode: "compliance" },
    shell: AssessmentShell,
    pageScope: AssessmentPage,
    pages: {
        home: GuidedGlobalHome,
        "project-overview": GuidedProjectHome,
        "project-evidence": GuidedEvidenceHub,
        "project-logs": GuidedLogsPage,
        "project-qualification": GuidedQualificationPage,
        "project-settings": GuidedSettingsPage,
        "project-risks": GuidedRiskRegisterPage,
        "project-report": GuidedReportPage,
        "project-checklists": AssessmentChecklists,
        "project-checklist-detail": AssessmentChecklists,
        "project-control-objectives": AssessmentControlObjectivesAssessments,
        "project-control-objectives-catalogue": AssessmentObjectiveCataloguePage,
        "project-control-objectives-sets": AssessmentObjectiveSetsPage,
        "project-control-objectives-profiles": AssessmentObjectiveProfilesPage,
    },
    // Shared runner pages rendered inside the assessment shell's embedded workspace.
    embeddedRoutes: [
        "project-evaluations-overview",
        "project-start-eval",
        "project-settings",
        "project-plugins",
        "project-plugin-config",
        "project-plugin-start-evaluation",
        "project-plugin-evaluations",
        "project-plugin-evaluation",
        "project-plugin-evaluation-tasks",
        "project-tasks",
        "project-sandbox",
        "project-dashboard",
    ],
});
