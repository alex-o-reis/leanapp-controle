<?php

require_once __DIR__ . '/../../kore/Migration.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Migration de Tipos de Empreendimento — Cria a tabela tipos_empreendimento
 * para permitir que o usuário cadastre e gerencie seus próprios tipos no Cadastro de Grade.
 */
class CreateTiposEmpreendimentoTable extends Migration
{
    public function up()
    {
        Model::query("CREATE TABLE IF NOT EXISTS `tipos_empreendimento` (
            `id` INT AUTO_INCREMENT PRIMARY KEY,
            `nome` VARCHAR(120) NOT NULL,
            `ativo` TINYINT DEFAULT 1,
            `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;");

        $qtd = (int) Model::query("SELECT COUNT(*) FROM tipos_empreendimento")->fetchColumn();
        if ($qtd === 0)
        {
            $padroes = [
                'Torre Vertical',
                'Condomínio Horizontal',
                'Loteamento / Infra',
                'Comercial / Misto',
                'Galpão / Industrial',
                'Personalizado'
            ];
            foreach ($padroes as $nome)
            {
                Model::query("INSERT INTO tipos_empreendimento (nome, ativo) VALUES (?, 1)", [$nome]);
            }
        }
    }

    public function down()
    {
        Model::query("DROP TABLE IF EXISTS `tipos_empreendimento`;");
    }
}
