// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    UI_PROFILE_KEY,
    applyUiModeAttributes,
    assessmentModeKey,
    complianceFlow,
    defaultAssessmentMode,
    defaultUiProfile,
    persistAssessmentMode,
    persistUiProfile,
    pilotShell,
    readStoredAssessmentMode,
    readStoredUiProfile,
    resolveAssessmentMode,
    resolveUiProfile,
} from './presentation';

describe('presentation defaults', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        window.localStorage.clear();
    });

    it('defaults to current / runner when the env placeholders are unreplaced', () => {
        vi.stubEnv('VITE_UI_PROFILE', 'APP_UI_PROFILE');
        vi.stubEnv('VITE_ASSESSMENT_MODE', 'APP_ASSESSMENT_MODE');
        expect(defaultUiProfile()).toBe('current');
        expect(defaultAssessmentMode()).toBe('runner');
    });

    it('honours the injected runtime env values', () => {
        vi.stubEnv('VITE_UI_PROFILE', 'pilot');
        vi.stubEnv('VITE_ASSESSMENT_MODE', 'compliance');
        expect(defaultUiProfile()).toBe('pilot');
        expect(defaultAssessmentMode()).toBe('compliance');
    });

    it('treats an unknown value as the safe default', () => {
        vi.stubEnv('VITE_UI_PROFILE', 'something');
        vi.stubEnv('VITE_ASSESSMENT_MODE', '');
        expect(defaultUiProfile()).toBe('current');
        expect(defaultAssessmentMode()).toBe('runner');
    });
});

describe('presentation persistence', () => {
    beforeEach(() => {
        window.localStorage.clear();
        vi.unstubAllEnvs();
    });

    it('persists and resolves the per-user look', () => {
        expect(readStoredUiProfile()).toBeNull();
        persistUiProfile('pilot');
        expect(window.localStorage.getItem(UI_PROFILE_KEY)).toBe('pilot');
        expect(readStoredUiProfile()).toBe('pilot');
        expect(resolveUiProfile()).toBe('pilot');
    });

    it('falls back to the default when nothing is stored', () => {
        vi.stubEnv('VITE_UI_PROFILE', 'pilot');
        expect(resolveUiProfile()).toBe('pilot');
    });

    it('keys the workflow per project and falls back to a project-less key', () => {
        expect(assessmentModeKey('p1')).toBe('aisc.assessmentMode.v1.p1');
        expect(assessmentModeKey(null)).toBe('aisc.assessmentMode.v1');

        persistAssessmentMode('compliance', 'p1');
        expect(readStoredAssessmentMode('p1')).toBe('compliance');
        // a different project is unaffected
        expect(readStoredAssessmentMode('p2')).toBeNull();
        expect(resolveAssessmentMode('p2')).toBe('runner');
        expect(resolveAssessmentMode('p1')).toBe('compliance');
    });

    it('ignores a corrupted stored value', () => {
        window.localStorage.setItem(UI_PROFILE_KEY, 'nonsense');
        expect(readStoredUiProfile()).toBeNull();
        expect(resolveUiProfile()).toBe('current');
    });

    it('exposes the derived booleans', () => {
        expect(pilotShell('pilot')).toBe(true);
        expect(pilotShell('current')).toBe(false);
        expect(complianceFlow('compliance')).toBe(true);
        expect(complianceFlow('runner')).toBe(false);
    });

    it('mirrors the values onto <html>', () => {
        applyUiModeAttributes('pilot', 'compliance');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('pilot');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
        applyUiModeAttributes('current', 'runner');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('current');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
    });
});
