import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { ModalOpciones } from "../../src/extras.jsx";
import { claveLinea, modsTexto, modsAgrupados } from "../../src/logica.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let fallas = 0; const ok = (c, t) => { if (!c) fallas++; console.log(`${c ? "✔" : "✘"} ${t}`); };
const esperar = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const txt = () => document.body.textContent;
const btn = (t) => [...document.body.querySelectorAll("button")].find((b) => b.textContent.includes(t) || (b.getAttribute("aria-label") || "") === t);
const click = (el) => act(async () => { el.click(); await new Promise((r) => setTimeout(r, 20)); });
const escribir = (el, v) => act(async () => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(el, v); el.dispatchEvent(new window.Event("input", { bubbles: true })); });

ok(modsTexto([{ g: "s", o: "f", n: "Fresa" }, { g: "s", o: "f", n: "Fresa" }, { g: "s", o: "b", n: "Brownie" }]) === "2× Fresa, Brownie", "Opciones repetidas se cuentan: 2× Fresa, Brownie");
ok(claveLinea("m", [{ g: "s", o: "f" }], "") !== claveLinea("m", [{ g: "s", o: "f" }], "sin crema") && claveLinea("m", [], "a") !== claveLinea("m", [], ""), "La nota hace distinta la línea");
ok(claveLinea("m", [{ g: "s", o: "f" }, { g: "s", o: "b" }], "x") === claveLinea("m", [{ g: "s", o: "b" }, { g: "s", o: "f" }], "x"), "El orden de las opciones no cambia la línea");

const item = { id: "m", name: "Copa", price: 12000, grupos: [{ id: "s", nombre: "Sabores", tipo: "varios", requerido: true, max: 3, opciones: [{ id: "f", nombre: "Fresa", precio: 0 }, { id: "b", nombre: "Brownie", precio: 0 }] }] };
const agregados = [];
const cont = document.createElement("div"); document.body.appendChild(cont);
await act(async () => { createRoot(cont).render(<ModalOpciones item={item} onClose={() => {}} onAdd={(mods, qty, nota) => agregados.push({ mods, qty, nota })} />); });
await esperar(30);
ok(txt().includes("0 / 3") && !document.querySelector(".un-tabs"), "Una unidad: contadores por sabor con progreso 0 / 3 y sin pestañas");
await click(btn("Una más"));
ok(document.querySelectorAll(".un-tab").length === 2 && txt().includes("Copa 1") && txt().includes("Copa 2"), "Con 2 unidades aparecen las pestañas Copa 1 y Copa 2");
await click(btn("Más Fresa")); await click(btn("Más Fresa")); await click(btn("Más Brownie"));
ok(txt().includes("3 / 3") && btn("Más Fresa").disabled && btn("Más Brownie").disabled, "Al llegar al límite el + se desactiva");
await esperar(400);
ok(document.querySelector('.un-tab[aria-selected="true"]').textContent.includes("Copa 2") && !!document.querySelector(".un-tab.ok"), "Al completar la unidad avanza sola a la siguiente y la marca completa");
await click(btn("Agregar al pedido"));
ok(agregados.length === 0, "No agrega mientras falte completar una unidad");
await click([...document.querySelectorAll(".un-tab")][0]);
await click(btn("Copiar a todas"));
await click([...document.querySelectorAll(".un-tab")][1]);
ok(txt().includes("3 / 3"), "«Copiar a todas» pasa los sabores a la otra unidad");
await escribir(document.querySelector('input[placeholder^="Nota para Copa 2"]'), "sin crema");
await click(btn("Agregar al pedido"));
ok(agregados.length === 2 && agregados.every((a) => a.qty === 1) && agregados.some((a) => a.nota === "sin crema"), "Distinta nota → dos líneas aparte");
ok(modsTexto(agregados[0].mods) === "2× Fresa, Brownie", "La línea guarda 2× Fresa, Brownie");

// Misma configuración y misma nota → UNA línea de 2
agregados.length = 0;
document.body.innerHTML = "";
const c2 = document.createElement("div"); document.body.appendChild(c2);
await act(async () => { createRoot(c2).render(<ModalOpciones item={item} onClose={() => {}} onAdd={(mods, qty, nota) => agregados.push({ mods, qty, nota })} />); });
await esperar(30);
await click(btn("Una más"));
await click(btn("Más Fresa")); await click(btn("Más Fresa")); await click(btn("Más Brownie")); await esperar(400);
await click([...document.querySelectorAll(".un-tab")][0]);
await click(btn("Copiar a todas"));
await click(btn("Agregar al pedido"));
ok(agregados.length === 1 && agregados[0].qty === 2 && modsTexto(agregados[0].mods) === "2× Fresa, Brownie", "Dos copas iguales → una línea «2× Copa» con 2× Fresa, Brownie");

console.log(fallas ? `✘ ${fallas} fallas` : "Todo correcto"); process.exit(fallas ? 1 : 0);
