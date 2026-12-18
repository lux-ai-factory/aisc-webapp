# Webapp — first-class Interfaces (agent guide)

## Architecture: thin core + interface folders

The webapp is a **thin core** plus self-contained **interface folders** under `src/interfaces/<id>/`.

- **Core (`src/core/`)** is interface-agnostic:
  - `core/interfaces/` — the typed interface contract (`defineInterface`), auto-discovery registry, user/deployment selection resolver, and `InterfaceProvider` / `useInterface()`.
  - `core/routes/` — the **one** shared route table (`defs.ts` = paths, route ids, wrappers/auth gating; `registry.tsx` = shared default pages) and route matching.
  - `core/AppRoot.tsx` — the composition root: renders the one `<Routes>` tree through the active interface's `shell`, resolving each route to `interface.pages[routeId] ?? sharedDefaultPage[routeId]`.
- **Interfaces (`src/interfaces/<id>/`)** own their composition: chrome/shell, navigation/flow, route/page overrides, embedded-vs-direct route presentation and look/CSS. `classic` and `guided` are built-ins using the same mechanism; core never names them.
- **Shared core library** (imported by interfaces and shared pages): `src/api`, `src/auth`, `src/context`, `src/components`, shared `src/pages`, `src/lib`, `src/models`, `src/pluginCatalogue`, `src/styles`. Shared runner pages stay shared and are reused by interfaces (e.g. guided mounts them inside its embedded workspace).
- **Auto-discovery**: every `src/interfaces/<id>/index.ts(x)` default-exporting `defineInterface({...})` is picked up via `import.meta.glob` in `core/interfaces/registry.ts`. No central list to edit; Settings and the env default automatically include it.
- **One route table / one app graph (I4)**: paths, params and `ProjectContextWrapper` / `AssessmentPage` gating live in core; interfaces only supply shell/page overrides, look, and which route ids render embedded. Preserve existing route paths/wrappers when extending.

## Principle: interfaces compose the backend's state

The webapp is a representation/editor of backend database state. Interfaces **compose views/editors of API state**; they MUST NOT own domain state, create parallel data models, or bypass the backend HTTP API model. Data, validation and permission logic stay in the backend. UI-only preferences (active interface, sidebar collapsed, etc.) stay client-side.

## How to add a new interface (with a coding agent)

1. Inspect the existing interfaces first — `src/interfaces/guided/` is the richest example (shell + page overrides + embedded runner routes).
2. Create `src/interfaces/<slug>/index.tsx` (slug = lowercase `[a-z0-9-]`, folder name should match `id`):

```tsx
import { defineInterface } from "../../core/interfaces/defineInterface";
import MyShell from "./shell/MyShell";
import MyHomePage from "./pages/MyHomePage";

export default defineInterface({
    id: "my-interface",
    name: "My interface",
    description: "Short description shown in Settings.",
    order: 10, // lower first; classic=1, guided=2
    look: { profile: "app", assessmentMode: "runner" },
    shell: MyShell, // ({ children }) => chrome wrapping the shared route tree
    pages: {
        // logical route ids from src/core/routes/defs.ts -> page components
        home: MyHomePage,
    },
    // route ids rendered inside the shell's embedded workspace (omit/[] = all direct)
    embeddedRoutes: [],
});
```

3. Copy/override only what you need from `classic`/`guided` shells and pages; import shared pages (`src/pages/*`) directly rather than duplicating them. Keep the interface folder self-contained (shell, guided-only pages/components, CSS); import shared core modules normally.
4. Do **not** edit `MyApp.tsx`/`core/AppRoot.tsx`, `ViewInterfaceSection.tsx`/Settings, `core/interfaces/registry.ts`, or the route table to register the interface. If a shared page needs a minor presentation variation, prefer a shared component prop or the derived capability from `useInterface()` / compatibility `useUiMode()` over `interface.id === "..."` checks.
5. Verify:
   - targeted tests: `npx vitest run src/core/interfaces src/interfaces/<slug>`
   - full tests: `npx vitest run`
   - typecheck/build: `npx tsc -b && npm run build`
   - local dev stack: rebuild/recreate `aisc-webapp` in the local compose stack (coordinator/parent compose integration may be needed for env forwarding).
6. Select the interface in **Settings → Interface** (`ViewInterfaceSection`, hash `#view-interface`), or set the deployment default:
   - `VITE_UI_INTERFACE=<slug>` at build time; runtime placeholder `APP_UI_INTERFACE` is substituted by `env.sh` like other `APP_*` values.
   - `.env.development` currently defaults to `classic`.
   - Precedence: stored `aisc.uiInterface.v1` → `VITE_UI_INTERFACE` → legacy `VITE_UI_PROFILE` / `VITE_ASSESSMENT_MODE` env signals → legacy stored keys (`aisc.uiMode.v1`, `aisc.uiProfile.v1`, `aisc.assessmentMode.v1[.<pid>]`, migrated once) → `classic` (or first registered). Unknown/removed stored ids fall back safely to the deployment default.
7. Distribute as a branch/patch containing the self-contained `src/interfaces/<slug>/` folder (plus any shared changes); keep it merge-friendly and delete dead experimental interfaces rather than leaving hidden modes.

## Compatibility / legacy notes

- `src/context/UiModeContext.tsx` is a thin compatibility wrapper over `InterfaceProvider`/`useInterface()`: `UiModeProvider` is an alias, and `useUiMode()` exposes the derived facade (`mode` = active interface id, `uiProfile`, `assessmentMode`, `assessmentShell`, `complianceFlow`, `projectId`, `setMode`).
- The binary `UiMode` union and hardcoded embedded-area list (`src/lib/embeddedArea.ts`) are removed. Guided's embedded route ids live in `src/interfaces/guided/index.tsx`; the shell reads `useInterface().isEmbedded(pathname)`.
- Guided owns its shell (`interfaces/guided/shell/AssessmentShell`), report composer, control-objectives wrappers and checklists pages; route overrides live in its descriptor. Large shared pages (`EvidenceHub`, `GlobalHome`, `ProjectHome`, `QualificationPage`, `LogsPage`, `RiskRegisterSection`, `NodeEditorDialog`, `AISystemSettings`, `ComponentsModeNotice`, `AssessmentPage`) still read the derived `assessmentShell` / `complianceFlow` capability facade for minor wording/layout differences while remaining shared defaults; migrate them to props/interface overrides when splitting is worthwhile.
- HTML mirrors: `<html data-ui-profile>`, `data-assessment-mode`, `data-ui-interface`, and legacy `data-ui-mode` (interface id).
