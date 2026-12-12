<?php

/**
 * Parser leve de .env para o Kore Frontend (sem sobrescrever variáveis de ambiente já definidas).
 */
$koreFrontEnv = [];
$envFile = __DIR__ . '/.env';
if (is_file($envFile)) {
    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) {
            continue;
        }
        if (str_contains($line, '=')) {
            [$k, $v] = explode('=', $line, 2);
            $k = trim($k);
            $v = trim($v);
            if (preg_match('/^"(.*)"$/', $v, $m) || preg_match("/^'(.*)'$/", $v, $m)) {
                $v = $m[1];
            }
            $koreFrontEnv[$k] = $v;
        }
    }
}

$getFrontEnv = static function (string $key, ?string $default = null) use ($koreFrontEnv): ?string {
    $sys = getenv($key);
    if ($sys !== false) {
        return (string) $sys;
    }
    return array_key_exists($key, $koreFrontEnv) ? (string) $koreFrontEnv[$key] : $default;
};

$host = (string) ($_SERVER['HTTP_HOST'] ?? 'localhost');
$hostNoPort = strtolower(rtrim(explode(':', trim($host))[0], '.'));
$isLocalhost = (
    $hostNoPort === 'localhost' ||
    str_starts_with($hostNoPort, '127.') ||
    str_starts_with($hostNoPort, '::1') ||
    $hostNoPort === '[::1]'
);

$tenantMode = strtolower(trim((string) $getFrontEnv('TENANT_MODE', 'standalone')));
$tenantMode = $tenantMode === 'subdomain' ? 'subdomain' : 'standalone';
$baseDomain = strtolower(rtrim(explode(':', trim((string) $getFrontEnv('APP_BASE_DOMAIN', '')))[0], '.'));
$reservedRaw = (string) $getFrontEnv('TENANT_RESERVED_SUBDOMAINS', 'www,api,db,mail,admin,app,cdn,static,status,ns1,ns2,ns3');
$reservedSubs = array_filter(array_map(static fn($s) => strtolower(trim($s)), explode(',', $reservedRaw)), static fn($s) => $s !== '');
$allowQueryOverride = strtolower((string) $getFrontEnv('TENANT_ALLOW_QUERY_OVERRIDE', 'false')) === 'true';

$tenant = 'default';
$tenantOverride = '';
$isTenantSubdomain = false;

$isValidTenantSlug = static function (string $slug): bool {
    return preg_match('/^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/', $slug) === 1;
};

if ($tenantMode === 'subdomain') {
    if ($allowQueryOverride && !empty($_GET['tenant'])) {
        $qTenant = strtolower(trim((string) $_GET['tenant']));
        if ($isValidTenantSlug($qTenant) && !in_array($qTenant, $reservedSubs, true) && !str_ends_with($qTenant, '-api')) {
            $tenant = $qTenant;
            $tenantOverride = $qTenant;
            $isTenantSubdomain = true;
        }
    } elseif (!$isLocalhost && filter_var($hostNoPort, FILTER_VALIDATE_IP) === false) {
        $sub = null;
        if ($baseDomain !== '') {
            if ($hostNoPort !== $baseDomain && str_ends_with($hostNoPort, '.' . $baseDomain)) {
                $left = substr($hostNoPort, 0, -strlen('.' . $baseDomain));
                if ($left !== '' && !str_contains($left, '.')) {
                    $sub = $left;
                }
            }
        } else {
            $compoundTlds = [
                'com.br', 'net.br', 'org.br', 'gov.br', 'edu.br', 'adv.br',
                'co.uk', 'org.uk', 'com.au', 'com.ar', 'com.mx', 'com.pt',
            ];
            $parts = explode('.', $hostNoPort);
            $isCompound = false;
            foreach ($compoundTlds as $tld) {
                if ($hostNoPort === $tld || str_ends_with($hostNoPort, '.' . $tld)) {
                    $isCompound = true;
                    break;
                }
            }
            $expectedParts = $isCompound ? 4 : 3;
            if (count($parts) === $expectedParts) {
                $sub = $parts[0];
            }
        }

        if ($sub !== null && $isValidTenantSlug($sub) && !in_array($sub, $reservedSubs, true) && !str_ends_with($sub, '-api')) {
            $tenant = $sub;
            $isTenantSubdomain = true;
        }
    }
}

$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || strtolower((string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
$scheme = $isHttps ? 'https' : 'http';

$rawApiUrl = trim((string) $getFrontEnv('API_URL', $isLocalhost ? 'http://localhost:8000/' : 'auto'));
if (strtolower($rawApiUrl) === 'auto' || $rawApiUrl === '') {
    if ($isLocalhost) {
        $resolvedApiUrl = 'http://localhost:8000/';
    } elseif ($isTenantSubdomain && $baseDomain !== '') {
        $resolvedApiUrl = "{$scheme}://{$tenant}-api.{$baseDomain}/";
    } elseif ($baseDomain !== '') {
        $resolvedApiUrl = "{$scheme}://api.{$baseDomain}/";
    } else {
        $resolvedApiUrl = "{$scheme}://{$hostNoPort}/";
    }
} else {
    $resolvedApiUrl = str_replace('{tenant}', $tenant, $rawApiUrl);
    $resolvedApiUrl = rtrim($resolvedApiUrl, '/') . '/';
}

// Cookie de sessão estritamente host-only (nunca compartilhado entre subdomínios)
if (session_status() === PHP_SESSION_NONE && !headers_sent()) {
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'domain' => '',
        'secure' => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

$_SESSION['tenant'] = $tenant;

define('KORE_VERSION', $isLocalhost ? time() : '1.0.0');
define('IS_LOCAL', $isLocalhost);
define('TENANT_MODE', $tenantMode);
define('TENANT_NAME', $tenant);
define('IS_TENANT_SUBDOMAIN', $isTenantSubdomain);
define('KORE_BASE_DOMAIN', $baseDomain);
define('KORE_API_URL', $resolvedApiUrl);
define('TENANT_OVERRIDE', $tenantOverride);
