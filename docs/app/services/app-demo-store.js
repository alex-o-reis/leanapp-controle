/**
 * AppDemoStore — Backend simulado em localStorage para demonstração estática (GitHub Pages).
 * Ativado somente quando window.KORE_STATIC_DEMO === true.
 */
class AppDemoStore
{
    static STORAGE_KEY = 'leanapp_controle_demo_db_v1';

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
                    return parsed;
                }
            }
            catch (e) {}
        }

        let db = {
            seq: { bases: 3, obras: 5 },
            bases: [
                { id: 1, codigo: 'MC3', nome: 'Base MC3', logo_path: 'templates/leanapp/img/bases/logo-mc3.svg', ativo: 1 },
                { id: 2, codigo: 'IGN', nome: 'Base IGN', logo_path: 'templates/leanapp/img/bases/logo-ign.svg', ativo: 1 }
            ],
            obras: [
                { id: 1, base_id: 1, nome: 'Morada do Sol', coordenador: 'Carlos Alexandre Azevedo Genovez', gerente: 'Gerente Morada do Sol', meta_percentual: 95, ativo: 1 },
                { id: 2, base_id: 1, nome: 'Parque Pontal', coordenador: 'Carlos Alexandre Azevedo Genovez', gerente: 'Gerente Parque Pontal', meta_percentual: 95, ativo: 1 },
                { id: 3, base_id: 1, nome: 'Unik Imigrantes', coordenador: 'Carlos Alexandre Azevedo Genovez', gerente: 'Gerente Unik Imigrantes', meta_percentual: 95, ativo: 1 },
                { id: 4, base_id: 2, nome: 'Lumy Brick', coordenador: 'Coordenação IGN', gerente: 'Gerente Lumy Brick', meta_percentual: 95, ativo: 1 }
            ]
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
        let parts = clean.split('?')[0].split('/');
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
                AppDemoStore.saveDb(db);
                return { message: 'Obra removida com sucesso.' };
            }
        }

        throw new Error('Endpoint demo não implementado: ' + m + ' ' + clean);
    }
}
