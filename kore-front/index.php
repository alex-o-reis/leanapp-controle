<?php
require_once __DIR__ . '/environment.php';
$version = 'v=' . KORE_VERSION;
?>
<!DOCTYPE html>
<html lang="pt-br">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>App Lean — Módulo Controle</title>
    <link rel="icon" type="image/svg+xml" href="templates/leanapp/img/favicon.svg">

    <!-- Bootstrap 5.3, Bootstrap Icons & DataTables -->
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css">
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css">
    <link rel="stylesheet" href="https://cdn.datatables.net/2.1.8/css/dataTables.bootstrap5.min.css">

    <!-- Identidade Visual LeanApp (LeanAppRenderer) -->
    <link rel="stylesheet" href="templates/leanapp/css/tokens.css?<?=$version?>">
    <link rel="stylesheet" href="templates/leanapp/css/smart-box.css?<?=$version?>">
    <link rel="stylesheet" href="templates/leanapp/css/leanapp-theme.css?<?=$version?>">
</head>
<body>
    <div class="conteudo-principal">
        <!-- Template LeanApp carregado dinamicamente -->
    </div>

    <!-- Scripts Core Vendors -->
    <script src="https://code.jquery.com/jquery-3.7.1.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
    <script src="https://cdn.datatables.net/2.1.8/js/dataTables.min.js"></script>
    <script src="https://cdn.datatables.net/2.1.8/js/dataTables.bootstrap5.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/chartjs-plugin-datalabels@2.2.0/dist/chartjs-plugin-datalabels.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>

    <!-- Kore Framework (kore/ — NUNCA modificar) -->
    <script src="kore/js/kore.js?<?=$version?>"></script>
    <script src="kore/js/cookies.js?<?=$version?>"></script>
    <script src="kore/js/Style.js?<?=$version?>"></script>
    <script src="kore/renderers/base-renderer.js?<?=$version?>"></script>
    <script src="kore/renderers/bootstrap.js?<?=$version?>"></script>
    <script src="kore/js/ui.js?<?=$version?>"></script>

    <script src="kore/js/kodey-charts.js?<?=$version?>"></script>
    <script src="kore/js/smartbox.js?<?=$version?>"></script>
    <script src="kore/js/model.js?<?=$version?>"></script>
    <script src="kore/js/datatable.js?<?=$version?>"></script>
    <script src="kore/js/controller.js?<?=$version?>"></script>
    <script src="kore/js/view.js?<?=$version?>"></script>
    <script src="kore/js/template.js?<?=$version?>"></script>
    <script src="kore/js/router.js?<?=$version?>"></script>

    <!-- Configuração da Aplicação (app/config.js) e Ambiente -->
    <script src="app/config.js?<?=$version?>"></script>
    <script>
        window.KoreEnv = <?=json_encode([
            'API_URL' => KORE_API_URL,
            'TENANT_MODE' => TENANT_MODE,
            'TENANT_NAME' => TENANT_NAME,
            'IS_TENANT_SUBDOMAIN' => IS_TENANT_SUBDOMAIN,
            'TENANT_OVERRIDE' => TENANT_OVERRIDE,
            'IS_LOCAL' => IS_LOCAL,
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)?>;
        if (typeof KoreConfig !== 'undefined')
        {
            KoreConfig.API_URL = window.KoreEnv.API_URL;
            KoreConfig.TENANT = window.KoreEnv.TENANT_NAME;
            KoreConfig.TENANT_MODE = window.KoreEnv.TENANT_MODE;
        }
    </script>

    <!-- Auto-inclusão dos módulos da aplicação (app/) -->
    <?php
    function includeUserScripts($dir, $version)
    {
        if (!is_dir($dir))
        {
            return;
        }
        $files = scandir($dir);
        foreach ($files as $file)
        {
            if ($file === '.' || $file === '..')
            {
                continue;
            }
            $path = $dir . '/' . $file;
            if (is_dir($path))
            {
                includeUserScripts($path, $version);
            }
            elseif (pathinfo($path, PATHINFO_EXTENSION) === 'js')
            {
                $relative = str_replace('\\', '/', $path);
                echo "<script src=\"$relative?$version\"></script>\n";
            }
        }
    }
    includeUserScripts('app/renderers', $version);
    includeUserScripts('app/services', $version);
    includeUserScripts('app/models', $version);
    includeUserScripts('app/controllers', $version);
    includeUserScripts('app/views', $version);
    ?>

    <script>
        // Inicialização do Template LeanApp e Router do Kore
        jQuery(document).ready(function()
        {
            let templateLoader = new Template();
            templateLoader.getTemplate('main', 'templates/leanapp/template.html?<?=$version?>', function(html)
            {
                jQuery('.conteudo-principal').html(html);

                // Toggle da sidebar (recolhe no desktop e abre/fecha no mobile)
                jQuery(document).on('click', '#leanapp-toggle-sidebar', function()
                {
                    if (window.innerWidth >= 992)
                    {
                        jQuery('.leanapp-wrapper').toggleClass('sidebar-collapsed');
                    }
                    else
                    {
                        jQuery('#leanapp-sidebar').toggleClass('sidebar-open');
                    }
                });

                // Fecha sidebar mobile ao clicar em um item de menu
                jQuery(document).on('click', '#leanapp-sidebar .kore-menu-container a', function()
                {
                    jQuery('#leanapp-sidebar').removeClass('sidebar-open');
                });

                // Inicializa o roteador SPA do Kore e monta o menu lateral
                router.init(KoreConfig.ROUTES, KoreConfig.MENU);
                router.afterEach(function()
                {
                    window.scrollTo({ top: 0, behavior: 'instant' });
                });
                jQuery('.kore-menu-container').html(router.createMenu(KoreConfig.MENU));
            });
        });
    </script>
</body>
</html>
