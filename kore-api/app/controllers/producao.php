<?php

require_once __DIR__ . '/../../kore/Controller.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Controller REST de Produção — Gerencia os nós hierárquicos das árvores
 * de Habitação e Infra vinculados a cada Obra.
 */
class Producao extends Controller
{
    /**
     * Categorias válidas das árvores de Produção.
     */
    private const CATEGORIAS_VALIDAS = ['habitacao', 'infra'];

    /**
     * Status permitidos para cada nó de Produção.
     */
    private const STATUS_VALIDOS = ['nao_iniciado', 'em_andamento', 'concluido', 'atrasado'];

    /**
     * Lista nós de produção (filtrando por obra_id e/ou categoria), ou retorna um nó específico por ID.
     */
    public function get($id = null)
    {
        if ($id)
        {
            $stmt = Model::query(
                "SELECT p.*, o.nome AS obra_nome
                 FROM producao_nos p
                 LEFT JOIN obras o ON o.id = p.obra_id
                 WHERE p.id = ? LIMIT 1",
                [(int) $id]
            );
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row)
            {
                return $this->error('Item de produção não encontrado.', 404);
            }
            return $this->json($row);
        }

        $where = [];
        $params = [];

        $obraId = $this->request->get('obra_id');
        if ($obraId !== null && $obraId !== '')
        {
            $where[] = 'p.obra_id = ?';
            $params[] = (int) $obraId;
        }

        $categoria = $this->request->get('categoria');
        if ($categoria !== null && $categoria !== '')
        {
            $where[] = 'p.categoria = ?';
            $params[] = strtolower(trim((string) $categoria));
        }

        $sql = "SELECT p.*, o.nome AS obra_nome
                FROM producao_nos p
                LEFT JOIN obras o ON o.id = p.obra_id";
        if (!empty($where))
        {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $sql .= ' ORDER BY p.categoria ASC, p.ordem ASC, p.id ASC';

        $stmt = Model::query($sql, $params);
        return $this->json($stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    /**
     * Cria um novo nó na árvore de Habitação ou Infra.
     */
    public function post()
    {
        $data = $this->request->input();
        $obraId = (int) ($data['obra_id'] ?? 0);
        $categoria = strtolower(trim((string) ($data['categoria'] ?? '')));
        $nome = trim((string) ($data['nome'] ?? ''));

        if ($obraId <= 0)
        {
            return $this->error('Selecione a obra antes de criar um item de produção.', 422);
        }

        if (!in_array($categoria, self::CATEGORIAS_VALIDAS, true))
        {
            return $this->error('Categoria inválida. Utilize "habitacao" ou "infra".', 422);
        }

        if ($nome === '')
        {
            return $this->error('Informe o nome do item de produção.', 422);
        }

        $parentId = isset($data['parent_id']) && $data['parent_id'] !== '' && $data['parent_id'] !== null
            ? (int) $data['parent_id']
            : null;

        if ($parentId !== null)
        {
            $parent = Model::query("SELECT id, obra_id, categoria FROM producao_nos WHERE id = ? LIMIT 1", [$parentId])->fetch(PDO::FETCH_ASSOC);
            if (!$parent)
            {
                return $this->error('Item pai não encontrado.', 404);
            }
            if ((int) $parent['obra_id'] !== $obraId || $parent['categoria'] !== $categoria)
            {
                return $this->error('O item pai pertence a outra obra ou árvore.', 422);
            }
        }

        $codigo = trim((string) ($data['codigo'] ?? ''));
        $status = strtolower(trim((string) ($data['status'] ?? 'nao_iniciado')));
        if (!in_array($status, self::STATUS_VALIDOS, true))
        {
            $status = 'nao_iniciado';
        }

        $progresso = isset($data['progresso']) && $data['progresso'] !== ''
            ? max(0.0, min(100.0, (float) $data['progresso']))
            : 0.0;

        if ($status === 'concluido' && $progresso < 100.0 && !isset($data['progresso']))
        {
            $progresso = 100.0;
        }

        $ordem = isset($data['ordem']) && $data['ordem'] !== '' ? (int) $data['ordem'] : 0;
        $observacoes = trim((string) ($data['observacoes'] ?? ''));

        Model::query(
            "INSERT INTO producao_nos (obra_id, categoria, parent_id, codigo, nome, status, progresso, ordem, observacoes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [$obraId, $categoria, $parentId, $codigo, $nome, $status, $progresso, $ordem, $observacoes]
        );

        $created = Model::query("SELECT * FROM producao_nos ORDER BY id DESC LIMIT 1")->fetch(PDO::FETCH_ASSOC);
        return $this->json(['message' => 'Item de produção criado com sucesso!', 'data' => $created], 201);
    }

    /**
     * Atualiza os dados de um nó da árvore de Produção.
     */
    public function put($id = null)
    {
        if (!$id)
        {
            return $this->error('ID do item de produção não informado.', 400);
        }

        $nodeId = (int) $id;
        $atual = Model::query("SELECT * FROM producao_nos WHERE id = ? LIMIT 1", [$nodeId])->fetch(PDO::FETCH_ASSOC);
        if (!$atual)
        {
            return $this->error('Item de produção não encontrado.', 404);
        }

        $data = $this->request->input();
        $nome = trim((string) ($data['nome'] ?? $atual['nome']));
        if ($nome === '')
        {
            return $this->error('Informe o nome do item de produção.', 422);
        }

        $categoria = strtolower(trim((string) ($data['categoria'] ?? $atual['categoria'])));
        if (!in_array($categoria, self::CATEGORIAS_VALIDAS, true))
        {
            $categoria = $atual['categoria'];
        }

        $parentId = array_key_exists('parent_id', $data)
            ? (($data['parent_id'] !== '' && $data['parent_id'] !== null) ? (int) $data['parent_id'] : null)
            : ($atual['parent_id'] !== null ? (int) $atual['parent_id'] : null);

        // Impede ciclos hierárquicos ao mover um nó
        if ($parentId !== null)
        {
            $descendants = $this->collectSubtreeIds($nodeId);
            if (in_array($parentId, $descendants, true))
            {
                return $this->error('Um item não pode ser pai de si mesmo ou de seus subitens.', 422);
            }
        }

        $codigo = array_key_exists('codigo', $data) ? trim((string) $data['codigo']) : (string) ($atual['codigo'] ?? '');
        $status = strtolower(trim((string) ($data['status'] ?? $atual['status'])));
        if (!in_array($status, self::STATUS_VALIDOS, true))
        {
            $status = $atual['status'];
        }

        $progresso = array_key_exists('progresso', $data) && $data['progresso'] !== ''
            ? max(0.0, min(100.0, (float) $data['progresso']))
            : (float) $atual['progresso'];

        $ordem = array_key_exists('ordem', $data) && $data['ordem'] !== ''
            ? (int) $data['ordem']
            : (int) $atual['ordem'];

        $observacoes = array_key_exists('observacoes', $data)
            ? trim((string) $data['observacoes'])
            : (string) ($atual['observacoes'] ?? '');

        Model::query(
            "UPDATE producao_nos
             SET categoria = ?, parent_id = ?, codigo = ?, nome = ?, status = ?, progresso = ?, ordem = ?, observacoes = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?",
            [$categoria, $parentId, $codigo, $nome, $status, $progresso, $ordem, $observacoes, $nodeId]
        );

        $updated = Model::query("SELECT * FROM producao_nos WHERE id = ? LIMIT 1", [$nodeId])->fetch(PDO::FETCH_ASSOC);
        return $this->json(['message' => 'Item de produção atualizado com sucesso!', 'data' => $updated]);
    }

    /**
     * Exclui um nó e todos os seus subitens descendentes em cascata.
     */
    public function delete($id = null)
    {
        if (!$id)
        {
            return $this->error('ID do item de produção não informado.', 400);
        }

        $nodeId = (int) $id;
        $atual = Model::query("SELECT id FROM producao_nos WHERE id = ? LIMIT 1", [$nodeId])->fetch(PDO::FETCH_ASSOC);
        if (!$atual)
        {
            return $this->error('Item de produção não encontrado.', 404);
        }

        $idsToDelete = $this->collectSubtreeIds($nodeId);
        $placeholders = implode(',', array_fill(0, count($idsToDelete), '?'));
        Model::query("DELETE FROM producao_nos WHERE id IN ($placeholders)", $idsToDelete);

        return $this->json([
            'message' => 'Item removido com sucesso.',
            'deleted_count' => count($idsToDelete)
        ]);
    }

    /**
     * Coleta recursivamente o ID do nó informado e todos os seus descendentes.
     */
    private function collectSubtreeIds(int $rootId): array
    {
        $rows = Model::query("SELECT id, parent_id FROM producao_nos")->fetchAll(PDO::FETCH_ASSOC);
        $childrenByParent = [];
        foreach ($rows as $row)
        {
            $p = $row['parent_id'] !== null ? (int) $row['parent_id'] : 0;
            $childrenByParent[$p][] = (int) $row['id'];
        }

        $result = [];
        $queue = [$rootId];
        while (!empty($queue))
        {
            $current = array_shift($queue);
            if (in_array($current, $result, true))
            {
                continue;
            }
            $result[] = $current;
            if (!empty($childrenByParent[$current]))
            {
                foreach ($childrenByParent[$current] as $childId)
                {
                    $queue[] = $childId;
                }
            }
        }

        return $result;
    }
}
