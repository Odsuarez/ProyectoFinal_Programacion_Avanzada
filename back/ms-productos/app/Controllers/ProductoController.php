<?php

namespace App\Controllers;

use App\Http\Comprobante;
use App\Http\Entrada;
use App\Http\Json;
use App\Models\Categoria;
use App\Services\ProductoService;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;

final class ProductoController
{
    private ProductoService $servicio;

    public function __construct()
    {
        $this->servicio = new ProductoService();
    }

    public function categorias(ServerRequestInterface $request, ResponseInterface $response): ResponseInterface
    {
        return Json::responder($response, ['categorias' => Categoria::orderBy('nombre')->get()]);
    }

    public function listar(ServerRequestInterface $request, ResponseInterface $response): ResponseInterface
    {
        return Json::responder($response, ['productos' => $this->servicio->listar($request->getQueryParams())]);
    }

    public function buscar(ServerRequestInterface $request, ResponseInterface $response, array $args): ResponseInterface
    {
        $producto = $this->servicio->buscar(Entrada::id($args['id']));
        $comprobante = null;
        if ($producto->disponible) {
            $comprobante = Comprobante::crear('producto', [
                'id' => $producto->id,
                'nombre' => $producto->nombre,
                'precio' => $producto->precio,
            ]);
        }
        return Json::responder($response, ['producto' => $producto, 'comprobante_pedido' => $comprobante]);
    }

    public function crear(ServerRequestInterface $request, ResponseInterface $response): ResponseInterface
    {
        $producto = $this->servicio->guardar(Entrada::cuerpo($request));
        return Json::responder($response, ['mensaje' => 'Producto creado.', 'producto' => $producto], 201);
    }

    public function editar(ServerRequestInterface $request, ResponseInterface $response, array $args): ResponseInterface
    {
        $producto = $this->servicio->guardar(Entrada::cuerpo($request), Entrada::id($args['id']));
        return Json::responder($response, ['mensaje' => 'Producto actualizado.', 'producto' => $producto]);
    }

    public function eliminar(ServerRequestInterface $request, ResponseInterface $response, array $args): ResponseInterface
    {
        $this->servicio->eliminar(Entrada::id($args['id']));
        return Json::responder($response, ['mensaje' => 'Producto eliminado.']);
    }
}
