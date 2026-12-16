<?php

require_once __DIR__ . '/../../kore/Model.php';
require_once __DIR__ . '/../traits/ProducaoNoTrait.php';

class ProducaoNo extends Model
{
    use ProducaoNoTrait;

    protected static $table = 'producao_nos';
    protected static $primary_key = 'id';
}
