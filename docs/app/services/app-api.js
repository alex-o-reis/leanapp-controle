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
     * Formata um valor monetário no padrão brasileiro (ex.: 13027144.36 -> "R$ 13.027.144,36").
     */
    static formatMoeda(valor, permitirTraco = false)
    {
        if (valor === null || valor === undefined || valor === '' || isNaN(Number(valor)))
        {
            return '—';
        }
        let num = Number(valor);
        if (permitirTraco && num === 0)
        {
            return '—';
        }
        return new Intl.NumberFormat('pt-BR', {
            style: 'currency',
            currency: 'BRL',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(num);
    }

    /**
     * Converte entrada textual ou numérica (ex.: "1.250,50" ou "1250.5") para número float seguro.
     */
    static parseMoney(valor)
    {
        if (valor === null || valor === undefined || valor === '')
        {
            return 0;
        }
        if (typeof valor === 'number')
        {
            return isNaN(valor) ? 0 : Math.max(0, Math.round(valor * 100) / 100);
        }
        let clean = String(valor).replace(/R\$/g, '').replace(/\s+/g, '').trim();
        if (clean.indexOf(',') !== -1 && clean.indexOf('.') !== -1)
        {
            clean = clean.replace(/\./g, '').replace(',', '.');
        }
        else if (clean.indexOf(',') !== -1)
        {
            clean = clean.replace(',', '.');
        }
        let num = parseFloat(clean);
        return isNaN(num) ? 0 : Math.max(0, Math.round(num * 100) / 100);
    }

    /**
     * Formata competência YYYY-MM em forma curta ("Nov/26") ou longa ("Novembro/2026").
     */
    static formatCompetencia(comp, longa = false)
    {
        if (!comp)
        {
            return '—';
        }
        let str = String(comp).trim();
        let match = str.match(/^(\d{4})-(\d{2})$/);
        if (!match)
        {
            return str;
        }
        let ano = match[1];
        let mesIdx = parseInt(match[2], 10) - 1;
        let curtos = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
        let longos = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
        if (mesIdx < 0 || mesIdx > 11)
        {
            return str;
        }
        return longa ? (longos[mesIdx] + '/' + ano) : (curtos[mesIdx] + '/' + ano.slice(-2));
    }

    /**
     * Salva um Blob permitindo ao usuário escolher qualquer pasta (File System Access API),
     * com fallback automático para download padrão do navegador quando não suportado.
     * Retorna 'saved', 'downloaded' ou 'cancelled'.
     */
    static async saveBlobToFolder(blob, suggestedName, fileTypes = null)
    {
        if (typeof window.showSaveFilePicker === 'function')
        {
            try
            {
                let pickerOpts = {
                    suggestedName: suggestedName || 'arquivo'
                };
                if (Array.isArray(fileTypes) && fileTypes.length)
                {
                    pickerOpts.types = fileTypes;
                }
                let handle = await window.showSaveFilePicker(pickerOpts);
                let writable = await handle.createWritable();
                await writable.write(blob);
                await writable.close();
                return 'saved';
            }
            catch (err)
            {
                if (err && err.name === 'AbortError')
                {
                    return 'cancelled';
                }
                // Em caso de bloqueio de contexto (ex.: iframe sem permissão), cai no fallback padrão
            }
        }

        let url = URL.createObjectURL(blob);
        let link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', suggestedName || 'arquivo');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
        return 'downloaded';
    }

    /**
     * Exporta um conjunto de linhas para arquivo CSV (UTF-8 com BOM),
     * permitindo escolher a pasta de destino quando suportado pelo navegador.
     */
    static async exportCsv(filename, headers, rows)
    {
        let escapeCell = function(val)
        {
            let str = String(val === null || val === undefined ? '' : val);
            if (/[;"\r\n]/.test(str))
            {
                return '"' + str.replace(/"/g, '""') + '"';
            }
            return str;
        };
        let lines = [headers.map(escapeCell).join(';')];
        rows.forEach(function(r)
        {
            lines.push(r.map(escapeCell).join(';'));
        });
        let blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        return await AppApi.saveBlobToFolder(blob, filename || 'exportacao.csv', [
            {
                description: 'Planilha CSV (*.csv)',
                accept: { 'text/csv': ['.csv'] }
            }
        ]);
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
