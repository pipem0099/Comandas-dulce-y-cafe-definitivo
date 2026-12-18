import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { HojaGestionMesa } from "../../src/pantallas/mesero/HojaGestionMesa.jsx";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let fallas = 0; const ok = (c, t) => { if (!c) fallas++; console.log(`${c ? "✔" : "✘"} ${t}`); };
const esperar = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const txt = () => document.body.textContent;
const btn = (t) => [...document.body.querySelectorAll("button")].find((b) => b.textContent.includes(t) || b.getAttribute("aria-label") === t);
const click = (el) => act(async () => { el.click(); await new Promise((r) => setTimeout(r, 40)); });
const cont = document.createElement("div"); document.body.appendChild(cont); const root = createRoot(cont);

let elegida = null, cerrada = false, movido = false;
const props = (extra = {}) => ({
  nombre: "Mesa 1", vacia: false, puedeMover: true, onMover: () => { movido = true; }, onCerrar: () => { cerrada = true; },
  trasladar: { sub: "Todo el pedido pasa a la otra mesa", mesas: [{ id: "2", nombre: "Mesa 2", ocupada: false }, { id: "3", nombre: "Mesa 3", ocupada: true }], onElegir: async (m) => { elegida = ["trasladar", m.nombre]; } },
  unir: { sub: "Quedarán en una sola cuenta", mesas: [{ id: "2", nombre: "Mesa 2", ocupada: false }], onElegir: async (m) => { elegida = ["unir", m.nombre]; } },
  ...extra,
});
let n = 0;
const pintar = (p) => act(async () => { root.render(<HojaGestionMesa key={++n} {...p} />); });

await pintar(props());
await esperar(60);
ok(txt().includes("Mesa 1") && txt().includes("Gestionar mesa") && txt().includes("Trasladar mesa") && txt().includes("Unir con otra mesa"), "Paso 1: título, subtítulo y las dos acciones");
ok(!btn("Cancelar") && !btn("Volver") && !!btn("Cerrar"), "Sin botones anchos de Cancelar/Volver; sí la × circular");
await click(btn("Trasladar mesa"));
ok(txt().includes("Trasladar Mesa 1") && txt().includes("Mesa 3") && txt().includes("Ocupada") && !!btn("Atrás"), "Paso 2: mesas destino (libres y ocupadas) y «Atrás»");
await click(btn("Atrás"));
ok(txt().includes("Gestionar mesa"), "«Atrás» vuelve al paso 1 sin abrir otra hoja");
await click(btn("Unir con otra mesa")); await click(btn("Mesa 2"));
ok(elegida && elegida[0] === "unir" && elegida[1] === "Mesa 2", "Tocar una mesa ejecuta la acción");
await esperar(400);
ok(cerrada, "Al terminar la hoja se cierra sola");

cerrada = false;
await pintar(props({ vacia: true })); await esperar(60);
ok(txt().includes("Agrega productos para trasladar o unir") && btn("Trasladar mesa").disabled, "Mesa vacía: opciones deshabilitadas con aviso");
await pintar(props({ vacia: true, inicial: "trasladar" })); await esperar(60);
ok(btn("Trasladar mesa") && btn("Trasladar mesa").disabled, "Mesa vacía: no se puede entrar directo a un paso");

console.log(fallas ? `✘ ${fallas} fallas` : "Todo correcto"); process.exit(fallas ? 1 : 0);
