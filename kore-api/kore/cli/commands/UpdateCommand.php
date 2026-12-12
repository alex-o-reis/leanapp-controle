<?php

require_once __DIR__ . '/../../VersionRegistry.php';

/**
 * Comando CLI para atualizar o nucleo do Kore Framework de forma segura.
 *
 * Atualiza exclusivamente os arquivos do motor do framework (kore-api/kore,
 * kore-front/kore, executaveis CLI e manifesto da skill), preservando
 * integralmente o codigo userspace em app/, .env, bancos SQLite e templates.
 * Tambem consulta releases.json para impedir atualizacoes para versoes
 * bloqueadas por falhas graves de seguranca.
 */
class UpdateCommand extends Command
{
    protected string $description = "Atualiza o nucleo do Kore Framework de forma segura com verificacao de releases";

    /**
     * Ponto de entrada da CLI para o comando `kore update`.
     */
    public function handle(...$args): void
    {
        $options = $this->parseOptions($args);

        if ($options['help'])
        {
            $this->showUsage();
            return;
        }

        if ($options['only'] !== null && !in_array($options['only'], ['api', 'front'], true))
        {
            $this->error("Erro: Valor invalido para --only ('{$options['only']}'). Use 'api' ou 'front'.");
            exit(1);
        }

        $layout = $this->detectProjectLayout();
        $rootDir = $layout['rootDir'];
        $apiDir = $layout['apiDir'];
        $frontDir = $layout['frontDir'];

        $this->info("======================================================");
        $this->info("  Kore Framework Updater (Atualizacao Segura)");
        $this->info("======================================================");
        $this->line("  Modo do projeto : " . $layout['mode']);
        $this->line("  Versao atual    : v" . Kore::VERSION);
        $this->line("  Simulacao       : " . ($options['dryRun'] ? 'SIM (--dry-run)' : 'NAO (aplicacao real)'));
        $this->line();

        // 1. Trava de protecao para nao sobrescrever o proprio repositorio matriz do framework
        if ($this->isOfficialFrameworkRepo($rootDir) && !$options['force'])
        {
            $this->error("Bloqueado: este diretorio aponta para o repositorio oficial do Kore Framework.");
            $this->line("Para proteger alteracoes de desenvolvimento do nucleo, `kore update` e bloqueado por padrao aqui.");
            $this->line("Use --force apenas se tiver certeza absoluta do que esta fazendo.");
            exit(1);
        }

        // 2. Trava de working tree Git sujo (exige commit/stash antes em execucao real)
        $dirtyFiles = $this->getDirtyGitFiles($rootDir);
        if (!empty($dirtyFiles))
        {
            if ($options['dryRun'])
            {
                $this->warn("[AVISO] Existem " . count($dirtyFiles) . " alteracao(oes) nao commitada(s) no Git. Continuando por ser --dry-run.");
            }
            elseif (!$options['force'])
            {
                $this->error("Bloqueado: ha alteracoes nao commitadas no repositorio Git (" . count($dirtyFiles) . " arquivo(s)).");
                $this->line("Faca commit ou git stash antes de atualizar o framework (ou use --force).");
                exit(1);
            }
            else
            {
                $this->warn("[AVISO] Working tree Git sujo ignorado por --force.");
            }
        }

        // 3. Consulta releases.json para validar versoes seguras e bloqueios de seguranca
        $manifest = VersionRegistry::fetchManifest($options['manifest'], 10);
        if ($manifest !== null)
        {
            $currentBlocked = VersionRegistry::findBlockedEntry($manifest, Kore::VERSION);
            if ($currentBlocked !== null)
            {
                $this->error("[ALERTA DE SEGURANCA] A versao atual instalada (v" . Kore::VERSION . ") esta BLOQUEADA!");
                $this->error("  Motivo: " . $currentBlocked['reason']);
                $this->line();
            }
        }
        elseif (!$options['allowInsecure'])
        {
            $this->error("Erro: Nao foi possivel consultar releases.json para validar versoes seguras.");
            $this->line("Verifique sua conexao com a internet ou use --manifest=<caminho> / --allow-insecure.");
            exit(1);
        }
        else
        {
            $this->warn("[AVISO] releases.json indisponivel; prosseguindo sem validacao de seguranca por --allow-insecure.");
        }

        // 4. Define a referencia alvo (tag segura mais recente do manifesto ou --ref explicita)
        $targetRef = $options['ref'];
        $autoResolvedRef = false;
        if ($targetRef === null)
        {
            if ($manifest !== null)
            {
                $latestSafe = VersionRegistry::resolveLatestSafeRelease($manifest);
                if ($latestSafe !== null)
                {
                    $targetRef = (string) ($latestSafe['tag'] ?? ('v' . $latestSafe['version']));
                    $autoResolvedRef = true;
                }
            }

            if ($targetRef === null || trim($targetRef) === '')
            {
                $targetRef = 'main';
                $autoResolvedRef = true;
            }
        }

        // Bloqueia imediatamente caso --ref aponte para versao SemVer marcada como insegura
        if ($manifest !== null && VersionRegistry::isSemver($targetRef))
        {
            $this->abortIfBlockedVersion($manifest, $targetRef, $options['allowInsecure']);
        }

        $tempWorkDir = null;

        try
        {
            // 5. Obtem o pacote upstream (diretorio local via --source-dir ou ZIP oficial do GitHub)
            if ($options['sourceDir'] !== null)
            {
                $upstreamRoot = realpath($options['sourceDir']);
                if ($upstreamRoot === false || !is_dir($upstreamRoot))
                {
                    $this->error("Erro: Diretorio informado em --source-dir nao existe: {$options['sourceDir']}");
                    exit(1);
                }
                $this->line("Fonte upstream  : {$upstreamRoot} (--source-dir)");
            }
            else
            {
                $tempWorkDir = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'kore_update_' . date('Ymd_His') . '_' . substr(uniqid(), -5);
                $this->line("Baixando referencia '{$targetRef}' do repositorio oficial...");
                $upstreamRoot = $this->downloadAndExtractRef($targetRef, $autoResolvedRef, $tempWorkDir);
                if ($upstreamRoot === null)
                {
                    $this->error("Erro: Nao foi possivel baixar/extrair a referencia '{$targetRef}' de " . Kore::REPOSITORY);
                    exit(1);
                }
            }

            // 6. Segunda validacao de seguranca: inspeciona Kore::VERSION real do pacote baixado
            $upstreamKorePhp = $upstreamRoot . DIRECTORY_SEPARATOR . 'kore-api' . DIRECTORY_SEPARATOR . 'kore' . DIRECTORY_SEPARATOR . 'Kore.php';
            $incomingVersion = VersionRegistry::extractVersionFromKoreFile($upstreamKorePhp);

            if ($manifest !== null && $incomingVersion !== null)
            {
                $this->abortIfBlockedVersion($manifest, $incomingVersion, $options['allowInsecure']);

                // Valida requisito minimo de PHP declarado na release
                $releaseMeta = VersionRegistry::findRelease($manifest, $incomingVersion);
                $minPhp = is_array($releaseMeta) ? trim((string) ($releaseMeta['min_php'] ?? '')) : '';
                if ($minPhp !== '' && version_compare(PHP_VERSION, $minPhp, '<'))
                {
                    $this->error("Erro: A versao v{$incomingVersion} exige PHP >= {$minPhp} (ambiente atual: " . PHP_VERSION . ").");
                    exit(1);
                }
            }

            // Evita downgrade acidental sem --force
            if ($incomingVersion !== null && version_compare($incomingVersion, Kore::VERSION, '<'))
            {
                if ($options['dryRun'])
                {
                    $this->warn("[AVISO] A referencia alvo (v{$incomingVersion}) e anterior a versao atual (v" . Kore::VERSION . ").");
                }
                elseif (!$options['force'])
                {
                    $this->error("Bloqueado: A referencia alvo (v{$incomingVersion}) caracteriza downgrade da versao atual (v" . Kore::VERSION . ").");
                    $this->line("Use --force caso deseje realmente reverter para uma versao anterior.");
                    exit(1);
                }
            }

            $this->line("Versao alvo     : " . ($incomingVersion !== null ? "v{$incomingVersion}" : $targetRef));
            $this->line();

            // 7. Calcula plano estrito de arquivos do nucleo (nunca toca em app/, .env, database/ ou templates/)
            $plan = $this->buildSyncPlan($layout, $upstreamRoot, $options['only']);
            $alerts = $this->collectAdvisoryAlerts($layout, $upstreamRoot, $options['only']);

            $this->printPlanSummary($plan, $alerts);

            $totalChanges = count($plan['add']) + count($plan['update']) + count($plan['delete']);
            if ($totalChanges === 0)
            {
                $this->info("O nucleo do Kore Framework ja esta totalmente sincronizado com o alvo.");
                return;
            }

            if ($options['dryRun'])
            {
                $this->info("Simulacao concluida (--dry-run). Nenhum arquivo foi modificado.");
                return;
            }

            // 8. Cria backup automatico dos alvos locais antes de aplicar modificacoes
            $backupDir = null;
            if (!$options['noBackup'])
            {
                $backupDir = $this->createBackup($layout, $plan['managedTargets']);
                $this->line("Backup criado   : {$backupDir}");
            }

            // 9. Aplica mudancas e valida sintaxe PHP com rollback automatico em caso de erro
            try
            {
                $appliedPhpFiles = $this->applySyncPlan($plan);
                $this->validatePhpSyntax($appliedPhpFiles);
            }
            catch (Throwable $e)
            {
                $this->error("Falha durante a aplicacao da atualizacao: " . $e->getMessage());

                if ($backupDir !== null && is_dir($backupDir))
                {
                    $this->warn("Restaurando backup automatico para manter o projeto integro...");
                    $this->restoreBackup($backupDir, $layout['rootDir']);
                    $this->warn("Backup restaurado com sucesso.");
                }

                exit(1);
            }

            $this->line();
            $this->info("Atualizacao concluida com sucesso! (v" . Kore::VERSION . " -> " . ($incomingVersion !== null ? "v{$incomingVersion}" : $targetRef) . ")");
            $this->line("Proximos passos recomendados:");
            $this->line("  1. Revise as alteracoes: git diff --stat");
            $this->line("  2. Verifique a saude do ambiente: kore doctor");
            if (!empty($alerts))
            {
                $this->line("  3. Revise os avisos acima (.env.example / index.php) manualmente.");
            }
        }
        finally
        {
            // Limpa apenas diretorio temporario criado para download (nunca remove --source-dir)
            if ($tempWorkDir !== null && is_dir($tempWorkDir))
            {
                $this->deleteDirectory($tempWorkDir);
            }
        }
    }

    /**
     * Interpreta argumentos e flags passados pela linha de comando.
     */
    protected function parseOptions(array $args): array
    {
        $options = [
            'dryRun' => false,
            'ref' => null,
            'only' => null,
            'force' => false,
            'allowInsecure' => false,
            'noBackup' => false,
            'manifest' => null,
            'sourceDir' => null,
            'help' => false
        ];

        $total = count($args);
        for ($i = 0; $i < $total; $i++)
        {
            $arg = trim((string) $args[$i]);

            if ($arg === '--dry-run' || $arg === '--check')
            {
                $options['dryRun'] = true;
            }
            elseif ($arg === '--force')
            {
                $options['force'] = true;
            }
            elseif ($arg === '--allow-insecure')
            {
                $options['allowInsecure'] = true;
            }
            elseif ($arg === '--no-backup')
            {
                $options['noBackup'] = true;
            }
            elseif ($arg === '--help' || $arg === '-h')
            {
                $options['help'] = true;
            }
            elseif (str_starts_with($arg, '--ref='))
            {
                $options['ref'] = trim(substr($arg, 6));
            }
            elseif ($arg === '--ref' && isset($args[$i + 1]))
            {
                $options['ref'] = trim((string) $args[++$i]);
            }
            elseif (str_starts_with($arg, '--only='))
            {
                $options['only'] = strtolower(trim(substr($arg, 7)));
            }
            elseif ($arg === '--only' && isset($args[$i + 1]))
            {
                $options['only'] = strtolower(trim((string) $args[++$i]));
            }
            elseif (str_starts_with($arg, '--manifest='))
            {
                $options['manifest'] = trim(substr($arg, 11));
            }
            elseif ($arg === '--manifest' && isset($args[$i + 1]))
            {
                $options['manifest'] = trim((string) $args[++$i]);
            }
            elseif (str_starts_with($arg, '--source-dir='))
            {
                $options['sourceDir'] = trim(substr($arg, 13));
            }
            elseif ($arg === '--source-dir' && isset($args[$i + 1]))
            {
                $options['sourceDir'] = trim((string) $args[++$i]);
            }
        }

        return $options;
    }

    /**
     * Exibe instrucoes de uso do comando kore update.
     */
    protected function showUsage(): void
    {
        $this->info("Uso:");
        $this->line("  kore update [opcoes]");
        $this->line();
        $this->info("Opcoes:");
        $this->line("  --dry-run, --check       Simula a atualizacao sem alterar arquivos");
        $this->line("  --ref=<branch|tag|ver>   Define versao, tag ou branch alvo (padrao: latest segura)");
        $this->line("  --only=<api|front>       Atualiza apenas kore-api ou kore-front (monorepo)");
        $this->line("  --force                  Ignora working tree Git sujo, downgrade e trava de repo matriz");
        $this->line("  --allow-insecure         Permite ignorar bloqueios de seguranca (nao recomendado)");
        $this->line("  --no-backup              Nao gera backup previo em diretorio temporario");
        $this->line("  --manifest=<url|arquivo> Define fonte alternativa para releases.json");
        $this->line("  --source-dir=<diretorio> Usa diretorio local ja extraido como origem upstream");
        $this->line();
    }

    /**
     * Detecta se o projeto atual e Monorepo ou Multi-Repo API isolada.
     */
    protected function detectProjectLayout(): array
    {
        // __DIR__ aponta para <apiDir>/kore/cli/commands
        $apiDir = realpath(__DIR__ . '/../../..');
        $parentDir = realpath($apiDir . '/..');

        $isMonorepo = ($parentDir !== false && basename($apiDir) === 'kore-api' && is_dir($parentDir . DIRECTORY_SEPARATOR . 'kore-api' . DIRECTORY_SEPARATOR . 'kore'));

        if ($isMonorepo)
        {
            $frontCandidate = $parentDir . DIRECTORY_SEPARATOR . 'kore-front';
            return [
                'mode' => 'monorepo',
                'rootDir' => $parentDir,
                'apiDir' => $apiDir,
                'frontDir' => is_dir($frontCandidate) ? $frontCandidate : null
            ];
        }

        return [
            'mode' => 'multi-repo-api',
            'rootDir' => $apiDir,
            'apiDir' => $apiDir,
            'frontDir' => null
        ];
    }

    /**
     * Verifica via Git se o diretorio atual corresponde ao proprio repositorio oficial do framework.
     */
    protected function isOfficialFrameworkRepo(string $rootDir): bool
    {
        if (!is_dir($rootDir . DIRECTORY_SEPARATOR . '.git'))
        {
            return false;
        }

        $res = $this->runShellCommand('git -C ' . escapeshellarg($rootDir) . ' remote get-url origin');
        if ($res['code'] !== 0)
        {
            return false;
        }

        return (bool) preg_match('#github\.com[:/]alex-o-reis/kore-framework(?:\.git)?\s*$#i', trim($res['output']));
    }

    /**
     * Retorna lista de arquivos modificados ou nao rastreados no Git do projeto.
     */
    protected function getDirtyGitFiles(string $rootDir): array
    {
        if (!is_dir($rootDir . DIRECTORY_SEPARATOR . '.git'))
        {
            return [];
        }

        $res = $this->runShellCommand('git -C ' . escapeshellarg($rootDir) . ' status --porcelain');
        if ($res['code'] !== 0 || trim($res['output']) === '')
        {
            return [];
        }

        $lines = preg_split('/\r\n|\r|\n/', trim($res['output']));
        return array_values(array_filter($lines, static fn ($line) => trim($line) !== ''));
    }

    /**
     * Aborta a operacao se a versao alvo constar na lista de versoes bloqueadas por seguranca.
     */
    protected function abortIfBlockedVersion(array $manifest, string $version, bool $allowInsecure): void
    {
        $blocked = VersionRegistry::findBlockedEntry($manifest, $version);
        if ($blocked === null)
        {
            return;
        }

        $this->error("======================================================");
        $this->error("  BLOQUEIO DE SEGURANCA: Versao v{$blocked['version']} impedida!");
        $this->error("======================================================");
        $this->error("  Severidade : " . strtoupper($blocked['severity']));
        $this->error("  Motivo     : " . $blocked['reason']);
        if ($blocked['advisory'] !== '')
        {
            $this->error("  Advisory   : " . $blocked['advisory']);
        }
        if ($blocked['fixed_in'] !== '')
        {
            $this->line("  Corrigida na versao: v" . $blocked['fixed_in']);
        }
        $this->line();

        if ($allowInsecure)
        {
            $this->warn("[AVISO CRITICO] Bloqueio de seguranca ignorado manualmente via --allow-insecure.");
            return;
        }

        $this->line("Atualizacao abortada por seguranca. Use `kore update` (sem --ref) para ir para a release segura mais recente.");
        exit(1);
    }

    /**
     * Baixa o arquivo ZIP da referencia no GitHub e extrai para um diretorio temporario.
     */
    protected function downloadAndExtractRef(string $targetRef, bool $allowMainFallback, string $workDir): ?string
    {
        if (!class_exists('ZipArchive'))
        {
            $this->error("Erro: A extensao PHP 'zip' (ZipArchive) e obrigatoria para baixar atualizacoes.");
            return null;
        }

        $urls = $this->buildCandidateZipUrls($targetRef, $allowMainFallback);
        $zipData = null;

        foreach ($urls as $url)
        {
            $context = stream_context_create([
                'http' => [
                    'method' => 'GET',
                    'timeout' => 30,
                    'follow_location' => 1,
                    'header' => "User-Agent: Kore-CLI/" . Kore::VERSION . "\r\n"
                ]
            ]);

            $downloaded = @file_get_contents($url, false, $context);
            if (is_string($downloaded) && strlen($downloaded) > 100)
            {
                $zipData = $downloaded;
                break;
            }
        }

        if ($zipData === null)
        {
            return null;
        }

        @mkdir($workDir, 0777, true);
        $zipFile = $workDir . DIRECTORY_SEPARATOR . 'release.zip';
        $extractDir = $workDir . DIRECTORY_SEPARATOR . 'extracted';

        file_put_contents($zipFile, $zipData);

        $zip = new ZipArchive();
        if ($zip->open($zipFile) !== true)
        {
            return null;
        }

        $zip->extractTo($extractDir);
        $zip->close();
        @unlink($zipFile);

        $entries = scandir($extractDir);
        foreach ($entries as $entry)
        {
            if ($entry !== '.' && $entry !== '..' && is_dir($extractDir . DIRECTORY_SEPARATOR . $entry))
            {
                return $extractDir . DIRECTORY_SEPARATOR . $entry;
            }
        }

        return null;
    }

    /**
     * Monta lista ordenada de URLs ZIP candidatas no GitHub para tags e branches.
     */
    protected function buildCandidateZipUrls(string $targetRef, bool $allowMainFallback): array
    {
        $base = Kore::REPOSITORY . '/archive';
        $urls = [];

        if (VersionRegistry::isSemver($targetRef))
        {
            $norm = VersionRegistry::normalizeVersion($targetRef);
            $urls[] = "{$base}/refs/tags/v{$norm}.zip";
            $urls[] = "{$base}/refs/tags/{$norm}.zip";
            if ($allowMainFallback)
            {
                $urls[] = "{$base}/refs/heads/main.zip";
            }
        }
        else
        {
            $cleanRef = trim($targetRef);
            $urls[] = "{$base}/refs/heads/{$cleanRef}.zip";
            $urls[] = "{$base}/refs/tags/{$cleanRef}.zip";
        }

        return array_values(array_unique($urls));
    }

    /**
     * Calcula todos os arquivos que serao adicionados, atualizados ou removidos estritamente no nucleo.
     */
    protected function buildSyncPlan(array $layout, string $upstreamRoot, ?string $only): array
    {
        $rootDir = $layout['rootDir'];
        $apiDir = $layout['apiDir'];
        $frontDir = $layout['frontDir'];

        $managedDirs = [];
        $managedFiles = [];
        $managedTargets = [];

        // 1. Nucleo da API (kore-api/kore e kore-api/kore.php)
        if ($only !== 'front')
        {
            $upApiCore = $upstreamRoot . DIRECTORY_SEPARATOR . 'kore-api' . DIRECTORY_SEPARATOR . 'kore';
            $locApiCore = $apiDir . DIRECTORY_SEPARATOR . 'kore';
            if (is_dir($upApiCore))
            {
                $managedDirs[] = ['src' => $upApiCore, 'dst' => $locApiCore];
                $managedTargets[] = $locApiCore;
            }

            $upKorePhp = $upstreamRoot . DIRECTORY_SEPARATOR . 'kore-api' . DIRECTORY_SEPARATOR . 'kore.php';
            $locKorePhp = $apiDir . DIRECTORY_SEPARATOR . 'kore.php';
            if (is_file($upKorePhp))
            {
                $managedFiles[] = ['src' => $upKorePhp, 'dst' => $locKorePhp];
                $managedTargets[] = $locKorePhp;
            }
        }

        // 2. Nucleo do Frontend e scripts da raiz (apenas em monorepo)
        if ($layout['mode'] === 'monorepo')
        {
            if ($only !== 'api' && $frontDir !== null)
            {
                $upFrontCore = $upstreamRoot . DIRECTORY_SEPARATOR . 'kore-front' . DIRECTORY_SEPARATOR . 'kore';
                $locFrontCore = $frontDir . DIRECTORY_SEPARATOR . 'kore';
                if (is_dir($upFrontCore))
                {
                    $managedDirs[] = ['src' => $upFrontCore, 'dst' => $locFrontCore];
                    $managedTargets[] = $locFrontCore;
                }
            }

            if ($only === null)
            {
                foreach (['kore', 'kore.bat'] as $binName)
                {
                    $upBin = $upstreamRoot . DIRECTORY_SEPARATOR . $binName;
                    $locBin = $rootDir . DIRECTORY_SEPARATOR . $binName;
                    if (is_file($upBin) && is_file($locBin))
                    {
                        $managedFiles[] = ['src' => $upBin, 'dst' => $locBin];
                        $managedTargets[] = $locBin;
                    }
                }

                $upSkill = $upstreamRoot . DIRECTORY_SEPARATOR . 'skills' . DIRECTORY_SEPARATOR . 'kore-framework';
                $locSkill = $rootDir . DIRECTORY_SEPARATOR . 'skills' . DIRECTORY_SEPARATOR . 'kore-framework';
                if (is_dir($upSkill) && is_dir($locSkill))
                {
                    $managedDirs[] = ['src' => $upSkill, 'dst' => $locSkill];
                    $managedTargets[] = $locSkill;
                }
            }
        }

        $add = [];
        $update = [];
        $delete = [];

        // Compara cada diretorio gerenciado por hash SHA-256
        foreach ($managedDirs as $pair)
        {
            $srcFiles = $this->collectDirectoryFiles($pair['src']);
            $dstFiles = $this->collectDirectoryFiles($pair['dst']);

            foreach ($srcFiles as $rel => $srcPath)
            {
                $dstPath = $pair['dst'] . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $rel);
                $label = $this->toRelativeLabel($dstPath, $rootDir);

                if (!isset($dstFiles[$rel]))
                {
                    $add[] = ['src' => $srcPath, 'dst' => $dstPath, 'label' => $label];
                }
                elseif ($this->hashNormalizedFile($srcPath) !== $this->hashNormalizedFile($dstPath))
                {
                    $update[] = ['src' => $srcPath, 'dst' => $dstPath, 'label' => $label];
                }
            }

            foreach ($dstFiles as $rel => $dstPath)
            {
                if (!isset($srcFiles[$rel]))
                {
                    $delete[] = [
                        'dst' => $dstPath,
                        'baseDir' => $pair['dst'],
                        'label' => $this->toRelativeLabel($dstPath, $rootDir)
                    ];
                }
            }
        }

        // Compara arquivos individuais gerenciados
        foreach ($managedFiles as $pair)
        {
            $label = $this->toRelativeLabel($pair['dst'], $rootDir);
            if (!is_file($pair['dst']))
            {
                $add[] = ['src' => $pair['src'], 'dst' => $pair['dst'], 'label' => $label];
            }
            elseif ($this->hashNormalizedFile($pair['src']) !== $this->hashNormalizedFile($pair['dst']))
            {
                $update[] = ['src' => $pair['src'], 'dst' => $pair['dst'], 'label' => $label];
            }
        }

        return [
            'add' => $add,
            'update' => $update,
            'delete' => $delete,
            'managedTargets' => $managedTargets
        ];
    }

    /**
     * Coleta avisos informativos sobre .env.example e index.php sem jamais sobrescreve-los.
     */
    protected function collectAdvisoryAlerts(array $layout, string $upstreamRoot, ?string $only): array
    {
        $alerts = [];

        if ($only === 'front')
        {
            return $alerts;
        }

        $apiDir = $layout['apiDir'];

        // 1. Verifica novas chaves em .env.example que ainda nao existem no .env local
        $upEnvExample = $upstreamRoot . DIRECTORY_SEPARATOR . 'kore-api' . DIRECTORY_SEPARATOR . '.env.example';
        $locEnv = $apiDir . DIRECTORY_SEPARATOR . '.env';
        if (is_file($upEnvExample) && is_file($locEnv))
        {
            $exampleKeys = $this->parseEnvKeys($upEnvExample);
            $localKeys = $this->parseEnvKeys($locEnv);
            $missingKeys = array_values(array_diff($exampleKeys, $localKeys));

            if (!empty($missingKeys))
            {
                $alerts[] = "Novas chaves em kore-api/.env.example ausentes no seu .env: " . implode(', ', $missingKeys);
            }
        }

        // 2. Verifica se kore-api/index.php teve mudancas estruturais upstream
        $upIndex = $upstreamRoot . DIRECTORY_SEPARATOR . 'kore-api' . DIRECTORY_SEPARATOR . 'index.php';
        $locIndex = $apiDir . DIRECTORY_SEPARATOR . 'index.php';
        if (is_file($upIndex) && is_file($locIndex))
        {
            if ($this->hashNormalizedFile($upIndex) !== $this->hashNormalizedFile($locIndex))
            {
                $alerts[] = "O arquivo kore-api/index.php possui alteracoes no upstream (preservado localmente; revise manualmente se necessario).";
            }
        }

        return $alerts;
    }

    /**
     * Imprime o plano detalhado de arquivos afetados e os alertas de revisao.
     */
    protected function printPlanSummary(array $plan, array $alerts): void
    {
        $this->info("Resumo das alteracoes planejadas (apenas nucleo do framework):");
        $this->line("  + Adicionar : " . count($plan['add']));
        $this->line("  ~ Atualizar : " . count($plan['update']));
        $this->line("  - Remover   : " . count($plan['delete']));
        $this->line();

        foreach ($plan['add'] as $item)
        {
            $this->info("  [+] " . $item['label']);
        }
        foreach ($plan['update'] as $item)
        {
            $this->warn("  [~] " . $item['label']);
        }
        foreach ($plan['delete'] as $item)
        {
            $this->error("  [-] " . $item['label']);
        }

        if (!empty($alerts))
        {
            $this->line();
            $this->warn("Avisos para revisao manual (arquivos preservados intactos):");
            foreach ($alerts as $alert)
            {
                $this->warn("  [!] " . $alert);
            }
        }

        $this->line();
    }

    /**
     * Cria copia de seguranca dos arquivos/diretorios gerenciados antes da substituicao.
     */
    protected function createBackup(array $layout, array $managedTargets): string
    {
        $backupRoot = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'kore-backup-' . date('Ymd_His') . '-' . substr(uniqid(), -5);
        @mkdir($backupRoot, 0777, true);

        $rootDir = $layout['rootDir'];

        foreach ($managedTargets as $targetPath)
        {
            $rel = $this->toRelativeLabel($targetPath, $rootDir);
            $destPath = $backupRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $rel);

            if (is_dir($targetPath))
            {
                $this->copyDirectory($targetPath, $destPath);
            }
            elseif (is_file($targetPath))
            {
                @mkdir(dirname($destPath), 0777, true);
                @copy($targetPath, $destPath);
            }
        }

        return $backupRoot;
    }

    /**
     * Restaura o backup para o diretorio raiz do projeto caso ocorra erro na atualizacao.
     */
    protected function restoreBackup(string $backupRoot, string $rootDir): void
    {
        $files = $this->collectDirectoryFiles($backupRoot);
        foreach ($files as $rel => $srcPath)
        {
            $dstPath = $rootDir . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $rel);
            @mkdir(dirname($dstPath), 0777, true);
            @copy($srcPath, $dstPath);
        }
    }

    /**
     * Executa copias e remocoes planejadas no disco e retorna lista de arquivos PHP atualizados.
     */
    protected function applySyncPlan(array $plan): array
    {
        $updatedPhpFiles = [];

        foreach (array_merge($plan['add'], $plan['update']) as $item)
        {
            $parent = dirname($item['dst']);
            if (!is_dir($parent) && !@mkdir($parent, 0777, true) && !is_dir($parent))
            {
                throw new RuntimeException("Nao foi possivel criar o diretorio: {$parent}");
            }

            if (!@copy($item['src'], $item['dst']))
            {
                throw new RuntimeException("Falha ao copiar arquivo para: {$item['dst']}");
            }

            if (str_ends_with(strtolower($item['dst']), '.php'))
            {
                $updatedPhpFiles[] = $item['dst'];
            }
        }

        foreach ($plan['delete'] as $item)
        {
            if (is_file($item['dst']) && !@unlink($item['dst']))
            {
                throw new RuntimeException("Falha ao remover arquivo obsoleto: {$item['dst']}");
            }

            $this->pruneEmptyParents(dirname($item['dst']), $item['baseDir']);
        }

        return $updatedPhpFiles;
    }

    /**
     * Valida sintaxe PHP (php -l) de todos os arquivos PHP criados ou atualizados.
     */
    protected function validatePhpSyntax(array $phpFiles): void
    {
        foreach ($phpFiles as $file)
        {
            $res = $this->runShellCommand(escapeshellarg(PHP_BINARY) . ' -l ' . escapeshellarg($file));
            if ($res['code'] !== 0)
            {
                throw new RuntimeException("Erro de sintaxe PHP em {$file}: " . trim($res['output']));
            }
        }
    }

    /**
     * Lista todos os arquivos de um diretorio indexados por caminho relativo com "/".
     */
    protected function collectDirectoryFiles(string $dir): array
    {
        $result = [];
        if (!is_dir($dir))
        {
            return $result;
        }

        $normalizedBase = rtrim(str_replace('\\', '/', $dir), '/');
        $iterator = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS)
        );

        foreach ($iterator as $fileInfo)
        {
            if ($fileInfo->isFile())
            {
                $full = str_replace('\\', '/', $fileInfo->getPathname());
                $rel = ltrim(substr($full, strlen($normalizedBase)), '/');
                $result[$rel] = $fileInfo->getPathname();
            }
        }

        ksort($result);
        return $result;
    }

    /**
     * Calcula SHA-256 normalizando CRLF para LF para evitar falsos positivos entre Windows e Linux.
     */
    protected function hashNormalizedFile(string $path): string
    {
        $raw = @file_get_contents($path);
        if (!is_string($raw))
        {
            return '';
        }

        // Normaliza apenas arquivos textuais comuns para comparar conteudo real
        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        if (in_array($ext, ['php', 'js', 'css', 'html', 'md', 'json', 'txt', 'bat', 'sh', ''], true))
        {
            $raw = str_replace("\r\n", "\n", $raw);
        }

        return hash('sha256', $raw);
    }

    /**
     * Extrai nomes de variaveis definidas em um arquivo .env ou .env.example.
     */
    protected function parseEnvKeys(string $envFile): array
    {
        $content = @file_get_contents($envFile);
        if (!is_string($content))
        {
            return [];
        }

        $keys = [];
        $lines = preg_split('/\r\n|\r|\n/', $content);
        foreach ($lines as $line)
        {
            $trimmed = trim($line);
            if ($trimmed === '' || str_starts_with($trimmed, '#'))
            {
                continue;
            }

            if (preg_match('/^([A-Za-z0-9_]+)\s*=/', $trimmed, $matches))
            {
                $keys[] = $matches[1];
            }
        }

        return array_values(array_unique($keys));
    }

    /**
     * Converte caminho absoluto em rotulo relativo a raiz do projeto.
     */
    protected function toRelativeLabel(string $path, string $rootDir): string
    {
        $normPath = str_replace('\\', '/', $path);
        $normRoot = rtrim(str_replace('\\', '/', $rootDir), '/');

        if (str_starts_with($normPath, $normRoot . '/'))
        {
            return substr($normPath, strlen($normRoot) + 1);
        }

        return $normPath;
    }

    /**
     * Remove pastas vazias apos exclusao de arquivos obsoletos sem sair da pasta gerenciada.
     */
    protected function pruneEmptyParents(string $dir, string $stopAt): void
    {
        $normStop = rtrim(str_replace('\\', '/', $stopAt), '/');
        $current = $dir;

        while (true)
        {
            $normCur = rtrim(str_replace('\\', '/', $current), '/');
            if ($normCur === '' || $normCur === $normStop || !str_starts_with($normCur, $normStop . '/'))
            {
                break;
            }

            if (!is_dir($current))
            {
                break;
            }

            $items = scandir($current);
            if ($items === false || count(array_diff($items, ['.', '..'])) > 0)
            {
                break;
            }

            @rmdir($current);
            $current = dirname($current);
        }
    }

    /**
     * Copia recursivamente um diretorio para destino de backup.
     */
    protected function copyDirectory(string $src, string $dst): void
    {
        @mkdir($dst, 0777, true);
        $files = $this->collectDirectoryFiles($src);
        foreach ($files as $rel => $srcPath)
        {
            $dstPath = $dst . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $rel);
            @mkdir(dirname($dstPath), 0777, true);
            @copy($srcPath, $dstPath);
        }
    }

    /**
     * Remove recursivamente um diretorio temporario.
     */
    protected function deleteDirectory(string $dir): void
    {
        if (!is_dir($dir))
        {
            return;
        }

        $items = array_diff(scandir($dir), ['.', '..']);
        foreach ($items as $item)
        {
            $full = $dir . DIRECTORY_SEPARATOR . $item;
            if (is_dir($full))
            {
                $this->deleteDirectory($full);
            }
            else
            {
                @unlink($full);
            }
        }

        @rmdir($dir);
    }

    /**
     * Executa um comando de shell capturando stdout, stderr e codigo de retorno.
     */
    protected function runShellCommand(string $command): array
    {
        $outputLines = [];
        $exitCode = 0;
        @exec($command . ' 2>&1', $outputLines, $exitCode);

        return [
            'code' => $exitCode,
            'output' => implode("\n", $outputLines)
        ];
    }
}
