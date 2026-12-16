/**
 * ProducaoImportService — Leitura e exportação Excel (.xlsx/.xls) e CSV do módulo Produção.
 *
 * Recursos:
 *  - Exportação Excel (.xlsx) multi-aba (Resumo, Habitação, Infra) com seleção de qualquer pasta
 *    via File System Access API (AppApi.saveBlobToFolder).
 *  - Leitura inteligente de planilhas de medição com suporte a cabeçalhos de 1 ou 2 linhas
 *    (mesclados), exclusão automática de colunas de quantidade/preço unitário nos campos R$,
 *    reconstrução de hierarquia WBS/Frente e proteção contra dupla contagem em subtotais.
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
            .replace(/[^a-z0-9%$]+/g, ' ')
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
     * Verifica se um cabeçalho se refere a quantidade, preço unitário ou percentual
     * (para nunca confundir Qtde Medida com Valor Medido em R$).
     */
    static isQuantityOrUnitHeader(normHeader)
    {
        if (!normHeader)
        {
            return false;
        }
        let tokens = normHeader.split(' ');
        let qtyWords = ['qtd', 'qtde', 'quant', 'quantidade', 'qte', 'peso', 'unitario', 'unit', 'p.u', 'pu'];
        for (let i = 0; i < qtyWords.length; i++)
        {
            let w = qtyWords[i];
            if (tokens.indexOf(w) !== -1 || normHeader.indexOf('preco unit') !== -1 || normHeader.indexOf('vlr unit') !== -1 || normHeader.indexOf('valor unit') !== -1 || normHeader.indexOf('custo unit') !== -1)
            {
                return true;
            }
        }
        return false;
    }

    /**
     * Monta rótulos combinados de cabeçalho considerando eventual linha de grupo acima (células mescladas).
     */
    static buildCombinedHeaders(headerRow, groupRow = null)
    {
        let maxLen = headerRow.length;
        if (Array.isArray(groupRow) && groupRow.length > maxLen)
        {
            maxLen = groupRow.length;
        }

        // Propaga rótulos de células mescladas na linha de grupo (somente se ela tiver poucos blocos curtos)
        let expandedGroup = [];
        if (Array.isArray(groupRow))
        {
            let nonEmpty = groupRow.filter(function(c) { return String(c || '').trim() !== ''; });
            let pareceLinhaGrupo = nonEmpty.length > 0 && nonEmpty.length <= Math.max(6, Math.floor(maxLen * 0.75));
            if (pareceLinhaGrupo)
            {
                let lastGroup = '';
                for (let i = 0; i < maxLen; i++)
                {
                    let txt = String(groupRow[i] !== undefined ? groupRow[i] : '').trim();
                    if (txt && txt.length <= 45)
                    {
                        lastGroup = txt;
                    }
                    expandedGroup[i] = lastGroup;
                }
            }
        }

        let labels = [];
        for (let col = 0; col < maxLen; col++)
        {
            let raw = String(headerRow[col] !== undefined ? headerRow[col] : '').trim();
            let grp = expandedGroup[col] ? String(expandedGroup[col]).trim() : '';
            let combined = raw;
            if (grp && ProducaoImportService.normalize(raw) !== ProducaoImportService.normalize(grp))
            {
                // Junta grupo + subcabeçalho quando o subcabeçalho for genérico (ex.: "Valor", "R$", "Acumulado", "Qtde")
                let normRaw = ProducaoImportService.normalize(raw);
                if (!raw || normRaw.length <= 24)
                {
                    combined = (grp + ' ' + raw).trim();
                }
            }
            labels.push({
                index: col,
                raw: raw || grp || ('Coluna ' + (col + 1)),
                combined: combined || raw || grp || '',
                norm: ProducaoImportService.normalize(combined || raw || grp || ''),
                normRaw: ProducaoImportService.normalize(raw)
            });
        }

        return labels;
    }

    /**
     * Mapeia o índice das colunas conhecidas usando pontuação de especificidade
     * e blindando campos monetários (R$) contra colunas de quantidade/unitário/%.
     */
    static mapHeaders(headerRow, groupRow = null)
    {
        let labels = ProducaoImportService.buildCombinedHeaders(headerRow, groupRow);
        let map = {};
        let usedCols = {};

        let pickBest = function(scoreFn)
        {
            let bestCol = -1;
            let bestScore = 0;
            for (let i = 0; i < labels.length; i++)
            {
                if (usedCols[i])
                {
                    continue;
                }
                let score = scoreFn(labels[i]);
                if (score > bestScore)
                {
                    bestScore = score;
                    bestCol = i;
                }
            }
            if (bestCol >= 0)
            {
                usedCols[bestCol] = true;
                return bestCol;
            }
            return undefined;
        };

        // 1. Colunas textuais estruturais
        map.aba = pickBest(function(l)
        {
            let h = l.normRaw || l.norm;
            if (h === 'aba' || h === 'categoria' || h === 'origem' || h === 'arvore') { return 100; }
            return 0;
        });

        map.composicao = pickBest(function(l)
        {
            let h = l.normRaw || l.norm;
            if (h === 'composicao' || h === 'comp' || h === 'codigo composicao' || h === 'cod composicao' || h === 'cod comp') { return 100; }
            if (h.indexOf('composicao') !== -1 || h.indexOf('insumo') !== -1) { return 80; }
            return 0;
        });

        map.codigo = pickBest(function(l)
        {
            let h = l.normRaw || l.norm;
            if (h === 'item' || h === 'codigo wbs' || h === 'wbs' || h === 'eap' || h === 'codigo' || h === 'cod') { return 100; }
            if (h.indexOf('codigo') !== -1 && h.indexOf('compos') === -1) { return 70; }
            return 0;
        });

        map.nome = pickBest(function(l)
        {
            let h = l.normRaw || l.norm;
            if (h === 'descricao' || h === 'nome' || h === 'discriminacao' || h === 'servico' || h === 'tarefa' || h === 'atividade') { return 100; }
            if (h.indexOf('descricao') !== -1 || h.indexOf('discrimin') !== -1 || h.indexOf('servico') !== -1 || h.indexOf('etapa') !== -1) { return 80; }
            return 0;
        });

        map.frente = pickBest(function(l)
        {
            let h = l.normRaw || l.norm;
            if (h === 'frente' || h === 'grupo' || h === 'disciplina') { return 100; }
            return 0;
        });

        map.unidade = pickBest(function(l)
        {
            let h = l.normRaw || l.norm;
            if (h === 'unid' || h === 'unidade' || h === 'un' || h === 'und') { return 100; }
            return 0;
        });

        // Colunas físico-quantitativas da grade (QUANT. TOTAL INICIAL / REVISADA, QTDE PARA DIVISÃO, REAL)
        map.quantidade_revisada = pickBest(function(l)
        {
            let h = l.norm;
            if ((h.indexOf('quant') !== -1 || h.indexOf('qtd') !== -1) && h.indexOf('revisad') !== -1) { return 110; }
            return 0;
        });

        map.quantidade_total = pickBest(function(l)
        {
            let h = l.norm;
            if (h.indexOf('revisad') !== -1) { return 0; }
            if (h === 'quant total inicial' || h === 'quant total' || h === 'qtd total' || h === 'qtde total' || h === 'quantidade total' || h === 'quant orc' || h === 'qtd orcada') { return 100; }
            if ((h.indexOf('quant') !== -1 || h.indexOf('qtd') !== -1) && (h.indexOf('total') !== -1 || h.indexOf('inicial') !== -1)) { return 90; }
            return 0;
        });

        map.qtd_divisao = pickBest(function(l)
        {
            let h = l.norm;
            if (h.indexOf('divisao') !== -1) { return 100; }
            return 0;
        });

        map.qtd_por_apto_real = pickBest(function(l)
        {
            let h = l.norm;
            if ((h.indexOf('apto') !== -1 && h.indexOf('real') !== -1) || l.normRaw === 'real') { return 100; }
            return 0;
        });

        // 2. Colunas monetárias (NUNCA casam com Qtde / Unitário / %)
        let hasMoneyHint = function(h)
        {
            return h.indexOf('r$') !== -1 || h.indexOf('valor') !== -1 || h.indexOf('vlr') !== -1 || h.indexOf('total') !== -1 || h.indexOf('custo') !== -1 || h.indexOf('preco') !== -1 || h.indexOf('producao') !== -1;
        };

        map.mes = pickBest(function(l)
        {
            let h = l.norm;
            if (!h || h.indexOf('%') !== -1 || ProducaoImportService.isQuantityOrUnitHeader(h)) { return 0; }
            if (h.indexOf('producao no mes') !== -1 || h.indexOf('producao mes') !== -1 || h.indexOf('valor mes') !== -1 || h.indexOf('medido no mes') !== -1 || h.indexOf('medido mes') !== -1) { return 100; }
            if ((h.indexOf('no mes') !== -1 || h.indexOf('mensal') !== -1 || h.indexOf('mes atual') !== -1) && (hasMoneyHint(h) || h.indexOf('medid') !== -1)) { return 85; }
            return 0;
        });

        map.medido = pickBest(function(l)
        {
            let h = l.norm;
            if (!h || h.indexOf('%') !== -1 || ProducaoImportService.isQuantityOrUnitHeader(h)) { return 0; }
            if (h.indexOf('saldo') !== -1 || h.indexOf('a medir') !== -1 || h.indexOf('mensal') !== -1 || h.indexOf('no mes') !== -1) { return 0; }
            if (h.indexOf('medido ate a data') !== -1 || h.indexOf('valor medido acumulado') !== -1 || h.indexOf('producao acumulada') !== -1) { return 110; }
            if ((h.indexOf('medido') !== -1 || h.indexOf('acumulad') !== -1 || h.indexOf('realizad') !== -1) && hasMoneyHint(h)) { return 95; }
            if (h === 'medido acumulado' || h === 'medido acum' || h === 'medido' || h === 'acumulado') { return 75; }
            if (h.indexOf('medido') !== -1) { return 65; }
            return 0;
        });

        map.orcado = pickBest(function(l)
        {
            let h = l.norm;
            if (!h || h.indexOf('%') !== -1 || ProducaoImportService.isQuantityOrUnitHeader(h)) { return 0; }
            if (h.indexOf('saldo') !== -1 || h.indexOf('medid') !== -1) { return 0; }
            if (h.indexOf('valor orcado') !== -1 || h.indexOf('orcado atualizado') !== -1 || h.indexOf('total orcado') !== -1 || h.indexOf('valor atualizado') !== -1) { return 110; }
            if (h === 'orcado' || h === 'orcamento' || h === 'preco total' || h === 'valor total' || h === 'custo total' || h === 'total atualizado') { return 100; }
            if (h.indexOf('orcad') !== -1 || h.indexOf('orcamento') !== -1 || h.indexOf('orc ') !== -1) { return 85; }
            if (h.indexOf('previsto') !== -1 && hasMoneyHint(h)) { return 75; }
            if (h === 'total' || h === 'vlr total') { return 65; }
            return 0;
        });

        map.progresso = pickBest(function(l)
        {
            let h = l.norm;
            if (!h) { return 0; }
            if (h.indexOf('% do orcamento') !== -1 || h.indexOf('% avanco') !== -1 || h.indexOf('% medido') !== -1 || h === 'avanco %') { return 100; }
            if (h.indexOf('%') !== -1 || h === 'avanco' || h === 'progresso' || h === 'percentual') { return 80; }
            return 0;
        });

        map.status = pickBest(function(l)
        {
            let h = l.normRaw || l.norm;
            if (h === 'status' || h === 'situacao') { return 100; }
            return 0;
        });

        map.observacoes = pickBest(function(l)
        {
            let h = l.normRaw || l.norm;
            if (h === 'observacoes' || h === 'observacao' || h === 'obs' || h === 'notas' || h === 'comentarios') { return 100; }
            return 0;
        });

        return { map: map, labels: labels };
    }

    /**
     * Localiza a linha de cabeçalho nas primeiras 18 linhas de uma matriz de células.
     */
    static detectHeaderRow(rows)
    {
        let limit = Math.min(rows.length, 18);
        let bestIdx = -1;
        let bestScore = 0;
        let bestMap = {};
        let bestLabels = [];

        for (let i = 0; i < limit; i++)
        {
            let row = rows[i];
            if (!Array.isArray(row) || row.length < 2)
            {
                continue;
            }
            let prevRow = i > 0 ? rows[i - 1] : null;
            let mapped = ProducaoImportService.mapHeaders(row, prevRow);
            let map = mapped.map;
            let keys = Object.keys(map).filter(function(k) { return map[k] !== undefined; });
            let score = keys.length + (map.orcado !== undefined ? 2 : 0) + (map.medido !== undefined ? 2 : 0);

            if (map.nome !== undefined && (map.codigo !== undefined || map.orcado !== undefined || map.medido !== undefined))
            {
                if (score > bestScore)
                {
                    bestScore = score;
                    bestIdx = i;
                    bestMap = map;
                    bestLabels = mapped.labels;
                }
            }
        }

        return { headerIndex: bestIdx, map: bestMap, labels: bestLabels };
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
     * Aceita overrides de mapeamento por aba em opts.columnOverrides[sheetName] = { orcado, medido, mes }.
     */
    static async parseFile(file, opts = {})
    {
        if (!file)
        {
            throw new Error('Selecione um arquivo .xlsx, .xls ou .csv.');
        }

        let categoriaPadrao = opts.categoriaPadrao === 'infra' ? 'infra' : 'habitacao';
        let competencia = String(opts.competencia || AppApi.todayIso().substring(0, 7)).trim();
        let columnOverrides = opts.columnOverrides || {};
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

            let map = Object.assign({}, detected.map);
            let ov = columnOverrides[sheet.sheetName] || null;
            if (ov)
            {
                ['orcado', 'medido', 'mes'].forEach(function(field)
                {
                    if (ov[field] !== undefined)
                    {
                        map[field] = ov[field] === '' ? undefined : Number(ov[field]);
                    }
                });
            }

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
                let qtdTotal = map.quantidade_total !== undefined ? ProducaoImportService.parseNumeric(row[map.quantidade_total]) : 0;
                let qtdRevRaw = map.quantidade_revisada !== undefined ? ProducaoImportService.parseNumeric(row[map.quantidade_revisada]) : 0;
                let qtdRev = qtdRevRaw > 0 ? qtdRevRaw : null;
                let qtdDiv = map.qtd_divisao !== undefined ? ProducaoImportService.parseNumeric(row[map.qtd_divisao]) : 1;
                if (qtdDiv <= 0) { qtdDiv = 1; }
                let qtdReal = map.qtd_por_apto_real !== undefined && String(row[map.qtd_por_apto_real] || '').trim() !== ''
                    ? ProducaoImportService.parseNumeric(row[map.qtd_por_apto_real])
                    : (qtdTotal > 0 ? Math.round((qtdTotal / qtdDiv) * 10000) / 10000 : 0);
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
                    quantidade_total: qtdTotal,
                    quantidade_revisada: qtdRev,
                    qtd_divisao: qtdDiv,
                    qtd_por_apto_real: qtdReal,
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
                    linhas: countAba,
                    map: map,
                    headers: detected.labels
                });
            }
        });

        if (!rawRows.length)
        {
            throw new Error('Nenhuma tarefa válida encontrada. Verifique se a planilha possui colunas como "Item/Código", "Descrição", "Orçado" e "Medido".');
        }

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
        let synthesizedFrentes = {};
        let usaColunaFrente = rawRows.some(function(r) { return r.frenteTexto !== ''; });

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
                    let fCode = '';
                    let fName = r.frenteTexto;
                    let match = r.frenteTexto.match(/^([A-Za-z0-9._-]+)\s*[-–·:]\s*(.+)$/);
                    if (match)
                    {
                        fCode = match[1].trim();
                        fName = match[2].trim();
                    }
                    synthesizedFrentes[fKey] = true;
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
                quantidade_total: r.quantidade_total || 0,
                quantidade_revisada: r.quantidade_revisada !== undefined ? r.quantidade_revisada : null,
                qtd_divisao: r.qtd_divisao || 1,
                qtd_por_apto_real: r.qtd_por_apto_real || 0,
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
     * Converte um Workbook SheetJS em Blob .xlsx e salva permitindo escolher qualquer pasta no computador.
     */
    static async saveWorkbookToFolder(wb, suggestedFilename)
    {
        let wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        let blob = new Blob([wbout], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
        return await AppApi.saveBlobToFolder(blob, suggestedFilename, [
            {
                description: 'Pasta de Trabalho do Excel (*.xlsx)',
                accept: {
                    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx']
                }
            }
        ]);
    }

    /**
     * Exporta o painel completo de Produção para Excel (.xlsx) multi-aba (Resumo, Habitação e Infra)
     * permitindo escolher qualquer pasta de destino.
     */
    static async exportExcel(opts = {})
    {
        if (typeof XLSX === 'undefined')
        {
            throw new Error('Biblioteca Excel (SheetJS) não carregada. Verifique sua conexão ou utilize exportação CSV.');
        }

        let obra = opts.obra || null;
        let obraNome = obra ? obra.nome : 'Obra';
        let baseCodigo = obra && obra.base_codigo ? obra.base_codigo : '';
        let competencia = opts.competencia || '';
        let escopoLabel = opts.escopoLabel || 'Consolidado';
        let ocultar = !!opts.ocultarValores;
        let resumo = opts.resumo || { orcado: 0, medido: 0, mes: 0, percentual: 0, frentes: 0, folhas: 0, concluidas: 0 };
        let frentes = Array.isArray(opts.frentes) ? opts.frentes : [];
        let linhasHab = Array.isArray(opts.linhasHabitacao) ? opts.linhasHabitacao : [];
        let linhasInf = Array.isArray(opts.linhasInfra) ? opts.linhasInfra : [];

        let moneyVal = function(n)
        {
            return ocultar ? '***' : Math.round(Number(n || 0) * 100) / 100;
        };

        let wb = XLSX.utils.book_new();

        // 1. Aba Resumo Executivo + Ranking de Frentes
        let resumoRows = [
            ['LEANAPP CONTROLE — PRODUÇÃO ACUMULADA'],
            ['Obra:', (baseCodigo ? '[' + baseCodigo + '] ' : '') + obraNome, '', 'Competência:', AppApi.formatCompetencia(competencia, true)],
            ['Escopo:', escopoLabel, '', 'Emitido em:', AppApi.formatDate(AppApi.todayIso())],
            [],
            ['INDICADORES CONSOLIDADOS', 'Valor'],
            ['Valor Medido Acumulado (R$)', moneyVal(resumo.medido)],
            ['Orçamento das Frentes (R$)', moneyVal(resumo.orcado)],
            ['Parcela do Orçamento Medida (%)', Math.round(Number(resumo.percentual || 0) * 10) / 10],
            ['Produção no Mês (R$)', moneyVal(resumo.mes)],
            ['Atividades Concluídas', String(resumo.concluidas) + ' / ' + String(resumo.folhas)],
            [],
            ['AVANÇO POR FRENTE'],
            ['Código', 'Aba', 'Frente', 'Atividades Finais', 'Orçado (R$)', 'Medido Acumulado (R$)', 'Produção no Mês (R$)', 'Saldo a Medir (R$)', '% do Orçado']
        ];

        frentes.forEach(function(f)
        {
            let saldo = Math.max(0, Number(f.orcado || 0) - Number(f.medido || 0));
            resumoRows.push([
                f.codigo || '',
                f.categoria === 'infra' ? 'Infra' : 'Habitação',
                f.nome || '',
                Number(f.folhas || 0),
                moneyVal(f.orcado),
                moneyVal(f.medido),
                moneyVal(f.mes),
                moneyVal(saldo),
                Math.round(Number(f.percentual || 0) * 10) / 10
            ]);
        });

        let wsResumo = XLSX.utils.aoa_to_sheet(resumoRows);
        wsResumo['!cols'] = [
            { wch: 16 }, { wch: 14 }, { wch: 46 }, { wch: 18 },
            { wch: 20 }, { wch: 22 }, { wch: 20 }, { wch: 20 }, { wch: 15 }
        ];
        XLSX.utils.book_append_sheet(wb, wsResumo, 'Resumo');

        // Helper para abas de detalhamento (Habitação / Infra)
        let appendDetailSheet = function(sheetTitle, rowsData)
        {
            let header = [
                'Item', 'Composição', 'Descrição', 'Frente', 'Tipo', 'Unid.',
                'Orçado (R$)', 'Medido até a data (R$)', 'Produção no mês (R$)',
                'Saldo a Medir (R$)', '% do Orçamento', 'Status', 'Competência', 'Observações'
            ];
            let aoa = [header];
            rowsData.forEach(function(item)
            {
                let saldo = Math.max(0, Number(item.orcado || 0) - Number(item.medido || 0));
                aoa.push([
                    item.codigo || '',
                    item.codigo_composicao || '',
                    item.nome || '',
                    item.frente || '',
                    item.isParent ? 'Grupo' : 'Tarefa',
                    item.unidade || '',
                    item.isParent ? '' : moneyVal(item.orcado),
                    item.isParent ? '' : moneyVal(item.medido),
                    item.isParent ? '' : moneyVal(item.mes),
                    item.isParent ? '' : moneyVal(saldo),
                    Math.round(Number(item.percentual || 0) * 10) / 10,
                    item.statusLabel || '',
                    AppApi.formatCompetencia(item.competencia || competencia),
                    item.observacoes || ''
                ]);
            });
            let ws = XLSX.utils.aoa_to_sheet(aoa);
            ws['!cols'] = [
                { wch: 14 }, { wch: 14 }, { wch: 48 }, { wch: 30 }, { wch: 10 }, { wch: 8 },
                { wch: 18 }, { wch: 20 }, { wch: 18 }, { wch: 18 }, { wch: 15 }, { wch: 16 }, { wch: 12 }, { wch: 30 }
            ];
            XLSX.utils.book_append_sheet(wb, ws, sheetTitle);
        };

        if (linhasHab.length)
        {
            appendDetailSheet('Habitação', linhasHab);
        }
        if (linhasInf.length)
        {
            appendDetailSheet('Infra', linhasInf);
        }

        let slugObra = obraNome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        let slugComp = competencia ? ('-' + competencia) : '';
        let filename = 'producao-' + (slugObra || 'obra') + '-' + (opts.categoria || 'todas') + slugComp + '.xlsx';

        return await ProducaoImportService.saveWorkbookToFolder(wb, filename);
    }

    /**
     * Gera e baixa uma planilha modelo pronta para preenchimento (Excel .xlsx com abas Habitação e Infra)
     * permitindo escolher qualquer pasta de destino.
     */
    static async downloadTemplate()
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
            wsHab['!cols'] = [{ wch: 10 }, { wch: 12 }, { wch: 36 }, { wch: 8 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 28 }];
            wsInf['!cols'] = [{ wch: 10 }, { wch: 12 }, { wch: 36 }, { wch: 8 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 28 }];
            XLSX.utils.book_append_sheet(wb, wsHab, 'Habitação');
            XLSX.utils.book_append_sheet(wb, wsInf, 'Infra');
            return await ProducaoImportService.saveWorkbookToFolder(wb, 'modelo-medicao-leanapp-controle.xlsx');
        }

        let csvHeaders = ['Aba'].concat(headers);
        let csvRows = rowsHab.map(function(r) { return ['Habitação'].concat(r); })
            .concat(rowsInf.map(function(r) { return ['Infra'].concat(r); }));
        return await AppApi.exportCsv('modelo-medicao-leanapp-controle.csv', csvHeaders, csvRows);
    }
}
