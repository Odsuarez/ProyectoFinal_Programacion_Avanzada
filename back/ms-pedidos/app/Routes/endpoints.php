<?php

use App\Controllers\PedidoController;
use App\Middleware\Autenticacion;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Slim\App;
use Slim\Routing\RouteCollectorProxy;

return function (App $app): void {
    $app->options('/{ruta:.*}', function (ServerRequestInterface $request, ResponseInterface $response): ResponseInterface {
        return $response->withStatus(204);
    });

    $app->group('', function (RouteCollectorProxy $rutas): void {
        $pedidos = new PedidoController();
        $rutas->get('/pedidos', [$pedidos, 'listar']);
        $rutas->get('/pedidos/{id:[0-9]+}', [$pedidos, 'buscar']);
        $rutas->post('/pedidos', [$pedidos, 'crear']);
        $rutas->put('/pedidos/{id:[0-9]+}/productos', [$pedidos, 'editarProductos']);
        $rutas->patch('/pedidos/{id:[0-9]+}/estado', [$pedidos, 'cambiarEstado']);
    })->add(new Autenticacion());
};
