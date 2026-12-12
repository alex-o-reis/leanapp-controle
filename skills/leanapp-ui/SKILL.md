---
name: leanapp-ui
description: >-
  LeanAppRenderer UI conventions, design tokens, and component helpers for building
  Kore Framework screens with the official LeanApp visual identity.
---

# LeanApp UI (`LeanAppRenderer`)

## Mandatory Rules
- **Zero raw HTML in JS**: Build all markup via `UI.*` and `UI.getRenderer()` (`LeanAppRenderer`).
- **jQuery only** for DOM manipulation, event binding (namespaced `.viewName`), and AJAX via `AppApi`.
- **No native browser dialogs**: Never call `alert()`, `confirm()`, or `prompt()`. Use `AppApi.toast()`, `UI.modal()`, and `UI.confirmDialog()`.
- **Allman braces** in JS and CSS.

## Design Tokens (`kore-front/templates/leanapp/css/tokens.css`)
- `--brand-navy`: `#08283B` (sidebar, titles, base badges)
- `--primary`: `#166534` / hover `#14532D` (primary actions, on-target status)
- `--brand-lime`: `#50C84D` (active sidebar indicator)
- `--background`: `#F4F7FA` | `--surface`: `#FFFFFF` | `--border`: `#D9E2EA`

## `LeanAppRenderer` Helpers (`let r = UI.getRenderer()`)
| Method | Signature | Purpose |
|---|---|---|
| `pageHeader` | `r.pageHeader(title, subtitle, actionsHtml)` | Standard top page header |
| `card` | `r.card(title, body, footer, classes, headerActions)` | LeanApp bordered card |
| `kpiCard` | `r.kpiCard({ label, value, subtitle, icon, tone })` | Dashboard KPI card (`tone`: `primary\|navy\|warning\|danger\|info`) |
| `statusBadge` | `r.statusBadge(text, tone, classes)` | Semantic badge (`primary\|success\|warning\|danger\|info\|secondary\|navy`) |
| `nativeSelect` | `r.nativeSelect(id, label, options, required, classes)` | Compact `<select>` for filters/dense forms |
| `emptyState` | `r.emptyState(icon, title, message, actionHtml)` | Empty list/chart placeholder |
| `leanProgress` | `r.leanProgress(percent, tone, height)` | Progress bar |

## Print / PDF
- Add class `no-print` to buttons, filter bars, and controls that must be hidden in `@media print`.
