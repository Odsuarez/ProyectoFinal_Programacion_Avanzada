<?php

use App\Controllers\ProductoController;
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
        $productos = new ProductoController();

        $rutas->get('/categorias', [$productos, 'categorias']);
        $rutas->get('/productos', [$productos, 'listar']);
        $rutas->get('/productos/{id:[0-9]+}', [$productos, 'buscar']);
        $rutas->post('/productos', [$productos, 'crear']);
        $rutas->patch('/productos/{id:[0-9]+}', [$productos, 'editar']);
        $rutas->delete('/productos/{id:[0-9]+}', [$productos, 'eliminar']);
    })->add(new Autenticacion());
};
