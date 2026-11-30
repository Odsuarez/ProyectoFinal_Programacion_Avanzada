<?php

namespace App\Middleware;

use App\Http\Json;
use App\Http\Token;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Psr\Http\Server\RequestHandlerInterface;
use Slim\Psr7\Response;

final class Autenticacion
{
    public function __invoke(ServerRequestInterface $request, RequestHandlerInterface $handler): ResponseInterface
    {
        $token = Token::leer($request->getHeaderLine('Authorization'));
        if ($token === null) {
            return Json::responder(new Response(), ['mensaje' => 'El token no es válido o ya venció.'], 401);
        }

        return $handler->handle($request);
    }
}
