/**
 * Compatibility re-export of the interface selection/resolver module.
 * New code should import from `../core/interfaces/selection` (and `useInterface`).
 */
export {
    UI_INTERFACE_KEY,
    UI_MODE_KEY,
    UI_PROFILE_KEY,
    assessmentModeKey,
    applyInterfaceAttributes,
    defaultInterface,
    defaultInterfaceId,
    hasStoredInterfacePreference,
    interfaceAssessmentShell,
    interfaceComplianceFlow,
    normalizeInterfaceId,
    persistInterfaceId,
    readStoredInterfaceId,
    resolveInterfaceId,
} from '../core/interfaces/selection';
