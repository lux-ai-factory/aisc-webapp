/**
 * The Keycloak account-console URL from the existing runtime keycloak config.
 *
 * `VITE_KEYCLOAK_URL` is the Keycloak base URL (e.g. `http://localhost:8080/auth`)
 * and `VITE_KEYCLOAK_REALM` the realm (default `aisc`). Keycloak serves the account
 * console at `<url>/realms/<realm>/account/`; an unreplaced `APP_*` placeholder or
 * missing URL yields an empty string.
 */
export function keycloakAccountUrl(): string {
    const url = String(import.meta.env.VITE_KEYCLOAK_URL ?? '')
        .trim()
        .replace(/\/+$/, '');
    const realm = String(import.meta.env.VITE_KEYCLOAK_REALM ?? '').trim() || 'aisc';
    if (!url || /^APP_/.test(url)) return '';
    return `${url}/realms/${encodeURIComponent(realm)}/account/`;
}
