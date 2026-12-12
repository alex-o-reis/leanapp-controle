@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

echo ============================================================
echo   LeanApp Controle — Setup Rapido do Ambiente (Kore + SQLite)
echo ============================================================
echo.

:: 1. Verifica pre-requisitos (PHP e Git)
where php >nul 2>nul
if errorlevel 1 (
    echo [ERRO] PHP nao encontrado no PATH.
    echo Instale o PHP 8.1+ (ex.: Laragon ou php.net) com pdo_sqlite habilitado e rode novamente.
    pause
    exit /b 1
)

where git >nul 2>nul
if errorlevel 1 (
    echo [ERRO] Git nao encontrado no PATH.
    echo Instale o Git em https://git-scm.com/download/win e rode novamente.
    pause
    exit /b 1
)

echo [OK] PHP e Git detectados.
echo.

:: 2. Configura identificacao Git local
set /p ENG_NAME="Seu nome completo (para historico de commits): "
if not "%ENG_NAME%"=="" (
    git config user.name "%ENG_NAME%"
)

set /p ENG_EMAIL="Seu e-mail (opcional, Enter para pular): "
if not "%ENG_EMAIL%"=="" (
    git config user.email "%ENG_EMAIL%"
)

:: 3. Configura Fine-Grained Token (opcional, somente local no .git/config)
echo.
echo Se voce recebeu um Token de Acesso (Fine-Grained PAT) para enviar alteracoes,
echo cole abaixo. Caso contrario, pressione Enter para modo somente leitura.
set /p GH_TOKEN="Token GitHub (opcional): "
if not "%GH_TOKEN%"=="" (
    git remote set-url origin "https://x-access-token:%GH_TOKEN%@github.com/alex-o-reis/leanapp-controle.git"
    echo [OK] Acesso de envio configurado localmente na pasta .git.
)

:: 4. Muda para a branch dedicada 'engenheiro'
echo.
echo [INFO] Preparando branch de trabalho 'engenheiro'...
git fetch origin engenheiro >nul 2>nul
git show-ref --verify --quiet refs/remotes/origin/engenheiro
if errorlevel 1 (
    git checkout -B engenheiro
) else (
    git checkout -B engenheiro origin/engenheiro
)

:: 5. Cria arquivos .env locais se ainda nao existirem
if not exist "kore-api\.env" (
    copy /Y "kore-api\.env.example" "kore-api\.env" >nul
    echo [OK] kore-api\.env criado (SQLite padrao).
)

if not exist "kore-front\.env" (
    copy /Y "kore-front\.env.example" "kore-front\.env" >nul
    echo [OK] kore-front\.env criado.
)

:: 6. Cria banco SQLite, gera Models e popula Bases e Obras iniciais
echo.
echo [INFO] Executando migrations, geracao de models e carga inicial (SQLite)...
php kore-api\kore.php migrate
php kore-api\kore.php make:models
php kore-api\kore.php seed

echo.
echo ============================================================
echo   AMBIENTE PRONTO!
echo ============================================================
echo.
echo   1. Para iniciar o sistema localmente, execute:
echo        .\kore.bat dev
echo.
echo   2. Acesse no navegador:
echo        http://localhost:3000
echo.
echo   3. Abra esta pasta no Antigravity para trabalhar com IA.
echo      Ao finalizar uma etapa, envie suas alteracoes com:
echo        git add .
echo        git commit -m "descreva o que foi alterado"
echo        git push origin engenheiro
echo.
pause
