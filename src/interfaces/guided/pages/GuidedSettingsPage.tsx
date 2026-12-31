import SettingsPage from "../../../pages/Settings";
import GuidedComponentsPage from "./GuidedComponentsPage";

/** Guided project settings (assessment presentation, guided components view). */
export default function GuidedSettingsPage() {
    return (
        <SettingsPage
            presentation="assessment"
            componentsView={<GuidedComponentsPage />}
            hiddenTabs={['assistant-models']}
        />
    );
}
