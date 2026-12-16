class ProducaoController extends Controller
{
    execute()
    {
        let categoria = String((this.params && this.params.categoria) || '').toLowerCase();
        if (categoria !== 'habitacao' && categoria !== 'infra')
        {
            window.location.hash = '#/producao/habitacao';
            return;
        }
        new ProducaoView(Object.assign({}, this.params, { categoria: categoria }));
    }
}
