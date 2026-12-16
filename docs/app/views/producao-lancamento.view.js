/**
 * ProducaoLancamentoView — Painel "Lançamento de Produção" (#/producao/lancamento).
 *
 * Grade de apontamento mensal no padrão exato da planilha de engenharia:
 *   ITEM | COMP. | DESCRIÇÃO DA TAREFA | UND. | QUANT. TOTAL |
 *   QUANTIDADE POR APTO (PREV. / REAL) | QTDE PARA DIVISÃO |
 *   BLOCOS (BL 1, BL 2...) | TOTAL APTOS | PRODUÇÃO ACUMULADA
 *
 * Todos os lançamentos gravados em producao_lancamentos convertem-se automaticamente
 * para físico-financeiro (R$ e %) alimentando Consolidado, Habitação, Infra e Produção Lançada.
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
        this.blocos = ['BL 1'];
        this.colunasConfig = null;
        let savedFin = null;
        try { savedFin = localStorage.getItem('leanapp_lanc_mostrar_fin'); } catch (e) {}
        this.mostrarFinanceiro = savedFin === null ? true : (savedFin === '1');
        this.itensGrade = [];
        this.alteracoes = {};
        this.filtroBusca = '';
        this.filtroCategoria = 'habitacao';
        this.filtroFrenteId = '';
        this.filtroModo = 'todos';
        this.limiteExibicao = 80;

        this.renderShell();
        this.carregarInicial();
    }

    /**
     * Formata quantidades no padrão brasileiro (ex.: 1920 -> "1.920,00").
     */
    formatQty(val)
    {
        let num = Number(val || 0);
        if (isNaN(num)) { num = 0; }
        return new Intl.NumberFormat('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(num);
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
            'Grade mensal de lançamento por bloco e quantidade (padrão planilha). Alimenta automaticamente Consolidado, Habitação, Infra e Produção Lançada.',
            headerActions
        );

        let kpiRow = UI.div('row g-3 mb-3', '', { id: 'lanc-kpis' });

        // Barra compacta de parâmetros e filtros
        let metaBar = r.card(
            '',
            UI.div(
                'row g-2 align-items-end',
                UI.div('col-6 col-md-2', UI.input('date', 'lanc-data', false, 'Data Apontamento', AppApi.todayIso())) +
                UI.div('col-6 col-md-3', UI.input('text', 'lanc-responsavel', false, 'Responsável / Engenheiro', '')) +
                UI.div('col-12 col-md-3', UI.input('text', 'lanc-busca', false, 'Buscar item, comp. ou tarefa', '')) +
                UI.div('col-6 col-md-2', r.nativeSelect('lanc-frente-select', 'Frente', [{ value: '', text: 'Todas as frentes' }], false)) +
                UI.div('col-6 col-md-2', r.nativeSelect('lanc-modo-filtro', 'Exibir', [
                    { value: 'todos', text: 'Planilha completa' },
                    { value: 'com_valor', text: 'Lançadas no mês' },
                    { value: 'alterados', text: 'Alteradas agora' }
                ], false))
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
                UI.span('', UI.strong('Produção no Mês: ') + UI.span('producao-sensitive producao-tabular text-primary fw-bold', 'R$ 0,00', { id: 'lanc-sticky-total' })) +
                UI.span('text-muted', 'Nenhuma alteração pendente', { id: 'lanc-sticky-dirty' })
            ) +
            UI.div('d-flex align-items-center gap-2',
                UI.button('btn-lanc-descartar', 'Descartar', 'btn-outline-secondary btn-sm') +
                UI.button('btn-lanc-salvar-rodape', UI.icon('bi-check2-circle', 'me-1') + 'Salvar Lançamentos do Mês', 'btn-primary btn-sm')
            )
        );

        // Modal de gerenciamento de colunas de BLOCOS da obra (BL 1, BL 2...)
        let modalBlocosBody =
            UI.p('Configure as colunas exibidas sob "BLOCOS" na grade desta obra (ex.: BL 1, BL 2, TORRE A).', 'small text-muted mb-2') +
            UI.div('d-flex flex-wrap gap-2 mb-3', '', { id: 'lanc-blocos-chips' }) +
            UI.div(
                'input-group input-group-sm',
                UI.element('input', {
                    type: 'text',
                    id: 'lanc-novo-bloco-nome',
                    class: 'form-control',
                    placeholder: 'Nome do novo bloco (ex.: BL 2)'
                }) +
                UI.button('btn-lanc-add-bloco-chip', UI.icon('bi-plus-lg', 'me-1') + 'Adicionar Bloco', 'btn-outline-primary btn-sm')
            );

        let modalBlocosFooter =
            UI.button('btn-lanc-blocos-cancel', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-lanc-blocos-salvar', 'Salvar Blocos', 'btn-primary');

        let modalBlocos = UI.modal('modal-lanc-blocos', 'Configurar Colunas de Blocos da Obra', modalBlocosBody, modalBlocosFooter);

        let rootClass = ProducaoView.ocultarValores ? 'producao-hide-values' : '';
        jQuery('.conteudo-interno').html(
            UI.div(rootClass, header + kpiRow + metaBar + gradeSlot + stickySaveBar + modalBlocos, { id: 'lanc-root' })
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
                self.limiteExibicao = 80;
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

        // Troca de aba estilo Excel (Habitação | Infra | Todas)
        jQuery(document).on('click.producaoLancView', '.btn-lanc-aba', function()
        {
            let cat = String(jQuery(this).attr('data-cat') || 'habitacao');
            self.filtroCategoria = cat;
            self.filtroFrenteId = '';
            self.limiteExibicao = 80;
            self.popularSelectFrentes();
            self.renderGrade();
        });

        // Filtros
        jQuery(document).on('input.producaoLancView', '#lanc-busca', function()
        {
            self.filtroBusca = String(jQuery(this).val() || '').trim().toLowerCase();
            self.limiteExibicao = 80;
            self.renderGrade();
        });

        jQuery(document).on('change.producaoLancView', '#lanc-frente-select', function()
        {
            self.filtroFrenteId = String(jQuery(this).val() || '');
            self.limiteExibicao = 80;
            self.renderGrade();
        });

        jQuery(document).on('change.producaoLancView', '#lanc-modo-filtro', function()
        {
            self.filtroModo = String(jQuery(this).val() || 'todos');
            self.limiteExibicao = 80;
            self.renderGrade();
        });

        // Alterna exibição das duas colunas financeiras opcionais (Previsto Liberado e Orçado Total)
        jQuery(document).on('click.producaoLancView', '#btn-lanc-toggle-financeiro', function()
        {
            self.mostrarFinanceiro = !self.mostrarFinanceiro;
            try { localStorage.setItem('leanapp_lanc_mostrar_fin', self.mostrarFinanceiro ? '1' : '0'); } catch (e) {}
            self.renderGrade();
        });

        // Máscara pt-BR nos campos de lançamento (BLOCOS e PRODUÇÃO MENSAL)
        jQuery(document).on('focus.producaoLancView', '.lanc-in-bloco, .lanc-in-prod-mensal', function()
        {
            let $el = jQuery(this);
            let cur = String($el.val() || '').trim();
            if (cur !== '')
            {
                let num = ProducaoGradesView.parsePtBrNumber(cur);
                $el.val(num.toFixed(2).replace('.', ','));
            }
            setTimeout(function() { $el.trigger('select'); }, 0);
        });

        jQuery(document).on('blur.producaoLancView', '.lanc-in-bloco, .lanc-in-prod-mensal', function()
        {
            let $el = jQuery(this);
            let isInfra = $el.hasClass('lanc-in-prod-mensal');
            let raw = String($el.val() || '').trim();
            let num = Math.max(0, ProducaoGradesView.parsePtBrNumber(raw));
            if (isInfra && num <= 0)
            {
                $el.val('');
                return;
            }
            $el.val(self.formatQty(num));
        });

        // Edição inline de PRODUÇÃO MENSAL direta (Infra) — colunas base são editadas exclusivamente no Cadastro de Grade
        jQuery(document).on('input.producaoLancView', '.lanc-in-prod-mensal', function()
        {
            let noId = Number(jQuery(this).attr('data-no-id') || 0);
            let item = self.findItem(noId);
            if (!item) { return; }

            let novaQtdMes = Math.max(0, ProducaoGradesView.parsePtBrNumber(jQuery(this).val()));
            self.registrarAlteracao(item, { producao_qtd_mes: novaQtdMes });
            self.atualizarCalculosLinha(jQuery(this).closest('tr'), item);
            self.renderKpis();
        });

        // Edição inline de qualquer coluna de BLOCO (BL 1, BL 2... — Habitação)
        jQuery(document).on('input.producaoLancView', '.lanc-in-bloco', function()
        {
            let noId = Number(jQuery(this).attr('data-no-id') || 0);
            let bloco = String(jQuery(this).attr('data-bloco') || '');
            let item = self.findItem(noId);
            if (!item || !bloco) { return; }

            let estado = self.getEstadoLinha(item);
            let novosBlocos = Object.assign({}, estado.blocos);
            novosBlocos[bloco] = Math.max(0, ProducaoGradesView.parsePtBrNumber(jQuery(this).val()));

            self.registrarAlteracao(item, { blocos: novosBlocos });
            self.atualizarCalculosLinha(jQuery(this).closest('tr'), item);
            self.renderKpis();
        });

        // Navegação estilo Excel: Enter move o foco para a mesma coluna na linha de tarefa abaixo
        jQuery(document).on('keydown.producaoLancView', '.lanc-sheet-input', function(e)
        {
            if (e.key !== 'Enter') { return; }
            e.preventDefault();
            let colAttr = jQuery(this).attr('data-col-nav') || '';
            let $all = jQuery('.lanc-sheet-input[data-col-nav="' + colAttr + '"]');
            let idx = $all.index(this);
            if (idx >= 0 && idx + 1 < $all.length)
            {
                $all.eq(idx + 1).trigger('focus').trigger('select');
            }
        });

        // Configurar colunas de BLOCOS
        jQuery(document).on('click.producaoLancView', '#btn-lanc-config-blocos', function()
        {
            self._blocosTemp = self.blocos.slice();
            self.renderChipsBlocosModal();
            jQuery('#lanc-novo-bloco-nome').val('BL ' + (self._blocosTemp.length + 1));
            UI.showModal('modal-lanc-blocos');
        });

        jQuery(document).on('click.producaoLancView', '#btn-lanc-add-bloco-chip', function()
        {
            let nome = String(jQuery('#lanc-novo-bloco-nome').val() || '').trim().toUpperCase();
            if (!nome) { return; }
            if (self._blocosTemp.indexOf(nome) === -1)
            {
                self._blocosTemp.push(nome);
                self.renderChipsBlocosModal();
                jQuery('#lanc-novo-bloco-nome').val('BL ' + (self._blocosTemp.length + 1));
            }
        });

        jQuery(document).on('click.producaoLancView', '.btn-rem-bloco-chip', function()
        {
            if (self._blocosTemp.length <= 1)
            {
                AppApi.toast('Mantenha pelo menos 1 coluna de bloco.', 'warning');
                return;
            }
            let b = String(jQuery(this).attr('data-bloco') || '');
            self._blocosTemp = self._blocosTemp.filter(function(x) { return x !== b; });
            self.renderChipsBlocosModal();
        });

        jQuery(document).on('click.producaoLancView', '#btn-lanc-blocos-salvar', async function()
        {
            try
            {
                let res = await AppApi.post('lancamentos/blocos', {
                    obra_id: self.obraIdSelecionada,
                    blocos: self._blocosTemp
                });
                self.blocos = (res && Array.isArray(res.blocos)) ? res.blocos : self._blocosTemp;
                UI.hideModal('modal-lanc-blocos');
                AppApi.toast('Colunas de blocos atualizadas!', 'success');
                await self.carregarGrade();
            }
            catch (err) {}
        });

        // Paginação da grade
        jQuery(document).on('click.producaoLancView', '#btn-lanc-mais', function()
        {
            self.limiteExibicao += 100;
            self.renderGrade();
        });

        jQuery(document).on('click.producaoLancView', '#btn-lanc-todos', function()
        {
            self.limiteExibicao = 999999;
            self.renderGrade();
        });

        // Descartar alterações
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

    renderChipsBlocosModal()
    {
        let chips = (this._blocosTemp || []).map(function(b)
        {
            return UI.span(
                'badge leanapp-badge leanapp-badge-navy d-inline-flex align-items-center gap-2',
                AppApi.esc(b) +
                UI.element('button', {
                    type: 'button',
                    class: 'btn-close btn-close-white btn-rem-bloco-chip',
                    style: 'font-size: 0.55rem;',
                    'data-bloco': b,
                    title: 'Remover bloco ' + b
                })
            );
        }).join('');
        jQuery('#lanc-blocos-chips').html(chips);
    }

    findItem(noId)
    {
        return this.itensGrade.find(function(i) { return Number(i.no_id) === Number(noId); }) || null;
    }

    /**
     * Retorna o estado efetivo atual (original + alterações não salvas) de uma linha folha,
     * aplicando a regra específica de Habitação (por blocos) ou Infra (produção mensal direta).
     */
    getEstadoLinha(item)
    {
        let alt = this.alteracoes[String(item.no_id)] || null;
        let isInfra = item.categoria === 'infra';
        let qtdTotal = (alt && alt.quantidade_total !== undefined) ? Number(alt.quantidade_total) : Number(item.quantidade_total || 0);
        let qtdRev = (alt && alt.quantidade_revisada !== undefined)
            ? alt.quantidade_revisada
            : ((item.quantidade_revisada !== null && item.quantidade_revisada !== undefined && Number(item.quantidade_revisada) > 0) ? Number(item.quantidade_revisada) : null);
        let qtdEfetiva = (qtdRev !== null && qtdRev > 0) ? qtdRev : qtdTotal;
        let qtdDiv = (alt && alt.qtd_divisao !== undefined) ? Math.max(0.0001, Number(alt.qtd_divisao)) : Math.max(0.0001, Number(item.qtd_divisao || 1));
        let qtdPrev = qtdTotal / qtdDiv;
        let qtdReal = (alt && alt.qtd_por_apto_real !== undefined) ? Number(alt.qtd_por_apto_real) : Number(item.qtd_por_apto_real !== undefined ? item.qtd_por_apto_real : qtdPrev);

        let blocos = {};
        let totalAptosMes = 0;
        let producaoQtdMes = 0;

        if (isInfra)
        {
            producaoQtdMes = (alt && alt.producao_qtd_mes !== undefined)
                ? Math.max(0, Number(alt.producao_qtd_mes || 0))
                : Number(item.producao_qtd_mes || 0);
        }
        else
        {
            let baseBlocos = (alt && alt.blocos) ? alt.blocos : (item.blocos_mes || {});
            this.blocos.forEach(function(b)
            {
                let v = Number(baseBlocos[b] || 0);
                blocos[b] = v;
                totalAptosMes += v;
            });
            producaoQtdMes = qtdReal * totalAptosMes;
        }

        let totalAptosAnt = Number(item.total_aptos_anterior || 0);
        let totalAptosAcum = totalAptosAnt + totalAptosMes;
        let producaoQtdAnt = Number(item.producao_qtd_anterior || 0);
        let producaoQtdAcum = producaoQtdAnt + producaoQtdMes;
        let percentualProduzido = qtdEfetiva > 0 ? (producaoQtdAcum / qtdEfetiva) * 100 : 0;

        let orc = Number(item.valor_orcado || 0);
        let valorMes = 0;
        if (qtdEfetiva > 0 && orc > 0)
        {
            valorMes = Math.round((producaoQtdMes / qtdEfetiva) * orc * 100) / 100;
        }
        else if (!isInfra && qtdDiv > 0 && orc > 0)
        {
            valorMes = Math.round((totalAptosMes / qtdDiv) * orc * 100) / 100;
        }
        else
        {
            valorMes = Number(item.valor_mes || 0);
        }

        let extrasOrig = (item.dados_extras && typeof item.dados_extras === 'object') ? item.dados_extras : {};
        let extrasAlt = (alt && alt.dados_extras && typeof alt.dados_extras === 'object') ? alt.dados_extras : null;
        let acumAntFin = Number(item.acumulado_anterior || 0);
        let previstoLiberado = Math.round((acumAntFin + valorMes) * 100) / 100;

        return {
            is_infra: isInfra,
            quantidade_total: qtdTotal,
            quantidade_revisada: qtdRev,
            qtd_efetiva: qtdEfetiva,
            qtd_divisao: qtdDiv,
            qtd_por_apto_prev: qtdPrev,
            qtd_por_apto_real: qtdReal,
            blocos: blocos,
            total_aptos_mes: totalAptosMes,
            total_aptos_acum: totalAptosAcum,
            producao_qtd_mes: producaoQtdMes,
            producao_qtd_acum: producaoQtdAcum,
            percentual_produzido: percentualProduzido,
            valor_mes: valorMes,
            valor_orcado: orc,
            previsto_liberado: previstoLiberado,
            dados_extras: Object.assign({}, extrasOrig, extrasAlt || {})
        };
    }

    registrarAlteracao(item, patch)
    {
        let key = String(item.no_id);
        let est = this.getEstadoLinha(item);
        let cur = this.alteracoes[key] || {
            no_id: item.no_id,
            categoria: item.categoria,
            quantidade_total: est.quantidade_total,
            quantidade_revisada: est.quantidade_revisada,
            qtd_divisao: est.qtd_divisao,
            qtd_por_apto_real: est.qtd_por_apto_real,
            blocos: Object.assign({}, est.blocos),
            producao_qtd_mes: est.producao_qtd_mes,
            dados_extras: Object.assign({}, est.dados_extras || {}),
            observacoes: item.observacoes || ''
        };
        this.alteracoes[key] = Object.assign(cur, patch);
        this.atualizarBarraRodape();
    }

    /**
     * Calcula os totais financeiros acumulados (Previsto Liberado e Orçado Total) para cada grupo pai.
     */
    calcularTotaisFinanceirosGrupos()
    {
        let self = this;
        let byId = {};
        let totais = {};
        this.itensGrade.forEach(function(it)
        {
            byId[String(it.no_id)] = it;
            if (it.is_parent)
            {
                totais[String(it.no_id)] = { previsto_liberado: 0, valor_orcado: 0 };
            }
        });

        this.itensGrade.forEach(function(it)
        {
            if (it.is_parent) { return; }
            let est = self.getEstadoLinha(it);
            let cur = it;
            let guard = 0;
            while (cur && cur.parent_id && guard < 20)
            {
                let pid = String(cur.parent_id);
                if (totais[pid])
                {
                    totais[pid].previsto_liberado += est.previsto_liberado;
                    totais[pid].valor_orcado += est.valor_orcado;
                }
                cur = byId[pid];
                guard++;
            }
        });

        return totais;
    }

    atualizarCalculosLinha($row, item)
    {
        let est = this.getEstadoLinha(item);
        $row.find('.lanc-cell-prev').text(this.formatQty(est.qtd_por_apto_prev));
        $row.find('.lanc-cell-total-aptos').text(this.formatQty(est.total_aptos_acum));
        $row.find('.lanc-cell-prod-acum').text(this.formatQty(est.producao_qtd_acum));
        $row.find('.lanc-cell-pct-prod').text(this.formatQty(est.percentual_produzido) + '%');
        $row.find('.lanc-cell-prev-liberado')
            .text(AppApi.formatMoeda(est.previsto_liberado))
            .toggleClass('text-success', est.previsto_liberado > 0);
        $row.toggleClass('lanc-row-dirty', !!this.alteracoes[String(item.no_id)]);

        if (this.mostrarFinanceiro)
        {
            let totaisGrupos = this.calcularTotaisFinanceirosGrupos();
            Object.keys(totaisGrupos).forEach(function(gid)
            {
                let $cell = jQuery('.lanc-grp-prev-liberado[data-group-id="' + gid + '"]');
                if ($cell.length)
                {
                    $cell.text(AppApi.formatMoeda(totaisGrupos[gid].previsto_liberado));
                }
            });
        }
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
            this.blocos = (res && Array.isArray(res.blocos) && res.blocos.length) ? res.blocos : ['BL 1'];
            this.colunasConfig = (res && res.colunas_config) ? res.colunas_config : null;
            this.itensGrade = (res && Array.isArray(res.itens)) ? res.itens : [];
            this.alteracoes = {};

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
            let prefixo = self.filtroCategoria === 'todas' ? (it.categoria === 'infra' ? 'INF · ' : 'HAB · ') : '';
            let label = prefixo + (it.frente_codigo ? it.frente_codigo + ' - ' : '') + it.frente_nome;
            if (label.length > 44) { label = label.substring(0, 41) + '...'; }
            let attrs = { value: String(it.frente_id) };
            if (String(it.frente_id) === String(self.filtroFrenteId)) { attrs.selected = 'selected'; }
            opts.push(UI.element('option', attrs, AppApi.esc(label)));
        });
        jQuery('#lanc-frente-select').html(opts.join(''));
    }

    /**
     * Calcula os 4 KPIs em tempo real a partir dos lançamentos por bloco na grade.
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
            if (it.is_parent) { return; }
            let est = self.getEstadoLinha(it);
            totalOrcado += Number(it.valor_orcado || 0);
            totalAnt += Number(it.acumulado_anterior || 0);
            totalMes += est.valor_mes;
            if (est.producao_qtd_mes > 0 || est.total_aptos_mes > 0 || est.valor_mes > 0) { qtdApontados++; }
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
                subtitle: qtdApontados + ' tarefa(s) apontada(s) nos blocos'
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Acumulado Anterior',
                value: UI.span('producao-kpi-value-fluid producao-sensitive d-block', AppApi.formatMoeda(totalAnt)),
                icon: 'bi-clock-history',
                tone: 'navy',
                subtitle: 'Consolidado antes de ' + AppApi.formatCompetencia(this.competencia)
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Acumulado até ' + AppApi.formatCompetencia(this.competencia),
                value: UI.span('producao-kpi-value-fluid producao-sensitive d-block', AppApi.formatMoeda(novoAcum)),
                icon: 'bi-cash-stack',
                tone: 'info',
                subtitle: 'Orçamento da obra: ' + AppApi.formatMoeda(totalOrcado)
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
            ? (qtdAlt + ' linha(s) alterada(s) aguardando gravação')
            : 'Nenhuma alteração pendente';
        jQuery('#lanc-sticky-dirty')
            .text(txt)
            .toggleClass('text-warning fw-semibold', qtdAlt > 0)
            .toggleClass('text-muted', qtdAlt === 0);
    }

    /**
     * Renderiza a Grade de Lançamento no formato exato da planilha Excel de engenharia.
     */
    renderGrade()
    {
        let r = UI.getRenderer();
        let self = this;

        // Filtra mantendo os grupos pais visíveis quando algum filho combina com o filtro
        let escopoItens = this.itensGrade.filter(function(it)
        {
            if (self.filtroCategoria !== 'todas' && it.categoria !== self.filtroCategoria) { return false; }
            if (self.filtroFrenteId && String(it.frente_id) !== String(self.filtroFrenteId)) { return false; }
            return true;
        });

        let folhaVisivel = {};
        let folhasCount = 0;
        escopoItens.forEach(function(it)
        {
            if (it.is_parent) { return; }
            let est = self.getEstadoLinha(it);
            if (self.filtroModo === 'com_valor' && est.total_aptos_mes <= 0 && est.valor_mes <= 0) { return; }
            if (self.filtroModo === 'alterados' && !self.alteracoes[String(it.no_id)]) { return; }
            if (self.filtroBusca)
            {
                let hay = ((it.codigo || '') + ' ' + (it.codigo_composicao || '') + ' ' + (it.nome || '') + ' ' + (it.frente_nome || '')).toLowerCase();
                if (hay.indexOf(self.filtroBusca) === -1) { return; }
            }
            folhaVisivel[String(it.no_id)] = true;
            folhasCount++;
        });

        // Marca ancestrais de folhas visíveis para manter cabeçalhos de grupo (01, 01.01, 01.02)
        let byId = {};
        escopoItens.forEach(function(it) { byId[String(it.no_id)] = it; });
        let grupoVisivel = {};
        Object.keys(folhaVisivel).forEach(function(fid)
        {
            let cur = byId[fid];
            let g = 0;
            while (cur && cur.parent_id && g < 20)
            {
                grupoVisivel[String(cur.parent_id)] = true;
                cur = byId[String(cur.parent_id)];
                g++;
            }
        });

        let linhasFiltradas = escopoItens.filter(function(it)
        {
            if (it.is_parent)
            {
                return (self.filtroBusca === '' && self.filtroModo === 'todos') ? true : !!grupoVisivel[String(it.no_id)];
            }
            return !!folhaVisivel[String(it.no_id)];
        });

        let visiveis = linhasFiltradas.slice(0, this.limiteExibicao);
        let totalCols = 10 + this.blocos.length;

        // Cabeçalho estilo planilha Excel com abas (Habitação | Infra | Todas) e botão "+ Blocos"
        let abasExcel = UI.div(
            'producao-scope-segmented',
            UI.element('button', { type: 'button', class: 'producao-scope-btn btn-lanc-aba' + (this.filtroCategoria === 'habitacao' ? ' is-active' : ''), 'data-cat': 'habitacao' }, 'Habitação') +
            UI.element('button', { type: 'button', class: 'producao-scope-btn btn-lanc-aba' + (this.filtroCategoria === 'infra' ? ' is-active' : ''), 'data-cat': 'infra' }, 'Infra') +
            UI.element('button', { type: 'button', class: 'producao-scope-btn btn-lanc-aba' + (this.filtroCategoria === 'todas' ? ' is-active' : ''), 'data-cat': 'todas' }, 'Todas')
        );

        let finBtnCls = this.mostrarFinanceiro ? 'btn-primary btn-sm' : 'btn-outline-secondary btn-sm';
        let finBtnLbl = this.mostrarFinanceiro ? 'Prev. Liberado / Orçado' : 'Ver Liberado / Orçado';

        let cardHeaderActions =
            abasExcel +
            UI.button('btn-lanc-toggle-financeiro', UI.icon('bi-cash-coin', 'me-1') + finBtnLbl, finBtnCls, {
                title: 'Exibir ou ocultar as colunas Previsto Liberado (conforme a produção) e Orçado Total'
            }) +
            (this.filtroCategoria !== 'infra'
                ? UI.button('btn-lanc-config-blocos', UI.icon('bi-columns-gap', 'me-1') + 'Blocos (' + this.blocos.length + ')', 'btn-outline-secondary btn-sm', { title: 'Adicionar ou remover colunas de blocos (BL 1, BL 2...)' })
                : '') +
            UI.href(
                UI.icon('bi-sliders', 'me-1') + 'Editar Base',
                '#/producao/grades',
                '_self',
                'btn btn-outline-secondary btn-sm',
                {},
                { title: 'Alterar quantidades, divisão, orçado ou colunas na base da Grade' }
            ) +
            r.statusBadge(folhasCount + ' tarefa(s)', 'secondary', 'producao-count-pill');

        if (!visiveis.length)
        {
            jQuery('#lanc-grade-container').html(
                r.card(
                    UI.icon('bi-table', 'me-1') + 'Grade de Lançamento — ' + AppApi.formatCompetencia(this.competencia, true),
                    r.emptyState('bi-clipboard-data', 'Nenhuma atividade encontrada para esta aba ou filtro.'),
                    '',
                    '',
                    cardHeaderActions
                )
            );
            return;
        }

        let getBaseCols = function(catKey)
        {
            let resolved = (typeof ProducaoGradesView !== 'undefined' && ProducaoGradesView.resolveColunas)
                ? ProducaoGradesView.resolveColunas(self.colunasConfig, catKey)
                : [];
            return resolved.filter(function(c)
            {
                return c.visible !== false && c.key !== 'valor_orcado';
            });
        };

        let colAlignClass = function(col)
        {
            if (col.key === 'codigo' || col.key === 'codigo_composicao' || col.key === 'unidade') { return 'text-center'; }
            if (col.key === 'nome' || (!col.system && col.type === 'text')) { return 'text-start'; }
            return 'text-end';
        };

        let totaisFinGrupos = this.mostrarFinanceiro ? this.calcularTotaisFinanceirosGrupos() : {};
        let finColsCount = this.mostrarFinanceiro ? 2 : 0;

        let buildGroupRowCells = function(it, baseCols, trailingLaunchColsCount)
        {
            let idxCod = baseCols.findIndex(function(c) { return c.key === 'codigo'; });
            let idxNome = baseCols.findIndex(function(c) { return c.key === 'nome'; });
            let totalBeforeFin = baseCols.length + trailingLaunchColsCount;

            let finCellsHtml = '';
            if (self.mostrarFinanceiro)
            {
                let tg = totaisFinGrupos[String(it.no_id)] || { previsto_liberado: 0, valor_orcado: 0 };
                finCellsHtml =
                    UI.td(
                        UI.span('lanc-grp-prev-liberado producao-tabular producao-sensitive fw-bold', AppApi.formatMoeda(tg.previsto_liberado), { 'data-group-id': String(it.no_id) }),
                        'lanc-col-fin text-end'
                    ) +
                    UI.td(
                        UI.span('producao-tabular producao-sensitive fw-bold', AppApi.formatMoeda(tg.valor_orcado)),
                        'lanc-col-fin text-end'
                    );
            }

            if (idxCod >= 0 && idxNome > idxCod)
            {
                let html = '';
                for (let i = 0; i < idxCod; i++) { html += UI.td(''); }
                html += UI.td(AppApi.esc(it.codigo || ''), 'lanc-col-item fw-bold');
                for (let i = idxCod + 1; i < idxNome; i++)
                {
                    html += UI.td('', baseCols[i].key === 'codigo_composicao' ? 'lanc-col-comp' : '');
                }
                let spanRest = totalBeforeFin - idxNome;
                html += UI.td(AppApi.esc(it.nome || ''), 'fw-bold text-uppercase', spanRest > 1 ? { colspan: String(spanRest) } : {});
                return html + finCellsHtml;
            }
            let cells = baseCols.map(function(c)
            {
                if (c.key === 'codigo') { return UI.td(AppApi.esc(it.codigo || ''), 'lanc-col-item fw-bold'); }
                if (c.key === 'nome') { return UI.td(AppApi.esc(it.nome || ''), 'fw-bold text-uppercase'); }
                return UI.td('');
            }).join('');
            let trailingBlank = trailingLaunchColsCount > 0 ? UI.td('', '', trailingLaunchColsCount > 1 ? { colspan: String(trailingLaunchColsCount) } : {}) : '';
            return cells + trailingBlank + finCellsHtml;
        };

        // Todas as colunas base da Grade são SOMENTE LEITURA no Lançamento (editáveis exclusivamente no Cadastro de Grade)
        let buildBaseCell = function(col, it, est)
        {
            let k = col.key;
            if (k === 'codigo') { return UI.td(AppApi.esc(it.codigo || ''), 'lanc-col-item'); }
            if (k === 'codigo_composicao') { return UI.td(AppApi.esc(it.codigo_composicao || ''), 'lanc-col-comp text-center'); }
            if (k === 'nome') { return UI.td(AppApi.esc(it.nome || ''), 'lanc-col-desc'); }
            if (k === 'unidade') { return UI.td(AppApi.esc(it.unidade || ''), 'lanc-col-und text-center'); }
            if (k === 'quantidade_total')
            {
                return UI.td(UI.span('producao-tabular', self.formatQty(est.quantidade_total)), 'lanc-col-num text-end');
            }
            if (k === 'quantidade_revisada')
            {
                let txtRev = est.quantidade_revisada !== null ? self.formatQty(est.quantidade_revisada) : '—';
                return UI.td(UI.span('producao-tabular' + (est.quantidade_revisada !== null ? ' fw-semibold' : ' text-muted'), txtRev), 'lanc-col-num text-end');
            }
            if (k === 'qtd_por_apto_prev')
            {
                return UI.td(UI.span('lanc-cell-prev producao-tabular text-muted', self.formatQty(est.qtd_por_apto_prev)), 'lanc-col-num text-end');
            }
            if (k === 'qtd_por_apto_real')
            {
                return UI.td(UI.span('producao-tabular fw-semibold', self.formatQty(est.qtd_por_apto_real)), 'lanc-col-num lanc-col-real text-end');
            }
            if (k === 'qtd_divisao')
            {
                return UI.td(UI.span('producao-tabular', self.formatQty(est.qtd_divisao)), 'lanc-col-num text-end');
            }

            // Coluna personalizada criada na Grade (exibição somente leitura formatada)
            let rawVal = (est.dados_extras && est.dados_extras[k] !== undefined && est.dados_extras[k] !== null) ? est.dados_extras[k] : '';
            if (rawVal === '')
            {
                return UI.td(UI.span('text-muted', '—'), col.type === 'text' ? 'lanc-col-extra-text' : 'lanc-col-num text-end');
            }
            if (col.type === 'currency' && !isNaN(Number(rawVal)))
            {
                return UI.td(UI.span('producao-tabular producao-sensitive', AppApi.formatMoeda(Number(rawVal))), 'lanc-col-num text-end');
            }
            if (col.type === 'percent' && !isNaN(Number(rawVal)))
            {
                return UI.td(UI.span('producao-tabular', self.formatQty(Number(rawVal)) + '%'), 'lanc-col-num text-end');
            }
            if (col.type === 'number' && !isNaN(Number(rawVal)))
            {
                return UI.td(UI.span('producao-tabular', self.formatQty(Number(rawVal))), 'lanc-col-num text-end');
            }
            return UI.td(AppApi.esc(String(rawVal)), 'lanc-col-extra-text');
        };

        let buildFinLeafCells = function(it, est)
        {
            if (!self.mostrarFinanceiro) { return ''; }
            let hintMes = (est.valor_mes > 0 && Number(it.acumulado_anterior || 0) > 0)
                ? UI.span('lanc-bloco-ant-hint producao-sensitive', '+ ' + AppApi.formatMoeda(est.valor_mes) + ' mês')
                : '';
            return UI.td(
                UI.span(
                    'lanc-cell-prev-liberado producao-tabular producao-sensitive fw-bold' + (est.previsto_liberado > 0 ? ' text-success' : ''),
                    AppApi.formatMoeda(est.previsto_liberado)
                ) + hintMes,
                'lanc-col-fin text-end'
            ) +
            UI.td(
                UI.span('producao-tabular producao-sensitive fw-semibold', AppApi.formatMoeda(est.valor_orcado)),
                'lanc-col-fin text-end'
            );
        };

        // Helper para tabela de HABITAÇÃO (colunas da Grade + BLOCOS / TOTAL APTOS / PRODUÇÃO ACUMULADA)
        let buildTabelaHabitacao = function(linhasHab)
        {
            let baseCols = getBaseCols('habitacao');
            let idxPrev = baseCols.findIndex(function(c) { return c.key === 'qtd_por_apto_prev'; });
            let idxReal = baseCols.findIndex(function(c) { return c.key === 'qtd_por_apto_real'; });
            let groupPrevReal = (idxPrev >= 0 && idxReal === idxPrev + 1);

            let blocosSubTh = self.blocos.map(function(b)
            {
                return UI.th(AppApi.esc(b), 'text-center lanc-th-sub');
            }).join('');

            let row1 = '';
            let row2 = '';
            for (let i = 0; i < baseCols.length; i++)
            {
                let c = baseCols[i];
                if (groupPrevReal && i === idxPrev)
                {
                    row1 += UI.th('QUANTIDADE POR APTO', 'text-center lanc-th-group', { colspan: '2' });
                    row2 += UI.th(AppApi.esc(baseCols[idxPrev].label), 'text-end lanc-th-sub') +
                            UI.th(AppApi.esc(baseCols[idxReal].label), 'text-end lanc-th-sub');
                    i++;
                }
                else
                {
                    row1 += UI.th(AppApi.esc(c.label), colAlignClass(c), { rowspan: '2' });
                }
            }
            row1 +=
                UI.th('BLOCOS', 'text-center lanc-th-group', { colspan: String(self.blocos.length) }) +
                UI.th('TOTAL APTOS', 'text-end', { rowspan: '2' }) +
                UI.th('PRODUÇÃO ACUMULADA', 'text-end', { rowspan: '2' }) +
                (self.mostrarFinanceiro
                    ? UI.th('PREVISTO LIBERADO (R$)', 'text-end lanc-th-fin', { rowspan: '2' }) +
                      UI.th('ORÇADO TOTAL (R$)', 'text-end lanc-th-fin', { rowspan: '2' })
                    : '');
            row2 += blocosSubTh;

            let theadHtml = UI.thead(UI.tr(row1) + UI.tr(row2));

            let rows = linhasHab.map(function(it)
            {
                if (it.is_parent)
                {
                    let grpCls = it.nivel === 0 ? 'lanc-sheet-group-0' : (it.nivel === 1 ? 'lanc-sheet-group-1' : 'lanc-sheet-group-2');
                    return UI.tr(buildGroupRowCells(it, baseCols, self.blocos.length + 2), grpCls);
                }

                let est = self.getEstadoLinha(it);
                let isDirty = !!self.alteracoes[String(it.no_id)];

                let baseHtml = baseCols.map(function(c) { return buildBaseCell(c, it, est); }).join('');

                let blocosCells = self.blocos.map(function(b)
                {
                    let vBloco = Number(est.blocos[b] || 0);
                    let vAnt = Number((it.blocos_anterior && it.blocos_anterior[b]) || 0);
                    let inp = UI.element('input', {
                        type: 'text', inputmode: 'decimal',
                        class: 'lanc-sheet-input lanc-in-bloco',
                        'data-no-id': String(it.no_id), 'data-bloco': b, 'data-col-nav': 'bloco_' + b,
                        value: self.formatQty(vBloco)
                    });
                    let hint = vAnt > 0 ? UI.span('lanc-bloco-ant-hint', 'ant: ' + self.formatQty(vAnt)) : '';
                    return UI.td(inp + hint, 'lanc-col-bloco');
                }).join('');

                let titleAcum = 'Avanço físico: ' + AppApi.formatNota(est.percentual_produzido) + (it.valor_orcado > 0 ? ' · Orçado: ' + AppApi.formatMoeda(it.valor_orcado) : '');

                return UI.tr(
                    baseHtml +
                    blocosCells +
                    UI.td(UI.span('lanc-cell-total-aptos producao-tabular fw-semibold', self.formatQty(est.total_aptos_acum)), 'lanc-col-num text-end') +
                    UI.td(UI.span('lanc-cell-prod-acum producao-tabular fw-bold', self.formatQty(est.producao_qtd_acum), { title: titleAcum }), 'lanc-col-num text-end') +
                    buildFinLeafCells(it, est),
                    'lanc-sheet-task-row' + (isDirty ? ' lanc-row-dirty' : '')
                );
            }).join('');

            return UI.div(
                'lanc-sheet-scroll',
                UI.table(theadHtml + UI.tbody(rows), 'table table-bordered table-sm align-middle lanc-sheet-table mb-0')
            );
        };

        // Helper para tabela de INFRA (colunas da Grade + PRODUÇÃO MENSAL | PROD ACUMULADO ATUAL | PERCENTUAL PRODUZIDO)
        let buildTabelaInfra = function(linhasInf)
        {
            let baseCols = getBaseCols('infra');
            let baseTh = baseCols.map(function(c)
            {
                return UI.th(AppApi.esc(c.label), colAlignClass(c));
            }).join('');

            let theadHtml = UI.thead(
                UI.tr(
                    baseTh +
                    UI.th('PRODUÇÃO MENSAL', 'text-end') +
                    UI.th('PROD ACUMULADO ATUAL', 'text-end') +
                    UI.th('PERCENTUAL PRODUZIDO', 'text-end') +
                    (self.mostrarFinanceiro
                        ? UI.th('PREVISTO LIBERADO (R$)', 'text-end lanc-th-fin') +
                          UI.th('ORÇADO TOTAL (R$)', 'text-end lanc-th-fin')
                        : '')
                )
            );

            let rows = linhasInf.map(function(it)
            {
                if (it.is_parent)
                {
                    let grpCls = it.nivel === 0 ? 'lanc-sheet-group-0' : (it.nivel === 1 ? 'lanc-sheet-group-1' : 'lanc-sheet-group-2');
                    return UI.tr(buildGroupRowCells(it, baseCols, 3), grpCls);
                }

                let est = self.getEstadoLinha(it);
                let isDirty = !!self.alteracoes[String(it.no_id)];

                let baseHtml = baseCols.map(function(c) { return buildBaseCell(c, it, est); }).join('');

                let vAntQtd = Number(it.producao_qtd_anterior || 0);
                let inputProdMes = UI.element('input', {
                    type: 'text', inputmode: 'decimal',
                    class: 'lanc-sheet-input lanc-in-bloco lanc-in-prod-mensal',
                    'data-no-id': String(it.no_id), 'data-col-nav': 'inf_prod_mes',
                    placeholder: '0,00',
                    value: est.producao_qtd_mes > 0 ? self.formatQty(est.producao_qtd_mes) : ''
                });
                let hintAnt = vAntQtd > 0 ? UI.span('lanc-bloco-ant-hint', 'ant: ' + self.formatQty(vAntQtd)) : '';

                let titleAcum = it.valor_orcado > 0 ? ('Orçado: ' + AppApi.formatMoeda(it.valor_orcado)) : '';

                return UI.tr(
                    baseHtml +
                    UI.td(inputProdMes + hintAnt, 'lanc-col-num') +
                    UI.td(UI.span('lanc-cell-prod-acum producao-tabular fw-semibold', self.formatQty(est.producao_qtd_acum), { title: titleAcum }), 'lanc-col-num text-end') +
                    UI.td(UI.span('lanc-cell-pct-prod producao-tabular fw-bold', self.formatQty(est.percentual_produzido) + '%'), 'lanc-col-num text-end') +
                    buildFinLeafCells(it, est),
                    'lanc-sheet-task-row' + (isDirty ? ' lanc-row-dirty' : '')
                );
            }).join('');

            return UI.div(
                'lanc-sheet-scroll',
                UI.table(theadHtml + UI.tbody(rows), 'table table-bordered table-sm align-middle lanc-sheet-table mb-0')
            );
        };

        let tableHtml = '';
        if (this.filtroCategoria === 'infra')
        {
            tableHtml = buildTabelaInfra(visiveis);
        }
        else if (this.filtroCategoria === 'habitacao')
        {
            tableHtml = buildTabelaHabitacao(visiveis);
        }
        else
        {
            let onlyHab = visiveis.filter(function(x) { return x.categoria === 'habitacao'; });
            let onlyInf = visiveis.filter(function(x) { return x.categoria === 'infra'; });
            if (onlyHab.length)
            {
                tableHtml += UI.div('mb-3',
                    UI.div('small fw-bold text-uppercase text-muted mb-1', UI.icon('bi-house-door-fill', 'me-1') + 'Habitação (por Blocos / Aptos)') +
                    buildTabelaHabitacao(onlyHab)
                );
            }
            if (onlyInf.length)
            {
                tableHtml += UI.div('',
                    UI.div('small fw-bold text-uppercase text-muted mb-1', UI.icon('bi-signpost-split-fill', 'me-1') + 'Infra (por Produção Mensal)') +
                    buildTabelaInfra(onlyInf)
                );
            }
        }

        let restantes = linhasFiltradas.length - visiveis.length;
        let pagHtml = restantes > 0
            ? UI.div('d-flex align-items-center justify-content-center gap-2 mt-2',
                UI.button('btn-lanc-mais', UI.icon('bi-plus-circle', 'me-1') + 'Mostrar mais (' + Math.min(100, restantes) + ')', 'btn-outline-primary btn-sm') +
                UI.button('btn-lanc-todos', 'Mostrar todas as linhas (' + linhasFiltradas.length + ')', 'btn-outline-secondary btn-sm')
            )
            : '';

        let cardHtml = r.card(
            UI.icon('bi-table', 'me-1') + 'Grade de Lançamento — ' + AppApi.formatCompetencia(this.competencia, true),
            tableHtml + pagHtml,
            '',
            '',
            cardHeaderActions
        );

        jQuery('#lanc-grade-container').html(cardHtml);
    }

    /**
     * Persiste todos os itens alterados (quantidades + lançamentos por bloco) via POST /lancamentos/lote.
     */
    async salvarLote()
    {
        let keys = Object.keys(this.alteracoes);
        if (!keys.length)
        {
            AppApi.toast('Nenhuma alteração pendente para salvar nesta competência.', 'info');
            return;
        }

        let self = this;
        let itensPayload = keys.map(function(k)
        {
            let alt = self.alteracoes[k];
            let orig = self.findItem(alt.no_id);
            let est = orig ? self.getEstadoLinha(orig) : null;
            let rowPayload = {
                no_id: Number(alt.no_id),
                observacoes: alt.observacoes || ''
            };
            if (orig && orig.categoria === 'infra')
            {
                rowPayload.producao_qtd_mes = est ? est.producao_qtd_mes : Number(alt.producao_qtd_mes || 0);
            }
            else
            {
                rowPayload.blocos = est ? est.blocos : (alt.blocos || {});
            }
            return rowPayload;
        });

        let payload = {
            obra_id: Number(this.obraIdSelecionada),
            competencia: this.competencia,
            data_lancamento: String(jQuery('#lanc-data').val() || AppApi.todayIso()),
            responsavel: String(jQuery('#lanc-responsavel').val() || '').trim(),
            itens: itensPayload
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
