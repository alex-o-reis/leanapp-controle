<?php

require_once __DIR__ . '/../../kore/Migration.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Migration de Produção — Cria a tabela hierárquica producao_nos
 * para armazenar as árvores de Habitação e Infra por Obra.
 */
class CreateProducaoNosTable extends Migration
{
    public function up()
    {
        Model::query("CREATE TABLE IF NOT EXISTS `producao_nos` (
            `id` INT AUTO_INCREMENT PRIMARY KEY,
            `obra_id` INT NOT NULL,
            `categoria` VARCHAR(30) NOT NULL,
            `parent_id` INT NULL,
            `codigo` VARCHAR(40) NULL,
            `nome` VARCHAR(160) NOT NULL,
            `status` VARCHAR(30) DEFAULT 'nao_iniciado',
            `progresso` DECIMAL(5,2) DEFAULT 0.00,
            `ordem` INT DEFAULT 0,
            `observacoes` TEXT NULL,
            `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");
    }

    public function down()
    {
        Model::query("DROP TABLE IF EXISTS `producao_nos`;");
    }
}
