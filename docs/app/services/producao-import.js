/**
 * ProducaoImportService — Leitura inteligente de planilhas de medição (.xlsx, .xls, .csv)
 * com detecção automática de colunas, reconstrução de hierarquia WBS (ou por Frente),
 * proteção contra dupla contagem em linhas de subtotal e geração de planilha modelo.
 */
class ProducaoImportService
{
    /**
     * Normaliza textos para comparação flexível (sem acentos, minúsculo e espaços colapsados).
     */
    static normalize(str)
    {
        return String(str === null || str === undefined ? '' : str)
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9%]+/g, ' ')
            .trim();
    }

    /**
     * Infere a categoria ('habitacao' ou 'infra') a partir do nome da aba ou valor da célula.
     */
    static inferCategoria(texto, fallback = null)
    {
        let norm = ProducaoImportService.normalize(texto);
        if (!norm)
        {
            return fallback;
        }
        if (norm.indexOf('habit') !== -1 || norm === 'hab' || norm.indexOf('torre') !== -1 || norm.indexOf('bloco') !== -1 || norm.indexOf('resid') !== -1)
        {
            return 'habitacao';
        }
        if (norm.indexOf('infra') !== -1 || norm === 'inf' || norm.indexOf('terraplen') !== -1 || norm.indexOf('drenag') !== -1 || norm.indexOf('pavim') !== -1 || norm.indexOf('extern') !== -1)
        {
            return 'infra';
        }
        return fallback;
    }

    /**
     * Converte número monetário/percentual de células Excel ou texto brasileiro para float.
     */
    static parseNumeric(val)
    {
        if (val === null || val === undefined || val === '')
        {
            return 0;
        }
        if (typeof val === 'number')
        {
            return isNaN(val) ? 0 : Math.max(0, Math.round(val * 100) / 100);
        }
        let clean = String(val).replace(/R\$/gi, '').replace(/%/g, '').replace(/\s+/g, '').trim();
        if (!clean || clean === '-' || clean === '—')
        {
            return 0;
        }
        if (clean.indexOf(',') !== -1 && clean.indexOf('.') !== -1)
        {
            // Se a vírgula vem depois do ponto, formato pt-BR (1.234,56)
            if (clean.lastIndexOf(',') > clean.lastIndexOf('.'))
            {
                clean = clean.replace(/\./g, '').replace(',', '.');
            }
            else
            {
                clean = clean.replace(/,/g, '');
            }
        }
        else if (clean.indexOf(',') !== -1)
        {
            clean = clean.replace(',', '.');
        }
        let num = parseFloat(clean);
        return isNaN(num) ? 0 : Math.max(0, Math.round(num * 100) / 100);
    }

    /**
     * Converte percentual de célula Excel (0.45 ou "45,0%" ou 45) para escala 0..999.
     */
    static parsePercent(val)
    {
        if (val === null || val === undefined || val === '')
        {
            return 0;
        }
        if (typeof val === 'number')
        {
            if (isNaN(val)) { return 0; }
            let pct = (val > 0 && val <= 1) ? (val * 100) : val;
            return Math.max(0, Math.min(999.99, Math.round(pct * 100) / 100));
        }
        let num = ProducaoImportService.parseNumeric(val);
        return Math.max(0, Math.min(999.99, num));
    }

    /**
     * Mapeia o índice das colunas conhecidas a partir de uma linha de cabeçalho.
     */
    static mapHeaders(headerRow)
    {
        let map = {};
        let matchers = [
            { key: 'aba',         patterns: ['aba', 'categoria', 'arvore', 'origem'] },
            { key: 'frente',      patterns: ['frente', 'grupo', 'disciplina', 'macro'] },
            { key: 'composicao',  patterns: ['composicao', 'cod composicao', 'codigo composicao', 'insumo', 'cod comp'] },
            { key: 'codigo',      patterns: ['codigo wbs', 'wbs', 'eap', 'item', 'codigo', 'cod'] },
            { key: 'nome',        patterns: ['descricao', 'nome', 'tarefa', 'atividade', 'servico', 'discriminacao', 'etapa', 'titulo'] },
            { key: 'unidade',     patterns: ['unidade', 'unid', 'und', 'un'] },
            { key: 'medido',      patterns: ['medido ate a data', 'medido acumulado', 'valor medido', 'producao acumulada', 'medido acum', 'acumulado', 'medido', 'realizado'] },
            { key: 'orcado',      patterns: ['valor orcado', 'orcado atualizado', 'valor atualizado', 'total orcado', 'orcamento', 'orcado', 'previsto', 'valor previsto'] },
            { key: 'mes',         patterns: ['producao no mes', 'producao mes', 'medido no mes', 'medido mes', 'valor mes', 'no mes', 'mensal'] },
            { key: 'progresso',   patterns: ['% do orcamento', '% avanco', 'avanco %', 'avanco', 'progresso', 'percentual', '%'] },
            { key: 'status',      patterns: ['status', 'situacao'] },
            { key: 'observacoes', patterns: ['observacoes', 'observacao', 'obs', 'notas', 'comentarios'] }
        ];

        for (let colIdx = 0; colIdx < headerRow.length; colIdx++)
        {
            let h = ProducaoImportService.normalize(headerRow[colIdx]);
            if (!h)
            {
                continue;
            }
            for (let m = 0; m < matchers.length; m++)
            {
                let matcher = matchers[m];
                if (map[matcher.key] !== undefined)
                {
                    continue;
                }
                let matched = matcher.patterns.some(function(p)
                {
                    return h === p || (p.length >= 4 && h.indexOf(p) !== -1);
                });
                if (matched)
                {
                    map[matcher.key] = colIdx;
                    break;
                }
            }
        }

        return map;
    }

    /**
     * Localiza a linha de cabeçalho nas primeiras 15 linhas de uma matriz de células.
     */
    static detectHeaderRow(rows)
    {
        let limit = Math.min(rows.length, 15);
        let bestIdx = -1;
        let bestScore = 0;
        let bestMap = {};

        for (let i = 0; i < limit; i++)
        {
            let row = rows[i];
            if (!Array.isArray(row) || row.length < 2)
            {
                continue;
            }
            let map = ProducaoImportService.mapHeaders(row);
            let score = Object.keys(map).length;
            if (map.nome !== undefined && (map.codigo !== undefined || map.orcado !== undefined || map.medido !== undefined))
            {
                if (score > bestScore)
                {
                    bestScore = score;
                    bestIdx = i;
                    bestMap = map;
                }
            }
        }

        return { headerIndex: bestIdx, map: bestMap };
    }

    /**
     * Parseia conteúdo CSV respeitando aspas e detectando delimitador (;, , ou tab).
     */
    static parseCsvText(text)
    {
        let clean = String(text || '').replace(/^\uFEFF/, '');
        let lines = clean.split(/\r?\n/).filter(function(l) { return l.trim() !== ''; });
        if (!lines.length)
        {
            return [];
        }

        // Detecta delimitador dominante nas 5 primeiras linhas
        let sample = lines.slice(0, 5).join('\n');
        let semiCount = (sample.match(/;/g) || []).length;
        let commaCount = (sample.match(/,/g) || []).length;
        let tabCount = (sample.match(/\t/g) || []).length;
        let sep = ';';
        if (tabCount > semiCount && tabCount > commaCount) { sep = '\t'; }
        else if (commaCount > semiCount) { sep = ','; }

        let rows = [];
        for (let i = 0; i < lines.length; i++)
        {
            let line = lines[i];
            let cells = [];
            let current = '';
            let inQuotes = false;

            for (let c = 0; c < line.length; c++)
            {
                let ch = line[c];
                if (ch === '"')
                {
                    if (inQuotes && line[c + 1] === '"')
                    {
                        current += '"';
                        c++;
                    }
                    else
                    {
                        inQuotes = !inQuotes;
                    }
                }
                else if (ch === sep && !inQuotes)
                {
                    cells.push(current.trim());
                    current = '';
                }
                else
                {
                    current += ch;
                }
            }
            cells.push(current.trim());
            rows.push(cells);
        }
        return rows;
    }

    /**
     * Lê um arquivo .xlsx, .xls ou .csv e transforma em estrutura hierárquica pronta para POST /producao/importar.
     */
    static async parseFile(file, opts = {})
    {
        if (!file)
        {
            throw new Error('Selecione um arquivo .xlsx, .xls ou .csv.');
        }

        let categoriaPadrao = opts.categoriaPadrao === 'infra' ? 'infra' : 'habitacao';
        let competencia = String(opts.competencia || AppApi.todayIso().substring(0, 7)).trim();
        let fileName = String(file.name || '').toLowerCase();
        let isCsv = fileName.endsWith('.csv') || fileName.endsWith('.txt');

        let sheets = [];

        if (isCsv)
        {
            let text = await new Promise(function(resolve, reject)
            {
                let reader = new FileReader();
                reader.onload = function(e) { resolve(e.target.result || ''); };
                reader.onerror = function() { reject(new Error('Não foi possível ler o arquivo CSV.')); };
                reader.readAsText(file, 'UTF-8');
            });
            sheets.push({
                sheetName: file.name.replace(/\.[^.]+$/, ''),
                rows: ProducaoImportService.parseCsvText(text)
            });
        }
        else
        {
            if (typeof XLSX === 'undefined')
            {
                throw new Error('Biblioteca de leitura Excel (SheetJS) não carregada. Verifique sua conexão ou utilize formato CSV.');
            }
            let buffer = await new Promise(function(resolve, reject)
            {
                let reader = new FileReader();
                reader.onload = function(e) { resolve(e.target.result); };
                reader.onerror = function() { reject(new Error('Não foi possível ler o arquivo Excel.')); };
                reader.readAsArrayBuffer(file);
            });

            let workbook = XLSX.read(buffer, { type: 'array' });
            workbook.SheetNames.forEach(function(name)
            {
                let ws = workbook.Sheets[name];
                let matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
                sheets.push({ sheetName: name, rows: matrix });
            });
        }

        let rawRows = [];
        let abasDetectadas = [];
        let avisos = [];

        // Verifica se o arquivo Excel possui abas explicitamente nomeadas (Habitação / Infra)
        let temAbaNomeada = sheets.some(function(s)
        {
            return ProducaoImportService.inferCategoria(s.sheetName, null) !== null;
        });

        sheets.forEach(function(sheet)
        {
            let catAba = ProducaoImportService.inferCategoria(sheet.sheetName, null);
            if (sheets.length > 1 && temAbaNomeada && catAba === null)
            {
                avisos.push('Aba "' + sheet.sheetName + '" ignorada (não identificada como Habitação ou Infra).');
                return;
            }

            let detected = ProducaoImportService.detectHeaderRow(sheet.rows);
            if (detected.headerIndex < 0)
            {
                avisos.push('Aba "' + sheet.sheetName + '" sem cabeçalho de tarefas reconhecido.');
                return;
            }

            let map = detected.map;
            let countAba = 0;

            for (let r = detected.headerIndex + 1; r < sheet.rows.length; r++)
            {
                let row = sheet.rows[r];
                if (!Array.isArray(row))
                {
                    continue;
                }

                let nome = String(row[map.nome] !== undefined ? row[map.nome] : '').trim();
                let codigo = map.codigo !== undefined ? String(row[map.codigo] !== undefined ? row[map.codigo] : '').trim() : '';
                if (!nome)
                {
                    continue;
                }

                // Ignora linhas de rodapé/total geral
                let normNome = ProducaoImportService.normalize(nome);
                if (
                    normNome === 'total' ||
                    normNome === 'total geral' ||
                    normNome === 'subtotal' ||
                    normNome.startsWith('total geral ') ||
                    normNome.startsWith('total da ') ||
                    normNome.startsWith('fonte ')
                )
                {
                    continue;
                }

                let catCelula = map.aba !== undefined ? ProducaoImportService.inferCategoria(row[map.aba], null) : null;
                let categoria = catCelula || catAba || categoriaPadrao;

                let frenteTexto = map.frente !== undefined ? String(row[map.frente] !== undefined ? row[map.frente] : '').trim() : '';
                let composicao = map.composicao !== undefined ? String(row[map.composicao] !== undefined ? row[map.composicao] : '').trim() : '';
                let unidade = map.unidade !== undefined ? String(row[map.unidade] !== undefined ? row[map.unidade] : '').trim().toUpperCase() : '';
                let orcado = map.orcado !== undefined ? ProducaoImportService.parseNumeric(row[map.orcado]) : 0;
                let medido = map.medido !== undefined ? ProducaoImportService.parseNumeric(row[map.medido]) : 0;
                let mes = map.mes !== undefined ? ProducaoImportService.parseNumeric(row[map.mes]) : 0;
                let progManual = map.progresso !== undefined ? ProducaoImportService.parsePercent(row[map.progresso]) : 0;
                let statusRaw = map.status !== undefined ? ProducaoImportService.normalize(row[map.status]) : '';
                let observacoes = map.observacoes !== undefined ? String(row[map.observacoes] !== undefined ? row[map.observacoes] : '').trim() : '';

                let status = '';
                if (statusRaw.indexOf('atras') !== -1) { status = 'atrasado'; }
                else if (statusRaw.indexOf('concl') !== -1) { status = 'concluido'; }
                else if (statusRaw.indexOf('andam') !== -1) { status = 'em_andamento'; }
                else if (statusRaw.indexOf('nao') !== -1) { status = 'nao_iniciado'; }

                rawRows.push({
                    categoria: categoria,
                    frenteTexto: frenteTexto,
                    codigo: codigo.replace(/\.+$/, ''),
                    codigo_composicao: composicao,
                    nome: nome,
                    unidade: unidade.substring(0, 20),
                    valor_orcado: orcado,
                    valor_medido_acumulado: medido,
                    valor_medido_mes: mes,
                    progresso: progManual,
                    status: status,
                    competencia: competencia,
                    observacoes: observacoes
                });
                countAba++;
            }

            if (countAba > 0)
            {
                abasDetectadas.push({
                    nome: sheet.sheetName,
                    categoria: catAba || categoriaPadrao,
                    linhas: countAba
                });
            }
        });

        if (!rawRows.length)
        {
            throw new Error('Nenhuma tarefa válida encontrada. Verifique se a planilha possui colunas como "Item/Código", "Descrição", "Orçado" e "Medido".');
        }

        // Reconstrói hierarquia (por código WBS ou por coluna "Frente" em planilhas planas)
        let built = ProducaoImportService.buildHierarchy(rawRows, competencia);
        built.abasDetectadas = abasDetectadas;
        built.avisos = avisos;
        return built;
    }

    /**
     * Constrói lista ordenada (pais antes dos filhos) com temp_key e parent_key
     * e calcula prévia físico-financeira sem dupla contagem.
     */
    static buildHierarchy(rawRows, competencia)
    {
        let itens = [];
        let keyIndex = {};
        let synthesizedFrentes = {};

        // Verifica se a planilha plana informa a coluna "Frente" sem linhas pai explícitas
        let usaColunaFrente = rawRows.some(function(r) { return r.frenteTexto !== ''; });

        // Primeiro registra frentes sintetizadas quando houver coluna "Frente"
        if (usaColunaFrente)
        {
            rawRows.forEach(function(r)
            {
                if (!r.frenteTexto)
                {
                    return;
                }
                let normF = ProducaoImportService.normalize(r.frenteTexto);
                let fKey = r.categoria + '::frente::' + normF;
                if (!synthesizedFrentes[fKey])
                {
                    // Separa código e nome se vier no padrão "HAB-01 - Bloco A" ou "01 · FUNDAÇÃO"
                    let fCode = '';
                    let fName = r.frenteTexto;
                    let match = r.frenteTexto.match(/^([A-Za-z0-9._-]+)\s*[-–·:]\s*(.+)$/);
                    if (match)
                    {
                        fCode = match[1].trim();
                        fName = match[2].trim();
                    }
                    synthesizedFrentes[fKey] = true;
                    keyIndex[fKey] = true;
                    if (fCode)
                    {
                        keyIndex[r.categoria + '::code::' + fCode.toUpperCase()] = fKey;
                    }
                    itens.push({
                        temp_key: fKey,
                        parent_key: null,
                        categoria: r.categoria,
                        codigo: fCode,
                        codigo_composicao: '',
                        nome: fName,
                        unidade: '',
                        valor_orcado: 0,
                        valor_medido_acumulado: 0,
                        valor_medido_mes: 0,
                        progresso: 0,
                        status: '',
                        competencia: competencia,
                        ordem: itens.length + 1,
                        observacoes: ''
                    });
                }
            });
        }

        // Indexa códigos WBS existentes por categoria para resolução de ancestrais
        let codeToKey = {};
        rawRows.forEach(function(r, idx)
        {
            let tKey = r.categoria + '::row::' + idx;
            r._tempKey = tKey;
            if (r.codigo)
            {
                let codeNorm = r.codigo.toUpperCase();
                if (!codeToKey[r.categoria + '::' + codeNorm])
                {
                    codeToKey[r.categoria + '::' + codeNorm] = tKey;
                }
            }
        });

        // Resolve parent_key de cada linha (tenta ancestral WBS mais próximo ou frente sintetizada)
        rawRows.forEach(function(r)
        {
            let parentKey = null;
            if (r.codigo && r.codigo.indexOf('.') !== -1)
            {
                let parts = r.codigo.split('.');
                while (parts.length > 1)
                {
                    parts.pop();
                    let candCode = parts.join('.').toUpperCase();
                    let candKey = codeToKey[r.categoria + '::' + candCode];
                    if (candKey && candKey !== r._tempKey)
                    {
                        parentKey = candKey;
                        break;
                    }
                }
            }

            if (!parentKey && usaColunaFrente && r.frenteTexto)
            {
                let fKey = r.categoria + '::frente::' + ProducaoImportService.normalize(r.frenteTexto);
                if (synthesizedFrentes[fKey])
                {
                    parentKey = fKey;
                }
            }

            itens.push({
                temp_key: r._tempKey,
                parent_key: parentKey,
                categoria: r.categoria,
                codigo: r.codigo,
                codigo_composicao: r.codigo_composicao,
                nome: r.nome,
                unidade: r.unidade,
                valor_orcado: r.valor_orcado,
                valor_medido_acumulado: r.valor_medido_acumulado,
                valor_medido_mes: r.valor_medido_mes,
                progresso: r.progresso,
                status: r.status,
                competencia: r.competencia || competencia,
                ordem: itens.length + 1,
                observacoes: r.observacoes
            });
        });

        // Ordenação topológica segura (garante que todo pai seja inserido antes de seus filhos)
        let ordered = [];
        let visited = {};
        let byKey = {};
        itens.forEach(function(it) { byKey[it.temp_key] = it; });

        let visit = function(it, depth)
        {
            if (visited[it.temp_key] || depth > 30)
            {
                return;
            }
            if (it.parent_key && byKey[it.parent_key] && !visited[it.parent_key])
            {
                visit(byKey[it.parent_key], depth + 1);
            }
            visited[it.temp_key] = true;
            ordered.push(it);
        };
        itens.forEach(function(it) { visit(it, 0); });

        // Identifica nós pai para evitar dupla contagem no resumo de pré-visualização
        let parentSet = {};
        ordered.forEach(function(it)
        {
            if (it.parent_key)
            {
                parentSet[it.parent_key] = true;
            }
        });

        let categoriasSet = {};
        let resumo = {
            totalItens: ordered.length,
            frentes: 0,
            folhas: 0,
            orcado: 0,
            medido: 0,
            mes: 0,
            percentual: 0,
            porCategoria: {
                habitacao: { folhas: 0, orcado: 0, medido: 0, mes: 0 },
                infra: { folhas: 0, orcado: 0, medido: 0, mes: 0 }
            }
        };

        ordered.forEach(function(it, idx)
        {
            it.ordem = idx + 1;
            it._isParent = !!parentSet[it.temp_key];
            categoriasSet[it.categoria] = true;

            if (!it.parent_key)
            {
                resumo.frentes++;
            }

            if (it._isParent)
            {
                // Zera valores do pai para garantir consolidação única pelas atividades finais
                it.valor_orcado = 0;
                it.valor_medido_acumulado = 0;
                it.valor_medido_mes = 0;
            }
            else
            {
                resumo.folhas++;
                resumo.orcado += Number(it.valor_orcado || 0);
                resumo.medido += Number(it.valor_medido_acumulado || 0);
                resumo.mes += Number(it.valor_medido_mes || 0);

                if (resumo.porCategoria[it.categoria])
                {
                    resumo.porCategoria[it.categoria].folhas++;
                    resumo.porCategoria[it.categoria].orcado += Number(it.valor_orcado || 0);
                    resumo.porCategoria[it.categoria].medido += Number(it.valor_medido_acumulado || 0);
                    resumo.porCategoria[it.categoria].mes += Number(it.valor_medido_mes || 0);
                }
            }
        });

        resumo.percentual = resumo.orcado > 0 ? ((resumo.medido / resumo.orcado) * 100) : 0;

        return {
            itens: ordered,
            categorias: Object.keys(categoriasSet),
            resumo: resumo
        };
    }

    /**
     * Gera e baixa uma planilha modelo pronta para preenchimento (Excel .xlsx com abas Habitação e Infra, ou CSV fallback).
     */
    static downloadTemplate()
    {
        let headers = ['Item', 'Composição', 'Descrição', 'Unid.', 'Orçado', 'Medido até a data', 'Produção no mês', 'Observações'];

        let rowsHab = [
            ['01', '', 'FUNDAÇÃO TORRE / GARAGEM', '', 0, 0, 0, 'Grupo principal de fundação'],
            ['01.01', 'C.241', 'LOCAÇÃO DE OBRA (COM GABARITO)', 'M2', 48500.00, 48500.00, 0, 'Concluído'],
            ['01.02', 'C.108', 'ESTACAS HÉLICE CONTÍNUA', 'M', 1850000.00, 1850000.00, 0, 'Concluído'],
            ['02', '', 'TORRE RESIDENCIAL', '', 0, 0, 0, 'Estrutura e acabamentos da torre'],
            ['02.01', 'C.210', 'ESTRUTURA DE CONCRETO ARMADO', 'M3', 4200000.00, 2100000.00, 195000.00, 'Em execução'],
            ['02.02', 'C.315', 'ALVENARIA E REVESTIMENTOS', 'M2', 2650000.00, 397500.00, 42000.00, 'Pavimentos iniciais']
        ];

        let rowsInf = [
            ['09', '', 'TERRAPLENAGEM', '', 0, 0, 0, 'Movimentação de terra'],
            ['09.01', 'C.501', 'LIMPEZA, CORTE E ATERRO', 'M3', 340000.00, 340000.00, 0, 'Concluído'],
            ['09.02', 'C.504', 'COMPACTAÇÃO E REGULARIZAÇÃO', 'M2', 214269.10, 214269.10, 0, 'Concluído'],
            ['13', '', 'REDE DE ESGOTO', '', 0, 0, 0, 'Saneamento externo'],
            ['13.01', 'C.545', 'TUBULAÇÃO COLETORA E POÇOS DE VISITA', 'M', 310000.00, 259780.00, 18500.00, 'Trecho final']
        ];

        if (typeof XLSX !== 'undefined')
        {
            let wb = XLSX.utils.book_new();
            let wsHab = XLSX.utils.aoa_to_sheet([headers].concat(rowsHab));
            let wsInf = XLSX.utils.aoa_to_sheet([headers].concat(rowsInf));
            XLSX.utils.book_append_sheet(wb, wsHab, 'Habitação');
            XLSX.utils.book_append_sheet(wb, wsInf, 'Infra');
            XLSX.writeFile(wb, 'modelo-medicao-leanapp-controle.xlsx');
            return;
        }

        // Fallback CSV caso SheetJS não esteja disponível offline
        let csvHeaders = ['Aba'].concat(headers);
        let csvRows = rowsHab.map(function(r) { return ['Habitação'].concat(r); })
            .concat(rowsInf.map(function(r) { return ['Infra'].concat(r); }));
        AppApi.exportCsv('modelo-medicao-leanapp-controle.csv', csvHeaders, csvRows);
    }
}
