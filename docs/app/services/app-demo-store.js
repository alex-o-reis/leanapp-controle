/**
 * AppDemoStore — Backend simulado em localStorage para demonstração estática (GitHub Pages).
 * Ativado somente quando window.KORE_STATIC_DEMO === true.
 */
class AppDemoStore
{
    static STORAGE_KEY = 'leanapp_controle_demo_db_v1';

    /**
     * Gera os nós iniciais das árvores de Habitação e Infra para uma obra demo.
     */
    static buildDefaultProducaoNos(obraId, seqObj)
    {
        let items = [];
        let add = function(categoria, parentId, codigo, nome, status, progresso, ordem, observacoes)
        {
            let id = seqObj.producao_nos++;
            items.push({
                id: id,
                obra_id: Number(obraId),
                categoria: categoria,
                parent_id: parentId,
                codigo: codigo,
                nome: nome,
                status: status,
                progresso: progresso,
                ordem: ordem,
                observacoes: observacoes || ''
            });
            return id;
        };

        // Árvore de Habitação
        let blocoA = add('habitacao', null, 'HAB-01', 'Bloco A', 'em_andamento', 65, 1, 'Bloco residencial principal com 8 pavimentos.');
        add('habitacao', blocoA, 'HAB-01.1', 'Fundação e Infraestrutura do Bloco', 'concluido', 100, 1, 'Estacas e blocos de coroamento concluídos.');
        let estA = add('habitacao', blocoA, 'HAB-01.2', 'Estrutura e Alvenaria', 'em_andamento', 70, 2, 'Execução dos pavimentos tipo em andamento.');
        add('habitacao', estA, 'HAB-01.2.1', '1º ao 4º Pavimento', 'concluido', 100, 1, 'Lajes e alvenaria finalizadas.');
        add('habitacao', estA, 'HAB-01.2.2', '5º ao 8º Pavimento', 'em_andamento', 40, 2, 'Concretagem da laje do 6º pavimento em execução.');
        add('habitacao', blocoA, 'HAB-01.3', 'Instalações e Acabamentos', 'em_andamento', 25, 3, 'Prumadas hidráulicas e elétricas iniciadas.');

        let blocoB = add('habitacao', null, 'HAB-02', 'Bloco B', 'em_andamento', 47, 2, 'Segundo bloco residencial do empreendimento.');
        add('habitacao', blocoB, 'HAB-02.1', 'Fundação', 'concluido', 100, 1, 'Fundação liberada para superestrutura.');
        add('habitacao', blocoB, 'HAB-02.2', 'Estrutura', 'em_andamento', 40, 2, 'Pilares e vigas do 3º pavimento.');
        add('habitacao', blocoB, 'HAB-02.3', 'Acabamentos', 'nao_iniciado', 0, 3, 'Previsto após conclusão da alvenaria.');

        let areasComuns = add('habitacao', null, 'HAB-03', 'Áreas Comuns', 'nao_iniciado', 0, 3, 'Edificações de apoio e convivência.');
        add('habitacao', areasComuns, 'HAB-03.1', 'Portaria e Guarita', 'nao_iniciado', 0, 1, '');
        add('habitacao', areasComuns, 'HAB-03.2', 'Salão de Festas e Lazer', 'nao_iniciado', 0, 2, '');

        // Árvore de Infra
        let terra = add('infra', null, 'INF-01', 'Terraplenagem', 'concluido', 100, 1, 'Movimentação de terra e platôs concluídos.');
        add('infra', terra, 'INF-01.1', 'Limpeza e Corte/Aterro', 'concluido', 100, 1, '');
        add('infra', terra, 'INF-01.2', 'Compactação e Regularização', 'concluido', 100, 2, 'Ensaios de grau de compactação aprovados.');

        let dren = add('infra', null, 'INF-02', 'Drenagem Pluvial', 'em_andamento', 75, 2, 'Rede principal de águas pluviais.');
        add('infra', dren, 'INF-02.1', 'Galerias e Tubulações', 'concluido', 100, 1, 'Assentamento concluído.');
        add('infra', dren, 'INF-02.2', 'Bocas de Lobo e Poços de Visita', 'em_andamento', 50, 2, 'Execução das caixas no trecho sul.');

        let san = add('infra', null, 'INF-03', 'Redes de Água e Esgoto', 'em_andamento', 45, 3, 'Saneamento interno e interligações.');
        add('infra', san, 'INF-03.1', 'Rede de Abastecimento de Água', 'em_andamento', 60, 1, '');
        add('infra', san, 'INF-03.2', 'Rede Coletora de Esgoto', 'em_andamento', 30, 2, '');

        let pav = add('infra', null, 'INF-04', 'Pavimentação e Vias', 'nao_iniciado', 0, 4, 'Aguardando conclusão das valas de saneamento.');
        add('infra', pav, 'INF-04.1', 'Guias, Sarjetas e Base', 'nao_iniciado', 0, 1, '');
        add('infra', pav, 'INF-04.2', 'Capa Asfáltica / Intertravado', 'nao_iniciado', 0, 2, '');

        add('infra', null, 'INF-05', 'Energia e Iluminação Pública', 'nao_iniciado', 0, 5, 'Rede elétrica externa e postes de iluminação.');

        return items;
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
                        parsed.seq = { bases: parsed.bases.length + 1, obras: parsed.obras.length + 1, producao_nos: 1 };
                    }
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
                        AppDemoStore.saveDb(parsed);
                    }
                    return parsed;
                }
            }
            catch (e) {}
        }

        let seq = { bases: 3, obras: 5, producao_nos: 1 };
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

        let db = {
            seq: seq,
            bases: [
                { id: 1, codigo: 'MC3', nome: 'Base MC3', logo_path: 'templates/leanapp/img/bases/logo-mc3.svg', ativo: 1 },
                { id: 2, codigo: 'IGN', nome: 'Base IGN', logo_path: 'templates/leanapp/img/bases/logo-ign.svg', ativo: 1 }
            ],
            obras: obras,
            producao_nos: producaoNos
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
            if (m === 'GET')
            {
                if (id)
                {
                    let found = db.producao_nos.find(function(n) { return Number(n.id) === id; });
                    if (!found) { throw new Error('Item de produção não encontrado.'); }
                    return found;
                }
                let list = db.producao_nos.slice();
                if (data && data.obra_id !== undefined && data.obra_id !== '')
                {
                    list = list.filter(function(n) { return Number(n.obra_id) === Number(data.obra_id); });
                }
                if (data && data.categoria)
                {
                    list = list.filter(function(n) { return n.categoria === String(data.categoria).toLowerCase(); });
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

                let item = {
                    id: db.seq.producao_nos++,
                    obra_id: Number((data && data.obra_id) || 0),
                    categoria: categoria,
                    parent_id: (data && data.parent_id) ? Number(data.parent_id) : null,
                    codigo: String((data && data.codigo) || '').trim(),
                    nome: nome,
                    status: String((data && data.status) || 'nao_iniciado'),
                    progresso: Math.max(0, Math.min(100, Number((data && data.progresso) || 0))),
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
                db.producao_nos[idx] = Object.assign({}, atual, {
                    categoria: String((data && data.categoria) || atual.categoria).toLowerCase(),
                    parent_id: (data && data.parent_id !== undefined) ? (data.parent_id ? Number(data.parent_id) : null) : atual.parent_id,
                    codigo: (data && data.codigo !== undefined) ? String(data.codigo).trim() : atual.codigo,
                    nome: String((data && data.nome) || atual.nome).trim(),
                    status: String((data && data.status) || atual.status),
                    progresso: (data && data.progresso !== undefined) ? Math.max(0, Math.min(100, Number(data.progresso))) : atual.progresso,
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
                AppDemoStore.saveDb(db);
                return { message: 'Item removido com sucesso.', deleted_count: ids.length };
            }
        }

        throw new Error('Endpoint demo não implementado: ' + m + ' ' + clean);
    }
}
