<?php

require_once __DIR__ . '/../../kore/Controller.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Controller REST de Cadastro de Grades (/grades).
 *
 * Gerencia grades padrão de serviços por tipo de empreendimento (producao_grades e
 * producao_grade_itens), permitindo criar, editar, duplicar, capturar de uma obra,
 * importar de Excel/CSV e aplicar a qualquer obra (alimentando Consolidado, Habitação,
 * Infra, Lançamento de Produção e Produção Lançada).
 */
class Grades extends Controller
{
    private const CATEGORIAS_VALIDAS = ['habitacao', 'infra'];

    /**
     * Lista todas as grades cadastradas ou retorna detalhes completos (com itens hierárquicos) de uma grade.
     * Endpoints: GET /grades | GET /grades/:id
     */
    public function get($id = null)
    {
        if ($id)
        {
            $gradeId = (int) $id;
            $grade = Model::query("SELECT * FROM producao_grades WHERE id = ? LIMIT 1", [$gradeId])->fetch(PDO::FETCH_ASSOC);
            if (!$grade)
            {
                return $this->error('Grade não encontrada.', 404);
            }

            $grade['blocos_padrao'] = $this->decodeBlocos($grade['blocos_padrao'] ?? null);
            $grade['colunas_config'] = $this->decodeColunasConfig($grade['colunas_config'] ?? null);
            $itensRaw = Model::query(
                "SELECT * FROM producao_grade_itens WHERE grade_id = ? ORDER BY categoria ASC, ordem ASC, id ASC",
                [$gradeId]
            )->fetchAll(PDO::FETCH_ASSOC);

            $grade['itens'] = $this->buildPreOrderItems($itensRaw);
            $grade['obras_vinculadas'] = Model::query(
                "SELECT o.id, o.nome, b.codigo AS base_codigo
                 FROM obras o
                 LEFT JOIN bases b ON b.id = o.base_id
                 WHERE o.grade_id = ?
                 ORDER BY o.nome ASC",
                [$gradeId]
            )->fetchAll(PDO::FETCH_ASSOC);

            return $this->json($grade);
        }

        $grades = Model::query("SELECT * FROM producao_grades ORDER BY ativo DESC, nome ASC")->fetchAll(PDO::FETCH_ASSOC);
        $itensAll = Model::query("SELECT id, grade_id, parent_id, categoria, valor_orcado FROM producao_grade_itens")->fetchAll(PDO::FETCH_ASSOC);
        $obrasAll = Model::query(
            "SELECT o.id, o.nome, o.grade_id, b.codigo AS base_codigo
             FROM obras o
             LEFT JOIN bases b ON b.id = o.base_id
             WHERE o.grade_id IS NOT NULL"
        )->fetchAll(PDO::FETCH_ASSOC);

        $parentSet = [];
        foreach ($itensAll as $it)
        {
            if ($it['parent_id'] !== null && (int) $it['parent_id'] > 0)
            {
                $parentSet[(int) $it['parent_id']] = true;
            }
        }

        $statsByGrade = [];
        foreach ($itensAll as $it)
        {
            $gid = (int) $it['grade_id'];
            if (!isset($statsByGrade[$gid]))
            {
                $statsByGrade[$gid] = ['total_itens' => 0, 'total_folhas' => 0, 'total_hab' => 0, 'total_inf' => 0, 'orcado_total' => 0.0];
            }
            $statsByGrade[$gid]['total_itens']++;
            $isParent = isset($parentSet[(int) $it['id']]);
            if (!$isParent)
            {
                $statsByGrade[$gid]['total_folhas']++;
                $statsByGrade[$gid]['orcado_total'] += (float) ($it['valor_orcado'] ?? 0);
                if ($it['categoria'] === 'infra')
                {
                    $statsByGrade[$gid]['total_inf']++;
                }
                else
                {
                    $statsByGrade[$gid]['total_hab']++;
                }
            }
        }

        $obrasByGrade = [];
        foreach ($obrasAll as $o)
        {
            $obrasByGrade[(int) $o['grade_id']][] = $o;
        }

        foreach ($grades as &$g)
        {
            $gid = (int) $g['id'];
            $st = $statsByGrade[$gid] ?? ['total_itens' => 0, 'total_folhas' => 0, 'total_hab' => 0, 'total_inf' => 0, 'orcado_total' => 0.0];
            $g['blocos_padrao'] = $this->decodeBlocos($g['blocos_padrao'] ?? null);
            $g['colunas_config'] = $this->decodeColunasConfig($g['colunas_config'] ?? null);
            $g['total_itens'] = $st['total_itens'];
            $g['total_folhas'] = $st['total_folhas'];
            $g['total_hab'] = $st['total_hab'];
            $g['total_inf'] = $st['total_inf'];
            $g['orcado_total'] = round($st['orcado_total'], 2);
            $g['obras_vinculadas'] = $obrasByGrade[$gid] ?? [];
        }
        unset($g);

        return $this->json($grades);
    }

    /**
     * Lista todos os Tipos de Empreendimento cadastrados (unindo com eventuais tipos customizados já usados em grades).
     * Endpoint: GET /grades/tipos
     */
    public function get_tipos()
    {
        $rows = Model::query(
            "SELECT id, nome, ativo FROM tipos_empreendimento WHERE ativo = 1 ORDER BY nome ASC"
        )->fetchAll(PDO::FETCH_ASSOC);

        $usados = Model::query(
            "SELECT DISTINCT tipo_empreendimento FROM producao_grades WHERE tipo_empreendimento IS NOT NULL AND tipo_empreendimento != ''"
        )->fetchAll(PDO::FETCH_COLUMN);

        $nomesExistentes = [];
        foreach ($rows as $r)
        {
            $nomesExistentes[mb_strtolower(trim($r['nome']), 'UTF-8')] = true;
        }

        foreach ($usados as $tipoNome)
        {
            $norm = mb_strtolower(trim((string) $tipoNome), 'UTF-8');
            if ($norm !== '' && !isset($nomesExistentes[$norm]))
            {
                Model::query("INSERT INTO tipos_empreendimento (nome, ativo) VALUES (?, 1)", [trim((string) $tipoNome)]);
                $newId = (int) Model::getPdo()->lastInsertId();
                $rows[] = ['id' => $newId, 'nome' => trim((string) $tipoNome), 'ativo' => 1];
                $nomesExistentes[$norm] = true;
            }
        }

        usort($rows, function($a, $b)
        {
            return strcasecmp((string) $a['nome'], (string) $b['nome']);
        });

        return $this->json($rows);
    }

    /**
     * Cadastra um novo Tipo de Empreendimento personalizado.
     * Endpoint: POST /grades/tipo
     */
    public function post_tipo()
    {
        $data = $this->request->input();
        $nome = trim((string) ($data['nome'] ?? ''));

        if ($nome === '')
        {
            return $this->error('Informe o nome do tipo de empreendimento.', 422);
        }

        $todos = Model::query("SELECT id, nome FROM tipos_empreendimento")->fetchAll(PDO::FETCH_ASSOC);
        $alvoNorm = mb_strtolower($nome, 'UTF-8');
        foreach ($todos as $t)
        {
            if (mb_strtolower(trim((string) $t['nome']), 'UTF-8') === $alvoNorm)
            {
                Model::query("UPDATE tipos_empreendimento SET ativo = 1 WHERE id = ?", [(int) $t['id']]);
                return $this->json([
                    'message' => 'Tipo de empreendimento já cadastrado e selecionado.',
                    'data' => ['id' => (int) $t['id'], 'nome' => $t['nome'], 'ativo' => 1]
                ]);
            }
        }

        Model::query("INSERT INTO tipos_empreendimento (nome, ativo) VALUES (?, 1)", [substr($nome, 0, 120)]);
        $newId = (int) Model::getPdo()->lastInsertId();

        return $this->json([
            'message' => "Tipo \"{$nome}\" cadastrado com sucesso!",
            'data' => ['id' => $newId, 'nome' => substr($nome, 0, 120), 'ativo' => 1]
        ], 201);
    }

    /**
     * Remove um Tipo de Empreendimento do catálogo (sem apagar grades já cadastradas).
     * Endpoint: DELETE /grades/tipo/:id
     */
    public function delete_tipo($id = null)
    {
        if (!$id)
        {
            return $this->error('ID do tipo não informado.', 400);
        }
        $tipoId = (int) $id;
        $atual = Model::query("SELECT id, nome FROM tipos_empreendimento WHERE id = ? LIMIT 1", [$tipoId])->fetch(PDO::FETCH_ASSOC);
        if (!$atual)
        {
            return $this->error('Tipo de empreendimento não encontrado.', 404);
        }

        $emUso = (int) Model::query(
            "SELECT COUNT(*) FROM producao_grades WHERE tipo_empreendimento = ?",
            [$atual['nome']]
        )->fetchColumn();
        if ($emUso > 0)
        {
            return $this->error("Não é possível excluir \"{$atual['nome']}\" pois existem {$emUso} grade(s) usando este tipo.", 422);
        }

        Model::query("DELETE FROM tipos_empreendimento WHERE id = ?", [$tipoId]);
        return $this->json(['message' => 'Tipo de empreendimento removido com sucesso.']);
    }

    /**
     * Cria uma nova Grade de Empreendimento.
     * Endpoint: POST /grades
     */
    public function post()
    {
        $data = $this->request->input();
        $nome = trim((string) ($data['nome'] ?? ''));
        $tipo = trim((string) ($data['tipo_empreendimento'] ?? '')) ?: 'Personalizado';
        $descricao = trim((string) ($data['descricao'] ?? ''));
        $blocos = $this->normalizeBlocos($data['blocos_padrao'] ?? ['BL 1']);
        $ativo = isset($data['ativo']) ? (int) $data['ativo'] : 1;

        if ($nome === '')
        {
            return $this->error('Informe o nome da grade.', 422);
        }

        Model::query(
            "INSERT INTO producao_grades (nome, tipo_empreendimento, descricao, blocos_padrao, ativo)
             VALUES (?, ?, ?, ?, ?)",
            [$nome, $tipo, $descricao, json_encode($blocos, JSON_UNESCAPED_UNICODE), $ativo]
        );

        $newId = (int) Model::getPdo()->lastInsertId();
        $created = Model::query("SELECT * FROM producao_grades WHERE id = ? LIMIT 1", [$newId])->fetch(PDO::FETCH_ASSOC);
        $created['blocos_padrao'] = $blocos;

        return $this->json(['message' => 'Grade cadastrada com sucesso!', 'data' => $created], 201);
    }

    /**
     * Atualiza metadados de uma Grade.
     * Endpoint: PUT /grades/:id
     */
    public function put($id = null)
    {
        if (!$id)
        {
            return $this->error('ID da grade não informado.', 400);
        }
        $gradeId = (int) $id;
        $atual = Model::query("SELECT * FROM producao_grades WHERE id = ? LIMIT 1", [$gradeId])->fetch(PDO::FETCH_ASSOC);
        if (!$atual)
        {
            return $this->error('Grade não encontrada.', 404);
        }

        $data = $this->request->input();
        $nome = trim((string) ($data['nome'] ?? $atual['nome']));
        if ($nome === '')
        {
            return $this->error('Informe o nome da grade.', 422);
        }
        $tipo = trim((string) ($data['tipo_empreendimento'] ?? $atual['tipo_empreendimento'])) ?: 'Personalizado';
        $descricao = array_key_exists('descricao', $data) ? trim((string) $data['descricao']) : (string) ($atual['descricao'] ?? '');
        $blocos = array_key_exists('blocos_padrao', $data)
            ? $this->normalizeBlocos($data['blocos_padrao'])
            : $this->decodeBlocos($atual['blocos_padrao'] ?? null);
        $ativo = array_key_exists('ativo', $data) ? (int) $data['ativo'] : (int) $atual['ativo'];

        Model::query(
            "UPDATE producao_grades
             SET nome = ?, tipo_empreendimento = ?, descricao = ?, blocos_padrao = ?, ativo = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?",
            [$nome, $tipo, $descricao, json_encode($blocos, JSON_UNESCAPED_UNICODE), $ativo, $gradeId]
        );

        $updated = Model::query("SELECT * FROM producao_grades WHERE id = ? LIMIT 1", [$gradeId])->fetch(PDO::FETCH_ASSOC);
        $updated['blocos_padrao'] = $blocos;
        return $this->json(['message' => 'Grade atualizada com sucesso!', 'data' => $updated]);
    }

    /**
     * Exclui uma Grade e todos os seus itens (desvinculando obras sem apagar os dados já aplicados nelas).
     * Endpoint: DELETE /grades/:id
     */
    public function delete($id = null)
    {
        if (!$id)
        {
            return $this->error('ID da grade não informado.', 400);
        }
        $gradeId = (int) $id;
        $atual = Model::query("SELECT id FROM producao_grades WHERE id = ? LIMIT 1", [$gradeId])->fetch(PDO::FETCH_ASSOC);
        if (!$atual)
        {
            return $this->error('Grade não encontrada.', 404);
        }

        Model::query("UPDATE obras SET grade_id = NULL WHERE grade_id = ?", [$gradeId]);
        Model::query("DELETE FROM producao_grade_itens WHERE grade_id = ?", [$gradeId]);
        Model::query("DELETE FROM producao_grades WHERE id = ?", [$gradeId]);

        return $this->json(['message' => 'Grade removida com sucesso.']);
    }

    /**
     * Salva a configuração personalizada de colunas (nomes, ordem, visibilidade e colunas criadas)
     * para as abas Habitação e Infra de uma Grade.
     * Endpoint: POST /grades/colunas
     */
    public function post_colunas()
    {
        $data = $this->request->input();
        $gradeId = (int) ($data['grade_id'] ?? 0);
        $colunasConfig = $data['colunas_config'] ?? null;

        if ($gradeId <= 0)
        {
            return $this->error('Informe a grade para salvar a configuração de colunas.', 422);
        }

        $grade = Model::query("SELECT id FROM producao_grades WHERE id = ? LIMIT 1", [$gradeId])->fetch(PDO::FETCH_ASSOC);
        if (!$grade)
        {
            return $this->error('Grade não encontrada.', 404);
        }

        $json = $colunasConfig !== null ? json_encode($colunasConfig, JSON_UNESCAPED_UNICODE) : null;
        Model::query(
            "UPDATE producao_grades SET colunas_config = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            [$json, $gradeId]
        );
        // Propaga a nova configuração visual de colunas para obras vinculadas a esta grade
        Model::query(
            "UPDATE obras SET colunas_config = ? WHERE grade_id = ?",
            [$json, $gradeId]
        );

        return $this->json([
            'message' => 'Configuração de colunas salva com sucesso!',
            'colunas_config' => $colunasConfig
        ]);
    }

    /**
     * Adiciona um novo item (grupo ou tarefa) a uma Grade.
     * Endpoint: POST /grades/item
     */
    public function post_item()
    {
        $data = $this->request->input();
        $gradeId = (int) ($data['grade_id'] ?? 0);
        $categoria = strtolower(trim((string) ($data['categoria'] ?? 'habitacao')));
        $nome = trim((string) ($data['nome'] ?? ''));

        if ($gradeId <= 0 || !in_array($categoria, self::CATEGORIAS_VALIDAS, true) || $nome === '')
        {
            return $this->error('Informe grade, categoria válida e descrição do item.', 422);
        }

        $parentId = (isset($data['parent_id']) && $data['parent_id'] !== '' && $data['parent_id'] !== null)
            ? (int) $data['parent_id']
            : null;
        $codigo = trim((string) ($data['codigo'] ?? ''));
        $comp = trim((string) ($data['codigo_composicao'] ?? ''));
        $unidade = strtoupper(trim((string) ($data['unidade'] ?? '')));
        $qtdTotal = max(0.0, round((float) ($data['quantidade_total'] ?? 0), 4));
        $qtdRev = (isset($data['quantidade_revisada']) && $data['quantidade_revisada'] !== '' && $data['quantidade_revisada'] !== null && (float) $data['quantidade_revisada'] > 0)
            ? round((float) $data['quantidade_revisada'], 4)
            : null;
        $qtdDiv = max(0.0001, round((float) ($data['qtd_divisao'] ?? 1), 4));
        $qtdReal = (isset($data['qtd_por_apto_real']) && $data['qtd_por_apto_real'] !== '' && $data['qtd_por_apto_real'] !== null)
            ? max(0.0, round((float) $data['qtd_por_apto_real'], 4))
            : round($qtdTotal / $qtdDiv, 4);
        $orcado = $this->parseMoney($data['valor_orcado'] ?? 0);
        $ordem = (int) ($data['ordem'] ?? 0);
        $obs = trim((string) ($data['observacoes'] ?? ''));

        Model::query(
            "INSERT INTO producao_grade_itens (
                grade_id, categoria, parent_id, codigo, codigo_composicao, nome, unidade,
                quantidade_total, quantidade_revisada, qtd_divisao, qtd_por_apto_real, valor_orcado, ordem, observacoes
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [$gradeId, $categoria, $parentId, $codigo, $comp, $nome, $unidade, $qtdTotal, $qtdRev, $qtdDiv, $qtdReal, $orcado, $ordem, $obs]
        );

        $newId = (int) Model::getPdo()->lastInsertId();
        $created = Model::query("SELECT * FROM producao_grade_itens WHERE id = ? LIMIT 1", [$newId])->fetch(PDO::FETCH_ASSOC);
        return $this->json(['message' => 'Item adicionado à grade!', 'data' => $created], 201);
    }

    /**
     * Atualiza um item de uma Grade.
     * Endpoint: PUT /grades/item/:id
     */
    public function put_item($id = null)
    {
        if (!$id)
        {
            return $this->error('ID do item da grade não informado.', 400);
        }
        $itemId = (int) $id;
        $atual = Model::query("SELECT * FROM producao_grade_itens WHERE id = ? LIMIT 1", [$itemId])->fetch(PDO::FETCH_ASSOC);
        if (!$atual)
        {
            return $this->error('Item da grade não encontrado.', 404);
        }

        $data = $this->request->input();
        $nome = trim((string) ($data['nome'] ?? $atual['nome']));
        if ($nome === '')
        {
            return $this->error('Informe a descrição do item.', 422);
        }

        $codigo = array_key_exists('codigo', $data) ? trim((string) $data['codigo']) : (string) ($atual['codigo'] ?? '');
        $comp = array_key_exists('codigo_composicao', $data) ? trim((string) $data['codigo_composicao']) : (string) ($atual['codigo_composicao'] ?? '');
        $unidade = array_key_exists('unidade', $data) ? strtoupper(trim((string) $data['unidade'])) : (string) ($atual['unidade'] ?? '');
        $qtdTotal = array_key_exists('quantidade_total', $data) ? max(0.0, round((float) $data['quantidade_total'], 4)) : (float) ($atual['quantidade_total'] ?? 0);
        $qtdRev = array_key_exists('quantidade_revisada', $data)
            ? (($data['quantidade_revisada'] !== '' && $data['quantidade_revisada'] !== null && (float) $data['quantidade_revisada'] > 0) ? round((float) $data['quantidade_revisada'], 4) : null)
            : (($atual['quantidade_revisada'] !== null && $atual['quantidade_revisada'] !== '') ? (float) $atual['quantidade_revisada'] : null);
        $qtdDiv = array_key_exists('qtd_divisao', $data) ? max(0.0001, round((float) $data['qtd_divisao'], 4)) : max(0.0001, (float) ($atual['qtd_divisao'] ?? 1));
        $qtdReal = array_key_exists('qtd_por_apto_real', $data) && $data['qtd_por_apto_real'] !== '' && $data['qtd_por_apto_real'] !== null
            ? max(0.0, round((float) $data['qtd_por_apto_real'], 4))
            : round($qtdTotal / $qtdDiv, 4);
        $orcado = array_key_exists('valor_orcado', $data) ? $this->parseMoney($data['valor_orcado']) : (float) ($atual['valor_orcado'] ?? 0);
        $ordem = array_key_exists('ordem', $data) ? (int) $data['ordem'] : (int) ($atual['ordem'] ?? 0);
        $obs = array_key_exists('observacoes', $data) ? trim((string) $data['observacoes']) : (string) ($atual['observacoes'] ?? '');

        Model::query(
            "UPDATE producao_grade_itens
             SET codigo = ?, codigo_composicao = ?, nome = ?, unidade = ?,
                 quantidade_total = ?, quantidade_revisada = ?, qtd_divisao = ?, qtd_por_apto_real = ?,
                 valor_orcado = ?, ordem = ?, observacoes = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?",
            [$codigo, $comp, $nome, $unidade, $qtdTotal, $qtdRev, $qtdDiv, $qtdReal, $orcado, $ordem, $obs, $itemId]
        );

        $updated = Model::query("SELECT * FROM producao_grade_itens WHERE id = ? LIMIT 1", [$itemId])->fetch(PDO::FETCH_ASSOC);
        if ($updated)
        {
            $this->sincronizarItemComObrasVinculadas(Model::getPdo(), (int) $atual['grade_id'], $atual, $updated);
        }
        return $this->json(['message' => 'Item da grade atualizado e sincronizado!', 'data' => $updated]);
    }

    /**
     * Salva em lote (transacional) edições inline feitas na tabela de Cadastro de Grade
     * e propaga as alterações da base para obras vinculadas sem perder lançamentos mensais.
     * Endpoint: POST /grades/itens_lote
     */
    public function post_itens_lote()
    {
        $data = $this->request->input();
        $gradeId = (int) ($data['grade_id'] ?? 0);
        $itens = $data['itens'] ?? [];

        if ($gradeId <= 0 || !is_array($itens) || empty($itens))
        {
            return $this->error('Informe a grade e os itens alterados para salvar.', 422);
        }

        $pdo = Model::getPdo();
        $salvos = 0;

        try
        {
            $pdo->beginTransaction();
            $stmtAntes = $pdo->prepare("SELECT * FROM producao_grade_itens WHERE id = ? AND grade_id = ? LIMIT 1");
            $stmt = $pdo->prepare(
                "UPDATE producao_grade_itens
                 SET codigo = ?, codigo_composicao = ?, nome = ?, unidade = ?,
                     quantidade_total = ?, quantidade_revisada = ?, qtd_divisao = ?, qtd_por_apto_real = ?,
                     valor_orcado = ?, dados_extras_json = ?, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ? AND grade_id = ?"
            );

            foreach ($itens as $it)
            {
                $id = (int) ($it['id'] ?? 0);
                $nome = trim((string) ($it['nome'] ?? ''));
                if ($id <= 0 || $nome === '')
                {
                    continue;
                }
                $stmtAntes->execute([$id, $gradeId]);
                $antes = $stmtAntes->fetch(PDO::FETCH_ASSOC);
                if (!$antes)
                {
                    continue;
                }

                $codigo = trim((string) ($it['codigo'] ?? ''));
                $comp = trim((string) ($it['codigo_composicao'] ?? ''));
                $unidade = strtoupper(trim((string) ($it['unidade'] ?? '')));
                $qtdTotal = max(0.0, round((float) ($it['quantidade_total'] ?? 0), 4));
                $qtdRev = (isset($it['quantidade_revisada']) && $it['quantidade_revisada'] !== '' && $it['quantidade_revisada'] !== null && (float) $it['quantidade_revisada'] > 0)
                    ? round((float) $it['quantidade_revisada'], 4)
                    : null;
                $qtdDiv = max(0.0001, round((float) ($it['qtd_divisao'] ?? 1), 4));
                $qtdReal = (isset($it['qtd_por_apto_real']) && $it['qtd_por_apto_real'] !== '' && $it['qtd_por_apto_real'] !== null)
                    ? max(0.0, round((float) $it['qtd_por_apto_real'], 4))
                    : round($qtdTotal / $qtdDiv, 4);
                $orcado = $this->parseMoney($it['valor_orcado'] ?? 0);
                $extras = (isset($it['dados_extras']) && is_array($it['dados_extras']))
                    ? json_encode($it['dados_extras'], JSON_UNESCAPED_UNICODE)
                    : null;

                $stmt->execute([
                    $codigo,
                    $comp,
                    $nome,
                    $unidade,
                    $qtdTotal,
                    $qtdRev,
                    $qtdDiv,
                    $qtdReal,
                    $orcado,
                    $extras,
                    $id,
                    $gradeId
                ]);

                $depois = [
                    'categoria' => $antes['categoria'],
                    'codigo' => $codigo,
                    'codigo_composicao' => $comp,
                    'nome' => $nome,
                    'unidade' => $unidade,
                    'quantidade_total' => $qtdTotal,
                    'quantidade_revisada' => $qtdRev,
                    'qtd_divisao' => $qtdDiv,
                    'qtd_por_apto_real' => $qtdReal,
                    'valor_orcado' => $orcado,
                    'dados_extras_json' => $extras
                ];
                $this->sincronizarItemComObrasVinculadas($pdo, $gradeId, $antes, $depois);
                $salvos++;
            }

            $pdo->commit();
            return $this->json(['message' => "{$salvos} item(ns) da grade salvos e sincronizados com obras vinculadas!", 'saved_count' => $salvos]);
        }
        catch (Throwable $e)
        {
            if ($pdo->inTransaction()) { $pdo->rollBack(); }
            return $this->error('Falha ao salvar alterações da grade: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Exclui um item da Grade e todos os seus descendentes em cascata.
     * Endpoint: DELETE /grades/item/:id
     */
    public function delete_item($id = null)
    {
        if (!$id)
        {
            return $this->error('ID do item da grade não informado.', 400);
        }
        $itemId = (int) $id;
        $atual = Model::query("SELECT id, grade_id FROM producao_grade_itens WHERE id = ? LIMIT 1", [$itemId])->fetch(PDO::FETCH_ASSOC);
        if (!$atual)
        {
            return $this->error('Item da grade não encontrado.', 404);
        }

        $rows = Model::query("SELECT id, parent_id FROM producao_grade_itens WHERE grade_id = ?", [(int) $atual['grade_id']])->fetchAll(PDO::FETCH_ASSOC);
        $children = [];
        foreach ($rows as $r)
        {
            $p = $r['parent_id'] !== null ? (int) $r['parent_id'] : 0;
            $children[$p][] = (int) $r['id'];
        }

        $ids = [];
        $queue = [$itemId];
        while (!empty($queue))
        {
            $cur = array_shift($queue);
            if (in_array($cur, $ids, true)) { continue; }
            $ids[] = $cur;
            foreach ($children[$cur] ?? [] as $c)
            {
                $queue[] = $c;
            }
        }

        $ph = implode(',', array_fill(0, count($ids), '?'));
        Model::query("DELETE FROM producao_grade_itens WHERE id IN ({$ph})", $ids);

        return $this->json(['message' => 'Item removido da grade.', 'deleted_count' => count($ids)]);
    }

    /**
     * Duplica uma Grade existente junto com toda a sua hierarquia de itens.
     * Endpoint: POST /grades/duplicar
     */
    public function post_duplicar()
    {
        $data = $this->request->input();
        $origId = (int) ($data['grade_id'] ?? 0);
        $orig = Model::query("SELECT * FROM producao_grades WHERE id = ? LIMIT 1", [$origId])->fetch(PDO::FETCH_ASSOC);
        if (!$orig)
        {
            return $this->error('Grade de origem não encontrada.', 404);
        }

        $novoNome = trim((string) ($data['nome'] ?? '')) ?: ($orig['nome'] . ' (Cópia)');
        $novoTipo = trim((string) ($data['tipo_empreendimento'] ?? '')) ?: $orig['tipo_empreendimento'];
        $pdo = Model::getPdo();

        try
        {
            $pdo->beginTransaction();

            $stmtG = $pdo->prepare(
                "INSERT INTO producao_grades (nome, tipo_empreendimento, descricao, blocos_padrao, colunas_config, ativo)
                 VALUES (?, ?, ?, ?, ?, 1)"
            );
            $stmtG->execute([$novoNome, $novoTipo, $orig['descricao'] ?? '', $orig['blocos_padrao'] ?? '["BL 1"]', $orig['colunas_config'] ?? null]);
            $newGradeId = (int) $pdo->lastInsertId();

            $itens = Model::query(
                "SELECT * FROM producao_grade_itens WHERE grade_id = ? ORDER BY categoria ASC, ordem ASC, id ASC",
                [$origId]
            )->fetchAll(PDO::FETCH_ASSOC);
            $ordered = $this->buildPreOrderItems($itens);

            $stmtIt = $pdo->prepare(
                "INSERT INTO producao_grade_itens (
                    grade_id, categoria, parent_id, codigo, codigo_composicao, nome, unidade,
                    quantidade_total, quantidade_revisada, qtd_divisao, qtd_por_apto_real, valor_orcado,
                    dados_extras_json, ordem, observacoes
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            );

            $oldToNew = [];
            foreach ($ordered as $it)
            {
                $newParent = ($it['parent_id'] && isset($oldToNew[(int) $it['parent_id']])) ? $oldToNew[(int) $it['parent_id']] : null;
                $stmtIt->execute([
                    $newGradeId, $it['categoria'], $newParent, $it['codigo'], $it['codigo_composicao'],
                    $it['nome'], $it['unidade'], $it['quantidade_total'], $it['quantidade_revisada'] ?? null,
                    $it['qtd_divisao'], $it['qtd_por_apto_real'], $it['valor_orcado'],
                    $it['dados_extras_json'] ?? null, $it['ordem'], $it['observacoes']
                ]);
                $oldToNew[(int) $it['id']] = (int) $pdo->lastInsertId();
            }

            $pdo->commit();
            return $this->json(['message' => "Grade duplicada com sucesso!", 'id' => $newGradeId], 201);
        }
        catch (Throwable $e)
        {
            if ($pdo->inTransaction()) { $pdo->rollBack(); }
            return $this->error('Falha ao duplicar grade: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Captura a estrutura atual de uma Obra (producao_nos + blocos_config) e salva como uma nova Grade reutilizável.
     * Endpoint: POST /grades/capturar_obra
     */
    public function post_capturar_obra()
    {
        $data = $this->request->input();
        $obraId = (int) ($data['obra_id'] ?? 0);
        $obra = Model::query("SELECT * FROM obras WHERE id = ? LIMIT 1", [$obraId])->fetch(PDO::FETCH_ASSOC);
        if (!$obra)
        {
            return $this->error('Obra não encontrada.', 404);
        }

        $nome = trim((string) ($data['nome'] ?? '')) ?: ('Grade — ' . $obra['nome']);
        $tipo = trim((string) ($data['tipo_empreendimento'] ?? '')) ?: 'Personalizado';
        $desc = trim((string) ($data['descricao'] ?? '')) ?: ('Capturada a partir da obra ' . $obra['nome'] . '.');
        $blocosJson = $obra['blocos_config'] ?: '["BL 1"]';

        $nos = Model::query(
            "SELECT * FROM producao_nos WHERE obra_id = ? ORDER BY categoria ASC, ordem ASC, id ASC",
            [$obraId]
        )->fetchAll(PDO::FETCH_ASSOC);
        if (empty($nos))
        {
            return $this->error('A obra selecionada não possui itens cadastrados para capturar.', 422);
        }

        $ordered = $this->buildPreOrderItems($nos);
        $pdo = Model::getPdo();

        try
        {
            $pdo->beginTransaction();

            $stmtG = $pdo->prepare(
                "INSERT INTO producao_grades (nome, tipo_empreendimento, descricao, blocos_padrao, colunas_config, ativo)
                 VALUES (?, ?, ?, ?, ?, 1)"
            );
            $stmtG->execute([$nome, $tipo, $desc, $blocosJson, $obra['colunas_config'] ?? null]);
            $newGradeId = (int) $pdo->lastInsertId();

            $stmtIt = $pdo->prepare(
                "INSERT INTO producao_grade_itens (
                    grade_id, categoria, parent_id, codigo, codigo_composicao, nome, unidade,
                    quantidade_total, quantidade_revisada, qtd_divisao, qtd_por_apto_real, valor_orcado,
                    dados_extras_json, ordem, observacoes
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            );

            $oldToNew = [];
            foreach ($ordered as $it)
            {
                $newParent = ($it['parent_id'] && isset($oldToNew[(int) $it['parent_id']])) ? $oldToNew[(int) $it['parent_id']] : null;
                $stmtIt->execute([
                    $newGradeId, $it['categoria'], $newParent, $it['codigo'] ?? '', $it['codigo_composicao'] ?? '',
                    $it['nome'], $it['unidade'] ?? '', $it['quantidade_total'] ?? 0, $it['quantidade_revisada'] ?? null,
                    $it['qtd_divisao'] ?? 1, $it['qtd_por_apto_real'], $it['valor_orcado'] ?? 0,
                    $it['dados_extras_json'] ?? null, (int) ($it['ordem'] ?? 0), $it['observacoes'] ?? ''
                ]);
                $oldToNew[(int) $it['id']] = (int) $pdo->lastInsertId();
            }

            $pdo->commit();
            return $this->json([
                'message' => "Grade \"{$nome}\" criada com " . count($ordered) . " item(ns) da obra {$obra['nome']}!",
                'id' => $newGradeId
            ], 201);
        }
        catch (Throwable $e)
        {
            if ($pdo->inTransaction()) { $pdo->rollBack(); }
            return $this->error('Falha ao capturar grade da obra: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Importa itens de uma planilha Excel/CSV diretamente para dentro de uma Grade.
     * Endpoint: POST /grades/importar
     */
    public function post_importar()
    {
        $data = $this->request->input();
        $gradeId = (int) ($data['grade_id'] ?? 0);
        $modo = strtolower(trim((string) ($data['modo'] ?? 'substituir')));
        $itens = $data['itens'] ?? [];

        if ($gradeId <= 0 || !is_array($itens) || empty($itens))
        {
            return $this->error('Informe a grade e os itens da planilha.', 422);
        }

        $grade = Model::query("SELECT id FROM producao_grades WHERE id = ? LIMIT 1", [$gradeId])->fetch(PDO::FETCH_ASSOC);
        if (!$grade)
        {
            return $this->error('Grade não encontrada.', 404);
        }

        $catSet = [];
        $parentKeys = [];
        foreach ($itens as $it)
        {
            $c = strtolower(trim((string) ($it['categoria'] ?? '')));
            if (in_array($c, self::CATEGORIAS_VALIDAS, true)) { $catSet[$c] = true; }
            if (!empty($it['parent_key'])) { $parentKeys[(string) $it['parent_key']] = true; }
        }
        $categorias = array_keys($catSet);

        $pdo = Model::getPdo();
        $inserted = 0;

        try
        {
            $pdo->beginTransaction();

            if ($modo === 'substituir' && !empty($categorias))
            {
                $ph = implode(',', array_fill(0, count($categorias), '?'));
                $stmtDel = $pdo->prepare("DELETE FROM producao_grade_itens WHERE grade_id = ? AND categoria IN ({$ph})");
                $stmtDel->execute(array_merge([$gradeId], $categorias));
            }

            $stmtIns = $pdo->prepare(
                "INSERT INTO producao_grade_itens (
                    grade_id, categoria, parent_id, codigo, codigo_composicao, nome, unidade,
                    quantidade_total, qtd_divisao, qtd_por_apto_real, valor_orcado, ordem, observacoes
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            );

            $keyToId = [];
            foreach ($itens as $idx => $it)
            {
                $cat = strtolower(trim((string) ($it['categoria'] ?? '')));
                $nome = trim((string) ($it['nome'] ?? ''));
                if (!in_array($cat, self::CATEGORIAS_VALIDAS, true) || $nome === '') { continue; }

                $tKey = (string) ($it['temp_key'] ?? ('row_' . $idx));
                $pKey = !empty($it['parent_key']) ? (string) $it['parent_key'] : null;
                $parentId = ($pKey && isset($keyToId[$pKey])) ? $keyToId[$pKey] : null;
                $isParent = isset($parentKeys[$tKey]);

                $qtd = $isParent ? 0.0 : max(0.0, round((float) ($it['quantidade_total'] ?? 0), 4));
                $div = max(0.0001, round((float) ($it['qtd_divisao'] ?? 1), 4));
                $real = $isParent ? null : (isset($it['qtd_por_apto_real']) && $it['qtd_por_apto_real'] !== '' && $it['qtd_por_apto_real'] !== null
                    ? max(0.0, round((float) $it['qtd_por_apto_real'], 4))
                    : round($qtd / $div, 4));
                $orc = $isParent ? 0.0 : $this->parseMoney($it['valor_orcado'] ?? 0);

                $stmtIns->execute([
                    $gradeId, $cat, $parentId,
                    trim((string) ($it['codigo'] ?? '')),
                    trim((string) ($it['codigo_composicao'] ?? '')),
                    $nome,
                    strtoupper(trim((string) ($it['unidade'] ?? ''))),
                    $qtd, $div, $real, $orc, (int) ($it['ordem'] ?? ($idx + 1)),
                    trim((string) ($it['observacoes'] ?? ''))
                ]);

                $keyToId[$tKey] = (int) $pdo->lastInsertId();
                $inserted++;
            }

            $pdo->commit();
            return $this->json(['message' => "Planilha importada na grade ({$inserted} item(ns))!", 'imported_count' => $inserted], 201);
        }
        catch (Throwable $e)
        {
            if ($pdo->inTransaction()) { $pdo->rollBack(); }
            return $this->error('Falha ao importar planilha na grade: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Aplica uma Grade a uma Obra, alimentando producao_nos e obras.blocos_config/grade_id
     * para servir como banco de dados de Consolidado, Habitação, Infra, Lançamento e Produção Lançada.
     * Endpoint: POST /grades/aplicar_obra
     */
    public function post_aplicar_obra()
    {
        $data = $this->request->input();
        $gradeId = (int) ($data['grade_id'] ?? 0);
        $obraId = (int) ($data['obra_id'] ?? 0);
        $modo = strtolower(trim((string) ($data['modo'] ?? 'substituir')));
        if (!in_array($modo, ['substituir', 'acrescentar'], true))
        {
            $modo = 'substituir';
        }

        $grade = Model::query("SELECT * FROM producao_grades WHERE id = ? LIMIT 1", [$gradeId])->fetch(PDO::FETCH_ASSOC);
        if (!$grade)
        {
            return $this->error('Grade não encontrada.', 404);
        }

        $obra = Model::query("SELECT id, nome FROM obras WHERE id = ? LIMIT 1", [$obraId])->fetch(PDO::FETCH_ASSOC);
        if (!$obra)
        {
            return $this->error('Obra destino não encontrada.', 404);
        }

        $itens = Model::query(
            "SELECT * FROM producao_grade_itens WHERE grade_id = ? ORDER BY categoria ASC, ordem ASC, id ASC",
            [$gradeId]
        )->fetchAll(PDO::FETCH_ASSOC);
        if (empty($itens))
        {
            return $this->error('Esta grade ainda não possui itens cadastrados.', 422);
        }

        $ordered = $this->buildPreOrderItems($itens);
        $pdo = Model::getPdo();

        try
        {
            $pdo->beginTransaction();

            if ($modo === 'substituir')
            {
                $pdo->prepare("DELETE FROM producao_lancamentos WHERE obra_id = ?")->execute([$obraId]);
                $pdo->prepare("DELETE FROM producao_nos WHERE obra_id = ?")->execute([$obraId]);
            }

            // Vincula a obra à grade e aplica os blocos padrão e colunas personalizadas da grade
            $blocosPadrao = $grade['blocos_padrao'] ?: '["BL 1"]';
            $colunasPadrao = $grade['colunas_config'] ?? null;
            $pdo->prepare("UPDATE obras SET grade_id = ?, blocos_config = ?, colunas_config = ? WHERE id = ?")
                ->execute([$gradeId, $blocosPadrao, $colunasPadrao, $obraId]);

            $stmtIns = $pdo->prepare(
                "INSERT INTO producao_nos (
                    obra_id, categoria, parent_id, codigo, codigo_composicao, nome, unidade,
                    status, progresso, valor_orcado, valor_medido_acumulado, valor_medido_mes,
                    quantidade_total, quantidade_revisada, qtd_divisao, qtd_por_apto_real,
                    dados_extras_json, competencia, ordem, observacoes
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, 'nao_iniciado', 0.00, ?, 0.00, 0.00, ?, ?, ?, ?, ?, ?, ?, ?)"
            );

            $compAtual = date('Y-m');
            $oldToNew = [];
            foreach ($ordered as $it)
            {
                $newParent = ($it['parent_id'] && isset($oldToNew[(int) $it['parent_id']])) ? $oldToNew[(int) $it['parent_id']] : null;
                $isParent = !empty($it['is_parent']);
                $qtdRev = (!$isParent && isset($it['quantidade_revisada']) && $it['quantidade_revisada'] !== null && (float) $it['quantidade_revisada'] > 0)
                    ? (float) $it['quantidade_revisada']
                    : null;
                $stmtIns->execute([
                    $obraId,
                    $it['categoria'],
                    $newParent,
                    $it['codigo'] ?? '',
                    $it['codigo_composicao'] ?? '',
                    $it['nome'],
                    $it['unidade'] ?? '',
                    $isParent ? 0.0 : (float) ($it['valor_orcado'] ?? 0),
                    $isParent ? 0.0 : (float) ($it['quantidade_total'] ?? 0),
                    $qtdRev,
                    max(0.0001, (float) ($it['qtd_divisao'] ?? 1)),
                    $isParent ? null : $it['qtd_por_apto_real'],
                    $it['dados_extras_json'] ?? null,
                    $compAtual,
                    (int) ($it['ordem'] ?? 0),
                    $it['observacoes'] ?? ''
                ]);
                $oldToNew[(int) $it['id']] = (int) $pdo->lastInsertId();
            }

            $pdo->commit();
            return $this->json([
                'message' => "Grade \"{$grade['nome']}\" aplicada à obra {$obra['nome']} (" . count($ordered) . " item(ns))! Todas as janelas de Produção foram atualizadas.",
                'applied_count' => count($ordered)
            ]);
        }
        catch (Throwable $e)
        {
            if ($pdo->inTransaction()) { $pdo->rollBack(); }
            return $this->error('Falha ao aplicar grade na obra: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Propaga alterações da base da Grade (quantidades, divisão, orçado, descrição e extras)
     * para producao_nos de todas as obras vinculadas a essa grade, preservando lançamentos mensais.
     */
    private function sincronizarItemComObrasVinculadas(PDO $pdo, int $gradeId, array $antes, array $depois): void
    {
        $stmtObras = $pdo->prepare("SELECT id FROM obras WHERE grade_id = ?");
        $stmtObras->execute([$gradeId]);
        $obraIds = $stmtObras->fetchAll(PDO::FETCH_COLUMN);
        if (empty($obraIds))
        {
            return;
        }

        $cat = (string) ($antes['categoria'] ?? $depois['categoria'] ?? 'habitacao');
        $oldCod = trim((string) ($antes['codigo'] ?? ''));
        $oldNome = trim((string) ($antes['nome'] ?? ''));

        $stmtUpdCod = $pdo->prepare(
            "UPDATE producao_nos
             SET codigo = ?, codigo_composicao = ?, nome = ?, unidade = ?,
                 quantidade_total = ?, quantidade_revisada = ?, qtd_divisao = ?, qtd_por_apto_real = ?,
                 valor_orcado = ?, dados_extras_json = ?, updated_at = CURRENT_TIMESTAMP
             WHERE obra_id = ? AND categoria = ? AND codigo = ?"
        );
        $stmtUpdNome = $pdo->prepare(
            "UPDATE producao_nos
             SET codigo = ?, codigo_composicao = ?, nome = ?, unidade = ?,
                 quantidade_total = ?, quantidade_revisada = ?, qtd_divisao = ?, qtd_por_apto_real = ?,
                 valor_orcado = ?, dados_extras_json = ?, updated_at = CURRENT_TIMESTAMP
             WHERE obra_id = ? AND categoria = ? AND nome = ?"
        );

        foreach ($obraIds as $oidRaw)
        {
            $oid = (int) $oidRaw;
            $baseParams = [
                trim((string) ($depois['codigo'] ?? '')),
                trim((string) ($depois['codigo_composicao'] ?? '')),
                trim((string) ($depois['nome'] ?? '')),
                strtoupper(trim((string) ($depois['unidade'] ?? ''))),
                (float) ($depois['quantidade_total'] ?? 0),
                $depois['quantidade_revisada'] ?? null,
                max(0.0001, (float) ($depois['qtd_divisao'] ?? 1)),
                $depois['qtd_por_apto_real'] ?? null,
                (float) ($depois['valor_orcado'] ?? 0),
                $depois['dados_extras_json'] ?? null
            ];

            if ($oldCod !== '')
            {
                $stmtUpdCod->execute(array_merge($baseParams, [$oid, $cat, $oldCod]));
                if ($stmtUpdCod->rowCount() > 0)
                {
                    continue;
                }
            }
            if ($oldNome !== '')
            {
                $stmtUpdNome->execute(array_merge($baseParams, [$oid, $cat, $oldNome]));
            }
        }
    }

    /**
     * Ordena itens em pré-ordem hierárquica calculando nivel, is_parent e qtd_por_apto_prev.
     */
    private function buildPreOrderItems(array $rows): array
    {
        $children = [];
        $parentSet = [];
        foreach ($rows as $r)
        {
            $pid = ($r['parent_id'] !== null && (int) $r['parent_id'] > 0) ? (int) $r['parent_id'] : 0;
            $children[$pid][] = $r;
            if ($pid > 0)
            {
                $parentSet[$pid] = true;
            }
        }

        $result = [];
        $walk = function(int $pid, int $nivel) use (&$walk, &$result, $children, $parentSet)
        {
            foreach ($children[$pid] ?? [] as $r)
            {
                $id = (int) $r['id'];
                $isParent = isset($parentSet[$id]);
                $qtd = (float) ($r['quantidade_total'] ?? 0);
                $div = max(0.0001, (float) ($r['qtd_divisao'] ?? 1));
                $prev = round($qtd / $div, 4);
                $real = ($r['qtd_por_apto_real'] !== null && $r['qtd_por_apto_real'] !== '') ? (float) $r['qtd_por_apto_real'] : $prev;

                $r['nivel'] = $nivel;
                $r['is_parent'] = $isParent;
                $r['qtd_por_apto_prev'] = $prev;
                $r['qtd_por_apto_real'] = $real;
                $extras = (!empty($r['dados_extras_json'])) ? json_decode((string) $r['dados_extras_json'], true) : [];
                $r['dados_extras'] = is_array($extras) ? $extras : [];
                $result[] = $r;

                if ($isParent)
                {
                    $walk($id, $nivel + 1);
                }
            }
        };

        $walk(0, 0);
        return $result;
    }

    private function decodeBlocos(?string $raw): array
    {
        if ($raw)
        {
            $d = json_decode($raw, true);
            if (is_array($d) && !empty($d))
            {
                return array_values(array_filter(array_map('strval', $d)));
            }
        }
        return ['BL 1'];
    }

    private function decodeColunasConfig(?string $raw)
    {
        if ($raw)
        {
            $d = json_decode($raw, true);
            if (is_array($d))
            {
                return $d;
            }
        }
        return null;
    }

    private function normalizeBlocos($input): array
    {
        if (is_string($input))
        {
            $input = explode(',', $input);
        }
        $out = [];
        if (is_array($input))
        {
            foreach ($input as $b)
            {
                $clean = strtoupper(trim((string) $b));
                if ($clean !== '' && !in_array($clean, $out, true))
                {
                    $out[] = substr($clean, 0, 20);
                }
            }
        }
        return empty($out) ? ['BL 1'] : $out;
    }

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
