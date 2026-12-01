<?php

namespace App\Controllers;

use App\Http\Entrada;
use App\Http\Json;
use App\Services\PedidoService;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;

final class PedidoController
{
    private PedidoService $servicio;

    public function __construct()
    {
        $this->servicio = new PedidoService();
    }

    public function listar(ServerRequestInterface $request, ResponseInterface $response): ResponseInterface
    {
        return Json::responder($response, ['pedidos' => $this->servicio->listar($request->getQueryParams())]);
    }

    public function buscar(ServerRequestInterface $request, ResponseInterface $response, array $args): ResponseInterface
    {
        return Json::responder($response, ['pedido' => $this->servicio->buscar(Entrada::id($args['id']))]);
    }

    public function crear(ServerRequestInterface $request, ResponseInterface $response): ResponseInterface
    {
        $pedido = $this->servicio->crear(Entrada::cuerpo($request));
        return Json::responder($response, ['mensaje' => 'Pedido creado.', 'pedido' => $pedido], 201);
    }

    public function editarProductos(ServerRequestInterface $request, ResponseInterface $response, array $args): ResponseInterface
    {
        $pedido = $this->servicio->editarProductos(Entrada::id($args['id']), Entrada::cuerpo($request));
        return Json::responder($response, ['mensaje' => 'Productos actualizados.', 'pedido' => $pedido]);
    }

    public function cambiarEstado(ServerRequestInterface $request, ResponseInterface $response, array $args): ResponseInterface
    {
        $datos = Entrada::cuerpo($request);
        $pedido = $this->servicio->cambiarEstado(Entrada::id($args['id']), $datos['estado'] ?? null);
        return Json::responder($response, ['mensaje' => 'Estado actualizado.', 'pedido' => $pedido]);
    }
}
