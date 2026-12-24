/* Ajustes de finanzas de cada negocio (se guardan en config.finanzas). Nada va fijo en el código. */
const num = (v, min, max) => Math.min(max, Math.max(min, Number(v) || 0));

export function ajustesFinanzas(config) {
  const f = (config && config.finanzas) || {};
  const d = f.datafono || {};
  return {
    baseDiaria: Math.round(num(f.baseDiaria, 0, 1e9)),
    datafono: { activo: d.activo === true, comisionPct: num(d.comisionPct, 0, 100), retencionPct: num(d.retencionPct, 0, 100) },
    propinasAlEquipo: f.propinasAlEquipo !== false,
    cobraDomicilio: f.cobraDomicilio === true,
    gastosFijos: Object.values(f.gastosFijos || {}).map((g) => ({ nombre: String((g && g.nombre) || ""), mensual: Math.round(num(g && g.mensual, 0, 1e10)) })),
    fechaInicio: Number(f.fechaInicio) || null,
  };
}
