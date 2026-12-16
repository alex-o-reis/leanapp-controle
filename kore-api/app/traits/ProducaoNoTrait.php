<?php

/**
 * Auto-generated Trait for table `producao_nos` by Kore ModelGenerator.
 * DO NOT EDIT MANUALLY.
 */
trait ProducaoNoTrait
{
    public $ID;
    public $OBRA_ID;
    public $CATEGORIA;
    public $PARENT_ID;
    public $CODIGO;
    public $NOME;
    public $STATUS = 'nao_iniciado';
    public $PROGRESSO = 0.00;
    public $ORDEM = 0;
    public $OBSERVACOES;
    public $CREATED_AT;
    public $UPDATED_AT;
    public $CODIGO_COMPOSICAO;
    public $UNIDADE;
    public $VALOR_ORCADO = 0.00;
    public $VALOR_MEDIDO_ACUMULADO = 0.00;
    public $VALOR_MEDIDO_MES = 0.00;
    public $COMPETENCIA;
    public $QUANTIDADE_TOTAL = 0.0000;
    public $QTD_DIVISAO = 1.0000;
    public $QTD_POR_APTO_REAL;
    public $QUANTIDADE_REVISADA;
    public $DADOS_EXTRAS_JSON;
}
