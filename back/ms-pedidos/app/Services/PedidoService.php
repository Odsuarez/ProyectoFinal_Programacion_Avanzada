<?php

namespace App\Services;

use App\Http\Comprobante;
use App\Http\Entrada;
use App\Models\Pedido;
use DomainException;
use Illuminate\Database\Capsule\Manager as Capsule;

final class PedidoService
{
    private const ESTADOS = ['pendiente', 'en_preparacion', 'entregado', 'pagado', 'cancelado'];

    public function listar(array $filtros)
    {
        $consulta = Pedido::withSum('detalles as cantidad_total_productos', 'cantidad');
        if (isset($filtros['estado'])) {
            $consulta->where('estado', $this->estado($filtros['estado']));
        }
        return $consulta->orderByDesc('id')->get();
    }

    public function buscar(int $id, bool $bloquear = false): Pedido
    {
        $consulta = Pedido::withSum('detalles as cantidad_total_productos', 'cantidad')->with('detalles');
        if ($bloquear) {
            $consulta->lockForUpdate();
        }
        $pedido = $consulta->find($id);
        if (!$pedido) {
            throw new DomainException('El pedido no existe.', 404);
        }
        return $pedido;
    }

    public function crear(array $datos): Pedido
    {
        $mesa = Comprobante::verificar('mesa', $datos['mesa'] ?? null);
        return Capsule::connection()->transaction(function () use ($mesa, $datos) {
            $pedido = Pedido::create([
                'mesa_id' => $mesa['id'],
                'fecha' => date('Y-m-d'),
                'hora' => date('H:i:s'),
                'subtotal' => '0.00',
                'total' => '0.00',
                'estado' => 'pendiente',
            ]);
            return $this->guardarProductos($pedido, $datos['productos'] ?? null);
        });
    }

    public function editarProductos(int $id, array $datos): Pedido
    {
        return Capsule::connection()->transaction(function () use ($id, $datos) {
            $pedido = $this->buscar($id, true);
            if (!in_array($pedido->estado, ['pendiente', 'en_preparacion'], true)) {
                throw new DomainException('Solo puedes editar productos de pedidos pendientes o en preparación.', 409);
            }
            return $this->guardarProductos($pedido, $datos['productos'] ?? null);
        });
    }

    public function cambiarEstado(int $id, $estado): Pedido
    {
        $estado = $this->estado($estado);
        return Capsule::connection()->transaction(function () use ($id, $estado) {
            $pedido = $this->buscar($id, true);
            if ($pedido->estado !== $estado && in_array($pedido->estado, ['pagado', 'cancelado'], true)) {
                throw new DomainException('El pedido ya se cerró.', 409);
            }
            $pedido->estado = $estado;
            $pedido->save();
            return $pedido;
        });
    }

    private function guardarProductos(Pedido $pedido, $productos): Pedido
    {
        if (!is_array($productos) || !$productos || !array_is_list($productos)) {
            throw new DomainException('Agrega al menos un producto al pedido.', 422);
        }

        $total = 0;
        $detalles = [];
        $actuales = $pedido->detalles()->get()->keyBy('producto_id');
        foreach ($productos as $linea) {
            if (!$linea instanceof \stdClass || !is_int($linea->cantidad ?? null) || $linea->cantidad < 1 || $linea->cantidad > 2147483647) {
                throw new DomainException('La cantidad de cada producto debe ser un entero mayor a cero.', 422);
            }
            $id = Entrada::id($linea->producto_id ?? null);
            $actual = $actuales->get($id);
            if ($actual) {
                $nombre = $actual->nombre_producto;
                $precio = $actual->precio_unitario;
            } else {
                $producto = Comprobante::verificar('producto', $linea->comprobante ?? null);
                if ((string) $producto['id'] !== (string) $id) {
                    throw new DomainException('El comprobante corresponde a otro producto.', 422);
                }
                $nombre = $producto['nombre'];
                $precio = $producto['precio'];
            }
            if (isset($detalles[$id])) {
                throw new DomainException('Incluye cada producto una sola vez y ajusta su cantidad.', 422);
            }
            $centavos = (int) str_replace('.', '', $precio);
            if ($centavos < 1 || $linea->cantidad > intdiv(9999999999 - $total, $centavos)) {
                throw new DomainException('El importe supera el límite permitido o el precio no es válido.', 422);
            }
            $subtotal = $centavos * $linea->cantidad;
            $total += $subtotal;
            $detalles[$id] = [
                'producto_id' => $id,
                'nombre_producto' => $nombre,
                'cantidad' => $linea->cantidad,
                'precio_unitario' => $precio,
                'subtotal' => number_format($subtotal / 100, 2, '.', ''),
            ];
        }

        $pedido->detalles()->delete();
        $pedido->detalles()->createMany(array_values($detalles));
        $pedido->subtotal = $pedido->total = number_format($total / 100, 2, '.', '');
        $pedido->save();
        return $this->buscar($pedido->id);
    }

    private function estado($valor): string
    {
        if (!in_array($valor, self::ESTADOS, true)) {
            throw new DomainException('El estado del pedido no es válido.', 422);
        }
        return $valor;
    }
}
