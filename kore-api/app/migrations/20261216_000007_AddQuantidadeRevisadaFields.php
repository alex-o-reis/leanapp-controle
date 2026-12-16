<?php

require_once __DIR__ . '/../../kore/Migration.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Migration de Infra — Adiciona coluna quantidade_revisada (QUANT. TOTAL REVISADA)
 * em producao_nos e producao_grade_itens para suportar o formato específico da grade de Infra.
 */
class AddQuantidadeRevisadaFields extends Migration
{
    public function up()
    {
        if (!$this->columnExists('producao_nos', 'quantidade_revisada'))
        {
            Model::query("ALTER TABLE `producao_nos` ADD COLUMN `quantidade_revisada` DECIMAL(14,4) NULL;");
        }

        if (!$this->columnExists('producao_grade_itens', 'quantidade_revisada'))
        {
            Model::query("ALTER TABLE `producao_grade_itens` ADD COLUMN `quantidade_revisada` DECIMAL(14,4) NULL;");
        }
    }

    public function down()
    {
        // SQLite legado não suporta DROP COLUMN uniformemente
    }

    private function columnExists(string $table, string $column): bool
    {
        $driver = Model::getDriver();
        if ($driver === 'sqlite')
        {
            $cols = Model::query("PRAGMA table_info(`{$table}`)")->fetchAll(PDO::FETCH_ASSOC);
            foreach ($cols as $col)
            {
                if (($col['name'] ?? '') === $column)
                {
                    return true;
                }
            }
            return false;
        }
        $stmt = Model::query(
            "SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?",
            [$table, $column]
        );
        return (int) $stmt->fetchColumn() > 0;
    }
}
