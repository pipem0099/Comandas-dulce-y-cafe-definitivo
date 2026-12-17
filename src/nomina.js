import { duracionMin, estadoTurno } from "./horasTrabajo.js";

/*
 * Nómina (lo que se le debe a cada persona por sus turnos). Funciones puras, con pruebas: npm run nomina:probar.
 *
 * Tarifas de una persona (las pone el administrador, en pesos):
 *   modo: "hora" (se paga por hora trabajada) o "dia" (se paga un valor fijo por turno/día)
 *   hora · horaExtra · horaDominical · horaExtraDominical   → valor de UNA hora
 *   dia · diaDominical                                      → valor de UN día (turno)
 * Lo que se deja vacío usa el valor de la hora normal (o del día normal): así basta con llenar lo que de verdad cambia.
 * Dominical = domingo o turno marcado como festivo. NO se calculan recargos de ley: cada valor lo pone el dueño.
 */
const HORA = 60;
const num = (v) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : 0; };
export const CAMPOS_TARIFA = ["hora", "horaExtra", "horaDominical", "horaExtraDominical", "dia", "diaDominical"];

export const esDominical = (r) => !!(r && r.festivo) || new Date(num(r && r.entradaTs)).getDay() === 0;

/** Valor de una hora según sea normal/extra y dominical o no. */
export function valorHora(t, { extra = false, dominical = false } = {}) {
  const base = num(t && t.hora);
  if (!extra) return dominical ? (num(t.horaDominical) || base) : base;
  return dominical ? (num(t.horaExtraDominical) || num(t.horaDominical) || num(t.horaExtra) || base) : (num(t.horaExtra) || base);
}
/** Valor de un día (turno) normal o dominical. */
export const valorDia = (t, dominical = false) => (dominical ? (num(t && t.diaDominical) || num(t && t.dia)) : num(t && t.dia));

/** ¿Falta poner la tarifa principal de esa persona? */
export const sinTarifa = (t) => !t || (t.modo === "dia" ? !num(t.dia) : !num(t.hora));

/** Pago de UN turno. Solo cuentan los turnos con salida marcada; uno abierto u olvidado vale 0 hasta que se cierre. */
export function pagoTurno(r, tarifa, ahora) {
  const t = tarifa || {};
  if (estadoTurno(r, ahora) !== "cerrado") return { pago: 0, min: 0, extraMin: 0, cuenta: false };
  if (r.sinReloj) { // turnos anotados sin reloj: cantidad × valor del día
    const cantidad = num(r.cantidad);
    return { pago: t.modo === "dia" ? cantidad * valorDia(t, esDominical(r)) : 0, min: 0, extraMin: 0, cuenta: true, turnos: cantidad };
  }
  const min = duracionMin(r, ahora);
  const extraMin = Math.min(num(r.extraMin), min);
  const dom = esDominical(r);
  const extraPago = (extraMin / HORA) * valorHora(t, { extra: true, dominical: dom });
  if (t.modo === "dia") return { pago: valorDia(t, dom) + extraPago, min, extraMin, cuenta: true };
  return { pago: ((min - extraMin) / HORA) * valorHora(t, { dominical: dom }) + extraPago, min, extraMin, cuenta: true };
}

/**
 * Nómina por persona de una lista de turnos: Map uid → { uid, nombre, total, turnos, min, extraMin, faltaSalida, sinTarifa }.
 * `tarifas` = { uid: tarifa }. El total se redondea al peso una sola vez (no turno por turno).
 */
export function nominaPorPersona(registros, tarifas, ahora) {
  const mapa = new Map();
  (registros || []).forEach((r) => {
    let p = mapa.get(r.uid);
    if (!p) { p = { uid: r.uid, nombre: r.nombre || "", total: 0, turnos: 0, min: 0, extraMin: 0, faltaSalida: 0, sinTarifa: sinTarifa((tarifas || {})[r.uid]) }; mapa.set(r.uid, p); }
    const x = pagoTurno(r, (tarifas || {})[r.uid], ahora);
    if (!x.cuenta) { p.faltaSalida += 1; return; }
    p.total += x.pago; p.turnos += x.turnos ?? 1; p.min += x.min; p.extraMin += x.extraMin;
  });
  mapa.forEach((p) => { p.total = Math.round(p.total); });
  return mapa;
}
export const totalNomina = (mapa) => [...mapa.values()].reduce((s, p) => s + p.total, 0);

/** Clave del período para marcar «pagado»: "2026-12-mes", "2026-12-q1"… */
export const claveDePeriodo = (anio, mes, tipo) => `${anio}-${String(mes + 1).padStart(2, "0")}-${tipo}`;
