/* Textos en lenguaje de todos los días para los cambios que chocaron al volver el internet (puros: se prueban con `npm run sinconexion:probar`). */
const ETIQUETA = { cuentas: "Cuenta", orders: "Pedido", deudas: "Cuenta pendiente", turnos: "Turno de caja", inventario: "Inventario", reservas: "Reserva", auditoria: "Registro de control", facturacion: "Factura electrónica" };
const MOTIVO = {
  "cuenta-cerrada-en-otro-dispositivo": "Aquí se registró un cobro, pero esa cuenta ya se había cerrado o cambiado desde otro dispositivo. No se aplicó para no cobrar dos veces. Revisa la cuenta y, si hace falta, cóbrala de nuevo.",
  "creado-en-ambos": "El mismo registro se creó en dos dispositivos a la vez. Se conservó el que ya estaba en el servidor.",
  "borrado-en-servidor": "Ese registro se borró desde otro dispositivo mientras aquí se editaba.",
  "sin-permiso": "Esta cuenta no tiene permiso para guardar ese cambio.",
  "facturacion-no-disponible": "La factura de esta cuenta no se pudo enviar: la facturación electrónica no está disponible en el servidor. Avísale al administrador y emítela de nuevo desde Caja.",
};
const dinero = (n) => `$${Math.round(n).toLocaleString("es-CO")}`;

export function rutaDe(op) { return op.ruta || (op.pedido ? `orders/${op.pedido.id}` : ""); }

const METODO = { efectivo: "efectivo", tarjeta: "tarjeta", transferencia: "transferencia" };
const hora = (ts) => { if (!ts) return ""; const d = new Date(ts); return d.toLocaleString("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); };

/*
 * ctx (opcional): { cuentas, nombreMesa(id) } → con él se dice la mesa en vez del código,
 * qué se hizo, cuándo, cómo está la cuenta ahora y qué conviene hacer.
 * Devuelve { titulo, detalle, hecho[], ahora, consejo }.
 */
export function describirConflicto(cf, ctx = {}) {
  const ruta = rutaDe(cf);
  const [col, id] = ruta.split("/");
  const motivo = (cf.detalle && cf.detalle.motivo) || "error";
  let detalle = MOTIVO[motivo] || (cf.detalle && cf.detalle.mensaje) || "Este cambio no se pudo guardar.";
  let titulo = `${ETIQUETA[col] || col || "Cambio"}${id ? ` ${id.length > 14 ? `…${id.slice(-8)}` : id}` : ""}`;
  const hecho = [];
  let ahora = "";
  let consejo = "";
  const actual = col === "cuentas" && id && Array.isArray(ctx.cuentas) ? ctx.cuentas.find((c) => c.id === id) : null;
  const mesaId = (actual && actual.mesa) || (cf.nuevo && cf.nuevo.mesa);
  const mesa = mesaId != null && ctx.nombreMesa ? ctx.nombreMesa(mesaId) : "";
  if (cf.tipo === "registro" && cf.nuevo && Array.isArray(cf.nuevo.pagos)) {
    const viejos = new Set(((cf.base && cf.base.pagos) || []).map((p) => p && p.id));
    const nuevos = cf.nuevo.pagos.filter((p) => p && !viejos.has(p.id));
    const monto = nuevos.reduce((s, p) => s + (Number(p.monto) || 0), 0);
    if (mesa) titulo = `Cobro en ${mesa}`;
    if (monto > 0) {
      nuevos.forEach((p) => hecho.push(`Cobro de ${dinero(p.monto)} en ${METODO[p.metodoPago] || p.metodoPago || "efectivo"}${p.ts && p.ts > 1e9 ? ` · ${hora(p.ts)}` : ""}`));
      detalle += ` Monto cobrado aquí sin sincronizar: ${dinero(monto)}.`;
    }
    if (actual) {
      const pagado = (actual.pagos || []).reduce((s, p) => s + (Number(p && p.monto) || 0), 0);
      ahora = actual.estado === "pagada" ? `En el servidor la cuenta ya figura pagada (${dinero(pagado)} cobrados).` : actual.estado === "abierta" ? `En el servidor la cuenta sigue abierta${pagado > 0 ? ` con ${dinero(pagado)} ya cobrados` : " sin cobros"}.` : `En el servidor la cuenta figura «${actual.estado}».`;
      consejo = actual.estado === "pagada"
        ? "Lo más probable es que ya se cobró desde otro dispositivo: toca «Descartar». Si reintentas se cobraría de nuevo."
        : "Revisa la cuenta en Caja. Si el cliente ya pagó, descarta este aviso; si no, reintenta una sola vez.";
    } else if (col === "cuentas") {
      ahora = "Esa cuenta ya no aparece entre las abiertas (se cerró o se pagó).";
      consejo = "Revisa en Caja si ya está pagada. Si lo está, toca «Descartar»; reintentar podría cobrar dos veces.";
    }
  } else if (mesa) {
    titulo = `${ETIQUETA[col] || "Cambio"} · ${mesa}`;
  }
  if (!consejo) consejo = "Si lo que se quería hacer ya quedó hecho, toca «Descartar». Reintenta solo si falta y no lo hizo nadie más.";
  return { titulo, detalle, hecho, ahora, consejo };
}
