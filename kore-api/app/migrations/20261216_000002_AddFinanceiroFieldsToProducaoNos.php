<?php

require_once __DIR__ . '/../../kore/Migration.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Migration de Produção — Adiciona campos físico-financeiros em producao_nos
 * (código de composição, unidade, valor orçado, valor medido acumulado,
 * produção no mês e competência) compatível com SQLite e MySQL.
 */
class AddFinanceiroFieldsToProducaoNos extends Migration
{
    public function up()
    {
        $colunas = [
            'codigo_composicao'      => 'VARCHAR(40) NULL',
            'unidade'                => 'VARCHAR(20) NULL',
            'valor_orcado'           => 'DECIMAL(14,2) DEFAULT 0.00',
            'valor_medido_acumulado' => 'DECIMAL(14,2) DEFAULT 0.00',
            'valor_medido_mes'       => 'DECIMAL(14,2) DEFAULT 0.00',
            'competencia'            => 'VARCHAR(20) NULL'
        ];

        foreach ($colunas as $nome => $definicao)
        {
            if (!$this->columnExists('producao_nos', $nome))
            {
                Model::query("ALTER TABLE `producao_nos` ADD COLUMN `{$nome}` {$definicao};");
            }
        }

        // Popula valores físico-financeiros de referência nos itens exemplo existentes (sem sobrescrever dados já preenchidos)
        $defaultsPorCodigo = [
            'HAB-01.1'   => ['comp' => 'C.101', 'un' => 'M3', 'orc' => 1450000.00, 'med' => 1450000.00, 'mes' => 0.00],
            'HAB-01.2.1' => ['comp' => 'C.210', 'un' => 'M2', 'orc' => 2680000.00, 'med' => 2680000.00, 'mes' => 0.00],
            'HAB-01.2.2' => ['comp' => 'C.215', 'un' => 'M2', 'orc' => 2950000.00, 'med' => 1180000.00, 'mes' => 142500.00],
            'HAB-01.3'   => ['comp' => 'C.340', 'un' => 'M2', 'orc' => 2100000.00, 'med' => 525000.00,  'mes' => 68400.00],
            'HAB-02.1'   => ['comp' => 'C.102', 'un' => 'M3', 'orc' => 1220000.00, 'med' => 1220000.00, 'mes' => 0.00],
            'HAB-02.2'   => ['comp' => 'C.218', 'un' => 'M2', 'orc' => 3850000.00, 'med' => 1540000.00, 'mes' => 185000.00],
            'HAB-02.3'   => ['comp' => 'C.355', 'un' => 'M2', 'orc' => 1950000.00, 'med' => 0.00,       'mes' => 0.00],
            'HAB-03.1'   => ['comp' => 'C.401', 'un' => 'VB', 'orc' => 320000.00,  'med' => 0.00,       'mes' => 0.00],
            'HAB-03.2'   => ['comp' => 'C.412', 'un' => 'M2', 'orc' => 680000.00,  'med' => 0.00,       'mes' => 0.00],
            'INF-01.1'   => ['comp' => 'C.501', 'un' => 'M3', 'orc' => 340000.00,  'med' => 340000.00,  'mes' => 0.00],
            'INF-01.2'   => ['comp' => 'C.504', 'un' => 'M2', 'orc' => 214269.10,  'med' => 214269.10,  'mes' => 0.00],
            'INF-02.1'   => ['comp' => 'C.520', 'un' => 'M',  'orc' => 420000.00,  'med' => 420000.00,  'mes' => 0.00],
            'INF-02.2'   => ['comp' => 'C.525', 'un' => 'UN', 'orc' => 185000.00,  'med' => 92500.00,   'mes' => 18500.00],
            'INF-03.1'   => ['comp' => 'C.540', 'un' => 'M',  'orc' => 290000.00,  'med' => 174000.00,  'mes' => 24600.00],
            'INF-03.2'   => ['comp' => 'C.545', 'un' => 'M',  'orc' => 310000.00,  'med' => 93000.00,   'mes' => 15400.00],
            'INF-04.1'   => ['comp' => 'C.560', 'un' => 'M',  'orc' => 260000.00,  'med' => 0.00,       'mes' => 0.00],
            'INF-04.2'   => ['comp' => 'C.565', 'un' => 'M2', 'orc' => 410000.00,  'med' => 0.00,       'mes' => 0.00],
            'INF-05'     => ['comp' => 'C.590', 'un' => 'VB', 'orc' => 380000.00,  'med' => 0.00,       'mes' => 0.00]
        ];

        foreach ($defaultsPorCodigo as $codigo => $vals)
        {
            Model::query(
                "UPDATE producao_nos
                 SET codigo_composicao = ?, unidade = ?, valor_orcado = ?, valor_medido_acumulado = ?, valor_medido_mes = ?, competencia = '2026-11'
                 WHERE codigo = ? AND COALESCE(valor_orcado, 0) = 0 AND COALESCE(valor_medido_acumulado, 0) = 0",
                [$vals['comp'], $vals['un'], $vals['orc'], $vals['med'], $vals['mes'], $codigo]
            );
        }

        // Preenche competência padrão nos registros sem competência informada
        Model::query("UPDATE producao_nos SET competencia = '2026-11' WHERE competencia IS NULL OR competencia = ''");
    }

    public function down()
    {
        // SQLite legado não suporta DROP COLUMN de forma uniforme; mantém down seguro
    }

    /**
     * Verifica de forma compatível com SQLite e MySQL se uma coluna já existe na tabela.
     */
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
