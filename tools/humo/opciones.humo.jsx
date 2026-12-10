import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { ModalOpciones, ProductoConfig } from "../../src/extras.jsx";

/* Opciones que suman o restan: la copa de helado (3 bolas / 1 bola) y «quitar ingredientes». */
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let fallas = 0; const ok = (c, t) => { if (!c) fallas++; console.log(`${c ? "✔" : "✘"} ${t}`); };
const cont = document.createElement("div"); document.body.appendChild(cont); const root = createRoot(cont);
const pintar = (el) => act(async () => { root.render(el); });
const txt = () => document.body.textContent;
const btn = (t) => [...document.body.querySelectorAll("button")].find((b) => b.textContent.includes(t));
const masDe = (nombre) => [...document.body.querySelectorAll("button[aria-label='Más']")].find((b) => b.parentElement.parentElement.textContent.includes(nombre));
const click = (el) => act(async () => { el.click(); });

const copa = { id: "m1", name: "Copa de helado con brownie", price: 12000, cost: 5750, cat: "Postres",
  grupos: [
    { id: "g1", nombre: "Tamaño", tipo: "uno", requerido: true, opciones: [{ id: "o1", nombre: "Completa (3 bolas)", precio: 0, costo: 0 }, { id: "o2", nombre: "Una bola", precio: -6250, costo: -2250 }] },
    { id: "g2", nombre: "Quitar", tipo: "varios", requerido: false, quita: true, opciones: [{ id: "o3", nombre: "Sin chantilly", precio: -500, costo: -200 }] },
  ] };

/* Al tomar el pedido */
let agregado = null;
await pintar(<ModalOpciones item={copa} onClose={() => {}} onAdd={(mods, q) => { agregado = { mods, q }; }} />);
ok(txt().includes("Desde") && txt().includes("5.750"), "Pedido: «Desde» muestra el precio de la opción más barata (5.750)");
ok(txt().includes("−") && txt().includes("6.250"), "Pedido: la opción que resta se ve con «−»");
await click(masDe("Una bola"));
ok(txt().includes("5.750") && txt().includes("1 unidad"), "Pedido: al elegir «Una bola» el total baja a 5.750");
await click(btn("Sin chantilly"));
ok(txt().includes("5.250"), "Pedido: «Sin chantilly» RESTA (no suma): 5.250");
await click(btn("Agregar al pedido"));
ok(agregado && agregado.mods.length === 2 && agregado.mods.reduce((a, m) => a + m.p, 0) === -6750 && agregado.mods.reduce((a, m) => a + m.c, 0) === -2450, "Pedido: las opciones llevan precio y costo con signo");

/* Editor del producto */
let guardado = null;
await pintar(<ProductoConfig item={copa} config={{}} insumos={[]} onSave={(p) => { guardado = p; }} onClose={() => {}} />);
ok(txt().includes("Precio") && txt().includes("Costo"), "Editor: cada opción tiene su precio y su costo");
const signos = [...document.body.querySelectorAll("button")].filter((b) => /resta|suma/.test(b.getAttribute("aria-label") || ""));
ok(signos.length === 6, "Editor: cada precio y costo tiene su botón +/− (" + signos.length + ")");
ok(signos[2].textContent === "−" && signos[0].textContent === "+", "Editor: la opción de −6.250 aparece con «−»; la de 0 con «+»");
await click(btn("Guardar"));
const o2 = guardado.grupos[0].opciones[1], o3 = guardado.grupos[1].opciones[0];
ok(o2.precio === -6250 && o2.costo === -2250 && o3.precio === -500 && guardado.grupos[1].quita === true, "Editor: guarda los montos con signo y la marca «quita»");

/* Plantilla «Quitar ingredientes»: lo que se escribe resta, no suma */
await pintar(<ProductoConfig key="m2" item={{ id: "m2", name: "Sándwich", price: 10000, cost: 4000, cat: "x" }} config={{}} insumos={[]} onSave={(p) => { guardado = p; }} onClose={() => {}} />);
await click(btn("+ Quitar ingredientes"));
const ins = [...document.body.querySelectorAll("input")].filter((i) => i.placeholder === "0");
await act(async () => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(ins[1], "1000"); ins[1].dispatchEvent(new Event("input", { bubbles: true })); });
await click(btn("Guardar"));
ok(guardado.grupos[0].quita === true && guardado.grupos[0].opciones[0].precio === -1000, "Quitar ingredientes: el precio escrito (1.000) se guarda como −1.000");

console.log(fallas ? `\n✘ ${fallas} fallas` : "\nTodo bien en el humo de Opciones");
process.exit(fallas ? 1 : 0);
