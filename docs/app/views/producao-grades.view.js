/**
 * ProducaoGradesView — Painel "Cadastro de Grade" (#/producao/grades).
 *
 * Permite cadastrar e manter Grades padrão por tipo de empreendimento
 * (Torre Vertical, Condomínio Horizontal, Loteamento, Comercial, Personalizado),
 * importar planilhas Excel/CSV para uma Grade, capturar a estrutura de uma obra
 * existente e aplicar qualquer Grade a uma Obra — alimentando automaticamente
 * Consolidado, Habitação, Infra, Lançamento de Produção e Produção Lançada.
 *
 * Construída 100% via UI.* e LeanAppRenderer (zero HTML cru).
 */
class ProducaoGradesView extends View
{
    constructor(params = {})
    {
        super(params);
        this.grades = [];
        this.obras = [];
        this.tiposEmpreendimento = [];
        this.gradeSelecionadaId = null;
        this.gradeDetalhes = null;
        this.alteracoesGrade = {};
        this.abaAtiva = 'habitacao';
        this.filtroBuscaItens = '';
        this.filtroTipoGrade = '';
        this.importPreview = null;
        this.colunasModalCat = 'habitacao';
        this.colunasDraft = null;

        this.renderShell();
        this.carregarInicial();
    }

    /**
     * Converte entrada numérica/monetária brasileira (ex.: "R$ 1.800.000,50", "6.000,00", "12,5%") em float.
     */
    static parsePtBrNumber(raw)
    {
        if (raw === null || raw === undefined) { return 0; }
        if (typeof raw === 'number') { return isNaN(raw) ? 0 : raw; }
        let clean = String(raw).replace(/[R$\s%]/g, '').trim();
        if (!clean) { return 0; }
        if (clean.indexOf(',') !== -1 && clean.indexOf('.') !== -1)
        {
            clean = clean.replace(/\./g, '').replace(',', '.');
        }
        else if (clean.indexOf(',') !== -1)
        {
            clean = clean.replace(',', '.');
        }
        else if (/^\d{1,3}(\.\d{3})+$/.test(clean))
        {
            clean = clean.replace(/\./g, '');
        }
        let num = parseFloat(clean);
        return isNaN(num) ? 0 : num;
    }

    /**
     * Formata valor para exibição mascarada pt-BR dentro da célula editável.
     */
    formatMaskedValue(val, maskType, allowEmpty = false)
    {
        if (allowEmpty && (val === null || val === undefined || val === ''))
        {
            return '';
        }
        let num = ProducaoGradesView.parsePtBrNumber(val);
        if (maskType === 'currency') { return AppApi.formatMoeda(num); }
        if (maskType === 'percent') { return this.formatQty(num) + '%'; }
        return this.formatQty(num);
    }

    /**
     * Retorna a definição padrão de colunas para cada aba da Grade (Habitação ou Infra).
     */
    static getDefaultColunas(catKey)
    {
        if (catKey === 'infra')
        {
            return [
                { key: 'codigo', label: 'ITEM', type: 'text', system: true, visible: true, required: true },
                { key: 'codigo_composicao', label: 'COMP.', type: 'text', system: true, visible: true, required: false },
                { key: 'nome', label: 'DESCRIÇÃO DA TAREFA', type: 'text', system: true, visible: true, required: true },
                { key: 'unidade', label: 'UND.', type: 'text', system: true, visible: true, required: false },
                { key: 'quantidade_total', label: 'QUANT. TOTAL INICIAL', type: 'number', system: true, visible: true, required: false },
                { key: 'quantidade_revisada', label: 'QUANT. TOTAL REVISADA', type: 'number', system: true, visible: true, required: false },
                { key: 'valor_orcado', label: 'ORÇADO TOTAL (R$)', type: 'currency', system: true, visible: true, required: false }
            ];
        }
        return [
            { key: 'codigo', label: 'ITEM', type: 'text', system: true, visible: true, required: true },
            { key: 'codigo_composicao', label: 'COMP.', type: 'text', system: true, visible: true, required: false },
            { key: 'nome', label: 'DESCRIÇÃO DA TAREFA', type: 'text', system: true, visible: true, required: true },
            { key: 'unidade', label: 'UND.', type: 'text', system: true, visible: true, required: false },
            { key: 'quantidade_total', label: 'QUANT. TOTAL', type: 'number', system: true, visible: true, required: false },
            { key: 'qtd_por_apto_prev', label: 'PREV.', type: 'computed', system: true, visible: true, required: false },
            { key: 'qtd_por_apto_real', label: 'REAL', type: 'number', system: true, visible: true, required: false },
            { key: 'qtd_divisao', label: 'QTDE PARA DIVISÃO', type: 'number', system: true, visible: true, required: false },
            { key: 'valor_orcado', label: 'ORÇADO TOTAL (R$)', type: 'currency', system: true, visible: true, required: false }
        ];
    }

    /**
     * Mescla e normaliza a configuração salva de colunas com os padrões do sistema.
     */
    static resolveColunas(colunasConfig, catKey)
    {
        let defaults = ProducaoGradesView.getDefaultColunas(catKey);
        let defaultMap = {};
        defaults.forEach(function(d) { defaultMap[d.key] = d; });

        let raw = (colunasConfig && Array.isArray(colunasConfig[catKey]) && colunasConfig[catKey].length)
            ? colunasConfig[catKey]
            : null;

        if (!raw)
        {
            return defaults.map(function(d) { return Object.assign({}, d); });
        }

        let result = [];
        let seen = {};
        raw.forEach(function(c)
        {
            if (!c || !c.key) { return; }
            let k = String(c.key);
            if (seen[k]) { return; }
            seen[k] = true;
            let def = defaultMap[k] || null;
            let isReq = def ? !!def.required : false;
            result.push({
                key: k,
                label: String(c.label || (def ? def.label : k)).trim() || (def ? def.label : k),
                type: def ? def.type : (['text', 'number', 'currency', 'percent'].indexOf(c.type) !== -1 ? c.type : 'text'),
                system: !!def,
                visible: isReq ? true : (c.visible !== false),
                required: isReq
            });
        });

        defaults.forEach(function(d)
        {
            if (!seen[d.key])
            {
                result.push(Object.assign({}, d, { visible: !!d.required }));
            }
        });

        return result;
    }

    getColunasAtuais(catKey)
    {
        let cfg = this.gradeDetalhes ? this.gradeDetalhes.colunas_config : null;
        return ProducaoGradesView.resolveColunas(cfg, catKey);
    }

    formatQty(val)
    {
        let num = Number(val || 0);
        if (isNaN(num)) { num = 0; }
        return new Intl.NumberFormat('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(num);
    }

    getTiposEmpreendimento()
    {
        if (Array.isArray(this.tiposEmpreendimento) && this.tiposEmpreendimento.length)
        {
            return this.tiposEmpreendimento.map(function(t)
            {
                return { value: t.nome, text: t.nome };
            });
        }
        return [
            { value: 'Torre Vertical', text: 'Torre Vertical' },
            { value: 'Condomínio Horizontal', text: 'Condomínio Horizontal' },
            { value: 'Loteamento / Infra', text: 'Loteamento / Infra' },
            { value: 'Comercial / Misto', text: 'Comercial / Misto' },
            { value: 'Galpão / Industrial', text: 'Galpão / Industrial' },
            { value: 'Personalizado', text: 'Personalizado' }
        ];
    }

    /**
     * Monta o controle de seleção de Tipo de Empreendimento com botão "+ Novo" inline
     * para o usuário criar novos tipos sem sair do formulário.
     */
    buildTipoSelectComCriacao(selectId, inlineWrapId, inputId, btnCriarId)
    {
        let label = UI.element('label', { for: selectId, class: 'form-label fw-medium' }, 'Tipo de Empreendimento *');
        let selectEl = UI.element('select', { id: selectId, name: selectId, class: 'form-select', required: true }, '');
        let btnToggle = UI.button('', UI.icon('bi-plus-lg', 'me-1') + 'Novo', 'btn-outline-primary btn-toggle-novo-tipo', {
            'data-target': '#' + inlineWrapId,
            'data-input': '#' + inputId,
            title: 'Criar novo tipo de empreendimento'
        });

        let inlineCreator = UI.div(
            'input-group input-group-sm mt-2 d-none',
            UI.element('input', {
                type: 'text',
                id: inputId,
                class: 'form-control input-novo-tipo-inline',
                placeholder: 'Ex.: Residencial Térreo + 3',
                'data-btn': '#' + btnCriarId
            }) +
            UI.button(btnCriarId, UI.icon('bi-check2', 'me-1') + 'Criar', 'btn-success btn-sm btn-criar-tipo-inline', {
                'data-input': '#' + inputId,
                'data-select': '#' + selectId,
                'data-wrap': '#' + inlineWrapId
            }),
            { id: inlineWrapId }
        );

        return UI.div('mb-3', label + UI.div('input-group', selectEl + btnToggle) + inlineCreator);
    }

    /**
     * Atualiza as opções de todos os selects de Tipo de Empreendimento na tela.
     */
    popularSelectsTipos(valorGrade = null, valorCapturar = null)
    {
        let tipos = this.getTiposEmpreendimento();
        let buildOpts = function(selectedVal)
        {
            return tipos.map(function(t)
            {
                let attrs = { value: t.value };
                if (selectedVal && t.value === selectedVal)
                {
                    attrs.selected = 'selected';
                }
                return UI.element('option', attrs, AppApi.esc(t.text));
            }).join('');
        };

        let curGrade = valorGrade !== null ? valorGrade : jQuery('#grade-tipo').val();
        let curCap = valorCapturar !== null ? valorCapturar : jQuery('#capturar-tipo').val();
        jQuery('#grade-tipo').html(buildOpts(curGrade));
        jQuery('#capturar-tipo').html(buildOpts(curCap));
    }

    /**
     * Renderiza o esqueleto da janela Cadastro de Grade.
     */
    renderShell()
    {
        let r = UI.getRenderer();
        AppApi.setPageTitle('Cadastro de Grade', '#/producao/grades');

        let headerActions =
            UI.button('btn-grade-gerenciar-tipos', UI.icon('bi-tags', 'me-1') + 'Tipos', 'btn-outline-secondary btn-sm', {
                title: 'Cadastrar ou gerenciar Tipos de Empreendimento'
            }) +
            UI.button('btn-grade-capturar-obra', UI.icon('bi-building-add', 'me-1') + 'Capturar de Obra', 'btn-outline-primary btn-sm', {
                title: 'Criar uma nova Grade copiando a estrutura de uma obra já cadastrada'
            }) +
            UI.button('btn-grade-nova', UI.icon('bi-plus-lg', 'me-1') + 'Nova Grade', 'btn-primary btn-sm', {
                title: 'Cadastrar nova Grade por tipo de empreendimento'
            });

        let header = r.pageHeader(
            'Cadastro de Grade',
            'Cadastre grades padrão de serviços por tipo de empreendimento e aplique em cada obra para alimentar todas as janelas de Produção.',
            headerActions
        );

        let kpiRow = UI.div('row g-3 mb-3', '', { id: 'grades-kpis' });

        let workspace = UI.div(
            'row g-3 mb-3',
            UI.div('col-12 col-xl-4', UI.div('', UI.div('text-center text-muted py-5', 'Carregando grades...'), { id: 'grades-lista-container' })) +
            UI.div('col-12 col-xl-8', UI.div('', UI.div('text-center text-muted py-5', 'Selecione uma grade à esquerda.'), { id: 'grades-detalhe-container' }))
        );

        // Modal 1: Criar / Editar Grade
        let modalGradeBody =
            UI.hidden('grade-id', '') +
            UI.input('text', 'grade-nome', true, 'Nome da Grade (ex.: Torre 19 Pavimentos — Alvenaria)', '') +
            UI.div(
                'row g-2',
                UI.col(6, this.buildTipoSelectComCriacao('grade-tipo', 'wrap-novo-tipo-grade', 'input-novo-tipo-grade', 'btn-criar-tipo-grade')) +
                UI.col(6, UI.input('text', 'grade-blocos', false, 'Blocos Padrão (separados por vírgula)', 'BL 1'))
            ) +
            UI.textarea('Descrição / Especificidade do Empreendimento', 'grade-descricao', 3, '');

        let modalGradeFooter =
            UI.button('btn-grade-cancel', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-grade-salvar', 'Salvar Grade', 'btn-primary');

        let modalGrade = UI.modal('modal-grade-form', 'Cadastro de Grade', modalGradeBody, modalGradeFooter, 'modal-lg');

        // Modal 2: Criar / Editar Item da Grade
        let modalItemBody =
            UI.hidden('gitem-id', '') +
            UI.hidden('gitem-grade-id', '') +
            UI.hidden('gitem-parent-id', '') +
            UI.div('alert alert-light border py-2 px-3 mb-3 small', '', { id: 'gitem-contexto' }) +
            UI.div(
                'row g-2',
                UI.col(4, r.nativeSelect('gitem-categoria', 'Aba', [
                    { value: 'habitacao', text: 'Habitação' },
                    { value: 'infra', text: 'Infra' }
                ], true)) +
                UI.col(4, UI.input('text', 'gitem-codigo', false, 'Item / Código WBS (ex.: 01.01.01)', '')) +
                UI.col(4, UI.input('text', 'gitem-comp', false, 'Comp. (ex.: C.241)', ''))
            ) +
            UI.div(
                'row g-2',
                UI.col(8, UI.input('text', 'gitem-nome', true, 'Descrição da Tarefa / Grupo', '')) +
                UI.col(2, UI.input('text', 'gitem-unidade', false, 'Und.', '', false, '', 20)) +
                UI.col(2, UI.input('number', 'gitem-ordem', false, 'Ordem', '0', false, '', null, 0, 9999, 1))
            ) +
            UI.div(
                'row g-2',
                UI.col(3, UI.input('number', 'gitem-qtd-total', false, 'Quant. Total / Inicial', '0', false, '', null, 0, 99999999, 0.01)) +
                UI.col(3, UI.input('number', 'gitem-qtd-revisada', false, 'Quant. Revisada (Infra)', '', false, '', null, 0, 99999999, 0.01)) +
                UI.col(2, UI.input('number', 'gitem-divisao', false, 'Divisão (Hab)', '1', false, '', null, 0.01, 999999, 0.01)) +
                UI.col(2, UI.input('number', 'gitem-real', false, 'Real (Hab)', '0', false, '', null, 0, 99999999, 0.01)) +
                UI.col(2, UI.input('number', 'gitem-orcado', false, 'Orçado (R$)', '0', false, '', null, 0, 999999999, 0.01))
            ) +
            UI.textarea('Observações', 'gitem-obs', 2, '');

        let modalItemFooter =
            UI.button('btn-gitem-cancel', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-gitem-salvar', 'Salvar Item', 'btn-primary');

        let modalItem = UI.modal('modal-grade-item', 'Item da Grade', modalItemBody, modalItemFooter, 'modal-lg');

        // Modal 3: Aplicar Grade em uma Obra
        let modalAplicarBody =
            UI.hidden('aplicar-grade-id', '') +
            UI.div('alert alert-info py-2 px-3 small mb-3',
                UI.icon('bi-diagram-3', 'me-1') +
                'Ao aplicar a grade em uma obra, toda a estrutura de Habitação, Infra, quantidades, orçamentos e blocos padrão será carregada nas janelas ' +
                UI.strong('Consolidado, Habitação, Infra, Lançamento de Produção e Produção Lançada') + '.'
            ) +
            UI.div('mb-2 small', UI.strong('Grade selecionada: ') + UI.span('text-primary fw-semibold', '—', { id: 'aplicar-grade-nome' })) +
            r.nativeSelect('aplicar-obra-id', 'Selecione a Obra destino', [{ value: '', text: 'Selecione...' }], true) +
            r.nativeSelect('aplicar-modo', 'Modo de Aplicação', [
                { value: 'substituir', text: 'Substituir estrutura atual da obra (recomendado para início/troca de grade)' },
                { value: 'acrescentar', text: 'Acrescentar itens da grade mantendo a estrutura atual' }
            ], true);

        let modalAplicarFooter =
            UI.button('btn-aplicar-cancel', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-aplicar-confirmar', UI.icon('bi-check2-circle', 'me-1') + 'Aplicar Grade na Obra', 'btn-primary');

        let modalAplicar = UI.modal('modal-grade-aplicar', 'Aplicar Grade em Obra', modalAplicarBody, modalAplicarFooter);

        // Modal 4: Capturar Grade a partir de uma Obra existente
        let modalCapturarBody =
            UI.p('Copie toda a estrutura de Habitação, Infra, quantidades e blocos de uma obra existente para criar um novo modelo de Grade reutilizável.', 'small text-muted mb-3') +
            r.nativeSelect('capturar-obra-id', 'Obra de origem', [{ value: '', text: 'Selecione...' }], true) +
            UI.input('text', 'capturar-nome', true, 'Nome da Nova Grade', '') +
            this.buildTipoSelectComCriacao('capturar-tipo', 'wrap-novo-tipo-capturar', 'input-novo-tipo-capturar', 'btn-criar-tipo-capturar') +
            UI.textarea('Descrição', 'capturar-desc', 2, '');

        let modalCapturarFooter =
            UI.button('btn-capturar-cancel', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-capturar-confirmar', UI.icon('bi-building-add', 'me-1') + 'Criar Grade a partir da Obra', 'btn-primary');

        let modalCapturar = UI.modal('modal-grade-capturar', 'Capturar Grade de uma Obra', modalCapturarBody, modalCapturarFooter);

        // Modal 5: Importar Planilha Excel/CSV para dentro da Grade
        let modalImportBody =
            UI.hidden('gimport-grade-id', '') +
            UI.div('alert alert-light border d-flex align-items-center justify-content-between flex-wrap gap-2 py-2 px-3 mb-3 small',
                UI.span('', 'Grade destino: ' + UI.element('strong', { id: 'gimport-grade-nome' }, '—')) +
                UI.button('btn-gimport-modelo', UI.icon('bi-file-earmark-spreadsheet', 'me-1') + 'Baixar Modelo (.xlsx)', 'btn-outline-primary btn-sm')
            ) +
            UI.div(
                'row g-2 mb-2',
                UI.col(6, UI.fileUpload('gimport-arquivo', 'Planilha Excel (.xlsx / .xls) ou CSV', false, '.xlsx,.xls,.csv')) +
                UI.col(3, r.nativeSelect('gimport-modo', 'Modo', [
                    { value: 'substituir', text: 'Substituir abas do arquivo' },
                    { value: 'acrescentar', text: 'Acrescentar à grade' }
                ], false)) +
                UI.col(3, r.nativeSelect('gimport-cat-padrao', 'Aba padrão', [
                    { value: 'habitacao', text: 'Habitação' },
                    { value: 'infra', text: 'Infra' }
                ], false))
            ) +
            UI.div('', '', { id: 'gimport-preview-box' });

        let modalImportFooter =
            UI.button('btn-gimport-cancel', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-gimport-confirmar', UI.icon('bi-check2-circle', 'me-1') + 'Importar na Grade', 'btn-primary', { disabled: 'disabled' });

        let modalImport = UI.modal('modal-grade-importar', 'Importar Planilha para Grade', modalImportBody, modalImportFooter, 'modal-xl');

        // Modal 6: Gerenciar Tipos de Empreendimento
        let modalTiposBody =
            UI.p('Cadastre os tipos de empreendimento utilizados pela sua construtora (ex.: Residencial T+3, Torre 19 Pavimentos, MCMV Parede de Concreto).', 'small text-muted mb-2') +
            UI.div(
                'input-group input-group-sm mb-3',
                UI.element('input', {
                    type: 'text',
                    id: 'modal-novo-tipo-nome',
                    class: 'form-control',
                    placeholder: 'Nome do novo tipo de empreendimento...'
                }) +
                UI.button('btn-modal-criar-tipo', UI.icon('bi-plus-lg', 'me-1') + 'Adicionar Tipo', 'btn-primary btn-sm')
            ) +
            UI.div('', '', { id: 'modal-tipos-lista' });

        let modalTiposFooter = UI.button('btn-modal-tipos-fechar', 'Fechar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' });
        let modalTipos = UI.modal('modal-tipos-empreendimento', 'Tipos de Empreendimento', modalTiposBody, modalTiposFooter);

        // Modal 7: Configurar / Renomear / Reordenar / Criar Colunas da Grade
        let modalColunasBody =
            UI.div('d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3',
                UI.div(
                    'producao-scope-segmented',
                    UI.element('button', { type: 'button', class: 'producao-scope-btn btn-gcol-aba is-active', 'data-cat': 'habitacao' }, 'Habitação') +
                    UI.element('button', { type: 'button', class: 'producao-scope-btn btn-gcol-aba', 'data-cat': 'infra' }, 'Infra')
                ) +
                UI.small('Renomeie, reordene, oculte ou crie novas colunas para esta aba da grade.', 'text-muted')
            ) +
            UI.div('mb-3', '', { id: 'grade-colunas-lista' }) +
            UI.div(
                'p-3 bg-light border rounded-3',
                UI.div('small fw-semibold text-dark mb-2', UI.icon('bi-plus-circle', 'me-1 text-primary') + 'Criar Nova Coluna Personalizada') +
                UI.div(
                    'row g-2 align-items-end',
                    UI.col(6, UI.input('text', 'gcol-nova-label', false, 'Título da Coluna', '', false, 'form-control-sm')) +
                    UI.col(4, r.nativeSelect('gcol-nova-tipo', 'Tipo de Dado', [
                        { value: 'text', text: 'Texto' },
                        { value: 'number', text: 'Número (0,00)' },
                        { value: 'currency', text: 'Moeda (R$)' },
                        { value: 'percent', text: 'Percentual (%)' }
                    ], false, 'form-select-sm')) +
                    UI.col(2, UI.div('mb-3 d-grid', UI.button('btn-gcol-adicionar', UI.icon('bi-plus-lg', 'me-1') + 'Criar', 'btn-success btn-sm')))
                )
            );

        let modalColunasFooter =
            UI.button('btn-gcol-restaurar', UI.icon('bi-arrow-counterclockwise', 'me-1') + 'Restaurar Padrão', 'btn-outline-warning btn-sm me-auto') +
            UI.button('btn-gcol-cancel', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-gcol-salvar', UI.icon('bi-check2-circle', 'me-1') + 'Salvar Colunas', 'btn-primary');

        let modalColunas = UI.modal('modal-grade-colunas', 'Personalizar Colunas da Grade', modalColunasBody, modalColunasFooter, 'modal-lg');

        jQuery('.conteudo-interno').html(
            header + kpiRow + workspace + modalGrade + modalItem + modalAplicar + modalCapturar + modalImport + modalTipos + modalColunas
        );
        this.bindEvents();
    }

    /**
     * Registra manipuladores de eventos com namespace .producaoGradesView.
     */
    bindEvents()
    {
        let self = this;
        jQuery(document).off('.producaoGradesView');

        // Selecionar grade na lista à esquerda
        jQuery(document).on('click.producaoGradesView', '.grade-list-card', function(e)
        {
            if (jQuery(e.target).closest('button').length) { return; }
            let id = Number(jQuery(this).attr('data-id') || 0);
            if (id > 0)
            {
                self.gradeSelecionadaId = id;
                self.carregarDetalhesGrade();
            }
        });

        jQuery(document).on('change.producaoGradesView', '#grades-filtro-tipo', function()
        {
            self.filtroTipoGrade = String(jQuery(this).val() || '');
            self.renderListaGrades();
        });

        // Abrir/fechar criador inline de Tipo de Empreendimento dentro dos modais
        jQuery(document).on('click.producaoGradesView', '.btn-toggle-novo-tipo', function()
        {
            let target = jQuery(this).attr('data-target');
            let inp = jQuery(this).attr('data-input');
            let $wrap = jQuery(target);
            $wrap.toggleClass('d-none');
            if (!$wrap.hasClass('d-none'))
            {
                jQuery(inp).val('').trigger('focus');
            }
        });

        jQuery(document).on('keydown.producaoGradesView', '.input-novo-tipo-inline', function(e)
        {
            if (e.key === 'Enter')
            {
                e.preventDefault();
                jQuery(jQuery(this).attr('data-btn')).trigger('click');
            }
        });

        jQuery(document).on('click.producaoGradesView', '.btn-criar-tipo-inline', async function()
        {
            let $inp = jQuery(jQuery(this).attr('data-input'));
            let $sel = jQuery(jQuery(this).attr('data-select'));
            let $wrap = jQuery(jQuery(this).attr('data-wrap'));
            let nome = String($inp.val() || '').trim();
            if (!nome)
            {
                AppApi.toast('Digite o nome do novo tipo de empreendimento.', 'warning');
                $inp.trigger('focus');
                return;
            }
            let criado = await self.criarNovoTipo(nome);
            if (criado)
            {
                $sel.val(criado.nome);
                $inp.val('');
                $wrap.addClass('d-none');
            }
        });

        // Modal de Gerenciamento de Tipos de Empreendimento
        jQuery(document).on('click.producaoGradesView', '#btn-grade-gerenciar-tipos', function()
        {
            jQuery('#modal-novo-tipo-nome').val('');
            self.renderListaTiposModal();
            UI.showModal('modal-tipos-empreendimento');
        });

        jQuery(document).on('keydown.producaoGradesView', '#modal-novo-tipo-nome', function(e)
        {
            if (e.key === 'Enter')
            {
                e.preventDefault();
                jQuery('#btn-modal-criar-tipo').trigger('click');
            }
        });

        jQuery(document).on('click.producaoGradesView', '#btn-modal-criar-tipo', async function()
        {
            let nome = String(jQuery('#modal-novo-tipo-nome').val() || '').trim();
            if (!nome)
            {
                AppApi.toast('Informe o nome do novo tipo de empreendimento.', 'warning');
                return;
            }
            let criado = await self.criarNovoTipo(nome);
            if (criado)
            {
                jQuery('#modal-novo-tipo-nome').val('').trigger('focus');
                self.renderListaTiposModal();
            }
        });

        jQuery(document).on('click.producaoGradesView', '.btn-excluir-tipo-item', function()
        {
            let id = Number(jQuery(this).attr('data-id') || 0);
            let nome = String(jQuery(this).attr('data-nome') || '');
            AppApi.confirm('Excluir Tipo de Empreendimento', 'Deseja remover o tipo "' + nome + '"?', async function()
            {
                try
                {
                    await AppApi.del('grades/tipo/' + id);
                    AppApi.toast('Tipo removido com sucesso.', 'success');
                    await self.recarregarTipos();
                    self.renderListaTiposModal();
                    self.renderListaGrades();
                    self.renderKpis();
                }
                catch (err) {}
            });
        });

        // Nova Grade / Editar Grade
        jQuery(document).on('click.producaoGradesView', '#btn-grade-nova, #btn-grade-nova-vazio', function()
        {
            self.abrirModalGrade(null);
        });

        jQuery(document).on('click.producaoGradesView', '.btn-grade-editar', function(e)
        {
            e.stopPropagation();
            let id = Number(jQuery(this).attr('data-id') || 0);
            let g = self.grades.find(function(x) { return Number(x.id) === id; });
            if (g) { self.abrirModalGrade(g); }
        });

        jQuery(document).on('click.producaoGradesView', '#btn-grade-salvar', function()
        {
            self.salvarGrade();
        });

        // Duplicar Grade
        jQuery(document).on('click.producaoGradesView', '.btn-grade-duplicar', async function(e)
        {
            e.stopPropagation();
            let id = Number(jQuery(this).attr('data-id') || 0);
            let g = self.grades.find(function(x) { return Number(x.id) === id; });
            if (!g) { return; }
            try
            {
                let res = await AppApi.post('grades/duplicar', { grade_id: g.id, nome: g.nome + ' (Cópia)' });
                AppApi.toast((res && res.message) ? res.message : 'Grade duplicada!', 'success');
                if (res && res.id) { self.gradeSelecionadaId = Number(res.id); }
                await self.carregarInicial();
            }
            catch (err) {}
        });

        // Excluir Grade
        jQuery(document).on('click.producaoGradesView', '.btn-grade-excluir', function(e)
        {
            e.stopPropagation();
            let id = Number(jQuery(this).attr('data-id') || 0);
            let g = self.grades.find(function(x) { return Number(x.id) === id; });
            if (!g) { return; }
            AppApi.confirm(
                'Excluir Grade',
                'Deseja excluir a grade "' + g.nome + '"? As obras que já receberam essa grade não perderão seus dados.',
                async function()
                {
                    try
                    {
                        await AppApi.del('grades/' + g.id);
                        AppApi.toast('Grade removida com sucesso.', 'success');
                        if (Number(self.gradeSelecionadaId) === Number(g.id))
                        {
                            self.gradeSelecionadaId = null;
                        }
                        await self.carregarInicial();
                    }
                    catch (err) {}
                }
            );
        });

        // Abas e busca nos itens da grade
        jQuery(document).on('click.producaoGradesView', '.btn-grade-aba', function()
        {
            self.abaAtiva = String(jQuery(this).attr('data-cat') || 'habitacao');
            self.renderDetalhesGrade();
        });

        jQuery(document).on('input.producaoGradesView', '#grade-itens-busca', function()
        {
            self.filtroBuscaItens = String(jQuery(this).val() || '').trim().toLowerCase();
            self.renderDetalhesGrade(true);
        });

        // Edição inline de qualquer campo da base da Grade (com máscara pt-BR unificada ao Lançamento)
        jQuery(document).on('focus.producaoGradesView', '.grade-inline-input[data-num-mask]', function()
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

        jQuery(document).on('blur.producaoGradesView', '.grade-inline-input[data-num-mask]', function()
        {
            let $el = jQuery(this);
            let maskType = String($el.attr('data-num-mask') || 'qty');
            let allowEmpty = $el.attr('data-allow-empty') === '1';
            let raw = String($el.val() || '').trim();
            if (allowEmpty && raw === '')
            {
                $el.val('');
                return;
            }
            let num = ProducaoGradesView.parsePtBrNumber(raw);
            let field = String($el.attr('data-field') || '');
            if (field === 'qtd_divisao') { num = Math.max(0.01, num || 1); }
            else { num = Math.max(0, num); }
            if (field === 'quantidade_revisada' && num <= 0)
            {
                $el.val('');
                return;
            }
            $el.val(self.formatMaskedValue(num, maskType, false));
        });

        jQuery(document).on('input.producaoGradesView', '.grade-inline-input', function()
        {
            let $el = jQuery(this);
            let itemId = Number($el.attr('data-id') || 0);
            let field = String($el.attr('data-field') || '');
            let orig = (self.gradeDetalhes && self.gradeDetalhes.itens || []).find(function(i) { return Number(i.id) === itemId; });
            if (!orig || !field) { return; }

            let est = self.getEstadoItemGrade(orig);
            let patch = {};
            let raw = $el.val();

            if ($el.attr('data-extra') === '1')
            {
                let colType = String($el.attr('data-col-type') || 'text');
                let nextExtras = Object.assign({}, est.dados_extras || {});
                if (colType === 'text')
                {
                    nextExtras[field] = String(raw || '');
                }
                else
                {
                    let str = String(raw || '').trim();
                    nextExtras[field] = str === '' ? '' : ProducaoGradesView.parsePtBrNumber(str);
                }
                patch.dados_extras = nextExtras;
            }
            else if (field === 'codigo' || field === 'codigo_composicao' || field === 'nome' || field === 'unidade')
            {
                patch[field] = field === 'unidade' ? String(raw || '').toUpperCase() : String(raw || '');
            }
            else if (field === 'quantidade_revisada')
            {
                let str = String(raw || '').trim();
                let v = str === '' ? null : Math.max(0, ProducaoGradesView.parsePtBrNumber(str));
                patch.quantidade_revisada = (v !== null && v > 0) ? v : null;
            }
            else if (field === 'quantidade_total' || field === 'qtd_divisao')
            {
                let oldPrev = est.qtd_divisao > 0 ? (est.quantidade_total / est.qtd_divisao) : 0;
                let realIgualPrev = Math.abs(est.qtd_por_apto_real - oldPrev) < 0.01;
                let novoQtd = field === 'quantidade_total' ? Math.max(0, ProducaoGradesView.parsePtBrNumber(raw)) : est.quantidade_total;
                let novoDiv = field === 'qtd_divisao' ? Math.max(0.01, ProducaoGradesView.parsePtBrNumber(raw) || 1) : est.qtd_divisao;
                let novoPrev = novoQtd / novoDiv;
                patch.quantidade_total = novoQtd;
                patch.qtd_divisao = novoDiv;
                if (realIgualPrev)
                {
                    patch.qtd_por_apto_real = Math.round(novoPrev * 10000) / 10000;
                    $el.closest('tr').find('.grade-inline-input[data-field="qtd_por_apto_real"]').val(self.formatQty(patch.qtd_por_apto_real));
                }
                $el.closest('tr').find('.grade-cell-prev').text(self.formatQty(novoPrev));
            }
            else if (field === 'qtd_por_apto_real' || field === 'valor_orcado')
            {
                patch[field] = Math.max(0, ProducaoGradesView.parsePtBrNumber(raw));
            }

            self.registrarAlteracaoGrade(orig, patch);
            $el.closest('tr').addClass('lanc-row-dirty');
            self.atualizarBarraSalvarGrade();
        });

        // Navegação estilo Excel com Enter na grade editável
        jQuery(document).on('keydown.producaoGradesView', '.grade-inline-input', function(e)
        {
            if (e.key !== 'Enter') { return; }
            e.preventDefault();
            let nav = jQuery(this).attr('data-col-nav') || '';
            let $all = jQuery('.grade-inline-input[data-col-nav="' + nav + '"]');
            let idx = $all.index(this);
            if (idx >= 0 && idx + 1 < $all.length)
            {
                $all.eq(idx + 1).trigger('focus').trigger('select');
            }
        });

        // Salvar todas as edições inline feitas na Grade em lote
        jQuery(document).on('click.producaoGradesView', '#btn-grade-salvar-inline', function()
        {
            self.salvarAlteracoesGradeInline();
        });

        // Descartar edições inline não salvas
        jQuery(document).on('click.producaoGradesView', '#btn-grade-descartar-inline', function()
        {
            self.alteracoesGrade = {};
            self.renderDetalhesGrade();
            AppApi.toast('Alterações não salvas descartadas.', 'info');
        });

        // Personalizar Colunas da Grade (Renomear, Reordenar, Ocultar, Criar)
        jQuery(document).on('click.producaoGradesView', '#btn-grade-config-colunas', function()
        {
            if (!self.gradeDetalhes) { return; }
            self.abrirModalColunas();
        });

        jQuery(document).on('click.producaoGradesView', '.btn-gcol-aba', function()
        {
            self.colunasModalCat = String(jQuery(this).attr('data-cat') || 'habitacao');
            jQuery('.btn-gcol-aba').removeClass('is-active');
            jQuery(this).addClass('is-active');
            self.renderListaColunasModal();
        });

        jQuery(document).on('change.producaoGradesView', '.gcol-check-visible', function()
        {
            let idx = Number(jQuery(this).attr('data-idx'));
            let list = self.colunasDraft && self.colunasDraft[self.colunasModalCat];
            if (list && list[idx] && !list[idx].required)
            {
                list[idx].visible = jQuery(this).is(':checked');
            }
        });

        jQuery(document).on('input.producaoGradesView', '.gcol-input-label', function()
        {
            let idx = Number(jQuery(this).attr('data-idx'));
            let list = self.colunasDraft && self.colunasDraft[self.colunasModalCat];
            if (list && list[idx])
            {
                list[idx].label = String(jQuery(this).val() || '');
            }
        });

        jQuery(document).on('click.producaoGradesView', '.btn-gcol-up', function()
        {
            let idx = Number(jQuery(this).attr('data-idx'));
            let list = self.colunasDraft && self.colunasDraft[self.colunasModalCat];
            if (list && idx > 0 && idx < list.length)
            {
                let tmp = list[idx - 1];
                list[idx - 1] = list[idx];
                list[idx] = tmp;
                self.renderListaColunasModal();
            }
        });

        jQuery(document).on('click.producaoGradesView', '.btn-gcol-down', function()
        {
            let idx = Number(jQuery(this).attr('data-idx'));
            let list = self.colunasDraft && self.colunasDraft[self.colunasModalCat];
            if (list && idx >= 0 && idx < list.length - 1)
            {
                let tmp = list[idx + 1];
                list[idx + 1] = list[idx];
                list[idx] = tmp;
                self.renderListaColunasModal();
            }
        });

        jQuery(document).on('click.producaoGradesView', '.btn-gcol-del', function()
        {
            let idx = Number(jQuery(this).attr('data-idx'));
            let list = self.colunasDraft && self.colunasDraft[self.colunasModalCat];
            if (list && list[idx] && !list[idx].system)
            {
                list.splice(idx, 1);
                self.renderListaColunasModal();
            }
        });

        jQuery(document).on('keydown.producaoGradesView', '#gcol-nova-label', function(e)
        {
            if (e.key === 'Enter')
            {
                e.preventDefault();
                jQuery('#btn-gcol-adicionar').trigger('click');
            }
        });

        jQuery(document).on('click.producaoGradesView', '#btn-gcol-adicionar', function()
        {
            let label = String(jQuery('#gcol-nova-label').val() || '').trim();
            let tipo = String(jQuery('#gcol-nova-tipo').val() || 'text');
            if (!label)
            {
                AppApi.toast('Informe o título da nova coluna.', 'warning');
                jQuery('#gcol-nova-label').trigger('focus');
                return;
            }
            let slug = label.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').substring(0, 24) || 'col';
            let key = 'extra_' + slug + '_' + String(Date.now()).slice(-4);
            let list = self.colunasDraft && self.colunasDraft[self.colunasModalCat];
            if (list)
            {
                list.push({
                    key: key,
                    label: label.toUpperCase(),
                    type: tipo,
                    system: false,
                    visible: true,
                    required: false
                });
                jQuery('#gcol-nova-label').val('').trigger('focus');
                self.renderListaColunasModal();
            }
        });

        jQuery(document).on('click.producaoGradesView', '#btn-gcol-restaurar', function()
        {
            if (!self.colunasDraft) { return; }
            self.colunasDraft[self.colunasModalCat] = ProducaoGradesView.getDefaultColunas(self.colunasModalCat);
            self.renderListaColunasModal();
            AppApi.toast('Colunas padrão restauradas para ' + (self.colunasModalCat === 'infra' ? 'Infra' : 'Habitação') + '. Clique em Salvar Colunas para aplicar.', 'info');
        });

        jQuery(document).on('click.producaoGradesView', '#btn-gcol-salvar', async function()
        {
            await self.salvarColunasGrade();
        });

        // Adicionar / Editar / Excluir item da Grade
        jQuery(document).on('click.producaoGradesView', '.btn-grade-add-item', function()
        {
            let parentId = Number(jQuery(this).attr('data-parent-id') || 0) || null;
            let cat = String(jQuery(this).attr('data-cat') || (self.abaAtiva === 'infra' ? 'infra' : 'habitacao'));
            self.abrirModalItem({ parentId: parentId, categoria: cat });
        });

        jQuery(document).on('click.producaoGradesView', '.btn-grade-edit-item', function()
        {
            let id = Number(jQuery(this).attr('data-id') || 0);
            let item = (self.gradeDetalhes && self.gradeDetalhes.itens || []).find(function(i) { return Number(i.id) === id; });
            if (item) { self.abrirModalItem({ item: item }); }
        });

        jQuery(document).on('click.producaoGradesView', '.btn-grade-del-item', function()
        {
            let id = Number(jQuery(this).attr('data-id') || 0);
            let item = (self.gradeDetalhes && self.gradeDetalhes.itens || []).find(function(i) { return Number(i.id) === id; });
            if (!item) { return; }
            AppApi.confirm(
                'Remover Item da Grade',
                'Deseja remover "' + item.nome + '"' + (item.is_parent ? ' e todos os seus subitens?' : '?'),
                async function()
                {
                    try
                    {
                        await AppApi.del('grades/item/' + item.id);
                        AppApi.toast('Item removido da grade.', 'success');
                        await self.carregarInicial();
                    }
                    catch (err) {}
                }
            );
        });

        // Sincroniza Qtd/Apto Real automaticamente ao digitar Quant. Total / Divisão
        jQuery(document).on('input.producaoGradesView', '#gitem-qtd-total, #gitem-divisao', function()
        {
            let qtd = Number(jQuery('#gitem-qtd-total').val() || 0);
            let div = Math.max(0.01, Number(jQuery('#gitem-divisao').val() || 1));
            jQuery('#gitem-real').val((qtd / div).toFixed(2));
        });

        jQuery(document).on('click.producaoGradesView', '#btn-gitem-salvar', function()
        {
            self.salvarItemGrade();
        });

        // Aplicar Grade em Obra
        jQuery(document).on('click.producaoGradesView', '.btn-grade-aplicar-obra', function(e)
        {
            e.stopPropagation();
            let id = Number(jQuery(this).attr('data-id') || self.gradeSelecionadaId || 0);
            let g = self.grades.find(function(x) { return Number(x.id) === id; });
            if (!g) { return; }
            self.abrirModalAplicar(g);
        });

        jQuery(document).on('click.producaoGradesView', '#btn-aplicar-confirmar', async function()
        {
            let gradeId = Number(jQuery('#aplicar-grade-id').val() || 0);
            let obraId = Number(jQuery('#aplicar-obra-id').val() || 0);
            let modo = String(jQuery('#aplicar-modo').val() || 'substituir');
            if (!gradeId || !obraId)
            {
                AppApi.toast('Selecione a obra de destino.', 'warning');
                return;
            }
            try
            {
                let res = await AppApi.post('grades/aplicar_obra', { grade_id: gradeId, obra_id: obraId, modo: modo });
                UI.hideModal('modal-grade-aplicar');
                ProducaoView.ultimaObraId = obraId;
                AppApi.toast((res && res.message) ? res.message : 'Grade aplicada à obra com sucesso!', 'success');
                await self.carregarInicial();
            }
            catch (err) {}
        });

        // Capturar Grade de uma Obra existente
        jQuery(document).on('click.producaoGradesView', '#btn-grade-capturar-obra', function()
        {
            self.abrirModalCapturar();
        });

        jQuery(document).on('change.producaoGradesView', '#capturar-obra-id', function()
        {
            let oid = Number(jQuery(this).val() || 0);
            let obra = self.obras.find(function(o) { return Number(o.id) === oid; });
            if (obra && !jQuery('#capturar-nome').val().trim())
            {
                jQuery('#capturar-nome').val('Grade Padrão — ' + obra.nome);
            }
        });

        jQuery(document).on('click.producaoGradesView', '#btn-capturar-confirmar', async function()
        {
            let obraId = Number(jQuery('#capturar-obra-id').val() || 0);
            let nome = String(jQuery('#capturar-nome').val() || '').trim();
            if (!obraId || !nome)
            {
                AppApi.toast('Selecione a obra e informe o nome da nova grade.', 'warning');
                return;
            }
            try
            {
                let res = await AppApi.post('grades/capturar_obra', {
                    obra_id: obraId,
                    nome: nome,
                    tipo_empreendimento: String(jQuery('#capturar-tipo').val() || 'Personalizado'),
                    descricao: String(jQuery('#capturar-desc').val() || '').trim()
                });
                UI.hideModal('modal-grade-capturar');
                AppApi.toast((res && res.message) ? res.message : 'Grade criada a partir da obra!', 'success');
                if (res && res.id) { self.gradeSelecionadaId = Number(res.id); }
                await self.carregarInicial();
            }
            catch (err) {}
        });

        // Importar Planilha Excel/CSV para a Grade
        jQuery(document).on('click.producaoGradesView', '#btn-grade-importar-planilha', function()
        {
            if (!self.gradeDetalhes) { return; }
            self.importPreview = null;
            jQuery('#gimport-grade-id').val(String(self.gradeDetalhes.id));
            jQuery('#gimport-grade-nome').text(self.gradeDetalhes.nome);
            jQuery('#gimport-arquivo').val('');
            jQuery('#btn-gimport-confirmar').prop('disabled', true);
            jQuery('#gimport-preview-box').html(
                UI.div('text-center text-muted small py-3', 'Selecione um arquivo .xlsx, .xls ou .csv para pré-visualizar os itens da grade.')
            );
            UI.showModal('modal-grade-importar');
        });

        jQuery(document).on('click.producaoGradesView', '#btn-gimport-modelo', async function()
        {
            await ProducaoImportService.downloadTemplate();
        });

        jQuery(document).on('change.producaoGradesView', '#gimport-arquivo, #gimport-cat-padrao', async function()
        {
            let input = document.getElementById('gimport-arquivo');
            let file = (input && input.files && input.files.length) ? input.files[0] : null;
            if (!file) { return; }
            try
            {
                let parsed = await ProducaoImportService.parseFile(file, {
                    categoriaPadrao: jQuery('#gimport-cat-padrao').val() || 'habitacao'
                });
                self.importPreview = parsed;
                let res = parsed.resumo;
                jQuery('#gimport-preview-box').html(
                    UI.div('alert alert-success py-2 px-3 small mb-0',
                        UI.icon('bi-check-circle-fill', 'me-1') +
                        UI.strong(parsed.itens.length + ' item(ns) detectado(s)') +
                        ' (' + res.frentes + ' frente(s) · ' + res.folhas + ' tarefa(s) · Orçado: ' + AppApi.formatMoeda(res.orcado) + '). Pronto para importar nesta Grade.'
                    )
                );
                jQuery('#btn-gimport-confirmar').prop('disabled', false);
            }
            catch (err)
            {
                self.importPreview = null;
                jQuery('#btn-gimport-confirmar').prop('disabled', true);
                jQuery('#gimport-preview-box').html(
                    UI.div('alert alert-danger py-2 px-3 small mb-0', AppApi.esc(err && err.message ? err.message : 'Erro ao ler planilha.'))
                );
            }
        });

        jQuery(document).on('click.producaoGradesView', '#btn-gimport-confirmar', async function()
        {
            if (!self.importPreview || !self.importPreview.itens.length) { return; }
            let gradeId = Number(jQuery('#gimport-grade-id').val() || 0);
            try
            {
                let res = await AppApi.post('grades/importar', {
                    grade_id: gradeId,
                    modo: String(jQuery('#gimport-modo').val() || 'substituir'),
                    itens: self.importPreview.itens
                });
                UI.hideModal('modal-grade-importar');
                AppApi.toast((res && res.message) ? res.message : 'Planilha importada na grade!', 'success');
                await self.carregarInicial();
            }
            catch (err) {}
        });
    }

    async carregarInicial()
    {
        let r = UI.getRenderer();
        try
        {
            let [grades, obras, tipos] = await Promise.all([
                AppApi.get('grades'),
                AppApi.get('obras'),
                AppApi.get('grades/tipos')
            ]);
            this.grades = Array.isArray(grades) ? grades : [];
            this.obras = Array.isArray(obras) ? obras : [];
            this.tiposEmpreendimento = Array.isArray(tipos) ? tipos : [];

            this.popularSelectsTipos();

            if (!this.gradeSelecionadaId || !this.grades.some(function(g) { return Number(g.id) === Number(this.gradeSelecionadaId); }.bind(this)))
            {
                this.gradeSelecionadaId = this.grades.length ? Number(this.grades[0].id) : null;
            }

            this.renderKpis();
            this.renderListaGrades();
            await this.carregarDetalhesGrade();
        }
        catch (err)
        {
            jQuery('#grades-lista-container').html(r.emptyState('bi-exclamation-triangle', 'Falha ao carregar grades'));
        }
    }

    async carregarDetalhesGrade()
    {
        let r = UI.getRenderer();
        if (!this.gradeSelecionadaId)
        {
            this.gradeDetalhes = null;
            jQuery('#grades-detalhe-container').html(
                r.card(UI.icon('bi-table', 'me-1') + 'Estrutura da Grade', r.emptyState('bi-layers', 'Crie ou selecione uma grade para visualizar e editar os serviços.'))
            );
            return;
        }
        try
        {
            this.gradeDetalhes = await AppApi.get('grades/' + this.gradeSelecionadaId);
            this.alteracoesGrade = {};
            this.renderListaGrades();
            this.renderKpis();
            this.renderDetalhesGrade();
        }
        catch (err)
        {
            jQuery('#grades-detalhe-container').html(r.emptyState('bi-exclamation-triangle', 'Falha ao carregar itens da grade'));
        }
    }

    renderKpis()
    {
        let r = UI.getRenderer();
        let tiposSet = {};
        let obrasVincTotal = 0;
        this.grades.forEach(function(g)
        {
            if (g.tipo_empreendimento) { tiposSet[g.tipo_empreendimento] = true; }
            obrasVincTotal += Array.isArray(g.obras_vinculadas) ? g.obras_vinculadas.length : 0;
        });

        let gAtual = this.grades.find(function(g) { return Number(g.id) === Number(this.gradeSelecionadaId); }.bind(this)) || null;

        let totalTipos = (this.tiposEmpreendimento && this.tiposEmpreendimento.length)
            ? this.tiposEmpreendimento.length
            : Object.keys(tiposSet).length;

        let html =
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Grades Cadastradas',
                value: String(this.grades.length),
                icon: 'bi-table',
                tone: 'navy',
                subtitle: 'Modelos reutilizáveis de serviços'
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Tipos de Empreendimento',
                value: String(totalTipos),
                icon: 'bi-buildings',
                tone: 'info',
                subtitle: Object.keys(tiposSet).length + ' tipo(s) em uso nas grades'
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Obras Vinculadas',
                value: obrasVincTotal + ' / ' + this.obras.length,
                icon: 'bi-link-45deg',
                tone: 'primary',
                subtitle: 'Obras utilizando grades cadastradas'
            })) +
            UI.div('col-6 col-xl-3', r.kpiCard({
                label: 'Grade Selecionada',
                value: gAtual ? (String(gAtual.total_folhas || 0) + ' tarefas') : '—',
                icon: 'bi-list-check',
                tone: 'warning',
                subtitle: gAtual ? ('Hab: ' + (gAtual.total_hab || 0) + ' · Infra: ' + (gAtual.total_inf || 0) + ' · ' + AppApi.formatMoeda(gAtual.orcado_total || 0)) : 'Selecione uma grade'
            }));

        jQuery('#grades-kpis').html(html);
    }

    renderListaGrades()
    {
        let r = UI.getRenderer();
        let self = this;

        let tiposOpts = [{ value: '', text: 'Todos os tipos', selected: this.filtroTipoGrade === '' }];
        this.getTiposEmpreendimento().forEach(function(t)
        {
            tiposOpts.push({ value: t.value, text: t.text, selected: self.filtroTipoGrade === t.value });
        });

        let filtradas = this.grades.filter(function(g)
        {
            return !self.filtroTipoGrade || g.tipo_empreendimento === self.filtroTipoGrade;
        });

        let cardsHtml = !filtradas.length
            ? r.emptyState('bi-table', 'Nenhuma grade encontrada', '', UI.button('btn-grade-nova-vazio', '+ Nova Grade', 'btn-primary btn-sm'))
            : filtradas.map(function(g)
            {
                let ativa = Number(self.gradeSelecionadaId) === Number(g.id);
                let blocosBadges = (g.blocos_padrao || ['BL 1']).map(function(b)
                {
                    return UI.span('badge bg-light text-dark border', AppApi.esc(b));
                }).join(' ');
                let qtdObras = Array.isArray(g.obras_vinculadas) ? g.obras_vinculadas.length : 0;

                let actions = UI.div('d-flex align-items-center justify-content-between gap-1 mt-2 pt-2 border-top',
                    UI.button('', UI.icon('bi-send-check', 'me-1') + 'Aplicar em Obra', 'btn-outline-success btn-sm btn-grade-aplicar-obra', { 'data-id': String(g.id) }) +
                    UI.div('d-flex align-items-center gap-1',
                        UI.button('', UI.icon('bi-copy'), 'btn-outline-secondary btn-sm btn-grade-duplicar', { 'data-id': String(g.id), title: 'Duplicar grade' }) +
                        UI.button('', UI.icon('bi-pencil'), 'btn-outline-secondary btn-sm btn-grade-editar', { 'data-id': String(g.id), title: 'Editar grade' }) +
                        UI.button('', UI.icon('bi-trash'), 'btn-outline-danger btn-sm btn-grade-excluir', { 'data-id': String(g.id), title: 'Excluir grade' })
                    )
                );

                return UI.div(
                    'producao-frente-row grade-list-card mb-2' + (ativa ? ' is-active' : ''),
                    UI.div('d-flex align-items-start justify-content-between gap-2 mb-1',
                        UI.strong(AppApi.esc(g.nome), 'small text-dark') +
                        r.statusBadge(AppApi.esc(g.tipo_empreendimento), 'info', 'producao-count-pill')
                    ) +
                    (g.descricao ? UI.small(AppApi.esc(g.descricao), 'text-muted d-block mb-1') : '') +
                    UI.div('d-flex align-items-center flex-wrap gap-1 small text-muted mb-1',
                        r.statusBadge((g.total_folhas || 0) + ' tarefas', 'secondary', 'producao-count-pill') +
                        r.statusBadge(qtdObras + ' obra(s)', qtdObras > 0 ? 'primary' : 'secondary', 'producao-count-pill') +
                        blocosBadges
                    ) +
                    actions,
                    { 'data-id': String(g.id) }
                );
            }).join('');

        let filtroSelect = r.nativeSelect('grades-filtro-tipo', '', tiposOpts, false, 'form-select-sm mb-2');
        jQuery('#grades-lista-container').html(
            r.card(
                UI.icon('bi-collection', 'me-1') + 'Grades por Tipo (' + filtradas.length + ')',
                filtroSelect + cardsHtml,
                '',
                'h-100'
            )
        );
    }

    /**
     * Retorna o estado atual (original + edição inline) de um item da Grade.
     */
    getEstadoItemGrade(it)
    {
        let alt = this.alteracoesGrade[String(it.id)] || null;
        let qtdTotal = (alt && alt.quantidade_total !== undefined) ? Number(alt.quantidade_total) : Number(it.quantidade_total || 0);
        let qtdRev = (alt && alt.quantidade_revisada !== undefined)
            ? alt.quantidade_revisada
            : ((it.quantidade_revisada !== null && it.quantidade_revisada !== undefined && Number(it.quantidade_revisada) > 0) ? Number(it.quantidade_revisada) : null);
        let qtdDiv = (alt && alt.qtd_divisao !== undefined) ? Math.max(0.0001, Number(alt.qtd_divisao)) : Math.max(0.0001, Number(it.qtd_divisao || 1));
        let prev = qtdTotal / qtdDiv;
        let real = (alt && alt.qtd_por_apto_real !== undefined) ? Number(alt.qtd_por_apto_real) : Number(it.qtd_por_apto_real !== undefined && it.qtd_por_apto_real !== null ? it.qtd_por_apto_real : prev);

        let extrasOrig = (it.dados_extras && typeof it.dados_extras === 'object') ? it.dados_extras : {};
        let extrasAlt = (alt && alt.dados_extras && typeof alt.dados_extras === 'object') ? alt.dados_extras : null;

        return {
            id: Number(it.id),
            codigo: (alt && alt.codigo !== undefined) ? alt.codigo : (it.codigo || ''),
            codigo_composicao: (alt && alt.codigo_composicao !== undefined) ? alt.codigo_composicao : (it.codigo_composicao || ''),
            nome: (alt && alt.nome !== undefined) ? alt.nome : (it.nome || ''),
            unidade: (alt && alt.unidade !== undefined) ? alt.unidade : (it.unidade || ''),
            quantidade_total: qtdTotal,
            quantidade_revisada: qtdRev,
            qtd_divisao: qtdDiv,
            qtd_por_apto_prev: prev,
            qtd_por_apto_real: real,
            valor_orcado: (alt && alt.valor_orcado !== undefined) ? Number(alt.valor_orcado) : Number(it.valor_orcado || 0),
            dados_extras: Object.assign({}, extrasOrig, extrasAlt || {})
        };
    }

    registrarAlteracaoGrade(it, patch)
    {
        let key = String(it.id);
        let base = this.alteracoesGrade[key] || this.getEstadoItemGrade(it);
        this.alteracoesGrade[key] = Object.assign({}, base, patch);
    }

    atualizarBarraSalvarGrade()
    {
        let qtd = Object.keys(this.alteracoesGrade).length;
        let $bar = jQuery('#grade-inline-save-bar');
        $bar.toggleClass('d-none', qtd === 0);
        jQuery('#grade-inline-dirty-label').text(qtd + ' item(ns) editado(s) aguardando gravação');
    }

    async salvarAlteracoesGradeInline()
    {
        let keys = Object.keys(this.alteracoesGrade);
        if (!keys.length || !this.gradeDetalhes)
        {
            return;
        }
        let itens = keys.map(function(k) { return this.alteracoesGrade[k]; }.bind(this));
        try
        {
            let res = await AppApi.post('grades/itens_lote', {
                grade_id: Number(this.gradeDetalhes.id),
                itens: itens
            });
            this.alteracoesGrade = {};
            AppApi.toast((res && res.message) ? res.message : 'Alterações da grade salvas!', 'success');
            await this.carregarInicial();
        }
        catch (err) {}
    }

    renderDetalhesGrade(apenasTabela = false)
    {
        let r = UI.getRenderer();
        let g = this.gradeDetalhes;
        if (!g) { return; }

        let self = this;
        let todos = Array.isArray(g.itens) ? g.itens : [];
        let escopo = todos.filter(function(it)
        {
            return self.abaAtiva === 'todas' || it.categoria === self.abaAtiva;
        });

        let byId = {};
        escopo.forEach(function(it) { byId[String(it.id)] = it; });

        let folhaOk = {};
        escopo.forEach(function(it)
        {
            if (it.is_parent) { return; }
            if (self.filtroBuscaItens)
            {
                let hay = ((it.codigo || '') + ' ' + (it.codigo_composicao || '') + ' ' + (it.nome || '')).toLowerCase();
                if (hay.indexOf(self.filtroBuscaItens) === -1) { return; }
            }
            folhaOk[String(it.id)] = true;
        });

        let grpOk = {};
        Object.keys(folhaOk).forEach(function(id)
        {
            let cur = byId[id];
            let guard = 0;
            while (cur && cur.parent_id && guard < 20)
            {
                grpOk[String(cur.parent_id)] = true;
                cur = byId[String(cur.parent_id)];
                guard++;
            }
        });

        let visiveis = escopo.filter(function(it)
        {
            if (it.is_parent) { return self.filtroBuscaItens ? !!grpOk[String(it.id)] : true; }
            return !!folhaOk[String(it.id)];
        });

        let makeInput = function(itId, field, value, maskType = null, extraCls = '', nav = '', extraAttrs = {})
        {
            let attrs = Object.assign({
                type: 'text',
                class: 'lanc-sheet-input grade-inline-input ' + extraCls,
                'data-id': String(itId),
                'data-field': field,
                'data-col-nav': nav || field,
                value: value
            }, extraAttrs);
            if (maskType)
            {
                attrs.inputmode = 'decimal';
                attrs['data-num-mask'] = maskType;
            }
            return UI.element('input', attrs);
        };

        // Construtor dinâmico de tabela editável inline (mesma máscara pt-BR e cabeçalhos do Lançamento de Produção)
        let buildDynamicTable = function(catKey, lista)
        {
            let cols = self.getColunasAtuais(catKey).filter(function(c) { return c.visible !== false; });
            let totalCols = cols.length + 1;
            let navPrefix = catKey === 'infra' ? 'inf_' : 'hab_';

            let idxPrev = cols.findIndex(function(c) { return c.key === 'qtd_por_apto_prev'; });
            let idxReal = cols.findIndex(function(c) { return c.key === 'qtd_por_apto_real'; });
            let groupPrevReal = (catKey === 'habitacao' && idxPrev >= 0 && idxReal === idxPrev + 1);

            let colAlignClass = function(col)
            {
                if (col.key === 'codigo' || col.key === 'codigo_composicao' || col.key === 'unidade') { return 'text-center'; }
                if (col.key === 'nome' || (!col.system && col.type === 'text')) { return 'text-start'; }
                if (col.key === 'valor_orcado' || col.type === 'currency') { return 'text-end lanc-th-fin'; }
                return 'text-end';
            };

            let theadHtml = '';
            if (groupPrevReal)
            {
                let row1 = '';
                for (let i = 0; i < cols.length; i++)
                {
                    let c = cols[i];
                    if (i === idxPrev)
                    {
                        row1 += UI.th('QUANTIDADE POR APTO', 'text-center lanc-th-group', { colspan: '2' });
                        i++; // pula idxReal
                    }
                    else
                    {
                        row1 += UI.th(AppApi.esc(c.label), colAlignClass(c), { rowspan: '2' });
                    }
                }
                row1 += UI.th('AÇÕES', 'text-end', { rowspan: '2' });
                let row2 =
                    UI.th(AppApi.esc(cols[idxPrev].label), 'text-end lanc-th-sub') +
                    UI.th(AppApi.esc(cols[idxReal].label), 'text-end lanc-th-sub');
                theadHtml = UI.thead(UI.tr(row1) + UI.tr(row2));
            }
            else
            {
                let headerCells = cols.map(function(c)
                {
                    return UI.th(AppApi.esc(c.label), colAlignClass(c));
                }).join('') + UI.th('AÇÕES', 'text-end');
                theadHtml = UI.thead(UI.tr(headerCells));
            }

            let idxCod = cols.findIndex(function(c) { return c.key === 'codigo'; });
            let idxNome = cols.findIndex(function(c) { return c.key === 'nome'; });

            let rows = !lista.length
                ? UI.tr(UI.td(UI.div('text-center text-muted py-4', 'Nenhum item cadastrado em ' + (catKey === 'infra' ? 'Infra.' : 'Habitação.')), '', { colspan: String(totalCols) }))
                : lista.map(function(it)
                {
                    let est = self.getEstadoItemGrade(it);
                    let isDirty = !!self.alteracoesGrade[String(it.id)];
                    let actions = r.tableActions(
                        UI.button('', UI.icon('bi-plus-lg'), 'btn-outline-primary btn-sm btn-grade-add-item', { 'data-parent-id': String(it.id), 'data-cat': it.categoria, title: 'Adicionar subitem' }) +
                        UI.button('', UI.icon('bi-trash'), 'btn-outline-danger btn-sm btn-grade-del-item', { 'data-id': String(it.id), title: 'Excluir item' })
                    );

                    if (it.is_parent)
                    {
                        let grpCls = it.nivel === 0 ? 'lanc-sheet-group-0' : (it.nivel === 1 ? 'lanc-sheet-group-1' : 'lanc-sheet-group-2');
                        let cells = '';
                        if (idxCod >= 0 && idxNome > idxCod)
                        {
                            for (let i = 0; i < idxCod; i++)
                            {
                                cells += UI.td('');
                            }
                            cells += UI.td(makeInput(it.id, 'codigo', est.codigo, null, 'lanc-sheet-input-text fw-bold', navPrefix + 'codigo'), 'lanc-col-item');
                            for (let i = idxCod + 1; i < idxNome; i++)
                            {
                                cells += UI.td('', cols[i].key === 'codigo_composicao' ? 'lanc-col-comp' : '');
                            }
                            let spanRest = cols.length - idxNome;
                            cells += UI.td(
                                makeInput(it.id, 'nome', est.nome, null, 'lanc-sheet-input-text fw-bold text-uppercase', navPrefix + 'nome'),
                                '',
                                spanRest > 1 ? { colspan: String(spanRest) } : {}
                            );
                        }
                        else
                        {
                            cells = cols.map(function(c)
                            {
                                if (c.key === 'codigo')
                                {
                                    return UI.td(makeInput(it.id, 'codigo', est.codigo, null, 'lanc-sheet-input-text fw-bold', navPrefix + 'codigo'), 'lanc-col-item');
                                }
                                if (c.key === 'nome')
                                {
                                    return UI.td(makeInput(it.id, 'nome', est.nome, null, 'lanc-sheet-input-text fw-bold text-uppercase', navPrefix + 'nome'), 'lanc-col-desc');
                                }
                                return UI.td('');
                            }).join('');
                        }
                        return UI.tr(cells + UI.td(actions, 'text-end'), grpCls + (isDirty ? ' lanc-row-dirty' : ''));
                    }

                    let cells = cols.map(function(col)
                    {
                        let k = col.key;
                        if (k === 'codigo')
                        {
                            return UI.td(makeInput(it.id, 'codigo', est.codigo, null, 'lanc-sheet-input-text', navPrefix + 'codigo'), 'lanc-col-item');
                        }
                        if (k === 'codigo_composicao')
                        {
                            return UI.td(makeInput(it.id, 'codigo_composicao', est.codigo_composicao, null, 'text-center', navPrefix + 'comp'), 'lanc-col-comp');
                        }
                        if (k === 'nome')
                        {
                            return UI.td(makeInput(it.id, 'nome', est.nome, null, 'lanc-sheet-input-text', navPrefix + 'nome'), 'lanc-col-desc');
                        }
                        if (k === 'unidade')
                        {
                            return UI.td(makeInput(it.id, 'unidade', est.unidade, null, 'text-center', navPrefix + 'und'), 'lanc-col-und');
                        }
                        if (k === 'quantidade_total')
                        {
                            return UI.td(makeInput(it.id, 'quantidade_total', self.formatQty(est.quantidade_total), 'qty', '', navPrefix + 'qtd'), 'lanc-col-num');
                        }
                        if (k === 'quantidade_revisada')
                        {
                            let valRev = est.quantidade_revisada !== null ? self.formatQty(est.quantidade_revisada) : '';
                            return UI.td(makeInput(it.id, 'quantidade_revisada', valRev, 'qty', '', navPrefix + 'qtd_rev', { placeholder: '—', 'data-allow-empty': '1' }), 'lanc-col-num');
                        }
                        if (k === 'qtd_por_apto_prev')
                        {
                            return UI.td(UI.span('grade-cell-prev producao-tabular text-muted', self.formatQty(est.qtd_por_apto_prev)), 'lanc-col-num text-end');
                        }
                        if (k === 'qtd_por_apto_real')
                        {
                            return UI.td(makeInput(it.id, 'qtd_por_apto_real', self.formatQty(est.qtd_por_apto_real), 'qty', 'fw-semibold', navPrefix + 'real'), 'lanc-col-num');
                        }
                        if (k === 'qtd_divisao')
                        {
                            return UI.td(makeInput(it.id, 'qtd_divisao', self.formatQty(est.qtd_divisao), 'qty', '', navPrefix + 'div'), 'lanc-col-num');
                        }
                        if (k === 'valor_orcado')
                        {
                            return UI.td(makeInput(it.id, 'valor_orcado', AppApi.formatMoeda(est.valor_orcado), 'currency', 'fw-semibold', navPrefix + 'orc'), 'lanc-col-fin');
                        }

                        // Coluna personalizada criada pelo usuário (salva em dados_extras)
                        let rawVal = (est.dados_extras && est.dados_extras[k] !== undefined && est.dados_extras[k] !== null) ? est.dados_extras[k] : '';
                        let isNum = col.type === 'number' || col.type === 'currency' || col.type === 'percent';
                        let maskT = col.type === 'currency' ? 'currency' : (col.type === 'percent' ? 'percent' : (col.type === 'number' ? 'qty' : null));
                        let dispVal = isNum
                            ? self.formatMaskedValue(rawVal, maskT, true)
                            : String(rawVal);
                        let inpCls = isNum ? '' : 'lanc-sheet-input-text';
                        let tdCls = col.type === 'currency' ? 'lanc-col-fin' : (isNum ? 'lanc-col-num' : 'lanc-col-extra-text');
                        return UI.td(
                            makeInput(it.id, k, dispVal, maskT, inpCls, navPrefix + k, {
                                'data-extra': '1',
                                'data-col-type': col.type || 'text',
                                'data-allow-empty': '1',
                                placeholder: col.type === 'currency' ? 'R$ 0,00' : (col.type === 'percent' ? '0,00%' : (isNum ? '0,00' : '—'))
                            }),
                            tdCls
                        );
                    }).join('');

                    return UI.tr(cells + UI.td(actions, 'text-end'), 'lanc-sheet-task-row' + (isDirty ? ' lanc-row-dirty' : ''));
                }).join('');

            return UI.div(
                'lanc-sheet-scroll',
                UI.table(
                    theadHtml + UI.tbody(rows),
                    'table table-bordered table-sm align-middle lanc-sheet-table grade-sheet-table mb-0'
                )
            );
        };

        let tableHtml = '';
        if (this.abaAtiva === 'infra')
        {
            tableHtml = buildDynamicTable('infra', visiveis);
        }
        else if (this.abaAtiva === 'habitacao')
        {
            tableHtml = buildDynamicTable('habitacao', visiveis);
        }
        else
        {
            let onlyHab = visiveis.filter(function(x) { return x.categoria === 'habitacao'; });
            let onlyInf = visiveis.filter(function(x) { return x.categoria === 'infra'; });
            tableHtml =
                UI.div('mb-3',
                    UI.div('small fw-bold text-uppercase text-muted mb-1', UI.icon('bi-house-door-fill', 'me-1') + 'Base de Habitação (por Blocos / Aptos)') +
                    buildDynamicTable('habitacao', onlyHab)
                ) +
                UI.div('',
                    UI.div('small fw-bold text-uppercase text-muted mb-1', UI.icon('bi-signpost-split-fill', 'me-1') + 'Base de Infra (Quant. Inicial / Revisada)') +
                    buildDynamicTable('infra', onlyInf)
                );
        }

        if (apenasTabela && jQuery('#grade-tables-wrap').length)
        {
            jQuery('#grade-tables-wrap').html(tableHtml);
            return;
        }

        let obrasBadges = (g.obras_vinculadas && g.obras_vinculadas.length)
            ? UI.div('d-flex align-items-center flex-wrap gap-1 mb-2 small',
                UI.span('text-muted fw-semibold me-1', 'Obras vinculadas:') +
                g.obras_vinculadas.map(function(o)
                {
                    return r.statusBadge((o.base_codigo ? '[' + o.base_codigo + '] ' : '') + o.nome, 'primary', 'producao-count-pill');
                }).join(' ')
            )
            : UI.small('Clique diretamente em qualquer célula da tabela abaixo para editar a base da grade (pressione Enter para descer).', 'text-muted d-block mb-2');

        let abas = UI.div(
            'producao-scope-segmented',
            UI.element('button', { type: 'button', class: 'producao-scope-btn btn-grade-aba' + (this.abaAtiva === 'habitacao' ? ' is-active' : ''), 'data-cat': 'habitacao' }, 'Habitação') +
            UI.element('button', { type: 'button', class: 'producao-scope-btn btn-grade-aba' + (this.abaAtiva === 'infra' ? ' is-active' : ''), 'data-cat': 'infra' }, 'Infra') +
            UI.element('button', { type: 'button', class: 'producao-scope-btn btn-grade-aba' + (this.abaAtiva === 'todas' ? ' is-active' : ''), 'data-cat': 'todas' }, 'Todas')
        );

        let searchBar = UI.div(
            'input-group input-group-sm',
            UI.span('input-group-text bg-white border-end-0 text-muted', UI.icon('bi-search')) +
            UI.element('input', {
                type: 'text',
                id: 'grade-itens-busca',
                class: 'form-control border-start-0',
                placeholder: 'Buscar item...',
                value: this.filtroBuscaItens
            }),
            { style: 'max-width: 185px;' }
        );

        let toolbar = UI.div('d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2',
            UI.div('d-flex align-items-center flex-wrap gap-2', abas + searchBar) +
            UI.div('d-flex align-items-center gap-2',
                UI.button('btn-grade-config-colunas', UI.icon('bi-layout-three-columns', 'me-1') + 'Colunas', 'btn-outline-secondary btn-sm', {
                    title: 'Renomear, reordenar, ocultar ou criar novas colunas na grade'
                }) +
                UI.button('', UI.icon('bi-plus-lg', 'me-1') + 'Novo Item / Grupo', 'btn-outline-primary btn-sm btn-grade-add-item', {
                    'data-parent-id': '',
                    'data-cat': this.abaAtiva === 'infra' ? 'infra' : 'habitacao'
                })
            )
        );

        let qtdAlt = Object.keys(this.alteracoesGrade).length;
        let inlineSaveBar = UI.div(
            'alert alert-warning d-flex align-items-center justify-content-between flex-wrap gap-2 py-2 px-3 mt-2 mb-0 small' + (qtdAlt === 0 ? ' d-none' : ''),
            UI.span('fw-semibold', UI.icon('bi-pencil-fill', 'me-1') + UI.span('', qtdAlt + ' item(ns) editado(s) aguardando gravação', { id: 'grade-inline-dirty-label' })) +
            UI.div('d-flex align-items-center gap-2',
                UI.button('btn-grade-descartar-inline', 'Descartar', 'btn-outline-secondary btn-sm') +
                UI.button('btn-grade-salvar-inline', UI.icon('bi-check2-circle', 'me-1') + 'Salvar Alterações da Grade', 'btn-primary btn-sm')
            ),
            { id: 'grade-inline-save-bar' }
        );

        let headerActions =
            UI.button('btn-grade-importar-planilha', UI.icon('bi-file-earmark-arrow-up', 'me-1') + 'Importar Excel', 'btn-outline-secondary btn-sm') +
            UI.button('', UI.icon('bi-send-check', 'me-1') + 'Aplicar em Obra', 'btn-primary btn-sm btn-grade-aplicar-obra', { 'data-id': String(g.id) });

        jQuery('#grades-detalhe-container').html(
            r.card(
                UI.icon('bi-table', 'me-1') + AppApi.esc(g.nome) + ' ' + r.statusBadge(AppApi.esc(g.tipo_empreendimento), 'info', 'producao-count-pill ms-1'),
                obrasBadges + toolbar + UI.div('', tableHtml, { id: 'grade-tables-wrap' }) + inlineSaveBar,
                '',
                'h-100',
                headerActions
            )
        );
    }

    abrirModalColunas()
    {
        if (!this.gradeDetalhes) { return; }
        this.colunasModalCat = this.abaAtiva === 'infra' ? 'infra' : 'habitacao';
        this.colunasDraft = {
            habitacao: this.getColunasAtuais('habitacao').map(function(c) { return Object.assign({}, c); }),
            infra: this.getColunasAtuais('infra').map(function(c) { return Object.assign({}, c); })
        };
        jQuery('.btn-gcol-aba').removeClass('is-active');
        jQuery('.btn-gcol-aba[data-cat="' + this.colunasModalCat + '"]').addClass('is-active');
        jQuery('#gcol-nova-label').val('');
        jQuery('#gcol-nova-tipo').val('text');
        this.renderListaColunasModal();
        UI.showModal('modal-grade-colunas');
    }

    renderListaColunasModal()
    {
        let r = UI.getRenderer();
        let list = (this.colunasDraft && this.colunasDraft[this.colunasModalCat]) ? this.colunasDraft[this.colunasModalCat] : [];
        let typeLabels = {
            text: 'Texto',
            number: 'Número',
            currency: 'Moeda (R$)',
            percent: 'Percentual (%)',
            computed: 'Calculado'
        };

        let rows = list.map(function(col, idx)
        {
            let chkAttrs = {
                type: 'checkbox',
                class: 'form-check-input gcol-check-visible',
                'data-idx': String(idx)
            };
            if (col.visible !== false || col.required) { chkAttrs.checked = 'checked'; }
            if (col.required) { chkAttrs.disabled = 'disabled'; chkAttrs.title = 'Coluna obrigatória'; }

            let inpLabel = UI.element('input', {
                type: 'text',
                class: 'form-control form-control-sm gcol-input-label',
                'data-idx': String(idx),
                value: col.label || ''
            });

            let origemBadge = col.system
                ? r.statusBadge('Padrão', 'secondary', 'producao-count-pill')
                : r.statusBadge('Personalizada', 'primary', 'producao-count-pill');
            let tipoBadge = r.statusBadge(typeLabels[col.type] || 'Texto', 'info', 'producao-count-pill ms-1');

            let btnUp = UI.button('', UI.icon('bi-arrow-up'), 'btn-outline-secondary btn-sm btn-gcol-up', Object.assign({
                'data-idx': String(idx),
                title: 'Mover coluna para a esquerda'
            }, idx === 0 ? { disabled: 'disabled' } : {}));

            let btnDown = UI.button('', UI.icon('bi-arrow-down'), 'btn-outline-secondary btn-sm btn-gcol-down', Object.assign({
                'data-idx': String(idx),
                title: 'Mover coluna para a direita'
            }, idx === list.length - 1 ? { disabled: 'disabled' } : {}));

            let btnDel = !col.system
                ? UI.button('', UI.icon('bi-trash'), 'btn-outline-danger btn-sm btn-gcol-del', { 'data-idx': String(idx), title: 'Remover coluna personalizada' })
                : '';

            return UI.tr(
                UI.td(UI.element('input', chkAttrs), 'text-center', { style: 'width: 60px;' }) +
                UI.td(inpLabel) +
                UI.td(origemBadge + tipoBadge, 'text-nowrap', { style: 'width: 190px;' }) +
                UI.td(UI.div('d-inline-flex align-items-center gap-1', btnUp + btnDown + btnDel), 'text-end text-nowrap', { style: 'width: 120px;' })
            );
        }).join('');

        jQuery('#grade-colunas-lista').html(
            UI.div(
                'table-responsive border rounded-3',
                UI.table(
                    UI.thead(
                        UI.tr(
                            UI.th('Exibir', 'text-center small text-muted') +
                            UI.th('Título da Coluna (editável)', 'small text-muted') +
                            UI.th('Origem / Tipo', 'small text-muted') +
                            UI.th('Ordem', 'text-end small text-muted')
                        )
                    ) + UI.tbody(rows),
                    'table table-sm align-middle mb-0'
                )
            )
        );
    }

    async salvarColunasGrade()
    {
        if (!this.gradeDetalhes || !this.colunasDraft) { return; }

        let normalizeList = function(arr, catKey)
        {
            let defaults = ProducaoGradesView.getDefaultColunas(catKey);
            let defMap = {};
            defaults.forEach(function(d) { defMap[d.key] = d; });
            return (arr || []).map(function(c)
            {
                let def = defMap[c.key] || null;
                let lbl = String(c.label || '').trim() || (def ? def.label : c.key);
                return {
                    key: c.key,
                    label: lbl,
                    type: def ? def.type : (c.type || 'text'),
                    system: !!def,
                    visible: (def && def.required) ? true : (c.visible !== false),
                    required: !!(def && def.required)
                };
            });
        };

        let payload = {
            grade_id: Number(this.gradeDetalhes.id),
            colunas_config: {
                habitacao: normalizeList(this.colunasDraft.habitacao, 'habitacao'),
                infra: normalizeList(this.colunasDraft.infra, 'infra')
            }
        };

        try
        {
            let res = await AppApi.post('grades/colunas', payload);
            this.gradeDetalhes.colunas_config = payload.colunas_config;
            let gItem = this.grades.find(function(x) { return Number(x.id) === Number(this.gradeDetalhes.id); }.bind(this));
            if (gItem) { gItem.colunas_config = payload.colunas_config; }
            UI.hideModal('modal-grade-colunas');
            AppApi.toast((res && res.message) ? res.message : 'Colunas da grade salvas!', 'success');
            this.renderDetalhesGrade();
        }
        catch (err) {}
    }

    async recarregarTipos()
    {
        let tipos = await AppApi.get('grades/tipos');
        this.tiposEmpreendimento = Array.isArray(tipos) ? tipos : [];
        this.popularSelectsTipos();
    }

    async criarNovoTipo(nome)
    {
        try
        {
            let res = await AppApi.post('grades/tipo', { nome: nome });
            AppApi.toast((res && res.message) ? res.message : 'Tipo cadastrado!', 'success');
            await this.recarregarTipos();
            this.renderListaGrades();
            this.renderKpis();
            return (res && res.data) ? res.data : { nome: nome };
        }
        catch (err)
        {
            return null;
        }
    }

    renderListaTiposModal()
    {
        let r = UI.getRenderer();
        let self = this;
        let lista = this.tiposEmpreendimento || [];
        if (!lista.length)
        {
            jQuery('#modal-tipos-lista').html(r.emptyState('bi-tags', 'Nenhum tipo cadastrado'));
            return;
        }
        let rows = lista.map(function(t)
        {
            let emUso = self.grades.filter(function(g) { return g.tipo_empreendimento === t.nome; }).length;
            let delBtn = emUso > 0
                ? UI.small(emUso + ' grade(s)', 'text-muted')
                : UI.button('', UI.icon('bi-trash'), 'btn-outline-danger btn-sm btn-excluir-tipo-item', { 'data-id': String(t.id), 'data-nome': t.nome, title: 'Excluir tipo' });
            return UI.tr(
                UI.td(UI.strong(AppApi.esc(t.nome), 'small text-dark')) +
                UI.td(delBtn, 'text-end')
            );
        }).join('');

        jQuery('#modal-tipos-lista').html(
            UI.div('table-responsive', UI.table(UI.tbody(rows), 'table table-sm align-middle mb-0'))
        );
    }

    abrirModalGrade(grade = null)
    {
        jQuery('#modal-grade-formLabel').text(grade ? 'Editar Grade' : 'Nova Grade de Empreendimento');
        jQuery('#grade-id').val(grade ? String(grade.id) : '');
        jQuery('#grade-nome').val(grade ? grade.nome : '');
        let tipoPadrao = (this.tiposEmpreendimento && this.tiposEmpreendimento.length) ? this.tiposEmpreendimento[0].nome : 'Torre Vertical';
        this.popularSelectsTipos(grade ? grade.tipo_empreendimento : tipoPadrao, null);
        jQuery('#wrap-novo-tipo-grade').addClass('d-none');
        jQuery('#grade-blocos').val(grade && Array.isArray(grade.blocos_padrao) ? grade.blocos_padrao.join(', ') : 'BL 1');
        jQuery('#grade-descricao').val(grade ? (grade.descricao || '') : '');
        UI.showModal('modal-grade-form');
    }

    async salvarGrade()
    {
        let id = jQuery('#grade-id').val();
        let payload = {
            nome: String(jQuery('#grade-nome').val() || '').trim(),
            tipo_empreendimento: String(jQuery('#grade-tipo').val() || 'Personalizado'),
            blocos_padrao: String(jQuery('#grade-blocos').val() || 'BL 1').split(',').map(function(s) { return s.trim().toUpperCase(); }).filter(Boolean),
            descricao: String(jQuery('#grade-descricao').val() || '').trim()
        };
        if (!payload.nome)
        {
            AppApi.toast('Informe o nome da grade.', 'warning');
            return;
        }
        try
        {
            let res = id ? await AppApi.put('grades/' + id, payload) : await AppApi.post('grades', payload);
            UI.hideModal('modal-grade-form');
            AppApi.toast((res && res.message) ? res.message : 'Grade salva!', 'success');
            if (res && res.data && res.data.id) { this.gradeSelecionadaId = Number(res.data.id); }
            await this.carregarInicial();
        }
        catch (err) {}
    }

    abrirModalItem(opts = {})
    {
        if (!this.gradeDetalhes) { return; }
        let item = opts.item || null;
        let parentId = item ? (item.parent_id || '') : (opts.parentId || '');
        let parentObj = parentId ? (this.gradeDetalhes.itens || []).find(function(i) { return Number(i.id) === Number(parentId); }) : null;
        let cat = item ? item.categoria : (opts.categoria || 'habitacao');

        jQuery('#modal-grade-itemLabel').text(item ? 'Editar Item da Grade' : 'Novo Item na Grade');
        jQuery('#gitem-id').val(item ? String(item.id) : '');
        jQuery('#gitem-grade-id').val(String(this.gradeDetalhes.id));
        jQuery('#gitem-parent-id').val(parentId ? String(parentId) : '');
        jQuery('#gitem-categoria').val(cat).prop('disabled', !!parentObj || !!item);
        jQuery('#gitem-codigo').val(item ? (item.codigo || '') : '');
        jQuery('#gitem-comp').val(item ? (item.codigo_composicao || '') : '');
        jQuery('#gitem-nome').val(item ? (item.nome || '') : '');
        jQuery('#gitem-unidade').val(item ? (item.unidade || '') : '');
        jQuery('#gitem-ordem').val(item ? String(item.ordem || 0) : '0');
        jQuery('#gitem-qtd-total').val(item ? Number(item.quantidade_total || 0).toFixed(2) : '0');
        jQuery('#gitem-qtd-revisada').val(item && item.quantidade_revisada !== null && Number(item.quantidade_revisada) > 0 ? Number(item.quantidade_revisada).toFixed(2) : '');
        jQuery('#gitem-divisao').val(item ? Number(item.qtd_divisao || 1).toFixed(2) : '1.00');
        jQuery('#gitem-real').val(item ? Number(item.qtd_por_apto_real || 0).toFixed(2) : '0');
        jQuery('#gitem-orcado').val(item ? Number(item.valor_orcado || 0).toFixed(2) : '0');
        jQuery('#gitem-obs').val(item ? (item.observacoes || '') : '');

        jQuery('#gitem-contexto').text(
            'Grade: ' + this.gradeDetalhes.nome + (parentObj ? ' · Subitem de: ' + parentObj.nome : ' · Item / Grupo Raiz')
        );
        UI.showModal('modal-grade-item');
    }

    async salvarItemGrade()
    {
        let id = jQuery('#gitem-id').val();
        let payload = {
            grade_id: Number(jQuery('#gitem-grade-id').val() || this.gradeSelecionadaId),
            parent_id: jQuery('#gitem-parent-id').val() ? Number(jQuery('#gitem-parent-id').val()) : null,
            categoria: String(jQuery('#gitem-categoria').val() || 'habitacao'),
            codigo: String(jQuery('#gitem-codigo').val() || '').trim(),
            codigo_composicao: String(jQuery('#gitem-comp').val() || '').trim(),
            nome: String(jQuery('#gitem-nome').val() || '').trim(),
            unidade: String(jQuery('#gitem-unidade').val() || '').trim().toUpperCase(),
            ordem: Number(jQuery('#gitem-ordem').val() || 0),
            quantidade_total: Number(jQuery('#gitem-qtd-total').val() || 0),
            quantidade_revisada: jQuery('#gitem-qtd-revisada').val() !== '' ? Number(jQuery('#gitem-qtd-revisada').val()) : null,
            qtd_divisao: Math.max(0.01, Number(jQuery('#gitem-divisao').val() || 1)),
            qtd_por_apto_real: Number(jQuery('#gitem-real').val() || 0),
            valor_orcado: AppApi.parseMoney(jQuery('#gitem-orcado').val()),
            observacoes: String(jQuery('#gitem-obs').val() || '').trim()
        };
        if (!payload.nome)
        {
            AppApi.toast('Informe a descrição do item.', 'warning');
            return;
        }
        try
        {
            let res = id ? await AppApi.put('grades/item/' + id, payload) : await AppApi.post('grades/item', payload);
            UI.hideModal('modal-grade-item');
            AppApi.toast((res && res.message) ? res.message : 'Item salvo!', 'success');
            await this.carregarInicial();
        }
        catch (err) {}
    }

    abrirModalAplicar(grade)
    {
        let opts = [UI.element('option', { value: '' }, 'Selecione a obra...')];
        this.obras.forEach(function(o)
        {
            let label = (o.base_codigo ? '[' + o.base_codigo + '] ' : '') + o.nome;
            opts.push(UI.element('option', { value: String(o.id) }, AppApi.esc(label)));
        });
        jQuery('#aplicar-grade-id').val(String(grade.id));
        jQuery('#aplicar-grade-nome').text(grade.nome + ' (' + grade.tipo_empreendimento + ')');
        jQuery('#aplicar-obra-id').html(opts.join(''));
        jQuery('#aplicar-modo').val('substituir');
        UI.showModal('modal-grade-aplicar');
    }

    abrirModalCapturar()
    {
        let opts = [UI.element('option', { value: '' }, 'Selecione a obra de origem...')];
        this.obras.forEach(function(o)
        {
            let label = (o.base_codigo ? '[' + o.base_codigo + '] ' : '') + o.nome;
            opts.push(UI.element('option', { value: String(o.id) }, AppApi.esc(label)));
        });
        jQuery('#capturar-obra-id').html(opts.join(''));
        jQuery('#capturar-nome').val('');
        let tipoPadrao = (this.tiposEmpreendimento && this.tiposEmpreendimento.length) ? this.tiposEmpreendimento[0].nome : 'Torre Vertical';
        this.popularSelectsTipos(null, tipoPadrao);
        jQuery('#wrap-novo-tipo-capturar').addClass('d-none');
        jQuery('#capturar-desc').val('');
        UI.showModal('modal-grade-capturar');
    }
}
