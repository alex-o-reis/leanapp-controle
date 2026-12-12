<?php

/**
 * Metadados e referencias oficiais do Kore Framework.
 */
class Kore
{
    public const VERSION = '1.1.1';
    public const NAME = 'Kore Framework (Kodey Kore Framework - KKF)';
    public const AUTHOR = 'Alex Reis & Kodey Sistemas';
    public const HOMEPAGE = 'https://kodey.com.br';
    public const REPOSITORY = 'https://github.com/alex-o-reis/kore-framework';
    public const RELEASES_MANIFEST_URL = 'https://raw.githubusercontent.com/alex-o-reis/kore-framework/main/releases.json';

    /**
     * Retorna a versao atual instalada do nucleo do framework.
     */
    public static function version(): string
    {
        return self::VERSION;
    }

    /**
     * Retorna os metadados institucionais e tecnicos do framework.
     */
    public static function info(): array
    {
        return [
            'name' => self::NAME,
            'version' => self::VERSION,
            'author' => self::AUTHOR,
            'homepage' => self::HOMEPAGE,
            'repository' => self::REPOSITORY
        ];
    }
}
