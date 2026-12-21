# Webapp — first-class Interfaces (agent guide)

## Architecture: thin core + interface folders

The webapp is a **thin core** plus self-contained **interface folders** under `src/interfaces/<id>/`.

- **Core (`src/core/`)** is interface-agnostic:
  - `core/interfaces/` — the typed interface contract (`defineInterface`), auto-discovery registry, user/deployment selection resolver, navigation resolver, and `InterfaceProvider` / `useInterface()`.
  - `core/routes/` — the **one** shared route catalog (`defs.ts` = core route ids, paths, wrappers/auth gating), shared default pages (`registry.tsx`), and route matching (`matcher.ts`).
  - `core/InterfaceNavExtras.tsx` — shared presentational helper for interface-contributed navigation.
  - `core/AppRoot.tsx` — the composition root: renders core routes + the active interface's contributed `routes` through the active interface's `shell`, resolving each page via `pages[routeId] ?? sharedDefaultPage`, and applying the interface's `pageScope` to routes marked `assessmentPage`.
- **Interfaces (`src/interfaces/<id>/`)** own their composition: chrome/shell, navigation/flow, route/page overrides, **extra routes**, **navigation entries**, embedded-vs-direct route presentation, look/CSS and optional `pageScope`. `classic` and `guided` are built-ins using the same mechanism; core never names them.
- **Shared core library** (imported by interfaces and shared pages): `src/api`, `src/auth`, `src/context`, `src/components`, shared `src/pages`, `src/hooks`, `src/lib`, `src/models`, `src/pluginCatalogue`, `src/styles`. Shared runner pages stay shared and are reused by interfaces (e.g. guided mounts them inside its embedded workspace).
- **Auto-discovery**: every `src/interfaces/<id>/index.ts(x)` default-exporting `defineInterface({...})` is picked up via `import.meta.glob` in `core/interfaces/registry.ts`. No central list to edit; Settings and the env default automatically include it.
- **One route table / one app graph (I4)**: paths, params and `ProjectContextWrapper` / `AssessmentPage` gating live in core; interfaces only supply shell/page overrides, extra routes, navigation, look and embedded route ids. Preserve existing route paths/wrappers when extending.
- **Runtime API**: `useInterface()` returns `{ interface, interfaces, defaultInterface, setInterface, isEmbedded(pathname), navigation, projectId, projectName }`. `interface.look.profile` / `interface.look.assessmentMode` are only for look/html attrs, not shared-page branching.

## Interface-contributed routes and navigation

An interface can add its own routes and nav links with **no core edits** — they are declared in its descriptor and appended for the active interface only.

- `routes?: InterfaceExtraRoute[]`: `{ id, name?, path, page?, redirectTo?, projectScoped?, assessmentPage?, monitoring? }` (same metadata/wrapper semantics as core route defs). `id` must be a unique lowercase slug, `path` must start with `/` and be unique across core + interface routes; provide exactly one of `page` or `redirectTo`. `projectScoped` wraps in `ProjectContextWrapper`, `assessmentPage` applies the interface's `pageScope` when defined, `monitoring` follows the admin/Celery flag, `redirectTo` renders `<Navigate>`.
- `navigation?: InterfaceNavEntry[]`: `{ label, group?, to?, projectPath?, icon?, monitoring?, embedded? }`. Provide exactly one of `to` (literal absolute route) or `projectPath` (project-relative -> `/projects/${projectName}/${projectPath}`, resolved from `useInterface().navigation` and skipped outside a project). `group` defaults to `Interface`; `monitoring` follows the admin flag; `embedded` keeps an entry for the embedded workspace only.
- **Shared shells render extras**: classic `LeftBar` merges entries into sidebar groups (custom `group` becomes a new section; embedded workspace shows `embedded: true` entries), and guided `AssessmentShell` renders them in the Manage menu via `core/InterfaceNavExtras`. Custom shells can read `useInterface().navigation` and render themselves. `routeIdForPathname(pathname, descriptor)` and `isEmbedded` include interface-contributed routes (so an interface route can be in `embeddedRoutes`).

## Principle: interfaces compose the backend's state

The webapp is a representation/editor of backend database state. Interfaces **compose views/editors of API state**; they MUST NOT own domain state, create parallel data models, or bypass the backend HTTP API model. Data, validation and permission logic stay in the backend. UI-only preferences (active interface, sidebar collapsed, etc.) stay client-side.

## Backend contract first, webapp view/editor second

For developers/agents vibe-coding a feature, decide **which side owns the change** before writing code:

- **Presentation/flow/navigation only** (layout, wording, a new page that reads existing data, a new interface look/flow, alternate view of existing API state): change an **interface folder** (`src/interfaces/<slug>/`), its descriptor/pages/shell/CSS, and interface-local components. Do **not** change backend models/tables or invent screen-shaped endpoints for presentation.
- **New data, actions, validation or permissions**: design/extend the **stable, UI-agnostic backend contract first** — ORM model + migration + API schema/endpoint + permission/audit using existing backend patterns/invariants (I3, I5, I6, I14). Then add/extend typed webapp client functions/models (`src/lib/*`, `src/api/api.tsx` / existing typed helpers) and compose the views/editors in the interface.
- **Never** invent parallel domain state or storage in the browser, screen-shaped one-off endpoints, or persist domain data in `localStorage`/`sessionStorage`; only UI preferences (active interface, collapsed sidebar, last-picked display version) may be client-side. Interfaces compose backend API state and can be replaced/deleted without losing state; the backend is the single source of truth.
- Prefer extending existing typed API client/lib helpers over raw `fetch` in new code. Shared fetch/data hooks live in `src/hooks` / `src/lib`; typed API helpers/models live in `src/lib` and `src/api`.

**Checklist before coding**

1. Is this presentation/flow/route/nav/wording? → interface folder + descriptor `pages`/`routes`/`navigation`/`shell` + explicit props/overrides. No backend change.
2. Is this new state/action/validation/permission? → backend contract first (model/migration/API/permission/audit), then typed webapp client helper + interface view/editor.
3. Never do both halves as a shortcut around the API; keep UI-only preferences client-side; verify with tests/build.

## Verification and iteration cost (read before running checks)

Measured on this repo (2026-12): **full `npx vitest run` is 75 files / 520 tests ≈ 114 s**
(`transform ~18 s`, `import ~136 s CPU`, `tests ~103 s`, `environment ~78 s`), while a **targeted run
of 2 files / 72 tests is ≈ 25 s**. `npx tsc -b` is ≈ 31 s; `npm run build` (`tsc -b` + Vite) is ≈ 51 s.
A **Docker `aisc-webapp` rebuild used to take ~159 s** because `Dockerfile` does `COPY . .` with no
`.dockerignore` (it copied `node_modules/`, `dist/`, `e2e/`). `.dockerignore` now keeps the build context
small (context load ~3 s); a local end-to-end rebuild after adding it measured ~148 s, dominated by
`npm run build` (~56 s) and image export/unpack (~30 s). Container recreate is ~4 s.

- **Iteration loop:** run targeted tests only, e.g. `npx vitest run src/path/to/Changed.test.tsx` (or
  the small touched-area suite). Avoid `npx vitest run` after every small edit while iterating. Run
  `npx tsc -b` only when types changed or before the checkpoint; use `npx tsc --noEmit` only if you need
  a quick single-project check.
- **Commit / live-verify checkpoint:** run the targeted tests plus any new/updated tests; then
  `npx tsc -b` and `npm run build` **once**. Run the full `npx vitest run` **once before final merge/PR**,
  or when a core/route/interface contract changed — not per tweak.
- **Known unrelated baseline failures:** `src/lib/catalogue.surface.test.ts` and the reference-model test
  in `src/components/plugin/PluginEvaluationForm.test.tsx` fail independently of feature work. Do not
  chase/re-run the full suite repeatedly for them; rely on targeted/new tests as the signal and note the
  baseline in the final status.
- **Docker / live checks:** `.dockerignore` keeps `node_modules`, `dist`, `e2e`, coverage/test artifacts,
  `.git` and `.vscode` out of the build context while keeping `.env*` build placeholders (context load
  ~3 s vs copying everything). Full image rebuild still includes `npm run build` (~56 s) and image
  export/unpack (~30 s), so it takes ~2–2.5 min locally — batch small UI tweaks into one `aisc-webapp`
  rebuild + Playwright pass; only rebuild/recreate when live verification is needed (`docker compose
  --env-file env.development -f docker-compose-infra.development.yml -f docker-compose.development.yml
  build aisc-webapp`, then `up -d --no-deps --force-recreate aisc-webapp`, recreate ~4 s).
- **Playwright:** reuse the existing Keycloak login/session pattern; verify the changed surface, not the
  whole app; clean up temporary components/config/link/SQL state and leave the stack healthy.
- **Keep tests cheap:** if a heavy test file slows targeted runs, add focused unit tests in/matching the
  changed module instead of slow integration-style coverage where a unit test proves the behavior.

See the root [`AGENTS.md`](../../AGENTS.md) and [`docs/DEVELOPER_GUIDE.md`](../../docs/DEVELOPER_GUIDE.md)
for the shared verification tiers.

## How to add a new interface (with a coding agent)

1. Inspect existing interfaces first — `src/interfaces/guided/` is the richest example (shell + page overrides + extra routes/nav + embedded runner routes + `pageScope`).
2. Create `src/interfaces/<slug>/index.tsx` (slug = lowercase `[a-z0-9-]`, folder name should match `id`):

```tsx
import { defineInterface } from "../../core/interfaces/defineInterface";
import MyShell from "./shell/MyShell";
import MyHomePage from "./pages/MyHomePage";
import MyFlowPage from "./pages/MyFlowPage";

export default defineInterface({
    id: "my-interface",
    name: "My interface",
    description: "Short description shown in Settings.",
    order: 10, // lower first; classic=1, guided=2
    look: { profile: "app", assessmentMode: "runner" },
    shell: MyShell, // ({ children }) => chrome wrapping the shared route tree
    pageScope: ({ children }) => <div className="my-page-scope">{children}</div>, // optional; applied to assessmentPage routes
    pages: {
        // logical route ids from src/core/routes/defs.ts -> page components
        home: MyHomePage,
    },
    routes: [
        // extra route(s) contributed by this interface only
        {
            id: "project-my-flow",
            name: "My flow",
            path: "/projects/:project_name/my-flow",
            page: MyFlowPage,
            projectScoped: true,
            assessmentPage: true,
        },
    ],
    navigation: [
        // rendered by shared shells (classic sidebar / guided Manage menu) or custom shell
        { label: "My flow", group: "My interface", projectPath: "my-flow" },
        { label: "Docs", group: "My interface", to: "/docs" },
    ],
    // route ids rendered inside the shell's embedded workspace (omit/[] = all direct)
    embeddedRoutes: [],
});
```

3. Copy/override only what you need from `classic`/`guided` shells and pages; import shared pages (`src/pages/*`), shared hooks/data (`src/hooks`, `src/lib`) directly rather than duplicating them. Keep the interface folder self-contained (shell, interface-only pages/components, CSS); import shared core modules normally.
4. Do **not** edit `MyApp.tsx`/`core/AppRoot.tsx`, `ViewInterfaceSection.tsx`/Settings, `core/interfaces/registry.ts`, or the route catalog to register the interface/routes/nav. If a shared page needs a minor presentation variation, pass an explicit prop from an interface page override/wrapper (see below) — never read the active interface/global mode inside a shared page.
5. Verify:
   - targeted tests: `npx vitest run src/core/interfaces src/interfaces/<slug>`
   - full tests: `npx vitest run`
   - typecheck/build: `npx tsc -b && npm run build`
   - local dev stack: rebuild/recreate `aisc-webapp` in the local compose stack.
6. Select the interface in **Settings → Interface** (`ViewInterfaceSection`, hash `#view-interface`), or set the deployment default:
   - `VITE_UI_INTERFACE=<slug>` at build time; runtime placeholder `APP_UI_INTERFACE` is substituted by `env.sh` like other `APP_*` values.
   - `.env.development` currently defaults to `classic`.
   - Precedence: stored `aisc.uiInterface.v1` → `VITE_UI_INTERFACE` → legacy `VITE_UI_PROFILE` / `VITE_ASSESSMENT_MODE` env signals → legacy stored keys (`aisc.uiMode.v1`, `aisc.uiProfile.v1`, `aisc.assessmentMode.v1[.<pid>]`, migrated once) → `classic` (or first registered). Unknown/removed stored ids fall back safely to the deployment default.
7. Distribute as a branch/patch containing the self-contained `src/interfaces/<slug>/` folder (plus any shared changes); keep it merge-friendly and delete dead experimental interfaces rather than leaving hidden modes.

## Shared components: prop-driven presentation (no global mode reads)

Shared pages/components never read `useUiMode` / `useInterface` to branch on look/compliance. Interfaces choose presentation via page overrides/wrappers and pass explicit props; shared components remain default-classic and prop-driven:

- **Interface-owned page variants** (guided overrides these route ids in `src/interfaces/guided/index.tsx`): `home` (`GuidedGlobalHome`), `project-overview` (`GuidedProjectHome`), `project-evidence` (`GuidedEvidenceHub`), `project-logs` (`GuidedLogsPage`), `project-qualification` (`GuidedQualificationPage`), `project-settings` (`GuidedSettingsPage`), `project-risks` (`GuidedRiskRegisterPage`), `project-report`, `project-checklists`/`project-checklist-detail`, `project-control-objectives*`. Shared data hooks live in `src/hooks/` where variants share fetch logic.
- **Prop-driven shared components**: `QualificationPage`, `SettingsPage`, `AISystemSettings`, `RiskRegister`/`RiskRegisterSection`, `AICardView`, `NodeEditorDialog` accept `presentation?: 'app' | 'assessment'` (default `'app'`); `ComponentsModeNotice` accepts `show?: boolean`; `LogsPage` accepts `title?: string`. Interface wrappers pass `presentation="assessment"` (or `title="Activity log"`).
- **`AssessmentPage`** is a pure presentational `.assessment-page` wrapper; guided supplies it as `pageScope` in its descriptor so `assessmentPage` routes get `.assessment-page` only in guided (classic has no `pageScope`).
- The old `UiModeContext`/`useUiMode` compatibility wrapper and `src/lib/presentation.ts` re-export are removed. Legacy localStorage/env key migration stays in `core/interfaces/selection.ts`; `InterfaceContext` exposes only descriptor management, route embedding and resolved navigation (no `assessmentShell`/`complianceFlow` facade).
- HTML mirrors: `<html data-ui-profile>`, `data-assessment-mode`, `data-ui-interface`, and legacy `data-ui-mode` (interface id).
