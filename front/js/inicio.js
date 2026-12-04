"use strict";

async function iniciar() {
    if (!token || sessionStorage.getItem("token") !== token) {
        volverAlLogin();
        return;
    }
    const estado = document.getElementById("estado-sesion");
    try {
        const datos = await pedir("/sesion");
        document.getElementById("nombre-usuario").textContent = datos.usuario.nombre;
        document.getElementById("rol-usuario").textContent = "Rol: " + datos.usuario.rol;
        estado.textContent = "";
        panel.hidden = false;
        await cargarMesas();
        await cargarReservas();
    } catch (error) {
        estado.textContent = error.message;
        document.getElementById("volver-login").hidden = false;
    }
}

document.getElementById("cerrar-sesion").onclick = async function () {
    this.disabled = true;
    try {
        await pedir("/logout", "POST");
        volverAlLogin();
    } catch (error) {
        document.getElementById("mensaje").textContent = error.message;
    } finally {
        this.disabled = false;
    }
};
window.addEventListener("pageshow", iniciar);

const titulosPanel = {
    "crear-mesa": "Crear mesa",
    "editar-mesa": "Editar mesa",
    mesas: "Consultar mesas",
    "estado-mesa": "Cambiar estado de mesa",
    "crear-reserva": "Crear reserva",
    "editar-reserva": "Editar reserva",
    reservas: "Consultar reservas",
    "cancelar-reserva": "Cancelar reserva"
};

for (const acceso of document.querySelectorAll("[data-vista]")) {
    acceso.onclick = function () {
        const vista = acceso.dataset.vista;
        const esMesa = vista === "mesas" || vista.endsWith("-mesa");
        const esReserva = vista === "reservas" || vista.endsWith("-reserva");
        document.getElementById("vista-salon").hidden = vista !== "salon";
        document.getElementById("vista-mesas").hidden = !esMesa;
        document.getElementById("vista-reservas").hidden = !esReserva;

        const esProducto = vista === "productos" || vista.endsWith("-producto");
        document.getElementById("vista-productos").hidden = !esProducto;
        if (esProducto) {
            abrirProductos(vista, acceso.textContent);
        }

        const esPedido = vista === "pedidos" || vista.endsWith("-pedido");
        document.getElementById("vista-pedidos").hidden = !esPedido;
        if (esPedido) {
            abrirPedidos(vista, acceso.textContent);
        }

        if (!esPedido) {
            consultaPedidos++;
            limpiarMesaPedido();
        }

        if (vista === "salon") {
            cargarMesas();
        }

        if (esMesa) {
            modoMesas = vista;
            document.getElementById("titulo-mesas").textContent = titulosPanel[vista];
            document.querySelector(".filtros-mesas").hidden = vista === "crear-mesa" || vista === "editar-mesa";
            document.getElementById("filtro-personas").hidden = vista !== "mesas";
            if (vista === "editar-mesa") {
                filtroMesa.value = "";
            }
            listaMesas.hidden = vista === "crear-mesa";
            document.getElementById("actualizar-mesas").hidden = vista === "crear-mesa";
            mensajeMesas.textContent = "";
            nuevaMesa();
            mostrarMesas();
        }
        if (esReserva) {
            modoReservas = vista;
            document.getElementById("titulo-reservas").textContent = titulosPanel[vista];
            filtros.hidden = vista === "crear-reserva" || vista === "editar-reserva";
            document.getElementById("filtro-fecha-reserva").hidden = vista !== "reservas";
            document.getElementById("filtro-estado-reserva").hidden = vista !== "reservas";
            listaReservas.hidden = vista === "crear-reserva";
            estadoReservas.hidden = vista === "crear-reserva";
            mensajeReservas.textContent = "";
            nuevaReserva();
            if (vista !== "crear-reserva") {
                cargarReservas();
            }
        }
    };
}
