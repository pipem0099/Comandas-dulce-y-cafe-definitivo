/*
 * Saldo acumulado de cada bolsillo desde que se activó la caja fuerte: lo que se ha apartado menos lo que ya se usó.
 * `r` es resultadoDelPeriodo() desde esa fecha.
 */
export function saldoBolsillos({ r, libro, turnos, desde }) {
  const asientos = Object.values(libro || {});
  const deshechos = new Set(asientos.filter((a) => a.tipo === "reverso").map((a) => a.corrige));
  const b = { insumos: r.costoProductos, operativo: r.nomina + r.fijos, ganancia: r.ventas - r.bolsillos.sinClasificar - r.costoProductos - r.nomina - r.fijos - r.comision, sinClasificar: r.bolsillos.sinClasificar };
  const usado = { insumos: 0, operativo: 0 };
  const gastar = (bolsillo, monto) => { b[bolsillo] -= monto; if (bolsillo in usado) usado[bolsillo] += monto; };

  asientos.filter((a) => a.ts >= desde && a.tipo !== "reverso" && !deshechos.has(a.id)).forEach((a) => {
    if (a.tipo === "gasto") gastar(a.bolsillo === "insumos" ? "insumos" : "operativo", a.monto);
    else if (a.tipo === "retiro_dueno") b.ganancia -= a.monto;
    else if (a.tipo === "aporte") b.ganancia += a.monto;
    else if (a.tipo === "ajuste") b.ganancia += a.hacia ? a.monto : -a.monto;
  });
  Object.values(turnos || {}).forEach((t) => Object.values((t && t.movimientos) || {}).forEach((m) => {
    if (!m || m.anulado || m.ts < desde) return;
    const monto = Number(m.monto) || 0;
    if (m.categoria === "Pago a proveedor") gastar("insumos", monto);
    else if (m.categoria === "Gasto del negocio" || m.categoria === "Otra salida") gastar("operativo", monto);
    else if (m.categoria === "Retiro del dueño") b.ganancia -= monto;
    else if (m.categoria === "Aporte") b.ganancia += monto;
  }));
  return { ...b, usado };
}
