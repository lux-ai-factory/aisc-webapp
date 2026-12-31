/**
 * Classic/shared entry point for Components settings.
 *
 * The one implementation lives in `ComponentsSettings`; this wrapper keeps the
 * historical `AISystemSettings` import path (and its presentation/refresh props)
 * for the classic Settings page and existing callers/tests.
 */
import ComponentsSettings, { type ComponentsSettingsProps } from './ComponentsSettings';
import './ComponentsSettings.css';

export { DataShapeFeaturesEditor } from './ComponentEditorDialog';
export type { FeatureDraft } from './ComponentEditorDialog';

export default function AISystemSettings(props: ComponentsSettingsProps = {}) {
    return <ComponentsSettings {...props} />;
}
