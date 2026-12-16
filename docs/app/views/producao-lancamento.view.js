/**
 * ProducaoLancamentoView — Painel "Lançamento de Produção" (#/producao/lancamento).
 *
 * Permite lançar mês a mês a produção (R$ ou % do orçado) de cada atividade final da obra.
 * Os lançamentos são salvos em producao_lancamentos e sincronizam automaticamente as
 * visões Consolidado, Habitação, Infra e Produção Lançada.
 *
 * Construída 100% via UI.* e LeanAppRenderer (zero HTML cru).
 */
class ProducaoLancamentoView extends View
{
    static ultimaCompetencia = null;

    constructor(params = {})
    {
        super(params);
        this.obras = [];
        this.obraIdSelecionada = null;
        this.competencia = ProducaoLancamentoView.ultimaCompetencia || AppApi.todayIso().substring(0, 7);
        this.itensGrade = [];
        this.alteracoes = {};
        this.filtroBusca = '';
        this.filtroCategoria = 'todas';
        this.filtroFrenteId = '';
        this.filtroModo = 'todos';
        this.limiteExibicao = 30;

        this.renderShell();
        this.carregarInicial();
    }

    /**
     * Soma ou subtrai meses de uma competência YYYY-MM.
     */
    deslocarCompetencia(comp, deltaMeses)
    {
        let parts = String(comp || AppApi.todayIso().substring(0, 7)).split('-');
        let ano = parseInt(parts[0], 10) || 2026;
        let mes = parseInt(parts[1], 10) || 1;
        let total = (ano * 12 + (mes - 1)) + deltaMeses;
        let nAno = Math.floor(total / 12);
        let nMes = (total % 12) + 1;
        return String(nAno).padStart(4, '0') + '-' + String(nMes).padStart(2, '0');
    }

    /**
     * Renderiza o esqueleto da tela de Lançamento de Produção.
     */
    renderShell()
    {
        let r = UI.getRenderer();
        AppApi.setPageTitle('Lançamento de Produção', '#/producao/lancamento');

        let privLabel = ProducaoView.ocultarValores ? 'Mostrar valores' : 'Ocultar valores';
        let privIcon = ProducaoView.ocultarValores ? 'bi-eye' : 'bi-eye-slash';

        let compControls = UI.div(
            'input-group input-group-sm',
            UI.button('btn-lanc-mes-ant', UI.icon('bi-chevron-left'), 'btn-outline-secondary btn-sm', { title: 'Mês anterior' }) +
            UI.element('input', {
                type: 'month',
                id: 'lanc-competencia',
                class: 'form-control form-control-sm',
                value: this.competencia
            }) +
            UI.button('btn-lanc-mes-prox', UI.icon('bi-chevron-right'), 'btn-outline-secondary btn-sm', { title: 'Próximo mês' }),
            { style: 'width: 215px;' }
        );

        let headerActions =
            UI.div('d-flex align-items-center gap-2',
                UI.span('small fw-semibold text-muted d-none d-sm-inline', 'Obra:') +
                r.nativeSelect('lanc-obra-select', '', [{ value: '', text: 'Carregando obras...' }], false, 'form-select-sm producao-obra-select')
            ) +
            compControls +
            UI.button(
                'btn-lanc-privacidade',
                UI.icon(privIcon, 'me-1') + UI.span('', privLabel, { id: 'label-lanc-privacidade' }),
                ProducaoView.ocultarValores ? 'btn-navy btn-sm' : 'btn-outline-secondary btn-sm',
                { title: 'Desfocar valores em R$' }
            ) +
            UI.href(
                UI.icon('bi-calendar2-range-fill', 'me-1') + 'Produção Lançada',
                '#/producao/lancada',
                '_self',
                'btn btn-outline-primary btn-sm'
            ) +
            UI.button(
                'btn-lanc-salvar-lote',
                UI.icon('bi-check2-circle', 'me-1') + 'Salvar Mês',
                'btn-primary btn-sm',
                { title: 'Gravar todos os lançamentos desta competência e atualizar os painéis' }
            );

        let header = r.pageHeader(
            'Lançamento de Produção',
            'Lance a produção mês a mês por atividade. Os valores gravados alimentam automaticamente Consolidado, Habitação, Infra e Produção Lançada.',
            headerActions
        );

        let kpiRow = UI.div('row g-3 mb-3', '', { id: 'lanc-kpis' });

        // Barra de metadados do lote + filtros da grade
        let metaBar = r.card(
            UI.icon('bi-sliders', 'me-1') + 'Parâmetros do Lançamento Mensal',
            UI.div(
                'row g-2 align-items-end',
                UI.div('col-6 col-md-2', UI.input('date', 'lanc-data', false, 'Data do Apontamento', AppApi.todayIso())) +
                UI.div('col-6 col-md-3', UI.input('text', 'lanc-responsavel', false, 'Responsável / Engenheiro', '')) +
                UI.div('col-12 col-md-3', UI.input('text', 'lanc-busca', false, 'Buscar atividade, código ou frente', '')) +
                UI.div('col-6 col-md-2', r.nativeSelect('lanc-categoria', 'Aba', [
                    { value: 'todas', text: 'Todas as abas' },
                    { value: 'habitacao', text: 'Habitação' },
                    { value: 'infra', text: 'Infra' }
                ], false)) +
                UI.div('col-6 col-md-2', r.nativeSelect('lanc-modo-filtro', 'Exibir', [
                    { value: 'todos', text: 'Todas as atividades' },
                    { value: 'com_valor', text: 'Lançadas no mês' },
                    { value: 'com_saldo', text: 'Com saldo a medir' },
                    { value: 'alterados', text: 'Alteradas agora' }
                ], false))
            ) +
            UI.div(
                'd-flex align-items-center justify-content-between flex-wrap gap-2 mt-1',
                UI.div('d-flex align-items-center gap-2',
                    UI.small('Filtrar por frente:', 'text-muted fw-semibold') +
                    r.nativeSelect('lanc-frente-select', '', [{ value: '', text: 'Todas as frentes' }], false, 'form-select-sm w-auto producao-frente-select')
                ) +
                UI.small(
                    'Dica: digite o valor em R$ ou o % do mês — ambos se sincronizam automaticamente e atualizam o novo acumulado ao vivo.',
                    'text-muted'
                )
            ),
            '',
            'mb-3'
        );

        let gradeSlot = UI.div('mb-3', UI.div('text-center text-muted py-5', 'Carregando grade de lançamento...'), { id: 'lanc-grade-container' });

        // Barra fixa de resumo e gravação no rodapé da grade
        let stickySaveBar = UI.div(
            'producao-lanc-sticky-bar d-flex align-items-center justify-content-between flex-wrap gap-2',
            UI.div('d-flex align-items-center flex-wrap gap-3 small',
                UI.span('', UI.icon('bi-calendar3', 'me-1 text-primary') + UI.strong('Competência: ') + UI.span('', AppApi.formatCompetencia(this.competencia, true), { id: 'lanc-sticky-comp' })) +
                UI.span('', UI.strong('Total no Mês: ') + UI.span('producao-sensitive producao-tabular text-primary fw-bold', 'R$ 0,00', { id: 'lanc-sticky-total' })) +
                UI.span('text-muted', '0 alteração(ões) pendente(s)', { id: 'lanc-sticky-dirty' })
            ) +
            UI.div('d-flex align-items-center gap-2',
                UI.button('btn-lanc-descartar', 'Descartar Alterações', 'btn-outline-secondary btn-sm') +
                UI.button('btn-lanc-salvar-rodape', UI.icon('bi-check2-circle', 'me-1') + 'Salvar Lançamentos do Mês', 'btn-primary btn-sm')
            )
        );

        let rootClass = ProducaoView.ocultarValores ? 'producao-hide-values' : '';
        jQuery('.conteudo-interno').html(
            UI.div(rootClass, header + kpiRow + metaBar + gradeSlot + stickySaveBar, { id: 'lanc-root' })
        );
        this.bindEvents();
    }

    /**
     * Registra eventos da tela de Lançamento com namespace .producaoLancView.
     */
    bindEvents()
    {
        let self = this;
        jQuery(document).off('.producaoLancView');

        jQuery(document).on('change.producaoLancView', '#lanc-obra-select', function()
        {
            let novaObra = Number(jQuery(this).val() || 0);
            if (novaObra > 0)
            {
                self.obraIdSelecionada = novaObra;
                ProducaoView.ultimaObraId = novaObra;
                self.alteracoes = {};
                self.filtroFrenteId = '';
                self.limiteExibicao = 30;
                self.carregarGrade();
            }
        });

        jQuery(document).on('change.producaoLancView', '#lanc-competencia', function()
        {
            let val = String(jQuery(this).val() || '').trim();
            if (/^\d{4}-\d{2}$/.test(val))
            {
                self.competencia = val;
                ProducaoLancamentoView.ultimaCompetencia = val;
                self.alteracoes = {};
                self.limiteExibicao = 30;
                self.carregarGrade();
            }
        });

        jQuery(document).on('click.producaoLancView', '#btn-lanc-mes-ant', function()
        {
            self.competencia = self.deslocarCompetencia(self.competencia, -1);
            ProducaoLancamentoView.ultimaCompetencia = self.competencia;
            jQuery('#lanc-competencia').val(self.competencia);
            self.alteracoes = {};
            self.carregarGrade();
        });

        jQuery(document).on('click.producaoLancView', '#btn-lanc-mes-prox', function()
        {
            self.competencia = self.deslocarCompetencia(self.competencia, 1);
            ProducaoLancamentoView.ultimaCompetencia = self.competencia;
            jQuery('#lanc-competencia').val(self.competencia);
            self.alteracoes = {};
            self.carregarGrade();
        });

        jQuery(document).on('click.producaoLancView', '#btn-lanc-privacidade', function()
        {
            ProducaoView.ocultarValores = !ProducaoView.ocultarValores;
            jQuery('#lanc-root').toggleClass('producao-hide-values', ProducaoView.ocultarValores);
            let $btn = jQuery(this);
            $btn.toggleClass('btn-navy', ProducaoView.ocultarValores);
            $btn.toggleClass('btn-outline-secondary', !ProducaoView.ocultarValores);
            $btn.find('i.bi')
                .toggleClass('bi-eye', ProducaoView.ocultarValores)
                .toggleClass('bi-eye-slash', !ProducaoView.ocultarValores);
            jQuery('#label-lanc-privacidade').text(ProducaoView.ocultarValores ? 'Mostrar valores' : 'Ocultar valores');
        });

        // Filtros da grade
        jQuery(document).on('input.producaoLancView', '#lanc-busca', function()
        {
            self.filtroBusca = String(jQuery(this).val() || '').trim().toLowerCase();
            self.limiteExibicao = 30;
            self.renderGrade();
        });

        jQuery(document).on('change.producaoLancView', '#lanc-categoria', function()
        {
            self.filtroCategoria = String(jQuery(this).val() || 'todas');
            self.filtroFrenteId = '';
            self.limiteExibicao = 30;
            self.popularSelectFrentes();
            self.renderGrade();
        });

        jQuery(document).on('change.producaoLancView', '#lanc-frente-select', function()
        {
            self.filtroFrenteId = String(jQuery(this).val() || '');
            self.limiteExibicao = 30;
            self.renderGrade();
        });

        jQuery(document).on('change.producaoLancView', '#lanc-modo-filtro', function()
        {
            self.filtroModo = String(jQuery(this).val() || 'todos');
            self.limiteExibicao = 30;
            self.renderGrade();
        });

        // Edição inline de Valor no Mês (R$) -> recalcula % no mês e novo acumulado ao vivo
        jQuery(document).on('input.producaoLancView', '.lanc-input-valor', function()
        {
            let noId = Number(jQuery(this).attr('data-no-id') || 0);
            let item = self.findItem(noId);
            if (!item) { return; }

            let val = AppApi.parseMoney(jQuery(this).val());
            self.registrarAlteracao(item, { valor_mes: val });

            let $row = jQuery(this).closest('tr');
            let pctMes = item.valor_orcado > 0 ? Math.round((val / item.valor_orcado) * 1000) / 10 : 0;
            $row.find('.lanc-input-pct').val(pctMes > 0 ? String(pctMes) : '0');
            self.atualizarCelulaAcumulado($row, item);
            self.renderKpis();
        });

        // Edição inline de % no Mês -> calcula Valor no Mês (R$) e novo acumulado ao vivo
        jQuery(document).on('input.producaoLancView', '.lanc-input-pct', function()
        {
            let noId = Number(jQuery(this).attr('data-no-id') || 0);
            let item = self.findItem(noId);
            if (!item || item.valor_orcado <= 0) { return; }

            let pct = Math.max(0, Number(jQuery(this).val() || 0));
            let val = Math.round(item.valor_orcado * (pct / 100) * 100) / 100;
            self.registrarAlteracao(item, { valor_mes: val });

            let $row = jQuery(this).closest('tr');
            $row.find('.lanc-input-valor').val(val > 0 ? val.toFixed(2) : '0');
            self.atualizarCelulaAcumulado($row, item);
            self.renderKpis();
        });

        // Edição inline de Observações
        jQuery(document).on('input.producaoLancView', '.lanc-input-obs', function()
        {
            let noId = Number(jQuery(this).attr('data-no-id') || 0);
            let item = self.findItem(noId);
            if (!item) { return; }
            self.registrarAlteracao(item, { observacoes: String(jQuery(this).val() || '') });
            self.atualizarBarraRodape();
        });

        // Botão atalho "Completar saldo" (100% do orçado) em 1 clique
        jQuery(document).on('click.producaoLancView', '.btn-lanc-completar-saldo', function()
        {
            let noId = Number(jQuery(this).attr('data-no-id') || 0);
            let item = self.findItem(noId);
            if (!item || item.valor_orcado <= 0) { return; }

            let saldo = Math.max(0, Math.round((item.valor_orcado - item.acumulado_anterior - item.acumulado_posterior) * 100) / 100);
            self.registrarAlteracao(item, { valor_mes: saldo });

            let $row = jQuery(this).closest('tr');
            let pctMes = Math.round((saldo / item.valor_orcado) * 1000) / 10;
            $row.find('.lanc-input-valor').val(saldo.toFixed(2));
            $row.find('.lanc-input-pct').val(String(pctMes));
            self.atualizarCelulaAcumulado($row, item);
            self.renderKpis();
        });

        // Botão zerar lançamento do mês na linha
        jQuery(document).on('click.producaoLancView', '.btn-lanc-zerar-linha', function()
        {
            let noId = Number(jQuery(this).attr('data-no-id') || 0);
            let item = self.findItem(noId);
            if (!item) { return; }

            self.registrarAlteracao(item, { valor_mes: 0, observacoes: '' });
            let $row = jQuery(this).closest('tr');
            $row.find('.lanc-input-valor').val('0');
            $row.find('.lanc-input-pct').val('0');
            $row.find('.lanc-input-obs').val('');
            self.atualizarCelulaAcumulado($row, item);
            self.renderKpis();
        });

        // Paginação da grade
        jQuery(document).on('click.producaoLancView', '#btn-lanc-mais', function()
        {
            self.limiteExibicao += 30;
            self.renderGrade();
        });

        jQuery(document).on('click.producaoLancView', '#btn-lanc-todos', function()
        {
            self.limiteExibicao = 999999;
            self.renderGrade();
        });

        // Descartar alterações não salvas
        jQuery(document).on('click.producaoLancView', '#btn-lanc-descartar', function()
        {
            if (!Object.keys(self.alteracoes).length)
            {
                AppApi.toast('Não há alterações pendentes para descartar.', 'info');
                return;
            }
            self.alteracoes = {};
            self.renderKpis();
            self.renderGrade();
            AppApi.toast('Alterações locais descartadas.', 'info');
        });

        // Salvar lote da competência
        jQuery(document).on('click.producaoLancView', '#btn-lanc-salvar-lote, #btn-lanc-salvar-rodape', function()
        {
            self.salvarLote();
        });
    }

    findItem(noId)
    {
        return this.itensGrade.find(function(i) { return Number(i.no_id) === Number(noId); }) || null;
    }

    getValorAtual(item)
    {
        let alt = this.alteracoes[String(item.no_id)];
        return alt && alt.valor_mes !== undefined ? Number(alt.valor_mes) : Number(item.valor_mes || 0);
    }

    getObsAtual(item)
    {
        let alt = this.alteracoes[String(item.no_id)];
        return alt && alt.observacoes !== undefined ? alt.observacoes : (item.observacoes || '');
    }

    registrarAlteracao(item, patch)
    {
        let key = String(item.no_id);
        let cur = this.alteracoes[key] || {
            no_id: item.no_id,
            valor_mes: Number(item.valor_mes || 0),
            observacoes: item.observacoes || ''
        };
        this.alteracoes[key] = Object.assign(cur, patch);
        this.atualizarBarraRodape();
    }

    /**
     * Carrega obras disponíveis e inicializa a grade mensal.
     */
    async carregarInicial()
    {
        let r = UI.getRenderer();
        try
        {
            let obras = await AppApi.get('obras');
            this.obras = Array.isArray(obras) ? obras : [];
            if (!this.obras.length)
            {
                jQuery('#lanc-obra-select').html(UI.element('option', { value: '' }, 'Nenhuma obra cadastrada'));
                jQuery('#lanc-grade-container').html(r.emptyState('bi-building', 'Nenhuma obra cadastrada'));
                return;
            }

            let optsHtml = this.obras.map(function(o)
            {
                let label = (o.base_codigo ? '[' + o.base_codigo + '] ' : '') + o.nome;
                return UI.element('option', { value: String(o.id) }, AppApi.esc(label));
            }).join('');
            jQuery('#lanc-obra-select').html(optsHtml);

            let obraSalva = ProducaoView.ultimaObraId && this.obras.some(function(o) { return Number(o.id) === Number(ProducaoView.ultimaObraId); });
            this.obraIdSelecionada = obraSalva ? Number(ProducaoView.ultimaObraId) : Number(this.obras[0].id);
            ProducaoView.ultimaObraId = this.obraIdSelecionada;
            jQuery('#lanc-obra-select').val(String(this.obraIdSelecionada));

            // Sugere a competência mais recente da obra caso ainda não tenha sido escolhida
            if (!ProducaoLancamentoView.ultimaCompetencia)
            {
                let comps = await AppApi.get('producao/competencias', { obra_id: this.obraIdSelecionada });
                if (Array.isArray(comps) && comps.length)
                {
                    this.competencia = comps[0];
                    ProducaoLancamentoView.ultimaCompetencia = this.competencia;
                    jQuery('#lanc-competencia').val(this.competencia);
                }
            }

            await this.carregarGrade();
        }
        catch (err)
        {
            jQuery('#lanc-grade-container').html(r.emptyState('bi-exclamation-triangle', 'Falha ao carregar obras'));
        }
    }

    /**
     * Consulta GET /lancamentos/grade para a obra e competência selecionadas.
     */
    async carregarGrade()
    {
        let r = UI.getRenderer();
        if (!this.obraIdSelecionada) { return; }

        jQuery('#lanc-sticky-comp').text(AppApi.formatCompetencia(this.competencia, true));
        try
        {
            let res = await AppApi.get('lancamentos/grade', {
                obra_id: this.obraIdSelecionada,
                competencia: this.competencia
            });
            this.itensGrade = (res && Array.isArray(res.itens)) ? res.itens : [];
            this.alteracoes = {};

            // Preenche responsável se algum lançamento do mês já informar
            let respEncontrado = '';
            for (let i = 0; i < this.itensGrade.length; i++)
            {
                if (this.itensGrade[i].responsavel && this.itensGrade[i].responsavel !== 'Sistema (Base Inicial)')
                {
                    respEncontrado = this.itensGrade[i].responsavel;
                    break;
                }
            }
            if (respEncontrado && !jQuery('#lanc-responsavel').val())
            {
                jQuery('#lanc-responsavel').val(respEncontrado);
            }

            this.popularSelectFrentes();
            this.renderKpis();
            this.renderGrade();
        }
        catch (err)
        {
            jQuery('#lanc-grade-container').html(r.emptyState('bi-exclamation-triangle', 'Falha ao carregar grade de lançamento'));
        }
    }

    popularSelectFrentes()
    {
        let self = this;
        let seen = {};
        let opts = [UI.element('option', { value: '' }, 'Todas as frentes')];
        this.itensGrade.forEach(function(it)
        {
            if (self.filtroCategoria !== 'todas' && it.categoria !== self.filtroCategoria) { return; }
            if (!it.frente_id || seen[String(it.frente_id)]) { return; }
            seen[String(it.frente_id)] = true;
            let prefixo = it.categoria === 'infra' ? 'INF · ' : 'HAB · ';
            let label = prefixo + (it.frente_codigo ? it.frente_codigo + ' - ' : '') + it.frente_nome;
            if (label.length > 48) { label = label.substring(0, 45) + '...'; }
            let attrs = { value: String(it.frente_id) };
            if (String(it.frente_id) === String(self.filtroFrenteId)) { attrs.selected = 'selected'; }
            opts.push(UI.element('option', attrs, AppApi.esc(label)));
        });
        jQuery('#lanc-frente-select').html(opts.join(''));
    }

    /**
     * Calcula os 4 KPIs em tempo real considerando valores digitados na grade.
     */
    renderKpis()
    {
        let r = UI.getRenderer();
        let self = this;
        let totalOrcado = 0;
        let totalAnt = 0;
        let totalMes = 0;
        let qtdApontados = 0;

        this.itensGrade.forEach(function(it)
        {
            let vMes = self.getValorAtual(it);
            totalOrcado += Number(it.valor_orcado || 0);
            totalAnt += Number(it.acumulado_anterior || 0);
            totalMes += vMes;
            if (vMes > 0) { qtdApontados++; }
        });

        let novoAcum = totalAnt + totalMes;
        let pctNovo = totalOrcado > 0 ? (novoAcum / totalOrcado) * 100 : 0;
        let pctGanhoMes = totalOrcado > 0 ? (totalMes / totalOrcado) * 100 : 0;

        let html =
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Produção no Mês (' + AppApi.formatCompetencia(this.competencia) + ')',
                value: UI.span('producao-kpi-value-fluid producao-sensitive d-block', AppApi.formatMoeda(totalMes)),
                icon: 'bi-pencil-square',
                tone: 'warning',
                subtitle: qtdApontados + ' atividade(s) apontada(s) no mês'
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Acumulado Anterior',
                value: UI.span('producao-kpi-value-fluid producao-sensitive d-block', AppApi.formatMoeda(totalAnt)),
                icon: 'bi-clock-history',
                tone: 'navy',
                subtitle: 'Produção consolidada antes de ' + AppApi.formatCompetencia(this.competencia)
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Acumulado até ' + AppApi.formatCompetencia(this.competencia),
                value: UI.span('producao-kpi-value-fluid producao-sensitive d-block', AppApi.formatMoeda(novoAcum)),
                icon: 'bi-cash-stack',
                tone: 'info',
                subtitle: 'Orçamento total: ' + AppApi.formatMoeda(totalOrcado)
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Avanço Acumulado no Mês',
                value: UI.span('producao-kpi-value-fluid d-block', AppApi.formatNota(pctNovo)),
                icon: 'bi-graph-up-arrow',
                tone: pctNovo > 100.05 ? 'warning' : 'primary',
                subtitle: '+' + AppApi.formatNota(pctGanhoMes) + ' de evolução nesta competência'
            }));

        jQuery('#lanc-kpis').html(html);
        jQuery('#lanc-sticky-total').text(AppApi.formatMoeda(totalMes));
        this.atualizarBarraRodape();
    }

    atualizarBarraRodape()
    {
        let qtdAlt = Object.keys(this.alteracoes).length;
        let txt = qtdAlt > 0
            ? (qtdAlt + ' atividade(s) alterada(s) aguardando gravação')
            : 'Nenhuma alteração pendente';
        jQuery('#lanc-sticky-dirty')
            .text(txt)
            .toggleClass('text-warning fw-semibold', qtdAlt > 0)
            .toggleClass('text-muted', qtdAlt === 0);
    }

    atualizarCelulaAcumulado($row, item)
    {
        let vMes = this.getValorAtual(item);
        let novoAcum = Number(item.acumulado_anterior || 0) + vMes;
        let pct = item.valor_orcado > 0 ? (novoAcum / item.valor_orcado) * 100 : 0;
        let clsPct = pct > 100.05 ? 'text-warning fw-bold' : (pct >= 99.95 ? 'text-success fw-bold' : 'text-muted');
        $row.find('.lanc-cell-acum-val').text(AppApi.formatMoeda(novoAcum));
        $row.find('.lanc-cell-acum-pct').text(AppApi.formatNota(pct)).attr('class', 'lanc-cell-acum-pct small d-block producao-tabular ' + clsPct);
        $row.toggleClass('table-warning', !!this.alteracoes[String(item.no_id)]);
    }

    /**
     * Renderiza a tabela interativa de lançamento mensal.
     */
    renderGrade()
    {
        let r = UI.getRenderer();
        let self = this;

        let filtrados = this.itensGrade.filter(function(it)
        {
            if (self.filtroCategoria !== 'todas' && it.categoria !== self.filtroCategoria) { return false; }
            if (self.filtroFrenteId && String(it.frente_id) !== String(self.filtroFrenteId)) { return false; }

            let vMes = self.getValorAtual(it);
            if (self.filtroModo === 'com_valor' && vMes <= 0) { return false; }
            if (self.filtroModo === 'com_saldo' && (it.valor_orcado <= 0 || (it.acumulado_anterior + vMes) >= it.valor_orcado)) { return false; }
            if (self.filtroModo === 'alterados' && !self.alteracoes[String(it.no_id)]) { return false; }

            if (self.filtroBusca)
            {
                let hay = ((it.codigo || '') + ' ' + (it.codigo_composicao || '') + ' ' + (it.nome || '') + ' ' + (it.frente_nome || '')).toLowerCase();
                if (hay.indexOf(self.filtroBusca) === -1) { return false; }
            }
            return true;
        });

        let visiveis = filtrados.slice(0, this.limiteExibicao);

        if (!visiveis.length)
        {
            let emptyMsg = !this.itensGrade.length
                ? 'Nenhuma atividade cadastrada nesta obra. Cadastre itens ou importe uma planilha em Produção.'
                : 'Nenhuma atividade corresponde aos filtros selecionados.';
            jQuery('#lanc-grade-container').html(
                r.card(
                    UI.icon('bi-table', 'me-1') + 'Grade de Lançamento — ' + AppApi.formatCompetencia(this.competencia, true),
                    r.emptyState('bi-clipboard-data', emptyMsg)
                )
            );
            return;
        }

        let rowsHtml = visiveis.map(function(it)
        {
            let vMes = self.getValorAtual(it);
            let obs = self.getObsAtual(it);
            let orc = Number(it.valor_orcado || 0);
            let ant = Number(it.acumulado_anterior || 0);
            let pctAnt = orc > 0 ? (ant / orc) * 100 : 0;
            let pctMes = orc > 0 ? Math.round((vMes / orc) * 1000) / 10 : 0;
            let novoAcum = ant + vMes;
            let pctNovo = orc > 0 ? (novoAcum / orc) * 100 : 0;
            let clsNovoPct = pctNovo > 100.05 ? 'text-warning fw-bold' : (pctNovo >= 99.95 ? 'text-success fw-bold' : 'text-muted');
            let isDirty = !!self.alteracoes[String(it.no_id)];

            let catTone = it.categoria === 'infra' ? 'info' : 'navy';
            let catTxt = it.categoria === 'infra' ? 'Infra' : 'Habitação';

            let itemCol =
                UI.span('producao-task-code', it.codigo ? AppApi.esc(it.codigo) : ('#' + it.no_id)) +
                (it.codigo_composicao ? UI.span('producao-task-comp', AppApi.esc(it.codigo_composicao)) : '');

            let descCol =
                UI.div('fw-semibold text-dark small', AppApi.esc(it.nome)) +
                UI.div('d-flex align-items-center gap-1 mt-1',
                    r.statusBadge(catTxt, catTone, 'producao-count-pill') +
                    UI.small(AppApi.esc(it.frente_nome || ''), 'text-muted text-truncate') +
                    (it.unidade ? UI.span('badge bg-light text-dark border', AppApi.esc(it.unidade)) : '')
                );

            let antCol =
                UI.div('producao-sensitive producao-tabular fw-medium text-dark', AppApi.formatMoeda(ant)) +
                UI.small(AppApi.formatNota(pctAnt), 'text-muted producao-tabular');

            let inputValGroup = UI.div(
                'input-group input-group-sm',
                UI.element('input', {
                    type: 'number',
                    step: '0.01',
                    min: '0',
                    class: 'form-control form-control-sm text-end producao-tabular lanc-input-valor',
                    'data-no-id': String(it.no_id),
                    value: vMes > 0 ? vMes.toFixed(2) : '0'
                }) +
                UI.button('', UI.icon('bi-check2-all'), 'btn-outline-success btn-sm btn-lanc-completar-saldo', {
                    'data-no-id': String(it.no_id),
                    title: 'Completar saldo restante para 100%'
                }) +
                UI.button('', UI.icon('bi-x-lg'), 'btn-outline-secondary btn-sm btn-lanc-zerar-linha', {
                    'data-no-id': String(it.no_id),
                    title: 'Zerar valor deste mês'
                })
            );

            let inputPct = UI.element('input', {
                type: 'number',
                step: '0.1',
                min: '0',
                class: 'form-control form-control-sm text-end producao-tabular lanc-input-pct',
                'data-no-id': String(it.no_id),
                value: String(pctMes),
                disabled: orc <= 0 ? 'disabled' : false
            });

            let acumCol =
                UI.div('lanc-cell-acum-val producao-sensitive producao-tabular fw-semibold text-dark', AppApi.formatMoeda(novoAcum)) +
                UI.span('lanc-cell-acum-pct small d-block producao-tabular ' + clsNovoPct, AppApi.formatNota(pctNovo));

            let inputObs = UI.element('input', {
                type: 'text',
                class: 'form-control form-control-sm lanc-input-obs',
                'data-no-id': String(it.no_id),
                placeholder: 'Obs. do mês...',
                value: obs
            });

            return UI.tr(
                UI.td(itemCol) +
                UI.td(descCol) +
                UI.td(UI.span('producao-sensitive producao-tabular text-muted', AppApi.formatMoeda(orc)), 'text-end') +
                UI.td(antCol, 'text-end') +
                UI.td(inputValGroup, '', { style: 'min-width: 190px;' }) +
                UI.td(inputPct, '', { style: 'width: 92px;' }) +
                UI.td(acumCol, 'text-end') +
                UI.td(inputObs, '', { style: 'min-width: 150px;' }),
                isDirty ? 'table-warning' : ''
            );
        }).join('');

        let restantes = filtrados.length - visiveis.length;
        let pagHtml = restantes > 0
            ? UI.div('d-flex align-items-center justify-content-center gap-2 mt-2',
                UI.button('btn-lanc-mais', UI.icon('bi-plus-circle', 'me-1') + 'Mostrar mais (' + Math.min(30, restantes) + ')', 'btn-outline-primary btn-sm') +
                UI.button('btn-lanc-todos', 'Mostrar todas (' + filtrados.length + ')', 'btn-outline-secondary btn-sm')
            )
            : '';

        let tableHtml = UI.div(
            'producao-tasks-scroll',
            UI.table(
                UI.thead(UI.tr(
                    UI.th('Item') +
                    UI.th('Atividade / Frente') +
                    UI.th('Orçado', 'text-end') +
                    UI.th('Acum. Anterior', 'text-end') +
                    UI.th('Produção no Mês (R$)') +
                    UI.th('% Mês', 'text-end') +
                    UI.th('Novo Acum.', 'text-end') +
                    UI.th('Observações')
                )) +
                UI.tbody(rowsHtml),
                'table table-sm table-hover align-middle producao-tasks-table'
            )
        );

        let cardHtml = r.card(
            UI.icon('bi-table', 'me-1') + 'Grade de Lançamento — ' + AppApi.formatCompetencia(this.competencia, true),
            tableHtml + pagHtml,
            '',
            '',
            r.statusBadge(filtrados.length + ' atividade(s)', 'secondary', 'producao-count-pill')
        );

        jQuery('#lanc-grade-container').html(cardHtml);
    }

    /**
     * Persiste todos os itens alterados (ou todos com lançamento no mês) via POST /lancamentos/lote.
     */
    async salvarLote()
    {
        let keys = Object.keys(this.alteracoes);
        if (!keys.length)
        {
            AppApi.toast('Nenhuma alteração pendente para salvar nesta competência.', 'info');
            return;
        }

        let payload = {
            obra_id: Number(this.obraIdSelecionada),
            competencia: this.competencia,
            data_lancamento: String(jQuery('#lanc-data').val() || AppApi.todayIso()),
            responsavel: String(jQuery('#lanc-responsavel').val() || '').trim(),
            itens: keys.map(function(k) { return this.alteracoes[k]; }.bind(this))
        };

        try
        {
            let res = await AppApi.post('lancamentos/lote', payload);
            AppApi.toast((res && res.message) ? res.message : 'Lançamentos salvos com sucesso!', 'success');
            this.alteracoes = {};
            await this.carregarGrade();
        }
        catch (err)
        {
            // Toast já exibido pelo AppApi
        }
    }
}
