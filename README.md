# LeanApp Controle — Controle de Obras

Módulo de Controle de Obras (planejamento, acompanhamento físico, indicadores de prazo/produção, cronograma e relatórios gerenciais).

Construído com **Kore Framework (KKF)**, banco **SQLite** zero-config e identidade visual oficial **LeanAppRenderer**.

> **Licença:** Este repositório é público apenas para visualização (**Proprietary — All Rights Reserved / Source-Available Read-Only**). Consulte o arquivo [LICENSE](LICENSE).

## Funcionalidades Iniciais (Starter)

- **Visão Geral (`#/dashboard`)**: KPIs de Bases Ativas, Obras Ativas, tabela consolidada por Base e guia inicial de evolução.
- **Bases e Obras (`#/obras`)**: Cadastro completo de Bases (com upload de logomarca) e Obras com coordenador, gerente e meta percentual.
- **Preview Estático (`docs/`)**: Versão demo em `localStorage` pronta para publicação no GitHub Pages.

## Como Rodar Localmente (SQLite — Zero Configuração)

Pré-requisito: **PHP 8.1+** com extensão `pdo_sqlite` habilitada.

```powershell
# 1. Configure o ambiente (se ainda não existir .env)
Copy-Item kore-api\.env.example kore-api\.env
Copy-Item kore-front\.env.example kore-front\.env

# 2. Crie o banco SQLite, gere os Models e popule Bases e Obras iniciais
php kore-api\kore.php migrate
php kore-api\kore.php make:models
php kore-api\kore.php seed

# 3. Suba Backend (:8000) e Frontend (:3000)
.\kore.bat dev
```

Acesse: **http://localhost:3000**

## Trabalhando com IA neste Projeto

Este repositório já inclui **regras e skills estruturadas** para que assistentes de IA evoluam o sistema sem quebrar o padrão arquitetural:
- `GEMINI.md` e `AGENTS.md` — Regras de ouro do projeto.
- `skills/kore-framework/` — Referência completa do Kore Framework.
- `skills/leanapp-ui/` — Guia do `LeanAppRenderer` e design tokens do LeanApp.
- `skills/controle-domain/` — Escopo funcional, entidades base e convenções de `LeanApp Controle`.
