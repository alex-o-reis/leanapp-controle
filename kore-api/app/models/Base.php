<?php

require_once __DIR__ . '/../../kore/Model.php';
require_once __DIR__ . '/../traits/BaseTrait.php';

class Base extends Model
{
    use BaseTrait;

    protected static $table = 'bases';
    protected static $primary_key = 'id';
}
