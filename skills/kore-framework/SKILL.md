---
name: kore-framework
description: >-
  Architecture, conventions, CLI, UI Relay catalog, and Style builder reference
  for Kore Framework (KKF) — PHP REST backend (kore-api) + SPA MVC frontend (kore-front).
---

# Kore Framework (KKF)

Full-stack modular framework: PHP REST backend (`kore-api`) + SPA MVC frontend (`kore-front`).

## Official Repository
- **GitHub**: https://github.com/alex-o-reis/kore-framework
- **Git URL**: `https://github.com/alex-o-reis/kore-framework.git`
- **Production branch**: `main`

## Core Architecture Rules
- **Strict API/Frontend separation**: `kore-api/` (pure PHP, Reflection routing, PDO ORM, Traits) and `kore-front/` (MVC SPA, zero raw HTML in JS, `UI` Relay with native Bootstrap 5 renderer).
- **Core vs Userspace isolation**: NEVER modify files inside `kore/`. Place all application code in `app/` (`app/controllers/`, `app/models/`, `app/views/`, `app/migrations/`, `app/commands/`, etc.).
- **Multi-driver DB**: SQLite zero-config at `app/database/database.sqlite` (local default) and MySQL (production).
- **UI Relay pattern**: Build all UI via static `UI.*` calls (`UI.card()`, `UI.row()`, `UI.col()`, `UI.input()`, `UI.modal()`, `UI.button()`). `UI` dispatches to the active renderer (`BootstrapRenderer` default; custom renderers extend `BaseRenderer`).
- **ORM with regenerable Traits**: `ModelGenerator` inspects DB columns and generates Traits in `app/traits/`. Models in `app/models/` use them (`use UserTrait;`) so regenerating never overwrites custom Model methods. NEVER edit `app/traits/` manually.

## Backend (`kore-api`)
- **Reflection Router**:
  - `GET /users` -> `Users::get()`
  - `GET /users/5` -> `Users::get(5)`
  - `POST /users` -> `Users::post()`
  - `POST /users/activate/5` -> `Users::post_activate(5)`
  - `DELETE /users/5` -> `Users::delete(5)`
- **Middlewares**: Protect controllers with `protected array $middleware = ['AuthMiddleware'];`.

### Dynamic CLI (`kore`)
- `kore new <AppName>`: Scaffold a new Kore Framework project without manual cloning.
- `kore dev`: Start full-stack dev servers (Backend `:8000` + Frontend `:3000`).
- `kore doctor`: Diagnose environment and PHP extensions.
- `kore docs`: Generate `openapi.json` and serve Swagger UI at `/docs`.
- `kore seed`: Run seeders (default admin: `admin` / `admin123`).
- `kore routes`: List all Reflection-mapped endpoints and handlers.
- `kore make:models`: Generate/update Traits and Models from SQLite/MySQL schema.
- `kore make:crud <Name>`: Generate full CRUD scaffold (API + Frontend).
- `kore migrate`: Run pending migrations in `app/migrations/`.
- `kore migrate:rollback`: Roll back the last migration.
- `kore make:migration <Name>`: Create a new migration.
- `kore make:controller <Name>`: Create a controller scaffold.
- `kore serve [port]`: Start the built-in API server.
- `kore update [--dry-run] [--ref=<ver|branch>] [--only=api|front] [--force]`: Safely update framework core with `releases.json` security validation.

## Frontend (`kore-front`)
- Hash-routed SPA; views extend `View` and render HTML exclusively via `UI.*`.

### `UI.*` Component Catalog
- **HTML primitives & typography**: `UI.div()`, `UI.span()`, `UI.p()`, `UI.hr()`, `UI.br()`, `UI.a()`, `UI.href()`, `UI.img()`, `UI.h1()`..`UI.h6()`, `UI.b()`, `UI.strong()`, `UI.i()`, `UI.em()`, `UI.u()`, `UI.s()`, `UI.small()`, `UI.code()`, `UI.pre()`.
- **Tables & lists**: `UI.table()`, `UI.thead()`, `UI.tbody()`, `UI.tfoot()`, `UI.tr()`, `UI.th()`, `UI.td()`, `UI.ul()`, `UI.ol()`, `UI.li()`.
- **Containers & layout**: `UI.row()`, `UI.col()`, `UI.card()`, `UI.cardHeader()`, `UI.cardBody()`, `UI.cardFooter()`.
- **Forms**: `UI.input()`, `UI.inputGroup()`, `UI.textarea()`, `UI.select()`, `UI.checkbox()`, `UI.radioButton()`, `UI.switch()`, `UI.fileUpload()`, `UI.hidden()`.
- **Navigation & structure**: `UI.tabs()`, `UI.tabContent()`, `UI.accordion()`, `UI.breadcrumb()`, `UI.pagination()`.
- **Actions & menus**: `UI.button()`, `UI.buttonGroup()`, `UI.dropdown()`, `UI.listGroup()`.
- **Feedback & dialogs**: `UI.modal()`, `UI.confirmDialog()`, `UI.offcanvas()`, `UI.alert()`, `UI.badge()`, `UI.toast()`, `UI.progressBar()`, `UI.skeleton()`, `UI.icon()`, `UI.loadingIcon()`.
- **Rich components**:
  - `UI.smartbox(id, required, label, options, minLength)`: Searchable select with floating autocomplete.
  - `UI.datatable(id, config, classes)`: Integrated DataTables.net wrapper (sort, search, pagination, AJAX).
  - `UI.chart(id, options, classes)`: KodeyCharts (Chart.js wrapper) for line, bar, column, area, pie, doughnut charts.
- **DOM helpers**: `UI.setValue()`, `UI.showModal()`, `UI.hideModal()`, `UI.showOffcanvas()`, `UI.hideOffcanvas()`.

### Style Layer & Builder (`Style.*` / `UI.Style.*` / `UI.CSS.*`)
- **Merge classes**: `UI.classes(...)` or `Style.classes(...)` sanitizes strings, arrays, and utility calls into one CSS class string.
- **Kore utilities**: `Style.shadowCard()`, `Style.shadowHover()`, `Style.roundedXl()`, `Style.rounded2Xl()`, `Style.borderDashed()`, `Style.cursorPointer()`, `Style.transitionAll()`, `Style.opacityHover()`, `Style.textTruncate2()`, `Style.customScrollbar()`, `Style.pulseDot()`.
- **Bootstrap utilities**: `Style.dFlex()`, `Style.dNone()`, `Style.alignCenter()`, `Style.justifyBetween()`, `Style.gap(n)`, `Style.m(n)`, `Style.p(n)`, `Style.bgPrimary()`, `Style.textSuccess()`, `Style.btn('primary')`, etc.
- **Fluent builder**: `Style.make().btn('primary').shadowHover().roundedXl().get()`.
- **Aliases**: `UI.Style` and `UI.CSS` expose `Style`.

```javascript
UI.button(
    "btnSalvar",
    "Salvar Alterações",
    UI.classes(Style.btn('primary'), Style.shadowHover(), Style.roundedXl(), Style.dFlex(), Style.alignCenter()),
    "saveRecord()"
);
```

## Topology: Monorepo vs Multi-Repo
- **Monorepo**: Backend and Frontend in one repo orchestrated by `kore dev`.
- **Multi-Repo**:
  - Standalone `kore-api`: Native CORS and Preflight `OPTIONS` handling in `Controller.php`.
  - Standalone `kore-front`: Pure static SPA consuming `API_URL` from `app/config.js`; deployable to static CDNs (Vercel, Netlify, Cloudflare Pages, S3).

## Safe Framework Updates & Versioning
- Kore uses SemVer (`Kore::VERSION`, tags `vX.Y.Z`) and `releases.json` on `main` at `https://github.com/alex-o-reis/kore-framework` (`latest`, `releases`, and `blocked_versions` for vulnerable releases).
- **Mandatory update workflow**:
  1. Ensure clean `git status` (or create a backup/branch) before updating.
  2. Run `kore update --dry-run` first to inspect file diffs and advisories without modifying disk.
  3. Apply with `kore update` (resolves safest `latest` from `releases.json`) or `kore update --ref=vX.Y.Z`. NEVER pass `--allow-insecure` to bypass `blocked_versions`.
  4. **Fallback for legacy projects without `kore update` or standalone `kore-front`**: check `releases.json` on `main` to confirm the target version is not in `blocked_versions`, download the official GitHub release, and replace ONLY `kore-api/kore/`, `kore-front/kore/`, `kore-api/kore.php`, `kore`, `kore.bat`, and `skills/kore-framework/` (or only `kore/` for standalone frontend). NEVER overwrite `app/`, `.env`, `app/database/`, or `templates/`.
  5. Manually review any new keys reported in `.env.example` and structural upstream changes in `kore-api/index.php`.
  6. Validate with `git diff --stat`, `kore doctor`, and functional app checks.
