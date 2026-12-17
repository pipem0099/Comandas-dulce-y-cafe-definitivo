/*
 * Horas de trabajo del equipo. Funciones PURAS (se prueban con `npm run horas:probar`).
 *
 * Un registro = un turno de trabajo de UNA persona, con su propia entrada y salida (cada quien llega y se va a su hora,
 * no depende de abrir ni cerrar caja):
 *   { uid, nombre, entradaTs, salidaTs?, extraMin?, tipo: "normal" | "reemplazo", nota?, creadoPor?, editadoPor?, editadoTs? }
 *   · sin `salidaTs` = la persona sigue trabajando (turno abierto).
 *   · `extraMin` = de los minutos trabajados, cuántos fueron horas extra (lo anota el administrador).
 *   · el turno pertenece al día en que EMPEZÓ (uno que termina de madrugada cuenta en el día en que entró).
 * En Firebase viven en horasTrabajo/{uid}/{id} (el id es la llave: no se guarda dentro del registro).
 */
const MIN = 60000;
const HORA = 60 * MIN;
export const MAX_TURNO_H = 24;      // un turno no puede durar más de un día
export const OLVIDO_H = 16;         // un turno abierto por más de esto = se olvidó marcar la salida
export const TIPOS_TURNO = [{ v: "normal", label: "Normal" }, { v: "reemplazo", label: "Reemplazo" }];

const num = (v) => (typeof v === "number" && isFinite(v) ? v : 0);
const pad = (n) => String(n).padStart(2, "0");

/** Estado de un turno: "cerrado", "abierto" (sigue trabajando) o "olvido" (lleva tantas horas abierto que nadie marcó la salida). */
export function estadoTurno(r, ahora) {
  if (num(r.salidaTs) > 0) return "cerrado";
  return ahora - num(r.entradaTs) > OLVIDO_H * HORA ? "olvido" : "abierto";
}

/** Minutos trabajados. Un turno con la salida olvidada no suma (no se sabe cuándo se fue): el administrador lo corrige. */
export function duracionMin(r, ahora) {
  const e = estadoTurno(r, ahora);
  if (e === "olvido") return 0;
  const fin = e === "cerrado" ? r.salidaTs : ahora;
  return Math.max(0, Math.round((fin - num(r.entradaTs)) / MIN));
}

/** 450 → "7 h 30 min" · 45 → "45 min" · 180 → "3 h" · 0 → "0 min" */
export function minutosLegible(min) {
  const m = Math.max(0, Math.round(num(min)));
  const h = Math.floor(m / 60), r = m % 60;
  if (h === 0) return `${r} min`;
  return r === 0 ? `${h} h` : `${h} h ${r} min`;
}

/** 450 → "7,5 h" (para liquidar: horas con decimales) */
export function horasDecimales(min) {
  const h = Math.round((Math.max(0, num(min)) / 60) * 100) / 100;
  return `${String(h).replace(".", ",")} h`;
}

/** Convierte horasTrabajo ({uid: {id: registro}}) en una lista plana. */
export function aplanar(arbol) {
  const lista = [];
  Object.entries(arbol || {}).forEach(([uid, porId]) => {
    Object.entries(porId || {}).forEach(([id, r]) => {
      if (r && typeof r === "object" && num(r.entradaTs) > 0) lista.push({ ...r, id, uid: r.uid || uid });
    });
  });
  return lista;
}

/** Rango [desde, hasta) del período: "mes" completo, "q1" (días 1 a 15) o "q2" (16 al fin de mes). `mes` va de 0 a 11. */
export function rangoPeriodo(anio, mes, tipo = "mes") {
  if (tipo === "q1") return { desde: new Date(anio, mes, 1).getTime(), hasta: new Date(anio, mes, 16).getTime() };
  if (tipo === "q2") return { desde: new Date(anio, mes, 16).getTime(), hasta: new Date(anio, mes + 1, 1).getTime() };
  return { desde: new Date(anio, mes, 1).getTime(), hasta: new Date(anio, mes + 1, 1).getTime() };
}

export const enPeriodo = (registros, desde, hasta) => registros.filter((r) => r.entradaTs >= desde && r.entradaTs < hasta);

/** Clave de día local "YYYY-MM-DD" del momento en que empezó el turno. */
export const diaDe = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

/** El turno abierto de una persona (el que de verdad sigue en curso; uno olvidado no cuenta, para poder empezar el de hoy). */
export function turnoAbiertoDe(registros, uid, ahora) {
  return registros.filter((r) => r.uid === uid && estadoTurno(r, ahora) === "abierto").sort((a, b) => b.entradaTs - a.entradaTs)[0] || null;
}

/**
 * Resumen por persona (de mayor a menor número de horas):
 *   { uid, nombre, min, extraMin, normalMin, reemplazoMin, turnos, dias, faltaSalida }
 * `min` ya incluye las extras (extraMin es "de esos, cuántos fueron extra"). `faltaSalida` = turnos con la salida sin marcar.
 */
export function resumenPorPersona(registros, ahora) {
  const mapa = new Map();
  registros.forEach((r) => {
    const p = mapa.get(r.uid) || { uid: r.uid, nombre: r.nombre || "", min: 0, extraMin: 0, normalMin: 0, reemplazoMin: 0, turnos: 0, dias: new Set(), faltaSalida: 0 };
    if (r.nombre) p.nombre = r.nombre;
    const d = duracionMin(r, ahora);
    if (estadoTurno(r, ahora) === "olvido") p.faltaSalida += 1;
    else {
      p.min += d; p.turnos += r.sinReloj ? num(r.cantidad) : 1; p.dias.add(diaDe(r.entradaTs));
      p.extraMin += Math.min(d, Math.max(0, num(r.extraMin)));
      if (r.tipo === "reemplazo") p.reemplazoMin += d; else p.normalMin += d;
    }
    mapa.set(r.uid, p);
  });
  return [...mapa.values()].map((p) => ({ ...p, dias: p.dias.size })).sort((a, b) => b.min - a.min);
}

/** Pasa "2026-12-09" + "08:30" a milisegundos (hora local). */
export function tsDeFechaHora(fecha, hora) {
  const [y, mo, d] = String(fecha || "").split("-").map(Number);
  const [h, mi] = String(hora || "").split(":").map(Number);
  if (![y, mo, d, h, mi].every((n) => Number.isFinite(n))) return null;
  return new Date(y, mo - 1, d, h, mi, 0, 0).getTime();
}

/** Salida a partir de la hora: el mismo día de la entrada, o el siguiente si esa hora ya pasó (cierre de madrugada). */
export function salidaDesdeHora(entradaTs, hora) {
  const e = new Date(entradaTs);
  const t = tsDeFechaHora(`${e.getFullYear()}-${pad(e.getMonth() + 1)}-${pad(e.getDate())}`, hora);
  if (t === null) return null;
  return t > entradaTs ? t : t + 24 * HORA;
}

/**
 * Revisa un turno antes de guardarlo. Devuelve el texto del problema, o "" si está bien.
 * `otros` = los demás registros de esa persona (sin el que se edita) para detectar turnos encimados.
 */
export function validarTurno({ entradaTs, salidaTs, extraMin }, otros = [], ahora = Date.now()) {
  if (!(num(entradaTs) > 0)) return "Falta la hora de entrada.";
  if (num(salidaTs) > 0) {
    if (salidaTs <= entradaTs) return "La salida tiene que ser después de la entrada.";
    if (salidaTs - entradaTs > MAX_TURNO_H * HORA) return `Un turno no puede durar más de ${MAX_TURNO_H} horas. Revisa las horas.`;
    if (salidaTs > ahora + 5 * MIN) return "La salida no puede ser en el futuro.";
    const trabajados = Math.round((salidaTs - entradaTs) / MIN);
    if (num(extraMin) > trabajados) return "Las horas extra no pueden ser más que las horas trabajadas.";
  } else if (num(extraMin) > 0) return "Para anotar horas extra primero marca la salida.";
  const fin = num(salidaTs) > 0 ? salidaTs : Infinity;
  const choca = otros.some((o) => {
    if (o.sinReloj || estadoTurno(o, ahora) === "olvido") return false;
    const oFin = num(o.salidaTs) > 0 ? o.salidaTs : Infinity;
    return entradaTs < oFin && o.entradaTs < fin;
  });
  return choca ? "Ese turno se cruza con otro de la misma persona." : "";
}

/** Nuevo turno abierto «desde ahora». */
export function nuevaEntrada({ usuario, ahora, tipo = "normal", nota = "", creadoPor }) {
  const r = { uid: usuario.uid, nombre: usuario.nombre || "", entradaTs: ahora, tipo, creadoPor: creadoPor || usuario.nombre || "" };
  if (nota) r.nota = String(nota).slice(0, 200);
  return r;
}

const csv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const fechaCsv = (ts) => { const d = new Date(ts); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
const horaCsv = (ts) => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const num2 = (min) => String(Math.round((min / 60) * 100) / 100).replace(".", ",");

/** CSV (con punto y coma, para que Excel en español lo abra en columnas) de todos los turnos del período + totales por persona. */
export function csvHoras(registros, ahora) {
  const orden = [...registros].sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es") || a.entradaTs - b.entradaTs);
  const filas = [["Persona", "Fecha", "Entrada", "Salida", "Horas trabajadas", "De esas, extra", "Tipo", "Nota"].map(csv).join(";")];
  orden.forEach((r) => {
    const e = estadoTurno(r, ahora), d = duracionMin(r, ahora);
    filas.push([
      r.nombre || "", fechaCsv(r.entradaTs), r.sinReloj ? `${num(r.cantidad)} turno` : horaCsv(r.entradaTs), r.sinReloj ? "" : e === "cerrado" ? horaCsv(r.salidaTs) : e === "abierto" ? "(sigue trabajando)" : "(falta marcar salida)",
      num2(d), num2(Math.min(d, num(r.extraMin))), r.tipo === "reemplazo" ? "Reemplazo" : "Normal", r.nota || "",
    ].map(csv).join(";"));
  });
  filas.push("");
  filas.push(["TOTALES", "Turnos", "Días", "Horas trabajadas", "De esas, extra", "Horas de reemplazo"].map(csv).join(";"));
  resumenPorPersona(registros, ahora).forEach((p) => filas.push([p.nombre, p.turnos, p.dias, num2(p.min), num2(p.extraMin), num2(p.reemplazoMin)].map(csv).join(";")));
  return "﻿" + filas.join("\r\n");
}
