import { describe, it, expect, vi, afterEach } from 'vitest';
import { keycloakAccountUrl } from './keycloakAccount';

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('keycloakAccountUrl', () => {
    it('builds the realm account-console URL from VITE_KEYCLOAK_URL / VITE_KEYCLOAK_REALM', () => {
        vi.stubEnv('VITE_KEYCLOAK_URL', 'http://localhost:8080/auth/');
        vi.stubEnv('VITE_KEYCLOAK_REALM', 'aisc');
        expect(keycloakAccountUrl()).toBe('http://localhost:8080/auth/realms/aisc/account/');
    });

    it('defaults the realm to aisc', () => {
        vi.stubEnv('VITE_KEYCLOAK_URL', 'https://auth.example.test/auth');
        vi.stubEnv('VITE_KEYCLOAK_REALM', '');
        expect(keycloakAccountUrl()).toBe('https://auth.example.test/auth/realms/aisc/account/');
    });

    it('returns an empty string when the URL is missing or an unreplaced placeholder', () => {
        vi.stubEnv('VITE_KEYCLOAK_URL', '');
        expect(keycloakAccountUrl()).toBe('');
        vi.stubEnv('VITE_KEYCLOAK_URL', 'APP_KEYCLOAK_URL');
        expect(keycloakAccountUrl()).toBe('');
    });
});
