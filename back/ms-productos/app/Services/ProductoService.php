<?php

namespace App\Services;

use App\Http\Entrada;
use App\Models\Categoria;
use App\Models\Producto;
use DomainException;
use Illuminate\Database\Capsule\Manager as Capsule;
use Illuminate\Database\Eloquent\Collection;

final class ProductoService
{
    public function listar(array $filtros): Collection
    {
        $consulta = Producto::with('categoria');
        if (isset($filtros['categoria_id'])) {
            $consulta->where('categoria_id', Entrada::id($filtros['categoria_id']));
        }
        if (isset($filtros['disponible'])) {
            $valor = $filtros['disponible'];
            if (!in_array($valor, ['1', '0', 'true', 'false'], true)) {
                throw new DomainException('El filtro disponible debe ser true, false, 1 o 0.', 422);
            }
            $consulta->where('disponible', $valor === '1' || $valor === 'true');
        }
        return $consulta->orderBy('nombre')->get();
    }

    public function buscar(int $id): Producto
    {
        $producto = Producto::with('categoria')->find($id);
        if (!$producto) {
            throw new DomainException('El producto no existe.', 404);
        }
        return $producto;
    }

    public function guardar(array $datos, ?int $id = null): Producto
    {
        $datos = $this->validar($datos, $id === null);
        return Capsule::connection()->transaction(function () use ($datos, $id) {
            // El SQL original no tiene un índice único para nombres de producto.
            // Un mismo bloqueo ordena las altas y ediciones antes de buscar duplicados.
            Categoria::orderBy('id')->lockForUpdate()->first();

            $producto = $id === null ? new Producto() : Producto::whereKey($id)->lockForUpdate()->first();
            if (!$producto) {
                throw new DomainException('El producto no existe.', 404);
            }
            $producto->fill($datos);
            if (!Categoria::find($producto->categoria_id)) {
                throw new DomainException('La categoría no existe.', 422);
            }

            $duplicados = Producto::where('nombre', $producto->nombre);
            if ($id !== null) {
                $duplicados->where('id', '!=', $id);
            }
            if ($duplicados->exists()) {
                throw new DomainException('Ya existe un producto con ese nombre.', 409);
            }

            $producto->save();
            return $producto->load('categoria');
        });
    }

    public function eliminar(int $id): void
    {
        if (!Producto::whereKey($id)->delete()) {
            throw new DomainException('El producto no existe.', 404);
        }
    }

    private function validar(array $datos, bool $nuevo): array
    {
        $permitidos = ['nombre', 'descripcion', 'precio', 'disponible', 'categoria_id'];
        if (!$datos || array_diff(array_keys($datos), $permitidos)) {
            throw new DomainException('Envía campos válidos del producto.', 422);
        }
        if ($nuevo && (!isset($datos['nombre'], $datos['precio'], $datos['categoria_id']))) {
            throw new DomainException('El nombre, el precio y la categoría son obligatorios.', 422);
        }
        if (array_key_exists('nombre', $datos)) {
            if (!is_string($datos['nombre'])) {
                throw new DomainException('El nombre debe ser texto.', 422);
            }
            $datos['nombre'] = trim($datos['nombre']);
            if ($datos['nombre'] === '' || mb_strlen($datos['nombre']) > 150) {
                throw new DomainException('El nombre debe tener entre 1 y 150 caracteres.', 422);
            }
        }
        if (array_key_exists('precio', $datos)) {
            $precio = $datos['precio'];
            if ((!is_int($precio) && !is_float($precio)) || $precio <= 0
                || $precio > 99999999.99 || round($precio, 2) !== (float) $precio) {
                throw new DomainException('El precio debe ser mayor a cero y tener hasta dos decimales.', 422);
            }
        }
        if (array_key_exists('categoria_id', $datos)) {
            $datos['categoria_id'] = Entrada::id($datos['categoria_id']);
        }
        if (array_key_exists('disponible', $datos) && !is_bool($datos['disponible'])) {
            throw new DomainException('La disponibilidad debe ser true o false.', 422);
        }
        if ($nuevo && !array_key_exists('disponible', $datos)) {
            $datos['disponible'] = true;
        }
        if (isset($datos['descripcion']) && (!is_string($datos['descripcion']) || strlen($datos['descripcion']) > 65535)) {
            throw new DomainException('La descripción no es válida.', 422);
        }
        return $datos;
    }
}
