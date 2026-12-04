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
let mesaPedido = null;
const selectorMesaPedido = document.getElementById("selector-estado-mesa-pedido");
const dialogoFinalizar = document.getElementById("finalizar-pedido-dialogo");
let pedidoPorFinalizar = null;

function pedidoActivo(pedido) {
    return !["pagado", "cancelado"].includes(pedido.estado);
}

async function mesaTienePedidosActivos(id) {
    const datos = await pedir(apiPedidos + "/pedidos");
    return datos.pedidos.some(function (pedido) {
        return String(pedido.mesa_id) === String(id) && pedidoActivo(pedido);
    });
}

async function validarMesaDisponible(id, estado) {
    if (estado === "disponible" && await mesaTienePedidosActivos(id)) {
        throw new Error("Finaliza los pedidos activos antes de poner la mesa disponible.");
    }
}

async function liberarMesa(mesa) {
    if (await mesaTienePedidosActivos(mesa.id) || mesa.estado === "fuera_servicio") {
        return;
    }

    const datos = await pedir(apiReservas + "/mesas/" + mesa.id + "/estado", "PATCH", {
        estado: "disponible"
    });
    mesa.estado = datos.mesa.estado;
    if (mesaPedido === mesa) {
        mostrarEstadoMesaPedido();
    }
    mostrarSalon();
    mostrarMesas();
}

function limpiarMesaPedido() {
    mesaPedido = null;
    document.getElementById("detalle-mesa-pedido").hidden = true;
    document.getElementById("titulo-pedidos").hidden = false;

}

function mostrarEstadoMesaPedido() {
    const estado = estadoVisibleMesa(mesaPedido);
    document.getElementById("estado-mesa-pedido").textContent = "Estado actual: "
        + (estado === "disponible" ? "Disponible" : nombresEstadoMesa[estado]);
    selectorMesaPedido.value = mesaPedido.estado;
    document.getElementById("nuevo-pedido-mesa").disabled = !["reservada", "ocupada"].includes(mesaPedido.estado);
}

async function abrirMesaPedido(mesa) {
    modoPedidos = "mesa";
    mesaPedido = mesa;
    cerrarEditorPedido();
    for (const nombre of ["salon", "mesas", "reservas", "productos"]) {
        document.getElementById("vista-" + nombre).hidden = true;
    }
    document.getElementById("vista-pedidos").hidden = false;
    document.getElementById("titulo-pedidos").hidden = true;
    document.getElementById("detalle-mesa-pedido").hidden = false;
    document.getElementById("titulo-mesa-pedido").textContent = mesa.numero;
    document.getElementById("filtro-pedidos").hidden = true;
    listaPedidos.hidden = false;
    mensajePedidos.textContent = "";
    mostrarEstadoMesaPedido();
    await cargarPedidos();
}

selectorMesaPedido.onchange = async function () {
    const mesa = mesaPedido;
    this.disabled = true;
    try {
        const estado = this.value;
        await validarMesaDisponible(mesa.id, estado);
        const datos = await pedir(apiReservas + "/mesas/" + mesa.id + "/estado", "PATCH", { estado });
        mesa.estado = datos.mesa.estado;
        if (mesaPedido === mesa) {
            mostrarEstadoMesaPedido();
            mensajePedidos.textContent = datos.mensaje;
        }
    } catch (error) {
        if (mesaPedido === mesa) {
            mostrarEstadoMesaPedido();
            mensajePedidos.textContent = error.message;
        }
    } finally {
        this.disabled = false;
    }
};

document.getElementById("nuevo-pedido-mesa").onclick = async function () {
    const consulta = ++consultaPedidos;
    this.disabled = true;
    listaPedidos.hidden = true;
    document.getElementById("titulo-pedidos").hidden = false;
    document.getElementById("titulo-pedidos").textContent = "Crear pedido";
    try {
        await prepararEditorPedido(null, consulta);
    } catch (error) {
        if (consulta === consultaPedidos) {
            mensajePedidos.textContent = error.message;
        }
    } finally {
        if (consulta === consultaPedidos && mesaPedido) {
            mostrarEstadoMesaPedido();
        }
    }
};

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
    listaPedidos.hidden = modoPedidos === "crear-pedido";
}

function resumenPedido() {
    let cantidad = 0;
    let centavos = 0;
    for (const linea of lineasPedido) {
        cantidad += linea.cantidad;
        centavos += Math.round(Number(linea.precio) * 100) * linea.cantidad;
    }
    const precio = precioColombiano.format(centavos / 100);
    document.getElementById("resumen-pedido").textContent = cantidad + " productos · Subtotal: "
        + precio + " · Total: " + precio;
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
    listaPedidos.hidden = true;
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
    campoMesa.hidden = Boolean(pedido || mesaPedido);
    formPedido.elements.mesa.disabled = campoMesa.hidden;
    document.getElementById("salir-pedido").hidden = !pedido && !mesaPedido;
    document.getElementById("titulo-form-pedido").textContent = pedido ? "Editar pedido" : (mesaPedido ? "Pedido para " + mesaPedido.numero : "Nuevo pedido");
    mostrarLineasPedido();
    formPedido.hidden = false;
}

async function abrirPedidos(vista, titulo) {
    const consulta = ++consultaPedidos;
    limpiarMesaPedido();
    modoPedidos = vista;
    cerrarEditorPedido();
    document.getElementById("titulo-pedidos").textContent = titulo;
    mensajePedidos.textContent = "";
    const crear = vista === "crear-pedido";
    document.getElementById("filtro-pedidos").hidden = vista !== "pedidos";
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
        document.getElementById("titulo-detalle-pedido").textContent = modoPedidos === "pedidos"
            ? "Pedido #" + pedido.id : "Detalle del pedido";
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
    const estado = modoPedidos === "pedidos" ? filtroPedidos.value : "";
    try {
        const datos = await pedir(apiPedidos + "/pedidos" + (estado ? "?estado=" + encodeURIComponent(estado) : ""));
        if (consulta !== consultaPedidos) {
            return;
        }
        const pedidos = mesaPedido ? datos.pedidos.filter(function (pedido) {
            return String(pedido.mesa_id) === String(mesaPedido.id) && pedidoActivo(pedido);
        }) : datos.pedidos;
        if (mesaPedido) {
            const detalles = await Promise.all(pedidos.map(function (pedido) {
                return pedir(apiPedidos + "/pedidos/" + pedido.id);
            }));
            if (consulta !== consultaPedidos) {
                return;
            }
            for (const resultado of detalles) {
                mostrarPedidoDeMesa(resultado.pedido);
            }
            if (!detalles.length) {
                texto(listaPedidos, "p", "Esta mesa no tiene pedidos abiertos.");
            }
            return;
        }
        if (!pedidos.length) {
            texto(listaPedidos, "p", "No hay pedidos para mostrar.");
        }
        for (const pedido of pedidos) {
            const ficha = tarjeta(listaPedidos, modoPedidos === "pedidos" ? "Pedido #" + pedido.id : "Pedido");
            texto(ficha, "p", "Mesa " + pedido.mesa_id + " · " + pedido.fecha + " · " + pedido.hora);
            texto(ficha, "p", estadosPedido[pedido.estado]);
            texto(ficha, "p", (pedido.cantidad_total_productos ?? 0) + " productos · " + precioColombiano.format(pedido.total));
            const acciones = texto(ficha, "div", "");
            acciones.className = "acciones";
            boton(acciones, "Ver detalle", function () { return mostrarDetallePedido(pedido.id, false); });
            if ((modoPedidos === "editar-pedido" || mesaPedido) && ["pendiente", "en_preparacion"].includes(pedido.estado)) {
                boton(acciones, "Editar productos", function () { return mostrarDetallePedido(pedido.id, true); });
            }
            if (modoPedidos === "estado-pedido" && pedidoActivo(pedido)) {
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

function filaImporte(contenedor, concepto, importe) {
    const fila = texto(contenedor, "div", "");
    fila.className = "importe-pedido";
    texto(fila, "span", concepto);
    texto(fila, "strong", precioColombiano.format(importe));
}

function mostrarPedidoDeMesa(pedido) {
    const ficha = tarjeta(listaPedidos, "Pedido activo");
    ficha.classList.add("pedido-de-mesa");
    texto(ficha, "p", estadosPedido[pedido.estado]);
    if (["pendiente", "en_preparacion"].includes(pedido.estado)) {
        boton(ficha, "Editar pedido", function () { return mostrarDetallePedido(pedido.id, true); });
    }

    for (const detalle of pedido.detalles) {
        filaImporte(ficha, detalle.cantidad + " × " + detalle.nombre_producto, detalle.subtotal);
    }

    const pie = texto(ficha, "div", "");
    pie.className = "acciones finalizar-pedido";
    const finalizar = boton(pie, "Finalizar", function () {
        pedidoPorFinalizar = pedido;
        const totales = document.getElementById("totales-finalizar-pedido");
        totales.replaceChildren();
        texto(totales, "h4", "Subtotal");
        for (const detalle of pedido.detalles) {
            const concepto = detalle.cantidad + " × " + detalle.nombre_producto
                + " (" + precioColombiano.format(detalle.precio_unitario) + " c/u)";
            filaImporte(totales, concepto, detalle.subtotal);
        }
        filaImporte(totales, "Total", pedido.total);
        document.getElementById("error-finalizar-pedido").textContent = "";
        dialogoFinalizar.showModal();
    });
    finalizar.className = "boton-finalizar";
}

document.getElementById("cerrar-finalizar-pedido").onclick = function () {
    dialogoFinalizar.close();
};

document.getElementById("form-finalizar-pedido").onsubmit = async function (evento) {
    evento.preventDefault();
    const confirmar = evento.submitter;
    const volver = document.getElementById("cerrar-finalizar-pedido");
    const errorDialogo = document.getElementById("error-finalizar-pedido");
    const mesa = mesaPedido;
    confirmar.disabled = true;
    volver.disabled = true;
    errorDialogo.textContent = "";
    try {
        await pedir(apiPedidos + "/pedidos/" + pedidoPorFinalizar.id + "/estado", "PATCH", { estado: "pagado" });
        dialogoFinalizar.close();
        cerrarEditorPedido();
        mensajePedidos.textContent = "Pedido finalizado.";
        try {
            await liberarMesa(mesa);
        } catch (error) {
            mensajePedidos.textContent = "El pedido se finalizó, pero no se pudo actualizar la mesa. " + error.message;
        }
        await cargarPedidos();
    } catch (error) {
        errorDialogo.textContent = error.message;
    } finally {
        confirmar.disabled = false;
        volver.disabled = false;
    }
};

async function cambiarEstadoPedido(id, estado) {
    try {
        const respuesta = await pedir(apiPedidos + "/pedidos/" + id + "/estado", "PATCH", { estado });
        mensajePedidos.textContent = respuesta.mensaje;
        if (modoPedidos === "estado-pedido" || mesaPedido) {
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

    const id = pedidoEnEdicion ? pedidoEnEdicion.id : null;
    const mesaId = mesaPedido ? mesaPedido.id : formPedido.elements.mesa.value;
    const consulta = consultaPedidos;
    for (const botonGuardar of formPedido.querySelectorAll('button[type="submit"]')) {
        botonGuardar.disabled = true;
    }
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
            if (id === null && mesaPedido) {
                document.querySelector('.marca[data-vista="salon"]').click();
                return;
            }
            mensajePedidos.textContent = resultado.mensaje + " · " + precioColombiano.format(resultado.pedido.total);
            if (id === null && !mesaPedido) {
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
        for (const botonGuardar of formPedido.querySelectorAll('button[type="submit"]')) {
            botonGuardar.disabled = false;
        }
    }
};

opcionesEstadoPedido(filtroPedidos, "Todos");
filtroPedidos.onchange = function () {
    cerrarEditorPedido();
    cargarPedidos();
};
document.getElementById("salir-pedido").onclick = function () {
    if (mesaPedido) {
        abrirMesaPedido(mesaPedido);
    } else {
        cerrarEditorPedido();
    }
};
