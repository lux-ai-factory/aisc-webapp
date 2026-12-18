// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    UI_MODE_KEY,
    UI_PROFILE_KEY,
    assessmentModeForMode,
    assessmentModeKey,
    assessmentShell,
    applyUiModeAttributes,
    complianceFlow,
    defaultUiMode,
    isUiMode,
    persistUiMode,
    readStoredUiMode,
    resolveUiMode,
    uiProfileForMode,
} from './presentation';

beforeEach(() => {
    window.localStorage.clear();
    vi.unstubAllEnvs();
});

afterEach(() => {
    vi.unstubAllEnvs();
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-ui-profile');
    document.documentElement.removeAttribute('data-assessment-mode');
    document.documentElement.removeAttribute('data-ui-mode');
});

describe('single mode defaults', () => {
    it('defaults to classic when placeholders are unreplaced or unset', () => {
        vi.stubEnv('VITE_UI_PROFILE', 'APP_UI_PROFILE');
        vi.stubEnv('VITE_ASSESSMENT_MODE', 'APP_ASSESSMENT_MODE');
        expect(defaultUiMode()).toBe('classic');
        expect(resolveUiMode()).toBe('classic');
    });

    it('treats a guided env signal from either old variable as guided', () => {
        for (const [profile, workflow] of [
            ['assessment', ''],
            ['pilot', ''],
            ['guided', ''],
            ['', 'compliance'],
            ['', 'guided'],
        ]) {
            vi.stubEnv('VITE_UI_PROFILE', profile);
            vi.stubEnv('VITE_ASSESSMENT_MODE', workflow);
            expect(defaultUiMode(), `${profile}/${workflow}`).toBe('guided');
        }
    });

    it('keeps classic when env says app/runner', () => {
        vi.stubEnv('VITE_UI_PROFILE', 'app');
        vi.stubEnv('VITE_ASSESSMENT_MODE', 'runner');
        expect(defaultUiMode()).toBe('classic');
    });
});

describe('single mode persistence', () => {
    it('stores and resolves the single per-user preference', () => {
        expect(readStoredUiMode()).toBeNull();
        persistUiMode('guided');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('guided');
        expect(readStoredUiMode()).toBe('guided');
        expect(resolveUiMode('any-project')).toBe('guided');
        persistUiMode('classic');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('classic');
        expect(resolveUiMode('any-project')).toBe('classic');
    });

    it('ignores corrupted values in the new key', () => {
        window.localStorage.setItem(UI_MODE_KEY, 'nonsense');
        expect(readStoredUiMode()).toBeNull();
        expect(resolveUiMode()).toBe('classic');
    });

    it('accepts legacy vocabulary stored in the new key', () => {
        window.localStorage.setItem(UI_MODE_KEY, 'assessment');
        expect(readStoredUiMode()).toBe('guided');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('guided');
        expect(isUiMode('classic')).toBe(true);
        expect(isUiMode('guided')).toBe(true);
        expect(isUiMode('assessment')).toBe(false);
    });
});

describe('legacy two-toggle migration', () => {
    it('migrates legacy guided look keys (assessment/pilot) to guided', () => {
        window.localStorage.setItem(UI_PROFILE_KEY, 'assessment');
        expect(resolveUiMode('p1')).toBe('guided');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('guided');
        expect(window.localStorage.getItem(UI_PROFILE_KEY)).toBeNull();

        window.localStorage.clear();
        window.localStorage.setItem(UI_PROFILE_KEY, 'pilot');
        expect(resolveUiMode()).toBe('guided');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('guided');
    });

    it('migrates a legacy per-project compliance workflow key to guided', () => {
        window.localStorage.setItem(assessmentModeKey('p1'), 'compliance');
        // Another project has no legacy signal yet: default classic, nothing migrated.
        expect(resolveUiMode('p2')).toBe('classic');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBeNull();
        // The project with the legacy key migrates once.
        expect(resolveUiMode('p1')).toBe('guided');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('guided');
        expect(window.localStorage.getItem(assessmentModeKey('p1'))).toBeNull();
    });

    it('checks the project-less legacy workflow key too', () => {
        window.localStorage.setItem(assessmentModeKey(null), 'compliance');
        expect(resolveUiMode('p9')).toBe('guided');
        expect(window.localStorage.getItem(assessmentModeKey(null))).toBeNull();
    });

    it('guided wins when the two legacy toggles disagree', () => {
        window.localStorage.setItem(UI_PROFILE_KEY, 'app');
        window.localStorage.setItem(assessmentModeKey('p1'), 'compliance');
        expect(resolveUiMode('p1')).toBe('guided');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('guided');
    });

    it('migrates legacy classic values to classic', () => {
        window.localStorage.setItem(UI_PROFILE_KEY, 'app');
        window.localStorage.setItem(assessmentModeKey('p1'), 'runner');
        expect(resolveUiMode('p1')).toBe('classic');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('classic');
    });

    it('the stored single preference beats legacy keys', () => {
        window.localStorage.setItem(UI_MODE_KEY, 'classic');
        window.localStorage.setItem(UI_PROFILE_KEY, 'assessment');
        window.localStorage.setItem(assessmentModeKey('p1'), 'compliance');
        expect(resolveUiMode('p1')).toBe('classic');
        expect(window.localStorage.getItem(UI_MODE_KEY)).toBe('classic');
    });
});

describe('derived presentation/workflow values and html mirroring', () => {
    it('derives both values from the one mode (never mixed)', () => {
        expect(uiProfileForMode('guided')).toBe('assessment');
        expect(assessmentModeForMode('guided')).toBe('compliance');
        expect(uiProfileForMode('classic')).toBe('app');
        expect(assessmentModeForMode('classic')).toBe('runner');
        expect(assessmentShell(uiProfileForMode('guided'))).toBe(true);
        expect(complianceFlow(assessmentModeForMode('guided'))).toBe(true);
        expect(assessmentShell(uiProfileForMode('classic'))).toBe(false);
        expect(complianceFlow(assessmentModeForMode('classic'))).toBe(false);
    });

    it('mirrors both attributes and the single mode onto <html>', () => {
        applyUiModeAttributes('assessment', 'compliance', 'guided');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('guided');
        applyUiModeAttributes('app', 'runner', 'classic');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('app');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
        expect(document.documentElement.getAttribute('data-ui-mode')).toBe('classic');
    });
});
