import ChecklistsPage from '../../../pages/ChecklistsPage';

/** Guided Checklists: thin wrapper around the shared checklist page in the
 *  assessment presentation. Every checklist feature lives in the shared page. */
export default function AssessmentChecklists() {
    return <ChecklistsPage presentation="assessment" />;
}
