<?php

require_once __DIR__ . '/../../kore/Controller.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Controller REST de Produção — Gerencia os nós hierárquicos das árvores
 * de Habitação e Infra vinculados a cada Obra, incluindo valores físico-financeiros
 * (orçado, medido acumulado, produção no mês, composição, unidade e competência).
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

        $categoria = strtolower(trim((string) ($this->request->get('categoria') ?? '')));
        if ($categoria !== '' && $categoria !== 'todas')
        {
            $where[] = 'p.categoria = ?';
            $params[] = $categoria;
        }

        $sql = "SELECT p.*, o.nome AS obra_nome
                FROM producao_nos p
                LEFT JOIN obras o ON o.id = p.obra_id";
        if (!empty($where))
        {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $sql .= ' ORDER BY p.categoria ASC, p.ordem ASC, p.id ASC';

        $rows = Model::query($sql, $params)->fetchAll(PDO::FETCH_ASSOC);

        // Quando uma competência específica é solicitada, projeta os acumulados até o mês a partir de producao_lancamentos
        $competencia = trim((string) ($this->request->get('competencia') ?? ''));
        if ($obraId !== null && $obraId !== '' && preg_match('/^\d{4}-\d{2}$/', $competencia) && !empty($rows))
        {
            $hasLanc = (int) Model::query("SELECT COUNT(*) FROM producao_lancamentos WHERE obra_id = ?", [(int) $obraId])->fetchColumn();
            if ($hasLanc > 0)
            {
                $acumRows = Model::query(
                    "SELECT no_id,
                            SUM(CASE WHEN competencia <= ? THEN valor_mes ELSE 0 END) AS acum_ate_mes,
                            SUM(CASE WHEN competencia = ? THEN valor_mes ELSE 0 END) AS valor_no_mes
                     FROM producao_lancamentos
                     WHERE obra_id = ?
                     GROUP BY no_id",
                    [$competencia, $competencia, (int) $obraId]
                )->fetchAll(PDO::FETCH_ASSOC);

                $lancByNo = [];
                foreach ($acumRows as $ar)
                {
                    $lancByNo[(int) $ar['no_id']] = [
                        'acum' => round((float) ($ar['acum_ate_mes'] ?? 0), 2),
                        'mes'  => round((float) ($ar['valor_no_mes'] ?? 0), 2)
                    ];
                }

                $parentIds = [];
                foreach ($rows as $r)
                {
                    if ($r['parent_id'] !== null && (int) $r['parent_id'] > 0)
                    {
                        $parentIds[(int) $r['parent_id']] = true;
                    }
                }

                foreach ($rows as &$r)
                {
                    $nid = (int) $r['id'];
                    if (isset($parentIds[$nid]))
                    {
                        continue;
                    }
                    $info = $lancByNo[$nid] ?? ['acum' => 0.0, 'mes' => 0.0];
                    $orc = (float) ($r['valor_orcado'] ?? 0);
                    $r['valor_medido_acumulado'] = $info['acum'];
                    $r['valor_medido_mes'] = $info['mes'];
                    $r['competencia'] = $competencia;
                    if ($orc > 0)
                    {
                        $r['progresso'] = round(min(999.99, ($info['acum'] / $orc) * 100.0), 2);
                        $r['status'] = $r['progresso'] >= 99.95 ? 'concluido' : ($info['acum'] > 0 ? 'em_andamento' : 'nao_iniciado');
                    }
                }
                unset($r);
            }
        }

        return $this->json($rows);
    }

    /**
     * Lista as competências mensais (YYYY-MM) disponíveis no banco de lançamentos de uma obra.
     * Endpoint: GET /producao/competencias?obra_id=X
     */
    public function get_competencias()
    {
        $obraId = (int) ($this->request->get('obra_id') ?? 0);
        if ($obraId <= 0)
        {
            return $this->json([]);
        }

        $comps = Model::query(
            "SELECT DISTINCT competencia FROM producao_lancamentos WHERE obra_id = ? ORDER BY competencia DESC",
            [$obraId]
        )->fetchAll(PDO::FETCH_COLUMN);

        return $this->json(array_values(array_filter($comps)));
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
        $codigoComposicao = trim((string) ($data['codigo_composicao'] ?? ''));
        $unidade = strtoupper(trim((string) ($data['unidade'] ?? '')));
        $competencia = trim((string) ($data['competencia'] ?? ''));

        $valorOrcado = $this->parseMoney($data['valor_orcado'] ?? 0);
        $valorMedidoAcumulado = $this->parseMoney($data['valor_medido_acumulado'] ?? 0);
        $valorMedidoMes = $this->parseMoney($data['valor_medido_mes'] ?? 0);

        $status = strtolower(trim((string) ($data['status'] ?? 'nao_iniciado')));
        if (!in_array($status, self::STATUS_VALIDOS, true))
        {
            $status = 'nao_iniciado';
        }

        if ($valorOrcado > 0)
        {
            $progresso = round(min(999.99, ($valorMedidoAcumulado / $valorOrcado) * 100.0), 2);
        }
        else
        {
            $progresso = isset($data['progresso']) && $data['progresso'] !== ''
                ? max(0.0, min(100.0, (float) $data['progresso']))
                : 0.0;
        }

        if ($status === 'concluido' && $progresso < 100.0 && $valorOrcado <= 0 && !isset($data['progresso']))
        {
            $progresso = 100.0;
        }

        $ordem = isset($data['ordem']) && $data['ordem'] !== '' ? (int) $data['ordem'] : 0;
        $observacoes = trim((string) ($data['observacoes'] ?? ''));

        Model::query(
            "INSERT INTO producao_nos (
                obra_id, categoria, parent_id, codigo, codigo_composicao, nome, unidade,
                status, progresso, valor_orcado, valor_medido_acumulado, valor_medido_mes,
                competencia, ordem, observacoes
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [
                $obraId, $categoria, $parentId, $codigo, $codigoComposicao, $nome, $unidade,
                $status, $progresso, $valorOrcado, $valorMedidoAcumulado, $valorMedidoMes,
                $competencia, $ordem, $observacoes
            ]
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
        $codigoComposicao = array_key_exists('codigo_composicao', $data)
            ? trim((string) $data['codigo_composicao'])
            : (string) ($atual['codigo_composicao'] ?? '');
        $unidade = array_key_exists('unidade', $data)
            ? strtoupper(trim((string) $data['unidade']))
            : (string) ($atual['unidade'] ?? '');
        $competencia = array_key_exists('competencia', $data)
            ? trim((string) $data['competencia'])
            : (string) ($atual['competencia'] ?? '');

        $valorOrcado = array_key_exists('valor_orcado', $data)
            ? $this->parseMoney($data['valor_orcado'])
            : (float) ($atual['valor_orcado'] ?? 0);
        $valorMedidoAcumulado = array_key_exists('valor_medido_acumulado', $data)
            ? $this->parseMoney($data['valor_medido_acumulado'])
            : (float) ($atual['valor_medido_acumulado'] ?? 0);
        $valorMedidoMes = array_key_exists('valor_medido_mes', $data)
            ? $this->parseMoney($data['valor_medido_mes'])
            : (float) ($atual['valor_medido_mes'] ?? 0);

        $status = strtolower(trim((string) ($data['status'] ?? $atual['status'])));
        if (!in_array($status, self::STATUS_VALIDOS, true))
        {
            $status = $atual['status'];
        }

        if ($valorOrcado > 0)
        {
            $progresso = round(min(999.99, ($valorMedidoAcumulado / $valorOrcado) * 100.0), 2);
        }
        else
        {
            $progresso = array_key_exists('progresso', $data) && $data['progresso'] !== ''
                ? max(0.0, min(100.0, (float) $data['progresso']))
                : (float) $atual['progresso'];
        }

        $ordem = array_key_exists('ordem', $data) && $data['ordem'] !== ''
            ? (int) $data['ordem']
            : (int) $atual['ordem'];

        $observacoes = array_key_exists('observacoes', $data)
            ? trim((string) $data['observacoes'])
            : (string) ($atual['observacoes'] ?? '');

        Model::query(
            "UPDATE producao_nos
             SET categoria = ?, parent_id = ?, codigo = ?, codigo_composicao = ?, nome = ?, unidade = ?,
                 status = ?, progresso = ?, valor_orcado = ?, valor_medido_acumulado = ?, valor_medido_mes = ?,
                 competencia = ?, ordem = ?, observacoes = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?",
            [
                $categoria, $parentId, $codigo, $codigoComposicao, $nome, $unidade,
                $status, $progresso, $valorOrcado, $valorMedidoAcumulado, $valorMedidoMes,
                $competencia, $ordem, $observacoes, $nodeId
            ]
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
        Model::query("DELETE FROM producao_lancamentos WHERE no_id IN ($placeholders)", $idsToDelete);
        Model::query("DELETE FROM producao_nos WHERE id IN ($placeholders)", $idsToDelete);

        return $this->json([
            'message' => 'Item removido com sucesso.',
            'deleted_count' => count($idsToDelete)
        ]);
    }

    /**
     * Importa em lote (transacional) itens físico-financeiros de planilha Excel/CSV
     * reconstruindo a hierarquia (parent_key -> parent_id) sem dupla contagem.
     * Endpoint: POST /producao/importar
     */
    public function post_importar()
    {
        $data = $this->request->input();
        $obraId = (int) ($data['obra_id'] ?? 0);
        $modo = strtolower(trim((string) ($data['modo'] ?? 'substituir')));
        if (!in_array($modo, ['substituir', 'acrescentar'], true))
        {
            $modo = 'substituir';
        }

        $competenciaPadrao = trim((string) ($data['competencia'] ?? ''));
        $itens = $data['itens'] ?? [];

        if ($obraId <= 0)
        {
            return $this->error('Selecione a obra antes de importar a planilha.', 422);
        }

        $obra = Model::query("SELECT id, nome FROM obras WHERE id = ? LIMIT 1", [$obraId])->fetch(PDO::FETCH_ASSOC);
        if (!$obra)
        {
            return $this->error('Obra não encontrada para importação.', 404);
        }

        if (!is_array($itens) || count($itens) === 0)
        {
            return $this->error('Nenhum item válido encontrado para importação.', 422);
        }

        if (count($itens) > 5000)
        {
            return $this->error('Limite máximo de 5.000 itens por importação excedido.', 422);
        }

        // Identifica categorias válidas presentes no lote e quais chaves atuam como pais (grupos/subtotais)
        $categoriasSet = [];
        $parentKeysSet = [];
        foreach ($itens as $item)
        {
            $cat = strtolower(trim((string) ($item['categoria'] ?? '')));
            if (in_array($cat, self::CATEGORIAS_VALIDAS, true))
            {
                $categoriasSet[$cat] = true;
            }
            $pKey = isset($item['parent_key']) && $item['parent_key'] !== '' && $item['parent_key'] !== null
                ? (string) $item['parent_key']
                : null;
            if ($pKey !== null)
            {
                $parentKeysSet[$pKey] = true;
            }
        }

        $categorias = array_keys($categoriasSet);
        if (empty($categorias))
        {
            return $this->error('Nenhuma categoria válida ("habitacao" ou "infra") informada na importação.', 422);
        }

        $pdo = Model::getPdo();
        if (!$pdo)
        {
            return $this->error('Conexão com o banco de dados indisponível.', 500);
        }

        $keyToId = [];
        $inserted = 0;
        $totalOrcado = 0.0;
        $totalMedido = 0.0;
        $totalMes = 0.0;
        $totalFrentes = 0;
        $totalFolhas = 0;

        try
        {
            $pdo->beginTransaction();

            // No modo substituir, remove apenas os nós (e lançamentos vinculados) das categorias presentes na planilha
            if ($modo === 'substituir')
            {
                $placeholders = implode(',', array_fill(0, count($categorias), '?'));
                $paramsDel = array_merge([$obraId], $categorias);
                $stmtDelLanc = $pdo->prepare(
                    "DELETE FROM producao_lancamentos
                     WHERE obra_id = ? AND no_id IN (SELECT id FROM producao_nos WHERE obra_id = ? AND categoria IN ({$placeholders}))"
                );
                $stmtDelLanc->execute(array_merge([$obraId, $obraId], $categorias));

                $stmtDel = $pdo->prepare("DELETE FROM producao_nos WHERE obra_id = ? AND categoria IN ({$placeholders})");
                $stmtDel->execute($paramsDel);
            }

            $stmtIns = $pdo->prepare(
                "INSERT INTO producao_nos (
                    obra_id, categoria, parent_id, codigo, codigo_composicao, nome, unidade,
                    status, progresso, valor_orcado, valor_medido_acumulado, valor_medido_mes,
                    quantidade_total, qtd_divisao, qtd_por_apto_real,
                    competencia, ordem, observacoes
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            );
            $stmtInsLanc = $pdo->prepare(
                "INSERT INTO producao_lancamentos (obra_id, no_id, competencia, valor_mes, percentual_mes, data_lancamento, responsavel, observacoes)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
            );

            foreach ($itens as $idx => $item)
            {
                $categoria = strtolower(trim((string) ($item['categoria'] ?? '')));
                $nome = trim((string) ($item['nome'] ?? ''));
                if (!in_array($categoria, self::CATEGORIAS_VALIDAS, true) || $nome === '')
                {
                    continue;
                }

                $tempKey = isset($item['temp_key']) && $item['temp_key'] !== ''
                    ? (string) $item['temp_key']
                    : ('row_' . $idx);
                $parentKey = isset($item['parent_key']) && $item['parent_key'] !== '' && $item['parent_key'] !== null
                    ? (string) $item['parent_key']
                    : null;
                $parentId = ($parentKey !== null && isset($keyToId[$parentKey])) ? $keyToId[$parentKey] : null;
                $isParent = isset($parentKeysSet[$tempKey]);

                $codigo = trim((string) ($item['codigo'] ?? ''));
                $codigoComposicao = trim((string) ($item['codigo_composicao'] ?? ''));
                $unidade = strtoupper(trim((string) ($item['unidade'] ?? '')));
                $competencia = trim((string) ($item['competencia'] ?? '')) ?: $competenciaPadrao;
                $ordem = isset($item['ordem']) && $item['ordem'] !== '' ? (int) $item['ordem'] : ($idx + 1);
                $observacoes = trim((string) ($item['observacoes'] ?? ''));

                // Nós que possuem filhos têm seus valores consolidados automaticamente (evita dupla contagem)
                if ($isParent)
                {
                    $valorOrcado = 0.0;
                    $valorMedido = 0.0;
                    $valorMes = 0.0;
                }
                else
                {
                    $valorOrcado = $this->parseMoney($item['valor_orcado'] ?? 0);
                    $valorMedido = $this->parseMoney($item['valor_medido_acumulado'] ?? 0);
                    $valorMes = $this->parseMoney($item['valor_medido_mes'] ?? 0);
                    $totalOrcado += $valorOrcado;
                    $totalMedido += $valorMedido;
                    $totalMes += $valorMes;
                    $totalFolhas++;
                }

                if ($parentId === null)
                {
                    $totalFrentes++;
                }

                if ($valorOrcado > 0)
                {
                    $progresso = round(min(999.99, ($valorMedido / $valorOrcado) * 100.0), 2);
                }
                else
                {
                    $progresso = isset($item['progresso']) && $item['progresso'] !== ''
                        ? max(0.0, min(100.0, (float) $item['progresso']))
                        : 0.0;
                }

                $status = strtolower(trim((string) ($item['status'] ?? '')));
                if (!in_array($status, self::STATUS_VALIDOS, true))
                {
                    $status = $progresso >= 99.95 ? 'concluido' : ($progresso > 0 ? 'em_andamento' : 'nao_iniciado');
                }

                $qtdTotal = $isParent ? 0.0 : max(0.0, round((float) ($item['quantidade_total'] ?? 0), 4));
                $qtdDiv = max(0.0001, round((float) ($item['qtd_divisao'] ?? 1), 4));
                $qtdReal = $isParent
                    ? null
                    : (isset($item['qtd_por_apto_real']) && $item['qtd_por_apto_real'] !== '' && $item['qtd_por_apto_real'] !== null
                        ? max(0.0, round((float) $item['qtd_por_apto_real'], 4))
                        : round($qtdTotal / $qtdDiv, 4));

                $stmtIns->execute([
                    $obraId,
                    $categoria,
                    $parentId,
                    $codigo,
                    $codigoComposicao,
                    $nome,
                    $unidade,
                    $status,
                    $progresso,
                    $valorOrcado,
                    $valorMedido,
                    $valorMes,
                    $qtdTotal,
                    $qtdDiv,
                    $qtdReal,
                    $competencia,
                    $ordem,
                    $observacoes
                ]);

                $newNoId = (int) $pdo->lastInsertId();
                $keyToId[$tempKey] = $newNoId;

                // Espelha os valores importados no banco de lançamentos (producao_lancamentos)
                if (!$isParent && ($valorMedido > 0 || $valorMes > 0))
                {
                    $compVal = preg_match('/^\d{4}-\d{2}$/', $competencia) ? $competencia : date('Y-m');
                    $saldoAnt = max(0.0, round($valorMedido - $valorMes, 2));
                    if ($saldoAnt > 0)
                    {
                        $compAnt = date('Y-m', strtotime($compVal . '-01 -1 month'));
                        $pctAnt = $valorOrcado > 0 ? round(($saldoAnt / $valorOrcado) * 100, 2) : 0.0;
                        $stmtInsLanc->execute([$obraId, $newNoId, $compAnt, $saldoAnt, $pctAnt, $compAnt . '-28', 'Importação Planilha', 'Acumulado anterior importado']);
                    }
                    if ($valorMes > 0)
                    {
                        $pctMes = $valorOrcado > 0 ? round(($valorMes / $valorOrcado) * 100, 2) : 0.0;
                        $stmtInsLanc->execute([$obraId, $newNoId, $compVal, $valorMes, $pctMes, $compVal . '-28', 'Importação Planilha', 'Produção mensal importada']);
                    }
                    elseif ($saldoAnt <= 0 && $valorMedido > 0)
                    {
                        $pctTot = $valorOrcado > 0 ? round(($valorMedido / $valorOrcado) * 100, 2) : 0.0;
                        $stmtInsLanc->execute([$obraId, $newNoId, $compVal, $valorMedido, $pctTot, $compVal . '-28', 'Importação Planilha', 'Produção acumulada importada']);
                    }
                }

                $inserted++;
            }

            $pdo->commit();
        }
        catch (Throwable $e)
        {
            if ($pdo->inTransaction())
            {
                $pdo->rollBack();
            }
            return $this->error('Falha ao importar planilha: ' . $e->getMessage(), 500);
        }

        return $this->json([
            'message' => "Planilha importada com sucesso! {$inserted} item(ns) gravado(s).",
            'imported_count' => $inserted,
            'categorias' => $categorias,
            'resumo' => [
                'frentes' => $totalFrentes,
                'folhas' => $totalFolhas,
                'orcado' => round($totalOrcado, 2),
                'medido' => round($totalMedido, 2),
                'mes' => round($totalMes, 2)
            ]
        ], 201);
    }

    /**
     * Normaliza valores monetários positivos recebidos da requisição.
     */
    private function parseMoney($value): float
    {
        if ($value === null || $value === '')
        {
            return 0.0;
        }
        if (is_string($value))
        {
            $clean = trim(str_replace(['R$', ' '], '', $value));
            if (strpos($clean, ',') !== false && strpos($clean, '.') !== false)
            {
                $clean = str_replace('.', '', $clean);
                $clean = str_replace(',', '.', $clean);
            }
            elseif (strpos($clean, ',') !== false)
            {
                $clean = str_replace(',', '.', $clean);
            }
            $value = $clean;
        }
        return max(0.0, round((float) $value, 2));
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
