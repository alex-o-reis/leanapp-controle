<?php

require_once __DIR__ . '/../../kore/Migration.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Migration de Colunas Dinâmicas — Permite ao usuário renomear, reordenar, ocultar
 * e criar colunas personalizadas em cada Grade (Habitação e Infra) e propagá-las
 * para as Obras e Lançamentos.
 */
class AddCustomColumnsToGradesAndProducao extends Migration
{
    public function up()
    {
        if (!$this->columnExists('producao_grades', 'colunas_config'))
        {
            Model::query("ALTER TABLE `producao_grades` ADD COLUMN `colunas_config` TEXT NULL;");
        }
        if (!$this->columnExists('producao_grade_itens', 'dados_extras_json'))
        {
            Model::query("ALTER TABLE `producao_grade_itens` ADD COLUMN `dados_extras_json` TEXT NULL;");
        }
        if (!$this->columnExists('obras', 'colunas_config'))
        {
            Model::query("ALTER TABLE `obras` ADD COLUMN `colunas_config` TEXT NULL;");
        }
        if (!$this->columnExists('producao_nos', 'dados_extras_json'))
        {
            Model::query("ALTER TABLE `producao_nos` ADD COLUMN `dados_extras_json` TEXT NULL;");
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
