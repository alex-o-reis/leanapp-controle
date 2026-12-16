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
     * Retorna a grade hierárquica completa (grupos + tarefas) no formato da planilha de engenharia:
     * ITEM | COMP. | DESCRIÇÃO DA TAREFA | UND. | QUANT. TOTAL | PREV. | REAL | QTDE DIVISÃO | BLOCOS (BL 1...) | TOTAL APTOS | PRODUÇÃO ACUMULADA.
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

        $obra = Model::query("SELECT id, nome, blocos_config, colunas_config FROM obras WHERE id = ? LIMIT 1", [$obraId])->fetch(PDO::FETCH_ASSOC);
        $blocos = $this->decodeBlocos($obra['blocos_config'] ?? null);
        $colunasConfig = !empty($obra['colunas_config']) ? json_decode((string) $obra['colunas_config'], true) : null;
        if (!is_array($colunasConfig))
        {
            $colunasConfig = null;
        }

        $nos = Model::query(
            "SELECT * FROM producao_nos WHERE obra_id = ? ORDER BY categoria ASC, ordem ASC, id ASC",
            [$obraId]
        )->fetchAll(PDO::FETCH_ASSOC);

        $childrenByParent = [];
        $parentIds = [];
        foreach ($nos as $n)
        {
            $pid = ($n['parent_id'] !== null && (int) $n['parent_id'] > 0) ? (int) $n['parent_id'] : 0;
            $childrenByParent[$pid][] = $n;
            if ($pid > 0)
            {
                $parentIds[$pid] = true;
            }
        }

        $frentesMap = $this->buildFrenteMapFromNodes($nos);

        // Agrupa lançamentos anteriores, do mês selecionado e posteriores por no_id
        $lancRows = Model::query(
            "SELECT id, no_id, competencia, valor_mes, blocos_json, total_aptos_mes, producao_qtd_mes, data_lancamento, responsavel, observacoes
             FROM producao_lancamentos
             WHERE obra_id = ?",
            [$obraId]
        )->fetchAll(PDO::FETCH_ASSOC);

        $acumAnterior = [];
        $acumPosterior = [];
        $aptosAnterior = [];
        $qtdAnterior = [];
        $blocosAnterior = [];
        $mesAtualMap = [];

        foreach ($lancRows as $l)
        {
            $nid = (int) $l['no_id'];
            $val = (float) ($l['valor_mes'] ?? 0);
            $apt = (float) ($l['total_aptos_mes'] ?? 0);
            $qtd = (float) ($l['producao_qtd_mes'] ?? 0);
            $bMap = $this->decodeJsonMap($l['blocos_json'] ?? null);

            if ($l['competencia'] < $competencia)
            {
                $acumAnterior[$nid] = ($acumAnterior[$nid] ?? 0.0) + $val;
                $aptosAnterior[$nid] = ($aptosAnterior[$nid] ?? 0.0) + $apt;
                $qtdAnterior[$nid] = ($qtdAnterior[$nid] ?? 0.0) + $qtd;
                foreach ($bMap as $bk => $bv)
                {
                    $blocosAnterior[$nid][$bk] = ($blocosAnterior[$nid][$bk] ?? 0.0) + (float) $bv;
                }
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

        // Percorre a árvore em pré-ordem para exibir grupos (01, 01.01) e tarefas (01.01.01) exatamente como na planilha
        $grade = [];
        $walk = function(int $parentId, int $nivel) use (
            &$walk, &$grade, $childrenByParent, $parentIds, $frentesMap, $categoria, $obraId, $blocos,
            $acumAnterior, $acumPosterior, $aptosAnterior, $qtdAnterior, $blocosAnterior, $mesAtualMap
        )
        {
            $filhos = $childrenByParent[$parentId] ?? [];
            foreach ($filhos as $n)
            {
                if ($categoria !== '' && $categoria !== 'todas' && $n['categoria'] !== $categoria)
                {
                    continue;
                }

                $nid = (int) $n['id'];
                $isParent = isset($parentIds[$nid]);
                $f = $frentesMap[$nid] ?? null;
                $atual = $mesAtualMap[$nid] ?? null;

                $orcado = (float) ($n['valor_orcado'] ?? 0);
                $qtdTotal = (float) ($n['quantidade_total'] ?? 0);
                $qtdRev = ($n['quantidade_revisada'] !== null && $n['quantidade_revisada'] !== '')
                    ? (float) $n['quantidade_revisada']
                    : null;
                $qtdDiv = (float) ($n['qtd_divisao'] ?? 1);
                if ($qtdDiv <= 0)
                {
                    $qtdDiv = 1.0;
                }
                $qtdPrev = $qtdDiv > 0 ? round($qtdTotal / $qtdDiv, 4) : 0.0;
                $qtdReal = ($n['qtd_por_apto_real'] !== null && $n['qtd_por_apto_real'] !== '')
                    ? (float) $n['qtd_por_apto_real']
                    : $qtdPrev;

                $bMesRaw = $atual ? $this->decodeJsonMap($atual['blocos_json'] ?? null) : [];
                $bMes = [];
                $bAnt = [];
                foreach ($blocos as $bNome)
                {
                    $bMes[$bNome] = isset($bMesRaw[$bNome]) ? round((float) $bMesRaw[$bNome], 4) : 0.0;
                    $bAnt[$bNome] = isset($blocosAnterior[$nid][$bNome]) ? round((float) $blocosAnterior[$nid][$bNome], 4) : 0.0;
                }

                $aptMes = $atual ? round((float) ($atual['total_aptos_mes'] ?? 0), 4) : 0.0;
                $qtdMes = $atual ? round((float) ($atual['producao_qtd_mes'] ?? 0), 4) : 0.0;
                $valMes = $atual ? round((float) ($atual['valor_mes'] ?? 0), 2) : 0.0;

                // Se existir valor_mes antigo sem blocos_json preenchido, estima qtd proporcional
                if (!$isParent && $valMes > 0 && $qtdMes <= 0 && $orcado > 0 && $qtdTotal > 0)
                {
                    $qtdMes = round(($valMes / $orcado) * $qtdTotal, 4);
                    $aptMes = $qtdReal > 0 ? round($qtdMes / $qtdReal, 4) : 0.0;
                    if (!empty($blocos))
                    {
                        $bMes[$blocos[0]] = $aptMes;
                    }
                }

                $extras = !empty($n['dados_extras_json']) ? json_decode((string) $n['dados_extras_json'], true) : [];
                if (!is_array($extras)) { $extras = []; }

                $grade[] = [
                    'no_id' => $nid,
                    'parent_id' => $n['parent_id'] !== null ? (int) $n['parent_id'] : null,
                    'nivel' => $nivel,
                    'is_parent' => $isParent,
                    'obra_id' => $obraId,
                    'categoria' => $n['categoria'],
                    'frente_id' => $f ? (int) $f['id'] : null,
                    'frente_codigo' => $f ? ($f['codigo'] ?? '') : '',
                    'frente_nome' => $f ? ($f['nome'] ?? '') : '',
                    'codigo' => $n['codigo'] ?? '',
                    'codigo_composicao' => $n['codigo_composicao'] ?? '',
                    'nome' => $n['nome'],
                    'unidade' => $n['unidade'] ?? '',
                    'quantidade_total' => round($qtdTotal, 4),
                    'quantidade_revisada' => $qtdRev !== null ? round($qtdRev, 4) : null,
                    'qtd_divisao' => round($qtdDiv, 4),
                    'qtd_por_apto_prev' => round($qtdPrev, 4),
                    'qtd_por_apto_real' => round($qtdReal, 4),
                    'valor_orcado' => round($orcado, 2),
                    'dados_extras' => $extras,
                    'blocos_anterior' => $bAnt,
                    'blocos_mes' => $bMes,
                    'total_aptos_anterior' => round($aptosAnterior[$nid] ?? 0.0, 4),
                    'total_aptos_mes' => $aptMes,
                    'producao_qtd_anterior' => round($qtdAnterior[$nid] ?? 0.0, 4),
                    'producao_qtd_mes' => $qtdMes,
                    'acumulado_anterior' => round($acumAnterior[$nid] ?? 0.0, 2),
                    'acumulado_posterior' => round($acumPosterior[$nid] ?? 0.0, 2),
                    'lancamento_id' => $atual ? (int) $atual['id'] : null,
                    'valor_mes' => $valMes,
                    'data_lancamento' => $atual ? ($atual['data_lancamento'] ?? '') : '',
                    'responsavel' => $atual ? ($atual['responsavel'] ?? '') : '',
                    'observacoes' => $atual ? ($atual['observacoes'] ?? '') : ''
                ];

                if ($isParent)
                {
                    $walk($nid, $nivel + 1);
                }
            }
        };

        $walk(0, 0);

        return $this->json([
            'obra_id' => $obraId,
            'competencia' => $competencia,
            'blocos' => $blocos,
            'colunas_config' => $colunasConfig,
            'itens' => $grade
        ]);
    }

    /**
     * Atualiza a lista de colunas de blocos configuradas para a obra (ex.: ["BL 1", "BL 2"]).
     * Endpoint: POST /lancamentos/blocos
     */
    public function post_blocos()
    {
        $data = $this->request->input();
        $obraId = (int) ($data['obra_id'] ?? 0);
        $blocosRaw = $data['blocos'] ?? [];

        if ($obraId <= 0)
        {
            return $this->error('Informe a obra.', 422);
        }

        $blocos = [];
        if (is_array($blocosRaw))
        {
            foreach ($blocosRaw as $b)
            {
                $nome = strtoupper(trim((string) $b));
                if ($nome !== '' && !in_array($nome, $blocos, true))
                {
                    $blocos[] = substr($nome, 0, 20);
                }
            }
        }
        if (empty($blocos))
        {
            $blocos = ['BL 1'];
        }

        Model::query(
            "UPDATE obras SET blocos_config = ? WHERE id = ?",
            [json_encode($blocos, JSON_UNESCAPED_UNICODE), $obraId]
        );

        return $this->json(['message' => 'Configuração de blocos atualizada!', 'blocos' => $blocos]);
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
        $nosMap = [];
        $rowsNos = Model::query(
            "SELECT id, categoria, valor_orcado, quantidade_total, quantidade_revisada, qtd_divisao, qtd_por_apto_real, dados_extras_json FROM producao_nos WHERE obra_id = ?",
            [$obraId]
        )->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rowsNos as $r)
        {
            $nosMap[(int) $r['id']] = $r;
        }

        $afetados = [];
        $salvos = 0;
        $removidos = 0;

        try
        {
            $pdo->beginTransaction();

            $stmtFind = $pdo->prepare("SELECT id FROM producao_lancamentos WHERE obra_id = ? AND no_id = ? AND competencia = ? LIMIT 1");
            $stmtUpdNo = $pdo->prepare(
                "UPDATE producao_nos
                 SET quantidade_total = ?, quantidade_revisada = ?, qtd_divisao = ?, qtd_por_apto_real = ?, dados_extras_json = ?, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?"
            );
            $stmtIns = $pdo->prepare(
                "INSERT INTO producao_lancamentos (
                    obra_id, no_id, competencia, valor_mes, percentual_mes,
                    blocos_json, total_aptos_mes, producao_qtd_mes,
                    data_lancamento, responsavel, observacoes
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            );
            $stmtUpd = $pdo->prepare(
                "UPDATE producao_lancamentos
                 SET valor_mes = ?, percentual_mes = ?, blocos_json = ?, total_aptos_mes = ?, producao_qtd_mes = ?,
                     data_lancamento = ?, responsavel = ?, observacoes = ?, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?"
            );
            $stmtDel = $pdo->prepare("DELETE FROM producao_lancamentos WHERE id = ?");

            foreach ($itens as $item)
            {
                $noId = (int) ($item['no_id'] ?? 0);
                if ($noId <= 0 || !isset($nosMap[$noId]))
                {
                    continue;
                }

                $noAtual = $nosMap[$noId];
                $orcado = (float) ($noAtual['valor_orcado'] ?? 0);
                $qtdTotal = array_key_exists('quantidade_total', $item)
                    ? max(0.0, round((float) $item['quantidade_total'], 4))
                    : (float) ($noAtual['quantidade_total'] ?? 0);
                $qtdRev = array_key_exists('quantidade_revisada', $item)
                    ? (($item['quantidade_revisada'] !== '' && $item['quantidade_revisada'] !== null && (float) $item['quantidade_revisada'] > 0)
                        ? round((float) $item['quantidade_revisada'], 4)
                        : null)
                    : (($noAtual['quantidade_revisada'] !== null && $noAtual['quantidade_revisada'] !== '') ? (float) $noAtual['quantidade_revisada'] : null);
                $qtdDiv = array_key_exists('qtd_divisao', $item)
                    ? max(0.0001, round((float) $item['qtd_divisao'], 4))
                    : max(0.0001, (float) ($noAtual['qtd_divisao'] ?? 1));
                $qtdPrev = $qtdTotal / $qtdDiv;
                $qtdReal = array_key_exists('qtd_por_apto_real', $item) && $item['qtd_por_apto_real'] !== '' && $item['qtd_por_apto_real'] !== null
                    ? max(0.0, round((float) $item['qtd_por_apto_real'], 4))
                    : ($noAtual['qtd_por_apto_real'] !== null ? (float) $noAtual['qtd_por_apto_real'] : round($qtdPrev, 4));

                $extrasJson = array_key_exists('dados_extras', $item)
                    ? (is_array($item['dados_extras']) ? json_encode($item['dados_extras'], JSON_UNESCAPED_UNICODE) : null)
                    : ($noAtual['dados_extras_json'] ?? null);

                // Atualiza parâmetros físicos e colunas personalizadas da atividade quando editados na grade
                if (
                    array_key_exists('quantidade_total', $item) ||
                    array_key_exists('quantidade_revisada', $item) ||
                    array_key_exists('qtd_divisao', $item) ||
                    array_key_exists('qtd_por_apto_real', $item) ||
                    array_key_exists('dados_extras', $item)
                )
                {
                    $stmtUpdNo->execute([$qtdTotal, $qtdRev, $qtdDiv, $qtdReal, $extrasJson, $noId]);
                }

                // Processa lançamento: Infra usa quantidade mensal direta; Habitação usa blocos (BL 1, BL 2...)
                $blocosLimpo = [];
                $totalAptosMes = 0.0;
                $isInfraDireta = ($noAtual['categoria'] === 'infra') || (array_key_exists('producao_qtd_mes', $item) && !isset($item['blocos']));

                if ($isInfraDireta)
                {
                    $producaoQtdMes = max(0.0, round((float) ($item['producao_qtd_mes'] ?? 0), 4));
                }
                else
                {
                    if (isset($item['blocos']) && is_array($item['blocos']))
                    {
                        foreach ($item['blocos'] as $bk => $bv)
                        {
                            $vNum = max(0.0, round((float) $bv, 4));
                            $blocosLimpo[(string) $bk] = $vNum;
                            $totalAptosMes += $vNum;
                        }
                        $totalAptosMes = round($totalAptosMes, 4);
                    }
                    elseif (isset($item['total_aptos_mes']))
                    {
                        $totalAptosMes = max(0.0, round((float) $item['total_aptos_mes'], 4));
                    }
                    $producaoQtdMes = round($qtdReal * $totalAptosMes, 4);
                }

                $qtdEfetiva = ($qtdRev !== null && $qtdRev > 0) ? $qtdRev : $qtdTotal;

                // Converte produção física para valor financeiro (R$) automaticamente para alimentar as 3 visões
                if (array_key_exists('valor_mes', $item) && $item['valor_mes'] !== null && $item['valor_mes'] !== '' && !isset($item['blocos']) && !array_key_exists('producao_qtd_mes', $item))
                {
                    $valorMes = $this->parseMoney($item['valor_mes']);
                }
                elseif ($qtdEfetiva > 0 && $orcado > 0)
                {
                    $valorMes = round(($producaoQtdMes / $qtdEfetiva) * $orcado, 2);
                }
                elseif (!$isInfraDireta && $qtdDiv > 0 && $orcado > 0)
                {
                    $valorMes = round(($totalAptosMes / $qtdDiv) * $orcado, 2);
                }
                else
                {
                    $valorMes = $this->parseMoney($item['valor_mes'] ?? 0);
                }

                $obs = trim((string) ($item['observacoes'] ?? ''));
                $respItem = trim((string) ($item['responsavel'] ?? '')) ?: $responsavel;
                $pctMes = $orcado > 0
                    ? round(($valorMes / $orcado) * 100, 2)
                    : ($qtdEfetiva > 0 ? round(($producaoQtdMes / $qtdEfetiva) * 100, 2) : 0.0);
                $blocosJson = json_encode($blocosLimpo, JSON_UNESCAPED_UNICODE);

                $stmtFind->execute([$obraId, $noId, $competencia]);
                $ex = $stmtFind->fetch(PDO::FETCH_ASSOC);

                if ($producaoQtdMes <= 0 && $totalAptosMes <= 0 && $valorMes <= 0 && $obs === '')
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
                    $stmtUpd->execute([
                        $valorMes, $pctMes, $blocosJson, $totalAptosMes, $producaoQtdMes,
                        $dataLanc, $respItem, $obs, (int) $ex['id']
                    ]);
                }
                else
                {
                    $stmtIns->execute([
                        $obraId, $noId, $competencia, $valorMes, $pctMes,
                        $blocosJson, $totalAptosMes, $producaoQtdMes,
                        $dataLanc, $respItem, $obs
                    ]);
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
            $no = Model::query("SELECT id, valor_orcado, quantidade_total, quantidade_revisada, status FROM producao_nos WHERE id = ? LIMIT 1", [$noId])->fetch(PDO::FETCH_ASSOC);
            if (!$no)
            {
                continue;
            }

            $agg = Model::query(
                "SELECT COALESCE(SUM(valor_mes), 0) AS soma_val, COALESCE(SUM(producao_qtd_mes), 0) AS soma_qtd
                 FROM producao_lancamentos WHERE obra_id = ? AND no_id = ?",
                [$obraId, $noId]
            )->fetch(PDO::FETCH_ASSOC);
            $somaTotal = (float) ($agg['soma_val'] ?? 0.0);
            $somaQtd = (float) ($agg['soma_qtd'] ?? 0.0);

            $valorUltimoMes = 0.0;
            if ($ultimaCompObra !== '')
            {
                $valorUltimoMes = (float) (Model::query(
                    "SELECT COALESCE(SUM(valor_mes), 0) FROM producao_lancamentos WHERE obra_id = ? AND no_id = ? AND competencia = ?",
                    [$obraId, $noId, $ultimaCompObra]
                )->fetchColumn() ?: 0.0);
            }

            $orcado = (float) ($no['valor_orcado'] ?? 0);
            $qtdTotal = (float) ($no['quantidade_total'] ?? 0);
            $qtdRev = ($no['quantidade_revisada'] !== null && $no['quantidade_revisada'] !== '') ? (float) $no['quantidade_revisada'] : 0.0;
            $qtdEfetiva = $qtdRev > 0 ? $qtdRev : $qtdTotal;
            if ($orcado > 0)
            {
                $progresso = round(min(999.99, ($somaTotal / $orcado) * 100.0), 2);
            }
            elseif ($qtdEfetiva > 0)
            {
                $progresso = round(min(999.99, ($somaQtd / $qtdEfetiva) * 100.0), 2);
            }
            else
            {
                $progresso = 0.0;
            }

            $status = $no['status'] ?: 'nao_iniciado';
            if ($progresso >= 99.95)
            {
                $status = 'concluido';
            }
            elseif (($somaTotal > 0 || $somaQtd > 0) && $status !== 'atrasado')
            {
                $status = 'em_andamento';
            }
            elseif ($somaTotal <= 0 && $somaQtd <= 0 && $status !== 'atrasado')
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

    /**
     * Decodifica a configuração JSON de blocos da obra com fallback ["BL 1"].
     */
    private function decodeBlocos(?string $raw): array
    {
        if ($raw)
        {
            $decoded = json_decode($raw, true);
            if (is_array($decoded) && !empty($decoded))
            {
                return array_values(array_filter(array_map('strval', $decoded)));
            }
        }
        return ['BL 1'];
    }

    /**
     * Decodifica um JSON associativo de lançamentos por bloco.
     */
    private function decodeJsonMap(?string $raw): array
    {
        if (!$raw)
        {
            return [];
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : [];
    }
}
