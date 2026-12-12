/**
 * DashboardView — Visão Geral inicial do módulo LeanApp Controle.
 * Construída 100% com UI.* e LeanAppRenderer (zero HTML cru).
 */
class DashboardView extends View
{
    constructor(params = {})
    {
        super(params);
        this.render();
    }

    async render()
    {
        AppApi.setPageTitle('Visão Geral', '#/dashboard');
        let r = UI.getRenderer();

        let actions = UI.button('btn-dash-obras', UI.icon('bi-building') + ' Gerenciar Bases e Obras', 'btn-outline-primary btn-sm');

        let html =
            r.pageHeader('LeanApp Controle — Visão Geral', 'Controle de Obras · Ambiente pronto para evolução com IA', actions) +
            UI.div('row g-3 mb-4', '', { id: 'dash-kpis' }) +
            UI.row(
                UI.col('col-12 col-lg-7 mb-4',
                    UI.card(
                        UI.icon('bi-building me-1') + ' Bases e Obras Cadastradas',
                        UI.div('', UI.div('text-center text-muted py-4', 'Carregando dados...'), { id: 'dash-obras-container' }),
                        ''
                    )
                ) +
                UI.col('col-12 col-lg-5 mb-4',
                    UI.card(
                        UI.icon('bi-stars me-1') + ' Próximas Evoluções com IA',
                        UI.div('', '', { id: 'dash-ai-guide' }),
                        ''
                    )
                )
            );

        jQuery('.conteudo-interno').html(html);
        this.bindEvents();
        await this.loadData();
    }

    bindEvents()
    {
        jQuery('#btn-dash-obras').off('click').on('click', function()
        {
            window.location.hash = '#/obras';
        });
    }

    async loadData()
    {
        let r = UI.getRenderer();
        try
        {
            let data = await AppApi.get('dashboard');
            let resumo = data.resumo || {};
            let porBase = Array.isArray(data.por_base) ? data.por_base : [];
            let obras = Array.isArray(data.obras) ? data.obras : [];

            let kpis =
                UI.col('col-6 col-xl-3', r.kpiCard({ label: 'Bases Ativas', value: String(resumo.bases_ativas || 0), icon: 'bi-diagram-3', tone: 'primary', subtitle: (resumo.total_bases || 0) + ' cadastradas' })) +
                UI.col('col-6 col-xl-3', r.kpiCard({ label: 'Obras Ativas', value: String(resumo.obras_ativas || 0), icon: 'bi-building-check', tone: 'success', subtitle: (resumo.total_obras || 0) + ' no total' })) +
                UI.col('col-6 col-xl-3', r.kpiCard({ label: 'Módulo', value: 'Controle de Obras', icon: 'bi-sliders', tone: 'navy', subtitle: 'Kore + SQLite' })) +
                UI.col('col-6 col-xl-3', r.kpiCard({ label: 'Branch de Trabalho', value: 'engenheiro', icon: 'bi-git', tone: 'warning', subtitle: 'Pronto para evoluir' }));

            jQuery('#dash-kpis').html(kpis);

            if (!obras.length)
            {
                jQuery('#dash-obras-container').html(r.emptyState('bi-building', 'Nenhuma obra cadastrada', 'Cadastre bases e obras em Bases e Obras.'));
            }
            else
            {
                let baseMap = {};
                porBase.forEach(function(b)
                {
                    baseMap[String(b.id)] = b;
                });

                let rows = obras.map(function(o)
                {
                    let baseObj = baseMap[String(o.base_id)] || { codigo: o.base_codigo };
                    let logoUrl = AppApi.getBaseLogoUrl(baseObj);
                    let badge = Number(o.ativo) === 1 ? r.statusBadge('Ativa', 'success') : r.statusBadge('Inativa', 'secondary');

                    return UI.tr(
                        UI.td(
                            UI.div('d-flex align-items-center gap-2',
                                UI.img(logoUrl, AppApi.esc(o.base_codigo || 'Base'), 'leanapp-base-logo-thumb') +
                                r.statusBadge(AppApi.esc(o.base_codigo || '—'), 'navy')
                            )
                        ) +
                        UI.td(UI.strong(AppApi.esc(o.nome))) +
                        UI.td(AppApi.esc(o.coordenador || '—')) +
                        UI.td(badge)
                    );
                }).join('');

                let tableHtml = UI.div('table-responsive',
                    UI.table(
                        UI.thead(UI.tr(UI.th('Base') + UI.th('Obra') + UI.th('Coordenador') + UI.th('Status'))) +
                        UI.tbody(rows),
                        'table table-sm table-hover align-middle mb-0'
                    )
                );
                jQuery('#dash-obras-container').html(tableHtml);
            }

            let sugestoes = ['Cronograma físico e marcos', 'Curva S / Avanço físico por obra', 'Diário de obra / Apontamentos', 'Desvios e planos de recuperação'];
            let listItems = sugestoes.map(function(item)
            {
                return UI.li(UI.icon('bi-check2-circle text-primary me-2') + AppApi.esc(item), 'list-group-item px-0 border-0 py-1');
            }).join('');

            let aiHtml =
                UI.p('Este starter já vem com Bases, Obras, SQLite e identidade visual LeanApp prontos. Sugestões de primeiras telas para pedir à IA em Controle de Obras:', 'text-muted small mb-3') +
                UI.ul(listItems, 'list-group list-group-flush mb-0');

            jQuery('#dash-ai-guide').html(aiHtml);
        }
        catch (err)
        {
            jQuery('#dash-obras-container').html(r.emptyState('bi-exclamation-triangle', 'Falha ao carregar', 'Verifique se a kore-api está ativa.'));
        }
    }
}
