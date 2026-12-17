// Prueba las cuentas de horas de trabajo (src/horasTrabajo.js). Uso:  npm run horas:probar
import {
  estadoTurno, duracionMin, minutosLegible, horasDecimales, aplanar, rangoPeriodo, enPeriodo, turnoAbiertoDe,
  resumenPorPersona, tsDeFechaHora, salidaDesdeHora, validarTurno, csvHoras,
} from "../src/horasTrabajo.js";

let fallos = 0, total = 0;
const ok = (cond, texto) => { total++; if (!cond) { fallos++; console.log("✘", texto); } };
const igual = (a, b, texto) => ok(JSON.stringify(a) === JSON.stringify(b), `${texto} (esperaba ${JSON.stringify(b)}, dio ${JSON.stringify(a)})`);

const H = 3600000;
const t = (f, h) => tsDeFechaHora(f, h);
const AHORA = t("2026-12-09", "15:00");

// formato
igual(minutosLegible(450), "7 h 30 min", "450 min");
igual(minutosLegible(45), "45 min", "45 min");
igual(minutosLegible(180), "3 h", "3 horas justas");
igual(horasDecimales(450), "7,5 h", "decimales");
igual(horasDecimales(245), "4,08 h", "decimales con redondeo");

// estados y duración
const cerrado = { uid: "a", nombre: "Ana", entradaTs: t("2026-12-09", "08:00"), salidaTs: t("2026-12-09", "16:30") };
igual(duracionMin(cerrado, AHORA), 510, "turno cerrado");
const abierto = { uid: "a", nombre: "Ana", entradaTs: t("2026-12-09", "12:00") };
igual(estadoTurno(abierto, AHORA), "abierto", "turno en curso");
igual(duracionMin(abierto, AHORA), 180, "duración del turno en curso");
const olvido = { uid: "b", nombre: "Beto", entradaTs: t("2026-12-08", "08:00") };
igual(estadoTurno(olvido, AHORA), "olvido", "salida olvidada");
igual(duracionMin(olvido, AHORA), 0, "una salida olvidada no suma horas");
ok(turnoAbiertoDe([olvido], "b", AHORA) === null, "un turno olvidado no impide empezar el de hoy");
ok(turnoAbiertoDe([abierto, cerrado], "a", AHORA) === abierto, "encuentra el turno abierto");

// turno de madrugada: entra 6 p. m., sale 1 a. m. (día siguiente)
const e = t("2026-12-05", "18:00");
igual(salidaDesdeHora(e, "01:00") - e, 7 * H, "salida de madrugada pasa al día siguiente");
igual(salidaDesdeHora(e, "22:00") - e, 4 * H, "salida el mismo día");

// resumen: 4 horas como reemplazo + extras
const reg = [
  { id: "1", uid: "a", nombre: "Ana", entradaTs: t("2026-12-01", "08:00"), salidaTs: t("2026-12-01", "17:00"), extraMin: 60, tipo: "normal" },
  { id: "2", uid: "a", nombre: "Ana", entradaTs: t("2026-12-02", "08:00"), salidaTs: t("2026-12-02", "12:00"), tipo: "reemplazo" },
  { id: "3", uid: "b", nombre: "Beto", entradaTs: t("2026-12-01", "10:00"), salidaTs: t("2026-12-01", "14:00"), tipo: "normal" },
  olvido,
];
const res = resumenPorPersona(reg, AHORA);
igual(res[0].uid, "a", "ordena por horas");
igual([res[0].min, res[0].extraMin, res[0].reemplazoMin, res[0].turnos, res[0].dias], [780, 60, 240, 2, 2], "resumen de Ana");
igual([res[1].min, res[1].faltaSalida], [240, 1], "Beto: 4 h y un turno sin salida");
const extraAbsurdo = resumenPorPersona([{ uid: "c", nombre: "C", entradaTs: t("2026-12-01", "08:00"), salidaTs: t("2026-12-01", "10:00"), extraMin: 600 }], AHORA);
igual(extraAbsurdo[0].extraMin, 120, "las extras nunca superan lo trabajado");

// períodos
const mes = rangoPeriodo(2026, 11, "mes"), q1 = rangoPeriodo(2026, 11, "q1"), q2 = rangoPeriodo(2026, 11, "q2");
igual(enPeriodo(reg, mes.desde, mes.hasta).length, 4, "el mes trae todos los turnos del mes");
igual(enPeriodo(reg, q1.desde, q1.hasta).length, 4, "primera quincena");
igual(enPeriodo(reg, q2.desde, q2.hasta).length, 0, "segunda quincena vacía");
ok(q1.hasta === q2.desde, "las quincenas se tocan sin huecos");

// aplanar
igual(aplanar({ a: { x: { entradaTs: 5 }, y: null }, b: { z: { entradaTs: 7, uid: "b" } } }).map((r) => `${r.uid}/${r.id}`), ["a/x", "b/z"], "aplanar el árbol");

// validación
const ent = t("2026-12-09", "08:00");
igual(validarTurno({ entradaTs: ent, salidaTs: ent + 6 * H }, [], AHORA), "", "turno normal");
ok(validarTurno({ entradaTs: ent, salidaTs: ent - H }, [], AHORA) !== "", "salida antes de la entrada");
ok(validarTurno({ entradaTs: ent, salidaTs: ent + 30 * H }, [], AHORA) !== "", "más de 24 horas");
ok(validarTurno({ entradaTs: ent, salidaTs: ent + 2 * H, extraMin: 180 }, [], AHORA) !== "", "extras mayores que lo trabajado");
ok(validarTurno({ entradaTs: ent, salidaTs: ent + 2 * H, extraMin: 120 }, [], AHORA) === "", "extras iguales a lo trabajado");
ok(validarTurno({ entradaTs: ent, salidaTs: AHORA + 5 * H }, [], AHORA) !== "", "salida en el futuro");
ok(validarTurno({ entradaTs: ent, salidaTs: ent + 4 * H }, [{ entradaTs: ent + 2 * H, salidaTs: ent + 6 * H }], AHORA) !== "", "turnos encimados");
ok(validarTurno({ entradaTs: ent + 4 * H, salidaTs: ent + 6 * H }, [{ entradaTs: ent, salidaTs: ent + 4 * H }], AHORA) === "", "uno termina cuando empieza el otro");
ok(validarTurno({ entradaTs: ent, extraMin: 30 }, [], AHORA) !== "", "extras sin salida");

// CSV
const archivo = csvHoras(reg, AHORA);
ok(archivo.startsWith("﻿"), "el CSV abre bien en Excel (BOM)");
ok(archivo.includes('"Ana";"01/12/2026";"08:00";"17:00";"9";"1";"Normal"'), "fila del turno con extras");
ok(archivo.includes("(falta marcar salida)"), "marca la salida olvidada");
ok(archivo.includes('"TOTALES"'), "trae los totales");

// jornada, extras y turnos sin reloj
const { conExtra, parcheSalida, turnosEnExtra, reloj } = await import("../src/turnos.js");
const { pagoTurno } = await import("../src/nomina.js");
const e0 = t("2026-12-09", "06:00"), turno9 = { id: "x", uid: "a", entradaTs: e0, salidaTs: e0 + 9 * H };
igual(parcheSalida(turno9, { turnoHoras: 8 }, e0 + 9 * H).extraMin, 60, "9 h con jornada de 8 dan 60 min extra");
igual(conExtra(turno9, { turnoDesde: e0 + 1 }, AHORA).extraMin, undefined, "lo anterior a la configuración no cambia");
igual(conExtra(turno9, { turnoDesde: e0 }, AHORA).extraMin, 60, "lo posterior separa las extra solo");
igual(conExtra({ ...turno9, extraMin: 0 }, { turnoDesde: e0 }, AHORA).extraMin, 0, "un cero puesto a mano se respeta");
igual(turnosEnExtra([{ id: "y", uid: "a", entradaTs: AHORA - 8.5 * H }], {}, AHORA).length, 1, "avisa al pasar 8 h");
igual(turnosEnExtra([{ id: "y", uid: "a", entradaTs: AHORA - 8.5 * H }], { a: { avisarExtra: false } }, AHORA).length, 0, "respeta el aviso apagado");
igual(reloj(255), "04h 15m", "formato de reloj");
igual(pagoTurno({ entradaTs: e0, salidaTs: e0, sinReloj: true, cantidad: 0.5 }, { modo: "dia", dia: 50000 }, AHORA).pago, 25000, "medio turno paga medio día");

console.log(fallos ? `✘ ${fallos} de ${total} pruebas de horas fallaron.` : `✔ ${total} de ${total} pruebas de horas cumplen lo esperado.`);
process.exit(fallos ? 1 : 0);
