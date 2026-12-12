<?php

require_once __DIR__ . '/Env.php';

/**
 * Contexto central multi-tenant do Kore Framework.
 * Resolve subdomínio (inclusive TLDs compostos como .com.br), banco isolado, storage isolado e CORS por tenant.
 */
class TenantContext
{
    private static string $mode = 'standalone';
    private static string $id = 'default';
    private static string $dbName = '';
    private static string $dbDriver = 'mysql';
    private static ?array $meta = null;
    private static array $accessResult = [
        'allowed' => true,
        'http_status' => 200,
        'code' => 'OK',
        'message' => 'OK',
    ];
    private static bool $resolved = false;

    public static function reset(): void
    {
        self::$mode = 'standalone';
        self::$id = 'default';
        self::$dbName = '';
        self::$dbDriver = 'mysql';
        self::$meta = null;
        self::$accessResult = [
            'allowed' => true,
            'http_status' => 200,
            'code' => 'OK',
            'message' => 'OK',
        ];
        self::$resolved = false;
    }

    public static function apiRoot(): string
    {
        $real = realpath(__DIR__ . '/..');
        return $real !== false ? $real : dirname(__DIR__);
    }

    public static function mode(): string
    {
        $mode = strtolower(trim((string) Env::get('TENANT_MODE', 'standalone')));
        return $mode === 'subdomain' ? 'subdomain' : 'standalone';
    }

    public static function isMultiTenant(): bool
    {
        return self::mode() === 'subdomain';
    }

    public static function id(): string
    {
        return self::$id;
    }

    public static function dbName(): string
    {
        return self::$dbName;
    }

    public static function dbDriver(): string
    {
        return self::$dbDriver;
    }

    public static function meta(): ?array
    {
        return self::$meta;
    }

    public static function accessResult(): array
    {
        return self::$accessResult;
    }

    public static function isResolved(): bool
    {
        return self::$resolved;
    }

    public static function setStandalone(string $dbName, string $driver): void
    {
        self::$mode = 'standalone';
        self::$id = 'default';
        self::$dbName = $dbName;
        self::$dbDriver = strtolower($driver);
        self::$meta = null;
        self::$accessResult = [
            'allowed' => true,
            'http_status' => 200,
            'code' => 'OK',
            'message' => 'Modo standalone ativo.',
        ];
        self::$resolved = true;
    }

    public static function setTenant(string $id, string $dbName, string $driver, ?array $meta = null, ?array $accessResult = null): void
    {
        self::$mode = self::mode();
        self::$id = $id !== '' ? $id : 'default';
        self::$dbName = $dbName;
        self::$dbDriver = strtolower($driver);
        self::$meta = $meta;
        if ($accessResult !== null) {
            self::$accessResult = $accessResult;
        } else {
            self::$accessResult = [
                'allowed' => true,
                'http_status' => 200,
                'code' => 'OK',
                'message' => 'Ambiente ativo.',
            ];
        }
        self::$resolved = true;
    }

    public static function isValidSlug(string $slug): bool
    {
        return preg_match('/^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/', $slug) === 1;
    }

    public static function reservedSubdomains(): array
    {
        $raw = (string) Env::get('TENANT_RESERVED_SUBDOMAINS', 'www,api,db,mail,admin,app,cdn,static,status,ns1,ns2,ns3');
        $items = array_filter(array_map(static fn($s) => strtolower(trim($s)), explode(',', $raw)), static fn($s) => $s !== '');
        return array_values(array_unique($items));
    }

    public static function extractSubdomain(string $host, ?string $baseDomain = null, ?array $reserved = null): ?string
    {
        $host = strtolower(rtrim(explode(':', trim($host))[0], '.'));
        if ($host === '' || $host === 'localhost') {
            return null;
        }
        if (str_starts_with($host, '[') || filter_var($host, FILTER_VALIDATE_IP) !== false) {
            return null;
        }

        $reservedList = $reserved ?? self::reservedSubdomains();
        $base = $baseDomain !== null ? strtolower(rtrim(explode(':', trim($baseDomain))[0], '.')) : '';

        $sub = null;
        if ($base !== '') {
            if ($host === $base) {
                return null;
            }
            $suffix = '.' . $base;
            if (!str_ends_with($host, $suffix)) {
                return null;
            }
            $left = substr($host, 0, -strlen($suffix));
            if ($left === '' || str_contains($left, '.')) {
                return null;
            }
            $sub = $left;
        } else {
            $compoundTlds = [
                'com.br', 'net.br', 'org.br', 'gov.br', 'edu.br', 'adv.br',
                'co.uk', 'org.uk', 'com.au', 'com.ar', 'com.mx', 'com.pt',
            ];
            $parts = explode('.', $host);
            $isCompound = false;
            foreach ($compoundTlds as $tld) {
                if ($host === $tld || str_ends_with($host, '.' . $tld)) {
                    $isCompound = true;
                    break;
                }
            }

            $expectedCount = $isCompound ? 4 : 3;
            if (count($parts) !== $expectedCount) {
                return null;
            }
            $sub = $parts[0];
        }

        if ($sub === null || $sub === '') {
            return null;
        }

        if (str_ends_with($sub, '-api')) {
            $sub = substr($sub, 0, -4);
        }

        if (!self::isValidSlug($sub) || in_array($sub, $reservedList, true)) {
            return null;
        }

        return $sub;
    }

    public static function resolveHost(): string
    {
        $trustProxy = strtolower((string) Env::get('TRUST_PROXY_HEADERS', 'false')) === 'true';
        if ($trustProxy && !empty($_SERVER['HTTP_X_FORWARDED_HOST'])) {
            $first = trim(explode(',', (string) $_SERVER['HTTP_X_FORWARDED_HOST'])[0]);
            if ($first !== '') {
                return $first;
            }
        }
        return (string) ($_SERVER['HTTP_HOST'] ?? 'localhost');
    }

    public static function resolveRequestedSlug(): ?string
    {
        $cliTenant = trim((string) Env::get('KORE_TENANT', ''));
        if ($cliTenant !== '') {
            $cliSlug = strtolower($cliTenant);
            if (self::isValidSlug($cliSlug) && !in_array($cliSlug, self::reservedSubdomains(), true)) {
                return $cliSlug;
            }
            return null;
        }

        $allowOverride = strtolower((string) Env::get('TENANT_ALLOW_HEADER_OVERRIDE', 'false')) === 'true';
        if ($allowOverride) {
            $candidate = $_SERVER['HTTP_X_TENANT_ID'] ?? ($_GET['tenant'] ?? '');
            $candidate = strtolower(trim((string) $candidate));
            if ($candidate !== '' && self::isValidSlug($candidate) && !in_array($candidate, self::reservedSubdomains(), true)) {
                return $candidate;
            }
        }

        $baseDomain = (string) Env::get('APP_BASE_DOMAIN', '');
        return self::extractSubdomain(self::resolveHost(), $baseDomain);
    }

    public static function buildDbName(string $slug, string $driver): string
    {
        $slug = strtolower(trim($slug));
        if (strtolower($driver) === 'sqlite') {
            return self::apiRoot() . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . 'tenants' . DIRECTORY_SEPARATOR . $slug . '.sqlite';
        }

        $prefix = (string) Env::get('DB_PREFIX', 'kore_');
        $suffix = (string) Env::get('DB_SUFFIX', '');
        return $prefix . str_replace('-', '_', $slug) . $suffix;
    }

    public static function storageBaseDir(): string
    {
        $root = self::apiRoot();
        if (self::isMultiTenant() && self::$id !== '' && self::$id !== 'default') {
            return $root . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'tenants' . DIRECTORY_SEPARATOR . self::$id;
        }
        return $root . DIRECTORY_SEPARATOR . 'storage';
    }

    public static function storageRelPath(string $subPath = ''): string
    {
        $clean = str_replace('\\', '/', $subPath);
        $segments = array_values(array_filter(explode('/', $clean), static fn($seg) => $seg !== '' && $seg !== '.' && $seg !== '..'));
        $baseRel = (self::isMultiTenant() && self::$id !== '' && self::$id !== 'default')
            ? ('storage/tenants/' . self::$id)
            : 'storage';

        return empty($segments) ? $baseRel : ($baseRel . '/' . implode('/', $segments));
    }

    public static function storagePath(string $subPath = ''): string
    {
        $rel = str_replace('/', DIRECTORY_SEPARATOR, self::storageRelPath($subPath));
        return self::apiRoot() . DIRECTORY_SEPARATOR . $rel;
    }

    public static function assertPathWithinStorage(string $absPath): bool
    {
        if (trim($absPath) === '' || str_contains($absPath, "\0")) {
            return false;
        }

        $base = self::storageBaseDir();
        $normBase = self::normalizePath($base);
        $realBase = realpath($base);
        if ($realBase !== false) {
            $normBase = self::normalizePath($realBase);
        }

        $realTarget = realpath($absPath);
        if ($realTarget !== false) {
            $normTarget = self::normalizePath($realTarget);
        } else {
            if (preg_match('#(^|[\\\\/])\.\.([\\\\/]|$)#', $absPath)) {
                return false;
            }
            $normTarget = self::normalizePath($absPath);
        }

        return $normTarget === $normBase || str_starts_with($normTarget, $normBase . '/');
    }

    private static function normalizePath(string $path): string
    {
        $path = str_replace('\\', '/', $path);
        $path = preg_replace('#/+#', '/', $path);
        $path = rtrim((string) $path, '/');
        if (PHP_OS_FAMILY === 'Windows') {
            $path = strtolower($path);
        }
        return $path;
    }

    public static function publicBaseUrl(): string
    {
        $configured = trim((string) Env::get('APP_PUBLIC_URL', ''));
        if ($configured !== '') {
            $resolved = str_replace('{tenant}', self::$id, $configured);
            return rtrim($resolved, '/');
        }

        if (!empty($_SERVER['HTTP_HOST'])) {
            $trustProxy = strtolower((string) Env::get('TRUST_PROXY_HEADERS', 'false')) === 'true';
            $proto = ($trustProxy && !empty($_SERVER['HTTP_X_FORWARDED_PROTO']))
                ? strtolower(trim(explode(',', (string) $_SERVER['HTTP_X_FORWARDED_PROTO'])[0]))
                : ((!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http');
            $host = self::resolveHost();
            return "{$proto}://{$host}";
        }

        return 'http://localhost:8080';
    }

    /**
     * Resolve o valor de Access-Control-Allow-Origin.
     * Quando CORS_RESTRICT_TO_TENANT=true (desabilitado por padrão), restringe à origem do próprio tenant.
     */
    public static function resolveCorsOrigin(?string $slug = null): string
    {
        $restrict = strtolower((string) Env::get('CORS_RESTRICT_TO_TENANT', 'false')) === 'true';
        $activeSlug = $slug ?? (self::$id !== 'default' ? self::$id : self::resolveRequestedSlug());

        if ($restrict && self::isMultiTenant() && $activeSlug !== null && $activeSlug !== '' && $activeSlug !== 'default') {
            $base = strtolower(rtrim(explode(':', trim((string) Env::get('APP_BASE_DOMAIN', '')))[0], '.'));
            if ($base !== '') {
                $allowed = [
                    "https://{$activeSlug}.{$base}",
                    "http://{$activeSlug}.{$base}",
                ];
                $requestOrigin = rtrim((string) ($_SERVER['HTTP_ORIGIN'] ?? ''), '/');
                if ($requestOrigin !== '' && in_array(strtolower($requestOrigin), $allowed, true)) {
                    return $requestOrigin;
                }
                return "https://{$activeSlug}.{$base}";
            }
        }

        return (string) ($_SERVER['HTTP_ORIGIN'] ?? '*');
    }
}
