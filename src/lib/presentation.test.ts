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
    assessmentShell,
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

    it('defaults to app / runner when the env placeholders are unreplaced', () => {
        vi.stubEnv('VITE_UI_PROFILE', 'APP_UI_PROFILE');
        vi.stubEnv('VITE_ASSESSMENT_MODE', 'APP_ASSESSMENT_MODE');
        expect(defaultUiProfile()).toBe('app');
        expect(defaultAssessmentMode()).toBe('runner');
    });

    it('honours the injected runtime env values', () => {
        vi.stubEnv('VITE_UI_PROFILE', 'assessment');
        vi.stubEnv('VITE_ASSESSMENT_MODE', 'compliance');
        expect(defaultUiProfile()).toBe('assessment');
        expect(defaultAssessmentMode()).toBe('compliance');
    });

    it('treats an unknown value as the safe default', () => {
        vi.stubEnv('VITE_UI_PROFILE', 'something');
        vi.stubEnv('VITE_ASSESSMENT_MODE', '');
        expect(defaultUiProfile()).toBe('app');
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
        persistUiProfile('assessment');
        expect(window.localStorage.getItem(UI_PROFILE_KEY)).toBe('assessment');
        expect(readStoredUiProfile()).toBe('assessment');
        expect(resolveUiProfile()).toBe('assessment');
    });

    it('falls back to the default when nothing is stored', () => {
        vi.stubEnv('VITE_UI_PROFILE', 'assessment');
        expect(resolveUiProfile()).toBe('assessment');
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
        expect(resolveUiProfile()).toBe('app');
    });

    it('migrates a legacy stored look value (pilot/current) to app/assessment', () => {
        window.localStorage.setItem(UI_PROFILE_KEY, 'pilot');
        expect(readStoredUiProfile()).toBe('assessment');
        // it also rewrites the stored value in the current vocabulary
        expect(window.localStorage.getItem(UI_PROFILE_KEY)).toBe('assessment');

        window.localStorage.setItem(UI_PROFILE_KEY, 'current');
        expect(readStoredUiProfile()).toBe('app');
        expect(window.localStorage.getItem(UI_PROFILE_KEY)).toBe('app');
    });

    it('exposes the derived booleans', () => {
        expect(assessmentShell('assessment')).toBe(true);
        expect(assessmentShell('app')).toBe(false);
        expect(complianceFlow('compliance')).toBe(true);
        expect(complianceFlow('runner')).toBe(false);
    });

    it('mirrors the values onto <html>', () => {
        applyUiModeAttributes('assessment', 'compliance');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('assessment');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('compliance');
        applyUiModeAttributes('app', 'runner');
        expect(document.documentElement.getAttribute('data-ui-profile')).toBe('app');
        expect(document.documentElement.getAttribute('data-assessment-mode')).toBe('runner');
    });
});
