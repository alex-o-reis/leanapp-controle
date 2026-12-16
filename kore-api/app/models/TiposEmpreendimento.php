<?php

require_once __DIR__ . '/../../kore/Model.php';
require_once __DIR__ . '/../traits/TiposEmpreendimentoTrait.php';

class TiposEmpreendimento extends Model
{
    use TiposEmpreendimentoTrait;

    protected static $table = 'tipos_empreendimento';
    protected static $primary_key = 'id';
}
