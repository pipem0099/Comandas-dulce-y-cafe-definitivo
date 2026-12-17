import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { HorasEquipo } from "../../src/pantallas/HorasEquipo.jsx";
import { AvisoTurnosActivos, useTurnosActivos } from "../../src/pantallas/TurnosActivos.jsx";
import { store } from "./firebase-stub.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let fallas = 0; const ok = (c, t) => { if (!c) fallas++; console.log(`${c ? "✔" : "✘"} ${t}`); };
const esperar = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const txt = () => document.body.textContent;
const btn = (t) => [...document.body.querySelectorAll("button")].find((b) => b.textContent.includes(t));
const click = (el) => act(async () => { el.click(); });

store.horasTrabajo = { a: { t1: { uid: "a", nombre: "Alison", entradaTs: Date.now() - 9 * 3600000, tipo: "normal" } } };
store.tarifasPersonal = { a: { modo: "dia", dia: 50000 } };
const cont = document.createElement("div"); document.body.appendChild(cont); const root = createRoot(cont);
let activos;
const Cierre = () => { activos = useTurnosActivos(true); return <AvisoTurnosActivos activos={activos} />; };

await act(async () => { root.render(<HorasEquipo equipo={[{ uid: "a", nombre: "Alison", activo: true }]} usuarioActual={{ nombre: "Jefe" }} onClose={() => {}} />); });
await esperar(50);
ok(txt().includes("En turno: 09h 00m / 8h") && txt().includes("Tiempo extra: +01h 00m"), "Horas: muestra tiempo en turno y extra");
await click(btn("Alison")); await click(btn("Tarifas"));
ok(txt().includes("Duración estándar del turno") && !!document.querySelector('[placeholder="Sin pago extra"]'), "Tarifas: jornada y aviso de extra sin pago");
await click(btn("Guardar tarifas")); await esperar(50);
ok(store.tarifasPersonal.a.turnoHoras === 8 && store.tarifasPersonal.a.avisarExtra === true, "Tarifas: guarda jornada y aviso");
await click(btn("Agregar turno"));
ok(txt().includes("Usar reloj de entrada y salida") && !txt().includes("De esas horas, extra"), "Turno por día: sin reloj y sin extras");

await act(async () => { root.render(<Cierre />); }); await esperar(50);
ok(txt().includes("1 persona sigue en turno"), "Cierre: lista los turnos abiertos");
let cerrado; await act(async () => { cerrado = await activos.finalizar(); });
const r = store.horasTrabajo.a.t1;
ok(cerrado && r.salidaTs > 0 && r.extraMin === 60, "Cierre: finaliza el turno y separa 60 min extra");

console.log(fallas ? `✘ ${fallas} fallas` : "Todo correcto"); process.exit(fallas ? 1 : 0);
