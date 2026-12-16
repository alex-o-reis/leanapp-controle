/**
 * AppDemoStore — Backend simulado em localStorage para demonstração estática (GitHub Pages).
 * Ativado somente quando window.KORE_STATIC_DEMO === true.
 */
class AppDemoStore
{
    static STORAGE_KEY = 'leanapp_controle_demo_db_v1';

    /**
     * Gera os nós iniciais físico-financeiros das árvores de Habitação e Infra para uma obra demo.
     */
    static buildDefaultProducaoNos(obraId, seqObj)
    {
        let items = [];
        let add = function(categoria, parentId, codigo, nome, status, progresso, ordem, observacoes, fin = {})
        {
            let id = seqObj.producao_nos++;
            items.push({
                id: id,
                obra_id: Number(obraId),
                categoria: categoria,
                parent_id: parentId,
                codigo: codigo,
                codigo_composicao: fin.comp || '',
                nome: nome,
                unidade: fin.un || '',
                status: status,
                progresso: progresso,
                valor_orcado: fin.orc || 0,
                valor_medido_acumulado: fin.med || 0,
                valor_medido_mes: fin.mes || 0,
                competencia: fin.competencia || '2026-11',
                ordem: ordem,
                observacoes: observacoes || ''
            });
            return id;
        };

        // Árvore de Habitação
        let blocoA = add('habitacao', null, 'HAB-01', 'Bloco A', 'em_andamento', 65, 1, 'Bloco residencial principal com 8 pavimentos.');
        add('habitacao', blocoA, 'HAB-01.1', 'Fundação e Infraestrutura do Bloco', 'concluido', 100, 1, 'Estacas e blocos de coroamento concluídos.', { comp: 'C.101', un: 'M3', orc: 1450000, med: 1450000, mes: 0 });
        let estA = add('habitacao', blocoA, 'HAB-01.2', 'Estrutura e Alvenaria', 'em_andamento', 70, 2, 'Execução dos pavimentos tipo em andamento.');
        add('habitacao', estA, 'HAB-01.2.1', '1º ao 4º Pavimento', 'concluido', 100, 1, 'Lajes e alvenaria finalizadas.', { comp: 'C.210', un: 'M2', orc: 2680000, med: 2680000, mes: 0 });
        add('habitacao', estA, 'HAB-01.2.2', '5º ao 8º Pavimento', 'em_andamento', 40, 2, 'Concretagem da laje do 6º pavimento em execução.', { comp: 'C.215', un: 'M2', orc: 2950000, med: 1180000, mes: 142500 });
        add('habitacao', blocoA, 'HAB-01.3', 'Instalações e Acabamentos', 'em_andamento', 25, 3, 'Prumadas hidráulicas e elétricas iniciadas.', { comp: 'C.340', un: 'M2', orc: 2100000, med: 525000, mes: 68400 });

        let blocoB = add('habitacao', null, 'HAB-02', 'Bloco B', 'em_andamento', 47, 2, 'Segundo bloco residencial do empreendimento.');
        add('habitacao', blocoB, 'HAB-02.1', 'Fundação', 'concluido', 100, 1, 'Fundação liberada para superestrutura.', { comp: 'C.102', un: 'M3', orc: 1220000, med: 1220000, mes: 0 });
        add('habitacao', blocoB, 'HAB-02.2', 'Estrutura', 'em_andamento', 40, 2, 'Pilares e vigas do 3º pavimento.', { comp: 'C.218', un: 'M2', orc: 3850000, med: 1540000, mes: 185000 });
        add('habitacao', blocoB, 'HAB-02.3', 'Acabamentos', 'nao_iniciado', 0, 3, 'Previsto após conclusão da alvenaria.', { comp: 'C.355', un: 'M2', orc: 1950000, med: 0, mes: 0 });

        let areasComuns = add('habitacao', null, 'HAB-03', 'Áreas Comuns', 'nao_iniciado', 0, 3, 'Edificações de apoio e convivência.');
        add('habitacao', areasComuns, 'HAB-03.1', 'Portaria e Guarita', 'nao_iniciado', 0, 1, '', { comp: 'C.401', un: 'VB', orc: 320000, med: 0, mes: 0 });
        add('habitacao', areasComuns, 'HAB-03.2', 'Salão de Festas e Lazer', 'nao_iniciado', 0, 2, '', { comp: 'C.412', un: 'M2', orc: 680000, med: 0, mes: 0 });

        // Árvore de Infra
        let terra = add('infra', null, 'INF-01', 'Terraplenagem', 'concluido', 100, 1, 'Movimentação de terra e platôs concluídos.');
        add('infra', terra, 'INF-01.1', 'Limpeza e Corte/Aterro', 'concluido', 100, 1, '', { comp: 'C.501', un: 'M3', orc: 340000, med: 340000, mes: 0 });
        add('infra', terra, 'INF-01.2', 'Compactação e Regularização', 'concluido', 100, 2, 'Ensaios de grau de compactação aprovados.', { comp: 'C.504', un: 'M2', orc: 214269.10, med: 214269.10, mes: 0 });

        let dren = add('infra', null, 'INF-02', 'Drenagem Pluvial', 'em_andamento', 75, 2, 'Rede principal de águas pluviais.');
        add('infra', dren, 'INF-02.1', 'Galerias e Tubulações', 'concluido', 100, 1, 'Assentamento concluído.', { comp: 'C.520', un: 'M', orc: 420000, med: 420000, mes: 0 });
        add('infra', dren, 'INF-02.2', 'Bocas de Lobo e Poços de Visita', 'em_andamento', 50, 2, 'Execução das caixas no trecho sul.', { comp: 'C.525', un: 'UN', orc: 185000, med: 92500, mes: 18500 });

        let san = add('infra', null, 'INF-03', 'Redes de Água e Esgoto', 'em_andamento', 45, 3, 'Saneamento interno e interligações.');
        add('infra', san, 'INF-03.1', 'Rede de Abastecimento de Água', 'em_andamento', 60, 1, '', { comp: 'C.540', un: 'M', orc: 290000, med: 174000, mes: 24600 });
        add('infra', san, 'INF-03.2', 'Rede Coletora de Esgoto', 'em_andamento', 30, 2, '', { comp: 'C.545', un: 'M', orc: 310000, med: 93000, mes: 15400 });

        let pav = add('infra', null, 'INF-04', 'Pavimentação e Vias', 'nao_iniciado', 0, 4, 'Aguardando conclusão das valas de saneamento.');
        add('infra', pav, 'INF-04.1', 'Guias, Sarjetas e Base', 'nao_iniciado', 0, 1, '', { comp: 'C.560', un: 'M', orc: 260000, med: 0, mes: 0 });
        add('infra', pav, 'INF-04.2', 'Capa Asfáltica / Intertravado', 'nao_iniciado', 0, 2, '', { comp: 'C.565', un: 'M2', orc: 410000, med: 0, mes: 0 });

        add('infra', null, 'INF-05', 'Energia e Iluminação Pública', 'nao_iniciado', 0, 5, 'Rede elétrica externa e postes de iluminação.', { comp: 'C.590', un: 'VB', orc: 380000, med: 0, mes: 0 });

        return items;
    }

    /**
     * Atualiza registros antigos do localStorage sem valores físico-financeiros para a versão atual.
     */
    static upgradeLegacyProducaoNos(list)
    {
        let defaults = {
            'HAB-01.1':   { comp: 'C.101', un: 'M3', orc: 1450000, med: 1450000, mes: 0 },
            'HAB-01.2.1': { comp: 'C.210', un: 'M2', orc: 2680000, med: 2680000, mes: 0 },
            'HAB-01.2.2': { comp: 'C.215', un: 'M2', orc: 2950000, med: 1180000, mes: 142500 },
            'HAB-01.3':   { comp: 'C.340', un: 'M2', orc: 2100000, med: 525000,  mes: 68400 },
            'HAB-02.1':   { comp: 'C.102', un: 'M3', orc: 1220000, med: 1220000, mes: 0 },
            'HAB-02.2':   { comp: 'C.218', un: 'M2', orc: 3850000, med: 1540000, mes: 185000 },
            'HAB-02.3':   { comp: 'C.355', un: 'M2', orc: 1950000, med: 0,       mes: 0 },
            'HAB-03.1':   { comp: 'C.401', un: 'VB', orc: 320000,  med: 0,       mes: 0 },
            'HAB-03.2':   { comp: 'C.412', un: 'M2', orc: 680000,  med: 0,       mes: 0 },
            'INF-01.1':   { comp: 'C.501', un: 'M3', orc: 340000,  med: 340000,  mes: 0 },
            'INF-01.2':   { comp: 'C.504', un: 'M2', orc: 214269.10, med: 214269.10, mes: 0 },
            'INF-02.1':   { comp: 'C.520', un: 'M',  orc: 420000,  med: 420000,  mes: 0 },
            'INF-02.2':   { comp: 'C.525', un: 'UN', orc: 185000,  med: 92500,   mes: 18500 },
            'INF-03.1':   { comp: 'C.540', un: 'M',  orc: 290000,  med: 174000,  mes: 24600 },
            'INF-03.2':   { comp: 'C.545', un: 'M',  orc: 310000,  med: 93000,   mes: 15400 },
            'INF-04.1':   { comp: 'C.560', un: 'M',  orc: 260000,  med: 0,       mes: 0 },
            'INF-04.2':   { comp: 'C.565', un: 'M2', orc: 410000,  med: 0,       mes: 0 },
            'INF-05':     { comp: 'C.590', un: 'VB', orc: 380000,  med: 0,       mes: 0 }
        };

        let mudou = false;
        list.forEach(function(n)
        {
            if (n.valor_orcado === undefined)
            {
                let d = defaults[n.codigo || ''] || null;
                n.codigo_composicao = d ? d.comp : '';
                n.unidade = d ? d.un : '';
                n.valor_orcado = d ? d.orc : 0;
                n.valor_medido_acumulado = d ? d.med : 0;
                n.valor_medido_mes = d ? d.mes : 0;
                n.competencia = '2026-11';
                mudou = true;
            }
        });
        return mudou;
    }

    /**
     * Gera histórico mensal inicial (2026-09, 2026-10, 2026-11) compatível com os nós folha demo.
     */
    static buildDefaultLancamentos(producaoNos, seqObj)
    {
        let parentIds = {};
        producaoNos.forEach(function(n)
        {
            if (n.parent_id) { parentIds[Number(n.parent_id)] = true; }
        });

        let subtrair = function(comp, meses)
        {
            let parts = String(comp || '2026-11').split('-');
            let ano = parseInt(parts[0], 10) || 2026;
            let mes = parseInt(parts[1], 10) || 11;
            let total = (ano * 12 + (mes - 1)) - meses;
            let nAno = Math.floor(total / 12);
            let nMes = (total % 12) + 1;
            return String(nAno).padStart(4, '0') + '-' + String(nMes).padStart(2, '0');
        };

        let lancs = [];
        producaoNos.forEach(function(n)
        {
            if (parentIds[Number(n.id)]) { return; }
            let orc = Number(n.valor_orcado || 0);
            let acum = Number(n.valor_medido_acumulado || 0);
            let mesAtual = Number(n.valor_medido_mes || 0);
            if (acum <= 0 && mesAtual <= 0) { return; }

            let compAtual = n.competencia || '2026-11';
            let compM1 = subtrair(compAtual, 1);
            let compM2 = subtrair(compAtual, 2);
            let saldoAnt = Math.max(0, Math.round((acum - mesAtual) * 100) / 100);
            let valM2 = Math.round(saldoAnt * 0.45 * 100) / 100;
            let valM1 = Math.round((saldoAnt - valM2) * 100) / 100;

            let push = function(comp, val, obs)
            {
                if (val <= 0) { return; }
                lancs.push({
                    id: seqObj.producao_lancamentos++,
                    obra_id: Number(n.obra_id),
                    no_id: Number(n.id),
                    competencia: comp,
                    valor_mes: val,
                    percentual_mes: orc > 0 ? Math.round((val / orc) * 10000) / 100 : 0,
                    data_lancamento: comp + '-28',
                    responsavel: 'Sistema (Base Inicial)',
                    observacoes: obs,
                    updated_at: comp + '-28 18:00:00'
                });
            };

            push(compM2, valM2, 'Medição histórica inicial');
            push(compM1, valM1, 'Medição histórica inicial');
            push(compAtual, mesAtual, 'Medição da competência atual');
        });

        return lancs;
    }

    /**
     * Recalcula producao_nos a partir de producao_lancamentos no banco demo.
     */
    static syncDemoNodesFromLancamentos(db, obraId, noIds)
    {
        let lancsObra = (db.producao_lancamentos || []).filter(function(l) { return Number(l.obra_id) === Number(obraId); });
        let ultimaComp = '';
        lancsObra.forEach(function(l)
        {
            if (l.competencia > ultimaComp) { ultimaComp = l.competencia; }
        });

        noIds.forEach(function(nid)
        {
            let no = db.producao_nos.find(function(n) { return Number(n.id) === Number(nid); });
            if (!no) { return; }
            let lancsNo = lancsObra.filter(function(l) { return Number(l.no_id) === Number(nid); });
            let soma = 0;
            let valUlt = 0;
            lancsNo.forEach(function(l)
            {
                soma += Number(l.valor_mes || 0);
                if (l.competencia === ultimaComp) { valUlt += Number(l.valor_mes || 0); }
            });
            soma = Math.round(soma * 100) / 100;
            valUlt = Math.round(valUlt * 100) / 100;
            let orc = Number(no.valor_orcado || 0);
            let prog = orc > 0 ? Math.min(999.99, Math.round((soma / orc) * 10000) / 100) : 0;

            no.valor_medido_acumulado = soma;
            no.valor_medido_mes = valUlt;
            no.competencia = ultimaComp || '2026-11';
            no.progresso = prog;
            if (prog >= 99.95) { no.status = 'concluido'; }
            else if (soma > 0 && no.status !== 'atrasado') { no.status = 'em_andamento'; }
            else if (soma <= 0 && no.status !== 'atrasado') { no.status = 'nao_iniciado'; }
        });
    }

    static ensureDb()
    {
        let raw = localStorage.getItem(AppDemoStore.STORAGE_KEY);
        if (raw)
        {
            try
            {
                let parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.bases) && Array.isArray(parsed.obras))
                {
                    if (!parsed.seq)
                    {
                        parsed.seq = { bases: parsed.bases.length + 1, obras: parsed.obras.length + 1, producao_nos: 1, producao_lancamentos: 1 };
                    }
                    if (!parsed.seq.producao_lancamentos)
                    {
                        parsed.seq.producao_lancamentos = 1;
                    }
                    let dirty = false;
                    if (!Array.isArray(parsed.producao_nos))
                    {
                        parsed.seq.producao_nos = parsed.seq.producao_nos || 1;
                        parsed.producao_nos = [];
                        parsed.obras.forEach(function(o)
                        {
                            parsed.producao_nos = parsed.producao_nos.concat(
                                AppDemoStore.buildDefaultProducaoNos(o.id, parsed.seq)
                            );
                        });
                        dirty = true;
                    }
                    else if (AppDemoStore.upgradeLegacyProducaoNos(parsed.producao_nos))
                    {
                        dirty = true;
                    }
                    if (!Array.isArray(parsed.producao_lancamentos))
                    {
                        parsed.producao_lancamentos = AppDemoStore.buildDefaultLancamentos(parsed.producao_nos, parsed.seq);
                        dirty = true;
                    }
                    if (dirty)
                    {
                        AppDemoStore.saveDb(parsed);
                    }
                    return parsed;
                }
            }
            catch (e) {}
        }

        let seq = { bases: 3, obras: 5, producao_nos: 1, producao_lancamentos: 1 };
        let obras = [
            { id: 1, base_id: 1, nome: 'Morada do Sol', coordenador: 'Carlos Alexandre Azevedo Genovez', gerente: 'Gerente Morada do Sol', meta_percentual: 95, ativo: 1 },
            { id: 2, base_id: 1, nome: 'Parque Pontal', coordenador: 'Carlos Alexandre Azevedo Genovez', gerente: 'Gerente Parque Pontal', meta_percentual: 95, ativo: 1 },
            { id: 3, base_id: 1, nome: 'Unik Imigrantes', coordenador: 'Carlos Alexandre Azevedo Genovez', gerente: 'Gerente Unik Imigrantes', meta_percentual: 95, ativo: 1 },
            { id: 4, base_id: 2, nome: 'Lumy Brick', coordenador: 'Coordenação IGN', gerente: 'Gerente Lumy Brick', meta_percentual: 95, ativo: 1 }
        ];

        let producaoNos = [];
        obras.forEach(function(o)
        {
            producaoNos = producaoNos.concat(AppDemoStore.buildDefaultProducaoNos(o.id, seq));
        });
        let producaoLancamentos = AppDemoStore.buildDefaultLancamentos(producaoNos, seq);

        let db = {
            seq: seq,
            bases: [
                { id: 1, codigo: 'MC3', nome: 'Base MC3', logo_path: 'templates/leanapp/img/bases/logo-mc3.svg', ativo: 1 },
                { id: 2, codigo: 'IGN', nome: 'Base IGN', logo_path: 'templates/leanapp/img/bases/logo-ign.svg', ativo: 1 }
            ],
            obras: obras,
            producao_nos: producaoNos,
            producao_lancamentos: producaoLancamentos
        };

        AppDemoStore.saveDb(db);
        return db;
    }

    static saveDb(db)
    {
        localStorage.setItem(AppDemoStore.STORAGE_KEY, JSON.stringify(db));
    }

    static async handle(method, endpoint, data = null)
    {
        let db = AppDemoStore.ensureDb();
        let clean = String(endpoint || '').replace(/^\/+/, '');
        let splitQ = clean.split('?');
        let parts = splitQ[0].split('/');
        let resource = parts[0] || '';
        let id = parts[1] ? Number(parts[1]) : null;
        let m = String(method || 'GET').toUpperCase();

        if (resource === 'dashboard' && m === 'GET')
        {
            let basesAtivas = db.bases.filter(function(b) { return Number(b.ativo) === 1; }).length;
            let obrasAtivas = db.obras.filter(function(o) { return Number(o.ativo) === 1; }).length;

            let porBase = db.bases.map(function(b)
            {
                let vinc = db.obras.filter(function(o) { return Number(o.base_id) === Number(b.id); });
                return Object.assign({}, b, {
                    total_obras: vinc.length,
                    obras_ativas: vinc.filter(function(o) { return Number(o.ativo) === 1; }).length
                });
            });

            let obras = db.obras.map(function(o)
            {
                let base = db.bases.find(function(b) { return Number(b.id) === Number(o.base_id); });
                return Object.assign({}, o, {
                    base_codigo: base ? base.codigo : '',
                    base_nome: base ? base.nome : ''
                });
            });

            return {
                resumo: {
                    total_bases: db.bases.length,
                    bases_ativas: basesAtivas,
                    total_obras: db.obras.length,
                    obras_ativas: obrasAtivas
                },
                por_base: porBase,
                obras: obras
            };
        }

        if (resource === 'bases')
        {
            if (m === 'GET')
            {
                if (id)
                {
                    let found = db.bases.find(function(b) { return Number(b.id) === id; });
                    if (!found) { throw new Error('Base não encontrada.'); }
                    return found;
                }
                return db.bases.slice();
            }
            if (m === 'POST')
            {
                let codigo = String((data && data.codigo) || '').trim().toUpperCase();
                let nome = String((data && data.nome) || '').trim();
                if (!codigo || !nome) { throw new Error('Informe o código e o nome da base.'); }
                let item = {
                    id: db.seq.bases++,
                    codigo: codigo,
                    nome: nome,
                    logo_path: (data && data.logo_base64) ? data.logo_base64 : null,
                    ativo: (data && data.ativo !== undefined) ? Number(data.ativo) : 1
                };
                db.bases.push(item);
                AppDemoStore.saveDb(db);
                return { message: 'Base cadastrada com sucesso!', data: item };
            }
            if (m === 'PUT' && id)
            {
                let idx = db.bases.findIndex(function(b) { return Number(b.id) === id; });
                if (idx < 0) { throw new Error('Base não encontrada.'); }
                let atual = db.bases[idx];
                let logo = atual.logo_path || null;
                if (data && data.remover_logo) { logo = null; }
                else if (data && data.logo_base64) { logo = data.logo_base64; }

                db.bases[idx] = Object.assign({}, atual, {
                    codigo: String((data && data.codigo) || atual.codigo).trim().toUpperCase(),
                    nome: String((data && data.nome) || atual.nome).trim(),
                    logo_path: logo,
                    ativo: (data && data.ativo !== undefined) ? Number(data.ativo) : atual.ativo
                });
                AppDemoStore.saveDb(db);
                return { message: 'Base atualizada com sucesso!', data: db.bases[idx] };
            }
            if (m === 'DELETE' && id)
            {
                let temObra = db.obras.some(function(o) { return Number(o.base_id) === id; });
                if (temObra) { throw new Error('Não é possível excluir uma base que possui obras vinculadas.'); }
                db.bases = db.bases.filter(function(b) { return Number(b.id) !== id; });
                AppDemoStore.saveDb(db);
                return { message: 'Base removida com sucesso.' };
            }
        }

        if (resource === 'obras')
        {
            if (m === 'GET')
            {
                let mapObra = function(o)
                {
                    let base = db.bases.find(function(b) { return Number(b.id) === Number(o.base_id); });
                    return Object.assign({}, o, {
                        base_codigo: base ? base.codigo : '',
                        base_nome: base ? base.nome : ''
                    });
                };
                if (id)
                {
                    let found = db.obras.find(function(o) { return Number(o.id) === id; });
                    if (!found) { throw new Error('Obra não encontrada.'); }
                    return mapObra(found);
                }
                return db.obras.map(mapObra);
            }
            if (m === 'POST')
            {
                let item = {
                    id: db.seq.obras++,
                    base_id: Number((data && data.base_id) || 0),
                    nome: String((data && data.nome) || '').trim(),
                    coordenador: String((data && data.coordenador) || '').trim(),
                    gerente: String((data && data.gerente) || '').trim(),
                    meta_percentual: (data && data.meta_percentual !== undefined && data.meta_percentual !== '') ? Number(data.meta_percentual) : 95,
                    ativo: (data && data.ativo !== undefined) ? Number(data.ativo) : 1
                };
                db.obras.push(item);
                AppDemoStore.saveDb(db);
                return { message: 'Obra cadastrada com sucesso!', data: item };
            }
            if (m === 'PUT' && id)
            {
                let idx = db.obras.findIndex(function(o) { return Number(o.id) === id; });
                if (idx < 0) { throw new Error('Obra não encontrada.'); }
                let atual = db.obras[idx];
                db.obras[idx] = Object.assign({}, atual, {
                    base_id: Number((data && data.base_id) || atual.base_id),
                    nome: String((data && data.nome) || atual.nome).trim(),
                    coordenador: String((data && data.coordenador !== undefined) ? data.coordenador : atual.coordenador).trim(),
                    gerente: String((data && data.gerente !== undefined) ? data.gerente : atual.gerente).trim(),
                    meta_percentual: (data && data.meta_percentual !== undefined && data.meta_percentual !== '') ? Number(data.meta_percentual) : atual.meta_percentual,
                    ativo: (data && data.ativo !== undefined) ? Number(data.ativo) : atual.ativo
                });
                AppDemoStore.saveDb(db);
                return { message: 'Obra atualizada com sucesso!', data: db.obras[idx] };
            }
            if (m === 'DELETE' && id)
            {
                db.obras = db.obras.filter(function(o) { return Number(o.id) !== id; });
                db.producao_nos = db.producao_nos.filter(function(n) { return Number(n.obra_id) !== id; });
                AppDemoStore.saveDb(db);
                return { message: 'Obra removida com sucesso.' };
            }
        }

        if (resource === 'producao')
        {
            let subAction = parts[1] ? String(parts[1]).toLowerCase() : '';
            if (m === 'POST' && subAction === 'importar')
            {
                let obraId = Number((data && data.obra_id) || 0);
                let modo = String((data && data.modo) || 'substituir').toLowerCase();
                let compPadrao = String((data && data.competencia) || '2026-11').trim();
                let itens = Array.isArray(data && data.itens) ? data.itens : [];
                if (obraId <= 0 || !itens.length)
                {
                    throw new Error('Dados inválidos para importação da planilha.');
                }

                let catSet = {};
                let parentKeysSet = {};
                itens.forEach(function(it)
                {
                    let c = String(it.categoria || '').toLowerCase();
                    if (c === 'habitacao' || c === 'infra') { catSet[c] = true; }
                    if (it.parent_key) { parentKeysSet[String(it.parent_key)] = true; }
                });
                let categorias = Object.keys(catSet);

                if (modo === 'substituir' && categorias.length)
                {
                    db.producao_nos = db.producao_nos.filter(function(n)
                    {
                        return !(Number(n.obra_id) === obraId && categorias.indexOf(n.categoria) !== -1);
                    });
                }

                let keyToId = {};
                let inserted = 0;
                itens.forEach(function(it, idx)
                {
                    let cat = String(it.categoria || '').toLowerCase();
                    let nome = String(it.nome || '').trim();
                    if ((cat !== 'habitacao' && cat !== 'infra') || !nome)
                    {
                        return;
                    }
                    let tempKey = String(it.temp_key || ('row_' + idx));
                    let parentKey = it.parent_key ? String(it.parent_key) : null;
                    let parentId = (parentKey && keyToId[parentKey]) ? keyToId[parentKey] : null;
                    let isParent = !!parentKeysSet[tempKey];

                    let orc = isParent ? 0 : Math.max(0, Number(it.valor_orcado || 0));
                    let med = isParent ? 0 : Math.max(0, Number(it.valor_medido_acumulado || 0));
                    let mes = isParent ? 0 : Math.max(0, Number(it.valor_medido_mes || 0));
                    let prog = orc > 0
                        ? Math.min(999.99, Math.round(((med / orc) * 100) * 100) / 100)
                        : Math.max(0, Math.min(100, Number(it.progresso || 0)));
                    let status = String(it.status || '').toLowerCase();
                    if (['nao_iniciado', 'em_andamento', 'concluido', 'atrasado'].indexOf(status) === -1)
                    {
                        status = prog >= 99.95 ? 'concluido' : (prog > 0 ? 'em_andamento' : 'nao_iniciado');
                    }

                    let novo = {
                        id: db.seq.producao_nos++,
                        obra_id: obraId,
                        categoria: cat,
                        parent_id: parentId,
                        codigo: String(it.codigo || '').trim(),
                        codigo_composicao: String(it.codigo_composicao || '').trim(),
                        nome: nome,
                        unidade: String(it.unidade || '').trim().toUpperCase(),
                        status: status,
                        progresso: prog,
                        valor_orcado: orc,
                        valor_medido_acumulado: med,
                        valor_medido_mes: mes,
                        competencia: String(it.competencia || compPadrao).trim(),
                        ordem: Number(it.ordem || (idx + 1)),
                        observacoes: String(it.observacoes || '').trim()
                    };
                    db.producao_nos.push(novo);
                    keyToId[tempKey] = novo.id;
                    inserted++;
                });

                AppDemoStore.saveDb(db);
                return {
                    message: 'Planilha importada com sucesso! ' + inserted + ' item(ns) gravado(s).',
                    imported_count: inserted,
                    categorias: categorias
                };
            }

            if (m === 'GET' && subAction === 'competencias')
            {
                let obraId = Number((data && data.obra_id) || 0);
                let set = {};
                (db.producao_lancamentos || []).forEach(function(l)
                {
                    if (Number(l.obra_id) === obraId && l.competencia) { set[l.competencia] = true; }
                });
                return Object.keys(set).sort().reverse();
            }

            if (m === 'GET')
            {
                if (id)
                {
                    let found = db.producao_nos.find(function(n) { return Number(n.id) === id; });
                    if (!found) { throw new Error('Item de produção não encontrado.'); }
                    return found;
                }
                let list = db.producao_nos.map(function(n) { return Object.assign({}, n); });
                if (data && data.obra_id !== undefined && data.obra_id !== '')
                {
                    list = list.filter(function(n) { return Number(n.obra_id) === Number(data.obra_id); });
                }
                if (data && data.categoria && String(data.categoria).toLowerCase() !== 'todas')
                {
                    list = list.filter(function(n) { return n.categoria === String(data.categoria).toLowerCase(); });
                }
                if (data && data.competencia && /^\d{4}-\d{2}$/.test(String(data.competencia)) && data.obra_id)
                {
                    let compAlvo = String(data.competencia);
                    let lancsObra = (db.producao_lancamentos || []).filter(function(l) { return Number(l.obra_id) === Number(data.obra_id); });
                    if (lancsObra.length)
                    {
                        let parentIds = {};
                        list.forEach(function(n) { if (n.parent_id) { parentIds[Number(n.parent_id)] = true; } });
                        list.forEach(function(n)
                        {
                            if (parentIds[Number(n.id)]) { return; }
                            let acum = 0;
                            let mes = 0;
                            lancsObra.forEach(function(l)
                            {
                                if (Number(l.no_id) === Number(n.id))
                                {
                                    if (l.competencia <= compAlvo) { acum += Number(l.valor_mes || 0); }
                                    if (l.competencia === compAlvo) { mes += Number(l.valor_mes || 0); }
                                }
                            });
                            acum = Math.round(acum * 100) / 100;
                            mes = Math.round(mes * 100) / 100;
                            let orc = Number(n.valor_orcado || 0);
                            n.valor_medido_acumulado = acum;
                            n.valor_medido_mes = mes;
                            n.competencia = compAlvo;
                            if (orc > 0)
                            {
                                n.progresso = Math.min(999.99, Math.round((acum / orc) * 10000) / 100);
                                n.status = n.progresso >= 99.95 ? 'concluido' : (acum > 0 ? 'em_andamento' : 'nao_iniciado');
                            }
                        });
                    }
                }
                list.sort(function(a, b)
                {
                    if (a.categoria !== b.categoria) { return a.categoria.localeCompare(b.categoria); }
                    let diffOrdem = Number(a.ordem || 0) - Number(b.ordem || 0);
                    return diffOrdem !== 0 ? diffOrdem : Number(a.id) - Number(b.id);
                });
                return list;
            }
            if (m === 'POST')
            {
                let nome = String((data && data.nome) || '').trim();
                let categoria = String((data && data.categoria) || '').toLowerCase();
                if (!nome) { throw new Error('Informe o nome do item de produção.'); }
                if (categoria !== 'habitacao' && categoria !== 'infra') { throw new Error('Categoria inválida.'); }

                let orc = Math.max(0, Number((data && data.valor_orcado) || 0));
                let med = Math.max(0, Number((data && data.valor_medido_acumulado) || 0));
                let mes = Math.max(0, Number((data && data.valor_medido_mes) || 0));
                let prog = orc > 0 ? Math.min(999.99, Math.round(((med / orc) * 100) * 100) / 100) : Math.max(0, Math.min(100, Number((data && data.progresso) || 0)));

                let item = {
                    id: db.seq.producao_nos++,
                    obra_id: Number((data && data.obra_id) || 0),
                    categoria: categoria,
                    parent_id: (data && data.parent_id) ? Number(data.parent_id) : null,
                    codigo: String((data && data.codigo) || '').trim(),
                    codigo_composicao: String((data && data.codigo_composicao) || '').trim(),
                    nome: nome,
                    unidade: String((data && data.unidade) || '').trim().toUpperCase(),
                    status: String((data && data.status) || 'nao_iniciado'),
                    progresso: prog,
                    valor_orcado: orc,
                    valor_medido_acumulado: med,
                    valor_medido_mes: mes,
                    competencia: String((data && data.competencia) || '2026-11').trim(),
                    ordem: Number((data && data.ordem) || 0),
                    observacoes: String((data && data.observacoes) || '').trim()
                };
                db.producao_nos.push(item);
                AppDemoStore.saveDb(db);
                return { message: 'Item de produção criado com sucesso!', data: item };
            }
            if (m === 'PUT' && id)
            {
                let idx = db.producao_nos.findIndex(function(n) { return Number(n.id) === id; });
                if (idx < 0) { throw new Error('Item de produção não encontrado.'); }
                let atual = db.producao_nos[idx];
                let orc = (data && data.valor_orcado !== undefined) ? Math.max(0, Number(data.valor_orcado || 0)) : Number(atual.valor_orcado || 0);
                let med = (data && data.valor_medido_acumulado !== undefined) ? Math.max(0, Number(data.valor_medido_acumulado || 0)) : Number(atual.valor_medido_acumulado || 0);
                let mes = (data && data.valor_medido_mes !== undefined) ? Math.max(0, Number(data.valor_medido_mes || 0)) : Number(atual.valor_medido_mes || 0);
                let prog = orc > 0
                    ? Math.min(999.99, Math.round(((med / orc) * 100) * 100) / 100)
                    : ((data && data.progresso !== undefined) ? Math.max(0, Math.min(100, Number(data.progresso))) : atual.progresso);

                db.producao_nos[idx] = Object.assign({}, atual, {
                    categoria: String((data && data.categoria) || atual.categoria).toLowerCase(),
                    parent_id: (data && data.parent_id !== undefined) ? (data.parent_id ? Number(data.parent_id) : null) : atual.parent_id,
                    codigo: (data && data.codigo !== undefined) ? String(data.codigo).trim() : atual.codigo,
                    codigo_composicao: (data && data.codigo_composicao !== undefined) ? String(data.codigo_composicao).trim() : (atual.codigo_composicao || ''),
                    nome: String((data && data.nome) || atual.nome).trim(),
                    unidade: (data && data.unidade !== undefined) ? String(data.unidade).trim().toUpperCase() : (atual.unidade || ''),
                    status: String((data && data.status) || atual.status),
                    progresso: prog,
                    valor_orcado: orc,
                    valor_medido_acumulado: med,
                    valor_medido_mes: mes,
                    competencia: (data && data.competencia !== undefined) ? String(data.competencia).trim() : (atual.competencia || '2026-11'),
                    ordem: (data && data.ordem !== undefined) ? Number(data.ordem) : atual.ordem,
                    observacoes: (data && data.observacoes !== undefined) ? String(data.observacoes).trim() : atual.observacoes
                });
                AppDemoStore.saveDb(db);
                return { message: 'Item de produção atualizado com sucesso!', data: db.producao_nos[idx] };
            }
            if (m === 'DELETE' && id)
            {
                let ids = [];
                let queue = [id];
                while (queue.length)
                {
                    let cur = queue.shift();
                    if (ids.indexOf(cur) !== -1) { continue; }
                    ids.push(cur);
                    db.producao_nos.forEach(function(n)
                    {
                        if (Number(n.parent_id) === cur)
                        {
                            queue.push(Number(n.id));
                        }
                    });
                }
                db.producao_nos = db.producao_nos.filter(function(n) { return ids.indexOf(Number(n.id)) === -1; });
                db.producao_lancamentos = (db.producao_lancamentos || []).filter(function(l) { return ids.indexOf(Number(l.no_id)) === -1; });
                AppDemoStore.saveDb(db);
                return { message: 'Item removido com sucesso.', deleted_count: ids.length };
            }
        }

        if (resource === 'lancamentos')
        {
            let subAction = parts[1] ? String(parts[1]).toLowerCase() : '';
            let findFrente = function(obraId, noId)
            {
                let nosObra = db.producao_nos.filter(function(n) { return Number(n.obra_id) === Number(obraId); });
                let byId = {};
                nosObra.forEach(function(n) { byId[Number(n.id)] = n; });
                let cur = byId[Number(noId)];
                let g = 0;
                while (cur && cur.parent_id && byId[Number(cur.parent_id)] && g < 25)
                {
                    cur = byId[Number(cur.parent_id)];
                    g++;
                }
                return cur || null;
            };

            if (m === 'GET' && subAction === 'grade')
            {
                let obraId = Number((data && data.obra_id) || 0);
                let comp = String((data && data.competencia) || '2026-11');
                let cat = String((data && data.categoria) || '').toLowerCase();
                let obra = db.obras.find(function(o) { return Number(o.id) === obraId; });
                let blocos = ['BL 1'];
                if (obra && Array.isArray(obra.blocos_config) && obra.blocos_config.length)
                {
                    blocos = obra.blocos_config.slice();
                }

                let nosObra = db.producao_nos.filter(function(n) { return Number(n.obra_id) === obraId; })
                    .sort(function(a, b)
                    {
                        if (a.categoria !== b.categoria) { return a.categoria.localeCompare(b.categoria); }
                        return (Number(a.ordem || 0) - Number(b.ordem || 0)) || (Number(a.id) - Number(b.id));
                    });

                let childrenByParent = {};
                let parentIds = {};
                nosObra.forEach(function(n)
                {
                    let pid = n.parent_id ? Number(n.parent_id) : 0;
                    if (!childrenByParent[pid]) { childrenByParent[pid] = []; }
                    childrenByParent[pid].push(n);
                    if (pid > 0) { parentIds[pid] = true; }
                });

                let lancsObra = (db.producao_lancamentos || []).filter(function(l) { return Number(l.obra_id) === obraId; });
                let itens = [];

                let walk = function(pid, nivel)
                {
                    let filhos = childrenByParent[pid] || [];
                    filhos.forEach(function(n)
                    {
                        if (cat && cat !== 'todas' && n.categoria !== cat) { return; }
                        let isParent = !!parentIds[Number(n.id)];
                        let ant = 0;
                        let post = 0;
                        let aptAnt = 0;
                        let qtdAnt = 0;
                        let bAnt = {};
                        let bMes = {};
                        blocos.forEach(function(b) { bAnt[b] = 0; bMes[b] = 0; });
                        let atual = null;

                        lancsObra.forEach(function(l)
                        {
                            if (Number(l.no_id) !== Number(n.id)) { return; }
                            let lBlocos = (l.blocos && typeof l.blocos === 'object') ? l.blocos : {};
                            if (l.competencia < comp)
                            {
                                ant += Number(l.valor_mes || 0);
                                aptAnt += Number(l.total_aptos_mes || 0);
                                qtdAnt += Number(l.producao_qtd_mes || 0);
                                blocos.forEach(function(b) { bAnt[b] += Number(lBlocos[b] || 0); });
                            }
                            else if (l.competencia === comp)
                            {
                                atual = l;
                                blocos.forEach(function(b) { bMes[b] = Number(lBlocos[b] || 0); });
                            }
                            else
                            {
                                post += Number(l.valor_mes || 0);
                            }
                        });

                        let qtdTotal = Number(n.quantidade_total || 0);
                        let qtdDiv = Math.max(0.0001, Number(n.qtd_divisao || 1));
                        let qtdPrev = qtdTotal / qtdDiv;
                        let qtdReal = (n.qtd_por_apto_real !== undefined && n.qtd_por_apto_real !== null) ? Number(n.qtd_por_apto_real) : qtdPrev;
                        let f = findFrente(obraId, n.id);

                        itens.push({
                            no_id: n.id,
                            parent_id: n.parent_id ? Number(n.parent_id) : null,
                            nivel: nivel,
                            is_parent: isParent,
                            obra_id: obraId,
                            categoria: n.categoria,
                            frente_id: f ? f.id : null,
                            frente_codigo: f ? (f.codigo || '') : '',
                            frente_nome: f ? f.nome : '',
                            codigo: n.codigo || '',
                            codigo_composicao: n.codigo_composicao || '',
                            nome: n.nome,
                            unidade: n.unidade || '',
                            quantidade_total: Math.round(qtdTotal * 10000) / 10000,
                            qtd_divisao: Math.round(qtdDiv * 10000) / 10000,
                            qtd_por_apto_prev: Math.round(qtdPrev * 10000) / 10000,
                            qtd_por_apto_real: Math.round(qtdReal * 10000) / 10000,
                            valor_orcado: Number(n.valor_orcado || 0),
                            blocos_anterior: bAnt,
                            blocos_mes: bMes,
                            total_aptos_anterior: Math.round(aptAnt * 10000) / 10000,
                            total_aptos_mes: atual ? Number(atual.total_aptos_mes || 0) : 0,
                            producao_qtd_anterior: Math.round(qtdAnt * 10000) / 10000,
                            producao_qtd_mes: atual ? Number(atual.producao_qtd_mes || 0) : 0,
                            acumulado_anterior: Math.round(ant * 100) / 100,
                            acumulado_posterior: Math.round(post * 100) / 100,
                            lancamento_id: atual ? atual.id : null,
                            valor_mes: atual ? Number(atual.valor_mes || 0) : 0,
                            data_lancamento: atual ? (atual.data_lancamento || '') : '',
                            responsavel: atual ? (atual.responsavel || '') : '',
                            observacoes: atual ? (atual.observacoes || '') : ''
                        });

                        if (isParent)
                        {
                            walk(Number(n.id), nivel + 1);
                        }
                    });
                };

                walk(0, 0);
                return { obra_id: obraId, competencia: comp, blocos: blocos, itens: itens };
            }

            if (m === 'POST' && subAction === 'blocos')
            {
                let obraId = Number((data && data.obra_id) || 0);
                let obra = db.obras.find(function(o) { return Number(o.id) === obraId; });
                if (!obra) { throw new Error('Obra não encontrada.'); }
                let blocos = Array.isArray(data && data.blocos) ? data.blocos.map(function(b) { return String(b || '').trim().toUpperCase(); }).filter(Boolean) : ['BL 1'];
                if (!blocos.length) { blocos = ['BL 1']; }
                obra.blocos_config = blocos;
                AppDemoStore.saveDb(db);
                return { message: 'Configuração de blocos atualizada!', blocos: blocos };
            }

            if (m === 'GET' && subAction === 'resumo')
            {
                let obraId = Number((data && data.obra_id) || 0);
                let nosObra = db.producao_nos.filter(function(n) { return Number(n.obra_id) === obraId; });
                let parentIds = {};
                let byId = {};
                nosObra.forEach(function(n)
                {
                    byId[Number(n.id)] = n;
                    if (n.parent_id) { parentIds[Number(n.parent_id)] = true; }
                });

                let orcHab = 0;
                let orcInf = 0;
                nosObra.forEach(function(n)
                {
                    if (parentIds[Number(n.id)]) { return; }
                    if (n.categoria === 'infra') { orcInf += Number(n.valor_orcado || 0); }
                    else { orcHab += Number(n.valor_orcado || 0); }
                });
                let orcTotal = orcHab + orcInf;

                let porMes = {};
                (db.producao_lancamentos || []).forEach(function(l)
                {
                    if (Number(l.obra_id) !== obraId) { return; }
                    let no = byId[Number(l.no_id)];
                    if (!no) { return; }
                    if (!porMes[l.competencia])
                    {
                        porMes[l.competencia] = { competencia: l.competencia, hab_mes: 0, inf_mes: 0, total_mes: 0, qtd_lancamentos: 0 };
                    }
                    let val = Number(l.valor_mes || 0);
                    if (no.categoria === 'infra') { porMes[l.competencia].inf_mes += val; }
                    else { porMes[l.competencia].hab_mes += val; }
                    porMes[l.competencia].total_mes = porMes[l.competencia].hab_mes + porMes[l.competencia].inf_mes;
                    porMes[l.competencia].qtd_lancamentos++;
                });

                let comps = Object.keys(porMes).sort();
                let acumHab = 0;
                let acumInf = 0;
                let serie = [];
                let melhor = null;
                comps.forEach(function(c)
                {
                    let it = porMes[c];
                    it.hab_mes = Math.round(it.hab_mes * 100) / 100;
                    it.inf_mes = Math.round(it.inf_mes * 100) / 100;
                    it.total_mes = Math.round(it.total_mes * 100) / 100;
                    acumHab = Math.round((acumHab + it.hab_mes) * 100) / 100;
                    acumInf = Math.round((acumInf + it.inf_mes) * 100) / 100;
                    let acumTot = Math.round((acumHab + acumInf) * 100) / 100;
                    it.hab_acumulado = acumHab;
                    it.inf_acumulado = acumInf;
                    it.total_acumulado = acumTot;
                    it.pct_hab = orcHab > 0 ? Math.round((acumHab / orcHab) * 10000) / 100 : 0;
                    it.pct_inf = orcInf > 0 ? Math.round((acumInf / orcInf) * 10000) / 100 : 0;
                    it.pct_acumulado = orcTotal > 0 ? Math.round((acumTot / orcTotal) * 10000) / 100 : 0;
                    it.pct_mes = orcTotal > 0 ? Math.round((it.total_mes / orcTotal) * 10000) / 100 : 0;
                    if (!melhor || it.total_mes > melhor.total_mes) { melhor = it; }
                    serie.push(it);
                });

                let acumFinal = serie.length ? serie[serie.length - 1].total_acumulado : 0;
                return {
                    obra_id: obraId,
                    orcado_total: Math.round(orcTotal * 100) / 100,
                    orcado_habitacao: Math.round(orcHab * 100) / 100,
                    orcado_infra: Math.round(orcInf * 100) / 100,
                    kpis: {
                        total_competencias: serie.length,
                        acumulado_total: acumFinal,
                        pct_acumulado: orcTotal > 0 ? Math.round((acumFinal / orcTotal) * 10000) / 100 : 0,
                        media_mensal: serie.length ? Math.round((acumFinal / serie.length) * 100) / 100 : 0,
                        ultimo_mes: serie.length ? serie[serie.length - 1] : null,
                        melhor_mes: melhor
                    },
                    competencias: serie
                };
            }

            if (m === 'GET')
            {
                let list = (db.producao_lancamentos || []).slice();
                if (data && data.obra_id) { list = list.filter(function(l) { return Number(l.obra_id) === Number(data.obra_id); }); }
                if (data && data.competencia && data.competencia !== 'todas') { list = list.filter(function(l) { return l.competencia === String(data.competencia); }); }
                let enriched = list.map(function(l)
                {
                    let no = db.producao_nos.find(function(n) { return Number(n.id) === Number(l.no_id); });
                    if (!no) { return null; }
                    if (data && data.categoria && data.categoria !== 'todas' && no.categoria !== String(data.categoria).toLowerCase()) { return null; }
                    let f = findFrente(l.obra_id, l.no_id);
                    return Object.assign({}, l, {
                        codigo: no.codigo || '',
                        codigo_composicao: no.codigo_composicao || '',
                        item_nome: no.nome,
                        categoria: no.categoria,
                        unidade: no.unidade || '',
                        valor_orcado: Number(no.valor_orcado || 0),
                        frente_id: f ? f.id : null,
                        frente_codigo: f ? (f.codigo || '') : '',
                        frente_nome: f ? f.nome : ''
                    });
                }).filter(Boolean);
                enriched.sort(function(a, b) { return b.competencia.localeCompare(a.competencia) || (b.id - a.id); });
                return enriched;
            }

            if (m === 'POST' && subAction === 'lote')
            {
                let obraId = Number((data && data.obra_id) || 0);
                let comp = String((data && data.competencia) || '2026-11');
                let dataLanc = String((data && data.data_lancamento) || comp + '-28');
                let resp = String((data && data.responsavel) || '');
                let itens = Array.isArray(data && data.itens) ? data.itens : [];
                let afetados = [];
                let salvos = 0;
                let removidos = 0;

                itens.forEach(function(it)
                {
                    let noId = Number(it.no_id || 0);
                    let no = db.producao_nos.find(function(n) { return Number(n.id) === noId; });
                    if (!no) { return; }

                    if (it.quantidade_total !== undefined) { no.quantidade_total = Math.max(0, Number(it.quantidade_total || 0)); }
                    if (it.qtd_divisao !== undefined) { no.qtd_divisao = Math.max(0.0001, Number(it.qtd_divisao || 1)); }
                    if (it.qtd_por_apto_real !== undefined) { no.qtd_por_apto_real = Math.max(0, Number(it.qtd_por_apto_real || 0)); }

                    let qtdTotal = Number(no.quantidade_total || 0);
                    let qtdDiv = Math.max(0.0001, Number(no.qtd_divisao || 1));
                    let qtdReal = (no.qtd_por_apto_real !== undefined && no.qtd_por_apto_real !== null) ? Number(no.qtd_por_apto_real) : (qtdTotal / qtdDiv);

                    let blocosObj = (it.blocos && typeof it.blocos === 'object') ? it.blocos : {};
                    let totalAptosMes = 0;
                    Object.keys(blocosObj).forEach(function(bk) { totalAptosMes += Math.max(0, Number(blocosObj[bk] || 0)); });
                    let prodQtdMes = Math.round(qtdReal * totalAptosMes * 10000) / 10000;

                    let orc = Number(no.valor_orcado || 0);
                    let val = 0;
                    if (qtdTotal > 0 && orc > 0) { val = Math.round((prodQtdMes / qtdTotal) * orc * 100) / 100; }
                    else if (qtdDiv > 0 && orc > 0) { val = Math.round((totalAptosMes / qtdDiv) * orc * 100) / 100; }
                    else { val = Math.max(0, Math.round(Number(it.valor_mes || 0) * 100) / 100); }

                    let obs = String(it.observacoes || '').trim();
                    let idx = db.producao_lancamentos.findIndex(function(l)
                    {
                        return Number(l.obra_id) === obraId && Number(l.no_id) === noId && l.competencia === comp;
                    });
                    if (totalAptosMes <= 0 && val <= 0 && !obs)
                    {
                        if (idx >= 0)
                        {
                            db.producao_lancamentos.splice(idx, 1);
                            removidos++;
                            afetados.push(noId);
                        }
                        return;
                    }
                    let pct = orc > 0 ? Math.round((val / orc) * 10000) / 100 : (qtdTotal > 0 ? Math.round((prodQtdMes / qtdTotal) * 10000) / 100 : 0);
                    if (idx >= 0)
                    {
                        db.producao_lancamentos[idx] = Object.assign({}, db.producao_lancamentos[idx], {
                            valor_mes: val, percentual_mes: pct, blocos: blocosObj,
                            total_aptos_mes: totalAptosMes, producao_qtd_mes: prodQtdMes,
                            data_lancamento: dataLanc, responsavel: it.responsavel || resp, observacoes: obs
                        });
                    }
                    else
                    {
                        db.producao_lancamentos.push({
                            id: db.seq.producao_lancamentos++,
                            obra_id: obraId, no_id: noId, competencia: comp,
                            valor_mes: val, percentual_mes: pct, blocos: blocosObj,
                            total_aptos_mes: totalAptosMes, producao_qtd_mes: prodQtdMes,
                            data_lancamento: dataLanc, responsavel: it.responsavel || resp, observacoes: obs
                        });
                    }
                    salvos++;
                    afetados.push(noId);
                });

                AppDemoStore.syncDemoNodesFromLancamentos(db, obraId, afetados);
                AppDemoStore.saveDb(db);
                return { message: 'Lançamentos da competência ' + comp + ' salvos (' + salvos + ' gravado(s)) e painéis atualizados!', salvos: salvos, removidos: removidos };
            }

            if (m === 'POST' && subAction === 'excluir_competencia')
            {
                let obraId = Number((data && data.obra_id) || 0);
                let comp = String((data && data.competencia) || '');
                let afetados = [];
                db.producao_lancamentos = (db.producao_lancamentos || []).filter(function(l)
                {
                    if (Number(l.obra_id) === obraId && l.competencia === comp)
                    {
                        afetados.push(Number(l.no_id));
                        return false;
                    }
                    return true;
                });
                AppDemoStore.syncDemoNodesFromLancamentos(db, obraId, afetados);
                AppDemoStore.saveDb(db);
                return { message: 'Competência ' + comp + ' removida e acumulados recalculados.' };
            }

            if (m === 'PUT' && id)
            {
                let idx = (db.producao_lancamentos || []).findIndex(function(l) { return Number(l.id) === id; });
                if (idx < 0) { throw new Error('Lançamento não encontrado.'); }
                let atual = db.producao_lancamentos[idx];
                let val = data && data.valor_mes !== undefined ? Math.max(0, Number(data.valor_mes)) : atual.valor_mes;
                db.producao_lancamentos[idx] = Object.assign({}, atual, {
                    competencia: (data && data.competencia) || atual.competencia,
                    valor_mes: val,
                    data_lancamento: (data && data.data_lancamento !== undefined) ? data.data_lancamento : atual.data_lancamento,
                    responsavel: (data && data.responsavel !== undefined) ? data.responsavel : atual.responsavel,
                    observacoes: (data && data.observacoes !== undefined) ? data.observacoes : atual.observacoes
                });
                AppDemoStore.syncDemoNodesFromLancamentos(db, atual.obra_id, [atual.no_id]);
                AppDemoStore.saveDb(db);
                return { message: 'Lançamento atualizado e painéis sincronizados!', data: db.producao_lancamentos[idx] };
            }

            if (m === 'DELETE' && id)
            {
                let atual = (db.producao_lancamentos || []).find(function(l) { return Number(l.id) === id; });
                if (!atual) { throw new Error('Lançamento não encontrado.'); }
                db.producao_lancamentos = db.producao_lancamentos.filter(function(l) { return Number(l.id) !== id; });
                AppDemoStore.syncDemoNodesFromLancamentos(db, atual.obra_id, [atual.no_id]);
                AppDemoStore.saveDb(db);
                return { message: 'Lançamento excluído e acumulado recalculado com sucesso.' };
            }
        }

        throw new Error('Endpoint demo não implementado: ' + m + ' ' + clean);
    }
}
