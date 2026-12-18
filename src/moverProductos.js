/* Pasar productos de una mesa a otra (cuando se anotaron en la mesa equivocada). Función pura: no escribe nada.
   No toca el inventario (los productos siguen vendidos) ni borra pedidos: el pedido entero cambia de cuenta, o se parte en dos. */
import { conProgreso, itemListos, itemServidos, cuentaOrders, cuentaGranTotal, pagosTotal, qtyAsignadaPorProducto, itemsAgregados } from "./utilidades.js";
import { consumoDeItems } from "./logica.js";

export const claveLinea = (orderId, i) => `${orderId}:${i}`;
export const lineasDe = (orders, cuentaId) => cuentaOrders(orders, cuentaId).filter((o) => o.estado !== "cancelado")
  .flatMap((o) => o.items.map((it, i) => ({ clave: claveLinea(o.id, i), order: o, item: it })));

/** seleccion: { "orderId:indice": cantidad }. Devuelve { patch, vacia, error }. */
export function planMover({ orders, cuenta, destino, seleccion, menu = [], nuevoId, quien, ahora }) {
  const patch = {};
  const marca = { movidoDe: cuenta.mesa, movidoPor: quien, movidoTs: ahora };
  cuentaOrders(orders, cuenta.id).filter((o) => o.estado !== "cancelado").forEach((o) => {
    const quedan = [], salen = [];
    let movidas = 0;
    o.items.forEach((it, i) => {
      const n = Math.max(0, Math.min(it.qty, seleccion[claveLinea(o.id, i)] || 0));
      if (!n) { quedan.push(it); return; }
      movidas += n;
      const listos = itemListos(o, it), servidos = itemServidos(o, it);
      const s = Math.min(n, servidos), l = Math.min(n, listos);
      salen.push({ ...it, qty: n, listos: l, servidos: s });
      if (it.qty > n) quedan.push({ ...it, qty: it.qty - n, listos: listos - l, servidos: servidos - s });
    });
    if (!movidas) return;
    const base = { ...o, cuentaId: destino.id, mesa: destino.mesa, ...marca };
    if (!quedan.length) { patch[o.id] = base; return; }
    const total = o.consumo || {};
    const sale = Object.fromEntries(Object.entries(consumoDeItems(salen, menu)).map(([k, v]) => [k, Math.min(v, total[k] || 0)]).filter(([, v]) => v > 0));
    const queda = Object.fromEntries(Object.entries(total).map(([k, v]) => [k, v - (sale[k] || 0)]).filter(([, v]) => v > 0));
    patch[o.id] = { ...conProgreso(o, quedan), consumo: queda };
    const id = nuevoId();
    patch[id] = { ...conProgreso(base, salen), id, consumo: sale };
  });

  if (!Object.keys(patch).length) return { patch, vacia: false, error: "Elige qué vas a mover." };
  const despues = [...orders.filter((o) => !patch[o.id]), ...Object.values(patch)];
  const vacia = !lineasDe(despues, cuenta.id).length;
  let error = "";
  if (pagosTotal(cuenta) > 0) {
    const asignado = qtyAsignadaPorProducto(cuenta);
    const hay = Object.fromEntries(itemsAgregados(despues, cuenta.id).map((x) => [x.key, x.qty]));
    if (Object.entries(asignado).some(([k, v]) => v > (hay[k] || 0))) error = "Ese producto ya lo pagó alguien en esta mesa.";
    else if (cuentaGranTotal(despues, cuenta) <= pagosTotal(cuenta)) error = "Ya se cobró parte de la cuenta: no puede quedar en menos de lo pagado.";
  }
  return { patch, vacia, error };
}
