<?php

require_once __DIR__ . '/../../kore/Controller.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Controller REST do Dashboard inicial do LeanApp Controle.
 * Retorna indicadores consolidados de Bases e Obras para a Visão Geral.
 */
class Dashboard extends Controller
{
    /**
     * Retorna KPIs gerais, resumo por Base e lista de obras ativas.
     */
    public function get()
    {
        $totalBases = (int) Model::query("SELECT COUNT(*) FROM bases")->fetchColumn();
        $basesAtivas = (int) Model::query("SELECT COUNT(*) FROM bases WHERE ativo = 1")->fetchColumn();
        $totalObras = (int) Model::query("SELECT COUNT(*) FROM obras")->fetchColumn();
        $obrasAtivas = (int) Model::query("SELECT COUNT(*) FROM obras WHERE ativo = 1")->fetchColumn();

        $porBase = Model::query(
            "SELECT b.id, b.codigo, b.nome, b.logo_path, b.ativo,
                    COUNT(o.id) AS total_obras,
                    SUM(CASE WHEN o.ativo = 1 THEN 1 ELSE 0 END) AS obras_ativas
             FROM bases b
             LEFT JOIN obras o ON o.base_id = b.id
             GROUP BY b.id, b.codigo, b.nome, b.logo_path, b.ativo
             ORDER BY b.codigo ASC"
        )->fetchAll(PDO::FETCH_ASSOC);

        $obrasRecentes = Model::query(
            "SELECT o.*, b.codigo AS base_codigo, b.nome AS base_nome
             FROM obras o
             LEFT JOIN bases b ON b.id = o.base_id
             ORDER BY b.codigo ASC, o.nome ASC"
        )->fetchAll(PDO::FETCH_ASSOC);

        return $this->json([
            'resumo' => [
                'total_bases' => $totalBases,
                'bases_ativas' => $basesAtivas,
                'total_obras' => $totalObras,
                'obras_ativas' => $obrasAtivas,
            ],
            'por_base' => $porBase,
            'obras' => $obrasRecentes,
        ]);
    }
}
