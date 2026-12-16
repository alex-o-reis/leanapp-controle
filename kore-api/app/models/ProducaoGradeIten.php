<?php

require_once __DIR__ . '/../../kore/Model.php';
require_once __DIR__ . '/../traits/ProducaoGradeItenTrait.php';

class ProducaoGradeIten extends Model
{
    use ProducaoGradeItenTrait;

    protected static $table = 'producao_grade_itens';
    protected static $primary_key = 'id';
}
