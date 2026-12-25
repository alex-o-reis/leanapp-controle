/**
 * ObrasView — Gestão de Bases e Obras em duas abas padronizadas,
 * cada uma com sua própria DataTable e toolbar (incluindo filtro por Base na aba Obras).
 */
class ObrasView extends View
{
    constructor(params)
    {
        super();
        this.params = params || {};
        this.bases = [];
        this.obras = [];
        this.dtBases = null;
        this.dtObras = null;
        this.baseLogoBase64 = '';
        this.removerLogoBase = false;
        this.renderShell();
        this.carregarDados();
    }

    renderShell()
    {
        let r = UI.getRenderer();
        AppApi.setPageTitle('Bases e Obras', '#/obras');

        let header = r.pageHeader('Bases e Obras', '');

        // Aba 1: Obras (padrão ativa) com filtro por Base na toolbar
        let toolbarObras = r.tableToolbar(
            r.nativeSelect('obras-filtro-base', '', [{ value: '', text: 'Bases' }], false, 'form-select-sm w-auto'),
            UI.button('btn-nova-obra', UI.icon('bi-plus-lg'), 'btn-primary btn-sm', { title: 'Nova Obra', 'aria-label': 'Nova Obra' })
        );

        let paneObras =
            toolbarObras +
            UI.div('table-responsive',
                UI.table(
                    UI.thead(UI.tr(
                        UI.th('Base') +
                        UI.th('Obra') +
                        UI.th('Coordenador') +
                        UI.th('Gerente') +
                        UI.th('Meta') +
                        UI.th('Status') +
                        UI.th('Ações', 'text-end')
                    )) +
                    UI.tbody('', '', { id: 'obras-tbody' }),
                    'table table-hover align-middle w-100',
                    { id: 'dt-obras' }
                )
            );

        // Aba 2: Bases com toolbar própria e DataTable completa
        let toolbarBases = r.tableToolbar(
            UI.span('small fw-semibold text-muted', UI.icon('bi-diagram-3', 'me-1') + 'Bases Operacionais Cadastradas'),
            UI.button('btn-nova-base', UI.icon('bi-plus-lg'), 'btn-primary btn-sm', { title: 'Nova Base', 'aria-label': 'Nova Base' })
        );

        let paneBases =
            toolbarBases +
            UI.div('table-responsive',
                UI.table(
                    UI.thead(UI.tr(
                        UI.th('Código') +
                        UI.th('Nome da Base') +
                        UI.th('Status') +
                        UI.th('Ações', 'text-end')
                    )) +
                    UI.tbody('', '', { id: 'bases-tbody' }),
                    'table table-hover align-middle w-100',
                    { id: 'dt-bases' }
                )
            );

        let tabsNav = UI.tabs('tabs-bases-obras', [
            { id: 'pane-obras', title: UI.icon('bi-building', 'me-1') + 'Obras', active: true },
            { id: 'pane-bases', title: UI.icon('bi-diagram-3', 'me-1') + 'Bases', active: false }
        ]);

        let tabsContent = UI.div(
            'tab-content p-3 border border-top-0 rounded-bottom bg-white',
            UI.div('tab-pane fade show active', paneObras, { id: 'pane-obras', role: 'tabpanel' }) +
            UI.div('tab-pane fade', paneBases, { id: 'pane-bases', role: 'tabpanel' })
        );

        // Modais via UI.modal
        let modalBase = UI.modal(
            'modal-base',
            'Cadastrar / Editar Base',
            UI.hidden('base-id', '') +
            UI.input('text', 'base-codigo', true, 'Código da Base (ex.: MC3, IGN)', '') +
            UI.input('text', 'base-nome', true, 'Nome da Base', '') +
            r.nativeSelect('base-ativo', 'Situação', [
                { value: '1', text: 'Ativa' },
                { value: '0', text: 'Inativa' }
            ]) +
            UI.div(
                'mb-2 pt-2 border-top',
                UI.element('label', { class: 'form-label fw-medium' }, 'Logomarca da Base para Impressão / PDF (PNG, JPG ou SVG)') +
                UI.div('d-flex align-items-center gap-3 mb-2',
                    UI.img('templates/leanapp/img/favicon.svg', 'Preview da logo', 'border rounded p-1 bg-white', { id: 'base-logo-preview', style: 'max-height: 46px; max-width: 140px; object-fit: contain;' }) +
                    UI.button('btn-remover-logo-base', UI.icon('bi-trash', 'me-1') + 'Usar padrão', 'btn-outline-secondary btn-sm')
                ) +
                UI.element('input', { id: 'base-logo-file', type: 'file', accept: 'image/png,image/jpeg,image/webp,image/svg+xml', class: 'form-control form-control-sm' })
            ),
            UI.button('btn-cancelar-base', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-salvar-base', 'Salvar Base', 'btn-primary')
        );

        let modalObra = UI.modal(
            'modal-obra',
            'Cadastrar / Editar Obra',
            UI.hidden('obra-id', '') +
            r.nativeSelect('obra-base-id', 'Base Operacional', [], true) +
            UI.input('text', 'obra-nome', true, 'Nome da Obra', '') +
            UI.row(
                UI.col(6, UI.input('text', 'obra-coordenador', false, 'Coordenador Responsável', '')) +
                UI.col(6, UI.input('text', 'obra-gerente', false, 'Gerente da Obra', ''))
            ) +
            UI.row(
                UI.col(6, UI.input('number', 'obra-meta', false, 'Meta Mensal (%)', '95', false, '', null, 0, 100, 0.5)) +
                UI.col(6, r.nativeSelect('obra-ativo', 'Situação', [
                    { value: '1', text: 'Ativa' },
                    { value: '0', text: 'Inativa' }
                ]))
            ),
            UI.button('btn-cancelar-obra', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-salvar-obra', 'Salvar Obra', 'btn-primary')
        );

        jQuery('.conteudo-interno').html(header + tabsNav + tabsContent + modalBase + modalObra);
        this.bindEvents();
    }

    bindEvents()
    {
        let self = this;
        jQuery(document).off('.obrasView');

        jQuery(document).on('change.obrasView', '#obras-filtro-base', function()
        {
            self.renderTabelaObras();
        });

        jQuery(document).on('click.obrasView', '#btn-nova-base', function()
        {
            self.baseLogoBase64 = '';
            self.removerLogoBase = false;
            jQuery('#base-id').val('');
            jQuery('#base-codigo').val('');
            jQuery('#base-nome').val('');
            jQuery('#base-ativo').val('1');
            jQuery('#base-logo-file').val('');
            jQuery('#base-logo-preview').attr('src', 'templates/leanapp/img/favicon.svg');
            UI.showModal('modal-base');
        });

        jQuery(document).on('click.obrasView', '.btn-editar-base', function()
        {
            let id = Number(jQuery(this).data('id'));
            let b = self.bases.find(function(x) { return Number(x.id) === id; });
            if (!b) return;
            self.baseLogoBase64 = '';
            self.removerLogoBase = false;
            jQuery('#base-id').val(b.id);
            jQuery('#base-codigo').val(b.codigo);
            jQuery('#base-nome').val(b.nome);
            jQuery('#base-ativo').val(String(b.ativo));
            jQuery('#base-logo-file').val('');
            jQuery('#base-logo-preview').attr('src', AppApi.getBaseLogoUrl(b));
            UI.showModal('modal-base');
        });

        jQuery(document).on('change.obrasView', '#base-logo-file', function()
        {
            let file = this.files && this.files[0];
            if (!file)
            {
                return;
            }
            let reader = new FileReader();
            reader.onload = function(ev)
            {
                self.baseLogoBase64 = ev.target.result;
                self.removerLogoBase = false;
                jQuery('#base-logo-preview').attr('src', self.baseLogoBase64);
            };
            reader.readAsDataURL(file);
        });

        jQuery(document).on('click.obrasView', '#btn-remover-logo-base', function()
        {
            self.baseLogoBase64 = '';
            self.removerLogoBase = true;
            jQuery('#base-logo-file').val('');
            jQuery('#base-logo-preview').attr('src', AppApi.getBaseLogoUrl(jQuery('#base-codigo').val()));
        });

        jQuery(document).on('click.obrasView', '.btn-excluir-base', function()
        {
            let id = Number(jQuery(this).data('id'));
            let nome = jQuery(this).data('nome');
            AppApi.confirm('Excluir Base', 'Deseja excluir a base "' + nome + '"?', async function()
            {
                await AppApi.del('bases/' + id);
                AppApi.toast('Base removida.');
                self.carregarDados();
            });
        });

        jQuery(document).on('click.obrasView', '#btn-salvar-base', async function()
        {
            let id = jQuery('#base-id').val();
            let payload = {
                codigo: jQuery('#base-codigo').val(),
                nome: jQuery('#base-nome').val(),
                ativo: jQuery('#base-ativo').val()
            };
            if (self.baseLogoBase64)
            {
                payload.logo_base64 = self.baseLogoBase64;
            }
            if (self.removerLogoBase)
            {
                payload.remover_logo = 1;
            }
            if (id)
            {
                await AppApi.put('bases/' + id, payload);
            }
            else
            {
                await AppApi.post('bases', payload);
            }
            UI.hideModal('modal-base');
            AppApi.toast('Base salva com sucesso!');
            self.carregarDados();
        });

        jQuery(document).on('click.obrasView', '#btn-nova-obra', function()
        {
            self.abrirModalObra(null);
        });

        jQuery(document).on('click.obrasView', '.btn-editar-obra', function()
        {
            let id = Number(jQuery(this).data('id'));
            let obra = self.obras.find(function(o) { return Number(o.id) === id; });
            self.abrirModalObra(obra);
        });

        jQuery(document).on('click.obrasView', '#btn-salvar-obra', async function()
        {
            let id = jQuery('#obra-id').val();
            let payload = {
                base_id: jQuery('#obra-base-id').val(),
                nome: jQuery('#obra-nome').val(),
                coordenador: jQuery('#obra-coordenador').val(),
                gerente: jQuery('#obra-gerente').val(),
                meta_percentual: jQuery('#obra-meta').val(),
                ativo: jQuery('#obra-ativo').val()
            };
            if (id)
            {
                await AppApi.put('obras/' + id, payload);
            }
            else
            {
                await AppApi.post('obras', payload);
            }
            UI.hideModal('modal-obra');
            AppApi.toast('Obra salva com sucesso!');
            self.carregarDados();
        });

        jQuery(document).on('click.obrasView', '.btn-excluir-obra', function()
        {
            let id = Number(jQuery(this).data('id'));
            let nome = jQuery(this).data('nome');
            AppApi.confirm('Excluir Obra', 'Deseja realmente excluir a obra "' + nome + '"?', async function()
            {
                await AppApi.del('obras/' + id);
                AppApi.toast('Obra excluída.');
                self.carregarDados();
            });
        });
    }

    abrirModalObra(obra)
    {
        let $sel = jQuery('#obra-base-id').empty();
        this.bases.forEach(function(b)
        {
            $sel.append(jQuery('<option>', { value: b.id, text: b.codigo + ' — ' + b.nome }));
        });

        if (obra)
        {
            jQuery('#obra-id').val(obra.id);
            jQuery('#obra-base-id').val(obra.base_id);
            jQuery('#obra-nome').val(obra.nome);
            jQuery('#obra-coordenador').val(obra.coordenador || '');
            jQuery('#obra-gerente').val(obra.gerente || '');
            jQuery('#obra-meta').val(obra.meta_percentual || 95);
            jQuery('#obra-ativo').val(String(obra.ativo));
        }
        else
        {
            jQuery('#obra-id').val('');
            jQuery('#obra-nome').val('');
            jQuery('#obra-coordenador').val('');
            jQuery('#obra-gerente').val('');
            jQuery('#obra-meta').val('95');
            jQuery('#obra-ativo').val('1');
        }
        UI.showModal('modal-obra');
    }

    async carregarDados()
    {
        let [bases, obras] = await Promise.all([
            AppApi.get('bases'),
            AppApi.get('obras')
        ]);
        this.bases = bases || [];
        this.obras = obras || [];

        let filtroAtual = jQuery('#obras-filtro-base').val() || '';
        let $fb = jQuery('#obras-filtro-base').empty().append(jQuery('<option>', { value: '', text: 'Todas as bases' }));
        this.bases.forEach(function(b)
        {
            $fb.append(jQuery('<option>', { value: b.id, text: b.codigo }));
        });
        if (this.bases.length <= 1)
        {
            $fb.val('').hide();
            if (this.bases.length === 1 && this.bases[0].codigo)
            {
                jQuery('#leanapp-topbar-base').text(this.bases[0].codigo);
            }
        }
        else
        {
            $fb.show().val(filtroAtual);
        }

        this.renderTabelaBases();
        this.renderTabelaObras();
    }

    renderTabelaBases()
    {
        let r = UI.getRenderer();
        if (this.dtBases)
        {
            this.dtBases.destroy();
            this.dtBases = null;
        }

        let rowsHtml = this.bases.map(function(b)
        {
            let st = Number(b.ativo) === 1 ? r.statusBadge('Ativa', 'success') : r.statusBadge('Inativa', 'secondary');
            let acoes = r.tableActions(
                UI.button('', UI.icon('bi-pencil'), 'btn-outline-primary btn-sm btn-editar-base', { 'data-id': b.id, title: 'Editar base' }) +
                UI.button('', UI.icon('bi-trash'), 'btn-outline-danger btn-sm btn-excluir-base', { 'data-id': b.id, 'data-nome': b.codigo, title: 'Excluir base' })
            );
            let logoUrl = AppApi.getBaseLogoUrl(b);
            return UI.tr(
                UI.td(
                    UI.div('d-flex align-items-center gap-2',
                        UI.img(logoUrl, b.codigo, 'border rounded bg-white p-1', { style: 'height: 28px; width: 56px; object-fit: contain;' }) +
                        r.statusBadge(AppApi.esc(b.codigo), 'navy')
                    )
                ) +
                UI.td(UI.strong(AppApi.esc(b.nome))) +
                UI.td(st) +
                UI.td(acoes, 'text-end')
            );
        }).join('');

        jQuery('#bases-tbody').html(rowsHtml);
        if (typeof DataTable !== 'undefined')
        {
            this.dtBases = new DataTable('#dt-bases', {
                pageLength: 10,
                language: { url: 'https://cdn.datatables.net/plug-ins/2.1.8/i18n/pt-BR.json' }
            });
        }
    }

    renderTabelaObras()
    {
        let r = UI.getRenderer();
        if (this.dtObras)
        {
            this.dtObras.destroy();
            this.dtObras = null;
        }

        let baseFiltro = jQuery('#obras-filtro-base').val() || '';
        let filtradas = this.obras.filter(function(o)
        {
            return !baseFiltro || String(o.base_id) === String(baseFiltro);
        });

        let rowsHtml = filtradas.map(function(o)
        {
            let statusBadge = Number(o.ativo) === 1
                ? r.statusBadge('Ativa', 'success')
                : r.statusBadge('Inativa', 'secondary');

            let acoes = r.tableActions(
                UI.button('', UI.icon('bi-pencil'), 'btn-outline-primary btn-sm btn-editar-obra', { 'data-id': o.id, title: 'Editar obra' }) +
                UI.button('', UI.icon('bi-trash'), 'btn-outline-danger btn-sm btn-excluir-obra', { 'data-id': o.id, 'data-nome': o.nome, title: 'Excluir obra' })
            );

            return UI.tr(
                UI.td(r.statusBadge(AppApi.esc(o.base_codigo || '—'), 'navy')) +
                UI.td(UI.strong(AppApi.esc(o.nome))) +
                UI.td(AppApi.esc(o.coordenador || '—')) +
                UI.td(AppApi.esc(o.gerente || '—')) +
                UI.td(AppApi.formatNota(o.meta_percentual)) +
                UI.td(statusBadge) +
                UI.td(acoes, 'text-end')
            );
        }).join('');

        jQuery('#obras-tbody').html(rowsHtml);
        if (typeof DataTable !== 'undefined')
        {
            this.dtObras = new DataTable('#dt-obras', {
                pageLength: 10,
                language: { url: 'https://cdn.datatables.net/plug-ins/2.1.8/i18n/pt-BR.json' }
            });
        }
    }
}
