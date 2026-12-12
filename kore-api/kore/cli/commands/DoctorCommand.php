<?php

require_once __DIR__ . '/../../VersionRegistry.php';

class DoctorCommand extends Command
{
    protected string $description = "Verifica os requisitos e a saude do ambiente de desenvolvimento";

    public function handle(): void
    {
        $this->info("Executando Kore Doctor — Diagnostico do Ambiente...\n");

        // 1. Versao do PHP
        $phpVersion = phpversion();
        if (version_compare($phpVersion, '8.1.0', '>=')) {
            $this->info("  [OK] Versao do PHP: $phpVersion");
        } else {
            $this->error("  [FALHA] Versao do PHP ($phpVersion). Requerido >= 8.1.0");
        }

        // 2. Extensoes necessarias
        $extensions = ['pdo', 'pdo_mysql', 'json', 'mbstring', 'curl'];
        foreach ($extensions as $ext) {
            if (extension_loaded($ext)) {
                $this->info("  [OK] Extensao PHP: $ext");
            } else {
                $this->warn("  [AVISO] Extensao PHP '$ext' nao encontrada.");
            }
        }

        // 3. Conexao com Banco de Dados e Multi-Tenancy
        $tenantMode = class_exists('TenantContext') ? TenantContext::mode() : 'standalone';
        $activeTenant = class_exists('TenantContext') ? TenantContext::id() : ($GLOBALS['active_tenant'] ?? 'default');
        $this->info("  [INFO] TENANT_MODE: $tenantMode | Tenant ativo: $activeTenant");

        try {
            if (class_exists('Model') && Model::getPdo()) {
                $db = $GLOBALS['active_tenant_db'] ?? 'desconhecido';
                $this->info("  [OK] Conexao com Banco de Dados estabelecida ($db)");
            } else {
                $this->warn("  [AVISO] Conexao com banco nao inicializada ou banco indisponivel.");
            }
        } catch (Exception $e) {
            $this->error("  [ERRO] Falha no banco: " . $e->getMessage());
        }

        // 4. Estrutura de pastas
        $paths = [
            'kore-api/app/controllers' => __DIR__ . '/../../../app/controllers',
            'kore-api/app/models' => __DIR__ . '/../../../app/models',
            'kore-api/app/traits' => __DIR__ . '/../../../app/traits',
            'kore-front/kore' => __DIR__ . '/../../../../kore-front/kore'
        ];

        foreach ($paths as $name => $path)
        {
            if (is_dir($path))
            {
                $this->info("  [OK] Diretorio: $name");
            }
            else
            {
                $this->warn("  [AVISO] Diretorio ausente: $name");
            }
        }

        // 5. Verificacao de Versao e Seguranca (releases.json)
        $manifest = VersionRegistry::fetchManifest(null, 5);
        if ($manifest === null)
        {
            $this->warn("  [AVISO] Nao foi possivel consultar releases.json online (verificacao de versao ignorada).");
        }
        else
        {
            $blocked = VersionRegistry::findBlockedEntry($manifest, Kore::VERSION);
            if ($blocked !== null)
            {
                $this->error("  [ERRO] ALERTA DE SEGURANCA: A versao instalada (" . Kore::VERSION . ") esta BLOQUEADA!");
                $this->error("         Motivo: " . $blocked['reason']);
                if ($blocked['fixed_in'] !== '')
                {
                    $this->error("         Versao corrigida: v" . $blocked['fixed_in'] . " — Execute: kore update");
                }
            }
            else
            {
                $latestSafe = VersionRegistry::resolveLatestSafeRelease($manifest);
                $latestVer = $latestSafe ? VersionRegistry::normalizeVersion((string) ($latestSafe['version'] ?? '')) : '';

                if ($latestVer !== '' && version_compare($latestVer, Kore::VERSION, '>'))
                {
                    $this->warn("  [AVISO] Nova versao segura disponivel: v{$latestVer} (atual: v" . Kore::VERSION . "). Execute: kore update --dry-run");
                }
                else
                {
                    $this->info("  [OK] Versao do Kore Framework: v" . Kore::VERSION . " (atualizada e segura)");
                }
            }
        }

        $this->line();
        $this->info("Diagnostico finalizado com sucesso!");
    }
}