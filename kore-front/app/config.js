/**
 * Configuração central da SPA LeanApp Controle (Kore Framework).
 * Define rotas hash e itens do menu lateral renderizados no LeanAppRenderer.
 */
const KoreConfig = {
    API_URL: 'http://localhost:8000/',
    APP_NAME: 'LeanApp Controle',

    ROUTES: [
        { url: '', controller: 'DashboardController' },
        { url: 'dashboard', controller: 'DashboardController' },
        { url: 'producao', controller: 'ProducaoController' },
        { url: 'obras', controller: 'ObrasController' }
    ],

    MENU: [
        { title: 'Visão Geral', url: '#/dashboard', icon: 'bi-speedometer2' },
        { title: 'Produção', url: '#/producao', icon: 'bi-bricks' },
        { title: 'Bases e Obras', url: '#/obras', icon: 'bi-building' }
    ]
};
