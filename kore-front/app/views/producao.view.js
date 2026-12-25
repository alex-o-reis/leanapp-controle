/**
 * ProducaoView — Painel Executivo e Árvores Físico-Financeiras de Produção
 * (Consolidado, Habitação e Infra) do módulo LeanApp Controle.
 *
 * Rotas suportadas pelo submenu retrátil "Produção":
 *   - #/producao/todas     -> Visão Consolidada (Habitação + Infra)
 *   - #/producao/habitacao -> Janela focada em Habitação
 *   - #/producao/infra     -> Janela focada em Infra
 *
 * Construída 100% via UI.* e LeanAppRenderer (zero HTML cru).
 */
class ProducaoView extends View
{
    static ultimaObraId = null;
    static ultimaCompetenciaFiltro = '';
    static ocultarValores = false;

    constructor(params = {})
    {
        super(params);
        let cat = String((params && params.categoria) || 'todas').toLowerCase();
        this.categoria = (cat === 'habitacao' || cat === 'infra') ? cat : 'todas';
        this.obras = [];
        this.obraIdSelecionada = null;
        this.competenciasDisponiveis = [];
        this.competenciaSelecionada = ProducaoView.ultimaCompetenciaFiltro || '';
        this.todosNos = [];
        this.selectedNodeId = null;
        this.panelAberto = true;
        this.termoBuscaArvore = '';
        this.expandedNodes = {};
        this.sectionCollapsed = { habitacao: false, infra: false };

        // Estado dos filtros da tabela geral "Detalhamento das tarefas"
        this.filtroBuscaTarefas = '';
        this.filtroFrenteId = '';
        this.filtroStatusTarefas = '';
        this.ordenacaoTarefas = 'arvore';
        this.somenteFolhas = true;
        this.limiteTarefas = 15;

        // Estado da importação de planilha Excel/CSV
        this.importArquivoAtual = null;
        this.importPreview = null;
        this.importColumnOverrides = {};

        this.renderShell();
        this.carregarInicial();
    }

    /**
     * Retorna os metadados visuais (título, ícone, tom e hash) do escopo ativo.
     */
    getCategoriaMeta(catKey = null)
    {
        let key = catKey || this.categoria;
        if (key === 'infra')
        {
            return {
                key: 'infra',
                titulo: 'Infra',
                tituloPagina: 'Módulo Controle — Infra',
                icone: 'bi-signpost-split-fill',
                tone: 'info',
                hash: '#/producao/infra',
                ajuda: 'Acompanhe o avanço físico-financeiro, frentes e tarefas de Infraestrutura da obra selecionada.'
            };
        }
        if (key === 'habitacao')
        {
            return {
                key: 'habitacao',
                titulo: 'Habitação',
                tituloPagina: 'Módulo Controle — Habitação',
                icone: 'bi-house-door-fill',
                tone: 'navy',
                hash: '#/producao/habitacao',
                ajuda: 'Acompanhe o avanço físico-financeiro, frentes e tarefas de Habitação da obra selecionada.'
            };
        }

        return {
            key: 'todas',
            titulo: 'Consolidado',
            tituloPagina: 'Módulo Controle — Produção Acumulada',
            icone: 'bi-grid-1x2-fill',
            tone: 'primary',
            hash: '#/producao/todas',
            ajuda: 'Visão físico-financeira consolidada de Habitação e Infra com ranking por frente, árvore editável e detalhamento de tarefas.'
        };
    }

    /**
     * Retorna a obra atualmente selecionada no filtro superior.
     */
    getObraAtual()
    {
        let id = Number(this.obraIdSelecionada || 0);
        return this.obras.find(function(o) { return Number(o.id) === id; }) || null;
    }

    /**
     * Retorna a competência predominante dos nós da obra (ou mês atual como fallback).
     */
    getCompetenciaAtual()
    {
        if (this.competenciaSelecionada)
        {
            return this.competenciaSelecionada;
        }
        let nosEscopo = this.getNosEscopo();
        for (let i = 0; i < nosEscopo.length; i++)
        {
            if (nosEscopo[i].competencia)
            {
                return String(nosEscopo[i].competencia);
            }
        }
        for (let j = 0; j < this.todosNos.length; j++)
        {
            if (this.todosNos[j].competencia)
            {
                return String(this.todosNos[j].competencia);
            }
        }
        return AppApi.todayIso().substring(0, 7);
    }

    /**
     * Retorna os nós filtrados pelo escopo ativo (todas, habitacao ou infra).
     */
    getNosEscopo(catKey = null)
    {
        let escopo = catKey || this.categoria;
        if (escopo === 'todas')
        {
            return this.todosNos;
        }
        return this.todosNos.filter(function(n) { return n.categoria === escopo; });
    }

    /**
     * Renderiza o esqueleto completo da tela de Produção.
     */
    renderShell()
    {
        let r = UI.getRenderer();
        let meta = this.getCategoriaMeta();
        AppApi.setPageTitle(meta.tituloPagina, meta.hash);

        let scopeSwitcher = UI.div(
            'producao-scope-segmented',
            UI.element('button', {
                type: 'button',
                class: 'producao-scope-btn' + (this.categoria === 'todas' ? ' is-active' : ''),
                'data-scope': 'todas'
            }, 'Todas as abas') +
            UI.element('button', {
                type: 'button',
                class: 'producao-scope-btn' + (this.categoria === 'habitacao' ? ' is-active' : ''),
                'data-scope': 'habitacao'
            }, 'Habitação') +
            UI.element('button', {
                type: 'button',
                class: 'producao-scope-btn' + (this.categoria === 'infra' ? ' is-active' : ''),
                'data-scope': 'infra'
            }, 'Infra')
        );

        let privLabel = ProducaoView.ocultarValores ? 'Mostrar valores' : 'Ocultar valores';
        let privIcon = ProducaoView.ocultarValores ? 'bi-eye' : 'bi-eye-slash';

        let exportGroup = UI.div(
            'btn-group btn-group-sm',
            UI.button(
                'btn-exportar-excel-producao',
                UI.icon('bi-file-earmark-excel', 'me-1') + 'Excel',
                'btn-outline-success btn-sm',
                { title: 'Exportar planilha Excel (.xlsx) escolhendo qualquer pasta de destino' }
            ) +
            UI.element('button', {
                type: 'button',
                class: 'btn btn-outline-success btn-sm dropdown-toggle dropdown-toggle-split',
                'data-bs-toggle': 'dropdown',
                'aria-expanded': 'false',
                title: 'Mais opções de exportação'
            }, UI.span('visually-hidden', 'Opções de exportação')) +
            UI.ul(
                UI.li(
                    UI.element('button', {
                        type: 'button',
                        class: 'dropdown-item small',
                        id: 'btn-exportar-excel-menu'
                    }, UI.icon('bi-file-earmark-excel', 'me-2 text-success') + 'Excel (.xlsx) — Escolher pasta')
                ) +
                UI.li(
                    UI.element('button', {
                        type: 'button',
                        class: 'dropdown-item small',
                        id: 'btn-exportar-csv-producao'
                    }, UI.icon('bi-filetype-csv', 'me-2 text-secondary') + 'CSV (.csv) — Escolher pasta')
                ),
                'dropdown-menu dropdown-menu-end'
            )
        );

        let headerActions =
            UI.button(
                'btn-toggle-privacidade',
                UI.icon(privIcon, 'me-1') + UI.span('', privLabel, { id: 'label-toggle-privacidade' }),
                ProducaoView.ocultarValores ? 'btn-navy btn-sm' : 'btn-outline-secondary btn-sm',
                { title: 'Desfocar valores monetários (R$) mantendo percentuais visíveis' }
            ) +
            UI.button(
                'btn-abrir-importar-producao',
                UI.icon('bi-file-earmark-arrow-up', 'me-1') + 'Importar',
                'btn-outline-primary btn-sm',
                { title: 'Importar planilha de medição (.xlsx, .xls ou .csv) para esta obra' }
            ) +
            exportGroup +
            UI.button(
                'btn-imprimir-producao',
                UI.icon('bi-printer'),
                'btn-outline-secondary btn-sm',
                { title: 'Imprimir ou salvar PDF do relatório do Módulo Controle' }
            ) +
            UI.button(
                'btn-toggle-arvore-direita',
                UI.icon('bi-layout-sidebar-inset-reverse', 'me-1') + UI.span('', 'Ocultar Árvore', { id: 'label-toggle-arvore' }),
                'btn-outline-secondary btn-sm',
                { title: 'Recolher ou expandir o painel da árvore à direita' }
            ) +
            UI.button(
                'btn-ir-lancamento-producao',
                UI.icon('bi-plus-lg', 'me-1') + 'Lançar Produção',
                'btn-primary btn-sm',
                { title: 'Abrir tela de Lançamento de Produção para esta obra' }
            );

        let filtersHtml =
            r.nativeSelect('producao-obra-select', '', [{ value: '', text: 'Carregando obras...' }], false, 'form-select-sm producao-obra-select') +
            r.nativeSelect('producao-comp-select', '', [{ value: '', text: 'Base · Atual' }], false, 'form-select-sm w-auto producao-comp-select') +
            scopeSwitcher;

        let filterRight = UI.button(
            'btn-ir-tarefas-producao',
            UI.icon('bi-list-task', 'me-1') + 'Tarefas',
            'btn-outline-secondary btn-sm',
            { title: 'Rolar até a tabela Detalhamento das Tarefas' }
        );

        let printHeaderSlot = UI.div('', '', { id: 'producao-print-header' });
        let header = r.pageHeader(meta.tituloPagina, meta.ajuda, headerActions);
        let filterBar = r.filterBar(filtersHtml, filterRight);
        let kpiRow = UI.div('row g-3 mb-2', '', { id: 'producao-kpis' });

        let noticeStrip = UI.div(
            'producao-notice-strip mb-3',
            UI.icon('bi-info-circle-fill text-primary flex-shrink-0') +
            UI.span(
                '',
                'Este painel acompanha ' + UI.strong('produção medida') +
                ' consolidada pelas atividades finais para evitar dupla contagem entre grupos e subitens. Os valores não indicam pagamentos, recebimentos nem saldo de caixa.'
            )
        );

        // Linha executiva: Avanço por frente (esquerda) + Resumo da medição (direita)
        let executiveRow = UI.div(
            'row g-3 mb-3',
            UI.div('col-12 col-xl-8', UI.div('', '', { id: 'producao-frentes-container' })) +
            UI.div('col-12 col-xl-4', UI.div('', '', { id: 'producao-resumo-container' }))
        );

        // Área de gestão hierárquica: Detalhes do item selecionado (esquerda) + Árvore lateral (direita)
        let mainPane = UI.div(
            'producao-main-pane',
            UI.div('', UI.div('text-center text-muted py-5', 'Carregando dados de Produção...'), { id: 'producao-detail-container' }),
            { id: 'producao-main-pane' }
        );

        let treeSearchBar = UI.div(
            'producao-tree-search-wrap',
            UI.div(
                'input-group input-group-sm',
                UI.span('input-group-text bg-white border-end-0 text-muted', UI.icon('bi-search')) +
                UI.element('input', {
                    type: 'text',
                    id: 'producao-tree-search',
                    class: 'form-control border-start-0',
                    placeholder: 'Filtrar árvore...'
                })
            )
        );

        let treeHeaderActions = UI.div(
            'd-flex align-items-center gap-1',
            UI.button('btn-arvore-expandir-tudo', UI.icon('bi-arrows-expand'), 'btn-outline-secondary btn-sm producao-icon-btn', { title: 'Expandir todos os nós' }) +
            UI.button('btn-arvore-recolher-tudo', UI.icon('bi-arrows-collapse'), 'btn-outline-secondary btn-sm producao-icon-btn', { title: 'Recolher todos os nós' }) +
            UI.button('btn-arvore-fechar', UI.icon('bi-x-lg'), 'btn-outline-secondary btn-sm producao-icon-btn', { title: 'Ocultar painel lateral' })
        );

        let treePanelHeader = UI.div(
            'producao-tree-panel-header',
            UI.div(
                'd-flex align-items-center gap-2',
                UI.icon(meta.icone, 'producao-section-icon-' + meta.tone) +
                UI.strong(this.categoria === 'todas' ? 'Árvores da Obra' : 'Árvore de ' + meta.titulo, 'producao-tree-panel-title')
            ) +
            treeHeaderActions
        );

        let treePanelBody = UI.div(
            'producao-tree-panel-body',
            treeSearchBar +
            UI.div('', '', { id: 'producao-tree-container' })
        );

        let rightPanel = UI.element(
            'aside',
            { id: 'producao-tree-panel', class: 'producao-tree-panel' },
            treePanelHeader + treePanelBody
        );

        let workspace = UI.div('producao-workspace mb-3', mainPane + rightPanel, { id: 'producao-workspace' });

        // Tabela consolidada "Detalhamento das tarefas"
        let tasksSection = UI.div('mb-3', '', { id: 'producao-tasks-container' });
        let printFooterSlot = UI.div('', '', { id: 'producao-print-footer' });

        // Modal de criação e edição físico-financeira de item
        let modalBody =
            UI.hidden('no-id', '') +
            UI.hidden('no-obra-id', '') +
            UI.hidden('no-parent-id', '') +
            UI.div('alert alert-light border py-2 px-3 mb-3 small', '', { id: 'no-contexto-info' }) +
            UI.div(
                'row g-2 mb-1',
                UI.col(4, r.nativeSelect('no-categoria-select', 'Árvore / Aba', [
                    { value: 'habitacao', text: 'Habitação' },
                    { value: 'infra', text: 'Infra' }
                ], true)) +
                UI.col(4, UI.input('text', 'no-codigo', false, 'Código WBS (ex.: 01.01)', '')) +
                UI.col(4, UI.input('text', 'no-composicao', false, 'Composição (ex.: C.241)', ''))
            ) +
            UI.div(
                'row g-2 mb-1',
                UI.col(8, UI.input('text', 'no-nome', true, 'Descrição / Nome do Item', '')) +
                UI.col(2, UI.input('text', 'no-unidade', false, 'Unid.', '', false, '', 20)) +
                UI.col(2, UI.input('number', 'no-ordem', false, 'Ordem', '0', false, '', null, 0, 9999, 1))
            ) +
            UI.div(
                'row g-2 mb-1',
                UI.col(4, UI.input('number', 'no-valor-orcado', false, 'Valor Orçado (R$)', '0', false, '', null, 0, 999999999, 0.01)) +
                UI.col(4, UI.input('number', 'no-valor-medido', false, 'Medido Acumulado (R$)', '0', false, '', null, 0, 999999999, 0.01)) +
                UI.col(4, UI.input('number', 'no-valor-mes', false, 'Produção no Mês (R$)', '0', false, '', null, 0, 999999999, 0.01))
            ) +
            UI.div(
                'row g-2 mb-1',
                UI.col(5, r.nativeSelect('no-status', 'Status', [
                    { value: 'nao_iniciado', text: 'Não iniciado' },
                    { value: 'em_andamento', text: 'Em andamento' },
                    { value: 'concluido', text: 'Concluído' },
                    { value: 'atrasado', text: 'Atrasado' }
                ], true)) +
                UI.col(3, UI.input('number', 'no-progresso', false, 'Avanço (%)', '0', false, '', null, 0, 999, 0.1)) +
                UI.col(4, UI.input('month', 'no-competencia', false, 'Competência', ''))
            ) +
            UI.small('Dica: quando o Valor Orçado for maior que zero, o Avanço (%) é calculado automaticamente por Medido ÷ Orçado.', 'text-muted d-block mb-2') +
            UI.textarea('Observações', 'no-observacoes', 2, '');

        let modalFooter =
            UI.button('btn-cancelar-no', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-salvar-no', 'Salvar Item', 'btn-primary');

        let modalNo = UI.modal('modal-producao-no', 'Item de Produção', modalBody, modalFooter, 'modal-lg');

        // Modal de importação de planilha Excel/CSV com pré-visualização
        let importHeaderBanner = UI.div(
            'alert alert-light border d-flex align-items-center justify-content-between flex-wrap gap-2 py-2 px-3 mb-3 small',
            UI.div('', UI.icon('bi-building', 'me-1 text-primary') + UI.span('', 'Obra destino: ') + UI.element('strong', { id: 'import-obra-label' }, '—')) +
            UI.button('btn-baixar-modelo-import', UI.icon('bi-file-earmark-spreadsheet', 'me-1') + 'Baixar Planilha Modelo (.xlsx)', 'btn-outline-primary btn-sm')
        );

        let importForm =
            UI.div(
                'row g-2 mb-2',
                UI.col(5, UI.fileUpload('import-arquivo', 'Planilha de Medição (.xlsx, .xls ou .csv)', false, '.xlsx,.xls,.csv')) +
                UI.col(2, UI.input('month', 'import-competencia', false, 'Competência', '')) +
                UI.col(3, r.nativeSelect('import-modo', 'Modo de Importação', [
                    { value: 'substituir', text: 'Substituir aba(s) do arquivo' },
                    { value: 'acrescentar', text: 'Acrescentar à árvore atual' }
                ], false)) +
                UI.col(2, r.nativeSelect('import-categoria-padrao', 'Aba padrão', [
                    { value: 'habitacao', text: 'Habitação' },
                    { value: 'infra', text: 'Infra' }
                ], false))
            );

        let importPreviewBox = UI.div(
            'producao-import-preview',
            '',
            { id: 'import-preview-container' }
        );

        let importFooter =
            UI.button('btn-cancelar-import', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-confirmar-importacao', UI.icon('bi-check2-circle', 'me-1') + 'Confirmar Importação', 'btn-primary', { disabled: 'disabled' });

        let modalImport = UI.modal('modal-importar-producao', 'Importar Planilha de Medição (Excel / CSV)', importHeaderBanner + importForm + importPreviewBox, importFooter, 'modal-xl');

        let rootClass = 'leanapp-has-print-header' + (ProducaoView.ocultarValores ? ' producao-hide-values' : '');
        let rootHtml = UI.div(
            rootClass,
            printHeaderSlot + header + filterBar + kpiRow + noticeStrip + executiveRow + workspace + tasksSection + printFooterSlot + modalNo + modalImport,
            { id: 'producao-root' }
        );

        jQuery('.conteudo-interno').html(rootHtml);
        this.bindEvents();
    }

    /**
     * Registra todos os manipuladores de eventos com namespace .producaoView.
     */
    bindEvents()
    {
        let self = this;
        jQuery(document).off('.producaoView');

        // Troca de obra selecionada
        jQuery(document).on('change.producaoView', '#producao-obra-select', function()
        {
            let novaObra = Number(jQuery(this).val() || 0);
            if (novaObra > 0)
            {
                self.obraIdSelecionada = novaObra;
                ProducaoView.ultimaObraId = novaObra;
                self.competenciaSelecionada = '';
                ProducaoView.ultimaCompetenciaFiltro = '';
                self.selectedNodeId = null;
                self.filtroFrenteId = '';
                self.limiteTarefas = 15;
                self.carregarProducao();
            }
        });

        // Troca de competência (mês/ano) alimentada pelo banco producao_lancamentos
        jQuery(document).on('change.producaoView', '#producao-comp-select', function()
        {
            let comp = String(jQuery(this).val() || '');
            self.competenciaSelecionada = comp;
            ProducaoView.ultimaCompetenciaFiltro = comp;
            self.carregarProducao();
        });

        // Troca de escopo segmentado (Todas as abas | Habitação | Infra)
        jQuery(document).on('click.producaoView', '.producao-scope-btn[data-scope], .producao-split-item[data-scope]', function()
        {
            let scope = String(jQuery(this).attr('data-scope') || '').toLowerCase();
            if (!scope)
            {
                return;
            }
            let alvo = '#/producao/' + scope;
            if (window.location.hash !== alvo)
            {
                window.location.hash = alvo;
            }
        });

        // Atalho para abrir Lançamento de Produção mantendo a obra atual
        jQuery(document).on('click.producaoView', '#btn-ir-lancamento-producao', function()
        {
            if (self.obraIdSelecionada)
            {
                ProducaoView.ultimaObraId = Number(self.obraIdSelecionada);
            }
            window.location.hash = '#/producao/lancamento';
        });

        // Atalho de rolagem suave até Detalhamento das Tarefas (esboço original)
        jQuery(document).on('click.producaoView', '#btn-ir-tarefas-producao', function()
        {
            let el = document.getElementById('producao-tasks-container');
            if (el && typeof el.scrollIntoView === 'function')
            {
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        });

        // Toggle de privacidade (Ocultar / Mostrar valores monetários R$)
        jQuery(document).on('click.producaoView', '#btn-toggle-privacidade', function()
        {
            ProducaoView.ocultarValores = !ProducaoView.ocultarValores;
            jQuery('#producao-root').toggleClass('producao-hide-values', ProducaoView.ocultarValores);
            let $btn = jQuery(this);
            $btn.toggleClass('btn-navy', ProducaoView.ocultarValores);
            $btn.toggleClass('btn-outline-secondary', !ProducaoView.ocultarValores);
            $btn.find('i.bi')
                .toggleClass('bi-eye', ProducaoView.ocultarValores)
                .toggleClass('bi-eye-slash', !ProducaoView.ocultarValores);
            jQuery('#label-toggle-privacidade').text(ProducaoView.ocultarValores ? 'Mostrar valores' : 'Ocultar valores');
        });

        // Abrir modal de importação de planilha Excel/CSV
        jQuery(document).on('click.producaoView', '#btn-abrir-importar-producao', function()
        {
            self.abrirModalImportacao();
        });

        // Baixar planilha modelo (.xlsx) escolhendo qualquer pasta
        jQuery(document).on('click.producaoView', '#btn-baixar-modelo-import', async function()
        {
            let status = await ProducaoImportService.downloadTemplate();
            if (status === 'saved')
            {
                AppApi.toast('Planilha modelo (.xlsx) salva na pasta escolhida!', 'success');
            }
            else if (status === 'downloaded')
            {
                AppApi.toast('Planilha modelo (.xlsx) gerada com as abas Habitação e Infra.', 'success');
            }
        });

        // Selecionar arquivo ou alterar parâmetros no modal de importação -> gera pré-visualização imediata
        jQuery(document).on('change.producaoView', '#import-arquivo', function()
        {
            let files = this.files;
            self.importArquivoAtual = (files && files.length) ? files[0] : null;
            self.importColumnOverrides = {};
            self.processarPreviewImportacao();
        });

        jQuery(document).on('change.producaoView', '#import-competencia, #import-categoria-padrao', function()
        {
            if (self.importArquivoAtual)
            {
                self.processarPreviewImportacao();
            }
        });

        // Ajuste manual de coluna mapeada (Orçado / Medido / Produção Mês) na pré-visualização
        jQuery(document).on('change.producaoView', '.import-col-override', function()
        {
            let sheetName = String(jQuery(this).attr('data-sheet') || '');
            let field = String(jQuery(this).attr('data-field') || '');
            let val = String(jQuery(this).val() || '');
            if (sheetName && field)
            {
                if (!self.importColumnOverrides[sheetName])
                {
                    self.importColumnOverrides[sheetName] = {};
                }
                self.importColumnOverrides[sheetName][field] = val;
                self.processarPreviewImportacao();
            }
        });

        // Confirmar importação em lote
        jQuery(document).on('click.producaoView', '#btn-confirmar-importacao', function()
        {
            self.confirmarImportacao();
        });

        // Exportação Excel (.xlsx) escolhendo qualquer pasta
        jQuery(document).on('click.producaoView', '#btn-exportar-excel-producao, #btn-exportar-excel-menu', function()
        {
            self.exportarExcel();
        });

        // Exportação CSV das tarefas filtradas
        jQuery(document).on('click.producaoView', '#btn-exportar-csv-producao', function()
        {
            self.exportarTarefasCsv();
        });

        // Impressão / PDF
        jQuery(document).on('click.producaoView', '#btn-imprimir-producao', function()
        {
            self.renderPrintChrome();
            window.print();
        });

        // Recolher / expandir painel lateral direito
        jQuery(document).on('click.producaoView', '#btn-toggle-arvore-direita, #btn-arvore-fechar', function()
        {
            self.panelAberto = !self.panelAberto;
            self.aplicarEstadoPainel();
        });

        // Filtro rápido na árvore
        jQuery(document).on('input.producaoView', '#producao-tree-search', function()
        {
            self.termoBuscaArvore = String(jQuery(this).val() || '').trim().toLowerCase();
            self.renderArvore();
        });

        // Expandir / Recolher todos os nós
        jQuery(document).on('click.producaoView', '#btn-arvore-expandir-tudo', function()
        {
            self.sectionCollapsed.habitacao = false;
            self.sectionCollapsed.infra = false;
            self.todosNos.forEach(function(n)
            {
                self.expandedNodes[String(n.id)] = true;
            });
            self.renderArvore();
        });

        jQuery(document).on('click.producaoView', '#btn-arvore-recolher-tudo', function()
        {
            self.todosNos.forEach(function(n)
            {
                self.expandedNodes[String(n.id)] = false;
            });
            self.renderArvore();
        });

        // Recolher / expandir seção de categoria na árvore (modo consolidado)
        jQuery(document).on('click.producaoView', '.producao-section-toggle', function()
        {
            let cat = String(jQuery(this).attr('data-cat') || '');
            if (cat === 'habitacao' || cat === 'infra')
            {
                self.sectionCollapsed[cat] = !self.sectionCollapsed[cat];
                self.renderArvore();
            }
        });

        // Expandir / Recolher um nó pai específico na árvore
        jQuery(document).on('click.producaoView', '.producao-node-toggle', function(e)
        {
            e.stopPropagation();
            let id = String(jQuery(this).attr('data-id') || '');
            if (id)
            {
                self.expandedNodes[id] = !self.expandedNodes[id];
                self.renderArvore();
            }
        });

        // Clique em uma barra do ranking "Avanço por frente" -> seleciona frente na árvore e filtra tarefas
        jQuery(document).on('click.producaoView', '.producao-frente-row', function()
        {
            let id = Number(jQuery(this).attr('data-id') || 0);
            if (id <= 0)
            {
                return;
            }
            let mesmaFrente = String(self.filtroFrenteId) === String(id);
            self.selectedNodeId = id;
            self.filtroFrenteId = mesmaFrente ? '' : String(id);
            self.limiteTarefas = 15;
            self.garantirAncestraisExpandidos(id);
            self.renderAvancoFrentes();
            self.renderArvore();
            self.renderDetalhes();
            self.renderTabelaTarefas();
        });

        // Selecionar nó na árvore, breadcrumb, subitens ou tabela geral
        jQuery(document).on('click.producaoView', '.producao-select-node', function(e)
        {
            if (jQuery(e.target).closest('button').length && !jQuery(this).is('button'))
            {
                return;
            }
            let id = Number(jQuery(this).attr('data-id') || 0);
            let scrollDetalhe = jQuery(this).attr('data-scroll-detail') === '1';
            if (id > 0)
            {
                self.selectedNodeId = id;
                self.garantirAncestraisExpandidos(id);
                self.renderAvancoFrentes();
                self.renderArvore();
                self.renderDetalhes();
                if (scrollDetalhe)
                {
                    let el = document.getElementById('producao-detail-container');
                    if (el && typeof el.scrollIntoView === 'function')
                    {
                        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                }
            }
        });

        // Adicionar item raiz em uma categoria
        jQuery(document).on('click.producaoView', '.btn-add-raiz-arvore', function(e)
        {
            e.stopPropagation();
            let catAttr = String(jQuery(this).attr('data-categoria') || '');
            let catAlvo = (catAttr === 'habitacao' || catAttr === 'infra')
                ? catAttr
                : (self.categoria === 'todas' ? 'habitacao' : self.categoria);
            self.abrirModalNo({ categoria: catAlvo, parentId: null, permitirTrocarCategoria: self.categoria === 'todas' && !catAttr });
        });

        // Adicionar subitem filho de um nó
        jQuery(document).on('click.producaoView', '.btn-add-subitem', function(e)
        {
            e.stopPropagation();
            let parentId = Number(jQuery(this).attr('data-parent-id') || 0);
            let parentNode = self.findNode(parentId);
            if (!parentNode)
            {
                return;
            }
            self.abrirModalNo({ categoria: parentNode.categoria, parentId: parentNode.id, permitirTrocarCategoria: false });
        });

        // Editar nó
        jQuery(document).on('click.producaoView', '.btn-editar-no', function(e)
        {
            e.stopPropagation();
            let id = Number(jQuery(this).attr('data-id') || 0);
            let node = self.findNode(id);
            if (node)
            {
                self.abrirModalNo({ node: node, permitirTrocarCategoria: false });
            }
        });

        // Excluir nó
        jQuery(document).on('click.producaoView', '.btn-excluir-no', function(e)
        {
            e.stopPropagation();
            let id = Number(jQuery(this).attr('data-id') || 0);
            let node = self.findNode(id);
            if (!node)
            {
                return;
            }
            let qtdFilhos = self.getChildren(node.id).length;
            let aviso = qtdFilhos > 0
                ? 'Deseja excluir "' + node.nome + '" e todos os seus subitens vinculados?'
                : 'Deseja excluir o item "' + node.nome + '"?';

            AppApi.confirm('Excluir Item de Produção', aviso, async function()
            {
                try
                {
                    await AppApi.del('producao/' + node.id);
                    AppApi.toast('Item removido com sucesso!', 'success');
                    if (self.selectedNodeId === Number(node.id))
                    {
                        self.selectedNodeId = node.parent_id ? Number(node.parent_id) : null;
                    }
                    if (String(self.filtroFrenteId) === String(node.id))
                    {
                        self.filtroFrenteId = '';
                    }
                    await self.carregarProducao();
                }
                catch (err)
                {
                    // Toast de erro já exibido pelo AppApi
                }
            });
        });

        // Atalho de avanço rápido para itens folha (0%, 25%, 50%, 75%, 100%)
        jQuery(document).on('click.producaoView', '.btn-progresso-rapido', async function()
        {
            let id = Number(jQuery(this).attr('data-id') || 0);
            let valor = Number(jQuery(this).attr('data-progresso') || 0);
            let node = self.findNode(id);
            if (!node)
            {
                return;
            }

            let orcado = Number(node.valor_orcado || 0);
            let novoMedido = orcado > 0
                ? Math.round(orcado * (valor / 100) * 100) / 100
                : Number(node.valor_medido_acumulado || 0);
            let novoStatus = valor >= 100 ? 'concluido' : (valor > 0 ? 'em_andamento' : 'nao_iniciado');

            try
            {
                await AppApi.put('producao/' + node.id, {
                    nome: node.nome,
                    categoria: node.categoria,
                    parent_id: node.parent_id,
                    codigo: node.codigo || '',
                    codigo_composicao: node.codigo_composicao || '',
                    unidade: node.unidade || '',
                    status: novoStatus,
                    progresso: valor,
                    valor_orcado: orcado,
                    valor_medido_acumulado: novoMedido,
                    valor_medido_mes: Number(node.valor_medido_mes || 0),
                    competencia: node.competencia || self.getCompetenciaAtual(),
                    ordem: Number(node.ordem || 0),
                    observacoes: node.observacoes || ''
                });
                AppApi.toast('Avanço atualizado para ' + valor + '%.', 'success');
                await self.carregarProducao();
            }
            catch (err)
            {
                // Toast de erro já exibido pelo AppApi
            }
        });

        // Filtros da tabela geral "Detalhamento das tarefas"
        jQuery(document).on('input.producaoView', '#producao-tasks-search', function()
        {
            self.filtroBuscaTarefas = String(jQuery(this).val() || '').trim().toLowerCase();
            self.limiteTarefas = 15;
            self.renderTabelaTarefas(true);
        });

        jQuery(document).on('change.producaoView', '#producao-tasks-frente', function()
        {
            self.filtroFrenteId = String(jQuery(this).val() || '');
            self.limiteTarefas = 15;
            self.renderAvancoFrentes();
            self.renderTabelaTarefas(true);
        });

        jQuery(document).on('change.producaoView', '#producao-tasks-status', function()
        {
            self.filtroStatusTarefas = String(jQuery(this).val() || '');
            self.limiteTarefas = 15;
            self.renderTabelaTarefas(true);
        });

        jQuery(document).on('change.producaoView', '#producao-tasks-sort', function()
        {
            self.ordenacaoTarefas = String(jQuery(this).val() || 'arvore');
            self.renderTabelaTarefas(true);
        });

        jQuery(document).on('click.producaoView', '#btn-tasks-carregar-mais', function()
        {
            self.limiteTarefas += 15;
            self.renderTabelaTarefas(true);
        });

        jQuery(document).on('click.producaoView', '#btn-tasks-mostrar-todos', function()
        {
            self.limiteTarefas = 999999;
            self.renderTabelaTarefas(true);
        });

        jQuery(document).on('click.producaoView', '#btn-tasks-limpar-filtros', function()
        {
            self.filtroBuscaTarefas = '';
            self.filtroFrenteId = '';
            self.filtroStatusTarefas = '';
            self.ordenacaoTarefas = 'arvore';
            self.limiteTarefas = 15;
            self.renderAvancoFrentes();
            self.renderTabelaTarefas();
        });

        // Sincronização amigável de valores financeiros, avanço e status dentro do modal
        jQuery(document).on('input.producaoView', '#no-valor-orcado, #no-valor-medido', function()
        {
            let orc = AppApi.parseMoney(jQuery('#no-valor-orcado').val());
            let med = AppApi.parseMoney(jQuery('#no-valor-medido').val());
            if (orc > 0)
            {
                let pct = Math.round(((med / orc) * 100) * 10) / 10;
                jQuery('#no-progresso').val(String(pct));
                if (pct >= 100)
                {
                    jQuery('#no-status').val('concluido');
                }
                else if (pct > 0 && jQuery('#no-status').val() === 'nao_iniciado')
                {
                    jQuery('#no-status').val('em_andamento');
                }
                else if (pct === 0 && jQuery('#no-status').val() !== 'atrasado')
                {
                    jQuery('#no-status').val('nao_iniciado');
                }
            }
        });

        jQuery(document).on('change.producaoView', '#no-status', function()
        {
            let st = jQuery(this).val();
            let orc = AppApi.parseMoney(jQuery('#no-valor-orcado').val());
            let atual = Number(jQuery('#no-progresso').val() || 0);
            if (st === 'concluido' && atual < 100)
            {
                jQuery('#no-progresso').val(100);
                if (orc > 0)
                {
                    jQuery('#no-valor-medido').val(orc.toFixed(2));
                }
            }
            else if (st === 'nao_iniciado')
            {
                jQuery('#no-progresso').val(0);
                if (orc > 0)
                {
                    jQuery('#no-valor-medido').val('0');
                }
            }
        });

        // Salvar criação ou edição do nó
        jQuery(document).on('click.producaoView', '#btn-salvar-no', function()
        {
            self.salvarNo();
        });
    }

    /**
     * Atualiza a visibilidade do painel lateral direito e o texto do botão de toggle.
     */
    aplicarEstadoPainel()
    {
        let $panel = jQuery('#producao-tree-panel');
        let $workspace = jQuery('#producao-workspace');
        $panel.toggleClass('is-collapsed', !this.panelAberto);
        $workspace.toggleClass('panel-collapsed', !this.panelAberto);
        jQuery('#label-toggle-arvore').text(this.panelAberto ? 'Ocultar Árvore' : 'Abrir Árvore');
    }

    /**
     * Carrega a lista de obras e, em seguida, todos os itens de Produção da obra selecionada.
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
                jQuery('#producao-obra-select').html(UI.element('option', { value: '' }, 'Nenhuma obra cadastrada'));
                jQuery('#producao-kpis').empty();
                jQuery('#producao-frentes-container').empty();
                jQuery('#producao-resumo-container').empty();
                jQuery('#producao-tasks-container').empty();
                jQuery('#producao-detail-container').html(
                    r.emptyState('bi-building', 'Nenhuma obra cadastrada', 'Cadastre uma obra em Bases e Obras para montar a árvore.')
                );
                this.renderArvore();
                return;
            }

        let multiBase = new Set(this.obras.map(function(o) { return String(o.base_codigo || ''); })).size > 1;
        let optionsHtml = this.obras.map(function(o)
        {
            let label = (multiBase && o.base_codigo ? '[' + o.base_codigo + '] ' : '') + o.nome;
            return UI.element('option', { value: String(o.id) }, AppApi.esc(label));
        }).join('');

            jQuery('#producao-obra-select').html(optionsHtml);

            // Mantém a mesma obra ao alternar entre Consolidado, Habitação e Infra
            let obraSalva = ProducaoView.ultimaObraId && this.obras.some(function(o) { return Number(o.id) === Number(ProducaoView.ultimaObraId); });
            this.obraIdSelecionada = obraSalva ? Number(ProducaoView.ultimaObraId) : Number(this.obras[0].id);
            ProducaoView.ultimaObraId = this.obraIdSelecionada;
            jQuery('#producao-obra-select').val(String(this.obraIdSelecionada));

            await this.carregarProducao();
        }
        catch (err)
        {
            jQuery('#producao-detail-container').html(
                r.emptyState('bi-exclamation-triangle', 'Falha ao carregar obras', 'Verifique se a API local está ativa.')
            );
        }
    }

    /**
     * Carrega todos os nós (Habitação e Infra) da obra selecionada para suportar
     * consolidação instantânea sem dupla contagem.
     */
    async carregarProducao()
    {
        let r = UI.getRenderer();
        if (!this.obraIdSelecionada)
        {
            return;
        }

        try
        {
            let comps = await AppApi.get('producao/competencias', { obra_id: this.obraIdSelecionada });
            this.competenciasDisponiveis = Array.isArray(comps) ? comps : [];

            if (this.competenciaSelecionada && this.competenciasDisponiveis.indexOf(this.competenciaSelecionada) === -1)
            {
                this.competenciaSelecionada = '';
                ProducaoView.ultimaCompetenciaFiltro = '';
            }

            let params = { obra_id: this.obraIdSelecionada };
            if (this.competenciaSelecionada)
            {
                params.competencia = this.competenciaSelecionada;
            }
            let lista = await AppApi.get('producao', params);
            this.todosNos = Array.isArray(lista) ? lista : [];

            // Popula seletor de competência com todos os meses lançados
            let compOpts = [UI.element('option', { value: '' }, 'Base · Acumulado Atual')];
            let self = this;
            this.competenciasDisponiveis.forEach(function(c)
            {
                let attrs = { value: c };
                if (self.competenciaSelecionada === c)
                {
                    attrs.selected = 'selected';
                }
                compOpts.push(UI.element('option', attrs, 'Base · ' + AppApi.formatCompetencia(c)));
            });
            jQuery('#producao-comp-select').html(compOpts.join(''));

            this.todosNos.forEach(function(n)
            {
                let key = String(n.id);
                if (self.expandedNodes[key] === undefined)
                {
                    self.expandedNodes[key] = (n.parent_id === null || n.parent_id === '' || Number(n.parent_id) === 0);
                }
            });

            // Seleciona automaticamente o primeiro item raiz do escopo ativo
            let nosEscopo = this.getNosEscopo();
            let selecionadoNoEscopo = this.selectedNodeId && nosEscopo.some(function(n) { return Number(n.id) === Number(self.selectedNodeId); });
            if (!selecionadoNoEscopo)
            {
                let raizes = this.getRaizesEscopo();
                let primeiro = raizes[0] || nosEscopo[0] || null;
                this.selectedNodeId = primeiro ? Number(primeiro.id) : null;
            }

            this.renderPrintChrome();
            let obraAtual = this.getObraAtual();
            if (obraAtual && obraAtual.base_codigo)
            {
                jQuery('#leanapp-topbar-base').text(obraAtual.base_codigo);
            }
            this.renderKpis();
            this.renderAvancoFrentes();
            this.renderResumoMedicao();
            this.renderArvore();
            this.renderDetalhes();
            this.renderTabelaTarefas();
            this.aplicarEstadoPainel();
        }
        catch (err)
        {
            jQuery('#producao-detail-container').html(
                r.emptyState('bi-exclamation-triangle', 'Falha ao carregar Produção', 'Não foi possível consultar os itens desta obra.')
            );
        }
    }

    /**
     * Localiza um nó carregado pelo ID em toda a obra.
     */
    findNode(id)
    {
        let num = Number(id);
        return this.todosNos.find(function(n) { return Number(n.id) === num; }) || null;
    }

    /**
     * Retorna os filhos diretos de um nó (ou raízes de uma categoria específica).
     */
    getChildren(parentId, categoriaFiltro = null)
    {
        return this.todosNos.filter(function(n)
        {
            if (categoriaFiltro && n.categoria !== categoriaFiltro)
            {
                return false;
            }
            if (parentId === null)
            {
                return n.parent_id === null || n.parent_id === '' || Number(n.parent_id) === 0;
            }
            return Number(n.parent_id) === Number(parentId);
        }).sort(function(a, b)
        {
            if (a.categoria !== b.categoria)
            {
                return a.categoria.localeCompare(b.categoria);
            }
            let diffOrdem = Number(a.ordem || 0) - Number(b.ordem || 0);
            return diffOrdem !== 0 ? diffOrdem : Number(a.id) - Number(b.id);
        });
    }

    /**
     * Retorna os nós raiz (frentes de nível superior) do escopo ativo ou de uma categoria.
     */
    getRaizesEscopo(catKey = null)
    {
        let escopo = catKey || this.categoria;
        return this.getChildren(null, escopo === 'todas' ? null : escopo);
    }

    /**
     * Retorna o nó raiz (frente principal) ao qual pertence um determinado nó.
     */
    getFrenteRaiz(node)
    {
        let atual = node;
        let seguranca = 0;
        while (atual && atual.parent_id && seguranca < 25)
        {
            let pai = this.findNode(atual.parent_id);
            if (!pai)
            {
                break;
            }
            atual = pai;
            seguranca++;
        }
        return atual;
    }

    /**
     * Calcula os totais físico-financeiros de um nó sem dupla contagem:
     * - Folha: usa seus próprios valores orçado, medido acumulado e produção no mês.
     * - Grupo/Pai: soma recursivamente os filhos e pondera o % por Medido ÷ Orçado
     *   (com fallback para média simples quando não houver orçamento preenchido).
     */
    calcularMetricasNo(nodeId)
    {
        let children = this.getChildren(nodeId);
        if (!children.length)
        {
            let node = this.findNode(nodeId);
            if (!node)
            {
                return { orcado: 0, medido: 0, mes: 0, percentual: 0, ponderado: false, folhas: 0, concluidas: 0, atrasadas: 0, emAndamento: 0 };
            }
            let orcado = Math.max(0, Number(node.valor_orcado || 0));
            let medido = Math.max(0, Number(node.valor_medido_acumulado || 0));
            let mes = Math.max(0, Number(node.valor_medido_mes || 0));
            let ponderado = orcado > 0;
            let percentual = ponderado
                ? (medido / orcado) * 100
                : Math.max(0, Math.min(100, Number(node.progresso || 0)));
            let concluida = (node.status === 'concluido' || percentual >= 100) ? 1 : 0;
            let atrasada = node.status === 'atrasado' ? 1 : 0;
            let emAndamento = (!concluida && !atrasada && (node.status === 'em_andamento' || percentual > 0)) ? 1 : 0;

            return {
                orcado: orcado,
                medido: medido,
                mes: mes,
                percentual: percentual,
                ponderado: ponderado,
                folhas: 1,
                concluidas: concluida,
                atrasadas: atrasada,
                emAndamento: emAndamento
            };
        }

        let acc = { orcado: 0, medido: 0, mes: 0, somaPct: 0, folhas: 0, concluidas: 0, atrasadas: 0, emAndamento: 0 };
        let self = this;
        children.forEach(function(child)
        {
            let m = self.calcularMetricasNo(child.id);
            acc.orcado += m.orcado;
            acc.medido += m.medido;
            acc.mes += m.mes;
            acc.somaPct += m.percentual;
            acc.folhas += m.folhas;
            acc.concluidas += m.concluidas;
            acc.atrasadas += m.atrasadas;
            acc.emAndamento += m.emAndamento;
        });

        let ponderado = acc.orcado > 0;
        let percentual = ponderado ? (acc.medido / acc.orcado) * 100 : (acc.somaPct / children.length);

        return {
            orcado: acc.orcado,
            medido: acc.medido,
            mes: acc.mes,
            percentual: percentual,
            ponderado: ponderado,
            folhas: acc.folhas,
            concluidas: acc.concluidas,
            atrasadas: acc.atrasadas,
            emAndamento: acc.emAndamento
        };
    }

    /**
     * Calcula os totais físico-financeiros consolidados de um escopo ('todas', 'habitacao' ou 'infra').
     */
    calcularMetricasEscopo(catKey = null)
    {
        let raizes = this.getRaizesEscopo(catKey);
        if (!raizes.length)
        {
            return { orcado: 0, medido: 0, mes: 0, percentual: 0, ponderado: false, frentes: 0, folhas: 0, concluidas: 0, atrasadas: 0, emAndamento: 0 };
        }

        let acc = { orcado: 0, medido: 0, mes: 0, somaPct: 0, folhas: 0, concluidas: 0, atrasadas: 0, emAndamento: 0 };
        let self = this;
        raizes.forEach(function(raiz)
        {
            let m = self.calcularMetricasNo(raiz.id);
            acc.orcado += m.orcado;
            acc.medido += m.medido;
            acc.mes += m.mes;
            acc.somaPct += m.percentual;
            acc.folhas += m.folhas;
            acc.concluidas += m.concluidas;
            acc.atrasadas += m.atrasadas;
            acc.emAndamento += m.emAndamento;
        });

        let ponderado = acc.orcado > 0;
        let percentual = ponderado ? (acc.medido / acc.orcado) * 100 : (acc.somaPct / raizes.length);

        return {
            orcado: acc.orcado,
            medido: acc.medido,
            mes: acc.mes,
            percentual: percentual,
            ponderado: ponderado,
            frentes: raizes.length,
            folhas: acc.folhas,
            concluidas: acc.concluidas,
            atrasadas: acc.atrasadas,
            emAndamento: acc.emAndamento
        };
    }

    /**
     * Expande todos os ancestrais de um nó para garantir visibilidade na árvore.
     */
    garantirAncestraisExpandidos(nodeId)
    {
        let current = this.findNode(nodeId);
        if (current && current.categoria)
        {
            this.sectionCollapsed[current.categoria] = false;
        }
        while (current && current.parent_id)
        {
            this.expandedNodes[String(current.parent_id)] = true;
            current = this.findNode(current.parent_id);
        }
    }

    /**
     * Retorna rótulo e tom visual de cada status de Produção.
     */
    getStatusMeta(status, percentual = null)
    {
        if (percentual !== null && percentual > 100.05)
        {
            return { label: 'Acima do orçado', tone: 'warning', dot: 'over' };
        }
        let map = {
            concluido:    { label: 'Concluído',    tone: 'success',   dot: 'concluido' },
            em_andamento: { label: 'Em andamento', tone: 'info',      dot: 'em_andamento' },
            atrasado:     { label: 'Atrasado',     tone: 'danger',    dot: 'atrasado' },
            nao_iniciado: { label: 'Não iniciado', tone: 'secondary', dot: 'nao_iniciado' }
        };
        return map[status] || map.nao_iniciado;
    }

    /**
     * Determina a classe semântica do ponto indicador de percentual na tabela de tarefas.
     */
    getPctDotClass(node, percentual)
    {
        if (percentual > 100.05)
        {
            return 'producao-pct-dot-over';
        }
        if (node.status === 'atrasado')
        {
            return 'producao-pct-dot-atrasado';
        }
        if (percentual >= 99.95 || node.status === 'concluido')
        {
            return 'producao-pct-dot-concluido';
        }
        if (percentual > 0 || node.status === 'em_andamento')
        {
            return 'producao-pct-dot-em_andamento';
        }
        return 'producao-pct-dot-nao_iniciado';
    }

    /**
     * Renderiza cabeçalho e rodapé corporativos de impressão/PDF.
     */
    renderPrintChrome()
    {
        let obra = this.getObraAtual();
        let meta = this.getCategoriaMeta();
        let comp = this.getCompetenciaAtual();
        let metricas = this.calcularMetricasEscopo();

        let headerHtml = AppApi.buildPrintHeader({
            eyebrow: 'APP LEAN · MÓDULO CONTROLE — PRODUÇÃO ACUMULADA',
            title: meta.tituloPagina + (obra ? ' — ' + obra.nome : ''),
            subtitle: 'Competência: ' + AppApi.formatCompetencia(comp, true),
            base: obra,
            metaItems: [
                { label: 'Escopo', value: meta.titulo },
                { label: 'Frentes', value: String(metricas.frentes) },
                { label: 'Atividades Finais', value: metricas.concluidas + ' / ' + metricas.folhas + ' concluídas' },
                { label: 'Avanço Consolidado', value: AppApi.formatNota(metricas.percentual) }
            ]
        });

        let footerHtml = AppApi.buildPrintFooter((obra ? obra.nome + ' · ' : '') + AppApi.formatCompetencia(comp));
        jQuery('#producao-print-header').html(headerHtml);
        jQuery('#producao-print-footer').html(footerHtml);
    }

    /**
     * Renderiza os 4 KPIs físico-financeiros (com tipografia fluida para nunca cortar dígitos).
     */
    renderKpis()
    {
        let r = UI.getRenderer();
        let meta = this.getCategoriaMeta();
        let m = this.calcularMetricasEscopo();
        let compCurta = AppApi.formatCompetencia(this.getCompetenciaAtual());
        let pctTone = m.percentual > 100.05 ? 'warning' : 'primary';

        let medidoVal = UI.span('producao-kpi-value-fluid producao-sensitive d-block', AppApi.formatMoeda(m.medido), { title: AppApi.formatMoeda(m.medido) });
        let orcadoVal = UI.span('producao-kpi-value-fluid producao-sensitive d-block', AppApi.formatMoeda(m.orcado), { title: AppApi.formatMoeda(m.orcado) });
        let pctVal = UI.span('producao-kpi-value-fluid d-block', AppApi.formatNota(m.percentual));
        let mesTexto = m.mes > 0 ? AppApi.formatMoeda(m.mes) : '—';
        let mesVal = UI.span('producao-kpi-value-fluid producao-sensitive d-block', mesTexto, { title: mesTexto });

        let html =
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Valor Medido Acumulado',
                value: medidoVal,
                icon: 'bi-graph-up-arrow',
                tone: 'warning',
                subtitle: 'Produção medida até a data (' + meta.titulo + ')'
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Orçamento das Frentes',
                value: orcadoVal,
                icon: 'bi-award',
                tone: 'navy',
                subtitle: m.frentes + ' frente(s) · ' + m.folhas + ' atividade(s) finais'
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: m.ponderado ? 'Parcela do Orçamento Medida' : 'Avanço Físico Médio',
                value: pctVal,
                icon: 'bi-clipboard-check',
                tone: pctTone === 'warning' ? 'warning' : 'info',
                subtitle: m.ponderado
                    ? ('Medição acumulada ÷ orçamento · ' + m.concluidas + '/' + m.folhas + ' concl.')
                    : (m.concluidas + ' / ' + m.folhas + ' atividades finalizadas')
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Produção no Mês',
                value: mesVal,
                icon: 'bi-calendar2-check',
                tone: 'success',
                subtitle: m.mes > 0
                    ? ('Competência ' + compCurta + (m.atrasadas > 0 ? ' · ' + m.atrasadas + ' atrasada(s)' : ''))
                    : ('Sem valor mensal informado · ' + compCurta)
            }));

        jQuery('#producao-kpis').html(html);
    }

    /**
     * Renderiza o card "Avanço por Frente" (ranking clicável com barra de progresso e valores).
     */
    renderAvancoFrentes()
    {
        let r = UI.getRenderer();
        let meta = this.getCategoriaMeta();
        let raizes = this.getRaizesEscopo();
        let self = this;

        let headerActions = UI.button(
            '',
            UI.icon('bi-plus-lg', 'me-1') + 'Nova Frente',
            'btn-outline-primary btn-sm btn-add-raiz-arvore no-print',
            { title: 'Adicionar nova frente de produção' }
        );

        if (!raizes.length)
        {
            let emptyCard = r.card(
                UI.icon('bi-bar-chart-steps', 'me-1') + 'Avanço por Frente',
                r.emptyState('bi-layers', 'Nenhuma frente cadastrada neste escopo', '', headerActions),
                '',
                'h-100',
                headerActions
            );
            jQuery('#producao-frentes-container').html(emptyCard);
            return;
        }

        // Enriquece e ordena decrescentemente por valor medido (desempate por orçamento e %)
        let itens = raizes.map(function(raiz)
        {
            return {
                node: raiz,
                metricas: self.calcularMetricasNo(raiz.id)
            };
        }).sort(function(a, b)
        {
            if (b.metricas.medido !== a.metricas.medido)
            {
                return b.metricas.medido - a.metricas.medido;
            }
            if (b.metricas.orcado !== a.metricas.orcado)
            {
                return b.metricas.orcado - a.metricas.orcado;
            }
            return b.metricas.percentual - a.metricas.percentual;
        });

        let rowsHtml = itens.map(function(item)
        {
            let n = item.node;
            let m = item.metricas;
            let isOver = m.percentual > 100.05;
            let isAtivo = String(self.filtroFrenteId) === String(n.id);
            let widthBar = Math.max(0, Math.min(100, m.percentual));
            let fillClass = 'producao-bar-fill';
            if (isOver)
            {
                fillClass += ' is-over';
            }
            else if (m.atrasadas > 0 && m.percentual < 100)
            {
                fillClass += ' is-danger';
            }
            else if (m.percentual <= 0)
            {
                fillClass += ' is-muted';
            }
            else if (n.categoria === 'infra' && m.percentual < 100)
            {
                fillClass += ' is-info';
            }

            let catMeta = self.getCategoriaMeta(n.categoria);
            let catBadge = self.categoria === 'todas'
                ? r.statusBadge(catMeta.titulo, catMeta.tone, 'producao-count-pill')
                : '';
            let codeEl = n.codigo ? UI.span('producao-tree-code', AppApi.esc(n.codigo)) : '';
            let pctLabel = (m.ponderado || m.percentual > 0)
                ? (AppApi.formatNota(m.percentual) + (m.ponderado ? ' do orçado' : ''))
                : '— do orçado';

            let topLine = UI.div(
                'producao-frente-top',
                UI.div(
                    'producao-frente-title-wrap',
                    codeEl +
                    catBadge +
                    UI.span('producao-frente-name', AppApi.esc(n.nome), { title: n.nome })
                ) +
                UI.div(
                    'producao-frente-metrics',
                    UI.span('producao-frente-valor producao-sensitive', AppApi.formatMoeda(m.medido)) +
                    UI.span('producao-frente-pct' + (isOver ? ' is-over' : ''), pctLabel)
                )
            );

            let barLine = UI.div(
                'producao-bar-track',
                UI.div(fillClass, '', { style: 'width: ' + widthBar.toFixed(1) + '%' })
            );

            return UI.div(
                'producao-frente-row' + (isAtivo ? ' is-active' : ''),
                topLine + barLine,
                { 'data-id': String(n.id), title: 'Clique para focar e filtrar tarefas desta frente' }
            );
        }).join('');

        let subtitleTag = UI.small(
            '% do orçamento medido · ' + meta.titulo + ' (clique na frente para filtrar)',
            'text-muted d-block mb-2'
        );

        let cardHtml = r.card(
            UI.icon('bi-bar-chart-steps', 'me-1') + 'Avanço por Frente (' + itens.length + ')',
            subtitleTag + UI.div('producao-frente-list', rowsHtml),
            '',
            'h-100',
            headerActions
        );

        jQuery('#producao-frentes-container').html(cardHtml);
    }

    /**
     * Renderiza o card "Resumo da Medição" (progresso global + comparativo Habitação vs Infra).
     */
    renderResumoMedicao()
    {
        let r = UI.getRenderer();
        let mEscopo = this.calcularMetricasEscopo();
        let mHab = this.calcularMetricasEscopo('habitacao');
        let mInf = this.calcularMetricasEscopo('infra');
        let toneGeral = mEscopo.percentual > 100.05 ? 'warning' : 'success';

        let leadHtml = UI.div(
            'mb-2',
            UI.div(
                'd-flex align-items-center justify-content-between mb-1',
                UI.small('Produção acumulada sobre o orçamento', 'text-muted fw-medium') +
                UI.strong(AppApi.formatNota(mEscopo.percentual), 'text-primary producao-tabular')
            ) +
            r.leanProgress(Math.min(100, mEscopo.percentual), toneGeral, '9px')
        );

        let buildSplitRow = function(scopeKey, titulo, icon, tone, m)
        {
            let active = this.categoria === scopeKey;
            return UI.div(
                'producao-split-item' + (active ? ' is-active' : ''),
                UI.div(
                    'd-flex align-items-center justify-content-between gap-2 mb-1',
                    UI.div(
                        'd-flex align-items-center gap-2',
                        UI.icon(icon, 'producao-section-icon-' + tone) +
                        UI.strong(titulo, 'small text-dark') +
                        UI.small('· ' + m.folhas + ' tarefas', 'text-muted')
                    ) +
                    r.statusBadge(AppApi.formatNota(m.percentual), m.percentual > 100.05 ? 'warning' : tone, 'producao-count-pill')
                ) +
                UI.div(
                    'd-flex align-items-center justify-content-between small text-muted producao-tabular',
                    UI.span('producao-sensitive fw-semibold text-dark', AppApi.formatMoeda(m.medido)) +
                    UI.span('producao-sensitive', 'de ' + AppApi.formatMoeda(m.orcado))
                ),
                { 'data-scope': scopeKey, title: 'Abrir visão de ' + titulo }
            );
        }.bind(this);

        let splitRows = UI.div(
            'producao-resumo-split',
            buildSplitRow('habitacao', 'Habitação', 'bi-house-door-fill', 'navy', mHab) +
            buildSplitRow('infra', 'Infra', 'bi-signpost-split-fill', 'info', mInf)
        );

        let naoIniciadas = Math.max(0, mEscopo.folhas - mEscopo.concluidas - mEscopo.emAndamento - mEscopo.atrasadas);
        let statusSummary = UI.div(
            'd-flex align-items-center flex-wrap gap-1 mt-3 pt-2 border-top',
            r.statusBadge(mEscopo.concluidas + ' concl.', 'success', 'producao-count-pill') +
            r.statusBadge(mEscopo.emAndamento + ' andam.', 'info', 'producao-count-pill') +
            (mEscopo.atrasadas > 0 ? r.statusBadge(mEscopo.atrasadas + ' atras.', 'danger', 'producao-count-pill') : '') +
            r.statusBadge(naoIniciadas + ' não inic.', 'secondary', 'producao-count-pill')
        );

        let nota = UI.small(
            'Consolidado pelas atividades finais para evitar somar subtotal e tarefa mais de uma vez.',
            'text-muted d-block mt-2'
        );

        let cardHtml = r.card(
            UI.icon('bi-pie-chart-fill', 'me-1') + 'Resumo da Medição',
            leadHtml + splitRows + statusSummary + nota,
            '',
            'h-100'
        );

        jQuery('#producao-resumo-container').html(cardHtml);
    }

    /**
     * Verifica se um nó ou qualquer descendente corresponde ao termo de busca da árvore.
     */
    noCombinaComBusca(node)
    {
        if (!this.termoBuscaArvore)
        {
            return true;
        }
        let texto = (
            (node.codigo || '') + ' ' +
            (node.codigo_composicao || '') + ' ' +
            (node.nome || '') + ' ' +
            (node.observacoes || '')
        ).toLowerCase();
        if (texto.indexOf(this.termoBuscaArvore) !== -1)
        {
            return true;
        }
        let self = this;
        let filhos = this.getChildren(node.id);
        return filhos.some(function(f) { return self.noCombinaComBusca(f); });
    }

    /**
     * Renderiza uma seção de árvore (Habitação ou Infra) dentro do painel lateral direito.
     */
    renderSecaoArvore(catKey)
    {
        let r = UI.getRenderer();
        let meta = this.getCategoriaMeta(catKey);
        let raizes = this.getChildren(null, catKey);
        let totalCat = this.getNosEscopo(catKey).length;
        let metricasCat = this.calcularMetricasEscopo(catKey);
        let colapsada = this.categoria === 'todas' && !!this.sectionCollapsed[catKey] && !this.termoBuscaArvore;

        let chevronHtml = this.categoria === 'todas'
            ? UI.icon(colapsada ? 'bi-chevron-right' : 'bi-chevron-down', 'producao-tree-chevron')
            : '';

        let headerLeft = UI.div(
            'd-flex align-items-center gap-2 flex-grow-1' + (this.categoria === 'todas' ? ' producao-section-toggle' : ''),
            chevronHtml +
            UI.icon(meta.icone, 'producao-section-icon producao-section-icon-' + meta.tone) +
            UI.strong(meta.titulo, 'producao-section-title') +
            r.statusBadge(String(totalCat), 'secondary', 'producao-count-pill'),
            this.categoria === 'todas' ? { 'data-cat': catKey } : {}
        );

        let headerRight = UI.div(
            'd-flex align-items-center gap-1',
            UI.span('producao-section-pct producao-tabular', Math.round(metricasCat.percentual) + '%') +
            UI.button(
                '',
                UI.icon('bi-plus-lg'),
                'btn-outline-primary btn-sm producao-mini-btn btn-add-raiz-arvore',
                { 'data-categoria': catKey, title: 'Adicionar item raiz em ' + meta.titulo }
            )
        );

        let headerHtml = UI.div('producao-tree-section-header', headerLeft + headerRight);

        let bodyContent = '';
        if (!colapsada)
        {
            let self = this;
            let raizesVisiveis = raizes.filter(function(n) { return self.noCombinaComBusca(n); });
            if (!raizesVisiveis.length)
            {
                let msg = this.termoBuscaArvore
                    ? 'Nenhum item encontrado para o filtro.'
                    : 'Nenhum item cadastrado em ' + meta.titulo + '.';
                bodyContent = UI.div(
                    'producao-tree-empty',
                    UI.small(msg, 'text-muted d-block mb-2') +
                    (!this.termoBuscaArvore
                        ? UI.button('', UI.icon('bi-plus-lg', 'me-1') + 'Criar primeiro item', 'btn-outline-primary btn-sm btn-add-raiz-arvore', { 'data-categoria': catKey })
                        : '')
                );
            }
            else
            {
                let itemsHtml = raizesVisiveis.map(function(raiz)
                {
                    return self.renderNoArvore(raiz, 0);
                }).join('');
                bodyContent = UI.ul(itemsHtml, 'producao-tree-list');
            }
        }

        return UI.div('producao-tree-section producao-tree-section-' + meta.key, headerHtml + bodyContent);
    }

    /**
     * Renderiza o painel lateral direito da árvore (exclusivo ou consolidado).
     */
    renderArvore()
    {
        let html = '';
        if (this.categoria === 'todas')
        {
            html = this.renderSecaoArvore('habitacao') + this.renderSecaoArvore('infra');
        }
        else
        {
            html = this.renderSecaoArvore(this.categoria);
        }
        jQuery('#producao-tree-container').html(html);
    }

    /**
     * Renderiza recursivamente um nó da árvore e seus subitens filhos.
     */
    renderNoArvore(node, nivel)
    {
        let self = this;
        let todosFilhos = this.getChildren(node.id);
        let filhosVisiveis = todosFilhos.filter(function(f) { return self.noCombinaComBusca(f); });
        let temFilhos = todosFilhos.length > 0;
        let expandido = this.termoBuscaArvore ? true : !!this.expandedNodes[String(node.id)];
        let selecionado = Number(this.selectedNodeId) === Number(node.id);
        let metricas = this.calcularMetricasNo(node.id);
        let prog = Math.round(metricas.percentual);
        let stMeta = this.getStatusMeta(node.status, metricas.percentual);

        let toggleEl = temFilhos
            ? UI.element('button', {
                type: 'button',
                class: 'producao-node-toggle',
                'data-id': String(node.id),
                title: expandido ? 'Recolher' : 'Expandir'
            }, UI.icon(expandido ? 'bi-chevron-down' : 'bi-chevron-right'))
            : UI.span('producao-node-leaf-spacer', '');

        let statusDot = UI.span('producao-tree-dot producao-tree-dot-' + (stMeta.dot === 'over' ? 'atrasado' : stMeta.dot), '', { title: stMeta.label });
        let codigoEl = node.codigo ? UI.span('producao-tree-code', AppApi.esc(node.codigo)) : '';
        let nomeEl = UI.span('producao-tree-label', AppApi.esc(node.nome), { title: node.nome });

        let leftPart = UI.div('producao-tree-row-left', toggleEl + statusDot + codigoEl + nomeEl);
        let rightPart = UI.div(
            'producao-tree-row-right',
            UI.span('producao-tree-pct producao-tabular', prog + '%') +
            UI.element('button', {
                type: 'button',
                class: 'producao-row-add-btn btn-add-subitem',
                'data-parent-id': String(node.id),
                title: 'Adicionar subitem em ' + node.nome
            }, UI.icon('bi-plus'))
        );

        let rowClass = 'producao-tree-row producao-select-node' + (selecionado ? ' is-selected' : '');
        let rowHtml = UI.div(rowClass, leftPart + rightPart, { 'data-id': String(node.id) });

        let childrenHtml = '';
        if (temFilhos && expandido && filhosVisiveis.length)
        {
            let nested = filhosVisiveis.map(function(filho)
            {
                return self.renderNoArvore(filho, nivel + 1);
            }).join('');
            childrenHtml = UI.ul(nested, 'producao-tree-children');
        }

        return UI.li(rowHtml + childrenHtml, 'producao-tree-item');
    }

    /**
     * Monta o caminho hierárquico (breadcrumb) do nó selecionado até a raiz da árvore.
     */
    montarTrilhaAncestrais(node)
    {
        let trilha = [];
        let atual = node;
        let seguranca = 0;
        while (atual && seguranca < 25)
        {
            trilha.unshift(atual);
            atual = atual.parent_id ? this.findNode(atual.parent_id) : null;
            seguranca++;
        }
        return trilha;
    }

    /**
     * Renderiza na área principal à esquerda os detalhes físico-financeiros do nó selecionado.
     */
    renderDetalhes()
    {
        let r = UI.getRenderer();
        let node = this.selectedNodeId ? this.findNode(this.selectedNodeId) : null;

        if (!node)
        {
            let meta = this.getCategoriaMeta();
            let acaoVazio = UI.div(
                'd-flex justify-content-center mt-2',
                UI.button('', UI.icon(meta.icone, 'me-1') + 'Novo Item de Produção', 'btn-primary btn-sm btn-add-raiz-arvore')
            );
            jQuery('#producao-detail-container').html(
                UI.card(
                    UI.icon(meta.icone, 'me-1') + ' Detalhamento do Item',
                    r.emptyState('bi-diagram-3', 'Selecione um item na árvore à direita ou em Avanço por Frente', '', acaoVazio)
                )
            );
            return;
        }

        let catMeta = this.getCategoriaMeta(node.categoria);
        let filhos = this.getChildren(node.id);
        let temFilhos = filhos.length > 0;
        let metricas = this.calcularMetricasNo(node.id);
        let progresso = metricas.percentual;
        let stMeta = this.getStatusMeta(node.status, progresso);
        let progressTone = progresso > 100.05 ? 'warning' : (progresso >= 100 ? 'success' : (node.status === 'atrasado' ? 'danger' : 'primary'));

        // Breadcrumb clicável
        let trilha = this.montarTrilhaAncestrais(node);
        let breadcrumbItems = [
            UI.span('producao-crumb-root', UI.icon(catMeta.icone, 'me-1') + catMeta.titulo)
        ];
        trilha.forEach(function(item, idx)
        {
            breadcrumbItems.push(UI.icon('bi-chevron-right', 'text-muted small'));
            let isLast = idx === trilha.length - 1;
            if (isLast)
            {
                breadcrumbItems.push(UI.strong(AppApi.esc(item.nome), 'text-dark'));
            }
            else
            {
                breadcrumbItems.push(
                    UI.element('button', {
                        type: 'button',
                        class: 'btn btn-link btn-sm p-0 producao-crumb-link producao-select-node',
                        'data-id': String(item.id)
                    }, AppApi.esc(item.nome))
                );
            }
        });
        let breadcrumbHtml = UI.div('producao-breadcrumb mb-3', breadcrumbItems.join(' '));

        // Cabeçalho de ações do nó selecionado
        let cardHeaderActions =
            UI.button('', UI.icon('bi-plus-lg', 'me-1') + 'Subitem', 'btn-primary btn-sm btn-add-subitem no-print', { 'data-parent-id': String(node.id) }) +
            UI.button('', UI.icon('bi-pencil', 'me-1') + 'Editar', 'btn-outline-secondary btn-sm btn-editar-no no-print', { 'data-id': String(node.id) }) +
            UI.button('', UI.icon('bi-trash'), 'btn-outline-danger btn-sm btn-excluir-no no-print', { 'data-id': String(node.id), title: 'Excluir item' });

        let compExibida = this.competenciaSelecionada || node.competencia;
        // Metadados e badges principais
        let badgesHtml = UI.div(
            'd-flex align-items-center flex-wrap gap-2 mb-3',
            r.statusBadge(UI.icon(catMeta.icone, 'me-1') + catMeta.titulo, catMeta.tone) +
            (node.codigo ? r.statusBadge(AppApi.esc(node.codigo), 'secondary') : '') +
            (node.codigo_composicao ? r.statusBadge('Comp. ' + AppApi.esc(node.codigo_composicao), 'info') : '') +
            (node.unidade ? r.statusBadge('Unid.: ' + AppApi.esc(node.unidade), 'secondary') : '') +
            r.statusBadge(stMeta.label, stMeta.tone) +
            (temFilhos ? r.statusBadge(filhos.length + ' subitem(ns)', 'primary') : r.statusBadge('Atividade final', 'secondary')) +
            (compExibida ? r.statusBadge('Base ' + AppApi.formatCompetencia(compExibida), 'navy') : '')
        );

        // Resumo financeiro do nó selecionado (4 mini cartões sensíveis ao modo privacidade)
        let saldoMedir = Math.max(0, metricas.orcado - metricas.medido);
        let finGridHtml = UI.div(
            'producao-fin-grid',
            UI.div('producao-fin-pill',
                UI.span('producao-fin-pill-label', 'Orçado') +
                UI.span('producao-fin-pill-val producao-sensitive', AppApi.formatMoeda(metricas.orcado))
            ) +
            UI.div('producao-fin-pill',
                UI.span('producao-fin-pill-label', 'Medido Acumulado') +
                UI.span('producao-fin-pill-val producao-sensitive text-success', AppApi.formatMoeda(metricas.medido))
            ) +
            UI.div('producao-fin-pill',
                UI.span('producao-fin-pill-label', 'Produção no Mês') +
                UI.span('producao-fin-pill-val producao-sensitive', metricas.mes > 0 ? AppApi.formatMoeda(metricas.mes) : '—')
            ) +
            UI.div('producao-fin-pill',
                UI.span('producao-fin-pill-label', 'Saldo a Medir') +
                UI.span('producao-fin-pill-val producao-sensitive text-muted', AppApi.formatMoeda(saldoMedir))
            )
        );

        // Bloco de progresso + atalhos rápidos para atividades folha
        let atalhosProgresso = '';
        if (temFilhos)
        {
            let textoRegra = metricas.ponderado
                ? 'Avanço consolidado automaticamente de forma ponderada pelo orçamento dos subitens (Medido ÷ Orçado).'
                : 'Avanço consolidado automaticamente pela média dos subitens desta ramificação.';
            atalhosProgresso = UI.small(textoRegra, 'text-muted d-block mt-2');
        }
        else
        {
            let presets = [0, 25, 50, 75, 100].map(function(val)
            {
                let activeCls = Math.round(progresso) === val ? 'btn-primary' : 'btn-outline-secondary';
                return UI.button(
                    '',
                    val + '%',
                    activeCls + ' btn-sm btn-progresso-rapido',
                    { 'data-id': String(node.id), 'data-progresso': String(val) }
                );
            }).join('');

            atalhosProgresso = UI.div(
                'd-flex align-items-center justify-content-between flex-wrap gap-2 mt-2 no-print',
                UI.small('Atualização rápida de avanço físico' + (metricas.ponderado ? ' (recalcula o valor medido):' : ':'), 'text-muted') +
                UI.div('d-flex align-items-center gap-1', presets)
            );
        }

        let progressoBox = UI.div(
            'producao-progress-box mb-3',
            UI.div(
                'd-flex align-items-center justify-content-between mb-2',
                UI.span('fw-semibold text-dark', metricas.ponderado ? 'Avanço Físico-Financeiro' : 'Avanço Físico') +
                UI.span('fs-5 fw-bold producao-tabular ' + (progresso > 100.05 ? 'text-warning' : 'text-primary'), AppApi.formatNota(progresso))
            ) +
            r.leanProgress(Math.min(100, progresso), progressTone, '10px') +
            finGridHtml +
            atalhosProgresso
        );

        let obsBox = node.observacoes
            ? UI.div(
                'producao-obs-box mb-3',
                UI.div('small fw-semibold text-muted text-uppercase mb-1', UI.icon('bi-chat-left-text', 'me-1') + 'Observações') +
                UI.p(AppApi.esc(node.observacoes), 'mb-0 small')
            )
            : '';

        // Tabela de subitens diretos (com colunas financeiras + avanço)
        let subitensSection = '';
        let self = this;
        if (temFilhos)
        {
            let rowsHtml = filhos.map(function(filho)
            {
                let fM = self.calcularMetricasNo(filho.id);
                let fMeta = self.getStatusMeta(filho.status, fM.percentual);
                let fTone = fM.percentual > 100.05 ? 'warning' : (fM.percentual >= 100 ? 'success' : (filho.status === 'atrasado' ? 'danger' : 'primary'));
                let netos = self.getChildren(filho.id).length;

                let actionsCell = r.tableActions(
                    UI.button('', UI.icon('bi-folder2-open'), 'btn-outline-primary btn-sm producao-select-node', { 'data-id': String(filho.id), title: 'Abrir item' }) +
                    UI.button('', UI.icon('bi-plus-lg'), 'btn-outline-secondary btn-sm btn-add-subitem', { 'data-parent-id': String(filho.id), title: 'Adicionar subitem' }) +
                    UI.button('', UI.icon('bi-pencil'), 'btn-outline-secondary btn-sm btn-editar-no', { 'data-id': String(filho.id), title: 'Editar' }) +
                    UI.button('', UI.icon('bi-trash'), 'btn-outline-danger btn-sm btn-excluir-no', { 'data-id': String(filho.id), title: 'Excluir' })
                );

                let codeCell =
                    UI.span('producao-task-code', filho.codigo ? AppApi.esc(filho.codigo) : '—') +
                    (filho.codigo_composicao ? UI.span('producao-task-comp', AppApi.esc(filho.codigo_composicao)) : '');

                let financeiroCell =
                    UI.div('producao-sensitive producao-tabular fw-semibold text-dark', AppApi.formatMoeda(fM.medido)) +
                    UI.small(UI.span('producao-sensitive producao-tabular', 'de ' + AppApi.formatMoeda(fM.orcado)), 'text-muted d-block');

                return UI.tr(
                    UI.td(codeCell) +
                    UI.td(
                        UI.element('button', {
                            type: 'button',
                            class: 'btn btn-link btn-sm p-0 text-start fw-semibold text-decoration-none producao-select-node',
                            'data-id': String(filho.id)
                        }, AppApi.esc(filho.nome)) +
                        (filho.unidade ? UI.span('badge bg-light text-dark border ms-1', AppApi.esc(filho.unidade)) : '') +
                        (netos > 0 ? UI.small(' (' + netos + ' subitens)', 'text-muted ms-1') : '')
                    ) +
                    UI.td(financeiroCell, 'text-end') +
                    UI.td(r.statusBadge(fMeta.label, fMeta.tone)) +
                    UI.td(
                        UI.div('d-flex align-items-center gap-2',
                            UI.div('flex-grow-1', r.leanProgress(Math.min(100, fM.percentual), fTone, '7px'), { style: 'min-width: 55px;' }) +
                            UI.small(Math.round(fM.percentual) + '%', 'fw-semibold text-muted producao-tabular')
                        )
                    ) +
                    UI.td(actionsCell, 'text-end no-print')
                );
            }).join('');

            subitensSection = UI.div(
                'mt-3',
                UI.div(
                    'd-flex align-items-center justify-content-between mb-2',
                    UI.h6(UI.icon('bi-list-nested', 'me-1') + 'Subitens Diretos (' + filhos.length + ')', 'fw-semibold text-dark mb-0') +
                    UI.button('', UI.icon('bi-plus-lg', 'me-1') + 'Novo Subitem', 'btn-outline-primary btn-sm btn-add-subitem no-print', { 'data-parent-id': String(node.id) })
                ) +
                UI.div(
                    'table-responsive',
                    UI.table(
                        UI.thead(UI.tr(
                            UI.th('Código') +
                            UI.th('Item') +
                            UI.th('Medido / Orçado', 'text-end') +
                            UI.th('Status') +
                            UI.th('Avanço') +
                            UI.th('Ações', 'text-end no-print')
                        )) +
                        UI.tbody(rowsHtml),
                        'table table-sm table-hover align-middle mb-0'
                    )
                )
            );
        }
        else
        {
            subitensSection = UI.div(
                'border-top pt-3 mt-3 d-flex align-items-center justify-content-between flex-wrap gap-2 no-print',
                UI.small('Este item é uma atividade final (folha). Você pode desdobrá-lo em subitens se necessário.', 'text-muted') +
                UI.button('', UI.icon('bi-plus-lg', 'me-1') + 'Desdobrar em Subitem', 'btn-outline-primary btn-sm btn-add-subitem', { 'data-parent-id': String(node.id) })
            );
        }

        let cardHtml = r.card(
            UI.icon(catMeta.icone, 'me-1') + AppApi.esc(node.nome),
            breadcrumbHtml + badgesHtml + progressoBox + obsBox + subitensSection,
            '',
            '',
            cardHeaderActions
        );

        jQuery('#producao-detail-container').html(cardHtml);
    }

    /**
     * Retorna a lista filtrada e ordenada de tarefas (atividades finais) para a tabela geral.
     */
    getTarefasFiltradas()
    {
        let self = this;
        let baseNos = this.getNosEscopo();

        let folhas = baseNos.filter(function(n)
        {
            return self.getChildren(n.id).length === 0;
        });

        let enriquecidas = folhas.map(function(n)
        {
            let frente = self.getFrenteRaiz(n);
            let m = self.calcularMetricasNo(n.id);
            return {
                node: n,
                frente: frente,
                metricas: m
            };
        });

        let filtradas = enriquecidas.filter(function(item)
        {
            let n = item.node;
            let f = item.frente;
            let m = item.metricas;

            if (self.filtroFrenteId && (!f || String(f.id) !== String(self.filtroFrenteId)))
            {
                return false;
            }

            if (self.filtroStatusTarefas)
            {
                if (self.filtroStatusTarefas === 'over')
                {
                    if (m.percentual <= 100.05) { return false; }
                }
                else if (self.filtroStatusTarefas === 'concluido')
                {
                    if (!(n.status === 'concluido' || m.percentual >= 99.95)) { return false; }
                }
                else if (self.filtroStatusTarefas === 'em_andamento')
                {
                    if (!(n.status === 'em_andamento' || (m.percentual > 0 && m.percentual < 99.95 && n.status !== 'atrasado'))) { return false; }
                }
                else if (self.filtroStatusTarefas === 'nao_iniciado')
                {
                    if (!(n.status === 'nao_iniciado' && m.percentual <= 0)) { return false; }
                }
                else if (n.status !== self.filtroStatusTarefas)
                {
                    return false;
                }
            }

            if (self.filtroBuscaTarefas)
            {
                let haystack = (
                    (n.codigo || '') + ' ' +
                    (n.codigo_composicao || '') + ' ' +
                    (n.nome || '') + ' ' +
                    (n.unidade || '') + ' ' +
                    (f ? ((f.codigo || '') + ' ' + (f.nome || '')) : '')
                ).toLowerCase();
                if (haystack.indexOf(self.filtroBuscaTarefas) === -1)
                {
                    return false;
                }
            }

            return true;
        });

        if (this.ordenacaoTarefas === 'medido_desc')
        {
            filtradas.sort(function(a, b) { return b.metricas.medido - a.metricas.medido; });
        }
        else if (this.ordenacaoTarefas === 'orcado_desc')
        {
            filtradas.sort(function(a, b) { return b.metricas.orcado - a.metricas.orcado; });
        }
        else if (this.ordenacaoTarefas === 'pct_desc')
        {
            filtradas.sort(function(a, b) { return b.metricas.percentual - a.metricas.percentual; });
        }
        else if (this.ordenacaoTarefas === 'pct_asc')
        {
            filtradas.sort(function(a, b) { return a.metricas.percentual - b.metricas.percentual; });
        }

        return filtradas;
    }

    /**
     * Renderiza o card "Detalhamento das Tarefas" (pesquisa, filtros, ordenação e paginação progressiva).
     */
    renderTabelaTarefas(apenasCorpo = false)
    {
        let r = UI.getRenderer();
        let self = this;
        let todasFiltradas = this.getTarefasFiltradas();
        let visiveis = todasFiltradas.slice(0, this.limiteTarefas);

        let somaMedido = 0;
        let somaOrcado = 0;
        todasFiltradas.forEach(function(item)
        {
            somaMedido += item.metricas.medido;
            somaOrcado += item.metricas.orcado;
        });

        let rowsHtml = '';
        if (!visiveis.length)
        {
            rowsHtml = UI.tr(
                UI.td(
                    UI.div('text-center text-muted py-4', 'Nenhuma tarefa corresponde à busca e aos filtros aplicados.'),
                    '',
                    { colspan: '8' }
                )
            );
        }
        else
        {
            rowsHtml = visiveis.map(function(item)
            {
                let n = item.node;
                let f = item.frente;
                let m = item.metricas;
                let catMeta = self.getCategoriaMeta(n.categoria);
                let dotCls = self.getPctDotClass(n, m.percentual);
                let pctTexto = (m.ponderado || m.percentual > 0) ? AppApi.formatNota(m.percentual) : '—';

                let frenteCode = f && f.codigo ? f.codigo : catMeta.titulo;
                let frenteBadge = r.statusBadge(
                    AppApi.esc(frenteCode) + ' · ' + catMeta.titulo,
                    catMeta.tone,
                    'producao-count-pill'
                );
                let frenteWrap = UI.span('', frenteBadge, { title: f ? f.nome : catMeta.titulo });

                let itemCode =
                    UI.span('producao-task-code', n.codigo ? AppApi.esc(n.codigo) : ('#' + n.id)) +
                    (n.codigo_composicao ? UI.span('producao-task-comp', AppApi.esc(n.codigo_composicao)) : '');

                let descBtn = UI.element('button', {
                    type: 'button',
                    class: 'btn btn-link btn-sm p-0 text-start fw-semibold text-decoration-none text-dark producao-select-node',
                    'data-id': String(n.id),
                    'data-scroll-detail': '1'
                }, AppApi.esc(n.nome));

                let pctCell = UI.span(
                    'producao-pct-cell',
                    UI.span('producao-pct-dot ' + dotCls) + UI.span('', pctTexto)
                );

                let actions = r.tableActions(
                    UI.button('', UI.icon('bi-bullseye'), 'btn-outline-primary btn-sm producao-select-node', { 'data-id': String(n.id), 'data-scroll-detail': '1', title: 'Focar na árvore' }) +
                    UI.button('', UI.icon('bi-pencil'), 'btn-outline-secondary btn-sm btn-editar-no', { 'data-id': String(n.id), title: 'Editar tarefa' })
                );

                return UI.tr(
                    UI.td(itemCode) +
                    UI.td(descBtn) +
                    UI.td(frenteWrap) +
                    UI.td(n.unidade ? UI.span('badge bg-light text-dark border', AppApi.esc(n.unidade)) : UI.span('text-muted', '—')) +
                    UI.td(UI.span('producao-sensitive producao-tabular fw-semibold', AppApi.formatMoeda(m.medido)), 'text-end') +
                    UI.td(UI.span('producao-sensitive producao-tabular text-muted', AppApi.formatMoeda(m.orcado)), 'text-end') +
                    UI.td(pctCell, 'text-end') +
                    UI.td(actions, 'text-end no-print')
                );
            }).join('');
        }

        let restantes = todasFiltradas.length - visiveis.length;
        let paginacaoHtml = '';
        if (restantes > 0)
        {
            paginacaoHtml = UI.div(
                'd-flex align-items-center justify-content-center gap-2 mt-2 no-print',
                UI.button('btn-tasks-carregar-mais', UI.icon('bi-plus-circle', 'me-1') + 'Carregar mais (' + Math.min(15, restantes) + ')', 'btn-outline-primary btn-sm') +
                UI.button('btn-tasks-mostrar-todos', 'Mostrar todos (' + todasFiltradas.length + ')', 'btn-outline-secondary btn-sm')
            );
        }

        let pctFiltro = somaOrcado > 0 ? AppApi.formatNota((somaMedido / somaOrcado) * 100) : '—';
        let rodapeTexto = UI.div(
            'd-flex align-items-center justify-content-between flex-wrap gap-2 mt-2 small text-muted',
            UI.span('', 'Exibindo ' + visiveis.length + ' de ' + todasFiltradas.length + ' atividade(s) finais.') +
            UI.span(
                'producao-tabular',
                'Subtotal filtrado: ' +
                UI.strong(UI.span('producao-sensitive', AppApi.formatMoeda(somaMedido)), 'text-dark') +
                ' / ' +
                UI.span('producao-sensitive', AppApi.formatMoeda(somaOrcado)) +
                ' (' + pctFiltro + ')'
            )
        );

        if (apenasCorpo && jQuery('#producao-tasks-tbody').length)
        {
            jQuery('#producao-tasks-tbody').html(rowsHtml);
            jQuery('#producao-tasks-count').text(todasFiltradas.length + ' resultado(s)');
            jQuery('#producao-tasks-footer-wrap').html(paginacaoHtml + rodapeTexto);
            return;
        }

        // Opções do combobox de frente (truncando rótulos muito longos para não quebrar altura do <select>)
        let frentesOpcoes = [{ value: '', text: 'Todas as frentes', selected: this.filtroFrenteId === '' }];
        this.getRaizesEscopo().forEach(function(f)
        {
            let prefixo = self.categoria === 'todas' ? ((f.categoria === 'habitacao' ? 'HAB' : 'INF') + ' · ') : '';
            let textoCompleto = prefixo + (f.codigo ? f.codigo + ' - ' : '') + f.nome;
            let textoCurto = textoCompleto.length > 48 ? (textoCompleto.substring(0, 45) + '...') : textoCompleto;
            frentesOpcoes.push({
                value: String(f.id),
                text: AppApi.esc(textoCurto),
                selected: String(self.filtroFrenteId) === String(f.id)
            });
        });

        let statusOpcoes = [
            { value: '', text: 'Todos os status', selected: this.filtroStatusTarefas === '' },
            { value: 'concluido', text: 'Concluído (100%)', selected: this.filtroStatusTarefas === 'concluido' },
            { value: 'em_andamento', text: 'Em andamento', selected: this.filtroStatusTarefas === 'em_andamento' },
            { value: 'atrasado', text: 'Atrasado', selected: this.filtroStatusTarefas === 'atrasado' },
            { value: 'nao_iniciado', text: 'Não iniciado (0%)', selected: this.filtroStatusTarefas === 'nao_iniciado' },
            { value: 'over', text: 'Acima do orçado (>100%)', selected: this.filtroStatusTarefas === 'over' }
        ];

        let sortOpcoes = [
            { value: 'arvore', text: 'Ordem da árvore', selected: this.ordenacaoTarefas === 'arvore' },
            { value: 'medido_desc', text: 'Maior valor medido', selected: this.ordenacaoTarefas === 'medido_desc' },
            { value: 'orcado_desc', text: 'Maior orçamento', selected: this.ordenacaoTarefas === 'orcado_desc' },
            { value: 'pct_desc', text: 'Maior % avanço', selected: this.ordenacaoTarefas === 'pct_desc' },
            { value: 'pct_asc', text: 'Menor % avanço', selected: this.ordenacaoTarefas === 'pct_asc' }
        ];

        let searchGroup = UI.div(
            'input-group input-group-sm',
            UI.span('input-group-text bg-white border-end-0 text-muted', UI.icon('bi-search')) +
            UI.element('input', {
                type: 'text',
                id: 'producao-tasks-search',
                class: 'form-control border-start-0',
                placeholder: 'Buscar tarefa, código ou frente...',
                value: this.filtroBuscaTarefas
            }),
            { style: 'min-width: 230px; max-width: 280px;' }
        );

        let temFiltroAtivo = !!(this.filtroBuscaTarefas || this.filtroFrenteId || this.filtroStatusTarefas || this.ordenacaoTarefas !== 'arvore');
        let limparBtn = temFiltroAtivo
            ? UI.button('btn-tasks-limpar-filtros', UI.icon('bi-x-circle', 'me-1') + 'Limpar', 'btn-outline-secondary btn-sm')
            : '';

        let toolbarLeft =
            searchGroup +
            r.nativeSelect('producao-tasks-frente', '', frentesOpcoes, false, 'form-select-sm w-auto producao-frente-select') +
            r.nativeSelect('producao-tasks-status', '', statusOpcoes, false, 'form-select-sm w-auto') +
            r.nativeSelect('producao-tasks-sort', '', sortOpcoes, false, 'form-select-sm w-auto') +
            limparBtn;

        let toolbarRight = r.statusBadge(todasFiltradas.length + ' resultado(s)', 'secondary', 'producao-count-pill');
        let toolbar = UI.div('producao-tasks-toolbar', r.tableToolbar(toolbarLeft, UI.span('', toolbarRight, { id: 'producao-tasks-count-wrap' })));

        let tableHtml = UI.div(
            'producao-tasks-scroll',
            UI.table(
                UI.thead(UI.tr(
                    UI.th('Item') +
                    UI.th('Descrição') +
                    UI.th('Frente') +
                    UI.th('Unid.') +
                    UI.th('Medido até a data', 'text-end') +
                    UI.th('Orçado', 'text-end') +
                    UI.th('% do Orçamento', 'text-end') +
                    UI.th('Ações', 'text-end no-print')
                )) +
                UI.tbody(rowsHtml, '', { id: 'producao-tasks-tbody' }),
                'table table-sm table-hover align-middle producao-tasks-table'
            )
        );

        let footerWrap = UI.div('', paginacaoHtml + rodapeTexto, { id: 'producao-tasks-footer-wrap' });

        let cardHtml = r.card(
            UI.icon('bi-table', 'me-1') + 'Detalhamento das Tarefas',
            toolbar + tableHtml + footerWrap,
            '',
            '',
            UI.span('small text-muted', todasFiltradas.length + ' resultado(s)', { id: 'producao-tasks-count' })
        );

        jQuery('#producao-tasks-container').html(cardHtml);
    }

    /**
     * Coleta em pré-ordem hierárquica todas as linhas de uma categoria para exportação Excel (.xlsx).
     */
    coletarLinhasExportacaoCategoria(catKey)
    {
        let self = this;
        let linhas = [];
        let raizes = this.getChildren(null, catKey);

        let walk = function(node, frenteLabel)
        {
            let filhos = self.getChildren(node.id);
            let isParent = filhos.length > 0;
            let m = self.calcularMetricasNo(node.id);
            let stMeta = self.getStatusMeta(node.status, m.percentual);

            linhas.push({
                codigo: node.codigo || '',
                codigo_composicao: node.codigo_composicao || '',
                nome: node.nome || '',
                frente: frenteLabel,
                isParent: isParent,
                unidade: node.unidade || '',
                orcado: m.orcado,
                medido: m.medido,
                mes: m.mes,
                percentual: m.percentual,
                statusLabel: stMeta.label,
                competencia: node.competencia || '',
                observacoes: node.observacoes || ''
            });

            filhos.forEach(function(filho)
            {
                walk(filho, frenteLabel);
            });
        };

        raizes.forEach(function(raiz)
        {
            let fLabel = (raiz.codigo ? raiz.codigo + ' - ' : '') + raiz.nome;
            walk(raiz, fLabel);
        });

        return linhas;
    }

    /**
     * Exporta o painel atual para Excel (.xlsx) multi-aba permitindo escolher qualquer pasta no computador.
     */
    async exportarExcel()
    {
        let nosEscopo = this.getNosEscopo();
        if (!nosEscopo.length)
        {
            AppApi.toast('Não há itens de produção para exportar nesta obra.', 'warning');
            return;
        }

        let self = this;
        let meta = this.getCategoriaMeta();
        let resumo = this.calcularMetricasEscopo();
        let frentes = this.getRaizesEscopo().map(function(raiz)
        {
            let m = self.calcularMetricasNo(raiz.id);
            return {
                codigo: raiz.codigo || '',
                categoria: raiz.categoria,
                nome: raiz.nome || '',
                folhas: m.folhas,
                orcado: m.orcado,
                medido: m.medido,
                mes: m.mes,
                percentual: m.percentual
            };
        }).sort(function(a, b) { return b.medido - a.medido; });

        let linhasHab = (this.categoria === 'todas' || this.categoria === 'habitacao')
            ? this.coletarLinhasExportacaoCategoria('habitacao')
            : [];
        let linhasInf = (this.categoria === 'todas' || this.categoria === 'infra')
            ? this.coletarLinhasExportacaoCategoria('infra')
            : [];

        try
        {
            let status = await ProducaoImportService.exportExcel({
                obra: this.getObraAtual(),
                competencia: this.getCompetenciaAtual(),
                categoria: this.categoria,
                escopoLabel: meta.titulo,
                ocultarValores: ProducaoView.ocultarValores,
                resumo: resumo,
                frentes: frentes,
                linhasHabitacao: linhasHab,
                linhasInfra: linhasInf
            });

            if (status === 'saved')
            {
                AppApi.toast('Planilha Excel (.xlsx) salva com sucesso na pasta escolhida!', 'success');
            }
            else if (status === 'downloaded')
            {
                AppApi.toast('Planilha Excel (.xlsx) exportada com sucesso!', 'success');
            }
        }
        catch (err)
        {
            AppApi.toast((err && err.message) ? err.message : 'Erro ao exportar planilha Excel.', 'danger');
        }
    }

    /**
     * Exporta as tarefas atualmente filtradas para arquivo CSV compatível com Excel.
     */
    async exportarTarefasCsv()
    {
        let tarefas = this.getTarefasFiltradas();
        if (!tarefas.length)
        {
            AppApi.toast('Não há tarefas para exportar com os filtros atuais.', 'warning');
            return;
        }
        let obra = this.getObraAtual();
        let slugObra = (obra ? obra.nome : 'obra').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        let headers = ['Aba', 'Frente', 'Codigo WBS', 'Composicao', 'Descricao', 'Unidade', 'Medido Acumulado', 'Orcado', 'Producao Mes', '% Avanco', 'Status', 'Competencia'];
        let ocultar = ProducaoView.ocultarValores;

        let rows = tarefas.map(function(item)
        {
            let n = item.node;
            let f = item.frente;
            let m = item.metricas;
            return [
                n.categoria === 'habitacao' ? 'Habitação' : 'Infra',
                f ? ((f.codigo ? f.codigo + ' - ' : '') + f.nome) : '',
                n.codigo || '',
                n.codigo_composicao || '',
                n.nome || '',
                n.unidade || '',
                ocultar ? '***' : m.medido.toFixed(2).replace('.', ','),
                ocultar ? '***' : m.orcado.toFixed(2).replace('.', ','),
                ocultar ? '***' : m.mes.toFixed(2).replace('.', ','),
                m.percentual.toFixed(1).replace('.', ',') + '%',
                n.status || '',
                AppApi.formatCompetencia(n.competencia || '')
            ];
        });

        let status = await AppApi.exportCsv('producao-' + slugObra + '-' + this.categoria + '.csv', headers, rows);
        if (status === 'saved')
        {
            AppApi.toast('Arquivo CSV salvo na pasta escolhida (' + tarefas.length + ' tarefas).', 'success');
        }
        else if (status === 'downloaded')
        {
            AppApi.toast('Exportação CSV concluída (' + tarefas.length + ' tarefas).', 'success');
        }
    }

    /**
     * Abre o modal de importação de planilha Excel/CSV limpando o estado anterior.
     */
    abrirModalImportacao()
    {
        if (!this.obraIdSelecionada)
        {
            AppApi.toast('Selecione uma obra antes de importar uma planilha.', 'warning');
            return;
        }
        let obra = this.getObraAtual();
        let labelObra = obra ? ((obra.base_codigo ? '[' + obra.base_codigo + '] ' : '') + obra.nome) : ('Obra #' + this.obraIdSelecionada);
        let catPadrao = this.categoria === 'infra' ? 'infra' : 'habitacao';

        this.importArquivoAtual = null;
        this.importPreview = null;
        this.importColumnOverrides = {};

        jQuery('#import-obra-label').text(labelObra);
        jQuery('#import-arquivo').val('');
        jQuery('#import-competencia').val(this.getCompetenciaAtual());
        jQuery('#import-modo').val('substituir');
        jQuery('#import-categoria-padrao').val(catPadrao);
        jQuery('#btn-confirmar-importacao')
            .prop('disabled', true)
            .html(UI.icon('bi-check2-circle', 'me-1') + 'Confirmar Importação');

        this.renderImportPreviewInicial();
        UI.showModal('modal-importar-producao');
    }

    /**
     * Renderiza o estado inicial orientativo da área de pré-visualização da importação.
     */
    renderImportPreviewInicial()
    {
        let r = UI.getRenderer();
        let ajuda = UI.div(
            'text-center py-4 px-3',
            UI.div('leanapp-empty-icon mb-2', UI.icon('bi-file-earmark-spreadsheet')) +
            UI.h6('Selecione uma planilha Excel (.xlsx / .xls) ou CSV para pré-visualizar', 'fw-semibold text-dark mb-2') +
            UI.p(
                'Colunas detectadas automaticamente: ' +
                UI.strong('Item / Código WBS') + ', ' +
                UI.strong('Composição') + ', ' +
                UI.strong('Descrição') + ', ' +
                UI.strong('Unid.') + ', ' +
                UI.strong('Orçado') + ', ' +
                UI.strong('Medido até a data') + ' e ' +
                UI.strong('Produção no mês') + '.',
                'small text-muted mb-1'
            ) +
            UI.small(
                'Planilhas Excel com abas "Habitação" e "Infra" são separadas automaticamente e linhas de subtotal/pai nunca causam dupla contagem.',
                'text-muted d-block'
            )
        );
        jQuery('#import-preview-container').html(r.card('', ajuda, '', 'mb-0'));
    }

    /**
     * Lê o arquivo selecionado com ProducaoImportService e exibe resumo e amostra antes da gravação.
     */
    async processarPreviewImportacao()
    {
        let r = UI.getRenderer();
        let $box = jQuery('#import-preview-container');
        let $btn = jQuery('#btn-confirmar-importacao');

        if (!this.importArquivoAtual)
        {
            this.importPreview = null;
            $btn.prop('disabled', true).html(UI.icon('bi-check2-circle', 'me-1') + 'Confirmar Importação');
            this.renderImportPreviewInicial();
            return;
        }

        $btn.prop('disabled', true);
        $box.html(UI.div('text-center text-muted py-4', UI.icon('bi-hourglass-split', 'me-1') + 'Lendo e analisando a planilha...'));

        try
        {
            let parsed = await ProducaoImportService.parseFile(this.importArquivoAtual, {
                competencia: jQuery('#import-competencia').val() || this.getCompetenciaAtual(),
                categoriaPadrao: jQuery('#import-categoria-padrao').val() || 'habitacao',
                columnOverrides: this.importColumnOverrides
            });
            this.importPreview = parsed;

            // Controles de ajuste fino das colunas monetárias (R$) detectadas em cada aba
            let mappingRowsHtml = parsed.abasDetectadas.map(function(aba)
            {
                let buildColSelect = function(field, label)
                {
                    let curIdx = (aba.map && aba.map[field] !== undefined) ? String(aba.map[field]) : '';
                    let opts = [UI.element('option', { value: '' }, '— Não mapear —')];
                    (aba.headers || []).forEach(function(h)
                    {
                        let txt = h.combined && h.combined !== h.raw ? h.combined : h.raw;
                        if (txt.length > 36) { txt = txt.substring(0, 33) + '...'; }
                        let attrs = { value: String(h.index) };
                        if (String(h.index) === curIdx)
                        {
                            attrs.selected = 'selected';
                        }
                        opts.push(UI.element('option', attrs, AppApi.esc(txt)));
                    });
                    return UI.div(
                        'col-12 col-md-4',
                        UI.small(label, 'text-muted fw-semibold d-block mb-1') +
                        UI.element('select', {
                            class: 'form-select form-select-sm import-col-override',
                            'data-sheet': aba.nome,
                            'data-field': field
                        }, opts.join(''))
                    );
                };

                let catTone = aba.categoria === 'infra' ? 'info' : 'navy';
                let catTxt = aba.categoria === 'infra' ? 'Infra' : 'Habitação';

                return UI.div(
                    'border rounded p-2 mb-2 bg-light',
                    UI.div(
                        'd-flex align-items-center justify-content-between mb-1',
                        UI.div('d-flex align-items-center gap-2',
                            r.statusBadge(AppApi.esc(aba.nome) + ' → ' + catTxt, catTone, 'producao-count-pill') +
                            UI.small(aba.linhas + ' linha(s) lida(s)', 'text-muted')
                        ) +
                        UI.small('Confirme se as colunas em R$ abaixo estão corretas', 'text-muted d-none d-md-inline')
                    ) +
                    UI.div(
                        'row g-2',
                        buildColSelect('orcado', 'Coluna Orçado (R$)') +
                        buildColSelect('medido', 'Coluna Medido Acumulado (R$)') +
                        buildColSelect('mes', 'Coluna Produção no Mês (R$)')
                    )
                );
            }).join('');

            let res = parsed.resumo;
            let resumoGrid = UI.div(
                'producao-fin-grid mb-3',
                UI.div('producao-fin-pill',
                    UI.span('producao-fin-pill-label', 'Estrutura Detectada') +
                    UI.span('producao-fin-pill-val', res.frentes + ' frente(s) · ' + res.folhas + ' tarefa(s)')
                ) +
                UI.div('producao-fin-pill',
                    UI.span('producao-fin-pill-label', 'Orçamento Total') +
                    UI.span('producao-fin-pill-val producao-sensitive', AppApi.formatMoeda(res.orcado))
                ) +
                UI.div('producao-fin-pill',
                    UI.span('producao-fin-pill-label', 'Medido Acumulado') +
                    UI.span('producao-fin-pill-val producao-sensitive text-success', AppApi.formatMoeda(res.medido))
                ) +
                UI.div('producao-fin-pill',
                    UI.span('producao-fin-pill-label', 'Avanço / Mês') +
                    UI.span('producao-fin-pill-val', AppApi.formatNota(res.percentual) + (res.mes > 0 ? ' · ' + AppApi.formatMoeda(res.mes) : ''))
                )
            );

            let badgesAbas = parsed.abasDetectadas.map(function(a)
            {
                let tone = a.categoria === 'infra' ? 'info' : 'navy';
                let catTxt = a.categoria === 'infra' ? 'Infra' : 'Habitação';
                return r.statusBadge(AppApi.esc(a.nome) + ' → ' + catTxt + ' (' + a.linhas + ')', tone);
            }).join(' ');

            let avisosHtml = '';
            if (parsed.avisos && parsed.avisos.length)
            {
                avisosHtml = UI.div(
                    'alert alert-warning py-2 px-3 small mb-2',
                    UI.icon('bi-exclamation-triangle', 'me-1') + AppApi.esc(parsed.avisos.join(' · '))
                );
            }

            let amostra = parsed.itens.slice(0, 12);
            let rowsHtml = amostra.map(function(it)
            {
                let catTone = it.categoria === 'infra' ? 'info' : 'navy';
                let catLabel = it.categoria === 'infra' ? 'Infra' : 'Habitação';
                let pct = it.valor_orcado > 0 ? ((it.valor_medido_acumulado / it.valor_orcado) * 100) : Number(it.progresso || 0);
                let rowCls = it._isParent ? 'table-light fw-semibold' : '';
                let codeHtml =
                    UI.span('producao-task-code', it.codigo ? AppApi.esc(it.codigo) : '—') +
                    (it.codigo_composicao ? UI.span('producao-task-comp', AppApi.esc(it.codigo_composicao)) : '');

                return UI.tr(
                    UI.td(r.statusBadge(catLabel, catTone, 'producao-count-pill')) +
                    UI.td(codeHtml) +
                    UI.td(
                        AppApi.esc(it.nome) +
                        (it._isParent ? UI.span('badge bg-secondary-subtle text-secondary ms-1', 'Grupo') : '')
                    ) +
                    UI.td(it.unidade ? AppApi.esc(it.unidade) : '—') +
                    UI.td(it._isParent ? UI.small('Consolidado', 'text-muted') : UI.span('producao-sensitive producao-tabular', AppApi.formatMoeda(it.valor_medido_acumulado)), 'text-end') +
                    UI.td(it._isParent ? UI.small('Consolidado', 'text-muted') : UI.span('producao-sensitive producao-tabular', AppApi.formatMoeda(it.valor_orcado)), 'text-end') +
                    UI.td(it._isParent ? '—' : UI.span('producao-tabular', AppApi.formatNota(pct)), 'text-end'),
                    rowCls
                );
            }).join('');

            let tabelaPreview = UI.div(
                'producao-import-table-wrap',
                UI.table(
                    UI.thead(UI.tr(
                        UI.th('Aba') +
                        UI.th('Item') +
                        UI.th('Descrição') +
                        UI.th('Unid.') +
                        UI.th('Medido Acum.', 'text-end') +
                        UI.th('Orçado', 'text-end') +
                        UI.th('%', 'text-end')
                    )) +
                    UI.tbody(rowsHtml),
                    'table table-sm align-middle mb-0'
                )
            );

            let rodapeAmostra = parsed.itens.length > amostra.length
                ? UI.small('Exibindo amostra dos primeiros ' + amostra.length + ' de ' + parsed.itens.length + ' itens detectados.', 'text-muted d-block mt-2')
                : UI.small('Todos os ' + parsed.itens.length + ' itens prontos para importação.', 'text-muted d-block mt-2');

            $box.html(
                mappingRowsHtml +
                avisosHtml +
                resumoGrid +
                tabelaPreview +
                rodapeAmostra
            );

            $btn.prop('disabled', false).html(
                UI.icon('bi-check2-circle', 'me-1') + 'Importar ' + parsed.itens.length + ' Item(ns)'
            );
        }
        catch (err)
        {
            this.importPreview = null;
            $btn.prop('disabled', true).html(UI.icon('bi-check2-circle', 'me-1') + 'Confirmar Importação');
            $box.html(
                UI.div(
                    'alert alert-danger mb-0 small',
                    UI.icon('bi-x-circle-fill', 'me-1') + AppApi.esc(err && err.message ? err.message : 'Falha ao ler a planilha.')
                )
            );
        }
    }

    /**
     * Envia o lote pré-visualizado para POST /producao/importar e recarrega o painel.
     */
    async confirmarImportacao()
    {
        if (!this.importPreview || !this.importPreview.itens || !this.importPreview.itens.length)
        {
            AppApi.toast('Selecione uma planilha válida antes de confirmar.', 'warning');
            return;
        }

        let $btn = jQuery('#btn-confirmar-importacao');
        $btn.prop('disabled', true).html(UI.icon('bi-hourglass-split', 'me-1') + 'Importando...');

        let payload = {
            obra_id: Number(this.obraIdSelecionada),
            modo: String(jQuery('#import-modo').val() || 'substituir'),
            competencia: String(jQuery('#import-competencia').val() || this.getCompetenciaAtual()),
            categorias: this.importPreview.categorias,
            itens: this.importPreview.itens.map(function(it)
            {
                return {
                    temp_key: it.temp_key,
                    parent_key: it.parent_key,
                    categoria: it.categoria,
                    codigo: it.codigo,
                    codigo_composicao: it.codigo_composicao,
                    nome: it.nome,
                    unidade: it.unidade,
                    quantidade_total: it.quantidade_total || 0,
                    qtd_divisao: it.qtd_divisao || 1,
                    qtd_por_apto_real: it.qtd_por_apto_real !== undefined ? it.qtd_por_apto_real : null,
                    valor_orcado: it.valor_orcado,
                    valor_medido_acumulado: it.valor_medido_acumulado,
                    valor_medido_mes: it.valor_medido_mes,
                    progresso: it.progresso,
                    status: it.status,
                    competencia: it.competencia,
                    ordem: it.ordem,
                    observacoes: it.observacoes
                };
            })
        };

        try
        {
            let res = await AppApi.post('producao/importar', payload);
            UI.hideModal('modal-importar-producao');
            AppApi.toast((res && res.message) ? res.message : 'Planilha importada com sucesso!', 'success');

            this.selectedNodeId = null;
            this.filtroFrenteId = '';
            this.filtroBuscaTarefas = '';
            this.filtroStatusTarefas = '';
            this.limiteTarefas = 15;
            this.expandedNodes = {};

            await this.carregarProducao();
        }
        catch (err)
        {
            $btn.prop('disabled', false).html(
                UI.icon('bi-check2-circle', 'me-1') + 'Importar ' + this.importPreview.itens.length + ' Item(ns)'
            );
        }
    }

    /**
     * Abre o modal para criação ou edição de um nó na árvore de Produção.
     */
    abrirModalNo(opts = {})
    {
        let node = opts.node || null;
        let parentId = node ? (node.parent_id || '') : (opts.parentId || '');
        let parentNode = parentId ? this.findNode(parentId) : null;
        let cat = node ? node.categoria : (opts.categoria || (this.categoria === 'infra' ? 'infra' : 'habitacao'));
        let catMeta = this.getCategoriaMeta(cat);

        jQuery('#modal-producao-noLabel').text(node ? 'Editar Item de ' + catMeta.titulo : 'Novo Item em ' + catMeta.titulo);
        jQuery('#no-id').val(node ? String(node.id) : '');
        jQuery('#no-obra-id').val(String(this.obraIdSelecionada || ''));
        jQuery('#no-parent-id').val(parentId ? String(parentId) : '');
        jQuery('#no-categoria-select').val(cat).prop('disabled', !opts.permitirTrocarCategoria);
        jQuery('#no-codigo').val(node ? (node.codigo || '') : '');
        jQuery('#no-composicao').val(node ? (node.codigo_composicao || '') : '');
        jQuery('#no-nome').val(node ? (node.nome || '') : '');
        jQuery('#no-unidade').val(node ? (node.unidade || '') : '');
        jQuery('#no-valor-orcado').val(node ? Number(node.valor_orcado || 0) : 0);
        jQuery('#no-valor-medido').val(node ? Number(node.valor_medido_acumulado || 0) : 0);
        jQuery('#no-valor-mes').val(node ? Number(node.valor_medido_mes || 0) : 0);
        jQuery('#no-status').val(node ? (node.status || 'nao_iniciado') : 'nao_iniciado');
        jQuery('#no-progresso').val(node ? String(Math.round(Number(node.progresso || 0) * 10) / 10) : '0');
        jQuery('#no-competencia').val(node && node.competencia ? String(node.competencia) : this.getCompetenciaAtual());
        jQuery('#no-ordem').val(node ? String(Number(node.ordem || 0)) : String(this.getChildren(parentId ? Number(parentId) : null, cat).length + 1));
        jQuery('#no-observacoes').val(node ? (node.observacoes || '') : '');

        let contextoTexto = 'Árvore: ' + catMeta.titulo + (parentNode ? ' · Vinculado a: ' + parentNode.nome : ' · Frente / Item Raiz');
        jQuery('#no-contexto-info').text(contextoTexto);

        UI.showModal('modal-producao-no');
        setTimeout(function()
        {
            jQuery('#no-nome').trigger('focus');
        }, 200);
    }

    /**
     * Valida e persiste o nó de Produção via API REST (/producao).
     */
    async salvarNo()
    {
        let id = jQuery('#no-id').val();
        let valorOrcado = AppApi.parseMoney(jQuery('#no-valor-orcado').val());
        let valorMedido = AppApi.parseMoney(jQuery('#no-valor-medido').val());
        let valorMes = AppApi.parseMoney(jQuery('#no-valor-mes').val());
        let progresso = valorOrcado > 0
            ? Math.round(((valorMedido / valorOrcado) * 100) * 100) / 100
            : Number(jQuery('#no-progresso').val() || 0);

        let payload = {
            obra_id: Number(jQuery('#no-obra-id').val() || this.obraIdSelecionada || 0),
            categoria: String(jQuery('#no-categoria-select').val() || 'habitacao').toLowerCase(),
            parent_id: jQuery('#no-parent-id').val() ? Number(jQuery('#no-parent-id').val()) : null,
            codigo: String(jQuery('#no-codigo').val() || '').trim(),
            codigo_composicao: String(jQuery('#no-composicao').val() || '').trim(),
            nome: String(jQuery('#no-nome').val() || '').trim(),
            unidade: String(jQuery('#no-unidade').val() || '').trim().toUpperCase(),
            valor_orcado: valorOrcado,
            valor_medido_acumulado: valorMedido,
            valor_medido_mes: valorMes,
            competencia: String(jQuery('#no-competencia').val() || '').trim() || this.getCompetenciaAtual(),
            status: jQuery('#no-status').val() || 'nao_iniciado',
            progresso: progresso,
            ordem: Number(jQuery('#no-ordem').val() || 0),
            observacoes: String(jQuery('#no-observacoes').val() || '').trim()
        };

        if (!payload.nome)
        {
            AppApi.toast('Informe o nome do item.', 'warning');
            jQuery('#no-nome').trigger('focus');
            return;
        }

        try
        {
            let res;
            if (id)
            {
                res = await AppApi.put('producao/' + id, payload);
            }
            else
            {
                res = await AppApi.post('producao', payload);
            }

            UI.hideModal('modal-producao-no');
            AppApi.toast((res && res.message) ? res.message : 'Item salvo com sucesso!', 'success');

            if (res && res.data && res.data.id)
            {
                this.selectedNodeId = Number(res.data.id);
                if (payload.parent_id)
                {
                    this.expandedNodes[String(payload.parent_id)] = true;
                }
            }

            await this.carregarProducao();
        }
        catch (err)
        {
            // Toast de erro já exibido pelo AppApi
        }
    }
}
