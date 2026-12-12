<?php

/**
 * Registro central de versoes e seguranca do Kore Framework.
 *
 * Responsavel por consultar o manifesto oficial releases.json no GitHub
 * (ou arquivo local em testes/mirrors), validar versoes SemVer, localizar
 * bloqueios por vulnerabilidades de seguranca e identificar a release segura
 * mais recente disponivel.
 */
class VersionRegistry
{
    /**
     * Remove espacos e o prefixo opcional "v" de uma string de versao.
     */
    public static function normalizeVersion(string $version): string
    {
        $clean = trim($version);
        if (preg_match('/^[vV](?=\d)/', $clean))
        {
            $clean = substr($clean, 1);
        }

        return $clean;
    }

    /**
     * Verifica se a string informada segue o padrao Semantic Versioning (ex.: 1.1.0 ou v1.1.0).
     */
    public static function isSemver(string $value): bool
    {
        return (bool) preg_match('/^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/', trim($value));
    }

    /**
     * Baixa e decodifica o manifesto releases.json a partir de uma URL ou caminho local.
     * Retorna null caso a leitura ou o JSON falhem.
     */
    public static function fetchManifest(?string $source = null, int $timeoutSec = 10): ?array
    {
        $target = trim((string) $source);
        if ($target === '')
        {
            $target = Kore::RELEASES_MANIFEST_URL;
        }

        $raw = null;

        // Permite informar um arquivo local diretamente (util para mirrors internos e testes offline)
        $isHttp = str_starts_with($target, 'http://') || str_starts_with($target, 'https://');
        if (!$isHttp)
        {
            if (!is_file($target))
            {
                return null;
            }

            $raw = @file_get_contents($target);
        }
        else
        {
            $context = stream_context_create([
                'http' => [
                    'method' => 'GET',
                    'timeout' => $timeoutSec,
                    'follow_location' => 1,
                    'header' => "User-Agent: Kore-CLI/" . Kore::VERSION . "\r\nAccept: application/json\r\n"
                ]
            ]);

            $raw = @file_get_contents($target, false, $context);
        }

        if (!is_string($raw) || trim($raw) === '')
        {
            return null;
        }

        // Remove eventual UTF-8 BOM gerado por editores/scripts no Windows antes de decodificar o JSON
        if (str_starts_with($raw, "\xEF\xBB\xBF"))
        {
            $raw = substr($raw, 3);
        }

        $decoded = json_decode($raw, true);
        if (!is_array($decoded))
        {
            return null;
        }

        return $decoded;
    }

    /**
     * Verifica se uma versao consta na lista blocked_versions ou possui status "blocked" em releases.
     * Retorna os metadados normalizados do bloqueio, ou null caso a versao seja segura.
     */
    public static function findBlockedEntry(array $manifest, string $version): ?array
    {
        $target = self::normalizeVersion($version);
        if ($target === '')
        {
            return null;
        }

        $defaultFixedIn = self::normalizeVersion((string) ($manifest['latest'] ?? ''));

        // 1. Verifica a lista explicita de versoes bloqueadas
        $blockedList = $manifest['blocked_versions'] ?? [];
        if (is_array($blockedList))
        {
            foreach ($blockedList as $item)
            {
                if (is_string($item) && self::normalizeVersion($item) === $target)
                {
                    return [
                        'version' => $target,
                        'reason' => 'Versao marcada como bloqueada por seguranca.',
                        'severity' => 'critical',
                        'advisory' => '',
                        'fixed_in' => $defaultFixedIn,
                        'blocked_at' => ''
                    ];
                }

                if (is_array($item) && self::normalizeVersion((string) ($item['version'] ?? '')) === $target)
                {
                    return [
                        'version' => $target,
                        'reason' => (string) ($item['reason'] ?? 'Versao marcada como bloqueada por seguranca.'),
                        'severity' => (string) ($item['severity'] ?? 'critical'),
                        'advisory' => (string) ($item['advisory'] ?? ''),
                        'fixed_in' => self::normalizeVersion((string) ($item['fixed_in'] ?? $defaultFixedIn)),
                        'blocked_at' => (string) ($item['blocked_at'] ?? '')
                    ];
                }
            }
        }

        // 2. Verifica se a propria entrada em releases foi marcada com status "blocked"
        $releases = $manifest['releases'] ?? [];
        if (is_array($releases))
        {
            foreach ($releases as $rel)
            {
                if (!is_array($rel))
                {
                    continue;
                }

                $relVersion = self::normalizeVersion((string) ($rel['version'] ?? ''));
                $relStatus = strtolower(trim((string) ($rel['status'] ?? '')));
                if ($relVersion === $target && $relStatus === 'blocked')
                {
                    return [
                        'version' => $target,
                        'reason' => (string) ($rel['blocked_reason'] ?? $rel['notes'] ?? 'Release bloqueada por seguranca.'),
                        'severity' => (string) ($rel['severity'] ?? 'critical'),
                        'advisory' => (string) ($rel['advisory'] ?? ''),
                        'fixed_in' => self::normalizeVersion((string) ($rel['fixed_in'] ?? $defaultFixedIn)),
                        'blocked_at' => (string) ($rel['blocked_at'] ?? '')
                    ];
                }
            }
        }

        return null;
    }

    /**
     * Localiza os metadados de uma release pelo numero de versao ou pela tag (ex.: 1.1.0 ou v1.1.0).
     */
    public static function findRelease(array $manifest, string $version): ?array
    {
        $targetNorm = self::normalizeVersion($version);
        $targetTrim = trim($version);
        $releases = $manifest['releases'] ?? [];

        if (!is_array($releases))
        {
            return null;
        }

        foreach ($releases as $rel)
        {
            if (!is_array($rel))
            {
                continue;
            }

            $relVersion = self::normalizeVersion((string) ($rel['version'] ?? ''));
            $relTag = trim((string) ($rel['tag'] ?? ''));

            if (($targetNorm !== '' && $relVersion === $targetNorm) || ($targetTrim !== '' && $relTag === $targetTrim))
            {
                return $rel;
            }
        }

        return null;
    }

    /**
     * Retorna a release segura mais recente do manifesto (nunca retorna versoes bloqueadas).
     */
    public static function resolveLatestSafeRelease(array $manifest): ?array
    {
        $latestRaw = (string) ($manifest['latest'] ?? '');
        $latestNorm = self::normalizeVersion($latestRaw);

        // Prioriza o campo "latest" quando nao estiver bloqueado
        if ($latestNorm !== '' && self::findBlockedEntry($manifest, $latestNorm) === null)
        {
            $found = self::findRelease($manifest, $latestNorm);
            if ($found !== null)
            {
                return $found;
            }

            return [
                'version' => $latestNorm,
                'tag' => 'v' . $latestNorm,
                'status' => 'active'
            ];
        }

        // Caso "latest" esteja bloqueado ou ausente, escolhe a maior versao segura listada em releases
        $best = null;
        $releases = $manifest['releases'] ?? [];
        if (!is_array($releases))
        {
            return null;
        }

        foreach ($releases as $rel)
        {
            if (!is_array($rel))
            {
                continue;
            }

            $ver = self::normalizeVersion((string) ($rel['version'] ?? ''));
            if ($ver === '' || self::findBlockedEntry($manifest, $ver) !== null)
            {
                continue;
            }

            if ($best === null || version_compare($ver, self::normalizeVersion((string) $best['version']), '>'))
            {
                $best = $rel;
            }
        }

        return $best;
    }

    /**
     * Extrai a constante Kore::VERSION lendo o arquivo Kore.php como texto puro.
     */
    public static function extractVersionFromKoreFile(string $korePhpPath): ?string
    {
        if (!is_file($korePhpPath))
        {
            return null;
        }

        $content = @file_get_contents($korePhpPath);
        if (!is_string($content))
        {
            return null;
        }

        if (preg_match('/const\s+VERSION\s*=\s*[\'"]([^\'"]+)[\'"]/', $content, $matches))
        {
            return self::normalizeVersion($matches[1]);
        }

        return null;
    }
}
