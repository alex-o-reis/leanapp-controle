<?php

require_once __DIR__ . '/../../kore/Model.php';
require_once __DIR__ . '/../traits/ProducaoLancamentoTrait.php';

class ProducaoLancamento extends Model
{
    use ProducaoLancamentoTrait;

    protected static $table = 'producao_lancamentos';
    protected static $primary_key = 'id';
}
