/**
 * Configuração central da SPA LeanApp Controle (Kore Framework).
 * Define rotas hash e itens do menu lateral renderizados no LeanAppRenderer.
 */
const KoreConfig = {
    API_URL: 'http://localhost:8000/',
    APP_NAME: 'App Lean — Módulo Controle',

    ROUTES: [
        { url: '', controller: 'DashboardController' },
        { url: 'dashboard', controller: 'DashboardController' },
        { url: 'producao', controller: 'ProducaoController' },
        { url: 'producao/:categoria', controller: 'ProducaoController' },
        { url: 'obras', controller: 'ObrasController' }
    ],

    MENU: [
        { title: 'Visão Geral', url: '#/dashboard', icon: 'bi-speedometer2' },
        {
            title: 'Produção',
            url: '#/producao',
            icon: 'bi-bricks',
            type: 'submenu',
            children: [
                { title: 'Consolidado', url: '#/producao/todas', icon: 'bi-grid-1x2-fill' },
                { title: 'Habitação', url: '#/producao/habitacao', icon: 'bi-house-door-fill' },
                { title: 'Infra', url: '#/producao/infra', icon: 'bi-signpost-split-fill' },
                { title: 'Lançamento de Produção', url: '#/producao/lancamento', icon: 'bi-pencil-square' },
                { title: 'Produção Lançada', url: '#/producao/lancada', icon: 'bi-calendar2-range-fill' },
                { title: 'Cadastro de Grade', url: '#/producao/grades', icon: 'bi-table' }
            ]
        },
        { title: 'Bases e Obras', url: '#/obras', icon: 'bi-building' }
    ]
};
