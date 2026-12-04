"use strict";

const formReserva = document.getElementById("form-reserva");
const filtros = document.getElementById("filtros-reservas");
const listaReservas = document.getElementById("lista-reservas");
const mensajeReservas = document.getElementById("mensaje-reservas");
const mensajeDisponibilidad = document.getElementById("mensaje-disponibilidad");
const estadoReservas = document.getElementById("estado-reservas");
let reservaEnEdicion = null;
let modoReservas = "reservas";

function opcionesDeMesa(opciones) {
    const campo = formReserva.elements.mesa_id;
    const seleccion = campo.value;
    campo.replaceChildren();
    const inicial = texto(campo, "option", "Selecciona una mesa");
    inicial.value = "";
    for (const mesa of opciones) {
        const opcion = texto(campo, "option", mesa.numero + " (" + mesa.capacidad + " personas)");
        opcion.value = mesa.id;
    }
    campo.value = seleccion;
    if (campo.selectedIndex === -1) {
        campo.value = "";
    }
}

function mostrarDatosCliente(mostrar) {
    document.getElementById("campo-cliente-reserva").hidden = !mostrar;
    document.getElementById("campo-telefono-reserva").hidden = !mostrar;
    formReserva.elements.nombre_cliente.disabled = !mostrar;
    formReserva.elements.telefono_cliente.disabled = !mostrar;
}

function nuevaReserva() {
    reservaEnEdicion = null;
    formReserva.reset();
    formReserva.hidden = modoReservas !== "crear-reserva";
    if (modoReservas === "editar-reserva") {
        listaReservas.hidden = false;
        estadoReservas.hidden = false;
    }
    mostrarDatosCliente(true);
    opcionesDeMesa(mesas);
    mensajeDisponibilidad.textContent = "";
    document.getElementById("titulo-form-reserva").textContent = "Nueva reserva";
    document.getElementById("salir-reserva").hidden = true;
}

function editarReserva(reserva) {
    reservaEnEdicion = reserva;
    listaReservas.hidden = true;
    estadoReservas.hidden = true;
    formReserva.hidden = false;
    const campos = formReserva.elements;
    mostrarDatosCliente(false);
    campos.fecha.value = reserva.fecha;
    campos.hora.value = reserva.hora;
    campos.cantidad_personas.value = reserva.cantidad_personas;
    campos.observaciones.value = reserva.observaciones || "";
    opcionesDeMesa(mesas);
    campos.mesa_id.value = reserva.mesa_id;
    mensajeDisponibilidad.textContent = "";
    document.getElementById("titulo-form-reserva").textContent = "Editar reserva de " + reserva.nombre_cliente;
    document.getElementById("salir-reserva").hidden = false;
    campos.fecha.focus();
}

function horarioReserva() {
    const campos = formReserva.elements;
    return {
        fecha: campos.fecha.value,
        hora: campos.hora.value,
        cantidad_personas: Number(campos.cantidad_personas.value)
    };
}

document.getElementById("buscar-mesas").onclick = async function () {
    const campos = formReserva.elements;
    if (!campos.fecha.reportValidity() || !campos.hora.reportValidity()
        || !campos.cantidad_personas.reportValidity()) {
        return;
    }
    const horario = horarioReserva();
    const consulta = new URLSearchParams(horario).toString();
    const botonBuscar = this;
    botonBuscar.disabled = true;
    try {
        const datos = await pedir(apiReservas + "/mesas/disponibles?" + consulta);
        if (consulta !== new URLSearchParams(horarioReserva()).toString()) {
            return;
        }
        // La consulta general también cuenta la propia reserva como ocupada.
        if (reservaEnEdicion && horario.fecha === reservaEnEdicion.fecha
            && (horario.hora === reservaEnEdicion.hora || horario.hora + ":00" === reservaEnEdicion.hora)) {
            const mesaActual = mesas.find(function (mesa) {
                return Number(mesa.id) === reservaEnEdicion.mesa_id
                    && mesa.estado !== "fuera_servicio" && mesa.capacidad >= horario.cantidad_personas;
            });
            if (mesaActual && !datos.mesas.some(function (mesa) { return Number(mesa.id) === Number(mesaActual.id); })) {
                datos.mesas.push(mesaActual);
            }
        }
        opcionesDeMesa(datos.mesas);
        mensajeDisponibilidad.textContent = datos.mesas.length
            ? "Selecciona una de las mesas disponibles."
            : "No hay mesas disponibles para ese horario y cantidad de personas.";
    } catch (error) {
        mensajeDisponibilidad.textContent = error.message;
    } finally {
        botonBuscar.disabled = false;
    }
};

for (const nombre of ["fecha", "hora", "cantidad_personas"]) {
    formReserva.elements[nombre].oninput = function () {
        opcionesDeMesa(mesas);
        mensajeDisponibilidad.textContent = "";
    };
}

formReserva.onsubmit = async function (evento) {
    evento.preventDefault();
    const guardar = evento.submitter;
    guardar.disabled = true;
    const campos = formReserva.elements;
    const datos = horarioReserva();
    datos.mesa_id = Number(campos.mesa_id.value);
    datos.observaciones = campos.observaciones.value.trim() || null;
    let ruta = "/reservas";
    let metodo = "POST";
    if (reservaEnEdicion) {
        ruta += "/" + reservaEnEdicion.id;
        metodo = "PATCH";
    } else {
        datos.nombre_cliente = campos.nombre_cliente.value.trim();
        datos.telefono_cliente = campos.telefono_cliente.value.trim();
    }
    try {
        const resultado = await pedir(apiReservas + ruta, metodo, datos);
        nuevaReserva();
        mensajeReservas.textContent = resultado.mensaje;
        await cargarMesas();
        await cargarReservas();
    } catch (error) {
        mensajeReservas.textContent = error.message;
    } finally {
        guardar.disabled = false;
    }
};

function confirmarCancelacion(reserva) {
    const recuadro = document.getElementById("confirmar-cancelacion");
    document.getElementById("detalle-cancelacion").textContent =
        reserva.nombre_cliente + " · " + reserva.fecha + " · " + reserva.hora;
    recuadro.returnValue = "";
    return new Promise(function (resolver) {
        recuadro.addEventListener("close", function () {
            resolver(recuadro.returnValue === "cancelar");
        }, { once: true });
        recuadro.showModal();
    });
}

async function cambiarReserva(reserva, estado) {
    if (estado === "cancelada" && !(await confirmarCancelacion(reserva))) {
        return;
    }
    const ruta = apiReservas + "/reservas/" + reserva.id;
    try {
        let resultado;
        if (estado === "cancelada") {
            resultado = await pedir(ruta + "/cancelar", "POST");
        } else {
            resultado = await pedir(ruta + "/estado", "PATCH", { estado: estado });
        }
        if (reservaEnEdicion && reservaEnEdicion.id === reserva.id) {
            nuevaReserva();
        }
        mensajeReservas.textContent = resultado.mensaje;
        await cargarMesas();
        await cargarReservas();
    } catch (error) {
        mensajeReservas.textContent = error.message;
    }
}

async function cargarReservas() {
    const consulta = new URLSearchParams();
    const camposBusqueda = modoReservas === "reservas" ? ["fecha", "cliente", "estado"] : (modoReservas === "cancelar-reserva" ? ["cliente"] : []);
    for (const nombre of camposBusqueda) {
        const valor = filtros.elements[nombre].value.trim();
        if (valor) {
            consulta.set(nombre, valor);
        }
    }
    estadoReservas.textContent = "Cargando reservas…";
    try {
        const datos = await pedir(apiReservas + "/reservas?" + consulta.toString());
        listaReservas.replaceChildren();
        const reservas = modoReservas === "editar-reserva"
            ? datos.reservas.filter(reserva => ["pendiente", "confirmada"].includes(reserva.estado))
            : datos.reservas;
        estadoReservas.textContent = reservas.length ? "" : "No hay reservas para mostrar.";
        for (const reserva of reservas) {
            const elemento = tarjeta(listaReservas, reserva.nombre_cliente);
            texto(elemento, "p", reserva.fecha + " · " + reserva.hora);
            texto(elemento, "p", "Mesa: " + (reserva.mesa ? reserva.mesa.numero : reserva.mesa_id)
                + " · " + reserva.cantidad_personas + " personas");
            texto(elemento, "p", "Teléfono: " + reserva.telefono_cliente);
            texto(elemento, "p", "Estado: " + reserva.estado);
            if (reserva.observaciones) {
                texto(elemento, "p", "Observaciones: " + reserva.observaciones);
            }
            if (reserva.estado === "pendiente" || reserva.estado === "confirmada") {
                const acciones = texto(elemento, "div", "");
                acciones.className = "acciones";
                if (modoReservas === "editar-reserva") {
                    boton(acciones, "Editar", function () { editarReserva(reserva); });
                }
                if (modoReservas === "reservas" && reserva.estado === "pendiente") {
                    boton(acciones, "Confirmar", function () { return cambiarReserva(reserva, "confirmada"); });
                }
                if (modoReservas === "reservas") {
                    boton(acciones, "Finalizar", function () { return cambiarReserva(reserva, "finalizada"); });
                }
                if (modoReservas === "cancelar-reserva") {
                    boton(acciones, "Cancelar", function () { return cambiarReserva(reserva, "cancelada"); });
                }
            }
        }
    } catch (error) {
        estadoReservas.textContent = error.message;
    }
}

document.getElementById("salir-reserva").onclick = nuevaReserva;
filtros.onsubmit = function (evento) {
    evento.preventDefault();
    cargarReservas();
};
