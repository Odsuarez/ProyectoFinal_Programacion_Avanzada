<?php

namespace App\Http;

final class Token
{
    public static function crear(string $usuario): string
    {
        return self::emitir($usuario, 'sesion:', 1800);
    }

    public static function acceso(string $usuario): string
    {
        return self::emitir($usuario, 'acceso:', 30);
    }

    private static function emitir(string $usuario, string $tipo, int $duracion): string
    {
        $vence = time() + $duracion;
        $numeroAleatorio = bin2hex(random_bytes(16));
        $datos = $usuario . '.' . $vence . '.' . $numeroAleatorio;
        return $datos . '.' . self::firmar($tipo . $datos);
    }

    public static function leer(string $cabecera): ?string
    {
        if (substr($cabecera, 0, 7) !== 'Bearer ' || strlen($cabecera) > 145) {
            return null;
        }

        $token = substr($cabecera, 7);
        $partes = explode('.', $token);
        if (count($partes) !== 4) {
            return null;
        }

        [$usuario, $vence, $numeroAleatorio, $firma] = $partes;
        if (!ctype_digit($usuario) || $usuario[0] === '0' || strlen($usuario) > 20
            || !ctype_digit($vence) || strlen($vence) > 12 || (int) $vence <= time()
            || strlen($numeroAleatorio) !== 32 || !ctype_xdigit($numeroAleatorio)
            || strlen($firma) !== 64) {
            return null;
        }

        $datos = $usuario . '.' . $vence . '.' . $numeroAleatorio;
        if (!hash_equals(self::firmar('sesion:' . $datos), $firma)) {
            return null;
        }
        return $token;
    }

    private static function firmar(string $datos): string
    {
        $archivo = __DIR__ . '/../Config/auth.local.php';
        if (!is_file($archivo)) {
            throw new \RuntimeException('Falta el archivo app/Config/auth.local.php.');
        }

        $clave = require $archivo;
        if (!is_string($clave) || strlen($clave) < 32) {
            throw new \RuntimeException('La clave de auth.local.php debe tener al menos 32 caracteres.');
        }
        return hash_hmac('sha256', $datos, $clave);
    }
}
