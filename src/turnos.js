/* Jornada estándar y horas extra. Funciones puras (pruebas: npm run horas:probar). */
import { estadoTurno, duracionMin } from "./horasTrabajo.js";

export const estandarHoras = (t) => (Number(t && t.turnoHoras) > 0 ? Number(t.turnoHoras) : 8);
export const estandarMin = (t) => Math.round(estandarHoras(t) * 60);
export const avisaExtra = (t) => !t || t.avisarExtra !== false;
export const extraSugerida = (trabajadosMin, tarifa) => Math.max(0, trabajadosMin - estandarMin(tarifa));

/** Turnos que la persona cerró sola (sin extras anotadas): las extra salen de su jornada, pero solo para turnos
    posteriores al día en que se configuró, así lo ya liquidado no cambia. */
export function conExtra(r, tarifa, ahora) {
  if (!tarifa || !tarifa.turnoDesde || r.sinReloj || typeof r.extraMin === "number") return r;
  if (estadoTurno(r, ahora) !== "cerrado" || r.entradaTs < tarifa.turnoDesde) return r;
  const extraMin = extraSugerida(duracionMin(r, ahora), tarifa);
  return extraMin > 0 ? { ...r, extraMin } : r;
}

/** Lo que se escribe al cerrar un turno abierto desde administración. */
export function parcheSalida(r, tarifa, salidaTs) {
  const extraMin = extraSugerida(Math.max(0, Math.round((salidaTs - r.entradaTs) / 60000)), tarifa);
  return extraMin > 0 ? { salidaTs, extraMin } : { salidaTs };
}

const dos = (n) => String(n).padStart(2, "0");
export const reloj = (min) => `${dos(Math.floor(min / 60))}h ${dos(Math.round(min % 60))}m`;

/** Turnos en curso que ya pasaron su jornada y cuya persona tiene el aviso activo. */
export function turnosEnExtra(registros, tarifas, ahora) {
  return registros.filter((r) => {
    const t = (tarifas || {})[r.uid];
    return estadoTurno(r, ahora) === "abierto" && avisaExtra(t) && duracionMin(r, ahora) >= estandarMin(t);
  });
}
