<?php

require_once __DIR__ . '/../../kore/Seeder.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * DatabaseSeeder — Popula usuário admin, Bases (MC3, IGN) e Obras iniciais do LeanApp Controle.
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        date_default_timezone_set('America/Sao_Paulo');
        $this->seedAdmin();
        $this->seedBasesEObras();
        $this->seedProducaoNos();
    }

    /**
     * Cria o usuário administrador padrão do Kore caso ainda não exista.
     */
    private function seedAdmin(): void
    {
        try
        {
            $username = 'admin';
            $email = 'admin@leanapp.local';
            $password = password_hash('admin123', PASSWORD_DEFAULT);
            $token = bin2hex(random_bytes(32));

            $stmt = Model::query("SELECT id FROM users WHERE username = ? OR email = ? LIMIT 1", [$username, $email]);
            $existing = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$existing)
            {
                Model::query(
                    "INSERT INTO users (name, username, email, password, role, token) VALUES (?, ?, ?, ?, ?, ?)",
                    ['Administrador LeanApp Controle', $username, $email, $password, 'admin', $token]
                );
                echo "  -> Usuario Admin criado: [admin / admin123]\n";
            }
            else
            {
                echo "  -> Usuario Admin ja existente.\n";
            }
        }
        catch (Exception $e)
        {
            echo "  -> Aviso ao criar admin: " . $e->getMessage() . "\n";
        }
    }

    /**
     * Popula as bases iniciais (MC3 e IGN) e as obras de referência.
     */
    private function seedBasesEObras(): void
    {
        $bases = [
            ['codigo' => 'MC3', 'nome' => 'Base MC3'],
            ['codigo' => 'IGN', 'nome' => 'Base IGN']
        ];

        $baseIds = [];
        foreach ($bases as $b)
        {
            $stmt = Model::query("SELECT id FROM bases WHERE codigo = ? LIMIT 1", [$b['codigo']]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($row)
            {
                $baseIds[$b['codigo']] = (int) $row['id'];
            }
            else
            {
                Model::query("INSERT INTO bases (codigo, nome, ativo) VALUES (?, ?, 1)", [$b['codigo'], $b['nome']]);
                $stmt2 = Model::query("SELECT id FROM bases WHERE codigo = ? LIMIT 1", [$b['codigo']]);
                $baseIds[$b['codigo']] = (int) $stmt2->fetch(PDO::FETCH_ASSOC)['id'];
                echo "  -> Base criada: {$b['codigo']}\n";
            }
        }

        $obras = [
            ['base' => 'MC3', 'nome' => 'Morada do Sol', 'coordenador' => 'Carlos Alexandre Azevedo Genovez', 'gerente' => 'Gerente Morada do Sol'],
            ['base' => 'MC3', 'nome' => 'Parque Pontal', 'coordenador' => 'Carlos Alexandre Azevedo Genovez', 'gerente' => 'Gerente Parque Pontal'],
            ['base' => 'MC3', 'nome' => 'Unik Imigrantes', 'coordenador' => 'Carlos Alexandre Azevedo Genovez', 'gerente' => 'Gerente Unik Imigrantes'],
            ['base' => 'IGN', 'nome' => 'Lumy Brick', 'coordenador' => 'Coordenação IGN', 'gerente' => 'Gerente Lumy Brick']
        ];

        foreach ($obras as $o)
        {
            $baseId = $baseIds[$o['base']];
            $stmt = Model::query("SELECT id FROM obras WHERE base_id = ? AND nome = ? LIMIT 1", [$baseId, $o['nome']]);
            if (!$stmt->fetch(PDO::FETCH_ASSOC))
            {
                Model::query(
                    "INSERT INTO obras (base_id, nome, coordenador, gerente, meta_percentual, ativo) VALUES (?, ?, ?, ?, 95.00, 1)",
                    [$baseId, $o['nome'], $o['coordenador'], $o['gerente']]
                );
                echo "  -> Obra criada: {$o['nome']} ({$o['base']})\n";
            }
        }
    }

    /**
     * Popula uma estrutura exemplo inicial das árvores de Habitação e Infra
     * para cada obra cadastrada que ainda não possua itens de Produção.
     */
    private function seedProducaoNos(): void
    {
        $obras = Model::query("SELECT id, nome FROM obras ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        if (empty($obras))
        {
            return;
        }

        $estruturaExemplo = [
            // Árvore de Habitação
            [
                'categoria' => 'habitacao',
                'codigo' => 'HAB-01',
                'nome' => 'Bloco A',
                'status' => 'em_andamento',
                'progresso' => 65.00,
                'ordem' => 1,
                'observacoes' => 'Bloco residencial principal com 8 pavimentos.',
                'filhos' => [
                    ['codigo' => 'HAB-01.1', 'codigo_composicao' => 'C.101', 'unidade' => 'M3', 'nome' => 'Fundação e Infraestrutura do Bloco', 'status' => 'concluido', 'progresso' => 100.00, 'valor_orcado' => 1450000.00, 'valor_medido_acumulado' => 1450000.00, 'valor_medido_mes' => 0.00, 'ordem' => 1, 'observacoes' => 'Estacas e blocos de coroamento concluídos.'],
                    [
                        'codigo' => 'HAB-01.2',
                        'nome' => 'Estrutura e Alvenaria',
                        'status' => 'em_andamento',
                        'progresso' => 70.00,
                        'ordem' => 2,
                        'observacoes' => 'Execução dos pavimentos tipo em andamento.',
                        'filhos' => [
                            ['codigo' => 'HAB-01.2.1', 'codigo_composicao' => 'C.210', 'unidade' => 'M2', 'nome' => '1º ao 4º Pavimento', 'status' => 'concluido', 'progresso' => 100.00, 'valor_orcado' => 2680000.00, 'valor_medido_acumulado' => 2680000.00, 'valor_medido_mes' => 0.00, 'ordem' => 1, 'observacoes' => 'Lajes e alvenaria finalizadas.'],
                            ['codigo' => 'HAB-01.2.2', 'codigo_composicao' => 'C.215', 'unidade' => 'M2', 'nome' => '5º ao 8º Pavimento', 'status' => 'em_andamento', 'progresso' => 40.00, 'valor_orcado' => 2950000.00, 'valor_medido_acumulado' => 1180000.00, 'valor_medido_mes' => 142500.00, 'ordem' => 2, 'observacoes' => 'Concretagem da laje do 6º pavimento em execução.']
                        ]
                    ],
                    ['codigo' => 'HAB-01.3', 'codigo_composicao' => 'C.340', 'unidade' => 'M2', 'nome' => 'Instalações e Acabamentos', 'status' => 'em_andamento', 'progresso' => 25.00, 'valor_orcado' => 2100000.00, 'valor_medido_acumulado' => 525000.00, 'valor_medido_mes' => 68400.00, 'ordem' => 3, 'observacoes' => 'Prumadas hidráulicas e elétricas iniciadas.']
                ]
            ],
            [
                'categoria' => 'habitacao',
                'codigo' => 'HAB-02',
                'nome' => 'Bloco B',
                'status' => 'em_andamento',
                'progresso' => 46.67,
                'ordem' => 2,
                'observacoes' => 'Segundo bloco residencial do empreendimento.',
                'filhos' => [
                    ['codigo' => 'HAB-02.1', 'codigo_composicao' => 'C.102', 'unidade' => 'M3', 'nome' => 'Fundação', 'status' => 'concluido', 'progresso' => 100.00, 'valor_orcado' => 1220000.00, 'valor_medido_acumulado' => 1220000.00, 'valor_medido_mes' => 0.00, 'ordem' => 1, 'observacoes' => 'Fundação liberada para superestrutura.'],
                    ['codigo' => 'HAB-02.2', 'codigo_composicao' => 'C.218', 'unidade' => 'M2', 'nome' => 'Estrutura', 'status' => 'em_andamento', 'progresso' => 40.00, 'valor_orcado' => 3850000.00, 'valor_medido_acumulado' => 1540000.00, 'valor_medido_mes' => 185000.00, 'ordem' => 2, 'observacoes' => 'Pilares e vigas do 3º pavimento.'],
                    ['codigo' => 'HAB-02.3', 'codigo_composicao' => 'C.355', 'unidade' => 'M2', 'nome' => 'Acabamentos', 'status' => 'nao_iniciado', 'progresso' => 0.00, 'valor_orcado' => 1950000.00, 'valor_medido_acumulado' => 0.00, 'valor_medido_mes' => 0.00, 'ordem' => 3, 'observacoes' => 'Previsto após conclusão da alvenaria.']
                ]
            ],
            [
                'categoria' => 'habitacao',
                'codigo' => 'HAB-03',
                'nome' => 'Áreas Comuns',
                'status' => 'nao_iniciado',
                'progresso' => 0.00,
                'ordem' => 3,
                'observacoes' => 'Edificações de apoio e convivência.',
                'filhos' => [
                    ['codigo' => 'HAB-03.1', 'codigo_composicao' => 'C.401', 'unidade' => 'VB', 'nome' => 'Portaria e Guarita', 'status' => 'nao_iniciado', 'progresso' => 0.00, 'valor_orcado' => 320000.00, 'valor_medido_acumulado' => 0.00, 'valor_medido_mes' => 0.00, 'ordem' => 1, 'observacoes' => ''],
                    ['codigo' => 'HAB-03.2', 'codigo_composicao' => 'C.412', 'unidade' => 'M2', 'nome' => 'Salão de Festas e Lazer', 'status' => 'nao_iniciado', 'progresso' => 0.00, 'valor_orcado' => 680000.00, 'valor_medido_acumulado' => 0.00, 'valor_medido_mes' => 0.00, 'ordem' => 2, 'observacoes' => '']
                ]
            ],
            // Árvore de Infra
            [
                'categoria' => 'infra',
                'codigo' => 'INF-01',
                'nome' => 'Terraplenagem',
                'status' => 'concluido',
                'progresso' => 100.00,
                'ordem' => 1,
                'observacoes' => 'Movimentação de terra e platôs concluídos.',
                'filhos' => [
                    ['codigo' => 'INF-01.1', 'codigo_composicao' => 'C.501', 'unidade' => 'M3', 'nome' => 'Limpeza e Corte/Aterro', 'status' => 'concluido', 'progresso' => 100.00, 'valor_orcado' => 340000.00, 'valor_medido_acumulado' => 340000.00, 'valor_medido_mes' => 0.00, 'ordem' => 1, 'observacoes' => ''],
                    ['codigo' => 'INF-01.2', 'codigo_composicao' => 'C.504', 'unidade' => 'M2', 'nome' => 'Compactação e Regularização', 'status' => 'concluido', 'progresso' => 100.00, 'valor_orcado' => 214269.10, 'valor_medido_acumulado' => 214269.10, 'valor_medido_mes' => 0.00, 'ordem' => 2, 'observacoes' => 'Ensaios de grau de compactação aprovados.']
                ]
            ],
            [
                'categoria' => 'infra',
                'codigo' => 'INF-02',
                'nome' => 'Drenagem Pluvial',
                'status' => 'em_andamento',
                'progresso' => 75.00,
                'ordem' => 2,
                'observacoes' => 'Rede principal de águas pluviais.',
                'filhos' => [
                    ['codigo' => 'INF-02.1', 'codigo_composicao' => 'C.520', 'unidade' => 'M', 'nome' => 'Galerias e Tubulações', 'status' => 'concluido', 'progresso' => 100.00, 'valor_orcado' => 420000.00, 'valor_medido_acumulado' => 420000.00, 'valor_medido_mes' => 0.00, 'ordem' => 1, 'observacoes' => 'Assentamento concluído.'],
                    ['codigo' => 'INF-02.2', 'codigo_composicao' => 'C.525', 'unidade' => 'UN', 'nome' => 'Bocas de Lobo e Poços de Visita', 'status' => 'em_andamento', 'progresso' => 50.00, 'valor_orcado' => 185000.00, 'valor_medido_acumulado' => 92500.00, 'valor_medido_mes' => 18500.00, 'ordem' => 2, 'observacoes' => 'Execução das caixas no trecho sul.']
                ]
            ],
            [
                'categoria' => 'infra',
                'codigo' => 'INF-03',
                'nome' => 'Redes de Água e Esgoto',
                'status' => 'em_andamento',
                'progresso' => 45.00,
                'ordem' => 3,
                'observacoes' => 'Saneamento interno e interligações.',
                'filhos' => [
                    ['codigo' => 'INF-03.1', 'codigo_composicao' => 'C.540', 'unidade' => 'M', 'nome' => 'Rede de Abastecimento de Água', 'status' => 'em_andamento', 'progresso' => 60.00, 'valor_orcado' => 290000.00, 'valor_medido_acumulado' => 174000.00, 'valor_medido_mes' => 24600.00, 'ordem' => 1, 'observacoes' => ''],
                    ['codigo' => 'INF-03.2', 'codigo_composicao' => 'C.545', 'unidade' => 'M', 'nome' => 'Rede Coletora de Esgoto', 'status' => 'em_andamento', 'progresso' => 30.00, 'valor_orcado' => 310000.00, 'valor_medido_acumulado' => 93000.00, 'valor_medido_mes' => 15400.00, 'ordem' => 2, 'observacoes' => '']
                ]
            ],
            [
                'categoria' => 'infra',
                'codigo' => 'INF-04',
                'nome' => 'Pavimentação e Vias',
                'status' => 'nao_iniciado',
                'progresso' => 0.00,
                'ordem' => 4,
                'observacoes' => 'Aguardando conclusão das valas de saneamento.',
                'filhos' => [
                    ['codigo' => 'INF-04.1', 'codigo_composicao' => 'C.560', 'unidade' => 'M', 'nome' => 'Guias, Sarjetas e Base', 'status' => 'nao_iniciado', 'progresso' => 0.00, 'valor_orcado' => 260000.00, 'valor_medido_acumulado' => 0.00, 'valor_medido_mes' => 0.00, 'ordem' => 1, 'observacoes' => ''],
                    ['codigo' => 'INF-04.2', 'codigo_composicao' => 'C.565', 'unidade' => 'M2', 'nome' => 'Capa Asfáltica / Intertravado', 'status' => 'nao_iniciado', 'progresso' => 0.00, 'valor_orcado' => 410000.00, 'valor_medido_acumulado' => 0.00, 'valor_medido_mes' => 0.00, 'ordem' => 2, 'observacoes' => '']
                ]
            ],
            [
                'categoria' => 'infra',
                'codigo' => 'INF-05',
                'codigo_composicao' => 'C.590',
                'unidade' => 'VB',
                'nome' => 'Energia e Iluminação Pública',
                'status' => 'nao_iniciado',
                'progresso' => 0.00,
                'valor_orcado' => 380000.00,
                'valor_medido_acumulado' => 0.00,
                'valor_medido_mes' => 0.00,
                'ordem' => 5,
                'observacoes' => 'Rede elétrica externa e postes de iluminação.'
            ]
        ];

        foreach ($obras as $obra)
        {
            $obraId = (int) $obra['id'];
            $count = (int) Model::query("SELECT COUNT(*) FROM producao_nos WHERE obra_id = ?", [$obraId])->fetchColumn();
            if ($count > 0)
            {
                continue;
            }

            foreach ($estruturaExemplo as $no)
            {
                $this->inserirNoProducaoRecursivo($obraId, $no['categoria'], null, $no);
            }
            echo "  -> Árvores de Produção (Habitação e Infra) populadas para obra: {$obra['nome']}\n";
        }
    }

    /**
     * Insere um nó de Produção e seus filhos recursivamente.
     */
    private function inserirNoProducaoRecursivo(int $obraId, string $categoria, ?int $parentId, array $node): void
    {
        Model::query(
            "INSERT INTO producao_nos (
                obra_id, categoria, parent_id, codigo, codigo_composicao, nome, unidade,
                status, progresso, valor_orcado, valor_medido_acumulado, valor_medido_mes,
                competencia, ordem, observacoes
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [
                $obraId,
                $categoria,
                $parentId,
                $node['codigo'] ?? '',
                $node['codigo_composicao'] ?? '',
                $node['nome'],
                $node['unidade'] ?? '',
                $node['status'] ?? 'nao_iniciado',
                $node['progresso'] ?? 0.00,
                $node['valor_orcado'] ?? 0.00,
                $node['valor_medido_acumulado'] ?? 0.00,
                $node['valor_medido_mes'] ?? 0.00,
                $node['competencia'] ?? '2026-11',
                $node['ordem'] ?? 0,
                $node['observacoes'] ?? ''
            ]
        );

        $newId = (int) Model::query("SELECT id FROM producao_nos ORDER BY id DESC LIMIT 1")->fetchColumn();

        if (!empty($node['filhos']) && is_array($node['filhos']))
        {
            foreach ($node['filhos'] as $filho)
            {
                $this->inserirNoProducaoRecursivo($obraId, $categoria, $newId, $filho);
            }
        }
    }
}
