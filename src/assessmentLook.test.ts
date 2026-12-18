// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// A light guard on the assessment-look CSS: the launcher values we matched and the fact that the
// shared control skin is scoped to `.assessment-shell` / the `data-ui-profile="assessment"` attribute,
// so the standard (app) profile is untouched.

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, 'index.css'), 'utf8');

describe('assessment-look CSS', () => {
    it('carries the launcher tokens', () => {
        for (const token of [
            '--primary: #000fdf',
            '--heading: #000079',
            '--accent: #ff007e',
            '--bg: #f2f3fd',
            '--border: #cccff9',
            '--radius: 0px',
        ]) {
            expect(css).toContain(token);
        }
    });

    it('scopes the shared control skin to the assessment shell/profile (not the app)', () => {
        expect(css).toContain('.assessment-shell .MuiButton-root');
        expect(css).toContain('.assessment-shell .MuiInputLabel-root');
        expect(css).toContain('html[data-ui-profile="assessment"] body');
        expect(css).toContain('html[data-ui-profile="assessment"] .MuiDialog-paper');
    });

    it('keeps the launcher document/root styles and stacking scoped away from the app profile', () => {
        expect(css).toMatch(
            /html\[data-ui-profile="assessment"\] body \{[^}]*position: relative;[^}]*min-height: 100vh;/s,
        );
        expect(css).toContain('html[data-ui-profile="assessment"] body::after');
        expect(css).toContain('html[data-ui-profile="assessment"] #root');
        expect(css).not.toContain('\nbody {\n  position: relative;');
        expect(css).not.toMatch(/^body::after\s*\{/m);
        expect(css).not.toMatch(/^#root\s*\{/m);
        // Classic .brand-steps keeps its original wrapping behaviour at narrow widths.
        expect(css).not.toMatch(/@media \(max-width: 820px\) \{\s*\.brand-steps/s);
    });

    it('uses the launcher typography sizes', () => {
        // buttons: mono 14px, .1em
        expect(css).toMatch(/\.assessment-shell \.MuiButton-root \{[^}]*font-size: 14px;[^}]*letter-spacing: 0\.1em;/s);
        // labels: mono 10.5px, .1em
        expect(css).toMatch(/\.assessment-shell \.MuiInputLabel-root,[^}]*font-size: 10\.5px;[^}]*letter-spacing: 0\.1em;/s);
        // landing step heading: 26.4px
        expect(css).toMatch(/\.assessment-step h3 \{[^}]*font-size: 26\.4px;/s);
    });

    it('keeps rendered fieldset legends inline so the first field stays full-width', () => {
        // A browser-rendered legend floats like a full row; the first field
        // below it would be squeezed to width 0 at the right edge.
        expect(css).toMatch(
            /\.assessment-qual-repeat legend \{[^}]*float: none;[^}]*width: auto;/s,
        );
        expect(css).toMatch(
            /\.assessment-qual-save-choice legend \{[^}]*float: none;[^}]*width: auto;/s,
        );
    });
});
