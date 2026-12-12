# Kore Framework (KKF) — Guia da Skill e Referência de Desenvolvimento

O **Kore Framework (Kodey Kore Framework - KKF)** é um framework full-stack modular de alta produtividade para desenvolvimento web em **PHP (Backend REST)** e **JavaScript + PHP (Frontend SPA)**.

## Repositório Oficial (GitHub)
- **GitHub**: https://github.com/alex-o-reis/kore-framework
- **Clone Git**: `https://github.com/alex-o-reis/kore-framework.git`
- **Branch de produção**: `main`

---

## 1. Princípios Arquiteturais Fundamentais

1. **Separação Radical API vs Front-End**
   - `kore-api/`: Backend PHP puro com roteamento por Reflection, ORM PDO e Traits.
   - `kore-front/`: Frontend SPA MVC sem acoplamento de HTML no JS, utilizando a classe `UI` como Relay para Renderers intercambiáveis (Bootstrap 5 nativo).
2. **Isolamento Estrito Core vs Userspace (`kore/` vs `app/`)**
   - As pastas `kore/` contêm o motor nativo do framework. **NUNCA** altere arquivos dentro de `kore/`.
   - Todo o código da aplicação do desenvolvedor vive em `app/` (`app/controllers/`, `app/models/`, `app/views/`, `app/migrations/`, `app/commands/`, etc.).
3. **Multi-Driver Database (SQLite Zero-Config & MySQL)**
   - Suporte nativo a SQLite em `app/database/database.sqlite` (padrão local para desenvolvimento rápido sem servidor) e MySQL para produção.
4. **Padrão UI Relay**
   - Toda a interface é construída via chamadas estáticas `UI.card()`, `UI.row()`, `UI.col()`, `UI.input()`, `UI.modal()`, `UI.button()`.
   - A classe `UI` atua como Relay e despacha para o Renderer ativo (`BootstrapRenderer` por padrão). Designers podem criar novos renderers estendendo `BaseRenderer`.
5. **ORM com Traits Regeneráveis**
   - `ModelGenerator` lê as colunas do banco e gera os Traits em `app/traits/`.
   - Os Models em `app/models/` utilizam esses Traits (`use UserTrait;`), garantindo que, quando o banco mudar e o gerador for executado novamente, nenhum método personalizado do Model seja perdido.
   - **NÃO** edite arquivos em `app/traits/` manualmente.

---

## 2. Guia de Backend (`kore-api`)

- **`Router` por Reflection**: mapeia URLs automaticamente a partir dos métodos do Controller:
  - `GET /users` -> `Users::get()`
  - `GET /users/5` -> `Users::get(5)`
  - `POST /users` -> `Users::post()`
  - `POST /users/activate/5` -> `Users::post_activate(5)`
  - `DELETE /users/5` -> `Users::delete(5)`
- **Middlewares**: proteja controllers adicionando `protected array $middleware = ['AuthMiddleware'];`.

### CLI Dinâmica (`kore`)
- `kore new <NomeDoApp>`: Inicializa um novo projeto completo do Kore Framework sem precisar clonar o repositório manualmente.
- `kore dev`: Inicia servidor Full-Stack (Backend na porta 8000 + Frontend na porta 3000).
- `kore doctor`: Diagnóstico do ambiente e saúde das extensões.
- `kore docs`: Gera `openapi.json` e exibe documentação Swagger UI em `/docs`.
- `kore seed`: Popula o banco com seeders (Admin padrão: `admin` / `admin123`).
- `kore routes`: Lista todos os endpoints e handlers mapeados por Reflection.
- `kore make:models`: Gera/atualiza Traits e Models a partir do banco (SQLite/MySQL).
- `kore make:crud <Nome>`: Gera scaffold completo de CRUD (API e Frontend).
- `kore migrate`: Executa migrações pendentes em `app/migrations/`.
- `kore migrate:rollback`: Reverte a última migração.
- `kore make:migration <Nome>`: Cria nova migração.
- `kore make:controller <Nome>`: Cria scaffold de controller.
- `kore serve [porta]`: Inicia servidor embutido da API.
- `kore update [--dry-run] [--ref=<versao|branch>] [--only=api|front] [--force]`: Atualiza o núcleo do framework de forma segura com verificação de versões bloqueadas via `releases.json`.

---

## 3. Guia de Frontend (`kore-front`)

- Single Page Application com roteamento por Hash.
- Views herdam de `View` e montam HTML chamando exclusivamente métodos da classe `UI`.

### Catálogo de Componentes (`UI.*`)
- **HTML Primitivos & Tipografia**: `UI.div()`, `UI.span()`, `UI.p()`, `UI.hr()`, `UI.br()`, `UI.a()`, `UI.href()`, `UI.img()`, `UI.h1()` a `UI.h6()`, `UI.b()`, `UI.strong()`, `UI.i()`, `UI.em()`, `UI.u()`, `UI.s()`, `UI.small()`, `UI.code()`, `UI.pre()`.
- **Tabelas & Listas**: `UI.table()`, `UI.thead()`, `UI.tbody()`, `UI.tfoot()`, `UI.tr()`, `UI.th()`, `UI.td()`, `UI.ul()`, `UI.ol()`, `UI.li()`.
- **Containers & Layout**: `UI.row()`, `UI.col()`, `UI.card()`, `UI.cardHeader()`, `UI.cardBody()`, `UI.cardFooter()`.
- **Formulários**: `UI.input()`, `UI.inputGroup()`, `UI.textarea()`, `UI.select()`, `UI.checkbox()`, `UI.radioButton()`, `UI.switch()`, `UI.fileUpload()`, `UI.hidden()`.
- **Navegação & Estrutura**: `UI.tabs()`, `UI.tabContent()`, `UI.accordion()`, `UI.breadcrumb()`, `UI.pagination()`.
- **Ações & Menus**: `UI.button()`, `UI.buttonGroup()`, `UI.dropdown()`, `UI.listGroup()`.
- **Feedback & Diálogos**: `UI.modal()`, `UI.confirmDialog()`, `UI.offcanvas()`, `UI.alert()`, `UI.badge()`, `UI.toast()`, `UI.progressBar()`, `UI.skeleton()`, `UI.icon()`, `UI.loadingIcon()`.
- **Componentes Ricos & Visualização**:
  - `UI.smartbox(id, required, label, options, minLength)`: Select avançado com busca em tempo real e auto-complete flutuante.
  - `UI.datatable(id, config, classes)`: Wrapper integrado de DataTables.net (ordenação, busca, paginação e suporte a AJAX).
  - `UI.chart(id, options, classes)`: Integração com o motor KodeyCharts (wrapper Chart.js) para gráficos modernos de linhas, barras, colunas, áreas, pizza e rosca.
- **Helpers DOM**: `UI.setValue()`, `UI.showModal()`, `UI.hideModal()`, `UI.showOffcanvas()`, `UI.hideOffcanvas()`.

### Camada e Construtor de Estilos (`Style.*` / `UI.Style.*`)
Para manter a separação de responsabilidades (HTML vs classes CSS), o Kore possui os módulos `Style` e `StyleBuilder`:
- **Mesclagem de Classes**: `UI.classes(...)` ou `Style.classes(...)` recebe strings, arrays e chamadas utilitárias e sanitiza em uma única string CSS.
- **Utilitários Customizados do Kore**: `Style.shadowCard()`, `Style.shadowHover()`, `Style.roundedXl()`, `Style.rounded2Xl()`, `Style.borderDashed()`, `Style.cursorPointer()`, `Style.transitionAll()`, `Style.opacityHover()`, `Style.textTruncate2()`, `Style.customScrollbar()`, `Style.pulseDot()`.
- **Utilitários Bootstrap Prontos**: `Style.dFlex()`, `Style.dNone()`, `Style.alignCenter()`, `Style.justifyBetween()`, `Style.gap(n)`, `Style.m(n)`, `Style.p(n)`, `Style.bgPrimary()`, `Style.textSuccess()`, `Style.btn('primary')`, etc.
- **Fluent Builder**: `Style.make().btn('primary').shadowHover().roundedXl().get()`.
- **Acesso Híbrido**: `UI.Style` ou `UI.CSS` apontam para o mesmo catálogo `Style`.

```javascript
// Exemplo de uso
UI.button(
    "btnSalvar",
    "Salvar Alterações",
    UI.classes(Style.btn('primary'), Style.shadowHover(), Style.roundedXl(), Style.dFlex(), Style.alignCenter()),
    "saveRecord()"
);
```

---

## 4. Topologia: Monorepo vs Repositórios Separados (Multi-Repo)
- **Monorepo**: Backend e Frontend no mesmo repositório com `kore dev` orquestrando ambos.
- **Multi-Repo**:
  - `kore-api` como repositório isolado: CORS e Preflight `OPTIONS` habilitados nativamente em `Controller.php`.
  - `kore-front` como repositório isolado: SPA estática pura, consome `API_URL` configurada em `app/config.js` e pode ser hospedada em CDNs estáticas (Vercel, Netlify, Cloudflare Pages, S3).

---

## 5. Versionamento Inteligente e Atualização Segura do Framework

O Kore Framework utiliza versionamento semântico (`Kore::VERSION` + tags Git `vX.Y.Z`) combinado ao manifesto oficial **`releases.json`** na branch `main` de `https://github.com/alex-o-reis/kore-framework`.
- O arquivo `releases.json` publica a versão `latest`, o histórico de `releases` (com `min_php`) e a lista **`blocked_versions`**, onde versões com falhas graves de segurança são bloqueadas para impedir que projetos ou IAs atualizem para releases vulneráveis.

### Protocolo Obrigatório para Atualizar Projetos Consumidores
1. **Pré-requisito de segurança**: garanta um working tree Git limpo (`git status`) ou crie um branch/backup antes de atualizar.
2. **Simulação prévia (`--dry-run`)**: execute `kore update --dry-run` primeiro para revisar o plano de arquivos adicionados/atualizados/removidos e eventuais avisos de `.env.example` / `index.php` sem modificar o disco.
3. **Aplicação padrão**: execute `kore update` (atualiza automaticamente para a `latest` segura do `releases.json`) ou `kore update --ref=vX.Y.Z`.
   - **Regra crítica de segurança**: **NUNCA** utilize `--allow-insecure` para ignorar bloqueios de `blocked_versions`. Se uma versão estiver bloqueada, atualize apenas para a versão corrigida (`fixed_in`) ou para `latest` segura.
4. **Fallback (projetos antigos sem `kore update` ou `kore-front` Multi-Repo isolado)**:
   - Consulte `releases.json` na branch `main` de `https://github.com/alex-o-reis/kore-framework` para confirmar que a versão alvo **não** consta em `blocked_versions`.
   - Baixe o pacote oficial da tag/branch segura no GitHub e substitua **exclusivamente** os arquivos do núcleo:
     - Monorepo / API: `kore-api/kore/`, `kore-front/kore/`, `kore-api/kore.php`, `kore`, `kore.bat` e `skills/kore-framework/`.
     - Frontend Multi-Repo isolado: apenas `kore/`.
   - **NUNCA** sobrescreva `app/`, `.env`, `app/database/` ou customizações em `templates/`.
5. **Revisão manual pós-atualização**: confira novas variáveis anunciadas em `.env.example` e eventuais alterações estruturais em `kore-api/index.php`.
6. **Validação final**: execute `git diff --stat`, `kore doctor` (que também valida `Kore::VERSION` contra `releases.json`) e teste os fluxos principais da aplicação.
