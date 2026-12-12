/**
 * AppApi — Serviço centralizado de comunicação HTTP (jQuery AJAX) e utilitários do LeanApp Controle.
 */
class AppApi
{
    /**
     * Monta a URL completa para um endpoint da kore-api (ou retorna data URL no modo demo).
     */
    static url(endpoint)
    {
        if (String(endpoint || '').startsWith('data:'))
        {
            return endpoint;
        }
        if (window.KORE_STATIC_DEMO && (String(endpoint || '').startsWith('templates/') || String(endpoint || '').startsWith('data/')))
        {
            return String(endpoint);
        }
        let base = (typeof KoreConfig !== 'undefined' && KoreConfig.API_URL) ? KoreConfig.API_URL : 'http://localhost:8000/';
        if (!base.endsWith('/'))
        {
            base += '/';
        }
        return base + String(endpoint || '').replace(/^\/+/, '');
    }

    /**
     * Executa requisição AJAX genérica (ou delega para AppDemoStore no modo GitHub Pages).
     */
    static request(method, endpoint, data = null)
    {
        if (window.KORE_STATIC_DEMO && typeof AppDemoStore !== 'undefined')
        {
            return AppDemoStore.handle(method, endpoint, data);
        }
        return new Promise(function(resolve, reject)
        {
            let opts = {
                url: AppApi.url(endpoint),
                method: method,
                dataType: 'json',
                success: function(res)
                {
                    resolve(res);
                },
                error: function(xhr)
                {
                    let msg = 'Erro de comunicação com a API.';
                    if (xhr.responseJSON && (xhr.responseJSON.error || xhr.responseJSON.message))
                    {
                        msg = xhr.responseJSON.error || xhr.responseJSON.message;
                    }
                    AppApi.toast(msg, 'danger');
                    reject(new Error(msg));
                }
            };

            if (data !== null && method !== 'GET')
            {
                opts.contentType = 'application/json; charset=utf-8';
                opts.data = JSON.stringify(data);
            }
            else if (data !== null && method === 'GET')
            {
                opts.data = data;
            }

            jQuery.ajax(opts);
        });
    }

    static get(endpoint, params = null)    { return AppApi.request('GET', endpoint, params); }
    static post(endpoint, body = {})       { return AppApi.request('POST', endpoint, body); }
    static put(endpoint, body = {})        { return AppApi.request('PUT', endpoint, body); }
    static del(endpoint)                   { return AppApi.request('DELETE', endpoint, null); }

    /**
     * Exibe notificação toast não-bloqueante no padrão LeanApp.
     */
    static toast(message, type = 'success')
    {
        if (typeof UI !== 'undefined' && typeof UI.toast === 'function')
        {
            UI.toast('', message, type);
            return;
        }
        console.log('[' + type.toUpperCase() + ']', message);
    }

    /**
     * Exibe um modal de confirmação no padrão LeanApp (substitui confirm() nativo).
     */
    static confirm(title, message, onConfirm)
    {
        let modalId = 'leanapp-global-confirm-modal';
        jQuery('#' + modalId).remove();

        let footer =
            UI.button('btn-leanapp-confirm-cancel', 'Cancelar', 'btn-outline-secondary', { 'data-bs-dismiss': 'modal' }) +
            UI.button('btn-leanapp-confirm-ok', 'Confirmar', 'btn-danger');

        let html = UI.modal(modalId, title || 'Confirmar ação', UI.p(AppApi.esc(message), 'mb-0'), footer);
        jQuery('body').append(html);

        jQuery('#btn-leanapp-confirm-ok').off('click').on('click', async function()
        {
            UI.hideModal(modalId);
            if (typeof onConfirm === 'function')
            {
                await onConfirm();
            }
        });

        UI.showModal(modalId);
    }

    /**
     * Escapa caracteres HTML para exibição segura de textos digitados pelo usuário.
     */
    static esc(str)
    {
        return String(str === null || str === undefined ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /**
     * Formata uma data ISO (YYYY-MM-DD) para o padrão brasileiro (DD/MM/YYYY).
     */
    static formatDate(iso)
    {
        if (!iso)
        {
            return '—';
        }
        let parts = String(iso).substring(0, 10).split('-');
        if (parts.length !== 3)
        {
            return iso;
        }
        return parts[2] + '/' + parts[1] + '/' + parts[0];
    }

    /**
     * Retorna a data atual no fuso America/Sao_Paulo no formato YYYY-MM-DD.
     */
    static todayIso()
    {
        let now = new Date();
        let fmt = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Sao_Paulo',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });
        return fmt.format(now);
    }

    /**
     * Formata um percentual (ex.: 95 -> "95,0%").
     */
    static formatNota(nota)
    {
        if (nota === null || nota === undefined || nota === '')
        {
            return '—';
        }
        return Number(nota).toFixed(1).replace('.', ',') + '%';
    }

    /**
     * Atualiza o título na barra superior e destaca o link ativo no menu lateral.
     */
    static setPageTitle(title, activeHash)
    {
        jQuery('.page-title').text(title);
        if (activeHash)
        {
            jQuery('.kore-menu-container a').removeClass('active');
            jQuery('.kore-menu-container a[href="' + activeHash + '"]').addClass('active');
        }
    }

    /**
     * Resolve a URL da logomarca oficial da Base (upload customizado, SVG padrão IGN/MC3 ou fallback).
     */
    static getBaseLogoUrl(baseObjOrCode)
    {
        if (baseObjOrCode && typeof baseObjOrCode === 'object')
        {
            if (baseObjOrCode.logo_path)
            {
                return AppApi.url(baseObjOrCode.logo_path);
            }
            let code = String(baseObjOrCode.codigo || baseObjOrCode.base_codigo || '').trim().toUpperCase();
            if (code === 'IGN')
            {
                return 'templates/leanapp/img/bases/logo-ign.svg';
            }
            if (code === 'MC3')
            {
                return 'templates/leanapp/img/bases/logo-mc3.svg';
            }
            return 'templates/leanapp/img/favicon.svg';
        }

        let codigo = String(baseObjOrCode || '').trim().toUpperCase();
        if (codigo === 'IGN')
        {
            return 'templates/leanapp/img/bases/logo-ign.svg';
        }
        if (codigo === 'MC3')
        {
            return 'templates/leanapp/img/bases/logo-mc3.svg';
        }
        return 'templates/leanapp/img/favicon.svg';
    }

    /**
     * Monta o cabeçalho corporativo exclusivo de impressão (com logo da Base e metadados).
     */
    static buildPrintHeader(opts = {})
    {
        let eyebrow = opts.eyebrow || 'SISTEMA DE CONTROLE DE OBRAS · LEANAPP CONTROLE';
        let title = opts.title || 'RELATÓRIO';
        let subtitle = opts.subtitle || '';
        let baseObj = opts.base || null;
        let baseCodigo = (baseObj && (baseObj.codigo || baseObj.base_codigo)) || opts.baseCodigo || '';
        let baseNome = (baseObj && (baseObj.nome || baseObj.base_nome)) || opts.baseNome || '';
        let logoUrl = AppApi.getBaseLogoUrl(baseObj || baseCodigo);
        let metaItems = Array.isArray(opts.metaItems) ? opts.metaItems : [];

        let metaHtml = '';
        if (metaItems.length)
        {
            let cols = metaItems.map(function(m)
            {
                return UI.div(
                    'leanapp-print-meta-item',
                    UI.span('leanapp-print-meta-label', AppApi.esc(m.label || '')) +
                    UI.span('leanapp-print-meta-value', AppApi.esc(m.value || '—'))
                );
            }).join('');
            metaHtml = UI.div('leanapp-print-meta-grid', cols);
        }

        let leftCol = UI.div(
            'leanapp-print-header-left',
            UI.div('leanapp-print-eyebrow', AppApi.esc(eyebrow)) +
            UI.h2(AppApi.esc(title), 'leanapp-print-title') +
            (subtitle ? UI.div('leanapp-print-subtitle', AppApi.esc(subtitle)) : '') +
            metaHtml
        );

        let rightCol = UI.div(
            'leanapp-print-header-right',
            UI.img(logoUrl, baseCodigo || 'Logo da Base', 'leanapp-print-logo') +
            (baseNome ? UI.div('leanapp-print-base-caption', AppApi.esc(baseNome)) : '')
        );

        return UI.div(
            'print-only leanapp-print-header',
            UI.div('leanapp-print-header-top', leftCol + rightCol) +
            UI.div('leanapp-print-accent-bar', '')
        );
    }

    /**
     * Monta o rodapé padrão de impressão com data de emissão.
     */
    static buildPrintFooter(codigoDoc = '')
    {
        let hoje = AppApi.formatDate(AppApi.todayIso());
        return UI.div(
            'print-only leanapp-print-footer',
            UI.span('', 'LeanApp Controle · Relatório Gerencial' + (codigoDoc ? ' · ' + AppApi.esc(codigoDoc) : '')) +
            UI.span('', 'Emitido em ' + hoje)
        );
    }
}
