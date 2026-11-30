<?php

use Illuminate\Database\Capsule\Manager as Capsule;

$capsule = new Capsule();

// Base de datos de este microservicio.
$capsule->addConnection([
    'driver' => 'mysql',
    'host' => '127.0.0.1',
    'port' => '3306',
    'database' => 'ms-productos',
    'username' => 'root',
    'password' => '',
    'charset' => 'utf8mb4',
    'collation' => 'utf8mb4_unicode_ci',
]);

$capsule->setAsGlobal();
$capsule->bootEloquent();

return $capsule;

