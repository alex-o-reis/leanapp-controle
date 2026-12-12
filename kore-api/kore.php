#!/usr/bin/env php
<?php

if (php_sapi_name() !== 'cli') {
    die("A CLI do Kore Framework só pode ser executada via linha de comando.\n");
}

// Extrai --tenant=<slug> ou --tenant <slug> antes de inicializar o banco
$rawArgv = $_SERVER['argv'] ?? [];
$cleanArgv = [];
$scriptName = array_shift($rawArgv);
if ($scriptName !== null) {
    $cleanArgv[] = $scriptName;
}

$total = count($rawArgv);
for ($i = 0; $i < $total; $i++) {
    $arg = (string) $rawArgv[$i];
    if (str_starts_with($arg, '--tenant=')) {
        $tenantSlug = strtolower(trim(substr($arg, 9)));
        if ($tenantSlug !== '') {
            putenv("KORE_TENANT={$tenantSlug}");
            $_ENV['KORE_TENANT'] = $tenantSlug;
            $_SERVER['KORE_TENANT'] = $tenantSlug;
        }
        continue;
    }
    if ($arg === '--tenant' && isset($rawArgv[$i + 1])) {
        $tenantSlug = strtolower(trim((string) $rawArgv[$i + 1]));
        if ($tenantSlug !== '') {
            putenv("KORE_TENANT={$tenantSlug}");
            $_ENV['KORE_TENANT'] = $tenantSlug;
            $_SERVER['KORE_TENANT'] = $tenantSlug;
        }
        $i++;
        continue;
    }
    $cleanArgv[] = $arg;
}

$_SERVER['argv'] = $cleanArgv;
$cliCommand = $cleanArgv[1] ?? 'help';
if (!defined('KORE_CLI_COMMAND')) {
    define('KORE_CLI_COMMAND', $cliCommand);
}

if (file_exists(__DIR__ . '/app/config/database.php')) {
    require_once __DIR__ . '/app/config/database.php';
}
require_once __DIR__ . '/kore/Kore.php';
require_once __DIR__ . '/kore/cli/Kernel.php';

$kernel = new Kernel();
$kernel->handle($_SERVER['argv']);
