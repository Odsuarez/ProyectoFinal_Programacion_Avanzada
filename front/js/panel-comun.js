"use strict";

const apiReservas = "http://" + window.location.hostname + ":8001";
const token = sessionStorage.getItem("token");
const panel = document.getElementById("datos-sesion");

function volverAlLogin() {
    panel.hidden = true;
    sessionStorage.removeItem("token");
    window.location.replace("/");
}

async function pedir(url, metodo = "GET", datos) {
    let credencial = token;
    if (new URL(url, window.location.href).origin !== window.location.origin) {
        const sesion = await pedir("/sesion");
        credencial = sesion.token_acceso;
    }
    const opciones = {
        method: metodo,
        cache: "no-store",
        headers: { Authorization: "Bearer " + credencial }
    };
    if (datos !== undefined) {
        opciones.headers["Content-Type"] = "application/json";
        opciones.body = JSON.stringify(datos);
    }

    const respuesta = await fetch(url, opciones);
    if (respuesta.status === 401) {
        volverAlLogin();
        throw new Error("La sesión ya no está activa.");
    }

    const resultado = await respuesta.json();
    if (!respuesta.ok) {
        throw new Error(resultado.mensaje || "No se pudo completar la solicitud.");
    }
    return resultado;
}

function texto(contenedor, etiqueta, contenido) {
    const elemento = document.createElement(etiqueta);
    elemento.textContent = contenido;
    contenedor.append(elemento);
    return elemento;
}

function boton(contenedor, nombre, accion) {
    const elemento = texto(contenedor, "button", nombre);
    elemento.type = "button";
    elemento.className = "boton-secundario";
    elemento.onclick = async function () {
        elemento.disabled = true;
        try {
            await accion();
        } finally {
            elemento.disabled = false;
        }
    };
    return elemento;
}

function tarjeta(lista, titulo) {
    const elemento = document.createElement("article");
    elemento.className = "mesa";
    texto(elemento, "h3", titulo);
    lista.append(elemento);
    return elemento;
}
