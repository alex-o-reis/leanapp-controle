class DashboardController extends Controller
{
    execute()
    {
        new DashboardView(this.params);
    }
}
