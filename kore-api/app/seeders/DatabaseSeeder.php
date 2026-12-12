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
}
