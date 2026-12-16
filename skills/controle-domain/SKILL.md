---
name: controle-domain
description: Base schema, REST endpoints, frontend services (AppApi, AppDemoStore), and functional scope for LeanApp Controle (Controle de Obras).
---

# LeanApp Controle Domain

## Starter Schema & Endpoints (SQLite / MySQL)
- Tables:
  - `users`
  - `bases` (`codigo`, `nome`, `logo_path`, `ativo`)
  - `obras` (`base_id`, `nome`, `coordenador`, `gerente`, `meta_percentual`, `ativo`)
  - `producao_nos` (`obra_id`, `categoria`, `parent_id`, `codigo`, `codigo_composicao`, `nome`, `unidade`, `status`, `progresso`, `valor_orcado`, `valor_medido_acumulado`, `valor_medido_mes`, `competencia`, `ordem`, `observacoes`)
  - `producao_lancamentos` (`obra_id`, `no_id`, `competencia`, `valor_mes`, `percentual_mes`, `blocos_json`, `total_aptos_mes`, `producao_qtd_mes`, `data_lancamento`, `responsavel`, `observacoes`) — banco histórico mês a mês que alimenta `producao_nos` e as telas Consolidado, Habitação e Infra.
  - `producao_grades` e `producao_grade_itens` — cadastro de Grades padrão por tipo de empreendimento (`Torre Vertical`, `Condomínio Horizontal`, `Loteamento / Infra`, etc.) aplicáveis a qualquer obra (`obras.grade_id`, `obras.blocos_config`).
- REST endpoints:
  - `GET/POST/PUT/DELETE /bases`
  - `GET/POST/PUT/DELETE /obras`
  - `GET/POST/PUT/DELETE /producao` (suporta `obra_id`, `categoria=todas|habitacao|infra` e `competencia=YYYY-MM`)
  - `GET /producao/competencias`
  - `POST /producao/importar` (importação transacional em lote de planilhas Excel/CSV com hierarquia `temp_key`/`parent_key` sem dupla contagem)
  - `GET/POST/PUT/DELETE /lancamentos`, `GET /lancamentos/grade`, `GET /lancamentos/resumo`, `POST /lancamentos/lote`, `POST /lancamentos/blocos`, `POST /lancamentos/excluir_competencia`
  - `GET/POST/PUT/DELETE /grades`, `POST/PUT/DELETE /grades/item`, `POST /grades/duplicar`, `POST /grades/capturar_obra`, `POST /grades/importar`, `POST /grades/aplicar_obra`
  - `GET /dashboard`

## Frontend Services
- `AppApi` (`kore-front/app/services/app-api.js`): jQuery AJAX wrapper, `UI.toast`, `AppApi.confirm`, `America/Sao_Paulo` date helpers, `formatMoeda`, `formatCompetencia`, `exportCsv`, `getBaseLogoUrl`, `buildPrintHeader`, `buildPrintFooter`.
- `ProducaoImportService` (`kore-front/app/services/producao-import.js`): Leitura de `.xlsx`, `.xls` e `.csv` via SheetJS + fallback CSV, reconstrução de hierarquia WBS/Frente, prevenção de dupla contagem e geração de planilha modelo (`.xlsx`).
- `AppDemoStore` (`docs/app/services/app-demo-store.js`): `localStorage` mock (`leanapp_controle_demo_db_v1`) activated when `window.KORE_STATIC_DEMO === true`.

## Target Functional Scope
- Cronograma físico e marcos
- Curva S / Avanço físico por obra
- Diário de obra / Apontamentos
- Desvios e planos de recuperação

## Implementation Rules
1. Add schema changes via SQLite/MySQL-compatible migrations in `kore-api/app/migrations/`, then run `php kore-api/kore.php migrate` and `php kore-api/kore.php make:models`.
2. Build all views strictly with `UI.*` and `LeanAppRenderer` (zero raw HTML in JS), jQuery, `AppApi`, and Allman braces.
3. Keep `docs/` static demo (`docs/index.html` and `AppDemoStore`) in sync when adding new routes or endpoints.
