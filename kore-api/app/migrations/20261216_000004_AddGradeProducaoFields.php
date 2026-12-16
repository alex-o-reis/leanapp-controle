<?php

require_once __DIR__ . '/../../kore/Migration.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Migration da Grade de Lançamento de Produção — Adiciona os campos físico-quantitativos
 * no padrão da planilha de engenharia:
 *  - obras.blocos_config (lista JSON de blocos da obra, ex.: ["BL 1"])
 *  - producao_nos.quantidade_total (QUANT. TOTAL)
 *  - producao_nos.qtd_divisao (QTDE PARA DIVISÃO, padrão 1.00)
 *  - producao_nos.qtd_por_apto_real (QUANTIDADE POR APTO — REAL)
 *  - producao_lancamentos.blocos_json (lançamentos por bloco na competência)
 *  - producao_lancamentos.total_aptos_mes (soma dos blocos no mês)
 *  - producao_lancamentos.producao_qtd_mes (REAL * total_aptos_mes)
 */
class AddGradeProducaoFields extends Migration
{
    public function up()
    {
        if (!$this->columnExists('obras', 'blocos_config'))
        {
            Model::query("ALTER TABLE `obras` ADD COLUMN `blocos_config` TEXT NULL;");
        }

        $nosCols = [
            'quantidade_total'  => 'DECIMAL(14,4) DEFAULT 0.0000',
            'qtd_divisao'       => 'DECIMAL(14,4) DEFAULT 1.0000',
            'qtd_por_apto_real' => 'DECIMAL(14,4) NULL'
        ];
        foreach ($nosCols as $col => $def)
        {
            if (!$this->columnExists('producao_nos', $col))
            {
                Model::query("ALTER TABLE `producao_nos` ADD COLUMN `{$col}` {$def};");
            }
        }

        $lancCols = [
            'blocos_json'      => 'TEXT NULL',
            'total_aptos_mes'  => 'DECIMAL(14,4) DEFAULT 0.0000',
            'producao_qtd_mes' => 'DECIMAL(14,4) DEFAULT 0.0000'
        ];
        foreach ($lancCols as $col => $def)
        {
            if (!$this->columnExists('producao_lancamentos', $col))
            {
                Model::query("ALTER TABLE `producao_lancamentos` ADD COLUMN `{$col}` {$def};");
            }
        }

        // Define ["BL 1"] como configuração inicial de blocos nas obras existentes
        Model::query("UPDATE obras SET blocos_config = '[\"BL 1\"]' WHERE blocos_config IS NULL OR blocos_config = ''");
        Model::query("UPDATE producao_nos SET qtd_divisao = 1.0000 WHERE qtd_divisao IS NULL OR qtd_divisao <= 0");

        // Popula quantidades de referência nos itens starter caso ainda estejam zerados
        $qtdDefaults = [
            'HAB-01.1'   => 1250.00,
            'HAB-01.2.1' => 3200.00,
            'HAB-01.2.2' => 3200.00,
            'HAB-01.3'   => 6400.00,
            'HAB-02.1'   => 1050.00,
            'HAB-02.2'   => 4800.00,
            'HAB-02.3'   => 4800.00,
            'HAB-03.1'   => 1.00,
            'HAB-03.2'   => 450.00,
            'INF-01.1'   => 4200.00,
            'INF-01.2'   => 3800.00,
            'INF-02.1'   => 620.00,
            'INF-02.2'   => 24.00,
            'INF-03.1'   => 580.00,
            'INF-03.2'   => 610.00,
            'INF-04.1'   => 950.00,
            'INF-04.2'   => 2400.00,
            'INF-05'     => 1.00
        ];

        foreach ($qtdDefaults as $cod => $qtd)
        {
            Model::query(
                "UPDATE producao_nos
                 SET quantidade_total = ?, qtd_divisao = 1.0000, qtd_por_apto_real = ?
                 WHERE codigo = ? AND COALESCE(quantidade_total, 0) = 0",
                [$qtd, $qtd, $cod]
            );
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
