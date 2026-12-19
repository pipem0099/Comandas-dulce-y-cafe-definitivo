import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { ProductoConfig } from "../../src/extras.jsx";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let fallas = 0; const ok = (c, t) => { if (!c) fallas++; console.log(`${c ? "✔" : "✘"} ${t}`); };
const esperar = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const click = (el) => act(async () => { el.click(); await new Promise((r) => setTimeout(r, 20)); });
const heads = (sel) => [...document.querySelectorAll(sel)];
const item = { id: "m", name: "Copa", cat: "Helados", price: 12000, grupos: [
  { id: "g1", nombre: "Sabores de helado", tipo: "varios", requerido: false, max: 3, opciones: [{ id: "o1", nombre: "Fresa", precio: 0, costo: 0 }, { id: "o2", nombre: "Brownie", precio: 2000, costo: 0 }] },
  { id: "g2", nombre: "Tamaño", tipo: "uno", requerido: true, max: 0, opciones: [{ id: "o3", nombre: "Pequeño", precio: 0, costo: 0 }] },
] };
let guardado = null;
const cont = document.createElement("div"); document.body.appendChild(cont);
await act(async () => { createRoot(cont).render(<ProductoConfig item={item} config={{}} insumos={[]} onSave={(v) => { guardado = v; }} onClose={() => {}} />); });
await esperar(30);
const txt = () => document.body.textContent;
ok(txt().includes("Sabores de helado") && txt().includes("Elige varias · hasta 3 · 2 opciones") && !txt().includes("Límite de opciones"), "Cada grupo se ve en una fila con su resumen y sin los campos de edición");
await click(heads(".op-grupo > .op-cab")[0]);
ok(txt().includes("Límite de opciones") && txt().includes("Selección obligatoria") && heads(".op-opcion").length === 2, "Al desplegar un grupo aparece todo su detalle");
await click(heads(".op-opcion > .op-cab")[1]);
ok(!!document.querySelector('input[value="Brownie"]') && !document.querySelector('input[value="Fresa"]'), "Una opción desplegada muestra su edición");
await click(heads(".op-opcion > .op-cab")[0]);
ok(!!document.querySelector('input[value="Fresa"]') && !document.querySelector('input[value="Brownie"]'), "Al abrir otra opción, la anterior se cierra");
await click(heads(".op-grupo > .op-cab")[1]);
ok(!txt().includes("Límite de opciones") && txt().includes("Pequeño"), "Al abrir otro grupo, el primero se cierra solo");
await click(heads("button").find((b) => b.textContent.includes("Guardar")));
ok(guardado && guardado.grupos.length === 2 && guardado.grupos[0].max === 3, "Guardar conserva los grupos y su límite");
console.log(fallas ? `✘ ${fallas} fallas` : "Todo correcto"); process.exit(fallas ? 1 : 0);
