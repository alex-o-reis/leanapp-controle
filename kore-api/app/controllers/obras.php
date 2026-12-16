<?php

require_once __DIR__ . '/../../kore/Controller.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Controller REST de Obras e Responsáveis (Coordenador e Gerente).
 */
class Obras extends Controller
{
    /**
     * Lista obras com filtro opcional por base_id, ou retorna uma obra por ID.
     */
    public function get($id = null)
    {
        if ($id)
        {
            $stmt = Model::query(
                "SELECT o.*, b.codigo AS base_codigo, b.nome AS base_nome
                 FROM obras o
                 LEFT JOIN bases b ON b.id = o.base_id
                 WHERE o.id = ? LIMIT 1",
                [(int) $id]
            );
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row)
            {
                return $this->error('Obra não encontrada.', 404);
            }
            return $this->json($row);
        }

        $where = [];
        $params = [];

        $baseId = $this->request->get('base_id');
        if ($baseId !== null && $baseId !== '')
        {
            $where[] = 'o.base_id = ?';
            $params[] = (int) $baseId;
        }

        $ativo = $this->request->get('ativo');
        if ($ativo !== null && $ativo !== '')
        {
            $where[] = 'o.ativo = ?';
            $params[] = (int) $ativo;
        }

        $sql = "SELECT o.*, b.codigo AS base_codigo, b.nome AS base_nome
                FROM obras o
                LEFT JOIN bases b ON b.id = o.base_id";
        if (!empty($where))
        {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $sql .= ' ORDER BY b.codigo ASC, o.nome ASC';

        $stmt = Model::query($sql, $params);
        return $this->json($stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    /**
     * Cadastra uma nova obra vinculada a uma base.
     */
    public function post()
    {
        $data = $this->request->input();
        $baseId = (int) ($data['base_id'] ?? 0);
        $nome = trim((string) ($data['nome'] ?? ''));

        if ($baseId <= 0 || $nome === '')
        {
            return $this->error('Selecione a base e informe o nome da obra.', 422);
        }

        $coordenador = trim((string) ($data['coordenador'] ?? ''));
        $gerente = trim((string) ($data['gerente'] ?? ''));
        $meta = isset($data['meta_percentual']) && $data['meta_percentual'] !== '' ? (float) $data['meta_percentual'] : 95.00;
        $ativo = isset($data['ativo']) ? (int) $data['ativo'] : 1;

        Model::query(
            "INSERT INTO obras (base_id, nome, coordenador, gerente, meta_percentual, ativo) VALUES (?, ?, ?, ?, ?, ?)",
            [$baseId, $nome, $coordenador, $gerente, $meta, $ativo]
        );

        $created = Model::query("SELECT * FROM obras ORDER BY id DESC LIMIT 1")->fetch(PDO::FETCH_ASSOC);
        return $this->json(['message' => 'Obra cadastrada com sucesso!', 'data' => $created], 201);
    }

    /**
     * Atualiza os dados de uma obra (incluindo coordenador, gerente e meta).
     */
    public function put($id = null)
    {
        if (!$id)
        {
            return $this->error('ID da obra não informado.', 400);
        }

        $data = $this->request->input();
        $baseId = (int) ($data['base_id'] ?? 0);
        $nome = trim((string) ($data['nome'] ?? ''));

        if ($baseId <= 0 || $nome === '')
        {
            return $this->error('Selecione a base e informe o nome da obra.', 422);
        }

        $coordenador = trim((string) ($data['coordenador'] ?? ''));
        $gerente = trim((string) ($data['gerente'] ?? ''));
        $meta = isset($data['meta_percentual']) && $data['meta_percentual'] !== '' ? (float) $data['meta_percentual'] : 95.00;
        $ativo = isset($data['ativo']) ? (int) $data['ativo'] : 1;

        Model::query(
            "UPDATE obras SET base_id = ?, nome = ?, coordenador = ?, gerente = ?, meta_percentual = ?, ativo = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            [$baseId, $nome, $coordenador, $gerente, $meta, $ativo, (int) $id]
        );

        $updated = Model::query("SELECT * FROM obras WHERE id = ? LIMIT 1", [(int) $id])->fetch(PDO::FETCH_ASSOC);
        return $this->json(['message' => 'Obra atualizada com sucesso!', 'data' => $updated]);
    }

    /**
     * Exclui uma obra caso não haja registros vinculados.
     */
    public function delete($id = null)
    {
        if (!$id)
        {
            return $this->error('ID da obra não informado.', 400);
        }

        // Remove árvores de Produção vinculadas antes de excluir a obra para evitar registros órfãos.
        Model::query("DELETE FROM producao_nos WHERE obra_id = ?", [(int) $id]);

        Model::query("DELETE FROM obras WHERE id = ?", [(int) $id]);
        return $this->json(['message' => 'Obra removida com sucesso.']);
    }
}
