/**
 * ProducaoLancadaView — Painel "Produção Lançada" (#/producao/lancada).
 *
 * Banco de dados histórico e monitoramento mês a mês das produções lançadas,
 * com gráfico combinado (Barras Mensais Habitação/Infra + Curva S Acumulada %),
 * tabela resumo por competência, histórico detalhado pesquisável/editável e
 * exportação Excel (.xlsx) para qualquer pasta.
 *
 * Construída 100% via UI.* e LeanAppRenderer (zero HTML cru).
 */
class ProducaoLancadaView extends View
{
    constructor(params = {})
    {
        super(params);
        this.obras = [];
        this.obraIdSelecionada = null;
        this.resumo = null;
        this.lancamentos = [];
        this.chartInstance = null;
        this.filtroComp = 'todas';
        this.filtroCat = 'todas';
        this.filtroBusca = '';
        this.limiteHistorico = 20;

        this.renderShell();
        this.carregarInicial();
    }

    getObraAtual()
    {
        let id = Number(this.obraIdSelecionada || 0);
        return this.obras.find(function(o) { return Number(o.id) === id; }) || null;
    }

    /**
     * Renderiza o esqueleto do painel Produção Lançada.
     */
    renderShell()
    {
        let r = UI.getRenderer();
        AppApi.setPageTitle('Produção Lançada', '#/producao/lancada');

        let privLabel = ProducaoView.ocultarValores ? 'Mostrar valores' : 'Ocultar valores';
        let privIcon = ProducaoView.ocultarValores ? 'bi-eye' : 'bi-eye-slash';

        let headerActions =
            UI.div('d-flex align-items-center gap-2',
                UI.span('small fw-semibold text-muted d-none d-sm-inline', 'Obra:') +
                r.nativeSelect('lancada-obra-select', '', [{ value: '', text: 'Carregando obras...' }], false, 'form-select-sm producao-obra-select')
            ) +
            UI.button(
                'btn-lancada-privacidade',
                UI.icon(privIcon, 'me-1') + UI.span('', privLabel, { id: 'label-lancada-privacidade' }),
                ProducaoView.ocultarValores ? 'btn-navy btn-sm' : 'btn-outline-secondary btn-sm',
                { title: 'Desfocar valores em R$' }
            ) +
            UI.href(
                UI.icon('bi-pencil-square', 'me-1') + 'Lançar Mês',
                '#/producao/lancamento',
                '_self',
                'btn btn-primary btn-sm'
            ) +
            UI.button(
                'btn-lancada-excel',
                UI.icon('bi-file-earmark-excel', 'me-1') + 'Excel',
                'btn-outline-success btn-sm',
                { title: 'Exportar histórico mês a mês em Excel (.xlsx) escolhendo qualquer pasta' }
            ) +
            UI.button(
                'btn-lancada-imprimir',
                UI.icon('bi-printer'),
                'btn-outline-secondary btn-sm',
                { title: 'Imprimir relatório de Produção Lançada' }
            );

        let printHeaderSlot = UI.div('', '', { id: 'lancada-print-header' });
        let header = r.pageHeader(
            'Produção Lançada',
            'Monitoramento mês a mês e banco de dados histórico de todas as produções lançadas que alimentam Consolidado, Habitação e Infra.',
            headerActions
        );

        let kpiRow = UI.div('row g-3 mb-3', '', { id: 'lancada-kpis' });

        // Linha analítica: Gráfico Curva S + Barras Mensais (8 cols) + Resumo por Mês (4 cols)
        let chartRow = UI.div(
            'row g-3 mb-3',
            UI.div('col-12 col-xl-8', UI.div('', '', { id: 'lancada-chart-container' })) +
            UI.div('col-12 col-xl-4', UI.div('', '', { id: 'lancada-meses-resumo-container' }))
        );

        let compTableSlot = UI.div('mb-3', '', { id: 'lancada-comp-table-container' });
        let histTableSlot = UI.div('mb-3', '', { id: 'lancada-hist-table-container' });
        let printFooterSlot = UI.div('', '', { id: 'lancada-print-footer' });

        // Modal de edição de lançamento individual
        let modalBody =
            UI.hidden('edit-lanc-id', '') +
            UI.div('alert alert-light border py-2 px-3 mb-3 small', '', { id: 'edit-lanc-item-info' }) +
            UI.div(
                'row g-2',
                UI.col(4, UI.input('month', 'edit-lanc-comp', true, 'Competência', '')) +
                UI.col(4, UI.input('number', 'edit-lanc-valor', true, 'Valor no Mês (R$)', '0', false, '', null, 0, 999999999, 0.01)) +
                UI.col(4, UI.input('date', 'edit-lanc-data', false, 'Data do Apontamento', ''))
            ) +
            UI.input('text', 'edit-lanc-resp', false, 'Responsável', '') +
            UI.textarea('Observações', 'edit-lanc-obs', 2, '');

        let modalFooter =
            UI.button('btn-edit-lanc-cancel', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-edit-lanc-salvar', 'Salvar Alteração', 'btn-primary');

        let modalEdit = UI.modal('modal-editar-lancamento', 'Editar Lançamento Mensal', modalBody, modalFooter, 'modal-lg');

        let rootClass = 'leanapp-has-print-header' + (ProducaoView.ocultarValores ? ' producao-hide-values' : '');
        jQuery('.conteudo-interno').html(
            UI.div(rootClass, printHeaderSlot + header + kpiRow + chartRow + compTableSlot + histTableSlot + printFooterSlot + modalEdit, { id: 'lancada-root' })
        );
        this.bindEvents();
    }

    /**
     * Registra eventos com namespace .producaoLancadaView.
     */
    bindEvents()
    {
        let self = this;
        jQuery(document).off('.producaoLancadaView');

        jQuery(document).on('change.producaoLancadaView', '#lancada-obra-select', function()
        {
            let novaObra = Number(jQuery(this).val() || 0);
            if (novaObra > 0)
            {
                self.obraIdSelecionada = novaObra;
                ProducaoView.ultimaObraId = novaObra;
                self.filtroComp = 'todas';
                self.limiteHistorico = 20;
                self.carregarDados();
            }
        });

        jQuery(document).on('click.producaoLancadaView', '#btn-lancada-privacidade', function()
        {
            ProducaoView.ocultarValores = !ProducaoView.ocultarValores;
            jQuery('#lancada-root').toggleClass('producao-hide-values', ProducaoView.ocultarValores);
            let $btn = jQuery(this);
            $btn.toggleClass('btn-navy', ProducaoView.ocultarValores);
            $btn.toggleClass('btn-outline-secondary', !ProducaoView.ocultarValores);
            $btn.find('i.bi')
                .toggleClass('bi-eye', ProducaoView.ocultarValores)
                .toggleClass('bi-eye-slash', !ProducaoView.ocultarValores);
            jQuery('#label-lancada-privacidade').text(ProducaoView.ocultarValores ? 'Mostrar valores' : 'Ocultar valores');
        });

        jQuery(document).on('click.producaoLancadaView', '#btn-lancada-excel', function()
        {
            self.exportarExcelHistorico();
        });

        jQuery(document).on('click.producaoLancadaView', '#btn-lancada-imprimir', function()
        {
            self.renderPrintChrome();
            window.print();
        });

        // Abrir competência diretamente no painel Consolidado (#/producao/todas)
        jQuery(document).on('click.producaoLancadaView', '.btn-abrir-comp-consolidado', function()
        {
            let comp = String(jQuery(this).attr('data-comp') || '');
            ProducaoView.ultimaObraId = self.obraIdSelecionada;
            ProducaoView.ultimaCompetenciaFiltro = comp;
            window.location.hash = '#/producao/todas';
        });

        // Abrir competência diretamente na tela Lançamento de Produção (#/producao/lancamento)
        jQuery(document).on('click.producaoLancadaView', '.btn-editar-comp-lancamento', function()
        {
            let comp = String(jQuery(this).attr('data-comp') || '');
            ProducaoView.ultimaObraId = self.obraIdSelecionada;
            ProducaoLancamentoView.ultimaCompetencia = comp;
            window.location.hash = '#/producao/lancamento';
        });

        // Filtrar tabela histórica clicando na linha da competência
        jQuery(document).on('click.producaoLancadaView', '.btn-filtrar-comp-hist', function()
        {
            let comp = String(jQuery(this).attr('data-comp') || 'todas');
            self.filtroComp = (self.filtroComp === comp) ? 'todas' : comp;
            self.limiteHistorico = 20;
            self.renderHistorico();
        });

        // Excluir competência inteira
        jQuery(document).on('click.producaoLancadaView', '.btn-excluir-comp', function()
        {
            let comp = String(jQuery(this).attr('data-comp') || '');
            if (!comp) { return; }
            AppApi.confirm(
                'Excluir Competência ' + AppApi.formatCompetencia(comp, true),
                'Deseja remover todos os lançamentos de ' + AppApi.formatCompetencia(comp, true) + '? Os acumulados em Consolidado, Habitação e Infra serão recalculados automaticamente.',
                async function()
                {
                    try
                    {
                        await AppApi.post('lancamentos/excluir_competencia', {
                            obra_id: self.obraIdSelecionada,
                            competencia: comp
                        });
                        AppApi.toast('Competência removida e acumulados recalculados!', 'success');
                        await self.carregarDados();
                    }
                    catch (err) {}
                }
            );
        });

        // Filtros do histórico detalhado
        jQuery(document).on('input.producaoLancadaView', '#lancada-hist-busca', function()
        {
            self.filtroBusca = String(jQuery(this).val() || '').trim().toLowerCase();
            self.limiteHistorico = 20;
            self.renderHistorico(true);
        });

        jQuery(document).on('change.producaoLancadaView', '#lancada-hist-comp', function()
        {
            self.filtroComp = String(jQuery(this).val() || 'todas');
            self.limiteHistorico = 20;
            self.renderHistorico(true);
        });

        jQuery(document).on('change.producaoLancadaView', '#lancada-hist-cat', function()
        {
            self.filtroCat = String(jQuery(this).val() || 'todas');
            self.limiteHistorico = 20;
            self.renderHistorico(true);
        });

        jQuery(document).on('click.producaoLancadaView', '#btn-lancada-hist-mais', function()
        {
            self.limiteHistorico += 20;
            self.renderHistorico(true);
        });

        // Editar lançamento individual
        jQuery(document).on('click.producaoLancadaView', '.btn-editar-lanc-item', function()
        {
            let id = Number(jQuery(this).attr('data-id') || 0);
            let lanc = self.lancamentos.find(function(l) { return Number(l.id) === id; });
            if (!lanc) { return; }

            jQuery('#edit-lanc-id').val(String(lanc.id));
            jQuery('#edit-lanc-item-info').text((lanc.codigo ? lanc.codigo + ' — ' : '') + lanc.item_nome + ' (' + (lanc.categoria === 'infra' ? 'Infra' : 'Habitação') + ')');
            jQuery('#edit-lanc-comp').val(lanc.competencia || '');
            jQuery('#edit-lanc-valor').val(Number(lanc.valor_mes || 0).toFixed(2));
            jQuery('#edit-lanc-data').val(lanc.data_lancamento || AppApi.todayIso());
            jQuery('#edit-lanc-resp').val(lanc.responsavel || '');
            jQuery('#edit-lanc-obs').val(lanc.observacoes || '');
            UI.showModal('modal-editar-lancamento');
        });

        jQuery(document).on('click.producaoLancadaView', '#btn-edit-lanc-salvar', async function()
        {
            let id = Number(jQuery('#edit-lanc-id').val() || 0);
            if (!id) { return; }
            try
            {
                await AppApi.put('lancamentos/' + id, {
                    competencia: String(jQuery('#edit-lanc-comp').val() || ''),
                    valor_mes: AppApi.parseMoney(jQuery('#edit-lanc-valor').val()),
                    data_lancamento: String(jQuery('#edit-lanc-data').val() || ''),
                    responsavel: String(jQuery('#edit-lanc-resp').val() || '').trim(),
                    observacoes: String(jQuery('#edit-lanc-obs').val() || '').trim()
                });
                UI.hideModal('modal-editar-lancamento');
                AppApi.toast('Lançamento atualizado e painéis sincronizados!', 'success');
                await self.carregarDados();
            }
            catch (err) {}
        });

        // Excluir lançamento individual
        jQuery(document).on('click.producaoLancadaView', '.btn-excluir-lanc-item', function()
        {
            let id = Number(jQuery(this).attr('data-id') || 0);
            let lanc = self.lancamentos.find(function(l) { return Number(l.id) === id; });
            if (!lanc) { return; }

            AppApi.confirm(
                'Excluir Lançamento',
                'Deseja excluir o lançamento de ' + AppApi.formatCompetencia(lanc.competencia) + ' do item "' + lanc.item_nome + '"?',
                async function()
                {
                    try
                    {
                        await AppApi.del('lancamentos/' + lanc.id);
                        AppApi.toast('Lançamento removido e acumulado recalculado!', 'success');
                        await self.carregarDados();
                    }
                    catch (err) {}
                }
            );
        });
    }

    async carregarInicial()
    {
        let r = UI.getRenderer();
        try
        {
            let obras = await AppApi.get('obras');
            this.obras = Array.isArray(obras) ? obras : [];
            if (!this.obras.length)
            {
                jQuery('#lancada-obra-select').html(UI.element('option', { value: '' }, 'Nenhuma obra cadastrada'));
                jQuery('#lancada-comp-table-container').html(r.emptyState('bi-building', 'Nenhuma obra cadastrada'));
                return;
            }

            let optsHtml = this.obras.map(function(o)
            {
                let label = (o.base_codigo ? '[' + o.base_codigo + '] ' : '') + o.nome;
                return UI.element('option', { value: String(o.id) }, AppApi.esc(label));
            }).join('');
            jQuery('#lancada-obra-select').html(optsHtml);

            let obraSalva = ProducaoView.ultimaObraId && this.obras.some(function(o) { return Number(o.id) === Number(ProducaoView.ultimaObraId); });
            this.obraIdSelecionada = obraSalva ? Number(ProducaoView.ultimaObraId) : Number(this.obras[0].id);
            ProducaoView.ultimaObraId = this.obraIdSelecionada;
            jQuery('#lancada-obra-select').val(String(this.obraIdSelecionada));

            await this.carregarDados();
        }
        catch (err)
        {
            jQuery('#lancada-comp-table-container').html(r.emptyState('bi-exclamation-triangle', 'Falha ao carregar obras'));
        }
    }

    async carregarDados()
    {
        if (!this.obraIdSelecionada) { return; }
        let r = UI.getRenderer();
        try
        {
            let [resumo, lancs] = await Promise.all([
                AppApi.get('lancamentos/resumo', { obra_id: this.obraIdSelecionada }),
                AppApi.get('lancamentos', { obra_id: this.obraIdSelecionada })
            ]);
            this.resumo = resumo || { competencias: [], kpis: {}, orcado_total: 0 };
            this.lancamentos = Array.isArray(lancs) ? lancs : [];

            this.renderPrintChrome();
            this.renderKpis();
            this.renderGraficoEMeses();
            this.renderTabelaCompetencias();
            this.renderHistorico();
        }
        catch (err)
        {
            jQuery('#lancada-comp-table-container').html(r.emptyState('bi-exclamation-triangle', 'Falha ao carregar produções lançadas'));
        }
    }

    renderPrintChrome()
    {
        let obra = this.getObraAtual();
        let k = (this.resumo && this.resumo.kpis) ? this.resumo.kpis : {};
        jQuery('#lancada-print-header').html(AppApi.buildPrintHeader({
            eyebrow: 'APP LEAN · MÓDULO CONTROLE — MONITORAMENTO MENSAL DE PRODUÇÃO',
            title: 'Produção Lançada' + (obra ? ' — ' + obra.nome : ''),
            subtitle: 'Evolução mês a mês e banco histórico de medições',
            base: obra,
            metaItems: [
                { label: 'Competências', value: String(k.total_competencias || 0) },
                { label: 'Avanço Acumulado', value: AppApi.formatNota(k.pct_acumulado || 0) },
                { label: 'Registros', value: String(this.lancamentos.length) }
            ]
        }));
        jQuery('#lancada-print-footer').html(AppApi.buildPrintFooter((obra ? obra.nome : 'Obra') + ' · Produção Lançada'));
    }

    renderKpis()
    {
        let r = UI.getRenderer();
        let k = (this.resumo && this.resumo.kpis) ? this.resumo.kpis : {};
        let comps = (this.resumo && Array.isArray(this.resumo.competencias)) ? this.resumo.competencias : [];
        let periodoTxt = comps.length
            ? (AppApi.formatCompetencia(comps[0].competencia) + ' a ' + AppApi.formatCompetencia(comps[comps.length - 1].competencia))
            : 'Sem competências lançadas';

        let ult = k.ultimo_mes || null;
        let mel = k.melhor_mes || null;

        let html =
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Competências Lançadas',
                value: UI.span('producao-kpi-value-fluid d-block', String(k.total_competencias || 0) + ' mês(es)'),
                icon: 'bi-calendar2-range',
                tone: 'navy',
                subtitle: periodoTxt
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Total Produzido Acumulado',
                value: UI.span('producao-kpi-value-fluid producao-sensitive d-block', AppApi.formatMoeda(k.acumulado_total || 0)),
                icon: 'bi-cash-stack',
                tone: 'primary',
                subtitle: AppApi.formatNota(k.pct_acumulado || 0) + ' de ' + AppApi.formatMoeda(this.resumo.orcado_total || 0)
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Média Mensal de Produção',
                value: UI.span('producao-kpi-value-fluid producao-sensitive d-block', AppApi.formatMoeda(k.media_mensal || 0)),
                icon: 'bi-speedometer2',
                tone: 'info',
                subtitle: this.lancamentos.length + ' lançamento(s) no histórico'
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: ult ? ('Último Mês (' + AppApi.formatCompetencia(ult.competencia) + ')') : 'Último Mês',
                value: UI.span('producao-kpi-value-fluid producao-sensitive d-block', ult ? AppApi.formatMoeda(ult.total_mes) : '—'),
                icon: 'bi-graph-up-arrow',
                tone: 'warning',
                subtitle: mel ? ('Pico: ' + AppApi.formatCompetencia(mel.competencia) + ' (' + AppApi.formatNota(mel.pct_mes) + ' no mês)') : 'Aguardando lançamentos'
            }));

        jQuery('#lancada-kpis').html(html);
    }

    renderGraficoEMeses()
    {
        let r = UI.getRenderer();
        let comps = (this.resumo && Array.isArray(this.resumo.competencias)) ? this.resumo.competencias : [];

        if (!comps.length)
        {
            let acao = UI.href(UI.icon('bi-pencil-square', 'me-1') + 'Fazer primeiro lançamento', '#/producao/lancamento', '_self', 'btn btn-primary btn-sm');
            jQuery('#lancada-chart-container').html(
                r.card(UI.icon('bi-bar-chart-line', 'me-1') + 'Evolução Mensal & Curva S', r.emptyState('bi-graph-up', 'Nenhum lançamento mensal registrado para esta obra', '', acao), '', 'h-100')
            );
            jQuery('#lancada-meses-resumo-container').html(
                r.card(UI.icon('bi-calendar-check', 'me-1') + 'Linha do Tempo', r.emptyState('bi-calendar3', 'Sem competências'), '', 'h-100')
            );
            return;
        }

        // Card do Gráfico Chart.js (Barras Empilhadas Habitação/Infra + Linha Curva S %)
        let canvasHtml = UI.div('producao-chart-wrap', UI.element('canvas', { id: 'lancada-evolucao-chart' }));
        jQuery('#lancada-chart-container').html(
            r.card(
                UI.icon('bi-bar-chart-line', 'me-1') + 'Evolução Mensal (R$) & Curva S Acumulada (%)',
                canvasHtml,
                '',
                'h-100',
                UI.small('Barras: produção no mês · Linha verde: % acumulado', 'text-muted')
            )
        );

        // Card lateral de Competências (clique rápido)
        let listMesesHtml = comps.slice().reverse().map(function(c)
        {
            return UI.div(
                'producao-frente-row btn-filtrar-comp-hist',
                UI.div('d-flex align-items-center justify-content-between gap-2 mb-1',
                    UI.strong(AppApi.formatCompetencia(c.competencia, true), 'small text-dark') +
                    r.statusBadge(AppApi.formatNota(c.pct_acumulado), c.pct_acumulado >= 100 ? 'success' : 'primary', 'producao-count-pill')
                ) +
                UI.div('d-flex align-items-center justify-content-between small text-muted producao-tabular',
                    UI.span('producao-sensitive fw-semibold text-dark', AppApi.formatMoeda(c.total_mes) + ' no mês') +
                    UI.span('', '+' + AppApi.formatNota(c.pct_mes))
                ) +
                UI.div('producao-bar-track mt-1',
                    UI.div('producao-bar-fill', '', { style: 'width: ' + Math.min(100, c.pct_acumulado).toFixed(1) + '%' })
                ),
                { 'data-comp': c.competencia, title: 'Clique para filtrar o histórico por ' + AppApi.formatCompetencia(c.competencia, true) }
            );
        }).join('');

        jQuery('#lancada-meses-resumo-container').html(
            r.card(
                UI.icon('bi-calendar-check', 'me-1') + 'Avanço por Competência',
                UI.div('producao-frente-list', listMesesHtml),
                '',
                'h-100'
            )
        );

        // Inicializa o Chart.js combinado
        if (typeof Chart !== 'undefined')
        {
            if (this.chartInstance)
            {
                this.chartInstance.destroy();
                this.chartInstance = null;
            }
            let ctx = document.getElementById('lancada-evolucao-chart');
            if (ctx)
            {
                let labels = comps.map(function(c) { return AppApi.formatCompetencia(c.competencia); });
                let dataHab = comps.map(function(c) { return c.hab_mes; });
                let dataInf = comps.map(function(c) { return c.inf_mes; });
                let dataCurvaS = comps.map(function(c) { return c.pct_acumulado; });

                this.chartInstance = new Chart(ctx, {
                    data: {
                        labels: labels,
                        datasets: [
                            {
                                type: 'bar',
                                label: 'Habitação (Mês R$)',
                                data: dataHab,
                                backgroundColor: '#08283B',
                                borderRadius: 4,
                                stack: 'mes',
                                yAxisID: 'yMoney'
                            },
                            {
                                type: 'bar',
                                label: 'Infra (Mês R$)',
                                data: dataInf,
                                backgroundColor: '#2C7194',
                                borderRadius: 4,
                                stack: 'mes',
                                yAxisID: 'yMoney'
                            },
                            {
                                type: 'line',
                                label: 'Avanço Acumulado (%)',
                                data: dataCurvaS,
                                borderColor: '#166534',
                                backgroundColor: 'rgba(22, 101, 52, 0.12)',
                                borderWidth: 3,
                                pointRadius: 4,
                                pointBackgroundColor: '#166534',
                                tension: 0.25,
                                fill: false,
                                yAxisID: 'yPct'
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        interaction: { mode: 'index', intersect: false },
                        plugins: {
                            legend: { position: 'bottom' },
                            datalabels: { display: false },
                            tooltip: {
                                callbacks: {
                                    label: function(context)
                                    {
                                        if (context.dataset.yAxisID === 'yPct')
                                        {
                                            return context.dataset.label + ': ' + AppApi.formatNota(context.parsed.y);
                                        }
                                        return context.dataset.label + ': ' + (ProducaoView.ocultarValores ? '***' : AppApi.formatMoeda(context.parsed.y));
                                    }
                                }
                            }
                        },
                        scales: {
                            yMoney: {
                                type: 'linear',
                                position: 'left',
                                stacked: true,
                                beginAtZero: true,
                                ticks: {
                                    callback: function(v)
                                    {
                                        if (ProducaoView.ocultarValores) { return '***'; }
                                        if (v >= 1000000) { return 'R$ ' + (v / 1000000).toFixed(1) + 'M'; }
                                        if (v >= 1000) { return 'R$ ' + (v / 1000).toFixed(0) + 'k'; }
                                        return 'R$ ' + v;
                                    }
                                }
                            },
                            yPct: {
                                type: 'linear',
                                position: 'right',
                                beginAtZero: true,
                                suggestedMax: 100,
                                grid: { drawOnChartArea: false },
                                ticks: {
                                    callback: function(v) { return v + '%'; }
                                }
                            }
                        }
                    }
                });
            }
        }
    }

    renderTabelaCompetencias()
    {
        let r = UI.getRenderer();
        let comps = (this.resumo && Array.isArray(this.resumo.competencias)) ? this.resumo.competencias : [];
        if (!comps.length)
        {
            jQuery('#lancada-comp-table-container').empty();
            return;
        }

        let rowsHtml = comps.slice().reverse().map(function(c)
        {
            let actions = r.tableActions(
                UI.button('', UI.icon('bi-grid-1x2-fill', 'me-1') + 'Ver Painel', 'btn-outline-primary btn-sm btn-abrir-comp-consolidado', {
                    'data-comp': c.competencia,
                    title: 'Abrir o Consolidado posicionado nesta competência'
                }) +
                UI.button('', UI.icon('bi-pencil-square'), 'btn-outline-secondary btn-sm btn-editar-comp-lancamento', {
                    'data-comp': c.competencia,
                    title: 'Editar lançamentos deste mês'
                }) +
                UI.button('', UI.icon('bi-trash'), 'btn-outline-danger btn-sm btn-excluir-comp', {
                    'data-comp': c.competencia,
                    title: 'Excluir todos os lançamentos desta competência'
                })
            );

            return UI.tr(
                UI.td(UI.strong(AppApi.formatCompetencia(c.competencia, true), 'text-dark')) +
                UI.td(UI.span('producao-sensitive producao-tabular', AppApi.formatMoeda(c.hab_mes)), 'text-end') +
                UI.td(UI.span('producao-sensitive producao-tabular', AppApi.formatMoeda(c.inf_mes)), 'text-end') +
                UI.td(UI.span('producao-sensitive producao-tabular fw-bold text-primary', AppApi.formatMoeda(c.total_mes)), 'text-end') +
                UI.td(UI.span('producao-sensitive producao-tabular fw-semibold', AppApi.formatMoeda(c.total_acumulado)), 'text-end') +
                UI.td(r.statusBadge(AppApi.formatNota(c.pct_acumulado) + ' (+' + AppApi.formatNota(c.pct_mes) + ')', c.pct_acumulado >= 100 ? 'success' : 'primary'), 'text-end') +
                UI.td(r.statusBadge(String(c.qtd_lancamentos), 'secondary', 'producao-count-pill'), 'text-center') +
                UI.td(actions, 'text-end no-print')
            );
        }).join('');

        let tableHtml = UI.div(
            'table-responsive',
            UI.table(
                UI.thead(UI.tr(
                    UI.th('Competência') +
                    UI.th('Habitação (Mês)', 'text-end') +
                    UI.th('Infra (Mês)', 'text-end') +
                    UI.th('Total do Mês', 'text-end') +
                    UI.th('Acumulado até o Mês', 'text-end') +
                    UI.th('% Acumulado (Mês)', 'text-end') +
                    UI.th('Itens', 'text-center') +
                    UI.th('Ações', 'text-end no-print')
                )) +
                UI.tbody(rowsHtml),
                'table table-sm table-hover align-middle mb-0'
            )
        );

        jQuery('#lancada-comp-table-container').html(
            r.card(
                UI.icon('bi-calendar3', 'me-1') + 'Monitoramento Mês a Mês (' + comps.length + ' competência(s))',
                tableHtml
            )
        );
    }

    renderHistorico(apenasCorpo = false)
    {
        let r = UI.getRenderer();
        let self = this;

        let filtrados = this.lancamentos.filter(function(l)
        {
            if (self.filtroComp !== 'todas' && l.competencia !== self.filtroComp) { return false; }
            if (self.filtroCat !== 'todas' && l.categoria !== self.filtroCat) { return false; }
            if (self.filtroBusca)
            {
                let hay = ((l.codigo || '') + ' ' + (l.codigo_composicao || '') + ' ' + (l.item_nome || '') + ' ' + (l.frente_nome || '') + ' ' + (l.responsavel || '') + ' ' + (l.observacoes || '')).toLowerCase();
                if (hay.indexOf(self.filtroBusca) === -1) { return false; }
            }
            return true;
        });

        let visiveis = filtrados.slice(0, this.limiteHistorico);
        let somaFiltrada = 0;
        filtrados.forEach(function(l) { somaFiltrada += Number(l.valor_mes || 0); });

        let rowsHtml = !visiveis.length
            ? UI.tr(UI.td(UI.div('text-center text-muted py-4', 'Nenhum lançamento encontrado para os filtros aplicados.'), '', { colspan: '8' }))
            : visiveis.map(function(l)
            {
                let catTone = l.categoria === 'infra' ? 'info' : 'navy';
                let catTxt = l.categoria === 'infra' ? 'Infra' : 'Habitação';
                let codeHtml =
                    UI.span('producao-task-code', l.codigo ? AppApi.esc(l.codigo) : ('#' + l.no_id)) +
                    (l.codigo_composicao ? UI.span('producao-task-comp', AppApi.esc(l.codigo_composicao)) : '');
                let descHtml =
                    UI.div('fw-semibold text-dark small', AppApi.esc(l.item_nome || '')) +
                    (l.frente_nome ? UI.small(AppApi.esc(l.frente_nome), 'text-muted') : '');
                let respHtml =
                    UI.div('small text-dark', AppApi.esc(l.responsavel || '—')) +
                    UI.small(AppApi.formatDate(l.data_lancamento), 'text-muted');
                let actions = r.tableActions(
                    UI.button('', UI.icon('bi-pencil'), 'btn-outline-secondary btn-sm btn-editar-lanc-item', { 'data-id': String(l.id), title: 'Editar lançamento' }) +
                    UI.button('', UI.icon('bi-trash'), 'btn-outline-danger btn-sm btn-excluir-lanc-item', { 'data-id': String(l.id), title: 'Excluir lançamento' })
                );

                return UI.tr(
                    UI.td(r.statusBadge(AppApi.formatCompetencia(l.competencia), 'navy', 'producao-count-pill')) +
                    UI.td(r.statusBadge(catTxt, catTone, 'producao-count-pill')) +
                    UI.td(codeHtml) +
                    UI.td(descHtml) +
                    UI.td(UI.span('producao-sensitive producao-tabular fw-semibold text-dark', AppApi.formatMoeda(l.valor_mes)), 'text-end') +
                    UI.td(UI.span('producao-tabular text-muted', AppApi.formatNota(l.percentual_mes || 0)), 'text-end') +
                    UI.td(respHtml) +
                    UI.td(actions, 'text-end no-print')
                );
            }).join('');

        let restantes = filtrados.length - visiveis.length;
        let footerHtml =
            (restantes > 0 ? UI.div('text-center mt-2 no-print', UI.button('btn-lancada-hist-mais', UI.icon('bi-plus-circle', 'me-1') + 'Carregar mais (' + Math.min(20, restantes) + ')', 'btn-outline-primary btn-sm')) : '') +
            UI.div('d-flex align-items-center justify-content-between flex-wrap gap-2 mt-2 small text-muted',
                UI.span('', 'Exibindo ' + visiveis.length + ' de ' + filtrados.length + ' registro(s).') +
                UI.span('producao-tabular', 'Soma dos lançamentos filtrados: ' + UI.strong(UI.span('producao-sensitive', AppApi.formatMoeda(somaFiltrada)), 'text-dark'))
            );

        if (apenasCorpo && jQuery('#lancada-hist-tbody').length)
        {
            jQuery('#lancada-hist-tbody').html(rowsHtml);
            jQuery('#lancada-hist-count').text(filtrados.length + ' registro(s)');
            jQuery('#lancada-hist-footer').html(footerHtml);
            return;
        }

        let comps = (this.resumo && Array.isArray(this.resumo.competencias)) ? this.resumo.competencias : [];
        let compOpts = [{ value: 'todas', text: 'Todas as competências', selected: this.filtroComp === 'todas' }];
        comps.slice().reverse().forEach(function(c)
        {
            compOpts.push({ value: c.competencia, text: AppApi.formatCompetencia(c.competencia, true), selected: self.filtroComp === c.competencia });
        });

        let catOpts = [
            { value: 'todas', text: 'Todas as abas', selected: this.filtroCat === 'todas' },
            { value: 'habitacao', text: 'Habitação', selected: this.filtroCat === 'habitacao' },
            { value: 'infra', text: 'Infra', selected: this.filtroCat === 'infra' }
        ];

        let toolbarLeft =
            UI.div('input-group input-group-sm',
                UI.span('input-group-text bg-white border-end-0 text-muted', UI.icon('bi-search')) +
                UI.element('input', {
                    type: 'text',
                    id: 'lancada-hist-busca',
                    class: 'form-control border-start-0',
                    placeholder: 'Buscar item, frente ou responsável...',
                    value: this.filtroBusca
                }),
                { style: 'min-width: 230px; max-width: 280px;' }
            ) +
            r.nativeSelect('lancada-hist-comp', '', compOpts, false, 'form-select-sm w-auto') +
            r.nativeSelect('lancada-hist-cat', '', catOpts, false, 'form-select-sm w-auto');

        let toolbar = UI.div('producao-tasks-toolbar', r.tableToolbar(toolbarLeft, r.statusBadge(filtrados.length + ' registro(s)', 'secondary', 'producao-count-pill')));

        let tableHtml = UI.div(
            'producao-tasks-scroll',
            UI.table(
                UI.thead(UI.tr(
                    UI.th('Mês') +
                    UI.th('Aba') +
                    UI.th('Item') +
                    UI.th('Descrição / Frente') +
                    UI.th('Valor no Mês', 'text-end') +
                    UI.th('% Mês', 'text-end') +
                    UI.th('Responsável / Data') +
                    UI.th('Ações', 'text-end no-print')
                )) +
                UI.tbody(rowsHtml, '', { id: 'lancada-hist-tbody' }),
                'table table-sm table-hover align-middle producao-tasks-table'
            )
        );

        jQuery('#lancada-hist-table-container').html(
            r.card(
                UI.icon('bi-database', 'me-1') + 'Banco de Dados — Histórico Detalhado de Lançamentos',
                toolbar + tableHtml + UI.div('', footerHtml, { id: 'lancada-hist-footer' }),
                '',
                '',
                UI.span('small text-muted', filtrados.length + ' registro(s)', { id: 'lancada-hist-count' })
            )
        );
    }

    /**
     * Exporta o monitoramento mensal e todos os lançamentos em Excel (.xlsx) escolhendo qualquer pasta.
     */
    async exportarExcelHistorico()
    {
        if (typeof XLSX === 'undefined')
        {
            AppApi.toast('Biblioteca Excel não carregada.', 'warning');
            return;
        }
        let obra = this.getObraAtual();
        let obraNome = obra ? obra.nome : 'Obra';
        let ocultar = ProducaoView.ocultarValores;
        let moneyVal = function(v) { return ocultar ? '***' : Math.round(Number(v || 0) * 100) / 100; };

        let wb = XLSX.utils.book_new();
        let comps = (this.resumo && Array.isArray(this.resumo.competencias)) ? this.resumo.competencias : [];

        let resumoRows = [
            ['APP LEAN — MÓDULO CONTROLE · PRODUÇÃO LANÇADA (MONITORAMENTO MÊS A MÊS)'],
            ['Obra:', obraNome, '', 'Emitido em:', AppApi.formatDate(AppApi.todayIso())],
            [],
            ['Competência', 'Habitação Mês (R$)', 'Infra Mês (R$)', 'Total Mês (R$)', 'Acumulado (R$)', '% Acumulado', '% no Mês', 'Itens Lançados']
        ];
        comps.forEach(function(c)
        {
            resumoRows.push([
                AppApi.formatCompetencia(c.competencia, true),
                moneyVal(c.hab_mes),
                moneyVal(c.inf_mes),
                moneyVal(c.total_mes),
                moneyVal(c.total_acumulado),
                Number(c.pct_acumulado || 0),
                Number(c.pct_mes || 0),
                Number(c.qtd_lancamentos || 0)
            ]);
        });
        let wsRes = XLSX.utils.aoa_to_sheet(resumoRows);
        wsRes['!cols'] = [{ wch: 18 }, { wch: 20 }, { wch: 18 }, { wch: 18 }, { wch: 20 }, { wch: 14 }, { wch: 12 }, { wch: 15 }];
        XLSX.utils.book_append_sheet(wb, wsRes, 'Monitoramento Mensal');

        let histRows = [['Competência', 'Aba', 'Frente', 'Item', 'Composição', 'Descrição', 'Unid.', 'Valor no Mês (R$)', '% Mês', 'Responsável', 'Data', 'Observações']];
        this.lancamentos.forEach(function(l)
        {
            histRows.push([
                AppApi.formatCompetencia(l.competencia, true),
                l.categoria === 'infra' ? 'Infra' : 'Habitação',
                l.frente_nome || '',
                l.codigo || '',
                l.codigo_composicao || '',
                l.item_nome || '',
                l.unidade || '',
                moneyVal(l.valor_mes),
                Number(l.percentual_mes || 0),
                l.responsavel || '',
                AppApi.formatDate(l.data_lancamento),
                l.observacoes || ''
            ]);
        });
        let wsHist = XLSX.utils.aoa_to_sheet(histRows);
        wsHist['!cols'] = [{ wch: 16 }, { wch: 12 }, { wch: 28 }, { wch: 12 }, { wch: 12 }, { wch: 42 }, { wch: 8 }, { wch: 18 }, { wch: 10 }, { wch: 22 }, { wch: 12 }, { wch: 28 }];
        XLSX.utils.book_append_sheet(wb, wsHist, 'Lançamentos Detalhados');

        let slug = obraNome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-');
        let status = await ProducaoImportService.saveWorkbookToFolder(wb, 'producao-lancada-' + (slug || 'obra') + '.xlsx');
        if (status === 'saved')
        {
            AppApi.toast('Relatório Excel (.xlsx) salvo na pasta escolhida!', 'success');
        }
        else if (status === 'downloaded')
        {
            AppApi.toast('Relatório Excel (.xlsx) exportado com sucesso!', 'success');
        }
    }
}
