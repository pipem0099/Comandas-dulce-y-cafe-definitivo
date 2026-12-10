/*
 * Precios vigentes en las cuentas abiertas. Funciones PURAS (se prueban con `npm run precios:probar`).
 *
 * Cada producto de un pedido guarda el precio con que se pidió. Si después se cambia el precio en el menú, las cuentas que
 * todavía NO se cobran deben cobrarse al precio nuevo (si no, el negocio cobra de menos sin darse cuenta). Reglas:
 *   · Solo cuentas ABIERTAS y SIN pagos registrados. Una cuenta con un pago parcial (por producto, por partes…) conserva
 *     los precios con que se calculó ese pago, para que lo ya cobrado siga cuadrando.
 *   · Las cuentas ya pagadas o cerradas NUNCA cambian: son historia (ventas, reportes, comprobantes).
 *   · Los pedidos cancelados no se tocan.
 *   · El precio nuevo = precio actual del producto + las opciones que se eligieron (extras o rebajas ya guardados en el pedido).
 */
import { precioUnitario } from "./logica.js";
import { pagosDe } from "./dinero.js";

/**
 * Compara los pedidos de las cuentas abiertas con el menú actual.
 * Devuelve { cambios: { [pedidoId]: pedidoConPreciosNuevos }, lineas, cuentas, conPagos } donde
 *   lineas = productos cuyo precio cambió · cuentas = cuentas afectadas · conPagos = cuentas que se dejaron igual por tener pagos.
 */
export function preciosAjustados(menu, orders, cuentas) {
  const vacio = { cambios: {}, lineas: 0, cuentas: 0, conPagos: 0 };
  if (!Array.isArray(menu) || menu.length === 0 || !Array.isArray(orders) || !Array.isArray(cuentas)) return vacio;
  const porId = new Map(menu.map((m) => [m.id, m]));
  const libres = new Set();
  let conPagos = 0;
  cuentas.forEach((c) => {
    if (c.estado !== "abierta") return;
    if (pagosDe(c).length > 0) { conPagos += 1; return; }
    libres.add(c.id);
  });
  const cambios = {};
  const tocadas = new Set();
  let lineas = 0;
  orders.forEach((o) => {
    if (!libres.has(o.cuentaId) || o.estado === "cancelado" || !Array.isArray(o.items)) return;
    let cambio = false;
    const items = o.items.map((it) => {
      const m = porId.get(it.baseId || it.id);
      if (!m || !(Number(m.price) >= 0)) return it;
      const nuevo = precioUnitario(m, it.mods);
      if (nuevo === it.price) return it;
      cambio = true; lineas += 1;
      return { ...it, price: nuevo };
    });
    if (cambio) { cambios[o.id] = { ...o, items }; tocadas.add(o.cuentaId); }
  });
  return { cambios, lineas, cuentas: tocadas.size, conPagos };
}
