"use strict";

const apiProductos = "http://" + window.location.hostname + ":8002";
const formProducto = document.getElementById("form-producto");
const filtrosProductos = document.getElementById("filtros-productos");
const listaProductos = document.getElementById("lista-productos");
const mensajeProductos = document.getElementById("mensaje-productos");
const estadoProductos = document.getElementById("estado-productos");
const salirProducto = document.getElementById("salir-producto");
const precioColombiano = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP" });
let modoProductos = "productos";
let productoEnEdicion = null;
let consultaProductos = 0;

function llenarCategorias(campo, categorias, etiqueta) {
    const seleccion = campo.value;
    campo.replaceChildren();
    texto(campo, "option", etiqueta).value = "";
    for (const categoria of categorias) {
        texto(campo, "option", categoria.nombre).value = categoria.id;
    }
    campo.value = seleccion;
    if (campo.selectedIndex === -1) {
        campo.value = "";
    }
}

function limpiarProducto() {
    productoEnEdicion = null;
    formProducto.reset();
    listaProductos.hidden = modoProductos === "crear-producto";
    formProducto.hidden = modoProductos !== "crear-producto";
    salirProducto.hidden = true;
}

async function abrirProductos(vista, titulo) {
    modoProductos = vista;
    const crear = vista === "crear-producto";
    const consulta = ++consultaProductos;
    document.getElementById("titulo-productos").textContent = titulo;
    mensajeProductos.textContent = "";
    listaProductos.hidden = crear;
    filtrosProductos.hidden = true;
    listaProductos.replaceChildren();
    limpiarProducto();
    formProducto.hidden = true;
    estadoProductos.textContent = "Cargando categorías…";

    try {
        const datos = await pedir(apiProductos + "/categorias");
        if (consulta !== consultaProductos) {
            return;
        }
        llenarCategorias(filtrosProductos.elements.categoria_id, datos.categorias, "Todas las categorías");
        llenarCategorias(formProducto.elements.categoria_id, datos.categorias, "Selecciona una categoría");
        estadoProductos.textContent = "";
        formProducto.hidden = !crear;
        filtrosProductos.hidden = vista !== "productos";
        if (!crear) {
            await cargarProductos();
        }
    } catch (error) {
        if (consulta === consultaProductos) {
            estadoProductos.textContent = error.message;
        }
    }
}

function editarProducto(producto) {
    const campos = formProducto.elements;
    productoEnEdicion = producto.id;
    listaProductos.hidden = true;
    campos.nombre.value = producto.nombre;
    campos.categoria_id.value = producto.categoria_id;
    campos.precio.value = producto.precio;
    campos.disponible.value = String(producto.disponible);
    campos.descripcion.value = producto.descripcion || "";
    formProducto.hidden = false;
    salirProducto.hidden = false;
    campos.nombre.focus();
}

async function cargarProductos() {
    const consulta = ++consultaProductos;
    const parametros = new URLSearchParams();
    for (const nombre of ["categoria_id", "disponible"]) {
        const valor = filtrosProductos.elements[nombre].value;
        if (modoProductos === "productos" && valor !== "") {
            parametros.set(nombre, valor);
        }
    }
    estadoProductos.textContent = "Cargando productos…";
    listaProductos.replaceChildren();
    try {
        const datos = await pedir(apiProductos + "/productos?" + parametros.toString());
        if (consulta !== consultaProductos) {
            return;
        }
        estadoProductos.textContent = datos.productos.length ? "" : "No hay productos para mostrar.";
        for (const producto of datos.productos) {
            const ficha = tarjeta(listaProductos, producto.nombre);
            texto(ficha, "p", producto.categoria.nombre);
            texto(ficha, "p", precioColombiano.format(producto.precio));
            const estado = texto(ficha, "span", producto.disponible ? "Disponible" : "No disponible");
            estado.className = "estado-mesa " + (producto.disponible ? "estado-disponible" : "estado-fuera_servicio");
            if (producto.descripcion) {
                texto(ficha, "p", producto.descripcion);
            }
            if (modoProductos === "editar-producto" || modoProductos === "eliminar-producto") {
                const acciones = texto(ficha, "div", "");
                acciones.className = "acciones";
                if (modoProductos === "editar-producto") {
                    boton(acciones, "Editar", function () { editarProducto(producto); });
                } else {
                    boton(acciones, "Eliminar", function () { return eliminarProducto(producto); });
                }
            }
        }
    } catch (error) {
        if (consulta === consultaProductos) {
            estadoProductos.textContent = error.message;
        }
    }
}

async function eliminarProducto(producto) {
    if (!window.confirm("¿Seguro que deseas eliminar el producto «" + producto.nombre + "»?")) {
        return;
    }
    try {
        const resultado = await pedir(apiProductos + "/productos/" + producto.id, "DELETE");
        mensajeProductos.textContent = resultado.mensaje;
        if (modoProductos !== "crear-producto") {
            await cargarProductos();
        }
    } catch (error) {
        mensajeProductos.textContent = error.message;
    }
}

formProducto.onsubmit = async function (evento) {
    evento.preventDefault();
    const campos = formProducto.elements;
    const datos = {
        nombre: campos.nombre.value.trim(),
        categoria_id: Number(campos.categoria_id.value),
        precio: Number(campos.precio.value),
        disponible: campos.disponible.value === "true",
        descripcion: campos.descripcion.value.trim() || null
    };
    if (!datos.nombre) {
        mensajeProductos.textContent = "Escribe el nombre del producto.";
        campos.nombre.focus();
        return;
    }
    if (datos.precio < 50) {
        mensajeProductos.textContent = "El precio debe ser de al menos 50 pesos.";
        campos.precio.focus();
        return;
    }
    const guardar = evento.submitter;
    guardar.disabled = true;
    const id = productoEnEdicion;
    try {
        const ruta = id === null ? "/productos" : "/productos/" + id;
        const resultado = await pedir(apiProductos + ruta, id === null ? "POST" : "PATCH", datos);
        mensajeProductos.textContent = resultado.mensaje;
        if (productoEnEdicion === id) {
            limpiarProducto();
        }
        if (modoProductos !== "crear-producto") {
            await cargarProductos();
        }
    } catch (error) {
        mensajeProductos.textContent = error.message;
    } finally {
        guardar.disabled = false;
    }
};

salirProducto.onclick = limpiarProducto;
filtrosProductos.onsubmit = function (evento) {
    evento.preventDefault();
    cargarProductos();
};
