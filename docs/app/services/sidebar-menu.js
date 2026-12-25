/**
 * LeanAppSidebar — Aprimora os submenus retráteis da sidebar do LeanApp
 * sem alterar os arquivos do núcleo (kore-front/kore/).
 */
class LeanAppSidebar
{
    /**
     * Inicializa observação de renderização do menu e eventos de expandir/recolher.
     */
    static init()
    {
        if (LeanAppSidebar._initialized)
        {
            return;
        }
        LeanAppSidebar._initialized = true;
        LeanAppSidebar.openState = {};

        // Atualiza o layout do submenu sempre que uma rota finalizar a renderização
        if (typeof router !== 'undefined' && typeof router.afterEach === 'function')
        {
            router.afterEach(function()
            {
                LeanAppSidebar.enhance();
            });
        }

        // Delega clique no cabeçalho do submenu para expandir/recolher sem navegar
        jQuery(document).off('click.leanAppSidebar').on(
            'click.leanAppSidebar',
            '.kore-menu-container .leanapp-submenu-toggle',
            function(e)
            {
                e.preventDefault();
                let $toggle = jQuery(this);
                let key = $toggle.attr('href') || 'submenu';
                let $group = $toggle.closest('.leanapp-submenu-group');
                let $list = $group.children('.leanapp-submenu-list');
                let isCurrentlyOpen = !$group.hasClass('is-collapsed');
                let nextOpen = !isCurrentlyOpen;

                LeanAppSidebar.openState[key] = nextOpen;
                $group.toggleClass('is-collapsed', !nextOpen);

                let $chevron = $toggle.find('.leanapp-submenu-chevron');
                $chevron
                    .toggleClass('bi-chevron-down', nextOpen)
                    .toggleClass('bi-chevron-right', !nextOpen);

                if (nextOpen)
                {
                    $list.stop(true, true).slideDown(150);
                }
                else
                {
                    $list.stop(true, true).slideUp(150);
                }
            }
        );

        // Observa a montagem inicial do template e recriações da .kore-menu-container
        jQuery(document).ready(function()
        {
            let target = document.querySelector('.conteudo-principal') || document.body;
            let observer = new MutationObserver(function()
            {
                let $menu = jQuery('.kore-menu-container');
                if ($menu.length && $menu.children().length && !$menu.data('leanAppEnhanced'))
                {
                    LeanAppSidebar.enhance();
                }
            });
            observer.observe(target, { childList: true, subtree: true });
            LeanAppSidebar.enhance();
        });
    }

    /**
     * Aplica estrutura visual retrátil (chevron à esquerda + indicador à direita + guia vertical)
     * sobre os submenus gerados pelo Router do Kore Framework, usando apenas UI.* e jQuery.
     */
    static enhance()
    {
        let $menu = jQuery('.kore-menu-container');
        if (!$menu.length)
        {
            return;
        }

        $menu.data('leanAppEnhanced', true);

        $menu.children('li.nav-item').each(function()
        {
            let $li = jQuery(this);
            let $subList = $li.children('ul.nav');
            if (!$subList.length)
            {
                return;
            }

            let $toggle = $li.children('a.nav-link');
            let key = $toggle.attr('href') || 'submenu';
            let iconClass = String($toggle.find('i.bi').first().attr('class') || '').trim();
            if (!iconClass || iconClass.indexOf('leanapp-submenu-chevron') !== -1)
            {
                iconClass = String($toggle.attr('data-origin-icon') || 'bi bi-folder2');
            }
            $toggle.attr('data-origin-icon', iconClass);
            let labelText = $toggle.find('span').first().text().trim() || $toggle.text().trim();

            $li.addClass('leanapp-submenu-group');
            $toggle.addClass('leanapp-submenu-toggle').removeClass('active');
            $subList.addClass('leanapp-submenu-list').removeClass('ps-2 mb-1');

            // Remove estilos inline do router para delegar ao leanapp-theme.css
            $subList.find('a.nav-link').each(function()
            {
                jQuery(this).removeAttr('style').removeClass('py-1 ps-4');
            });

            let hasActiveChild = $subList.find('a.nav-link.active').length > 0;
            if (hasActiveChild)
            {
                LeanAppSidebar.openState[key] = true;
            }
            let isOpen = LeanAppSidebar.openState[key] !== undefined ? LeanAppSidebar.openState[key] : hasActiveChild;

            $li.toggleClass('is-collapsed', !isOpen);
            if (isOpen)
            {
                $subList.show();
            }
            else
            {
                $subList.hide();
            }

            // Monta conteúdo do botão pai no padrão final App Lean (ícone + rótulo à esquerda, chevron à direita)
            let chevronClass = isOpen
                ? 'bi-chevron-down leanapp-submenu-chevron'
                : 'bi-chevron-right leanapp-submenu-chevron';
            let leftHtml = UI.div(
                'd-flex align-items-center gap-2',
                UI.element('i', { class: iconClass }) + UI.span('', AppApi.esc(labelText))
            );
            let rightHtml = UI.div(
                'd-flex align-items-center gap-2',
                (hasActiveChild ? UI.span('leanapp-submenu-dot') : '') +
                UI.icon(chevronClass)
            );

            $toggle.empty().append(leftHtml + rightHtml);
        });
    }
}

LeanAppSidebar.init();
