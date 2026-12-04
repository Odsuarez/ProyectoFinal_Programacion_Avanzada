<?php

namespace App\Http;

use DomainException;

final class Comprobante
{
    public static function crear(string $tipo, array $datos): string
    {
        $datos['vence'] = time() + ($tipo === 'mesa' ? 15 : 120);
        $contenido = base64_encode(json_encode($datos, JSON_THROW_ON_ERROR));
        return $contenido . '.' . Token::firmar('pedido:' . $tipo . ':' . $contenido);
    }

    public static function verificar(string $tipo, $valor): array
    {
        $mensaje = 'El comprobante de ' . $tipo . ' no es válido o venció. Consulta el registro nuevamente.';
        if (!is_string($valor) || strlen($valor) > 2048) {
            throw new DomainException($mensaje, 422);
        }

        $partes = explode('.', $valor, 2);
        if (count($partes) !== 2 || !hash_equals(Token::firmar('pedido:' . $tipo . ':' . $partes[0]), $partes[1])) {
            throw new DomainException($mensaje, 422);
        }

        $datos = json_decode(base64_decode($partes[0]), true);
        if (!is_array($datos) || ($datos['vence'] ?? 0) <= time()) {
            throw new DomainException($mensaje, 422);
        }
        return $datos;
    }
}
