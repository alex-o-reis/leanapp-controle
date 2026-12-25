@echo off
setlocal
cd /d "%~dp0"

set "MSG=%~1"
if "%MSG%"=="" (
    for /f "tokens=1-3 delims=/ " %%a in ("%date%") do set "DATA_HOJE=%%c-%%b-%%a"
    set "MSG=chore(controle): atualizacao automatica do modulo Controle"
)

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$branch = (git rev-parse --abbrev-ref HEAD).Trim();" ^
    "if ($branch -ne 'engenheiro') { Write-Host 'ERRO: Este script so publica a partir da branch engenheiro. Branch atual:' $branch; exit 1 }" ^
    "Write-Host '1/3 Sincronizando kore-front -> docs...';" ^
    "Copy-Item 'kore-front\app\config.js' 'docs\app\config.js' -Force;" ^
    "Copy-Item 'kore-front\app\renderers\*.js' 'docs\app\renderers\' -Force;" ^
    "Copy-Item 'kore-front\app\services\*.js' 'docs\app\services\' -Force;" ^
    "Copy-Item 'kore-front\app\controllers\*.js' 'docs\app\controllers\' -Force;" ^
    "Copy-Item 'kore-front\app\views\*.js' 'docs\app\views\' -Force;" ^
    "Copy-Item 'kore-front\templates\leanapp\template.html' 'docs\templates\leanapp\template.html' -Force;" ^
    "Copy-Item 'kore-front\templates\leanapp\css\leanapp-theme.css' 'docs\templates\leanapp\css\leanapp-theme.css' -Force;" ^
    "Copy-Item 'kore-front\templates\leanapp\css\tokens.css' 'docs\templates\leanapp\css\tokens.css' -Force;" ^
    "$changes = git status --porcelain;" ^
    "if (-not $changes) { Write-Host 'Nenhuma alteracao pendente para enviar ao GitHub.'; exit 0 }" ^
    "Write-Host '2/3 Criando commit na branch engenheiro...';" ^
    "git add -A;" ^
    "git commit -m $env:MSG;" ^
    "if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }" ^
    "Write-Host '3/3 Enviando para origin/engenheiro...';" ^
    "$pushOut = git push origin engenheiro 2>&1;" ^
    "$pushExit = $LASTEXITCODE;" ^
    "$pushOut | ForEach-Object { ($_ -replace 'github_pat_[^@]+', 'github_pat_REDACTED') } | Write-Host;" ^
    "if ($pushExit -ne 0) { exit $pushExit }" ^
    "Write-Host 'Publicacao concluida com sucesso na branch engenheiro!'"

exit /b %ERRORLEVEL%
