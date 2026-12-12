# Skill: LeanApp UI (`LeanAppRenderer`)

## Propósito
Esta skill documenta como construir telas no **LeanApp SST** mantendo 100% de fidelidade visual ao **LeanApp**, usando o `LeanAppRenderer` sobre o **Kore Framework**.

## Identidade Visual (Tokens)
Definidos em `kore-front/templates/leanapp/css/tokens.css`:
- `--brand-navy: #08283B` (Sidebar escura, títulos principais, badges de base)
- `--primary: #166534` / `--primary-hover: #14532D` (Botões primários, ações de destaque, itens na meta)
- `--brand-lime: #50C84D` (Detalhe ativo da sidebar)
- `--background: #F4F7FA` (Fundo das telas)
- `--surface: #FFFFFF` (Cards e topbar)
- `--border: #D9E2EA` (Bordas suaves)

## Regras de Construção de Interface
1. **Nunca escreva strings HTML cruas** (como `'<div class="card">...'`) nas Views ou Controllers JS.
2. Utilize os métodos estáticos de `UI.*` e os helpers especializados de `UI.getRenderer()` (`LeanAppRenderer` em `kore-front/app/renderers/leanapp-renderer.js`):
   - `r.pageHeader(title, subtitle, actionsHtml)` — cabeçalho padrão da página.
   - `r.card(title, body, footer, classes, headerActions)` — card padrão LeanApp.
   - `r.kpiCard({ label, value, subtitle, icon, tone })` — card de indicador numérico.
   - `r.statusBadge(text, tone, classes)` — badge semântica (`primary`, `success`, `warning`, `danger`, `info`, `secondary`, `navy`).
   - `r.nativeSelect(id, label, options, required, classes)` — select enxuto para filtros e formulários densos.
   - `r.emptyState(icon, title, message, actionHtml)` — estado vazio amigável.
   - `r.leanProgress(percent, tone, height)` — barra de progresso padronizada.
3. **Interações e feedback**:
   - Use `AppApi.toast(msg, tone)` ou `UI.toast(msg, tone)` para feedbacks rápidos.
   - Use `UI.modal(...)` + `UI.showModal(id)` / `UI.hideModal(id)` para formulários em modal.
   - Use `UI.confirmDialog(title, msg, onConfirm)` para confirmações destrutivas.
   - **Nunca** utilize `alert()`, `confirm()` ou `prompt()`.
4. **Impressão / PDF**: adicione a classe `no-print` em botões e barras de filtro que não devem aparecer na impressão.
