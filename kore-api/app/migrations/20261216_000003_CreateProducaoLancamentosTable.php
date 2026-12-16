<?php

require_once __DIR__ . '/../../kore/Migration.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Migration de Lançamentos Mensais de Produção — Cria a tabela producao_lancamentos
 * que funciona como banco de dados histórico mês a mês (competencia YYYY-MM)
 * alimentando automaticamente as visões Consolidado, Habitação e Infra.
 */
class CreateProducaoLancamentosTable extends Migration
{
    public function up()
    {
        Model::query("CREATE TABLE IF NOT EXISTS `producao_lancamentos` (
            `id` INT AUTO_INCREMENT PRIMARY KEY,
            `obra_id` INT NOT NULL,
            `no_id` INT NOT NULL,
            `competencia` VARCHAR(7) NOT NULL,
            `valor_mes` DECIMAL(14,2) DEFAULT 0.00,
            `percentual_mes` DECIMAL(6,2) DEFAULT 0.00,
            `data_lancamento` VARCHAR(10) NULL,
            `responsavel` VARCHAR(120) NULL,
            `observacoes` TEXT NULL,
            `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

        // Popula histórico inicial mês a mês (2026-09, 2026-10, 2026-11) para atividades já medidas sem lançamentos
        $this->backfillHistoricoInicial();
    }

    public function down()
    {
        Model::query("DROP TABLE IF EXISTS `producao_lancamentos`;");
    }

    /**
     * Gera lançamentos mensais retroativos consistentes com o valor_medido_acumulado
     * e valor_medido_mes já existentes nos nós folha, garantindo soma exata sem alterar totais.
     */
    private function backfillHistoricoInicial(): void
    {
        $existentes = (int) Model::query("SELECT COUNT(*) FROM producao_lancamentos")->fetchColumn();
        if ($existentes > 0)
        {
            return;
        }

        // Busca apenas nós folha (que não são parent_id de nenhum outro nó)
        $folhas = Model::query(
            "SELECT p.*
             FROM producao_nos p
             WHERE NOT EXISTS (SELECT 1 FROM producao_nos c WHERE c.parent_id = p.id)
               AND (COALESCE(p.valor_medido_acumulado, 0) > 0 OR COALESCE(p.valor_medido_mes, 0) > 0)"
        )->fetchAll(PDO::FETCH_ASSOC);

        if (empty($folhas))
        {
            return;
        }

        $pdo = Model::getPdo();
        $stmt = $pdo->prepare(
            "INSERT INTO producao_lancamentos (obra_id, no_id, competencia, valor_mes, percentual_mes, data_lancamento, responsavel, observacoes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        );

        foreach ($folhas as $no)
        {
            $obraId = (int) $no['obra_id'];
            $noId = (int) $no['id'];
            $orcado = (float) ($no['valor_orcado'] ?? 0);
            $acum = (float) ($no['valor_medido_acumulado'] ?? 0);
            $mesAtual = (float) ($no['valor_medido_mes'] ?? 0);
            $compAtual = trim((string) ($no['competencia'] ?? '')) ?: '2026-11';

            if (!preg_match('/^\d{4}-\d{2}$/', $compAtual))
            {
                $compAtual = '2026-11';
            }

            $compAnterior1 = $this->subtrairMeses($compAtual, 1);
            $compAnterior2 = $this->subtrairMeses($compAtual, 2);

            $saldoAnterior = max(0.0, round($acum - $mesAtual, 2));
            $valM2 = round($saldoAnterior * 0.45, 2);
            $valM1 = round($saldoAnterior - $valM2, 2);

            $inserir = function(string $comp, float $valor, string $obs) use ($stmt, $obraId, $noId, $orcado)
            {
                if ($valor <= 0)
                {
                    return;
                }
                $pct = $orcado > 0 ? round(($valor / $orcado) * 100, 2) : 0.0;
                $stmt->execute([
                    $obraId,
                    $noId,
                    $comp,
                    $valor,
                    $pct,
                    $comp . '-28',
                    'Sistema (Base Inicial)',
                    $obs
                ]);
            };

            $inserir($compAnterior2, $valM2, 'Medição histórica inicial');
            $inserir($compAnterior1, $valM1, 'Medição histórica inicial');
            $inserir($compAtual, $mesAtual, 'Medição da competência atual');
        }
    }

    /**
     * Subtrai N meses de uma competência YYYY-MM.
     */
    private function subtrairMeses(string $comp, int $meses): string
    {
        [$ano, $mes] = array_map('intval', explode('-', $comp));
        $total = ($ano * 12 + ($mes - 1)) - $meses;
        $novoAno = intdiv($total, 12);
        $novoMes = ($total % 12) + 1;
        return sprintf('%04d-%02d', $novoAno, $novoMes);
    }
}
