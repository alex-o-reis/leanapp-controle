/**
 * DashboardView — Visão Geral executiva do App Lean — Módulo Controle.
 * Alinhada ao layout oficial do App Lean (cabeçalho limpo com ?, barra de filtros em card,
 * 4 cards KPI com ícones suaves, grade 2 colunas de desempenho + resumo e consolidação inferior).
 * Construída 100% com UI.* e LeanAppRenderer (zero HTML cru).
 */
class DashboardView extends View
{
    constructor(params = {})
    {
        super(params);
        this.filtroBaseId = '';
        this.filtroObraId = '';
        this.filtroCompetencia = '';
        this.filtroCategoria = 'todas';
        this.dados = null;
        this.render();
    }

    async render()
    {
        AppApi.setPageTitle('Visão Geral', '#/dashboard');
        let r = UI.getRenderer();

        let privAtivo = typeof ProducaoView !== 'undefined' && !!ProducaoView.ocultarValores;
        let actions =
            UI.button(
                'btn-dash-privacidade',
                UI.icon(privAtivo ? 'bi-eye' : 'bi-eye-slash', 'me-1') +
                UI.span('', privAtivo ? 'Mostrar valores' : 'Ocultar valores', { id: 'label-dash-privacidade' }),
                privAtivo ? 'btn-navy btn-sm' : 'btn-outline-secondary btn-sm',
                { title: 'Desfocar valores monetários (R$) mantendo percentuais visíveis' }
            ) +
            UI.button(
                'btn-dash-lancar',
                UI.icon('bi-plus-lg', 'me-1') + 'Lançar Produção',
                'btn-primary btn-sm'
            );

        let header = r.pageHeader(
            'Visão Geral — Módulo Controle',
            'Acompanhamento físico-financeiro consolidado de produção medida por obra, frente e aba (Habitação e Infra), sem dupla contagem.',
            actions
        );

        let filtersHtml =
            r.nativeSelect('dash-filtro-base', '', [{ value: '', text: 'Todas as bases' }], false, 'form-select-sm w-auto') +
            r.nativeSelect('dash-filtro-obra', '', [{ value: '', text: 'Todas as obras' }], false, 'form-select-sm w-auto') +
            r.nativeSelect('dash-filtro-comp', '', [{ value: '', text: 'Acumulado Atual' }], false, 'form-select-sm w-auto') +
            r.nativeSelect('dash-filtro-cat', '', [
                { value: 'todas', text: 'Todas as abas', selected: true },
                { value: 'habitacao', text: 'Habitação' },
                { value: 'infra', text: 'Infra' }
            ], false, 'form-select-sm w-auto');

        let filterRight = UI.button(
            'btn-dash-ir-producao',
            UI.icon('bi-grid-1x2-fill', 'me-1') + 'Abrir Painel Completo',
            'btn-outline-primary btn-sm'
        );

        let filterBar = r.filterBar(filtersHtml, filterRight);

        let bodyHtml =
            header +
            filterBar +
            UI.div('row g-3 mb-3', '', { id: 'dash-kpis' }) +
            UI.div(
                'row g-3 mb-3',
                UI.div('col-12 col-lg-7', UI.div('', UI.div('text-center text-muted py-4', 'Carregando desempenho...'), { id: 'dash-desempenho-container' })) +
                UI.div('col-12 col-lg-5', UI.div('', UI.div('text-center text-muted py-4', 'Carregando resumo...'), { id: 'dash-resumo-container' }))
            ) +
            UI.div('mb-3', '', { id: 'dash-obras-container' });

        let rootClass = privAtivo ? 'producao-hide-values' : '';
        jQuery('.conteudo-interno').html(UI.div(rootClass, bodyHtml, { id: 'dash-root' }));

        this.bindEvents();
        await this.loadData();
    }

    bindEvents()
    {
        let self = this;
        jQuery(document).off('.dashboardView');

        jQuery(document).on('click.dashboardView', '#btn-dash-lancar', function()
        {
            if (self.filtroObraId && typeof ProducaoView !== 'undefined')
            {
                ProducaoView.ultimaObraId = Number(self.filtroObraId);
            }
            window.location.hash = '#/producao/lancamento';
        });

        jQuery(document).on('click.dashboardView', '#btn-dash-ir-producao', function()
        {
            if (self.filtroObraId && typeof ProducaoView !== 'undefined')
            {
                ProducaoView.ultimaObraId = Number(self.filtroObraId);
            }
            window.location.hash = '#/producao/' + (self.filtroCategoria || 'todas');
        });

        jQuery(document).on('click.dashboardView', '#btn-dash-privacidade', function()
        {
            let next = !(typeof ProducaoView !== 'undefined' && ProducaoView.ocultarValores);
            if (typeof ProducaoView !== 'undefined')
            {
                ProducaoView.ocultarValores = next;
            }
            jQuery('#dash-root').toggleClass('producao-hide-values', next);
            let $btn = jQuery(this);
            $btn.toggleClass('btn-navy', next).toggleClass('btn-outline-secondary', !next);
            $btn.find('i.bi').toggleClass('bi-eye', next).toggleClass('bi-eye-slash', !next);
            jQuery('#label-dash-privacidade').text(next ? 'Mostrar valores' : 'Ocultar valores');
        });

        jQuery(document).on('change.dashboardView', '#dash-filtro-base', function()
        {
            self.filtroBaseId = String(jQuery(this).val() || '');
            self.filtroObraId = '';
            self.loadData();
        });

        jQuery(document).on('change.dashboardView', '#dash-filtro-obra', function()
        {
            self.filtroObraId = String(jQuery(this).val() || '');
            self.loadData();
        });

        jQuery(document).on('change.dashboardView', '#dash-filtro-comp', function()
        {
            self.filtroCompetencia = String(jQuery(this).val() || '');
            self.loadData();
        });

        jQuery(document).on('change.dashboardView', '#dash-filtro-cat', function()
        {
            self.filtroCategoria = String(jQuery(this).val() || 'todas');
            self.loadData();
        });

        jQuery(document).on('click.dashboardView', '.dash-open-obra', function()
        {
            let oid = Number(jQuery(this).attr('data-obra-id') || 0);
            let target = String(jQuery(this).attr('data-target') || 'todas');
            if (oid > 0 && typeof ProducaoView !== 'undefined')
            {
                ProducaoView.ultimaObraId = oid;
            }
            window.location.hash = '#/producao/' + target;
        });

        jQuery(document).on('click.dashboardView', '.dash-open-cat', function()
        {
            let scope = String(jQuery(this).attr('data-scope') || 'todas');
            if (self.filtroObraId && typeof ProducaoView !== 'undefined')
            {
                ProducaoView.ultimaObraId = Number(self.filtroObraId);
            }
            window.location.hash = '#/producao/' + scope;
        });
    }

    async loadData()
    {
        let r = UI.getRenderer();
        try
        {
            let params = {};
            if (this.filtroBaseId) { params.base_id = this.filtroBaseId; }
            if (this.filtroObraId) { params.obra_id = this.filtroObraId; }
            if (this.filtroCompetencia) { params.competencia = this.filtroCompetencia; }
            if (this.filtroCategoria && this.filtroCategoria !== 'todas') { params.categoria = this.filtroCategoria; }

            let data = await AppApi.get('dashboard', params);
            this.dados = data || {};

            this.popularFiltros();
            this.atualizarTopbarBase();
            this.renderKpis();
            this.renderDesempenho();
            this.renderResumoMedicao();
            this.renderConsolidadoObras();
        }
        catch (err)
        {
            jQuery('#dash-obras-container').html(
                r.card(
                    UI.icon('bi-exclamation-triangle me-1 text-danger') + 'Erro ao carregar dados',
                    r.emptyState('bi-exclamation-triangle', 'Falha ao carregar', 'Verifique se a kore-api está ativa.')
                )
            );
        }
    }

    popularFiltros()
    {
        let bases = Array.isArray(this.dados.por_base) ? this.dados.por_base : [];
        let obras = Array.isArray(this.dados.obras) ? this.dados.obras : [];
        let comps = Array.isArray(this.dados.competencias) ? this.dados.competencias : [];
        let self = this;

        let baseOpts = [UI.element('option', { value: '' }, 'Todas as bases')];
        bases.forEach(function(b)
        {
            let attrs = { value: String(b.id) };
            if (String(self.filtroBaseId) === String(b.id)) { attrs.selected = 'selected'; }
            baseOpts.push(UI.element('option', attrs, AppApi.esc(b.codigo + ' · ' + b.nome)));
        });
        jQuery('#dash-filtro-base').html(baseOpts.join(''));

        let obrasFiltradas = obras.filter(function(o)
        {
            return !self.filtroBaseId || String(o.base_id) === String(self.filtroBaseId);
        });
        let obraOpts = [UI.element('option', { value: '' }, 'Todas as obras (' + obrasFiltradas.length + ')')];
        obrasFiltradas.forEach(function(o)
        {
            let attrs = { value: String(o.id) };
            if (String(self.filtroObraId) === String(o.id)) { attrs.selected = 'selected'; }
            let lbl = (o.base_codigo ? '[' + o.base_codigo + '] ' : '') + o.nome;
            obraOpts.push(UI.element('option', attrs, AppApi.esc(lbl)));
        });
        jQuery('#dash-filtro-obra').html(obraOpts.join(''));

        let compOpts = [UI.element('option', { value: '' }, 'Competência: Acumulado Atual')];
        comps.forEach(function(c)
        {
            let attrs = { value: c };
            if (self.filtroCompetencia === c) { attrs.selected = 'selected'; }
            compOpts.push(UI.element('option', attrs, 'Competência: ' + AppApi.formatCompetencia(c)));
        });
        jQuery('#dash-filtro-comp').html(compOpts.join(''));
        jQuery('#dash-filtro-cat').val(this.filtroCategoria || 'todas');
    }

    atualizarTopbarBase()
    {
        let bases = Array.isArray(this.dados.por_base) ? this.dados.por_base : [];
        let obras = Array.isArray(this.dados.obras) ? this.dados.obras : [];
        let codigo = 'CONTROLE';

        if (this.filtroObraId)
        {
            let ob = obras.find(function(o) { return String(o.id) === String(this.filtroObraId); }.bind(this));
            if (ob && ob.base_codigo) { codigo = ob.base_codigo; }
        }
        else if (this.filtroBaseId)
        {
            let ba = bases.find(function(b) { return String(b.id) === String(this.filtroBaseId); }.bind(this));
            if (ba && ba.codigo) { codigo = ba.codigo; }
        }
        else if (bases.length)
        {
            codigo = bases.map(function(b) { return b.codigo; }).slice(0, 2).join(' · ');
        }

        jQuery('#leanapp-topbar-base').text(codigo);
    }

    renderKpis()
    {
        let r = UI.getRenderer();
        let prod = this.dados.producao_resumo || {};
        let medido = Number(prod.valor_medido_acumulado || 0);
        let orcado = Number(prod.valor_orcado || 0);
        let mes = Number(prod.valor_medido_mes || 0);
        let pct = Number(prod.percentual || 0);
        let compTxt = prod.competencia_ativa ? AppApi.formatCompetencia(prod.competencia_ativa) : 'Acumulado';

        let medidoEl = UI.span('producao-kpi-value-fluid producao-sensitive d-block', AppApi.formatMoeda(medido));
        let orcadoEl = UI.span('producao-kpi-value-fluid producao-sensitive d-block', AppApi.formatMoeda(orcado));
        let pctEl = UI.span('producao-kpi-value-fluid d-block', orcado > 0 ? AppApi.formatNota(pct) : '—');
        let mesEl = UI.span('producao-kpi-value-fluid producao-sensitive d-block', mes > 0 ? AppApi.formatMoeda(mes) : '—');

        let kpis =
            UI.div('col-12 col-sm-6 col-xl-3', r.kpiCard({
                label: 'Valor Medido Acumulado',
                value: medidoEl,
                icon: 'bi-graph-up-arrow',
                tone: 'warning',
                subtitle: 'Valor da produção até a data'
            })) +
            UI.div('col-12 col-sm-6 col-xl-3', r.kpiCard({
                label: 'Orçamento das Frentes',
                value: orcadoEl,
                icon: 'bi-award',
                tone: 'navy',
                subtitle: (prod.total_frentes || 0) + ' frentes · ' + (prod.total_tarefas || 0) + ' tarefas'
            })) +
            UI.div('col-12 col-sm-6 col-xl-3', r.kpiCard({
                label: 'Parcela do Orçamento Medida',
                value: pctEl,
                icon: 'bi-clipboard-check',
                tone: 'info',
                subtitle: 'Medição acumulada ÷ orçamento'
            })) +
            UI.div('col-12 col-sm-6 col-xl-3', r.kpiCard({
                label: 'Produção no Mês',
                value: mesEl,
                icon: 'bi-calendar2-check',
                tone: 'success',
                subtitle: mes > 0 ? ('Competência ' + compTxt) : ('Sem valor mensal · ' + compTxt)
            }));

        jQuery('#dash-kpis').html(kpis);
    }

    renderDesempenho()
    {
        let r = UI.getRenderer();
        let porObra = Array.isArray(this.dados.por_obra) ? this.dados.por_obra : [];
        let porFrente = Array.isArray(this.dados.por_frente) ? this.dados.por_frente : [];
        let modoFrentes = !!(this.filtroObraId || porObra.length === 1);

        let titulo = modoFrentes
            ? (UI.icon('bi-bar-chart-fill me-2 text-dark') + 'Avanço por Frente')
            : (UI.icon('bi-bar-chart-fill me-2 text-dark') + 'Desempenho por Obra');

        let lista = modoFrentes ? porFrente : porObra;
        if (!lista.length)
        {
            let acao = UI.button('btn-dash-empty-lancar', UI.icon('bi-plus-lg', 'me-1') + 'Lançar primeira produção', 'btn-primary btn-sm dash-open-obra', { 'data-target': 'lancamento' });
            jQuery('#dash-desempenho-container').html(
                r.card(titulo, r.emptyState('bi-bar-chart', 'Sem medições no filtro selecionado', '', acao), '', 'h-100')
            );
            return;
        }

        let rowsHtml = lista.map(function(item)
        {
            let pct = Number(item.percentual || 0);
            let isOver = pct > 100.05;
            let widthBar = Math.max(0, Math.min(100, pct));
            let fillClass = 'producao-bar-fill' + (isOver ? ' is-over' : (pct <= 0 ? ' is-muted' : ''));
            let badgeText = modoFrentes
                ? (item.categoria === 'infra' ? 'Infra' : 'Habitação')
                : (item.base_codigo || 'Obra');
            let badgeTone = modoFrentes
                ? (item.categoria === 'infra' ? 'info' : 'navy')
                : 'navy';
            let codeEl = modoFrentes && item.codigo ? UI.span('producao-tree-code', AppApi.esc(item.codigo)) : '';
            let targetObraId = modoFrentes ? item.obra_id : item.id;
            let targetScope = modoFrentes ? item.categoria : 'todas';

            let topLine = UI.div(
                'producao-frente-top',
                UI.div(
                    'producao-frente-title-wrap',
                    codeEl +
                    r.statusBadge(AppApi.esc(badgeText), badgeTone, 'producao-count-pill') +
                    UI.span('producao-frente-name', AppApi.esc(item.nome), { title: item.nome })
                ) +
                UI.div(
                    'producao-frente-metrics',
                    UI.span('producao-frente-valor producao-sensitive', AppApi.formatMoeda(item.medido)) +
                    UI.span('producao-frente-pct' + (isOver ? ' is-over' : ''), item.orcado > 0 ? (AppApi.formatNota(pct) + ' do orçado') : '— do orçado')
                )
            );

            let barLine = UI.div(
                'producao-bar-track',
                UI.div(fillClass, '', { style: 'width: ' + widthBar.toFixed(1) + '%' })
            );

            return UI.div(
                'producao-frente-row dash-open-obra',
                topLine + barLine,
                { 'data-obra-id': String(targetObraId), 'data-target': targetScope, title: 'Clique para abrir detalhamento em Produção Acumulada' }
            );
        }).join('');

        jQuery('#dash-desempenho-container').html(
            r.card(titulo, UI.div('producao-frente-list', rowsHtml), '', 'h-100')
        );
    }

    renderResumoMedicao()
    {
        let r = UI.getRenderer();
        let prod = this.dados.producao_resumo || {};
        let porCat = this.dados.por_categoria || {};
        let hab = porCat.habitacao || { orcado: 0, medido: 0, percentual: 0, tarefas: 0 };
        let inf = porCat.infra || { orcado: 0, medido: 0, percentual: 0, tarefas: 0 };
        let pctGeral = Number(prod.percentual || 0);
        let toneGeral = pctGeral > 100.05 ? 'warning' : 'success';

        let titulo = UI.icon('bi-pie-chart-fill me-2 text-dark') + 'Resumo da Medição';

        if (!Number(prod.total_tarefas || 0) && !Number(hab.tarefas || 0) && !Number(inf.tarefas || 0))
        {
            jQuery('#dash-resumo-container').html(
                r.card(titulo, r.emptyState('bi-clipboard-data', 'Sem medições consolidadas no filtro'), '', 'h-100')
            );
            return;
        }

        let leadHtml = UI.div(
            'mb-3',
            UI.div(
                'd-flex align-items-center justify-content-between mb-1',
                UI.small('Produção acumulada em relação ao orçamento', 'text-muted fw-medium') +
                UI.strong(Number(prod.valor_orcado || 0) > 0 ? AppApi.formatNota(pctGeral) : '—', 'text-primary producao-tabular')
            ) +
            r.leanProgress(Math.min(100, pctGeral), toneGeral, '9px')
        );

        let buildRow = function(scopeKey, label, icon, tone, m)
        {
            return UI.div(
                'producao-split-item dash-open-cat' + (this.filtroCategoria === scopeKey ? ' is-active' : ''),
                UI.div(
                    'd-flex align-items-center justify-content-between gap-2 mb-1',
                    UI.div(
                        'd-flex align-items-center gap-2',
                        UI.icon(icon, 'producao-section-icon-' + tone) +
                        UI.strong(label, 'small text-dark') +
                        UI.small('· ' + (m.tarefas || 0) + ' tarefas', 'text-muted')
                    ) +
                    r.statusBadge(m.orcado > 0 ? AppApi.formatNota(m.percentual) : '—', m.percentual > 100.05 ? 'warning' : tone, 'producao-count-pill')
                ) +
                UI.div(
                    'd-flex align-items-center justify-content-between small text-muted producao-tabular',
                    UI.span('producao-sensitive fw-semibold text-dark', AppApi.formatMoeda(m.medido)) +
                    UI.span('producao-sensitive', 'de ' + AppApi.formatMoeda(m.orcado))
                ),
                { 'data-scope': scopeKey, title: 'Abrir aba ' + label }
            );
        }.bind(this);

        let statusBar = UI.div(
            'd-flex align-items-center flex-wrap gap-1 mt-3 pt-2 border-top',
            r.statusBadge((prod.concluidas || 0) + ' concl.', 'success', 'producao-count-pill') +
            r.statusBadge((prod.em_andamento || 0) + ' andam.', 'info', 'producao-count-pill') +
            (Number(prod.atrasadas || 0) > 0 ? r.statusBadge(prod.atrasadas + ' atras.', 'danger', 'producao-count-pill') : '') +
            r.statusBadge((prod.nao_iniciadas || 0) + ' não inic.', 'secondary', 'producao-count-pill')
        );

        let nota = UI.small(
            'Consolidado pelas atividades finais para evitar dupla contagem entre grupos e tarefas.',
            'text-muted d-block mt-2'
        );

        jQuery('#dash-resumo-container').html(
            r.card(
                titulo,
                leadHtml +
                UI.div('producao-resumo-split', buildRow('habitacao', 'Habitação', 'bi-house-door-fill', 'navy', hab) + buildRow('infra', 'Infra', 'bi-signpost-split-fill', 'info', inf)) +
                statusBar +
                nota,
                '',
                'h-100'
            )
        );
    }

    renderConsolidadoObras()
    {
        let r = UI.getRenderer();
        let porObra = Array.isArray(this.dados.por_obra) ? this.dados.por_obra : [];
        let porBase = Array.isArray(this.dados.por_base) ? this.dados.por_base : [];
        let prod = this.dados.producao_resumo || {};

        let baseMap = {};
        porBase.forEach(function(b) { baseMap[String(b.id)] = b; });

        let pillTotal = r.statusBadge(
            'Total: ' + porObra.length + ' obra(s) · ' + (prod.total_tarefas || 0) + ' tarefa(s)',
            'primary',
            'producao-count-pill'
        );

        let titulo = UI.icon('bi-building-check me-2 text-primary') + 'Consolidado de Produção por Obra';

        if (!porObra.length)
        {
            jQuery('#dash-obras-container').html(
                r.card(titulo, r.emptyState('bi-building', 'Nenhuma obra encontrada no filtro selecionado'), '', '', pillTotal)
            );
            return;
        }

        let rows = porObra.map(function(o)
        {
            let baseObj = baseMap[String(o.base_id)] || { codigo: o.base_codigo };
            let logoUrl = AppApi.getBaseLogoUrl(baseObj);
            let pct = Number(o.percentual || 0);
            let tone = pct > 100.05 ? 'warning' : (pct >= 100 ? 'success' : 'primary');

            let acoes = r.tableActions(
                UI.button('', UI.icon('bi-grid-1x2-fill', 'me-1') + 'Painel', 'btn-outline-primary btn-sm dash-open-obra', { 'data-obra-id': String(o.id), 'data-target': 'todas', title: 'Abrir Produção Acumulada' }) +
                UI.button('', UI.icon('bi-house-door-fill'), 'btn-outline-secondary btn-sm dash-open-obra', { 'data-obra-id': String(o.id), 'data-target': 'habitacao', title: 'Abrir Habitação' }) +
                UI.button('', UI.icon('bi-signpost-split-fill'), 'btn-outline-secondary btn-sm dash-open-obra', { 'data-obra-id': String(o.id), 'data-target': 'infra', title: 'Abrir Infra' }) +
                UI.button('', UI.icon('bi-pencil-square'), 'btn-primary btn-sm dash-open-obra', { 'data-obra-id': String(o.id), 'data-target': 'lancamento', title: 'Lançar Produção' })
            );

            return UI.tr(
                UI.td(
                    UI.div('d-flex align-items-center gap-2',
                        UI.img(logoUrl, AppApi.esc(o.base_codigo || 'Base'), 'leanapp-base-logo-thumb') +
                        r.statusBadge(AppApi.esc(o.base_codigo || '—'), 'navy')
                    )
                ) +
                UI.td(
                    UI.strong(AppApi.esc(o.nome), 'd-block text-dark') +
                    UI.small(AppApi.esc(o.coordenador || '—'), 'text-muted')
                ) +
                UI.td(UI.span('producao-tabular', (o.frentes || 0) + ' / ' + (o.tarefas || 0)), 'text-center') +
                UI.td(UI.span('producao-sensitive producao-tabular fw-semibold text-dark', AppApi.formatMoeda(o.medido)), 'text-end') +
                UI.td(UI.span('producao-sensitive producao-tabular text-muted', AppApi.formatMoeda(o.orcado)), 'text-end') +
                UI.td(
                    UI.div('d-flex align-items-center gap-2',
                        UI.div('flex-grow-1', r.leanProgress(Math.min(100, pct), tone, '7px'), { style: 'min-width: 70px;' }) +
                        UI.small(o.orcado > 0 ? AppApi.formatNota(pct) : '—', 'fw-semibold producao-tabular text-muted')
                    )
                ) +
                UI.td(acoes, 'text-end no-print')
            );
        }).join('');

        let tableHtml = UI.div(
            'table-responsive',
            UI.table(
                UI.thead(UI.tr(
                    UI.th('Base') +
                    UI.th('Obra / Coordenador') +
                    UI.th('Frentes / Tarefas', 'text-center') +
                    UI.th('Medido Acumulado', 'text-end') +
                    UI.th('Orçado', 'text-end') +
                    UI.th('% do Orçamento') +
                    UI.th('Ações', 'text-end no-print')
                )) +
                UI.tbody(rows),
                'table table-sm table-hover align-middle mb-0'
            )
        );

        jQuery('#dash-obras-container').html(r.card(titulo, tableHtml, '', '', pillTotal));
    }
}
