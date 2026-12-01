<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

final class Pedido extends Model
{
    protected $table = 'pedidos';
    protected $fillable = ['mesa_id', 'fecha', 'hora', 'subtotal', 'total', 'estado'];
    protected $casts = ['subtotal' => 'decimal:2', 'total' => 'decimal:2', 'cantidad_total_productos' => 'integer'];

    public function detalles(): HasMany
    {
        return $this->hasMany(DetallePedido::class, 'pedido_id');
    }
}
