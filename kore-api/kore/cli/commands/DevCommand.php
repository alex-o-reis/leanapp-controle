<?php

require_once __DIR__ . '/../../Env.php';

class DevCommand extends Command
{
    protected string $description = "Inicia simultaneamente o servidor da API e do Frontend em modo desenvolvimento";

    public function handle(string $apiPort = "", string $frontPort = ""): void
    {
        $baseDir = dirname(dirname(dirname(dirname(__DIR__))));
        $apiDir = is_dir($baseDir . '/kore-api') ? $baseDir . '/kore-api' : dirname(dirname(dirname(__DIR__)));
        $frontDir = $baseDir . '/kore-front';

        Env::load($apiDir . '/.env');

        $apiPort = $apiPort ?: Env::get('API_PORT', '8000');
        $frontPort = $frontPort ?: Env::get('FRONT_PORT', '3000');

        $this->info("======================================================");
        $this->info("  Iniciando Kore Dev Server (Full-Stack Mode)");
        $this->info("======================================================");

        $hasFront = is_dir($frontDir);

        $this->info("  📡 API Backend : http://localhost:$apiPort");
        if ($hasFront) {
            $this->info("  🖥️  Frontend    : http://localhost:$frontPort");
        } else {
            $this->warn("  ℹ️  Frontend não detectado localmente (Modo Repositório de API Isolado)");
        }
        $this->info("");
        $this->info("Pressione Ctrl+C para encerrar.");
        $this->line();

        $routerScript = $apiDir . DIRECTORY_SEPARATOR . 'index.php';
        $routerArg = file_exists($routerScript) ? ' ' . escapeshellarg($routerScript) : '';

        // Se for Windows
        if (strtoupper(substr(PHP_OS, 0, 3)) === 'WIN') {
            if ($hasFront) {
                $cmdFront = "start /B php -S localhost:$frontPort -t " . escapeshellarg($frontDir);
                pclose(popen($cmdFront, "r"));
            }
            passthru("php -S localhost:$apiPort -t " . escapeshellarg($apiDir) . $routerArg);
        } else {
            // Linux/macOS
            if ($hasFront) {
                exec("php -S localhost:$frontPort -t " . escapeshellarg($frontDir) . " > /dev/null 2>&1 &");
            }
            passthru("php -S localhost:$apiPort -t " . escapeshellarg($apiDir) . $routerArg);
        }
    }
}