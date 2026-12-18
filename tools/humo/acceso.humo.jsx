import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { InicioSesion } from "../../src/pantallas/Acceso.jsx";
import { llamadasAcceso } from "./firebase-stub.js";
import { recordarCuenta, cuentasRecientes } from "../../src/cuentasRecientes.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let fallas = 0; const ok = (c, t) => { if (!c) fallas++; console.log(`${c ? "✔" : "✘"} ${t}`); };
const esperar = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const txt = () => document.body.textContent;
const btn = (t) => [...document.body.querySelectorAll("button")].find((b) => b.textContent.includes(t) || (b.getAttribute("aria-label") || "").includes(t));
const click = (el) => act(async () => { el.click(); await new Promise((r) => setTimeout(r, 30)); });
const escribir = (el, v) => act(async () => { const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set; set.call(el, v); el.dispatchEvent(new window.Event("input", { bubbles: true })); });
const visibles = () => [...document.body.querySelectorAll("input")].filter((i) => i.getAttribute("aria-hidden") !== "true" && i.parentElement && getComputedStyle(i.closest("div[style*='display: none']") || i).display !== "none");
const cont = document.createElement("div"); document.body.appendChild(cont); const root = createRoot(cont);

await act(async () => { root.render(<InicioSesion />); }); await esperar(20);
ok(txt().includes("Iniciar sesión") && !!document.querySelector('input[type="email"]') && !txt().includes("Usar otro correo"), "Sin cuentas recordadas: formulario de siempre");

recordarCuenta({ correo: "Ana@Cafe.co", nombre: "Ana" }); recordarCuenta({ correo: "luis@cafe.co", nombre: "Luis" });
ok(cuentasRecientes().length === 2 && cuentasRecientes()[0].correo === "luis@cafe.co", "Se recuerdan correo y nombre (sin clave), la última primero");
await act(async () => { root.unmount(); }); const c2 = document.createElement("div"); document.body.appendChild(c2); const r2 = createRoot(c2);
await act(async () => { r2.render(<InicioSesion />); }); await esperar(20);
ok(txt().includes("Ana") && txt().includes("Luis") && txt().includes("Usar otro correo"), "Con cuentas recordadas: lista «quién eres»");
await click(btn("Ana"));
const clave = document.querySelector('input[type="password"]');
ok(!!clave && txt().includes("ana@cafe.co") && !!btn("Cambiar"), "Elegir a alguien pide solo la clave");
await escribir(clave, "mi-clave-larga-123"); await click(btn("Entrar"));
ok(llamadasAcceso.length === 1 && llamadasAcceso[0][0] === "ana@cafe.co" && llamadasAcceso[0][1] === "mi-clave-larga-123", "Entrar usa el correo elegido y la clave escrita");
await click(btn("Cambiar"));
ok(txt().includes("Luis") && txt().includes("Usar otro correo"), "«Cambiar» vuelve a la lista");
await click(btn("Quitar a Luis"));
ok(!txt().includes("Luis") && cuentasRecientes().length === 1, "Se puede quitar a alguien de este equipo");

console.log(fallas ? `✘ ${fallas} fallas` : "Todo correcto"); process.exit(fallas ? 1 : 0);
