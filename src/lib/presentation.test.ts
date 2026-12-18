// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    UI_INTERFACE_KEY,
    UI_MODE_KEY,
    UI_PROFILE_KEY,
    applyInterfaceAttributes,
    assessmentModeKey,
    defaultInterfaceId,
    hasStoredInterfacePreference,
    interfaceAssessmentShell,
    interfaceComplianceFlow,
    normalizeInterfaceId,
    persistInterfaceId,
    readStoredInterfaceId,
    resolveInterfaceId,
} from './presentation';
import { getDefaultInterfaceRegistry } from '../core/interfaces/registry';

const registry = getDefaultInterfaceRegistry();

beforeEach(() => {
    window.localStorage.clear();
    vi.unstubAllEnvs();
});

afterEach(() => {
    vi.unstubAllEnvs();
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-ui-profile');
    document.documentElement.removeAttribute('data-assessment-mode');
    document.documentElement.removeAttribute('data-ui-interface');
    document.documentElement.removeAttribute('data-ui-mode');
});

describe('auto-discovered interface registry', () => {
    it('discovers classic and guided in deterministic order', () => {
        expect(registry.list().map((i) => i.id)).toEqual(['classic', 'guided']);
        expect(registry.list().map((i) => i.name)).toEqual(['Classic', 'Guided']);
    });
});

describe('deployment default resolution', () => {
    it('defaults to classic when placeholders are unreplaced or unset', () => {
        vi.stubEnv('VITE_UI_INTERFACE', 'APP_UI_INTERFACE');
        vi.stubEnv('VITE_UI_PROFILE', 'APP_UI_PROFILE');
        vi.stubEnv('VITE_ASSESSMENT_MODE', 'APP_ASSESSMENT_MODE');
        expect(defaultInterfaceId(registry)).toBe('classic');
        expect(resolveInterfaceId(registry)).toBe('classic');
    });

    it('uses VITE_UI_INTERFACE when it names a registered interface', () => {
        vi.stubEnv('VITE_UI_INTERFACE', 'guided');
        expect(defaultInterfaceId(registry)).toBe('guided');
        expect(resolveInterfaceId(registry, 'p1')).toBe('guided');
    });

    it('falls back to legacy env signals when VITE_UI_INTERFACE is unset/invalid', () => {
        vi.stubEnv('VITE_UI_INTERFACE', '');
        for (const [profile, workflow] of [
            ['assessment', ''],
            ['pilot', ''],
            ['guided', ''],
            ['', 'compliance'],
            ['', 'guided'],
        ]) {
            vi.stubEnv('VITE_UI_PROFILE', profile);
            vi.stubEnv('VITE_ASSESSMENT_MODE', workflow);
            expect(defaultInterfaceId(registry), `${profile}/${workflow}`).toBe('guided');
        }
        vi.stubEnv('VITE_UI_PROFILE', 'app');
        vi.stubEnv('VITE_ASSESSMENT_MODE', 'runner');
        expect(defaultInterfaceId(registry)).toBe('classic');
    });

    it('ignores an unknown VITE_UI_INTERFACE value and falls back safely', () => {
        vi.stubEnv('VITE_UI_INTERFACE', 'does-not-exist');
        expect(defaultInterfaceId(registry)).toBe('classic');
    });
});

describe('per-user interface persistence', () => {
    it('stores and resolves the selected interface id', () => {
        expect(readStoredInterfaceId(registry)).toBeNull();
        persistInterfaceId('guided');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('guided');
        expect(readStoredInterfaceId(registry)).toBe('guided');
        expect(hasStoredInterfacePreference()).toBe(true);
        expect(resolveInterfaceId(registry, 'any-project')).toBe('guided');
        persistInterfaceId('classic');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('classic');
        expect(resolveInterfaceId(registry, 'any-project')).toBe('classic');
    });

    it('accepts legacy vocabulary in the stored interface key', () => {
        window.localStorage.setItem(UI_INTERFACE_KEY, 'assessment');
        expect(readStoredInterfaceId(registry)).toBe('guided');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('guided');
        expect(normalizeInterfaceId('classic', registry)).toBe('classic');
        expect(normalizeInterfaceId('guided', registry)).toBe('guided');
        expect(normalizeInterfaceId('assessment', registry)).toBe('guided');
        expect(normalizeInterfaceId('nonsense', registry)).toBeNull();
    });

    it('ignores corrupted values and falls back to the deployment default', () => {
        window.localStorage.setItem(UI_INTERFACE_KEY, 'nonsense');
        expect(readStoredInterfaceId(registry)).toBeNull();
        expect(resolveInterfaceId(registry)).toBe('classic');
    });

    it('a stored interface id no longer registered falls back to the default', () => {
        window.localStorage.setItem(UI_INTERFACE_KEY, 'removed-experiment');
        vi.stubEnv('VITE_UI_INTERFACE', 'guided');
        expect(resolveInterfaceId(registry)).toBe('guided');
    });
});

describe('legacy preference migration', () => {
    it('migrates aisc.uiMode.v1 to aisc.uiInterface.v1', () => {
        window.localStorage.setItem(UI_MODE_KEY, 'guided');
        expect(resolveInterfaceId(registry, 'p1')).toBe('guided');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('guided');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBeNull();
    });

    it('migrates legacy guided look keys (assessment/pilot) to guided', () => {
        window.localStorage.setItem(UI_PROFILE_KEY, 'assessment');
        expect(resolveInterfaceId(registry, 'p1')).toBe('guided');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('guided');
        expect(window.localStorage.getItem(UI_PROFILE_KEY)).toBeNull();

        window.localStorage.clear();
        window.localStorage.setItem(UI_PROFILE_KEY, 'pilot');
        expect(resolveInterfaceId(registry)).toBe('guided');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('guided');
    });

    it('migrates a legacy per-project compliance workflow key to guided', () => {
        window.localStorage.setItem(assessmentModeKey('p1'), 'compliance');
        // Another project has no legacy signal yet: default classic, nothing migrated.
        expect(resolveInterfaceId(registry, 'p2')).toBe('classic');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBeNull();
        // The project with the legacy key migrates once.
        expect(resolveInterfaceId(registry, 'p1')).toBe('guided');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('guided');
        expect(window.localStorage.getItem(assessmentModeKey('p1'))).toBeNull();
    });

    it('checks the project-less legacy workflow key too', () => {
        window.localStorage.setItem(assessmentModeKey(null), 'compliance');
        expect(resolveInterfaceId(registry, 'p9')).toBe('guided');
        expect(window.localStorage.getItem(assessmentModeKey(null))).toBeNull();
    });

    it('guided wins when the legacy signals disagree, and classic migrates to classic', () => {
        window.localStorage.setItem(UI_PROFILE_KEY, 'app');
        window.localStorage.setItem(assessmentModeKey('p1'), 'compliance');
        expect(resolveInterfaceId(registry, 'p1')).toBe('guided');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('guided');

        window.localStorage.clear();
        window.localStorage.setItem(UI_PROFILE_KEY, 'app');
        window.localStorage.setItem(assessmentModeKey('p1'), 'runner');
        expect(resolveInterfaceId(registry, 'p1')).toBe('classic');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('classic');
    });

    it('the stored interface preference beats legacy keys', () => {
        window.localStorage.setItem(UI_INTERFACE_KEY, 'classic');
        window.localStorage.setItem(UI_PROFILE_KEY, 'assessment');
        window.localStorage.setItem(assessmentModeKey('p1'), 'compliance');
        expect(resolveInterfaceId(registry, 'p1')).toBe('classic');
        expect(window.localStorage.getItem(UI_INTERFACE_KEY)).toBe('classic');
    });
});

describe('derived facade and html mirroring', () => {
    it('derives assessmentShell/complianceFlow from the descriptor look', () => {
        const classic = registry.get('classic')!;
        const guided = registry.get('guided')!;
        expect(guided.look.profile).toBe('assessment');
        expect(guided.look.assessmentMode).toBe('compliance');
        expect(classic.look.profile).toBe('app');
        expect(classic.look.assessmentMode).toBe('runner');
        expect(interfaceAssessmentShell(guided)).toBe(true);
        expect(interfaceComplianceFlow(guided)).toBe(true);
        expect(interfaceAssessmentShell(classic)).toBe(false);
        expect(interfaceComplianceFlow(classic)).toBe(false);
    });

    it('mirrors profile, assessment mode, interface and legacy mode onto <html>', () => {
        applyInterfaceAttributes(registry.get('guided')!);
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
        expect(document.documentElement.getAttribute('data-ui-interface')).toBe('guided');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('guided');
        applyInterfaceAttributes(registry.get('classic')!);
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('app');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
        expect(document.documentElement.getAttribute('data-ui-interface')).toBe('classic');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('classic');
    });
});
