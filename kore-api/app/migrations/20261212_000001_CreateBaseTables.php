<?php

require_once __DIR__ . '/../../kore/Migration.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Migration inicial do módulo LeanApp Controle.
 * Cria as tabelas compartilhadas de Bases Operacionais (com logo_path) e Obras.
 */
class CreateBaseTables extends Migration
{
    public function up()
    {
        // 1. Bases operacionais (ex.: MC3, IGN)
        Model::query("CREATE TABLE IF NOT EXISTS `bases` (
            `id` INT AUTO_INCREMENT PRIMARY KEY,
            `codigo` VARCHAR(30) NOT NULL UNIQUE,
            `nome` VARCHAR(120) NOT NULL,
            `logo_path` VARCHAR(255) NULL,
            `ativo` TINYINT DEFAULT 1,
            `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

        // 2. Obras vinculadas às bases
        Model::query("CREATE TABLE IF NOT EXISTS `obras` (
            `id` INT AUTO_INCREMENT PRIMARY KEY,
            `base_id` INT NOT NULL,
            `nome` VARCHAR(160) NOT NULL,
            `coordenador` VARCHAR(150) NULL,
            `gerente` VARCHAR(150) NULL,
            `meta_percentual` DECIMAL(5,2) DEFAULT 95.00,
            `ativo` TINYINT DEFAULT 1,
            `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");
    }

    public function down()
    {
        Model::query("DROP TABLE IF EXISTS `obras`;");
        Model::query("DROP TABLE IF EXISTS `bases`;");
    }
}
