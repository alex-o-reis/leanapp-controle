<?php

require_once __DIR__ . '/../../kore/Controller.php';
require_once __DIR__ . '/../../kore/TenantContext.php';

class Index extends Controller
{
    public function get(...$args)
    {
        return $this->json([
            'framework' => 'Kore Framework (KKF)',
            'version' => '1.0.0',
            'status' => 'online',
            'tenant_mode' => TenantContext::mode(),
            'tenant' => TenantContext::id(),
            'timestamp' => date('Y-m-d H:i:s'),
            'docs' => 'Consulte /skills/kore-framework ou README.md'
        ]);
    }
}
