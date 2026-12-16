/**
 * ProducaoView — Tela de Produção do módulo LeanApp Controle.
 * Ao abrir, exibe o painel fixo no canto direito com duas árvores interativas
 * independentes (Habitação e Infra) vinculadas à obra selecionada, e na área
 * principal à esquerda os detalhes, progresso e subitens do nó selecionado.
 *
 * Construída 100% via UI.* e LeanAppRenderer (zero HTML cru).
 */
class ProducaoView extends View
{
    constructor(params = {})
    {
        super(params);
        this.obras = [];
        this.obraIdSelecionada = null;
        this.nos = [];
        this.selectedNodeId = null;
        this.panelAberto = true;
        this.termoBusca = '';
        this.expandedNodes = {};
        this.expandedSections = {
            habitacao: true,
            infra: true
        };

        this.renderShell();
        this.carregarInicial();
    }

    /**
     * Renderiza o esqueleto da página (header, KPIs, área principal + painel direito e modal CRUD).
     */
    renderShell()
    {
        let r = UI.getRenderer();
        AppApi.setPageTitle('Produção', '#/producao');

        let headerActions =
            UI.div('d-flex align-items-center gap-2',
                UI.span('small fw-semibold text-muted d-none d-sm-inline', 'Obra:') +
                r.nativeSelect('producao-obra-select', '', [{ value: '', text: 'Carregando obras...' }], false, 'form-select-sm producao-obra-select')
            ) +
            UI.button(
                'btn-toggle-arvore-direita',
                UI.icon('bi-layout-sidebar-inset-reverse', 'me-1') + UI.span('', 'Ocultar Árvores', { id: 'label-toggle-arvore' }),
                'btn-outline-primary btn-sm',
                { title: 'Recolher ou expandir o painel de árvores no canto direito' }
            );

        let header = r.pageHeader(
            'Produção',
            'Acompanhe e gerencie as árvores de Habitação e Infra no painel à direita.',
            headerActions
        );

        let kpiRow = UI.div('row g-3 mb-3', '', { id: 'producao-kpis' });

        // Área principal à esquerda (detalhes do item selecionado)
        let mainPane = UI.div(
            'producao-main-pane',
            UI.div('', UI.div('text-center text-muted py-5', 'Carregando dados de Produção...'), { id: 'producao-detail-container' }),
            { id: 'producao-main-pane' }
        );

        // Painel lateral direito com as árvores de Habitação e Infra (aberto por padrão)
        let treeSearchBar = UI.div(
            'producao-tree-search-wrap',
            UI.div(
                'input-group input-group-sm',
                UI.span('input-group-text bg-white border-end-0 text-muted', UI.icon('bi-search')) +
                UI.element('input', {
                    type: 'text',
                    id: 'producao-tree-search',
                    class: 'form-control border-start-0',
                    placeholder: 'Filtrar em Habitação ou Infra...'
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
                UI.icon('bi-diagram-3-fill', 'text-primary') +
                UI.strong('Árvores de Produção', 'producao-tree-panel-title')
            ) +
            treeHeaderActions
        );

        let treePanelBody = UI.div(
            'producao-tree-panel-body',
            treeSearchBar +
            UI.div('', '', { id: 'producao-tree-habitacao-wrap' }) +
            UI.div('', '', { id: 'producao-tree-infra-wrap' })
        );

        let rightPanel = UI.element(
            'aside',
            { id: 'producao-tree-panel', class: 'producao-tree-panel' },
            treePanelHeader + treePanelBody
        );

        let workspace = UI.div('producao-workspace', mainPane + rightPanel, { id: 'producao-workspace' });

        // Modal de criação e edição de nó das árvores Habitação / Infra
        let modalBody =
            UI.hidden('no-id', '') +
            UI.hidden('no-obra-id', '') +
            UI.hidden('no-parent-id', '') +
            UI.hidden('no-categoria', '') +
            UI.div('alert alert-light border py-2 px-3 mb-3 small', '', { id: 'no-contexto-info' }) +
            UI.row(
                UI.col(4, UI.input('text', 'no-codigo', false, 'Código (opcional)', '')) +
                UI.col(8, UI.input('text', 'no-nome', true, 'Nome do Item', ''))
            ) +
            UI.row(
                UI.col(5, r.nativeSelect('no-status', 'Status', [
                    { value: 'nao_iniciado', text: 'Não iniciado' },
                    { value: 'em_andamento', text: 'Em andamento' },
                    { value: 'concluido', text: 'Concluído' },
                    { value: 'atrasado', text: 'Atrasado' }
                ], true)) +
                UI.col(4, UI.input('number', 'no-progresso', false, 'Avanço (%)', '0', false, '', null, 0, 100, 1)) +
                UI.col(3, UI.input('number', 'no-ordem', false, 'Ordem', '0', false, '', null, 0, 9999, 1))
            ) +
            UI.textarea('Observações', 'no-observacoes', 3, '');

        let modalFooter =
            UI.button('btn-cancelar-no', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-salvar-no', 'Salvar Item', 'btn-primary');

        let modalNo = UI.modal('modal-producao-no', 'Item de Produção', modalBody, modalFooter);

        jQuery('.conteudo-interno').html(header + kpiRow + workspace + modalNo);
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
                self.selectedNodeId = null;
                self.carregarProducao();
            }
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
            self.termoBusca = String(jQuery(this).val() || '').trim().toLowerCase();
            self.renderArvores();
        });

        // Expandir / Recolher todos os nós
        jQuery(document).on('click.producaoView', '#btn-arvore-expandir-tudo', function()
        {
            self.expandedSections.habitacao = true;
            self.expandedSections.infra = true;
            self.nos.forEach(function(n)
            {
                self.expandedNodes[String(n.id)] = true;
            });
            self.renderArvores();
        });

        jQuery(document).on('click.producaoView', '#btn-arvore-recolher-tudo', function()
        {
            self.nos.forEach(function(n)
            {
                self.expandedNodes[String(n.id)] = false;
            });
            self.renderArvores();
        });

        // Expandir / Recolher cabeçalho das seções (Habitação ou Infra)
        jQuery(document).on('click.producaoView', '.producao-section-toggle', function()
        {
            let cat = jQuery(this).attr('data-categoria');
            if (cat)
            {
                self.expandedSections[cat] = !self.expandedSections[cat];
                self.renderArvores();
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
                self.renderArvores();
            }
        });

        // Selecionar nó na árvore (ou clicar em breadcrumb / linha da tabela de subitens)
        jQuery(document).on('click.producaoView', '.producao-select-node', function(e)
        {
            if (jQuery(e.target).closest('button').length && !jQuery(this).is('button'))
            {
                return;
            }
            let id = Number(jQuery(this).attr('data-id') || 0);
            if (id > 0)
            {
                self.selectedNodeId = id;
                self.garantirAncestraisExpandidos(id);
                self.renderArvores();
                self.renderDetalhes();
            }
        });

        // Botão adicionar raiz (Habitação ou Infra)
        jQuery(document).on('click.producaoView', '.btn-add-raiz-arvore', function(e)
        {
            e.stopPropagation();
            let cat = jQuery(this).attr('data-categoria');
            self.abrirModalNo({ categoria: cat, parentId: null });
        });

        // Botão adicionar subitem filho de um nó
        jQuery(document).on('click.producaoView', '.btn-add-subitem', function(e)
        {
            e.stopPropagation();
            let parentId = Number(jQuery(this).attr('data-parent-id') || 0);
            let parentNode = self.findNode(parentId);
            if (!parentNode)
            {
                return;
            }
            self.abrirModalNo({ categoria: parentNode.categoria, parentId: parentNode.id });
        });

        // Botão editar nó
        jQuery(document).on('click.producaoView', '.btn-editar-no', function(e)
        {
            e.stopPropagation();
            let id = Number(jQuery(this).attr('data-id') || 0);
            let node = self.findNode(id);
            if (node)
            {
                self.abrirModalNo({ node: node });
            }
        });

        // Botão excluir nó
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

            let novoStatus = valor >= 100 ? 'concluido' : (valor > 0 ? 'em_andamento' : 'nao_iniciado');
            try
            {
                await AppApi.put('producao/' + node.id, {
                    nome: node.nome,
                    categoria: node.categoria,
                    parent_id: node.parent_id,
                    codigo: node.codigo || '',
                    status: novoStatus,
                    progresso: valor,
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

        // Sincronização amigável de status e progresso dentro do modal
        jQuery(document).on('change.producaoView', '#no-status', function()
        {
            let st = jQuery(this).val();
            let atual = Number(jQuery('#no-progresso').val() || 0);
            if (st === 'concluido' && atual < 100)
            {
                jQuery('#no-progresso').val(100);
            }
            else if (st === 'nao_iniciado')
            {
                jQuery('#no-progresso').val(0);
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
        jQuery('#label-toggle-arvore').text(this.panelAberto ? 'Ocultar Árvores' : 'Abrir Árvores');
    }

    /**
     * Carrega a lista de obras e, em seguida, as árvores de Produção da obra ativa.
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
                jQuery('#producao-detail-container').html(
                    r.emptyState('bi-building', 'Nenhuma obra cadastrada', 'Cadastre uma obra em Bases e Obras para montar a árvore de Produção.')
                );
                this.renderArvores();
                return;
            }

            let optionsHtml = this.obras.map(function(o)
            {
                let label = (o.base_codigo ? '[' + o.base_codigo + '] ' : '') + o.nome;
                return UI.element('option', { value: String(o.id) }, AppApi.esc(label));
            }).join('');

            jQuery('#producao-obra-select').html(optionsHtml);
            this.obraIdSelecionada = Number(this.obras[0].id);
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
     * Carrega todos os nós de Produção (Habitação e Infra) da obra selecionada.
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
            let lista = await AppApi.get('producao', { obra_id: this.obraIdSelecionada });
            this.nos = Array.isArray(lista) ? lista : [];

            // Expande o primeiro nível por padrão ao carregar a obra pela primeira vez
            let self = this;
            this.nos.forEach(function(n)
            {
                let key = String(n.id);
                if (self.expandedNodes[key] === undefined)
                {
                    self.expandedNodes[key] = (n.parent_id === null || n.parent_id === '');
                }
            });

            // Seleciona automaticamente o primeiro item caso nenhum esteja selecionado ou tenha sido removido
            if (!this.selectedNodeId || !this.findNode(this.selectedNodeId))
            {
                let primeiro = this.nos.find(function(n) { return n.categoria === 'habitacao' && !n.parent_id; })
                    || this.nos.find(function(n) { return !n.parent_id; })
                    || this.nos[0]
                    || null;
                this.selectedNodeId = primeiro ? Number(primeiro.id) : null;
            }

            this.renderKpis();
            this.renderArvores();
            this.renderDetalhes();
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
     * Localiza um nó carregado pelo ID.
     */
    findNode(id)
    {
        let num = Number(id);
        return this.nos.find(function(n) { return Number(n.id) === num; }) || null;
    }

    /**
     * Retorna os filhos diretos de um nó (ou raízes de uma categoria quando parentId === null).
     */
    getChildren(parentId, categoria = null)
    {
        return this.nos.filter(function(n)
        {
            if (categoria && n.categoria !== categoria)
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
            let diffOrdem = Number(a.ordem || 0) - Number(b.ordem || 0);
            return diffOrdem !== 0 ? diffOrdem : Number(a.id) - Number(b.id);
        });
    }

    /**
     * Calcula o percentual efetivo de um nó: se possuir filhos, faz a média recursiva dos filhos;
     * caso seja folha, retorna o progresso salvo diretamente no nó.
     */
    calcularProgressoNo(nodeId)
    {
        let children = this.getChildren(nodeId);
        if (!children.length)
        {
            let node = this.findNode(nodeId);
            return node ? Math.max(0, Math.min(100, Number(node.progresso || 0))) : 0;
        }

        let soma = 0;
        let self = this;
        children.forEach(function(child)
        {
            soma += self.calcularProgressoNo(child.id);
        });
        return soma / children.length;
    }

    /**
     * Calcula o progresso médio de uma árvore completa ('habitacao' ou 'infra').
     */
    calcularProgressoCategoria(categoria)
    {
        let raizes = this.getChildren(null, categoria);
        if (!raizes.length)
        {
            return 0;
        }
        let soma = 0;
        let self = this;
        raizes.forEach(function(raiz)
        {
            soma += self.calcularProgressoNo(raiz.id);
        });
        return soma / raizes.length;
    }

    /**
     * Expande todos os ancestrais de um nó para garantir visibilidade na árvore.
     */
    garantirAncestraisExpandidos(nodeId)
    {
        let current = this.findNode(nodeId);
        if (current)
        {
            this.expandedSections[current.categoria] = true;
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
    getStatusMeta(status)
    {
        let map = {
            concluido:    { label: 'Concluído',    tone: 'success',   dot: 'concluido' },
            em_andamento: { label: 'Em andamento', tone: 'info',      dot: 'em_andamento' },
            atrasado:     { label: 'Atrasado',     tone: 'danger',    dot: 'atrasado' },
            nao_iniciado: { label: 'Não iniciado', tone: 'secondary', dot: 'nao_iniciado' }
        };
        return map[status] || map.nao_iniciado;
    }

    /**
     * Renderiza os 4 indicadores KPI no topo da tela de Produção.
     */
    renderKpis()
    {
        let r = UI.getRenderer();
        let habNos = this.nos.filter(function(n) { return n.categoria === 'habitacao'; });
        let infNos = this.nos.filter(function(n) { return n.categoria === 'infra'; });

        let progHab = this.calcularProgressoCategoria('habitacao');
        let progInf = this.calcularProgressoCategoria('infra');

        let categoriasComDados = (habNos.length ? 1 : 0) + (infNos.length ? 1 : 0);
        let progGeral = categoriasComDados > 0
            ? ((habNos.length ? progHab : 0) + (infNos.length ? progInf : 0)) / categoriasComDados
            : 0;

        let self = this;
        let folhas = this.nos.filter(function(n) { return self.getChildren(n.id).length === 0; });
        let concluidas = folhas.filter(function(n) { return n.status === 'concluido' || Number(n.progresso || 0) >= 100; }).length;

        let html =
            UI.col('col-6 col-xl-3', r.kpiCard({
                label: 'Avanço Geral',
                value: AppApi.formatNota(progGeral),
                icon: 'bi-graph-up-arrow',
                tone: 'primary',
                subtitle: this.nos.length + ' itens cadastrados'
            })) +
            UI.col('col-6 col-xl-3', r.kpiCard({
                label: 'Habitação',
                value: AppApi.formatNota(progHab),
                icon: 'bi-house-door-fill',
                tone: 'navy',
                subtitle: habNos.length + ' itens na árvore'
            })) +
            UI.col('col-6 col-xl-3', r.kpiCard({
                label: 'Infra',
                value: AppApi.formatNota(progInf),
                icon: 'bi-signpost-split-fill',
                tone: 'info',
                subtitle: infNos.length + ' itens na árvore'
            })) +
            UI.col('col-6 col-xl-3', r.kpiCard({
                label: 'Etapas Concluídas',
                value: concluidas + ' / ' + folhas.length,
                icon: 'bi-check2-circle',
                tone: 'warning',
                subtitle: 'Atividades finais (folhas)'
            }));

        jQuery('#producao-kpis').html(html);
    }

    /**
     * Verifica se um nó ou qualquer descendente corresponde ao termo de busca.
     */
    noCombinaComBusca(node)
    {
        if (!this.termoBusca)
        {
            return true;
        }
        let texto = ((node.codigo || '') + ' ' + (node.nome || '') + ' ' + (node.observacoes || '')).toLowerCase();
        if (texto.indexOf(this.termoBusca) !== -1)
        {
            return true;
        }
        let self = this;
        let filhos = this.getChildren(node.id);
        return filhos.some(function(f) { return self.noCombinaComBusca(f); });
    }

    /**
     * Renderiza as duas árvores independentes (Habitação e Infra) no painel lateral direito.
     */
    renderArvores()
    {
        jQuery('#producao-tree-habitacao-wrap').html(
            this.renderSecaoArvore('habitacao', 'Habitação', 'bi-house-door-fill', 'navy')
        );
        jQuery('#producao-tree-infra-wrap').html(
            this.renderSecaoArvore('infra', 'Infra', 'bi-signpost-split-fill', 'info')
        );
    }

    /**
     * Monta uma seção de árvore completa (cabeçalho retrátil + lista hierárquica recursiva).
     */
    renderSecaoArvore(categoria, titulo, icone, tone)
    {
        let r = UI.getRenderer();
        let nosCat = this.nos.filter(function(n) { return n.categoria === categoria; });
        let raizes = this.getChildren(null, categoria);
        let progressoCat = this.calcularProgressoCategoria(categoria);
        let aberta = this.termoBusca ? true : !!this.expandedSections[categoria];

        let chevronIcon = aberta ? 'bi-chevron-down' : 'bi-chevron-right';
        let headerLeft = UI.div(
            'd-flex align-items-center gap-2 producao-section-toggle flex-grow-1',
            UI.icon(chevronIcon, 'producao-tree-chevron') +
            UI.icon(icone, 'producao-section-icon producao-section-icon-' + tone) +
            UI.strong(titulo, 'producao-section-title') +
            r.statusBadge(String(nosCat.length), 'secondary', 'producao-count-pill'),
            { 'data-categoria': categoria, role: 'button' }
        );

        let headerRight = UI.div(
            'd-flex align-items-center gap-1',
            UI.span('producao-section-pct', Math.round(progressoCat) + '%') +
            UI.button(
                '',
                UI.icon('bi-plus-lg'),
                'btn-outline-primary btn-sm producao-mini-btn btn-add-raiz-arvore',
                { 'data-categoria': categoria, title: 'Adicionar item raiz em ' + titulo }
            )
        );

        let headerHtml = UI.div('producao-tree-section-header', headerLeft + headerRight);

        let bodyContent = '';
        if (aberta)
        {
            let self = this;
            let raizesVisiveis = raizes.filter(function(n) { return self.noCombinaComBusca(n); });

            if (!raizesVisiveis.length)
            {
                let msg = this.termoBusca
                    ? 'Nenhum item encontrado para o filtro.'
                    : 'Nenhum item em ' + titulo + '.';
                bodyContent = UI.div(
                    'producao-tree-empty',
                    UI.small(msg, 'text-muted d-block mb-2') +
                    (!this.termoBusca
                        ? UI.button('', UI.icon('bi-plus-lg', 'me-1') + 'Criar primeiro item', 'btn-outline-primary btn-sm btn-add-raiz-arvore', { 'data-categoria': categoria })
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

        return UI.div('producao-tree-section producao-tree-section-' + categoria, headerHtml + bodyContent);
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
        let expandido = this.termoBusca ? true : !!this.expandedNodes[String(node.id)];
        let selecionado = Number(this.selectedNodeId) === Number(node.id);
        let prog = Math.round(this.calcularProgressoNo(node.id));
        let stMeta = this.getStatusMeta(node.status);

        let toggleEl = temFilhos
            ? UI.element('button', {
                type: 'button',
                class: 'producao-node-toggle',
                'data-id': String(node.id),
                title: expandido ? 'Recolher' : 'Expandir'
            }, UI.icon(expandido ? 'bi-chevron-down' : 'bi-chevron-right'))
            : UI.span('producao-node-leaf-spacer', '');

        let statusDot = UI.span('producao-tree-dot producao-tree-dot-' + stMeta.dot, '', { title: stMeta.label });
        let codigoEl = node.codigo ? UI.span('producao-tree-code', AppApi.esc(node.codigo)) : '';
        let nomeEl = UI.span('producao-tree-label', AppApi.esc(node.nome), { title: node.nome });

        let leftPart = UI.div(
            'producao-tree-row-left',
            toggleEl + statusDot + codigoEl + nomeEl
        );

        let rightPart = UI.div(
            'producao-tree-row-right',
            UI.span('producao-tree-pct', prog + '%') +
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
     * Renderiza na área principal à esquerda os detalhes completos do nó selecionado.
     */
    renderDetalhes()
    {
        let r = UI.getRenderer();
        let node = this.selectedNodeId ? this.findNode(this.selectedNodeId) : null;

        if (!node)
        {
            let acoesVazio = UI.div(
                'd-flex justify-content-center gap-2 flex-wrap mt-2',
                UI.button('', UI.icon('bi-house-door-fill', 'me-1') + 'Novo Item em Habitação', 'btn-navy btn-sm btn-add-raiz-arvore', { 'data-categoria': 'habitacao' }) +
                UI.button('', UI.icon('bi-signpost-split-fill', 'me-1') + 'Novo Item em Infra', 'btn-outline-primary btn-sm btn-add-raiz-arvore', { 'data-categoria': 'infra' })
            );
            jQuery('#producao-detail-container').html(
                UI.card(
                    UI.icon('bi-bricks', 'me-1') + ' Painel de Produção',
                    r.emptyState('bi-diagram-3', 'Selecione um item nas árvores de Habitação ou Infra à direita', '', acoesVazio)
                )
            );
            return;
        }

        let isHabitacao = node.categoria === 'habitacao';
        let categoriaLabel = isHabitacao ? 'Habitação' : 'Infra';
        let categoriaTone = isHabitacao ? 'navy' : 'info';
        let categoriaIcon = isHabitacao ? 'bi-house-door-fill' : 'bi-signpost-split-fill';
        let stMeta = this.getStatusMeta(node.status);
        let filhos = this.getChildren(node.id);
        let temFilhos = filhos.length > 0;
        let progresso = this.calcularProgressoNo(node.id);
        let progressTone = progresso >= 100 ? 'success' : (node.status === 'atrasado' ? 'danger' : 'primary');

        // Breadcrumb clicável
        let trilha = this.montarTrilhaAncestrais(node);
        let breadcrumbItems = [
            UI.span('producao-crumb-root', UI.icon(categoriaIcon, 'me-1') + categoriaLabel)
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
            UI.button('', UI.icon('bi-plus-lg', 'me-1') + 'Subitem', 'btn-primary btn-sm btn-add-subitem', { 'data-parent-id': String(node.id) }) +
            UI.button('', UI.icon('bi-pencil', 'me-1') + 'Editar', 'btn-outline-secondary btn-sm btn-editar-no', { 'data-id': String(node.id) }) +
            UI.button('', UI.icon('bi-trash'), 'btn-outline-danger btn-sm btn-excluir-no', { 'data-id': String(node.id), title: 'Excluir item' });

        // Metadados e badges principais
        let badgesHtml = UI.div(
            'd-flex align-items-center flex-wrap gap-2 mb-3',
            r.statusBadge(UI.icon(categoriaIcon, 'me-1') + categoriaLabel, categoriaTone) +
            (node.codigo ? r.statusBadge(AppApi.esc(node.codigo), 'secondary') : '') +
            r.statusBadge(stMeta.label, stMeta.tone) +
            (temFilhos ? r.statusBadge(filhos.length + ' subitem(ns)', 'primary') : r.statusBadge('Atividade final', 'secondary'))
        );

        // Bloco de progresso (calculado nos pais ou com atalhos rápidos nas folhas)
        let atalhosProgresso = '';
        if (temFilhos)
        {
            atalhosProgresso = UI.small('Avanço consolidado automaticamente pela média dos subitens desta ramificação.', 'text-muted d-block mt-2');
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
                'd-flex align-items-center justify-content-between flex-wrap gap-2 mt-2',
                UI.small('Atualização rápida de avanço físico:', 'text-muted') +
                UI.div('d-flex align-items-center gap-1', presets)
            );
        }

        let progressoBox = UI.div(
            'producao-progress-box mb-3',
            UI.div(
                'd-flex align-items-center justify-content-between mb-2',
                UI.span('fw-semibold text-dark', 'Avanço Físico') +
                UI.span('fs-5 fw-bold text-primary', AppApi.formatNota(progresso))
            ) +
            r.leanProgress(progresso, progressTone, '10px') +
            atalhosProgresso
        );

        let obsBox = node.observacoes
            ? UI.div(
                'producao-obs-box mb-3',
                UI.div('small fw-semibold text-muted text-uppercase mb-1', UI.icon('bi-chat-left-text', 'me-1') + 'Observações') +
                UI.p(AppApi.esc(node.observacoes), 'mb-0 small')
            )
            : '';

        // Tabela de subitens diretos
        let subitensSection = '';
        let self = this;
        if (temFilhos)
        {
            let rowsHtml = filhos.map(function(filho)
            {
                let fMeta = self.getStatusMeta(filho.status);
                let fProg = self.calcularProgressoNo(filho.id);
                let fTone = fProg >= 100 ? 'success' : (filho.status === 'atrasado' ? 'danger' : 'primary');
                let netos = self.getChildren(filho.id).length;

                let actionsCell = r.tableActions(
                    UI.button('', UI.icon('bi-folder2-open'), 'btn-outline-primary btn-sm producao-select-node', { 'data-id': String(filho.id), title: 'Abrir item' }) +
                    UI.button('', UI.icon('bi-plus-lg'), 'btn-outline-secondary btn-sm btn-add-subitem', { 'data-parent-id': String(filho.id), title: 'Adicionar subitem' }) +
                    UI.button('', UI.icon('bi-pencil'), 'btn-outline-secondary btn-sm btn-editar-no', { 'data-id': String(filho.id), title: 'Editar' }) +
                    UI.button('', UI.icon('bi-trash'), 'btn-outline-danger btn-sm btn-excluir-no', { 'data-id': String(filho.id), title: 'Excluir' })
                );

                return UI.tr(
                    UI.td(filho.codigo ? UI.code(AppApi.esc(filho.codigo)) : '—') +
                    UI.td(
                        UI.element('button', {
                            type: 'button',
                            class: 'btn btn-link btn-sm p-0 text-start fw-semibold text-decoration-none producao-select-node',
                            'data-id': String(filho.id)
                        }, AppApi.esc(filho.nome)) +
                        (netos > 0 ? UI.small(' (' + netos + ' subitens)', 'text-muted ms-1') : '')
                    ) +
                    UI.td(r.statusBadge(fMeta.label, fMeta.tone)) +
                    UI.td(
                        UI.div('d-flex align-items-center gap-2',
                            UI.div('flex-grow-1', r.leanProgress(fProg, fTone, '7px'), { style: 'min-width: 75px;' }) +
                            UI.small(Math.round(fProg) + '%', 'fw-semibold text-muted')
                        )
                    ) +
                    UI.td(actionsCell, 'text-end')
                );
            }).join('');

            subitensSection = UI.div(
                'mt-3',
                UI.div(
                    'd-flex align-items-center justify-content-between mb-2',
                    UI.h6(UI.icon('bi-list-nested', 'me-1') + 'Subitens Diretos (' + filhos.length + ')', 'fw-semibold text-dark mb-0') +
                    UI.button('', UI.icon('bi-plus-lg', 'me-1') + 'Novo Subitem', 'btn-outline-primary btn-sm btn-add-subitem', { 'data-parent-id': String(node.id) })
                ) +
                UI.div(
                    'table-responsive',
                    UI.table(
                        UI.thead(UI.tr(
                            UI.th('Código') +
                            UI.th('Item') +
                            UI.th('Status') +
                            UI.th('Avanço') +
                            UI.th('Ações', 'text-end')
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
                'border-top pt-3 mt-3 d-flex align-items-center justify-content-between flex-wrap gap-2',
                UI.small('Este item ainda não possui subitens na árvore.', 'text-muted') +
                UI.button('', UI.icon('bi-plus-lg', 'me-1') + 'Desdobrar em Subitem', 'btn-outline-primary btn-sm btn-add-subitem', { 'data-parent-id': String(node.id) })
            );
        }

        let cardHtml = r.card(
            UI.icon(categoriaIcon, 'me-1') + AppApi.esc(node.nome),
            breadcrumbHtml + badgesHtml + progressoBox + obsBox + subitensSection,
            '',
            '',
            cardHeaderActions
        );

        jQuery('#producao-detail-container').html(cardHtml);
    }

    /**
     * Abre o modal para criação ou edição de um nó na árvore de Habitação ou Infra.
     */
    abrirModalNo(opts = {})
    {
        let node = opts.node || null;
        let categoria = node ? node.categoria : (opts.categoria || 'habitacao');
        let parentId = node ? (node.parent_id || '') : (opts.parentId || '');
        let parentNode = parentId ? this.findNode(parentId) : null;
        let catLabel = categoria === 'habitacao' ? 'Habitação' : 'Infra';

        jQuery('#modal-producao-noLabel').text(node ? 'Editar Item de Produção' : 'Novo Item em ' + catLabel);
        jQuery('#no-id').val(node ? String(node.id) : '');
        jQuery('#no-obra-id').val(String(this.obraIdSelecionada || ''));
        jQuery('#no-parent-id').val(parentId ? String(parentId) : '');
        jQuery('#no-categoria').val(categoria);
        jQuery('#no-codigo').val(node ? (node.codigo || '') : '');
        jQuery('#no-nome').val(node ? (node.nome || '') : '');
        jQuery('#no-status').val(node ? (node.status || 'nao_iniciado') : 'nao_iniciado');
        jQuery('#no-progresso').val(node ? String(Math.round(Number(node.progresso || 0))) : '0');
        jQuery('#no-ordem').val(node ? String(Number(node.ordem || 0)) : String(this.getChildren(parentId ? Number(parentId) : null, categoria).length + 1));
        jQuery('#no-observacoes').val(node ? (node.observacoes || '') : '');

        let contextoTexto = 'Árvore: ' + catLabel + (parentNode ? ' · Vinculado a: ' + parentNode.nome : ' · Item Raiz');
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
        let payload = {
            obra_id: Number(jQuery('#no-obra-id').val() || this.obraIdSelecionada || 0),
            categoria: jQuery('#no-categoria').val() || 'habitacao',
            parent_id: jQuery('#no-parent-id').val() ? Number(jQuery('#no-parent-id').val()) : null,
            codigo: String(jQuery('#no-codigo').val() || '').trim(),
            nome: String(jQuery('#no-nome').val() || '').trim(),
            status: jQuery('#no-status').val() || 'nao_iniciado',
            progresso: Number(jQuery('#no-progresso').val() || 0),
            ordem: Number(jQuery('#no-ordem').val() || 0),
            observacoes: String(jQuery('#no-observacoes').val() || '').trim()
        };

        if (!payload.nome)
        {
            AppApi.toast('Informe o nome do item de produção.', 'warning');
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
                this.expandedSections[payload.categoria] = true;
            }

            await this.carregarProducao();
        }
        catch (err)
        {
            // Toast de erro já exibido pelo AppApi
        }
    }
}
