"use strict";

const formMesa = document.getElementById("form-mesa");
const listaMesas = document.getElementById("lista-mesas");
const mensajeMesas = document.getElementById("mensaje-mesas");
const filtroMesa = document.getElementById("filtro-estado");
const filtroCapacidad = document.getElementById("filtro-capacidad");
const campoNumero = document.getElementById("campo-numero");
const nombresEstadoMesa = {
    disponible: "Vacía",
    reservada: "Reservada",
    ocupada: "Ocupada",
    fuera_servicio: "Fuera de servicio"
};
let mesas = [];
let mesaEnEdicion = null;
let modoMesas = "mesas";

const siguienteEstado = {
    disponible: "reservada",
    reservada: "ocupada",
    ocupada: "disponible"
};

function estadoVisibleMesa(mesa) {
    if (mesa.estado === "disponible" && mesa.tiene_reserva_hoy) {
        return "reservada";
    }
    return mesa.estado;
}

function indicarEstadoMesa(botonMesa, mesa) {
    const estado = estadoVisibleMesa(mesa);
    botonMesa.className = "centro-mesa estado-" + estado;
    botonMesa.title = "Cambiar a " + siguienteEstado[estadoVisibleMesa(mesa)];
    botonMesa.setAttribute("aria-label", mesa.numero + ", " + nombresEstadoMesa[estado] + ". " + botonMesa.title);
}

function mostrarSalon() {
    const plano = document.getElementById("plano-mesas");
    plano.replaceChildren();
    for (const mesa of mesas) {
        const figura = texto(plano, "div", "");
        figura.className = "figura-mesa";
        if (mesa.estado === "fuera_servicio") {
            const centro = texto(figura, "span", mesa.numero);
            centro.className = "centro-mesa estado-fuera_servicio";
            centro.title = "Fuera de servicio";
            centro.setAttribute("aria-label", mesa.numero + ", fuera de servicio");
        } else {
            const centro = boton(figura, mesa.numero, async function () {
                const estadoSalon = document.getElementById("estado-salon");
                estadoSalon.textContent = "";
                try {
                    const estado = siguienteEstado[estadoVisibleMesa(mesa)];
                    const resultado = await pedir(apiReservas + "/mesas/" + mesa.id + "/estado", "PATCH", { estado });
                    mesa.estado = resultado.mesa.estado;
                    indicarEstadoMesa(centro, mesa);
                    mostrarMesas();
                } catch (error) {
                    estadoSalon.textContent = error.message;
                }
            });
            indicarEstadoMesa(centro, mesa);
        }
        for (let silla = 0; silla < Math.min(mesa.capacidad, 12); silla++) {
            const punto = texto(figura, "span", "");
            punto.className = "silla";
            const angulo = 2 * Math.PI * silla / Math.min(mesa.capacidad, 12);
            punto.style.left = (50 + 43 * Math.sin(angulo)) + "%";
            punto.style.top = (50 - 43 * Math.cos(angulo)) + "%";
        }
    }
}

function mostrarMesas() {
    listaMesas.replaceChildren();
    const capacidadMinima = modoMesas === "mesas" ? Number(filtroCapacidad.value) : 0;
    for (const mesa of mesas) {
        const estadoActual = estadoVisibleMesa(mesa);
        if ((filtroMesa.value && filtroMesa.value !== estadoActual) || mesa.capacidad < capacidadMinima) {
            continue;
        }
        const elemento = tarjeta(listaMesas, mesa.numero);
        texto(elemento, "p", "Capacidad: " + mesa.capacidad + " personas");
        const estado = texto(elemento, "span", nombresEstadoMesa[estadoActual]);
        estado.className = "estado-mesa estado-" + estadoActual;
        const acciones = texto(elemento, "div", "");
        acciones.className = "acciones";
        if (modoMesas === "mesas") {
            continue;
        }
        const cambioEstado = modoMesas === "estado-mesa";
        boton(acciones, cambioEstado ? "Cambiar estado" : "Editar mesa", function () {
            formMesa.hidden = false;
            document.getElementById("campo-capacidad").hidden = cambioEstado;
            formMesa.elements.capacidad.disabled = cambioEstado;
            mesaEnEdicion = mesa.id;
            campoNumero.hidden = true;
            formMesa.elements.numero.disabled = true;
            formMesa.elements.capacidad.value = mesa.capacidad;
            formMesa.elements.estado.value = mesa.estado;
            document.getElementById("titulo-form-mesa").textContent = (cambioEstado ? "Cambiar estado de " : "Editar ") + mesa.numero;
            document.getElementById("salir-mesa").hidden = false;
            formMesa.elements[cambioEstado ? "estado" : "capacidad"].focus();
        });
    }
    if (!listaMesas.children.length) {
        texto(listaMesas, "p", "No hay mesas que coincidan con los filtros.");
    }
}

async function cargarMesas() {
    try {
        const datos = await pedir(apiReservas + "/mesas");
        mesas = datos.mesas;
        mostrarMesas();
        mostrarSalon();
        document.getElementById("estado-salon").textContent = mesas.length ? "" : "No hay mesas registradas.";
        opcionesDeMesa(mesas);
        mensajeDisponibilidad.textContent = "";
        filtroMesa.disabled = false;
        filtroCapacidad.disabled = false;
    } catch (error) {
        mensajeMesas.textContent = error.message;
        document.getElementById("estado-salon").textContent = error.message;
    }
}

function nuevaMesa() {
    mesaEnEdicion = null;
    formMesa.reset();
    formMesa.hidden = modoMesas !== "crear-mesa";
    document.getElementById("campo-capacidad").hidden = false;
    formMesa.elements.capacidad.disabled = false;
    campoNumero.hidden = false;
    formMesa.elements.numero.disabled = false;
    document.getElementById("titulo-form-mesa").textContent = "Nueva mesa";
    document.getElementById("salir-mesa").hidden = true;
}

formMesa.onsubmit = async function (evento) {
    evento.preventDefault();
    const guardar = evento.submitter;
    guardar.disabled = true;
    const campos = formMesa.elements;
    const datos = { capacidad: Number(campos.capacidad.value), estado: campos.estado.value };
    let ruta = "/mesas";
    let metodo = "POST";
    if (mesaEnEdicion === null) {
        datos.numero = campos.numero.value.trim();
    } else {
        ruta += "/" + mesaEnEdicion;
        metodo = "PATCH";
        if (modoMesas === "estado-mesa") {
            ruta += "/estado";
            delete datos.capacidad;
        }
    }
    try {
        const resultado = await pedir(apiReservas + ruta, metodo, datos);
        nuevaMesa();
        mensajeMesas.textContent = resultado.mensaje;
        await cargarMesas();
    } catch (error) {
        mensajeMesas.textContent = error.message;
    } finally {
        guardar.disabled = false;
    }
};

document.getElementById("actualizar-mesas").onclick = cargarMesas;
document.getElementById("salir-mesa").onclick = nuevaMesa;
filtroMesa.onchange = mostrarMesas;
filtroCapacidad.oninput = mostrarMesas;
