<?php

require_once __DIR__ . '/../../kore/Model.php';
require_once __DIR__ . '/../traits/ObraTrait.php';

class Obra extends Model
{
    use ObraTrait;

    protected static $table = 'obras';
    protected static $primary_key = 'id';
}
