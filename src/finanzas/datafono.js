/* Comisión del datáfono. Las tarifas se guardan con su fecha de inicio: cada pago usa la que regía ese día,
   así que cambiarla nunca altera ventas pasadas. */
export function tarifaEn(tarifas, ts) {
  return Object.values(tarifas || {}).filter((t) => t && t.desde <= ts).sort((a, b) => b.desde - a.desde)[0] || null;
}

export function comisionDatafono(ventas, tarifas) {
  let total = 0;
  (ventas || []).forEach((c) => {
    Object.values((c && c.pagos) || {}).forEach((p) => {
      if (!p || p.metodoPago !== "tarjeta") return;
      const t = tarifaEn(tarifas, p.ts || c.pagadaTs || 0);
      if (t) total += Math.round((Number(p.monto) || 0) * (Number(t.comisionPct || 0) + Number(t.retencionPct || 0)) / 100);
    });
  });
  return total;
}
