import { pagoTurno, nominaPorPersona, totalNomina, esDominical, valorHora, sinTarifa, claveDePeriodo } from "../src/nomina.js";
let ok = 0, mal = 0;
const igual = (nombre, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) { ok++; } else { mal++; console.log("✘", nombre, "→", a, "esperaba", b); } };
const H = 3600000;
const lun = new Date(2026, 11, 7, 8, 0).getTime();   // lunes 7 dic 2026
const dom = new Date(2026, 11, 6, 8, 0).getTime();   // domingo 6 dic 2026
const AHORA = new Date(2026, 11, 12, 12, 0).getTime();
const turno = (ini, horas, extra = 0, mas = {}) => ({ uid: "a", nombre: "Ana", entradaTs: ini, salidaTs: ini + horas * H, ...(extra ? { extraMin: extra } : {}), ...mas });
const tH = { modo: "hora", hora: 6000, horaExtra: 9000, horaDominical: 8000, horaExtraDominical: 12000 };

igual("lunes 8 h por hora", pagoTurno(turno(lun, 8), tH, AHORA).pago, 48000);
igual("lunes 8 h con 2 h extra", pagoTurno(turno(lun, 8, 120), tH, AHORA).pago, 6 * 6000 + 2 * 9000);
igual("domingo 8 h", pagoTurno(turno(dom, 8), tH, AHORA).pago, 64000);
igual("domingo con extra dominical", pagoTurno(turno(dom, 8, 60), tH, AHORA).pago, 7 * 8000 + 12000);
igual("festivo marcado en lunes", pagoTurno(turno(lun, 4, 0, { festivo: true }), tH, AHORA).pago, 32000);
igual("es dominical", [esDominical(turno(dom, 1)), esDominical(turno(lun, 1))], [true, false]);
igual("extra vacía usa hora normal", pagoTurno(turno(lun, 8, 60), { modo: "hora", hora: 5000 }, AHORA).pago, 40000);
igual("extra dominical vacía usa la dominical", valorHora({ hora: 5000, horaDominical: 7000 }, { extra: true, dominical: true }), 7000);
const tD = { modo: "dia", dia: 50000, diaDominical: 70000, horaExtra: 8000 };
igual("modo día normal", pagoTurno(turno(lun, 5), tD, AHORA).pago, 50000);
igual("modo día dominical", pagoTurno(turno(dom, 5), tD, AHORA).pago, 70000);
igual("modo día + 1 h extra", pagoTurno(turno(lun, 9, 60), tD, AHORA).pago, 58000);
igual("día dominical vacío usa el normal", pagoTurno(turno(dom, 5), { modo: "dia", dia: 40000 }, AHORA).pago, 40000);
igual("turno abierto no cuenta", pagoTurno({ uid: "a", entradaTs: AHORA - 2 * H }, tH, AHORA).cuenta, false);
igual("turno olvidado no cuenta", pagoTurno({ uid: "a", entradaTs: AHORA - 30 * H }, tH, AHORA).pago, 0);
igual("extra no pasa de lo trabajado", pagoTurno(turno(lun, 2, 600), tH, AHORA).pago, 2 * 9000);
igual("sin tarifa", [sinTarifa(undefined), sinTarifa({ modo: "hora" }), sinTarifa({ modo: "dia", dia: 1 }), sinTarifa({ modo: "hora", hora: 1 })], [true, true, false, false]);
const m = nominaPorPersona([turno(lun, 8), turno(dom, 8), { uid: "a", nombre: "Ana", entradaTs: AHORA - H }, { uid: "b", nombre: "Beto", entradaTs: lun, salidaTs: lun + 4 * H }], { a: tH }, AHORA);
igual("total Ana", m.get("a").total, 48000 + 64000);
igual("Ana falta salida", m.get("a").faltaSalida, 1);
igual("Beto sin tarifa paga 0", [m.get("b").total, m.get("b").sinTarifa], [0, true]);
igual("total general", totalNomina(m), 112000);
igual("redondeo al peso al final", nominaPorPersona([turno(lun, 1, 0), turno(lun + 2 * H, 0.5)], { a: { modo: "hora", hora: 3333 } }, AHORA).get("a").total, Math.round(3333 * 1.5));
igual("clave de período", claveDePeriodo(2026, 11, "q2"), "2026-12-q2");
console.log(mal ? `✘ ${mal} fallan, ${ok} bien` : `✔ nómina: ${ok} pruebas OK`);
process.exit(mal ? 1 : 0);
