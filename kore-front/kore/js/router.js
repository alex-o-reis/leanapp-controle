/**
 * Router — Single Page Application Routing Engine para Kore Framework.
 *
 * Suporta rotas hash com parâmetros dinâmicos (`:id`), query strings (`?chave=valor`),
 * menus com submenus hierárquicos e hooks opcionais de navegação (`beforeEach` / `afterEach`)
 * para que cada aplicação implemente autenticação, RBAC ou auditoria sem alterar o framework.
 */
class Router
{
    /**
     * Inicializa a instância do roteador SPA.
     */
    constructor()
    {
        this.routes = [];
        this.menu = [];
        this.currentHash = '';
        this.params = {};
        this.beforeGuards = [];
        this.afterHooks = [];
    }

    /**
     * Registra um guard opcional executado antes do dispatch de cada rota.
     *
     * O callback recebe `{ hash, fullHash, path, segments, query, route, params }`:
     * - Retornar `false` cancela a navegação atual.
     * - Retornar uma string iniciada por `#` redireciona (`window.location.hash = resultado`).
     * - Retornar `true` ou `undefined` permite o prosseguimento normal.
     *
     * @param {Function} guardFn Função de guarda de navegação.
     * @returns {Function} Função para remover o guard registrado.
     */
    beforeEach(guardFn)
    {
        if (typeof guardFn !== 'function')
        {
            return () => {};
        }
        this.beforeGuards.push(guardFn);
        return () =>
        {
            this.beforeGuards = this.beforeGuards.filter(fn => fn !== guardFn);
        };
    }

    /**
     * Registra um hook opcional executado após o dispatch bem-sucedido de uma rota.
     *
     * @param {Function} hookFn Função executada após a rota ser despachada.
     * @returns {Function} Função para remover o hook registrado.
     */
    afterEach(hookFn)
    {
        if (typeof hookFn !== 'function')
        {
            return () => {};
        }
        this.afterHooks.push(hookFn);
        return () =>
        {
            this.afterHooks = this.afterHooks.filter(fn => fn !== hookFn);
        };
    }

    /**
     * Inicializa rotas, menu lateral e hooks opcionais do roteador.
     *
     * @param {Array<Object>} [routes=[]] Lista de rotas `{ url, controller }`.
     * @param {Array<Object>} [menu=[]] Estrutura do menu lateral.
     * @param {Object} [options={}] Opções adicionais (`beforeEach`, `afterEach`).
     */
    init(routes = [], menu = [], options = {})
    {
        this.routes = routes;
        this.menu = menu;
        if (options && typeof options.beforeEach === 'function')
        {
            this.beforeEach(options.beforeEach);
        }
        if (options && typeof options.afterEach === 'function')
        {
            this.afterEach(options.afterEach);
        }

        let self = this;

        window.addEventListener('hashchange', function()
        {
            self.executeRoute();
        });

        jQuery(document).ready(function()
        {
            self.executeRoute();
            if (typeof smartbox_bindEvents === 'function')
            {
                smartbox_bindEvents();
            }
        });
    }

    /**
     * Obtém o hash atual normalizado sem barras finais extras.
     *
     * @returns {string} Hash normalizado (ex.: `#/kanban`).
     */
    getHash()
    {
        let hash = window.location.hash || '#/';
        return hash.replace(/\/+$/, '') || '#';
    }

    /**
     * Resolve a rota correspondente ao hash atual, executa os guards `beforeEach`,
     * despacha o controller e aciona os hooks `afterEach`.
     */
    executeRoute()
    {
        let rawHash = this.getHash();
        let fullHash = rawHash;
        let queryPart = '';
        if (fullHash.includes('?'))
        {
            let hashParts = fullHash.split('?');
            fullHash = hashParts[0];
            queryPart = hashParts[1];
        }

        let path = fullHash.replace(/^#\/?/, '').trim();
        let segments = path ? path.split('/') : [];

        // Pré-resolve a rota e os parâmetros antes de invocar os guards
        let matchedRoute = null;
        let matchedParams = {};

        for (let route of this.routes)
        {
            let routePattern = route.url.replace(/^#\/?/, '').trim();
            let routeSegments = routePattern ? routePattern.split('/') : [];

            if (routeSegments.length === segments.length)
            {
                let match = true;
                let params = {};

                for (let i = 0; i < routeSegments.length; i++)
                {
                    if (routeSegments[i].startsWith(':'))
                    {
                        let paramName = routeSegments[i].substring(1);
                        params[paramName] = segments[i];
                    }
                    else if (routeSegments[i].toLowerCase() !== segments[i].toLowerCase())
                    {
                        match = false;
                        break;
                    }
                }

                if (match)
                {
                    if (queryPart)
                    {
                        try
                        {
                            let qParams = new URLSearchParams(queryPart);
                            for (let [k, v] of qParams.entries())
                            {
                                params[k] = v;
                            }
                        }
                        catch (e) {}
                    }
                    matchedRoute = route;
                    matchedParams = params;
                    break;
                }
            }
        }

        let navContext = {
            hash: rawHash,
            fullHash: fullHash,
            path: path,
            segments: segments,
            query: queryPart,
            route: matchedRoute,
            params: matchedParams
        };

        // Executa guards opcionais registrados pela aplicação (`router.beforeEach`)
        for (let guard of this.beforeGuards)
        {
            let decision = guard(navContext);
            if (decision === false)
            {
                return;
            }
            if (typeof decision === 'string' && decision.startsWith('#'))
            {
                if (this.getHash() !== decision)
                {
                    window.location.hash = decision;
                }
                return;
            }
        }

        this.currentHash = rawHash;

        if (matchedRoute)
        {
            this.params = matchedParams;
            this.dispatch(matchedRoute.controller, matchedParams);
            if (jQuery('.kore-menu-container').length)
            {
                jQuery('.kore-menu-container').html(this.createMenu());
            }
            for (let hook of this.afterHooks)
            {
                try
                {
                    hook(navContext);
                }
                catch (e)
                {
                    console.error('Erro em router.afterEach:', e);
                }
            }
            return;
        }

        Controller.route404();
    }

    /**
     * Instancia e executa o controller configurado para a rota atual.
     *
     * @param {string} controllerClass Nome global da classe do controller.
     * @param {Object} params Parâmetros extraídos da rota e da query string.
     */
    dispatch(controllerClass, params)
    {
        let cls = typeof window[controllerClass] === 'function' ? window[controllerClass] : null;
        if (!cls)
        {
            try
            {
                cls = Function('return typeof ' + controllerClass + ' !== "undefined" ? ' + controllerClass + ' : null')();
            }
            catch (e) {}
        }

        if (typeof cls === 'function')
        {
            let instance = new cls(params);
            instance.execute();
        }
        else
        {
            console.error('Controller class ' + controllerClass + ' not found!');
            Controller.route404();
        }
    }

    /**
     * Gera o HTML do menu lateral com suporte a submenus e estado ativo dinâmico.
     *
     * @param {Array<Object>|null} [menuList=null] Lista opcional de itens (usa `this.menu` por padrão).
     * @returns {string} HTML dos itens de navegação `<li>`.
     */
    createMenu(menuList = null)
    {
        let items = menuList || this.menu || [];
        let html = '';
        let currentHash = this.getHash();

        for (let item of items)
        {
            if (item.type === 'submenu' && item.children && item.children.length)
            {
                let isParentActive = currentHash.startsWith(item.url);
                let subItemsHtml = item.children.map(sub =>
                {
                    let isSubActive = currentHash === sub.url || (sub.tab && currentHash.includes('tab=' + sub.tab));
                    return `
                        <li class="nav-item">
                            <a href="${sub.url}" class="nav-link py-1 ps-4 ${isSubActive ? 'active' : ''}" style="font-size: 0.82rem; color: #adb5bd;">
                                <i class="bi ${sub.icon || 'bi-circle'} me-2" style="font-size: 0.75rem;"></i>
                                <span>${sub.title}</span>
                            </a>
                        </li>
                    `;
                }).join('');

                html += `
                <li class="nav-item">
                    <a href="${item.url}" class="nav-link d-flex align-items-center justify-content-between ${isParentActive ? 'active' : ''}">
                        <div>
                            <i class="bi ${item.icon} me-2"></i>
                            <span>${item.title}</span>
                        </div>
                        <i class="bi bi-chevron-down" style="font-size: 0.7rem; opacity: 0.7;"></i>
                    </a>
                    <ul class="nav flex-column ps-2 mb-1">
                        ${subItemsHtml}
                    </ul>
                </li>`;
            }
            else
            {
                let isActive = currentHash === item.url;
                html += `
                <li class="nav-item">
                    <a href="${item.url}" class="nav-link ${isActive ? 'active' : ''}">
                        <i class="bi ${item.icon} me-2"></i>
                        <span>${item.title}</span>
                    </a>
                </li>`;
            }
        }
        return html;
    }
}

var router = new Router();
