<?php

require_once __DIR__ . '/../../kore/Migration.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Migration de Cadastro de Grades — Cria tabelas producao_grades e producao_grade_itens
 * para armazenar grades padrão por tipo de empreendimento (ex.: Torre Vertical, Condomínio Horizontal,
 * Loteamento) e vincula cada obra à sua grade via obras.grade_id.
 */
class CreateProducaoGradesTables extends Migration
{
    public function up()
    {
        Model::query("CREATE TABLE IF NOT EXISTS `producao_grades` (
            `id` INT AUTO_INCREMENT PRIMARY KEY,
            `nome` VARCHAR(160) NOT NULL,
            `tipo_empreendimento` VARCHAR(100) NOT NULL,
            `descricao` TEXT NULL,
            `blocos_padrao` TEXT NULL,
            `ativo` TINYINT DEFAULT 1,
            `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

        Model::query("CREATE TABLE IF NOT EXISTS `producao_grade_itens` (
            `id` INT AUTO_INCREMENT PRIMARY KEY,
            `grade_id` INT NOT NULL,
            `categoria` VARCHAR(30) NOT NULL,
            `parent_id` INT NULL,
            `codigo` VARCHAR(40) NULL,
            `codigo_composicao` VARCHAR(40) NULL,
            `nome` VARCHAR(160) NOT NULL,
            `unidade` VARCHAR(20) NULL,
            `quantidade_total` DECIMAL(14,4) DEFAULT 0.0000,
            `qtd_divisao` DECIMAL(14,4) DEFAULT 1.0000,
            `qtd_por_apto_real` DECIMAL(14,4) NULL,
            `valor_orcado` DECIMAL(14,2) DEFAULT 0.00,
            `ordem` INT DEFAULT 0,
            `observacoes` TEXT NULL,
            `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

        if (!$this->columnExists('obras', 'grade_id'))
        {
            Model::query("ALTER TABLE `obras` ADD COLUMN `grade_id` INT NULL;");
        }

        $this->seedGradesIniciais();
    }

    public function down()
    {
        Model::query("DROP TABLE IF EXISTS `producao_grade_itens`;");
        Model::query("DROP TABLE IF EXISTS `producao_grades`;");
    }

    /**
     * Popula 2 grades modelo prontas para uso imediato caso não exista nenhuma cadastrada.
     */
    private function seedGradesIniciais(): void
    {
        $qtd = (int) Model::query("SELECT COUNT(*) FROM producao_grades")->fetchColumn();
        if ($qtd > 0)
        {
            return;
        }

        $pdo = Model::getPdo();

        // Grade 1: Residencial Vertical (Torre)
        Model::query(
            "INSERT INTO producao_grades (nome, tipo_empreendimento, descricao, blocos_padrao, ativo)
             VALUES (?, ?, ?, ?, 1)",
            [
                'Residencial Vertical — Padrão Torre',
                'Torre Vertical',
                'Estrutura padrão de serviços para torres residenciais com fundação, superestrutura, instalações, acabamentos e infraestrutura externa.',
                '["BL 1"]'
            ]
        );
        $grade1Id = (int) $pdo->lastInsertId();

        $itensG1 = [
            [
                'categoria' => 'habitacao', 'codigo' => '01', 'nome' => 'FUNDAÇÃO TORRE / GARAGEM', 'ordem' => 1,
                'filhos' => [
                    [
                        'codigo' => '01.01', 'nome' => 'SERVIÇOS PRELIMINARES', 'ordem' => 1,
                        'filhos' => [
                            ['codigo' => '01.01.01', 'comp' => 'C.241', 'nome' => 'LOCAÇÃO DE OBRA (COM GABARITO)', 'un' => 'M2', 'qtd' => 1920.00, 'div' => 1.00, 'orc' => 48500.00, 'ordem' => 1]
                        ]
                    ],
                    [
                        'codigo' => '01.02', 'nome' => 'ESTACAS HÉLICE', 'ordem' => 2,
                        'filhos' => [
                            ['codigo' => '01.02.01', 'comp' => 'C.252', 'nome' => 'LOCAÇÃO DE FUROS COM AREIA', 'un' => 'UN', 'qtd' => 166.00, 'div' => 1.00, 'orc' => 8200.00, 'ordem' => 1],
                            ['codigo' => '01.02.02', 'comp' => 'C.019', 'nome' => 'ARMAÇÃO EM AÇO CA-50/60 — ESTACAS', 'un' => 'KG', 'qtd' => 17715.17, 'div' => 1.00, 'orc' => 265000.00, 'ordem' => 2],
                            ['codigo' => '01.02.03', 'comp' => 'C.035', 'nome' => 'CONCRETO FCK=30,0 MPA USINADO BOMBEÁVEL — ESTACAS', 'un' => 'M3', 'qtd' => 1507.76, 'div' => 1.00, 'orc' => 1120000.00, 'ordem' => 3]
                        ]
                    ]
                ]
            ],
            [
                'categoria' => 'habitacao', 'codigo' => '02', 'nome' => 'TORRE RESIDENCIAL (PAVIMENTOS TIPO)', 'ordem' => 2,
                'filhos' => [
                    ['codigo' => '02.01', 'comp' => 'C.210', 'nome' => 'ESTRUTURA DE CONCRETO ARMADO', 'un' => 'M2', 'qtd' => 12800.00, 'div' => 160.00, 'orc' => 6400000.00, 'ordem' => 1],
                    ['codigo' => '02.02', 'comp' => 'C.315', 'nome' => 'ALVENARIA E REVESTIMENTOS INTERNOS', 'un' => 'M2', 'qtd' => 19200.00, 'div' => 160.00, 'orc' => 3850000.00, 'ordem' => 2],
                    ['codigo' => '02.03', 'comp' => 'C.340', 'nome' => 'INSTALAÇÕES ELÉTRICAS E HIDROSSANITÁRIAS', 'un' => 'UN', 'qtd' => 160.00, 'div' => 160.00, 'orc' => 2950000.00, 'ordem' => 3]
                ]
            ],
            [
                'categoria' => 'infra', 'codigo' => '09', 'nome' => 'TERRAPLENAGEM', 'ordem' => 1,
                'filhos' => [
                    ['codigo' => '09.01', 'comp' => 'C.501', 'nome' => 'LIMPEZA, CORTE E ATERRO', 'un' => 'M3', 'qtd' => 4200.00, 'div' => 1.00, 'orc' => 340000.00, 'ordem' => 1],
                    ['codigo' => '09.02', 'comp' => 'C.504', 'nome' => 'COMPACTAÇÃO E REGULARIZAÇÃO', 'un' => 'M2', 'qtd' => 3800.00, 'div' => 1.00, 'orc' => 214269.10, 'ordem' => 2]
                ]
            ],
            [
                'categoria' => 'infra', 'codigo' => '10', 'nome' => 'DRENAGEM, REDES E PAVIMENTAÇÃO', 'ordem' => 2,
                'filhos' => [
                    ['codigo' => '10.01', 'comp' => 'C.520', 'nome' => 'DRENAGEM PLUVIAL E CAIXAS', 'un' => 'M', 'qtd' => 620.00, 'div' => 1.00, 'orc' => 420000.00, 'ordem' => 1],
                    ['codigo' => '10.02', 'comp' => 'C.540', 'nome' => 'REDES DE ÁGUA E ESGOTO', 'un' => 'M', 'qtd' => 1190.00, 'div' => 1.00, 'orc' => 600000.00, 'ordem' => 2],
                    ['codigo' => '10.03', 'comp' => 'C.565', 'nome' => 'PAVIMENTAÇÃO E PAISAGISMO', 'un' => 'M2', 'qtd' => 2400.00, 'div' => 1.00, 'orc' => 670000.00, 'ordem' => 3]
                ]
            ]
        ];
        foreach ($itensG1 as $item)
        {
            $this->inserirItemGradeRecursivo($grade1Id, $item['categoria'], null, $item);
        }

        // Grade 2: Condomínio Horizontal (Casas)
        Model::query(
            "INSERT INTO producao_grades (nome, tipo_empreendimento, descricao, blocos_padrao, ativo)
             VALUES (?, ?, ?, ?, 1)",
            [
                'Condomínio Horizontal — Casas & Infra',
                'Condomínio Horizontal',
                'Grade voltada a empreendimentos horizontais divididos por quadras, com radier, alvenaria, cobertura e infraestrutura viária.',
                '["QD 1","QD 2"]'
            ]
        );
        $grade2Id = (int) $pdo->lastInsertId();

        $itensG2 = [
            [
                'categoria' => 'habitacao', 'codigo' => '01', 'nome' => 'CASAS — INFRA E SUPRAESTRUTURA', 'ordem' => 1,
                'filhos' => [
                    ['codigo' => '01.01', 'comp' => 'C.110', 'nome' => 'FUNDAÇÃO EM RADIER DE CONCRETO', 'un' => 'M2', 'qtd' => 6000.00, 'div' => 100.00, 'orc' => 1800000.00, 'ordem' => 1],
                    ['codigo' => '01.02', 'comp' => 'C.220', 'nome' => 'ALVENARIA ESTRUTURAL E LAJE', 'un' => 'M2', 'qtd' => 11200.00, 'div' => 100.00, 'orc' => 3200000.00, 'ordem' => 2],
                    ['codigo' => '01.03', 'comp' => 'C.280', 'nome' => 'COBERTURA E TELHADO', 'un' => 'M2', 'qtd' => 6500.00, 'div' => 100.00, 'orc' => 1450000.00, 'ordem' => 3]
                ]
            ],
            [
                'categoria' => 'habitacao', 'codigo' => '02', 'nome' => 'CASAS — INSTALAÇÕES E ACABAMENTOS', 'ordem' => 2,
                'filhos' => [
                    ['codigo' => '02.01', 'comp' => 'C.345', 'nome' => 'REVESTIMENTO, PISO E PINTURA', 'un' => 'UN', 'qtd' => 100.00, 'div' => 100.00, 'orc' => 2900000.00, 'ordem' => 1],
                    ['codigo' => '02.02', 'comp' => 'C.360', 'nome' => 'ESQUADRIAS, LOUÇAS E METAIS', 'un' => 'UN', 'qtd' => 100.00, 'div' => 100.00, 'orc' => 1350000.00, 'ordem' => 2]
                ]
            ],
            [
                'categoria' => 'infra', 'codigo' => '05', 'nome' => 'INFRAESTRUTURA VIÁRIA E REDES', 'ordem' => 1,
                'filhos' => [
                    ['codigo' => '05.01', 'comp' => 'C.501', 'nome' => 'TERRAPLENAGEM DE QUADRAS E VIAS', 'un' => 'M3', 'qtd' => 8500.00, 'div' => 1.00, 'orc' => 520000.00, 'ordem' => 1],
                    ['codigo' => '05.02', 'comp' => 'C.560', 'nome' => 'GUIAS, SARJETAS E PAVIMENTAÇÃO INTERTRAVADA', 'un' => 'M2', 'qtd' => 5400.00, 'div' => 1.00, 'orc' => 980000.00, 'ordem' => 2],
                    ['codigo' => '05.03', 'comp' => 'C.590', 'nome' => 'REDE ELÉTRICA E ILUMINAÇÃO VIÁRIA', 'un' => 'VB', 'qtd' => 1.00, 'div' => 1.00, 'orc' => 410000.00, 'ordem' => 3]
                ]
            ]
        ];
        foreach ($itensG2 as $item)
        {
            $this->inserirItemGradeRecursivo($grade2Id, $item['categoria'], null, $item);
        }
    }

    private function inserirItemGradeRecursivo(int $gradeId, string $categoria, ?int $parentId, array $node): void
    {
        $temFilhos = !empty($node['filhos']) && is_array($node['filhos']);
        $qtd = $temFilhos ? 0.0 : (float) ($node['qtd'] ?? 0);
        $div = max(0.0001, (float) ($node['div'] ?? 1));
        $real = $temFilhos ? null : round($qtd / $div, 4);
        $orc = $temFilhos ? 0.0 : (float) ($node['orc'] ?? 0);

        Model::query(
            "INSERT INTO producao_grade_itens (
                grade_id, categoria, parent_id, codigo, codigo_composicao, nome, unidade,
                quantidade_total, qtd_divisao, qtd_por_apto_real, valor_orcado, ordem, observacoes
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [
                $gradeId,
                $categoria,
                $parentId,
                $node['codigo'] ?? '',
                $node['comp'] ?? '',
                $node['nome'],
                $node['un'] ?? '',
                $qtd,
                $div,
                $real,
                $orc,
                (int) ($node['ordem'] ?? 0),
                $node['obs'] ?? ''
            ]
        );

        $newId = (int) Model::getPdo()->lastInsertId();
        if ($temFilhos)
        {
            foreach ($node['filhos'] as $filho)
            {
                $this->inserirItemGradeRecursivo($gradeId, $categoria, $newId, $filho);
            }
        }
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
