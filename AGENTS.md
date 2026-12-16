# AGENTS.md — LeanApp Controle (Kore Framework)

Siga integralmente todas as diretrizes descritas em `GEMINI.md` e carregue as skills em `skills/`:
- `skills/kore-framework/SKILL.md`
- `skills/leanapp-ui/SKILL.md`
- `skills/controle-domain/SKILL.md`

Regras críticas inegociáveis:
1. Nunca editar `kore-api/kore/`, `kore-front/kore/` ou `kore-api/app/traits/`.
2. Zero HTML cru em arquivos JS — usar apenas `UI.*` e `LeanAppRenderer`.
3. Usar jQuery + `AppApi` no frontend; nunca usar `alert`/`confirm`/`prompt`.
4. Estilo de chaves Allman em PHP, JS e CSS.
5. Toda alteração de schema deve passar por migration em `kore-api/app/migrations/`.
6. Sempre trabalhar na branch `engenheiro` (nunca direto na `main`). Ao concluir qualquer alteração local, sincronizar `docs/` com `kore-front/` e publicar automaticamente com `git commit` + `git push origin engenheiro` (ou executando `.\publicar_engenheiro.bat "mensagem"`).
6. Trabalhar e fazer `git push` EXCLUSIVAMENTE na branch `engenheiro` — NUNCA fazer commit, merge ou push direto na `main`.
