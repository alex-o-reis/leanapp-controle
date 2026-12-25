<?php

require_once __DIR__ . '/../../kore/Controller.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Controller REST do Dashboard do App Lean — Módulo Controle.
 * Consolida indicadores físico-financeiros de produção acumulada por Base, Obra,
 * Categoria (Habitação / Infra) e Frente, sempre sem dupla contagem (somente atividades finais).
 */
class Dashboard extends Controller
{
    /**
     * Retorna KPIs gerais, resumo por Base, desempenho por Obra/Frente e comparativo Habitação x Infra.
     * Filtros opcionais: base_id, obra_id, competencia (YYYY-MM), categoria (todas|habitacao|infra).
     */
    public function get()
    {
        $baseIdFiltro = (int) ($this->request->get('base_id') ?? 0);
        $obraIdFiltro = (int) ($this->request->get('obra_id') ?? 0);
        $competenciaFiltro = trim((string) ($this->request->get('competencia') ?? ''));
        $categoriaFiltro = strtolower(trim((string) ($this->request->get('categoria') ?? 'todas')));
        if (!in_array($categoriaFiltro, ['todas', 'habitacao', 'infra'], true))
        {
            $categoriaFiltro = 'todas';
        }

        $totalBases = (int) Model::query("SELECT COUNT(*) FROM bases")->fetchColumn();
        $basesAtivas = (int) Model::query("SELECT COUNT(*) FROM bases WHERE ativo = 1")->fetchColumn();
        $totalObras = (int) Model::query("SELECT COUNT(*) FROM obras")->fetchColumn();
        $obrasAtivas = (int) Model::query("SELECT COUNT(*) FROM obras WHERE ativo = 1")->fetchColumn();

        $porBase = Model::query(
            "SELECT b.id, b.codigo, b.nome, b.logo_path, b.ativo,
                    COUNT(o.id) AS total_obras,
                    SUM(CASE WHEN o.ativo = 1 THEN 1 ELSE 0 END) AS obras_ativas
             FROM bases b
             LEFT JOIN obras o ON o.base_id = b.id
             GROUP BY b.id, b.codigo, b.nome, b.logo_path, b.ativo
             ORDER BY b.codigo ASC"
        )->fetchAll(PDO::FETCH_ASSOC);

        $todasObras = Model::query(
            "SELECT o.*, b.codigo AS base_codigo, b.nome AS base_nome
             FROM obras o
             LEFT JOIN bases b ON b.id = o.base_id
             ORDER BY b.codigo ASC, o.nome ASC"
        )->fetchAll(PDO::FETCH_ASSOC);

        // Obras dentro dos filtros de Base e Obra
        $obrasFiltradas = [];
        $obrasMap = [];
        foreach ($todasObras as $obra)
        {
            $oid = (int) $obra['id'];
            $obrasMap[$oid] = $obra;
            if ($baseIdFiltro > 0 && (int) $obra['base_id'] !== $baseIdFiltro)
            {
                continue;
            }
            if ($obraIdFiltro > 0 && $oid !== $obraIdFiltro)
            {
                continue;
            }
            $obrasFiltradas[] = $obra;
        }

        $obraIds = array_map(function ($o)
        {
            return (int) $o['id'];
        }, $obrasFiltradas);

        // Lista de competências disponíveis nos lançamentos (e fallback nos nós)
        $competencias = [];
        if (!empty($obraIds))
        {
            $ph = implode(',', array_fill(0, count($obraIds), '?'));
            $compsLanc = Model::query(
                "SELECT DISTINCT competencia FROM producao_lancamentos WHERE obra_id IN ($ph) AND competencia <> '' ORDER BY competencia DESC",
                $obraIds
            )->fetchAll(PDO::FETCH_COLUMN);
            foreach ($compsLanc as $c)
            {
                if ($c !== '')
                {
                    $competencias[$c] = $c;
                }
            }
        }
        $competencias = array_values($competencias);
        rsort($competencias);

        $producaoResumo = [
            'valor_orcado' => 0.0,
            'valor_medido_acumulado' => 0.0,
            'valor_medido_mes' => 0.0,
            'percentual' => 0.0,
            'total_frentes' => 0,
            'total_tarefas' => 0,
            'concluidas' => 0,
            'em_andamento' => 0,
            'atrasadas' => 0,
            'nao_iniciadas' => 0,
            'competencia_ativa' => $competenciaFiltro
        ];

        $porCategoria = [
            'habitacao' => ['orcado' => 0.0, 'medido' => 0.0, 'mes' => 0.0, 'percentual' => 0.0, 'frentes' => 0, 'tarefas' => 0],
            'infra' => ['orcado' => 0.0, 'medido' => 0.0, 'mes' => 0.0, 'percentual' => 0.0, 'frentes' => 0, 'tarefas' => 0]
        ];

        $porObraMap = [];
        foreach ($obrasFiltradas as $obra)
        {
            $oid = (int) $obra['id'];
            $porObraMap[$oid] = [
                'id' => $oid,
                'base_id' => (int) $obra['base_id'],
                'base_codigo' => $obra['base_codigo'] ?? '',
                'base_nome' => $obra['base_nome'] ?? '',
                'nome' => $obra['nome'],
                'coordenador' => $obra['coordenador'] ?? '',
                'gerente' => $obra['gerente'] ?? '',
                'ativo' => (int) ($obra['ativo'] ?? 1),
                'frentes' => 0,
                'tarefas' => 0,
                'concluidas' => 0,
                'orcado' => 0.0,
                'medido' => 0.0,
                'mes' => 0.0,
                'percentual' => 0.0,
                'hab_orcado' => 0.0,
                'hab_medido' => 0.0,
                'inf_orcado' => 0.0,
                'inf_medido' => 0.0
            ];
        }

        $porFrente = [];

        if (!empty($obraIds))
        {
            $ph = implode(',', array_fill(0, count($obraIds), '?'));
            $nos = Model::query(
                "SELECT id, obra_id, categoria, parent_id, codigo, nome, status, progresso,
                        valor_orcado, valor_medido_acumulado, valor_medido_mes, competencia, ordem
                 FROM producao_nos
                 WHERE obra_id IN ($ph)
                 ORDER BY obra_id ASC, categoria ASC, ordem ASC, id ASC",
                $obraIds
            )->fetchAll(PDO::FETCH_ASSOC);

            // Se uma competência específica foi filtrada, projeta medido acumulado e mês pelos lançamentos
            $lancByNo = [];
            $obrasComLanc = [];
            if (preg_match('/^\d{4}-\d{2}$/', $competenciaFiltro))
            {
                $obrasLancRows = Model::query(
                    "SELECT DISTINCT obra_id FROM producao_lancamentos WHERE obra_id IN ($ph)",
                    $obraIds
                )->fetchAll(PDO::FETCH_COLUMN);
                foreach ($obrasLancRows as $olid)
                {
                    $obrasComLanc[(int) $olid] = true;
                }

                $acumParams = array_merge([$competenciaFiltro, $competenciaFiltro], $obraIds);
                $acumRows = Model::query(
                    "SELECT no_id,
                            SUM(CASE WHEN competencia <= ? THEN valor_mes ELSE 0 END) AS acum_ate_mes,
                            SUM(CASE WHEN competencia = ? THEN valor_mes ELSE 0 END) AS valor_no_mes
                     FROM producao_lancamentos
                     WHERE obra_id IN ($ph)
                     GROUP BY no_id",
                    $acumParams
                )->fetchAll(PDO::FETCH_ASSOC);

                foreach ($acumRows as $ar)
                {
                    $lancByNo[(int) $ar['no_id']] = [
                        'acum' => round((float) ($ar['acum_ate_mes'] ?? 0), 2),
                        'mes' => round((float) ($ar['valor_no_mes'] ?? 0), 2)
                    ];
                }
            }

            $nosById = [];
            $parentIds = [];
            foreach ($nos as $n)
            {
                $nid = (int) $n['id'];
                $nosById[$nid] = $n;
                if ($n['parent_id'] !== null && (int) $n['parent_id'] > 0)
                {
                    $parentIds[(int) $n['parent_id']] = true;
                }
            }

            $frentesMap = [];
            $competenciaDetectada = $competenciaFiltro;

            // Registra todas as frentes raiz (parent_id nulo/0)
            foreach ($nos as $n)
            {
                $nid = (int) $n['id'];
                $oid = (int) $n['obra_id'];
                $cat = strtolower((string) ($n['categoria'] ?? 'habitacao'));
                if ($cat !== 'habitacao' && $cat !== 'infra')
                {
                    $cat = 'habitacao';
                }

                if ($competenciaDetectada === '' && !empty($n['competencia']))
                {
                    $competenciaDetectada = (string) $n['competencia'];
                }

                $isRaiz = ($n['parent_id'] === null || $n['parent_id'] === '' || (int) $n['parent_id'] === 0);
                if ($isRaiz)
                {
                    $porCategoria[$cat]['frentes']++;
                    if ($categoriaFiltro === 'todas' || $categoriaFiltro === $cat)
                    {
                        $producaoResumo['total_frentes']++;
                        if (isset($porObraMap[$oid]))
                        {
                            $porObraMap[$oid]['frentes']++;
                        }
                        $obraInfo = $obrasMap[$oid] ?? ['nome' => 'Obra', 'base_codigo' => ''];
                        $frentesMap[$nid] = [
                            'id' => $nid,
                            'obra_id' => $oid,
                            'obra_nome' => $obraInfo['nome'],
                            'base_codigo' => $obraInfo['base_codigo'] ?? '',
                            'categoria' => $cat,
                            'codigo' => $n['codigo'] ?? '',
                            'nome' => $n['nome'] ?? '',
                            'orcado' => 0.0,
                            'medido' => 0.0,
                            'mes' => 0.0,
                            'percentual' => 0.0,
                            'tarefas' => 0
                        ];
                    }
                }
            }

            // Agrega apenas folhas (atividades finais) para evitar qualquer dupla contagem
            foreach ($nos as $n)
            {
                $nid = (int) $n['id'];
                if (isset($parentIds[$nid]))
                {
                    continue;
                }

                $oid = (int) $n['obra_id'];
                $cat = strtolower((string) ($n['categoria'] ?? 'habitacao'));
                if ($cat !== 'habitacao' && $cat !== 'infra')
                {
                    $cat = 'habitacao';
                }

                $orcado = max(0.0, (float) ($n['valor_orcado'] ?? 0));
                $medido = max(0.0, (float) ($n['valor_medido_acumulado'] ?? 0));
                $mes = max(0.0, (float) ($n['valor_medido_mes'] ?? 0));
                $status = strtolower((string) ($n['status'] ?? 'nao_iniciado'));
                $progresso = (float) ($n['progresso'] ?? 0);

                if (preg_match('/^\d{4}-\d{2}$/', $competenciaFiltro) && isset($obrasComLanc[$oid]))
                {
                    $info = $lancByNo[$nid] ?? ['acum' => 0.0, 'mes' => 0.0];
                    $medido = max(0.0, (float) $info['acum']);
                    $mes = max(0.0, (float) $info['mes']);
                    if ($orcado > 0)
                    {
                        $progresso = round(min(999.99, ($medido / $orcado) * 100.0), 2);
                        $status = $progresso >= 99.95 ? 'concluido' : ($medido > 0 ? 'em_andamento' : 'nao_iniciado');
                    }
                }

                $pctNo = $orcado > 0 ? (($medido / $orcado) * 100.0) : max(0.0, min(100.0, $progresso));

                // Sempre acumula a quebra por categoria (Habitação x Infra) para o comparativo
                $porCategoria[$cat]['orcado'] += $orcado;
                $porCategoria[$cat]['medido'] += $medido;
                $porCategoria[$cat]['mes'] += $mes;
                $porCategoria[$cat]['tarefas']++;

                if (isset($porObraMap[$oid]))
                {
                    if ($cat === 'habitacao')
                    {
                        $porObraMap[$oid]['hab_orcado'] += $orcado;
                        $porObraMap[$oid]['hab_medido'] += $medido;
                    }
                    else
                    {
                        $porObraMap[$oid]['inf_orcado'] += $orcado;
                        $porObraMap[$oid]['inf_medido'] += $medido;
                    }
                }

                if ($categoriaFiltro !== 'todas' && $categoriaFiltro !== $cat)
                {
                    continue;
                }

                $producaoResumo['valor_orcado'] += $orcado;
                $producaoResumo['valor_medido_acumulado'] += $medido;
                $producaoResumo['valor_medido_mes'] += $mes;
                $producaoResumo['total_tarefas']++;

                $isConcluida = ($status === 'concluido' || $pctNo >= 99.95);
                $isAtrasada = (!$isConcluida && $status === 'atrasado');
                $isAndamento = (!$isConcluida && !$isAtrasada && ($status === 'em_andamento' || $pctNo > 0));

                if ($isConcluida)
                {
                    $producaoResumo['concluidas']++;
                }
                elseif ($isAtrasada)
                {
                    $producaoResumo['atrasadas']++;
                }
                elseif ($isAndamento)
                {
                    $producaoResumo['em_andamento']++;
                }
                else
                {
                    $producaoResumo['nao_iniciadas']++;
                }

                if (isset($porObraMap[$oid]))
                {
                    $porObraMap[$oid]['orcado'] += $orcado;
                    $porObraMap[$oid]['medido'] += $medido;
                    $porObraMap[$oid]['mes'] += $mes;
                    $porObraMap[$oid]['tarefas']++;
                    if ($isConcluida)
                    {
                        $porObraMap[$oid]['concluidas']++;
                    }
                }

                // Localiza a frente raiz deste nó
                $atual = $n;
                $guard = 0;
                while ($atual['parent_id'] !== null && (int) $atual['parent_id'] > 0 && $guard < 25)
                {
                    $pid = (int) $atual['parent_id'];
                    if (!isset($nosById[$pid]))
                    {
                        break;
                    }
                    $atual = $nosById[$pid];
                    $guard++;
                }
                $raizId = (int) $atual['id'];
                if (isset($frentesMap[$raizId]))
                {
                    $frentesMap[$raizId]['orcado'] += $orcado;
                    $frentesMap[$raizId]['medido'] += $medido;
                    $frentesMap[$raizId]['mes'] += $mes;
                    $frentesMap[$raizId]['tarefas']++;
                }
            }

            $producaoResumo['competencia_ativa'] = $competenciaDetectada;

            foreach ($frentesMap as &$fr)
            {
                $fr['orcado'] = round($fr['orcado'], 2);
                $fr['medido'] = round($fr['medido'], 2);
                $fr['mes'] = round($fr['mes'], 2);
                $fr['percentual'] = $fr['orcado'] > 0 ? round(($fr['medido'] / $fr['orcado']) * 100.0, 2) : 0.0;
            }
            unset($fr);

            $porFrente = array_values($frentesMap);
            usort($porFrente, function ($a, $b)
            {
                if ($b['medido'] !== $a['medido'])
                {
                    return $b['medido'] <=> $a['medido'];
                }
                if ($b['orcado'] !== $a['orcado'])
                {
                    return $b['orcado'] <=> $a['orcado'];
                }
                return strcmp((string) $a['codigo'], (string) $b['codigo']);
            });
        }

        $producaoResumo['valor_orcado'] = round($producaoResumo['valor_orcado'], 2);
        $producaoResumo['valor_medido_acumulado'] = round($producaoResumo['valor_medido_acumulado'], 2);
        $producaoResumo['valor_medido_mes'] = round($producaoResumo['valor_medido_mes'], 2);
        $producaoResumo['percentual'] = $producaoResumo['valor_orcado'] > 0
            ? round(($producaoResumo['valor_medido_acumulado'] / $producaoResumo['valor_orcado']) * 100.0, 2)
            : 0.0;

        foreach (['habitacao', 'infra'] as $catKey)
        {
            $porCategoria[$catKey]['orcado'] = round($porCategoria[$catKey]['orcado'], 2);
            $porCategoria[$catKey]['medido'] = round($porCategoria[$catKey]['medido'], 2);
            $porCategoria[$catKey]['mes'] = round($porCategoria[$catKey]['mes'], 2);
            $porCategoria[$catKey]['percentual'] = $porCategoria[$catKey]['orcado'] > 0
                ? round(($porCategoria[$catKey]['medido'] / $porCategoria[$catKey]['orcado']) * 100.0, 2)
                : 0.0;
        }

        $porObra = array_values($porObraMap);
        foreach ($porObra as &$ob)
        {
            $ob['orcado'] = round($ob['orcado'], 2);
            $ob['medido'] = round($ob['medido'], 2);
            $ob['mes'] = round($ob['mes'], 2);
            $ob['hab_orcado'] = round($ob['hab_orcado'], 2);
            $ob['hab_medido'] = round($ob['hab_medido'], 2);
            $ob['inf_orcado'] = round($ob['inf_orcado'], 2);
            $ob['inf_medido'] = round($ob['inf_medido'], 2);
            $ob['percentual'] = $ob['orcado'] > 0 ? round(($ob['medido'] / $ob['orcado']) * 100.0, 2) : 0.0;
        }
        unset($ob);

        usort($porObra, function ($a, $b)
        {
            if ($b['medido'] !== $a['medido'])
            {
                return $b['medido'] <=> $a['medido'];
            }
            if ($b['orcado'] !== $a['orcado'])
            {
                return $b['orcado'] <=> $a['orcado'];
            }
            return strcmp((string) $a['nome'], (string) $b['nome']);
        });

        return $this->json([
            'resumo' => [
                'total_bases' => $totalBases,
                'bases_ativas' => $basesAtivas,
                'total_obras' => $totalObras,
                'obras_ativas' => $obrasAtivas
            ],
            'por_base' => $porBase,
            'obras' => $todasObras,
            'competencias' => $competencias,
            'producao_resumo' => $producaoResumo,
            'por_categoria' => $porCategoria,
            'por_obra' => $porObra,
            'por_frente' => $porFrente
        ]);
    }
}
