# Skill: Domínio Controle de Obras (`controle-domain`)

## Propósito
Documenta a estrutura inicial (starter limpo) e o escopo funcional do módulo **LeanApp Controle (Controle de Obras)**, construído com Kore Framework (KKF) + SQLite + `LeanAppRenderer`.

## Base Inicial já Pronta
- **Entidades compartilhadas**:
  - `users` — Usuários e autenticação básica (`admin` / `admin123`).
  - `bases` — Bases operacionais (`MC3`, `IGN`), com suporte a `logo_path` para relatórios e impressões.
  - `obras` — Obras vinculadas a uma Base, com `coordenador`, `gerente` e `meta_percentual`.
- **Endpoints REST iniciais**:
  - `GET/POST/PUT/DELETE /bases`
  - `GET/POST/PUT/DELETE /obras`
  - `GET /dashboard`
- **Serviços de Frontend**:
  - `AppApi` (`kore-front/app/services/app-api.js`) — Wrapper AJAX jQuery, toasts, confirmação modal, formatação `America/Sao_Paulo`, logos das bases e cabeçalho/rodapé de impressão.
  - `AppDemoStore` (`docs/app/services/app-demo-store.js`) — Persistência simulada em `localStorage` (`leanapp_controle_demo_db_v1`) para preview estático no GitHub Pages.

## Escopo Funcional Esperado para Evolução
- Cronograma físico e marcos
- Curva S / Avanço físico por obra
- Diário de obra / Apontamentos
- Desvios e planos de recuperação

## Convenções Obrigatórias
- Novas tabelas devem ser criadas via migrations em `kore-api/app/migrations/` compatíveis com SQLite e MySQL, seguidas de `php kore-api/kore.php migrate` e `php kore-api/kore.php make:models`.
- Novas telas devem usar `UI.*` e `LeanAppRenderer` (zero HTML cru em JS), jQuery + `AppApi` e estilo Allman.
- Ao publicar ou atualizar telas para demonstração online, espelhar os novos arquivos em `docs/` e atualizar `AppDemoStore`.
