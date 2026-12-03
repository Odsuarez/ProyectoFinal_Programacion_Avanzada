"use strict";

const apiPedidos = "http://" + window.location.hostname + ":8003";
const formPedido = document.getElementById("form-pedido");
const listaPedidos = document.getElementById("lista-pedidos");
const mensajePedidos = document.getElementById("mensaje-pedidos");
const filtroPedidos = document.getElementById("filtro-estado-pedidos");
const estadosPedido = {
    pendiente: "Pendiente",
    en_preparacion: "En preparación",
    entregado: "Entregado",
    pagado: "Pagado",
    cancelado: "Cancelado"
};
let modoPedidos = "pedidos";
let pedidoEnEdicion = null;
let menuPedido = [];
let lineasPedido = [];
let consultaPedidos = 0;

function opcionesEstadoPedido(campo, etiqueta) {
    if (etiqueta) {
        texto(campo, "option", etiqueta).value = "";
    }
    for (const estado of Object.keys(estadosPedido)) {
        texto(campo, "option", estadosPedido[estado]).value = estado;
    }
}

function cerrarEditorPedido() {
    pedidoEnEdicion = null;
    lineasPedido = [];
    formPedido.reset();
    formPedido.hidden = true;
}

function resumenPedido() {
    let cantidad = 0;
    let centavos = 0;
    for (const linea of lineasPedido) {
        cantidad += linea.cantidad;
        centavos += Math.round(Number(linea.precio) * 100) * linea.cantidad;
    }
    document.getElementById("resumen-pedido").textContent = cantidad + " productos · Total estimado: "
        + precioColombiano.format(centavos / 100);
}

function mostrarLineasPedido() {
    const contenedor = document.getElementById("lineas-pedido");
    contenedor.replaceChildren();
    for (const linea of lineasPedido) {
        const fila = texto(contenedor, "div", "");
        fila.className = "fila-pedido";
        const etiqueta = texto(fila, "label", linea.nombre + " · " + precioColombiano.format(linea.precio));
        const cantidad = texto(etiqueta, "input", "");
        cantidad.type = "number";
        cantidad.required = true;
        cantidad.min = "1";
        cantidad.max = "2147483647";
        cantidad.value = linea.cantidad;
        cantidad.oninput = function () {
            linea.cantidad = Number(cantidad.value);
            resumenPedido();
        };
        boton(fila, "Quitar", function () {
            lineasPedido = lineasPedido.filter(function (actual) { return actual.id !== linea.id; });
            mostrarLineasPedido();
        });
    }
    resumenPedido();
}

async function prepararEditorPedido(pedido, consulta) {
    const datos = await pedir(apiProductos + "/productos?disponible=true");
    if (consulta !== consultaPedidos) {
        return;
    }

    pedidoEnEdicion = pedido;
    menuPedido = datos.productos;
    const productos = formPedido.elements.producto;
    productos.replaceChildren();
    texto(productos, "option", "Selecciona un producto").value = "";
    for (const producto of menuPedido) {
        texto(productos, "option", producto.nombre + " · " + precioColombiano.format(producto.precio)).value = producto.id;
    }

    lineasPedido = [];
    if (pedido) {
        for (const detalle of pedido.detalles) {
            lineasPedido.push({
                id: Number(detalle.producto_id), nombre: detalle.nombre_producto,
                cantidad: detalle.cantidad, precio: detalle.precio_unitario, existente: true
            });
        }
    }

    const campoMesa = document.getElementById("campo-mesa-pedido");
    campoMesa.hidden = Boolean(pedido);
    formPedido.elements.mesa.disabled = Boolean(pedido);
    document.getElementById("salir-pedido").hidden = !pedido;
    document.getElementById("titulo-form-pedido").textContent = pedido ? "Editar pedido #" + pedido.id : "Nuevo pedido";
    mostrarLineasPedido();
    formPedido.hidden = false;
}

async function abrirPedidos(vista, titulo) {
    const consulta = ++consultaPedidos;
    modoPedidos = vista;
    cerrarEditorPedido();
    document.getElementById("titulo-pedidos").textContent = titulo;
    mensajePedidos.textContent = "";
    const crear = vista === "crear-pedido";
    document.getElementById("filtro-pedidos").hidden = crear;
    listaPedidos.hidden = crear;
    listaPedidos.replaceChildren();
    if (!crear) {
        await cargarPedidos();
        return;
    }
    try {
        const datos = await pedir(apiReservas + "/mesas");
        if (consulta !== consultaPedidos) {
            return;
        }
        const campo = formPedido.elements.mesa;
        campo.replaceChildren();
        texto(campo, "option", "Selecciona una mesa reservada u ocupada").value = "";
        for (const mesa of datos.mesas) {
            if (mesa.estado === "reservada" || mesa.estado === "ocupada") {
                texto(campo, "option", mesa.numero).value = mesa.id;
            }
        }
        if (campo.children.length === 1) {
            mensajePedidos.textContent = "No hay mesas reservadas u ocupadas.";
        }
        await prepararEditorPedido(null, consulta);
    } catch (error) {
        if (consulta === consultaPedidos) {
            mensajePedidos.textContent = error.message;
        }
    }
}

async function mostrarDetallePedido(id, editar) {
    const consulta = consultaPedidos;
    mensajePedidos.textContent = "";
    try {
        const datos = await pedir(apiPedidos + "/pedidos/" + id);
        if (consulta !== consultaPedidos) {
            return;
        }
        const pedido = datos.pedido;
        if (editar) {
            await prepararEditorPedido(pedido, consulta);
            return;
        }
        const contenido = document.getElementById("contenido-detalle-pedido");
        contenido.replaceChildren();
        document.getElementById("titulo-detalle-pedido").textContent = "Pedido #" + pedido.id;
        texto(contenido, "p", "Mesa " + pedido.mesa_id + " · " + estadosPedido[pedido.estado]);
        const lista = texto(contenido, "ul", "");
        for (const detalle of pedido.detalles) {
            texto(lista, "li", detalle.cantidad + " × " + detalle.nombre_producto + " · " + precioColombiano.format(detalle.subtotal));
        }
        texto(contenido, "p", "Subtotal: " + precioColombiano.format(pedido.subtotal));
        texto(contenido, "p", "Total: " + precioColombiano.format(pedido.total));
        document.getElementById("detalle-pedido").showModal();
    } catch (error) {
        mensajePedidos.textContent = error.message;
    }
}

async function cargarPedidos() {
    const consulta = ++consultaPedidos;
    listaPedidos.replaceChildren();
    const estado = filtroPedidos.value;
    try {
        const datos = await pedir(apiPedidos + "/pedidos" + (estado ? "?estado=" + encodeURIComponent(estado) : ""));
        if (consulta !== consultaPedidos) {
            return;
        }
        if (!datos.pedidos.length) {
            texto(listaPedidos, "p", "No hay pedidos para mostrar.");
        }
        for (const pedido of datos.pedidos) {
            const ficha = tarjeta(listaPedidos, "Pedido #" + pedido.id);
            texto(ficha, "p", "Mesa " + pedido.mesa_id + " · " + pedido.fecha + " · " + pedido.hora);
            texto(ficha, "p", estadosPedido[pedido.estado]);
            texto(ficha, "p", (pedido.cantidad_total_productos ?? 0) + " productos · " + precioColombiano.format(pedido.total));
            const acciones = texto(ficha, "div", "");
            acciones.className = "acciones";
            boton(acciones, "Ver detalle", function () { return mostrarDetallePedido(pedido.id, false); });
            if (modoPedidos === "editar-pedido" && ["pendiente", "en_preparacion"].includes(pedido.estado)) {
                boton(acciones, "Editar productos", function () { return mostrarDetallePedido(pedido.id, true); });
            }
            if (modoPedidos === "estado-pedido" && !["pagado", "cancelado"].includes(pedido.estado)) {
                const etiqueta = texto(ficha, "label", "Nuevo estado");
                const opciones = texto(etiqueta, "select", "");
                opcionesEstadoPedido(opciones);
                opciones.value = pedido.estado;
                boton(ficha, "Guardar estado", function () { return cambiarEstadoPedido(pedido.id, opciones.value); });
            }
        }
    } catch (error) {
        if (consulta === consultaPedidos) {
            mensajePedidos.textContent = error.message;
        }
    }
}

async function cambiarEstadoPedido(id, estado) {
    try {
        const respuesta = await pedir(apiPedidos + "/pedidos/" + id + "/estado", "PATCH", { estado });
        mensajePedidos.textContent = respuesta.mensaje;
        if (modoPedidos === "estado-pedido") {
            await cargarPedidos();
        }
    } catch (error) {
        mensajePedidos.textContent = error.message;
    }
}

document.getElementById("agregar-producto-pedido").onclick = function () {
    const id = Number(formPedido.elements.producto.value);
    const producto = menuPedido.find(function (item) { return Number(item.id) === id; });
    if (!producto) {
        mensajePedidos.textContent = "Selecciona un producto.";
        return;
    }
    mensajePedidos.textContent = "";
    const linea = lineasPedido.find(function (item) { return item.id === id; });
    if (linea) {
        linea.cantidad++;
    } else {
        const existente = pedidoEnEdicion && pedidoEnEdicion.detalles.find(function (detalle) {
            return Number(detalle.producto_id) === id;
        });
        lineasPedido.push({
            id, nombre: existente ? existente.nombre_producto : producto.nombre,
            precio: existente ? existente.precio_unitario : producto.precio,
            cantidad: 1, existente: Boolean(existente)
        });
    }
    mostrarLineasPedido();
};

formPedido.onsubmit = async function (evento) {
    evento.preventDefault();
    if (!lineasPedido.length) {
        mensajePedidos.textContent = "Agrega al menos un producto.";
        return;
    }

    const guardar = evento.submitter;
    const id = pedidoEnEdicion ? pedidoEnEdicion.id : null;
    const mesaId = formPedido.elements.mesa.value;
    const consulta = consultaPedidos;
    guardar.disabled = true;
    try {
        const productos = await Promise.all(lineasPedido.map(async function (linea) {
            const item = { producto_id: linea.id, cantidad: linea.cantidad };
            if (!linea.existente) {
                const datos = await pedir(apiProductos + "/productos/" + linea.id);
                if (!datos.comprobante_pedido) {
                    throw new Error(linea.nombre + " ya no está disponible.");
                }
                item.comprobante = datos.comprobante_pedido;
            }
            return item;
        }));

        const cuerpo = { productos };
        if (id === null) {
            const datos = await pedir(apiReservas + "/mesas/" + mesaId);
            if (!datos.comprobante_pedido) {
                throw new Error("Selecciona una mesa reservada u ocupada.");
            }
            cuerpo.mesa = datos.comprobante_pedido;
        }
        const ruta = id === null ? "/pedidos" : "/pedidos/" + id + "/productos";
        const resultado = await pedir(apiPedidos + ruta, id === null ? "POST" : "PUT", cuerpo);
        if (consulta === consultaPedidos) {
            mensajePedidos.textContent = resultado.mensaje + " Pedido #" + resultado.pedido.id
                + " · " + precioColombiano.format(resultado.pedido.total);
            if (id === null) {
                formPedido.reset();
                lineasPedido = [];
                mostrarLineasPedido();
            } else {
                cerrarEditorPedido();
                await cargarPedidos();
            }
        }
    } catch (error) {
        if (consulta === consultaPedidos) {
            mensajePedidos.textContent = error.message;
        }
    } finally {
        guardar.disabled = false;
    }
};

opcionesEstadoPedido(filtroPedidos, "Todos");
filtroPedidos.onchange = function () {
    cerrarEditorPedido();
    cargarPedidos();
};
document.getElementById("salir-pedido").onclick = cerrarEditorPedido;
