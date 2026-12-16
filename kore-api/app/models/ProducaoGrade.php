<?php

require_once __DIR__ . '/../../kore/Model.php';
require_once __DIR__ . '/../traits/ProducaoGradeTrait.php';

class ProducaoGrade extends Model
{
    use ProducaoGradeTrait;

    protected static $table = 'producao_grades';
    protected static $primary_key = 'id';
}
