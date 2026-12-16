<?php

require_once __DIR__ . '/../../kore/Controller.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Controller REST de Lançamentos Mensais de Produção (/lancamentos).
 *
 * Gerencia o banco de dados histórico mês a mês (producao_lancamentos) e mantém
 * os nós de producao_nos automaticamente sincronizados para alimentar as janelas
 * Consolidado, Habitação e Infra.
 */
class Lancamentos extends Controller
{
    /**
     * Lista lançamentos individuais filtrados por obra_id, competencia e/ou categoria.
     * Endpoint: GET /lancamentos
     */
    public function get($id = null)
    {
        if ($id)
        {
            $row = Model::query(
                "SELECT l.*, p.codigo, p.codigo_composicao, p.nome AS item_nome, p.categoria, p.unidade, p.valor_orcado, o.nome AS obra_nome
                 FROM producao_lancamentos l
                 INNER JOIN producao_nos p ON p.id = l.no_id
                 LEFT JOIN obras o ON o.id = l.obra_id
                 WHERE l.id = ? LIMIT 1",
                [(int) $id]
            )->fetch(PDO::FETCH_ASSOC);

            if (!$row)
            {
                return $this->error('Lançamento de produção não encontrado.', 404);
            }
            return $this->json($row);
        }

        $where = [];
        $params = [];

        $obraId = $this->request->get('obra_id');
        if ($obraId !== null && $obraId !== '')
        {
            $where[] = 'l.obra_id = ?';
            $params[] = (int) $obraId;
        }

        $competencia = trim((string) ($this->request->get('competencia') ?? ''));
        if ($competencia !== '' && $competencia !== 'todas')
        {
            $where[] = 'l.competencia = ?';
            $params[] = $competencia;
        }

        $categoria = strtolower(trim((string) ($this->request->get('categoria') ?? '')));
        if ($categoria !== '' && $categoria !== 'todas')
        {
            $where[] = 'p.categoria = ?';
            $params[] = $categoria;
        }

        $sql = "SELECT l.*, p.codigo, p.codigo_composicao, p.nome AS item_nome, p.categoria, p.unidade, p.valor_orcado, p.parent_id, o.nome AS obra_nome
                FROM producao_lancamentos l
                INNER JOIN producao_nos p ON p.id = l.no_id
                LEFT JOIN obras o ON o.id = l.obra_id";
        if (!empty($where))
        {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $sql .= ' ORDER BY l.competencia DESC, p.categoria ASC, p.ordem ASC, l.id DESC';

        $rows = Model::query($sql, $params)->fetchAll(PDO::FETCH_ASSOC);

        // Enriquece cada lançamento com a frente raiz correspondente
        if (!empty($rows) && $obraId)
        {
            $frentesMap = $this->buildFrenteMap((int) $obraId);
            foreach ($rows as &$r)
            {
                $f = $frentesMap[(int) $r['no_id']] ?? null;
                $r['frente_id'] = $f ? $f['id'] : null;
                $r['frente_codigo'] = $f ? $f['codigo'] : '';
                $r['frente_nome'] = $f ? $f['nome'] : '';
            }
            unset($r);
        }

        return $this->json($rows);
    }

    /**
     * Retorna a grade completa de atividades finais de uma obra para lançamento na competência informada,
     * trazendo o acumulado anterior, o lançamento já salvo no mês e o orçamento de cada item.
     * Endpoint: GET /lancamentos/grade?obra_id=X&competencia=YYYY-MM
     */
    public function get_grade()
    {
        $obraId = (int) ($this->request->get('obra_id') ?? 0);
        $competencia = trim((string) ($this->request->get('competencia') ?? ''));
        $categoria = strtolower(trim((string) ($this->request->get('categoria') ?? '')));

        if ($obraId <= 0)
        {
            return $this->error('Informe a obra para carregar a grade de lançamento.', 422);
        }
        if (!preg_match('/^\d{4}-\d{2}$/', $competencia))
        {
            $competencia = date('Y-m');
        }

        $nos = Model::query(
            "SELECT * FROM producao_nos WHERE obra_id = ? ORDER BY categoria ASC, ordem ASC, id ASC",
            [$obraId]
        )->fetchAll(PDO::FETCH_ASSOC);

        $parentIds = [];
        foreach ($nos as $n)
        {
            if ($n['parent_id'] !== null && (int) $n['parent_id'] > 0)
            {
                $parentIds[(int) $n['parent_id']] = true;
            }
        }

        $frentesMap = $this->buildFrenteMapFromNodes($nos);

        // Soma lançamentos anteriores, do mês selecionado e posteriores por no_id
        $lancRows = Model::query(
            "SELECT id, no_id, competencia, valor_mes, data_lancamento, responsavel, observacoes
             FROM producao_lancamentos
             WHERE obra_id = ?",
            [$obraId]
        )->fetchAll(PDO::FETCH_ASSOC);

        $acumAnterior = [];
        $acumPosterior = [];
        $mesAtualMap = [];

        foreach ($lancRows as $l)
        {
            $nid = (int) $l['no_id'];
            $val = (float) ($l['valor_mes'] ?? 0);
            if ($l['competencia'] < $competencia)
            {
                $acumAnterior[$nid] = ($acumAnterior[$nid] ?? 0.0) + $val;
            }
            elseif ($l['competencia'] === $competencia)
            {
                $mesAtualMap[$nid] = $l;
            }
            else
            {
                $acumPosterior[$nid] = ($acumPosterior[$nid] ?? 0.0) + $val;
            }
        }

        $grade = [];
        foreach ($nos as $n)
        {
            $nid = (int) $n['id'];
            if (isset($parentIds[$nid]))
            {
                continue;
            }
            if ($categoria !== '' && $categoria !== 'todas' && $n['categoria'] !== $categoria)
            {
                continue;
            }

            $f = $frentesMap[$nid] ?? null;
            $atual = $mesAtualMap[$nid] ?? null;
            $orcado = (float) ($n['valor_orcado'] ?? 0);
            $ant = round($acumAnterior[$nid] ?? 0.0, 2);
            $post = round($acumPosterior[$nid] ?? 0.0, 2);
            $valMes = $atual ? round((float) $atual['valor_mes'], 2) : 0.0;

            $grade[] = [
                'no_id' => $nid,
                'obra_id' => $obraId,
                'categoria' => $n['categoria'],
                'frente_id' => $f ? $f['id'] : null,
                'frente_codigo' => $f ? $f['codigo'] : '',
                'frente_nome' => $f ? $f['nome'] : '',
                'codigo' => $n['codigo'] ?? '',
                'codigo_composicao' => $n['codigo_composicao'] ?? '',
                'nome' => $n['nome'],
                'unidade' => $n['unidade'] ?? '',
                'valor_orcado' => $orcado,
                'acumulado_anterior' => $ant,
                'acumulado_posterior' => $post,
                'lancamento_id' => $atual ? (int) $atual['id'] : null,
                'valor_mes' => $valMes,
                'data_lancamento' => $atual ? ($atual['data_lancamento'] ?? '') : '',
                'responsavel' => $atual ? ($atual['responsavel'] ?? '') : '',
                'observacoes' => $atual ? ($atual['observacoes'] ?? '') : ''
            ];
        }

        return $this->json([
            'obra_id' => $obraId,
            'competencia' => $competencia,
            'itens' => $grade
        ]);
    }

    /**
     * Retorna o resumo gerencial mês a mês (série histórica + Curva S realizada + KPIs)
     * para o painel "Produção Lançada".
     * Endpoint: GET /lancamentos/resumo?obra_id=X
     */
    public function get_resumo()
    {
        $obraId = (int) ($this->request->get('obra_id') ?? 0);
        if ($obraId <= 0)
        {
            return $this->error('Informe a obra para consultar o monitoramento mensal.', 422);
        }

        $nos = Model::query("SELECT id, parent_id, categoria, valor_orcado FROM producao_nos WHERE obra_id = ?", [$obraId])->fetchAll(PDO::FETCH_ASSOC);
        $parentIds = [];
        foreach ($nos as $n)
        {
            if ($n['parent_id'] !== null && (int) $n['parent_id'] > 0)
            {
                $parentIds[(int) $n['parent_id']] = true;
            }
        }

        $orcHab = 0.0;
        $orcInf = 0.0;
        foreach ($nos as $n)
        {
            if (isset($parentIds[(int) $n['id']]))
            {
                continue;
            }
            $orc = (float) ($n['valor_orcado'] ?? 0);
            if ($n['categoria'] === 'infra')
            {
                $orcInf += $orc;
            }
            else
            {
                $orcHab += $orc;
            }
        }
        $orcTotal = $orcHab + $orcInf;

        $rows = Model::query(
            "SELECT l.competencia, p.categoria, SUM(l.valor_mes) AS total_mes, COUNT(l.id) AS qtd
             FROM producao_lancamentos l
             INNER JOIN producao_nos p ON p.id = l.no_id
             WHERE l.obra_id = ?
             GROUP BY l.competencia, p.categoria
             ORDER BY l.competencia ASC",
            [$obraId]
        )->fetchAll(PDO::FETCH_ASSOC);

        $porMes = [];
        foreach ($rows as $r)
        {
            $comp = $r['competencia'];
            if (!isset($porMes[$comp]))
            {
                $porMes[$comp] = [
                    'competencia' => $comp,
                    'hab_mes' => 0.0,
                    'inf_mes' => 0.0,
                    'total_mes' => 0.0,
                    'qtd_lancamentos' => 0
                ];
            }
            $val = round((float) ($r['total_mes'] ?? 0), 2);
            if ($r['categoria'] === 'infra')
            {
                $porMes[$comp]['inf_mes'] = round($porMes[$comp]['inf_mes'] + $val, 2);
            }
            else
            {
                $porMes[$comp]['hab_mes'] = round($porMes[$comp]['hab_mes'] + $val, 2);
            }
            $porMes[$comp]['total_mes'] = round($porMes[$comp]['hab_mes'] + $porMes[$comp]['inf_mes'], 2);
            $porMes[$comp]['qtd_lancamentos'] += (int) $r['qtd'];
        }

        ksort($porMes);

        $acumHab = 0.0;
        $acumInf = 0.0;
        $serie = [];
        $melhorMes = null;

        foreach ($porMes as $item)
        {
            $acumHab = round($acumHab + $item['hab_mes'], 2);
            $acumInf = round($acumInf + $item['inf_mes'], 2);
            $acumTotal = round($acumHab + $acumInf, 2);

            $item['hab_acumulado'] = $acumHab;
            $item['inf_acumulado'] = $acumInf;
            $item['total_acumulado'] = $acumTotal;
            $item['pct_hab'] = $orcHab > 0 ? round(($acumHab / $orcHab) * 100, 2) : 0.0;
            $item['pct_inf'] = $orcInf > 0 ? round(($acumInf / $orcInf) * 100, 2) : 0.0;
            $item['pct_acumulado'] = $orcTotal > 0 ? round(($acumTotal / $orcTotal) * 100, 2) : 0.0;
            $item['pct_mes'] = $orcTotal > 0 ? round(($item['total_mes'] / $orcTotal) * 100, 2) : 0.0;

            if ($melhorMes === null || $item['total_mes'] > $melhorMes['total_mes'])
            {
                $melhorMes = $item;
            }
            $serie[] = $item;
        }

        $qtdMeses = count($serie);
        $acumuladoFinal = $qtdMeses > 0 ? $serie[$qtdMeses - 1]['total_acumulado'] : 0.0;
        $ultimoMes = $qtdMeses > 0 ? $serie[$qtdMeses - 1] : null;
        $mediaMensal = $qtdMeses > 0 ? round($acumuladoFinal / $qtdMeses, 2) : 0.0;

        return $this->json([
            'obra_id' => $obraId,
            'orcado_total' => round($orcTotal, 2),
            'orcado_habitacao' => round($orcHab, 2),
            'orcado_infra' => round($orcInf, 2),
            'kpis' => [
                'total_competencias' => $qtdMeses,
                'acumulado_total' => $acumuladoFinal,
                'pct_acumulado' => $orcTotal > 0 ? round(($acumuladoFinal / $orcTotal) * 100, 2) : 0.0,
                'media_mensal' => $mediaMensal,
                'ultimo_mes' => $ultimoMes,
                'melhor_mes' => $melhorMes
            ],
            'competencias' => $serie
        ]);
    }

    /**
     * Cria ou atualiza um lançamento mensal individual e sincroniza o nó em producao_nos.
     * Endpoint: POST /lancamentos
     */
    public function post()
    {
        $data = $this->request->input();
        $obraId = (int) ($data['obra_id'] ?? 0);
        $noId = (int) ($data['no_id'] ?? 0);
        $competencia = trim((string) ($data['competencia'] ?? ''));

        if ($obraId <= 0 || $noId <= 0)
        {
            return $this->error('Informe a obra e o item de produção.', 422);
        }
        if (!preg_match('/^\d{4}-\d{2}$/', $competencia))
        {
            return $this->error('Informe a competência no formato YYYY-MM.', 422);
        }

        $no = Model::query("SELECT id, obra_id, valor_orcado FROM producao_nos WHERE id = ? LIMIT 1", [$noId])->fetch(PDO::FETCH_ASSOC);
        if (!$no || (int) $no['obra_id'] !== $obraId)
        {
            return $this->error('Item de produção não encontrado para esta obra.', 404);
        }

        $valorMes = $this->parseMoney($data['valor_mes'] ?? 0);
        $orcado = (float) ($no['valor_orcado'] ?? 0);
        $pctMes = $orcado > 0 ? round(($valorMes / $orcado) * 100, 2) : (float) ($data['percentual_mes'] ?? 0);
        $dataLanc = trim((string) ($data['data_lancamento'] ?? '')) ?: date('Y-m-d');
        $responsavel = trim((string) ($data['responsavel'] ?? ''));
        $observacoes = trim((string) ($data['observacoes'] ?? ''));

        $existente = Model::query(
            "SELECT id FROM producao_lancamentos WHERE obra_id = ? AND no_id = ? AND competencia = ? LIMIT 1",
            [$obraId, $noId, $competencia]
        )->fetch(PDO::FETCH_ASSOC);

        if ($existente)
        {
            Model::query(
                "UPDATE producao_lancamentos
                 SET valor_mes = ?, percentual_mes = ?, data_lancamento = ?, responsavel = ?, observacoes = ?, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?",
                [$valorMes, $pctMes, $dataLanc, $responsavel, $observacoes, (int) $existente['id']]
            );
            $lancId = (int) $existente['id'];
        }
        else
        {
            Model::query(
                "INSERT INTO producao_lancamentos (obra_id, no_id, competencia, valor_mes, percentual_mes, data_lancamento, responsavel, observacoes)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                [$obraId, $noId, $competencia, $valorMes, $pctMes, $dataLanc, $responsavel, $observacoes]
            );
            $lancId = (int) Model::getPdo()->lastInsertId();
        }

        $this->sincronizarNosProducao($obraId, [$noId]);

        $salvo = Model::query("SELECT * FROM producao_lancamentos WHERE id = ? LIMIT 1", [$lancId])->fetch(PDO::FETCH_ASSOC);
        return $this->json(['message' => 'Lançamento salvo e sincronizado com sucesso!', 'data' => $salvo], 201);
    }

    /**
     * Salva em lote (transacional) os lançamentos de uma competência inteira e sincroniza producao_nos.
     * Endpoint: POST /lancamentos/lote
     */
    public function post_lote()
    {
        $data = $this->request->input();
        $obraId = (int) ($data['obra_id'] ?? 0);
        $competencia = trim((string) ($data['competencia'] ?? ''));
        $dataLanc = trim((string) ($data['data_lancamento'] ?? '')) ?: date('Y-m-d');
        $responsavel = trim((string) ($data['responsavel'] ?? ''));
        $itens = $data['itens'] ?? [];

        if ($obraId <= 0)
        {
            return $this->error('Selecione a obra antes de salvar os lançamentos.', 422);
        }
        if (!preg_match('/^\d{4}-\d{2}$/', $competencia))
        {
            return $this->error('Informe uma competência válida (YYYY-MM).', 422);
        }
        if (!is_array($itens) || empty($itens))
        {
            return $this->error('Nenhum lançamento informado para salvar.', 422);
        }

        $pdo = Model::getPdo();
        $nosOrcMap = [];
        $rowsNos = Model::query("SELECT id, valor_orcado FROM producao_nos WHERE obra_id = ?", [$obraId])->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rowsNos as $r)
        {
            $nosOrcMap[(int) $r['id']] = (float) ($r['valor_orcado'] ?? 0);
        }

        $afetados = [];
        $salvos = 0;
        $removidos = 0;

        try
        {
            $pdo->beginTransaction();

            $stmtFind = $pdo->prepare("SELECT id FROM producao_lancamentos WHERE obra_id = ? AND no_id = ? AND competencia = ? LIMIT 1");
            $stmtIns = $pdo->prepare(
                "INSERT INTO producao_lancamentos (obra_id, no_id, competencia, valor_mes, percentual_mes, data_lancamento, responsavel, observacoes)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
            );
            $stmtUpd = $pdo->prepare(
                "UPDATE producao_lancamentos
                 SET valor_mes = ?, percentual_mes = ?, data_lancamento = ?, responsavel = ?, observacoes = ?, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?"
            );
            $stmtDel = $pdo->prepare("DELETE FROM producao_lancamentos WHERE id = ?");

            foreach ($itens as $item)
            {
                $noId = (int) ($item['no_id'] ?? 0);
                if ($noId <= 0 || !array_key_exists($noId, $nosOrcMap))
                {
                    continue;
                }

                $valorMes = $this->parseMoney($item['valor_mes'] ?? 0);
                $obs = trim((string) ($item['observacoes'] ?? ''));
                $respItem = trim((string) ($item['responsavel'] ?? '')) ?: $responsavel;
                $orcado = $nosOrcMap[$noId];
                $pctMes = $orcado > 0 ? round(($valorMes / $orcado) * 100, 2) : 0.0;

                $stmtFind->execute([$obraId, $noId, $competencia]);
                $ex = $stmtFind->fetch(PDO::FETCH_ASSOC);

                if ($valorMes <= 0 && $obs === '')
                {
                    if ($ex)
                    {
                        $stmtDel->execute([(int) $ex['id']]);
                        $removidos++;
                        $afetados[$noId] = true;
                    }
                    continue;
                }

                if ($ex)
                {
                    $stmtUpd->execute([$valorMes, $pctMes, $dataLanc, $respItem, $obs, (int) $ex['id']]);
                }
                else
                {
                    $stmtIns->execute([$obraId, $noId, $competencia, $valorMes, $pctMes, $dataLanc, $respItem, $obs]);
                }

                $salvos++;
                $afetados[$noId] = true;
            }

            $pdo->commit();
        }
        catch (Throwable $e)
        {
            if ($pdo->inTransaction())
            {
                $pdo->rollBack();
            }
            return $this->error('Erro ao salvar lançamentos do mês: ' . $e->getMessage(), 500);
        }

        if (!empty($afetados))
        {
            $this->sincronizarNosProducao($obraId, array_keys($afetados));
        }

        return $this->json([
            'message' => "Lançamentos da competência {$competencia} salvos ({$salvos} gravado(s)" . ($removidos > 0 ? ", {$removidos} zerado(s)" : '') . ") e painéis atualizados!",
            'salvos' => $salvos,
            'removidos' => $removidos
        ]);
    }

    /**
     * Atualiza um lançamento existente pelo ID e sincroniza producao_nos.
     * Endpoint: PUT /lancamentos/:id
     */
    public function put($id = null)
    {
        if (!$id)
        {
            return $this->error('ID do lançamento não informado.', 400);
        }

        $lancId = (int) $id;
        $atual = Model::query("SELECT * FROM producao_lancamentos WHERE id = ? LIMIT 1", [$lancId])->fetch(PDO::FETCH_ASSOC);
        if (!$atual)
        {
            return $this->error('Lançamento não encontrado.', 404);
        }

        $data = $this->request->input();
        $competencia = trim((string) ($data['competencia'] ?? $atual['competencia']));
        if (!preg_match('/^\d{4}-\d{2}$/', $competencia))
        {
            $competencia = $atual['competencia'];
        }

        $valorMes = array_key_exists('valor_mes', $data) ? $this->parseMoney($data['valor_mes']) : (float) $atual['valor_mes'];
        $dataLanc = array_key_exists('data_lancamento', $data) ? trim((string) $data['data_lancamento']) : (string) ($atual['data_lancamento'] ?? '');
        $responsavel = array_key_exists('responsavel', $data) ? trim((string) $data['responsavel']) : (string) ($atual['responsavel'] ?? '');
        $observacoes = array_key_exists('observacoes', $data) ? trim((string) $data['observacoes']) : (string) ($atual['observacoes'] ?? '');

        $no = Model::query("SELECT valor_orcado FROM producao_nos WHERE id = ? LIMIT 1", [(int) $atual['no_id']])->fetch(PDO::FETCH_ASSOC);
        $orcado = $no ? (float) ($no['valor_orcado'] ?? 0) : 0.0;
        $pctMes = $orcado > 0 ? round(($valorMes / $orcado) * 100, 2) : (float) ($atual['percentual_mes'] ?? 0);

        Model::query(
            "UPDATE producao_lancamentos
             SET competencia = ?, valor_mes = ?, percentual_mes = ?, data_lancamento = ?, responsavel = ?, observacoes = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?",
            [$competencia, $valorMes, $pctMes, $dataLanc, $responsavel, $observacoes, $lancId]
        );

        $this->sincronizarNosProducao((int) $atual['obra_id'], [(int) $atual['no_id']]);

        $updated = Model::query("SELECT * FROM producao_lancamentos WHERE id = ? LIMIT 1", [$lancId])->fetch(PDO::FETCH_ASSOC);
        return $this->json(['message' => 'Lançamento atualizado e painéis sincronizados!', 'data' => $updated]);
    }

    /**
     * Exclui um lançamento individual e recalcula o acumulado do item em producao_nos.
     * Endpoint: DELETE /lancamentos/:id
     */
    public function delete($id = null)
    {
        if (!$id)
        {
            return $this->error('ID do lançamento não informado.', 400);
        }

        $lancId = (int) $id;
        $atual = Model::query("SELECT obra_id, no_id FROM producao_lancamentos WHERE id = ? LIMIT 1", [$lancId])->fetch(PDO::FETCH_ASSOC);
        if (!$atual)
        {
            return $this->error('Lançamento não encontrado.', 404);
        }

        Model::query("DELETE FROM producao_lancamentos WHERE id = ?", [$lancId]);
        $this->sincronizarNosProducao((int) $atual['obra_id'], [(int) $atual['no_id']]);

        return $this->json(['message' => 'Lançamento excluído e acumulado recalculado com sucesso.']);
    }

    /**
     * Exclui todos os lançamentos de uma competência específica da obra e recalcula producao_nos.
     * Endpoint: POST /lancamentos/excluir_competencia
     */
    public function post_excluir_competencia()
    {
        $data = $this->request->input();
        $obraId = (int) ($data['obra_id'] ?? 0);
        $competencia = trim((string) ($data['competencia'] ?? ''));

        if ($obraId <= 0 || !preg_match('/^\d{4}-\d{2}$/', $competencia))
        {
            return $this->error('Informe obra e competência válida.', 422);
        }

        $nosAfetados = Model::query(
            "SELECT DISTINCT no_id FROM producao_lancamentos WHERE obra_id = ? AND competencia = ?",
            [$obraId, $competencia]
        )->fetchAll(PDO::FETCH_COLUMN);

        Model::query("DELETE FROM producao_lancamentos WHERE obra_id = ? AND competencia = ?", [$obraId, $competencia]);

        if (!empty($nosAfetados))
        {
            $this->sincronizarNosProducao($obraId, array_map('intval', $nosAfetados));
        }

        return $this->json([
            'message' => "Competência {$competencia} removida e acumulados recalculados.",
            'deleted_nodes' => count($nosAfetados)
        ]);
    }

    /**
     * Recalcula valor_medido_acumulado, valor_medido_mes, competencia, progresso e status
     * em producao_nos a partir da tabela producao_lancamentos (fonte única da verdade).
     */
    private function sincronizarNosProducao(int $obraId, array $noIds): void
    {
        if (empty($noIds))
        {
            return;
        }

        $ultimaCompObra = (string) (Model::query(
            "SELECT MAX(competencia) FROM producao_lancamentos WHERE obra_id = ?",
            [$obraId]
        )->fetchColumn() ?: '');

        foreach (array_unique($noIds) as $noId)
        {
            $no = Model::query("SELECT id, valor_orcado, status FROM producao_nos WHERE id = ? LIMIT 1", [$noId])->fetch(PDO::FETCH_ASSOC);
            if (!$no)
            {
                continue;
            }

            $somaTotal = (float) (Model::query(
                "SELECT COALESCE(SUM(valor_mes), 0) FROM producao_lancamentos WHERE obra_id = ? AND no_id = ?",
                [$obraId, $noId]
            )->fetchColumn() ?: 0.0);

            $valorUltimoMes = 0.0;
            if ($ultimaCompObra !== '')
            {
                $valorUltimoMes = (float) (Model::query(
                    "SELECT COALESCE(SUM(valor_mes), 0) FROM producao_lancamentos WHERE obra_id = ? AND no_id = ? AND competencia = ?",
                    [$obraId, $noId, $ultimaCompObra]
                )->fetchColumn() ?: 0.0);
            }

            $orcado = (float) ($no['valor_orcado'] ?? 0);
            $progresso = $orcado > 0 ? round(min(999.99, ($somaTotal / $orcado) * 100.0), 2) : 0.0;

            $status = $no['status'] ?: 'nao_iniciado';
            if ($progresso >= 99.95)
            {
                $status = 'concluido';
            }
            elseif ($somaTotal > 0 && $status !== 'atrasado')
            {
                $status = 'em_andamento';
            }
            elseif ($somaTotal <= 0 && $status !== 'atrasado')
            {
                $status = 'nao_iniciado';
            }

            Model::query(
                "UPDATE producao_nos
                 SET valor_medido_acumulado = ?, valor_medido_mes = ?, competencia = ?, progresso = ?, status = ?, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?",
                [round($somaTotal, 2), round($valorUltimoMes, 2), $ultimaCompObra ?: date('Y-m'), $progresso, $status, $noId]
            );
        }
    }

    /**
     * Mapeia cada no_id para sua frente raiz (nó de nível superior).
     */
    private function buildFrenteMap(int $obraId): array
    {
        $nos = Model::query("SELECT id, parent_id, codigo, nome FROM producao_nos WHERE obra_id = ?", [$obraId])->fetchAll(PDO::FETCH_ASSOC);
        return $this->buildFrenteMapFromNodes($nos);
    }

    private function buildFrenteMapFromNodes(array $nos): array
    {
        $byId = [];
        foreach ($nos as $n)
        {
            $byId[(int) $n['id']] = $n;
        }

        $map = [];
        foreach ($nos as $n)
        {
            $cur = $n;
            $guard = 0;
            while ($cur && !empty($cur['parent_id']) && isset($byId[(int) $cur['parent_id']]) && $guard < 25)
            {
                $cur = $byId[(int) $cur['parent_id']];
                $guard++;
            }
            $map[(int) $n['id']] = $cur;
        }
        return $map;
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
}
