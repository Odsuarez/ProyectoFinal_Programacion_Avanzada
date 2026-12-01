<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

final class DetallePedido extends Model
{
    protected $table = 'detalles_pedidos';
    protected $fillable = ['producto_id', 'nombre_producto', 'cantidad', 'precio_unitario', 'subtotal'];
    protected $casts = ['cantidad' => 'integer', 'precio_unitario' => 'decimal:2', 'subtotal' => 'decimal:2'];
}
