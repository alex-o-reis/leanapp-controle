# Regras para IA — Projeto LeanApp Controle (Kore Framework)

Este repositório contém o módulo **LeanApp Controle (Controle de Obras)** construído sobre o **Kore Framework (KKF)** com banco **SQLite** local e identidade visual **LeanAppRenderer**.

Qualquer agente de IA (Gemini, Antigravity, Cursor, Codex, Claude) trabalhando neste projeto **DEVE** seguir rigorosamente estas regras:

## 1. Isolamento Core vs Aplicação
- **NUNCA modifique arquivos dentro de `kore-api/kore/` ou `kore-front/kore/`.**
- Todo código da aplicação vive exclusivamente em `kore-api/app/` e `kore-front/app/`.
- **NUNCA edite `kore-api/app/traits/` manualmente** — os traits são regenerados automaticamente por `php kore-api/kore.php make:models`.

## 2. Banco de Dados (SQLite -> MySQL)
- Use sempre **migrations** em `kore-api/app/migrations/` com SQL compatível com SQLite e MySQL.
- Após criar uma migration, execute:
  - `php kore-api/kore.php migrate`
  - `php kore-api/kore.php make:models`
- Fuso horário padrão: `America/Sao_Paulo` (`UTC-3`).

## 3. Padrão Visual e Frontend (`LeanAppRenderer`)
- **Zero HTML cru em JavaScript**: construa toda a interface exclusivamente com `UI.*` (`UI.card`, `UI.row`, `UI.col`, `UI.input`, `UI.button`, `UI.modal`, `UI.table`) e helpers do `LeanAppRenderer` (`UI.getRenderer().kpiCard()`, `pageHeader()`, `statusBadge()`, `nativeSelect()`, `emptyState()`, `leanProgress()`).
- Use **jQuery** para manipulação de DOM, eventos e chamadas AJAX (`AppApi`).
- **Nunca use** `alert()`, `confirm()` ou `prompt()` nativos — utilize `UI.toast()`, `UI.modal()` e `AppApi.confirm()`.
- Mantenha a paleta oficial LeanApp definida em `kore-front/templates/leanapp/css/tokens.css`.

## 4. Estilo de Código
- **Allman braces** (`{` na linha seguinte) em PHP, JavaScript e CSS.
- Comentários didáticos explicando regras de negócio para facilitar manutenção.

## 5. Skills Disponíveis no Repositório
Consulte antes de criar ou alterar módulos:
- `skills/kore-framework/SKILL.md` — Arquitetura, CLI e componentes `UI.*` do Kore Framework.
- `skills/leanapp-ui/SKILL.md` — `LeanAppRenderer`, design tokens e padrões visuais do LeanApp.
- `skills/controle-domain/SKILL.md` — Base inicial (`bases`, `obras`, `AppApi`, `AppDemoStore`) e escopo funcional de Controle de Obras.

## 6. Publicação Automática no GitHub (`engenheiro` + Demo `docs/`)
- Trabalhe **sempre na branch `engenheiro`** (nunca direto na `main`).
- Ao concluir qualquer alteração local válida neste repositório, execute automaticamente:
  1. Sincronize os arquivos de frontend alterados (`kore-front/app/` e `kore-front/templates/leanapp/css/leanapp-theme.css`) para `docs/` (mantendo `docs/index.html` e `docs/app/services/app-demo-store.js` atualizados).
  2. Faça commit e push automático para `origin/engenheiro` (pode utilizar `.\publicar_engenheiro.bat "tipo(escopo): descricao"`).
## 6. Fluxo Git e Proteção da Branch `main`
- **Trabalhe e envie (`git push`) EXCLUSIVAMENTE na branch `engenheiro`.**
- **NUNCA** faça `commit`, `merge` ou `git push` diretamente na branch `main`.
- Antes de qualquer `git push`, confirme com `git branch --show-current` que você está na branch `engenheiro`.
- A branch `main` é reservada exclusivamente para revisão e merge pela equipe principal (Alex / Kodey Sistemas).
