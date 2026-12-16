class ProducaoController extends Controller
{
    execute()
    {
        new ProducaoView(this.params);
    }
}
