<?php

require_once __DIR__ . '/../../kore/Controller.php';
require_once __DIR__ . '/../../kore/Model.php';

/**
 * Controller REST de Bases Operacionais (ex.: MC3, IGN).
 */
class Bases extends Controller
{
    /**
     * Lista todas as bases ou retorna uma base específica por ID.
     */
    public function get($id = null)
    {
        if ($id)
        {
            $stmt = Model::query("SELECT * FROM bases WHERE id = ? LIMIT 1", [(int) $id]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row)
            {
                return $this->error('Base não encontrada.', 404);
            }
            return $this->json($row);
        }

        $apenasAtivas = $this->request->get('ativo');
        if ($apenasAtivas !== null && $apenasAtivas !== '')
        {
            $stmt = Model::query("SELECT * FROM bases WHERE ativo = ? ORDER BY codigo ASC", [(int) $apenasAtivas]);
        }
        else
        {
            $stmt = Model::query("SELECT * FROM bases ORDER BY codigo ASC");
        }

        return $this->json($stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    /**
     * Cria uma nova base operacional.
     */
    public function post()
    {
        $data = $this->request->input();
        $codigo = strtoupper(trim((string) ($data['codigo'] ?? '')));
        $nome = trim((string) ($data['nome'] ?? ''));

        if ($codigo === '' || $nome === '')
        {
            return $this->error('Informe o código e o nome da base.', 422);
        }

        $dup = Model::query("SELECT id FROM bases WHERE codigo = ? LIMIT 1", [$codigo])->fetch(PDO::FETCH_ASSOC);
        if ($dup)
        {
            return $this->error('Já existe uma base cadastrada com este código.', 409);
        }

        $ativo = isset($data['ativo']) ? (int) $data['ativo'] : 1;
        $logoPath = $this->salvarLogoBase64($data['logo_base64'] ?? '', $codigo);

        Model::query(
            "INSERT INTO bases (codigo, nome, logo_path, ativo) VALUES (?, ?, ?, ?)",
            [$codigo, $nome, $logoPath, $ativo]
        );

        $created = Model::query("SELECT * FROM bases WHERE codigo = ? LIMIT 1", [$codigo])->fetch(PDO::FETCH_ASSOC);
        return $this->json(['message' => 'Base cadastrada com sucesso!', 'data' => $created], 201);
    }

    /**
     * Atualiza uma base existente.
     */
    public function put($id = null)
    {
        if (!$id)
        {
            return $this->error('ID da base não informado.', 400);
        }

        $atual = Model::query("SELECT * FROM bases WHERE id = ? LIMIT 1", [(int) $id])->fetch(PDO::FETCH_ASSOC);
        if (!$atual)
        {
            return $this->error('Base não encontrada.', 404);
        }

        $data = $this->request->input();
        $codigo = strtoupper(trim((string) ($data['codigo'] ?? '')));
        $nome = trim((string) ($data['nome'] ?? ''));
        $ativo = isset($data['ativo']) ? (int) $data['ativo'] : 1;

        if ($codigo === '' || $nome === '')
        {
            return $this->error('Informe o código e o nome da base.', 422);
        }

        $logoPath = $atual['logo_path'] ?? null;
        if (!empty($data['remover_logo']))
        {
            $this->removerArquivoLogo($logoPath);
            $logoPath = null;
        }
        elseif (!empty($data['logo_base64']))
        {
            $novaLogo = $this->salvarLogoBase64($data['logo_base64'], $codigo);
            if ($novaLogo)
            {
                $this->removerArquivoLogo($logoPath);
                $logoPath = $novaLogo;
            }
        }

        Model::query(
            "UPDATE bases SET codigo = ?, nome = ?, logo_path = ?, ativo = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            [$codigo, $nome, $logoPath, $ativo, (int) $id]
        );

        $updated = Model::query("SELECT * FROM bases WHERE id = ? LIMIT 1", [(int) $id])->fetch(PDO::FETCH_ASSOC);
        return $this->json(['message' => 'Base atualizada com sucesso!', 'data' => $updated]);
    }

    /**
     * Remove uma base (bloqueia se houver obras vinculadas).
     */
    public function delete($id = null)
    {
        if (!$id)
        {
            return $this->error('ID da base não informado.', 400);
        }

        $vinc = Model::query("SELECT COUNT(*) AS total FROM obras WHERE base_id = ?", [(int) $id])->fetch(PDO::FETCH_ASSOC);
        if ((int) ($vinc['total'] ?? 0) > 0)
        {
            return $this->error('Não é possível excluir uma base que possui obras vinculadas.', 409);
        }

        $atual = Model::query("SELECT logo_path FROM bases WHERE id = ? LIMIT 1", [(int) $id])->fetch(PDO::FETCH_ASSOC);
        if ($atual && !empty($atual['logo_path']))
        {
            $this->removerArquivoLogo($atual['logo_path']);
        }

        Model::query("DELETE FROM bases WHERE id = ?", [(int) $id]);
        return $this->json(['message' => 'Base removida com sucesso.']);
    }

    private function salvarLogoBase64(string $base64, string $codigo): ?string
    {
        if ($base64 === '')
        {
            return null;
        }

        if (!preg_match('/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i', $base64, $matches))
        {
            return null;
        }

        $rawExt = strtolower($matches[1]);
        $ext = $rawExt === 'jpeg' ? 'jpg' : ($rawExt === 'svg+xml' ? 'svg' : $rawExt);
        $raw = base64_decode(substr($base64, strpos($base64, ',') + 1));
        if ($raw === false)
        {
            return null;
        }

        $uploadDir = __DIR__ . '/../../uploads/bases';
        if (!is_dir($uploadDir))
        {
            mkdir($uploadDir, 0775, true);
        }

        $slug = preg_replace('/[^a-z0-9_-]+/i', '_', strtolower($codigo)) ?: 'base';
        $fileName = 'logo_' . $slug . '_' . uniqid() . '.' . $ext;
        file_put_contents($uploadDir . '/' . $fileName, $raw);

        return 'uploads/bases/' . $fileName;
    }

    private function removerArquivoLogo(?string $relPath): void
    {
        if (!$relPath)
        {
            return;
        }
        $fullPath = __DIR__ . '/../../' . $relPath;
        if (file_exists($fullPath))
        {
            @unlink($fullPath);
        }
    }
}
