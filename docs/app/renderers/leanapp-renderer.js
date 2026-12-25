/**
 * LeanAppRenderer — Renderer oficial da Identidade Visual LeanApp para o Kore Framework.
 *
 * Estende BootstrapRenderer (Kore Framework) aplicando tokens, paleta, componentes
 * e helpers reutilizáveis do LeanApp (#08283B Navy, #166534 Verde, #50C84D Lima).
 *
 * Uso no Kore Framework:
 *   UI.setRenderer(new LeanAppRenderer());
 */
class LeanAppRenderer extends BootstrapRenderer
{
    /**
     * Inicializa o renderer com a identificação oficial do LeanApp.
     */
    constructor()
    {
        super();
        this.name = 'LeanApp';
    }

    /**
     * Renderiza um card padrão LeanApp com cabeçalho limpo e borda suave.
     *
     * @param {string} title Título exibido no cabeçalho (opcional).
     * @param {string} body Conteúdo HTML interno do card.
     * @param {string} footer Rodapé opcional do card.
     * @param {string} classes Classes CSS extras para o container do card.
     * @param {string} headerActions HTML opcional de botões/ações à direita no cabeçalho.
     * @returns {string}
     */
    card(title = '', body = '', footer = '', classes = '', headerActions = '')
    {
        let headerHtml = '';
        if (title || headerActions)
        {
            let titleEl = title ? this.span('leanapp-card-title', title) : '';
            let actionsEl = headerActions ? this.div('d-flex align-items-center gap-2', headerActions) : '';
            headerHtml = this.div(
                'card-header leanapp-card-header d-flex align-items-center justify-content-between flex-wrap gap-2',
                titleEl + actionsEl
            );
        }

        let bodyHtml = this.div('card-body', body);
        let footerHtml = footer ? this.div('card-footer bg-transparent', footer) : '';

        return this.div('card leanapp-card ' + classes, headerHtml + bodyHtml + footerHtml);
    }

    /**
     * Renderiza um card de indicador (KPI) no padrão visual do LeanApp.
     *
     * @param {Object} config Configuração do KPI: { label, value, subtitle, icon, tone }.
     * @returns {string}
     */
    kpiCard(config = {})
    {
        let label = config.label || '';
        let value = config.value !== undefined ? config.value : '—';
        let subtitle = config.subtitle || '';
        let icon = config.icon || 'bi-bar-chart-line';
        let tone = config.tone || 'primary';

        let iconBox = this.div(
            'leanapp-kpi-icon leanapp-kpi-' + tone,
            this.element('i', { class: 'bi ' + icon })
        );

        let textBox = this.div(
            'flex-grow-1',
            this.div('leanapp-kpi-label', label) +
            this.div('leanapp-kpi-value', String(value)) +
            (subtitle ? this.div('leanapp-kpi-subtitle', subtitle) : '')
        );

        return this.div(
            'card leanapp-card leanapp-kpi-card h-100',
            this.div('card-body d-flex align-items-center gap-3', iconBox + textBox)
        );
    }

    /**
     * Renderiza um cabeçalho de página enxuto com título, ícone de ajuda (tooltip) opcional e ações.
     *
     * @param {string} title Título principal da tela.
     * @param {string} helpTooltip Texto curto exibido apenas em tooltip no ícone de ajuda (opcional).
     * @param {string} actionsHtml Botões de ação alinhados à direita.
     * @returns {string}
     */
    pageHeader(title = '', helpTooltip = '', actionsHtml = '')
    {
        let helpIcon = helpTooltip
            ? this.element('button', {
                type: 'button',
                class: 'leanapp-help-pill',
                title: helpTooltip,
                'data-help-text': helpTooltip,
                'aria-label': 'Ajuda da tela'
            }, '?')
            : '';

        let left = this.div(
            'd-flex align-items-center flex-wrap gap-2',
            this.h2(title, 'leanapp-page-title mb-0') + helpIcon
        );

        let right = actionsHtml
            ? this.div('d-flex align-items-center gap-2 flex-wrap no-print', actionsHtml)
            : '';

        return this.div(
            'leanapp-page-header d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3',
            left + right
        );
    }

    /**
     * Renderiza a barra de filtros horizontal em card branco no padrão final App Lean.
     *
     * @param {string} filtersHtml Controles de filtro (selects, segmentados, busca).
     * @param {string} rightHtml Ações ou metadados opcionais alinhados à direita.
     * @returns {string}
     */
    filterBar(filtersHtml = '', rightHtml = '')
    {
        let label = this.div(
            'leanapp-filter-bar-label',
            this.element('i', { class: 'bi bi-funnel' }) +
            this.span('', 'Filtros:')
        );

        let left = this.div(
            'd-flex align-items-center flex-wrap gap-2 flex-grow-1',
            label + filtersHtml
        );

        let right = rightHtml
            ? this.div('d-flex align-items-center flex-wrap gap-2', rightHtml)
            : '';

        return this.div(
            'card leanapp-card leanapp-filter-bar mb-3 no-print',
            this.div('card-body d-flex align-items-center justify-content-between flex-wrap gap-2 py-2 px-3', left + right)
        );
    }

    /**
     * Renderiza a barra de ferramentas (toolbar) padronizada acima das tabelas.
     *
     * @param {string} leftHtml Conteúdo à esquerda (filtros compactos ou título).
     * @param {string} rightHtml Botões de ação alinhados à direita.
     * @returns {string}
     */
    tableToolbar(leftHtml = '', rightHtml = '')
    {
        return this.div(
            'leanapp-table-toolbar d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2 pb-2 border-bottom no-print',
            this.div('d-flex align-items-center flex-wrap gap-2 flex-grow-1', leftHtml) +
            (rightHtml ? this.div('d-flex align-items-center flex-wrap gap-2', rightHtml) : '')
        );
    }

    /**
     * Envolve botões de ação de uma célula de tabela garantindo espaçamento e linha única.
     *
     * @param {string} buttonsHtml Botões renderizados via UI.button / UI.href.
     * @returns {string}
     */
    tableActions(buttonsHtml = '')
    {
        return this.div('leanapp-table-actions', buttonsHtml);
    }

    /**
     * Renderiza um botão padronizado LeanApp com suporte a atributos extras.
     *
     * @param {string} id ID do elemento.
     * @param {string} text Texto ou ícone + texto do botão.
     * @param {string} classes Classes Bootstrap/LeanApp (ex.: 'btn-primary').
     * @param {Object} attributes Atributos extras (ex.: { 'data-id': 1, title: 'Editar' }).
     * @returns {string}
     */
    button(id = '', text = '', classes = 'btn-primary', attributes = {})
    {
        let finalClasses = classes || 'btn-primary';
        if (!finalClasses.startsWith('btn '))
        {
            finalClasses = 'btn ' + finalClasses;
        }
        return super.button(id, text, finalClasses, attributes);
    }

    /**
     * Renderiza uma badge semântica no padrão visual LeanApp.
     *
     * @param {string} text Texto exibido na badge.
     * @param {string} tone Tom semântico: primary|success|warning|danger|info|secondary|navy.
     * @param {string} classes Classes extras.
     * @returns {string}
     */
    statusBadge(text = '', tone = 'secondary', classes = '')
    {
        return this.span(
            'badge leanapp-badge leanapp-badge-' + tone + (classes ? ' ' + classes : ''),
            text
        );
    }

    /**
     * Renderiza um select nativo enxuto (sem SmartBox) para filtros rápidos e formulários densos.
     *
     * @param {string} id ID do select.
     * @param {string} label Rótulo opcional.
     * @param {Array<Object>} options Lista de { value, text, selected }.
     * @param {boolean} required Obrigatório.
     * @param {string} classes Classes extras.
     * @returns {string}
     */
    nativeSelect(id, label = '', options = [], required = false, classes = '')
    {
        let optionsHtml = '';
        if (Array.isArray(options))
        {
            for (let i = 0; i < options.length; i++)
            {
                let opt = options[i];
                let optAttrs = { value: opt.value !== undefined ? opt.value : '' };
                if (opt.selected)
                {
                    optAttrs.selected = 'selected';
                }
                optionsHtml += this.element('option', optAttrs, opt.text || opt.label || '');
            }
        }

        let selectAttrs = {
            id: id,
            name: id,
            class: 'form-select' + (classes ? ' ' + classes : '')
        };
        if (required)
        {
            selectAttrs.required = true;
        }

        let selectEl = this.element('select', selectAttrs, optionsHtml);
        if (!label)
        {
            return selectEl;
        }

        let labelEl = this.element(
            'label',
            { for: id, class: 'form-label fw-medium' },
            label + (required ? ' *' : '')
        );
        return this.div('mb-3', labelEl + selectEl);
    }

    /**
     * Renderiza um estado vazio amigável para tabelas, listas ou seções sem dados.
     *
     * @param {string} icon Classe Bootstrap Icons (ex.: 'bi-clipboard-check').
     * @param {string} title Título principal.
     * @param {string} message Descrição curta.
     * @param {string} actionHtml Botão opcional de ação.
     * @returns {string}
     */
    emptyState(icon = 'bi-inbox', title = 'Nenhum registro encontrado', message = '', actionHtml = '')
    {
        return this.div(
            'leanapp-empty-state text-center py-4 px-3',
            this.div('leanapp-empty-icon mb-2', this.element('i', { class: 'bi ' + icon })) +
            this.h6(title, 'fw-semibold text-muted mb-2') +
            actionHtml
        );
    }

    /**
     * Renderiza uma barra de progresso estilizada LeanApp.
     *
     * @param {number} percent Percentual de 0 a 100.
     * @param {string} tone Tom da barra (success, warning, danger, primary).
     * @param {string} height Altura CSS (ex.: '8px').
     * @returns {string}
     */
    leanProgress(percent = 0, tone = 'success', height = '8px')
    {
        let safe = Math.max(0, Math.min(100, Number(percent) || 0));
        let bar = this.div(
            'progress-bar bg-' + tone,
            '',
            {
                role: 'progressbar',
                style: 'width: ' + safe + '%',
                'aria-valuenow': safe,
                'aria-valuemin': 0,
                'aria-valuemax': 100
            }
        );
        return this.div('progress leanapp-progress', bar, { style: 'height: ' + height });
    }
}

// Registra automaticamente o LeanAppRenderer como renderer padrão ao ser carregado
if (typeof UI !== 'undefined' && typeof UI.setRenderer === 'function')
{
    UI.setRenderer(new LeanAppRenderer());
}

// Clique no ícone circular "?" do cabeçalho exibe a dica contextual via toast
if (typeof jQuery !== 'undefined')
{
    jQuery(document).off('click.leanAppHelpPill').on('click.leanAppHelpPill', '.leanapp-help-pill', function()
    {
        let text = String(jQuery(this).attr('data-help-text') || jQuery(this).attr('title') || '').trim();
        if (text && typeof AppApi !== 'undefined' && typeof AppApi.toast === 'function')
        {
            AppApi.toast(text, 'info');
        }
    });
}
