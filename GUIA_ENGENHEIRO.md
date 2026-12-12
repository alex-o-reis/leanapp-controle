# Guia Rápido — Começando com IA no Antigravity (Modo Turbo)

Bem-vindo ao **LeanApp Controle**! Você não precisa instalar Git nem PHP na mão: o próprio **Antigravity** faz toda a configuração automática da sua máquina em poucos minutos.

---

## 1. Instale o Antigravity

1. Acesse **https://antigravity.google** e baixe o instalador para Windows.
2. Execute o instalador e faça login com sua conta Google.

---

## 2. Crie o Projeto no Antigravity e Ative o Modo Turbo

1. Crie uma pasta vazia no seu computador — por exemplo: `C:\projetos\leanapp-controle`.
2. No menu lateral esquerdo do **Antigravity**, clique no botão **Create New Project** (ícone de pasta com `+` ao lado de **Projects**), clique em **Open Folder** (*Abrir Pasta*) e selecione `C:\projetos\leanapp-controle`.
3. No painel de chat do agente, ative o **Modo Turbo** (execução automática de comandos de terminal) para que o Antigravity instale e configure tudo sem ficar pedindo confirmação a cada passo.

---

## 3. Cole o Prompt Pronto no Antigravity

Copie o texto abaixo, preencha seu **nome** e o **Token de Acesso** (fornecido pela equipe — sem precisar criar conta no GitHub) e envie no chat do Antigravity:

```text
Configure meu ambiente de desenvolvimento completo nesta pasta para o projeto LeanApp Controle:
- Repositório GitHub: https://github.com/alex-o-reis/leanapp-controle.git
- Meu nome (para commits): [SEU NOME AQUI]
- Meu e-mail (opcional): [SEU EMAIL AQUI]
- Token de Acesso GitHub: [COLE O TOKEN FORNECIDO AQUI]

Execute no modo turbo:
1. Verifique se as ferramentas abaixo estão instaladas no Windows; para qualquer uma que faltar, instale automaticamente (ex.: via winget) e atualize o PATH:
   - Git
   - PHP 8.1+ (com extensões pdo_sqlite, mbstring e curl habilitadas no php.ini)
   - Python 3 (para automações e scripts auxiliares do Antigravity)
   - Node.js LTS (para validações e utilitários front-end)
   - SQLite CLI / sqlite3 (para inspeção rápida do banco local)
2. Clone o repositório https://github.com/alex-o-reis/leanapp-controle.git nesta pasta e mude para a branch "engenheiro".
3. Configure git user.name e user.email localmente, e configure o remote origin usando o Token de Acesso (apenas no .git/config local, nunca salvando o token em arquivos versionados).
4. Copie kore-api/.env.example para kore-api/.env e kore-front/.env.example para kore-front/.env.
5. Execute as migrations, gere os models e rode o seeder do SQLite:
   - php kore-api/kore.php migrate
   - php kore-api/kore.php make:models
   - php kore-api/kore.php seed
6. Suba os servidores locais com .\kore.bat dev e abra http://localhost:3000 para confirmar que o sistema carregou sem erros.
```

> **Pronto!** Em poucos minutos o sistema estará rodando em **http://localhost:3000** com o banco SQLite já populado com as Bases e Obras iniciais.

---

## 4. Trabalhando com IA no Dia a Dia

A partir daí, basta pedir normalmente no chat do Antigravity as telas, gráficos, tabelas ou melhorias que desejar para **Controle de Obras**. O Antigravity já lê automaticamente as regras do projeto:
- `GEMINI.md` e `AGENTS.md` — regras gerais e padrões de código.
- `skills/kore-framework/` — arquitetura e componentes do Kore Framework.
- `skills/leanapp-ui/` — identidade visual oficial do **LeanApp** (`LeanAppRenderer`).
- `skills/controle-domain/` — base inicial e escopo funcional do módulo.

### Regras importantes
- Trabalhe sempre na branch **`engenheiro`** (nunca direto na `main`).
- Nunca altere arquivos dentro de `kore-api/kore/` ou `kore-front/kore/`.

---

## 5. Enviando suas Alterações para Revisão

Quando terminar uma melhoria e testar em `http://localhost:3000`, basta pedir no próprio chat do Antigravity:

```text
Faça commit das minhas alterações e envie para a branch engenheiro no GitHub.
```

A equipe revisa suas mudanças com segurança e incorpora tudo diretamente no **LeanApp**!
