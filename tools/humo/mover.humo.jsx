import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { HojaMoverProductos } from "../../src/componentes/HojaMoverProductos.jsx";
import { planMover } from "../../src/moverProductos.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let fallas = 0; const ok = (c, t) => { if (!c) fallas++; console.log(`${c ? "✔" : "✘"} ${t}`); };
const menu = [{ id: "cap", receta: [{ insumoId: "leche", cant: 200 }] }];
const cuenta = { id: "c5", mesa: 5, estado: "abierta", ts: Date.now(), mesero: "Ana", pagos: [] };
const orders = [{ id: "o1", cuentaId: "c5", mesa: 5, estado: "pendiente", ts: 1, consumo: { leche: 600 }, items: [{ id: "cap", name: "Capuchino", price: 8000, qty: 3, listos: 2, servidos: 1 }] }];
const base = { orders, cuenta, destino: { id: "c2", mesa: 2 }, menu, nuevoId: () => "o2", quien: "Ana", ahora: 2 };

const { patch, vacia } = planMover({ ...base, seleccion: { "o1:0": 2 } });
ok(patch.o1.items[0].qty === 1 && patch.o2.items[0].qty === 2 && patch.o2.cuentaId === "c2" && patch.o2.mesa === 2 && !vacia, "Mover: parte el pedido entre las dos mesas");
ok(patch.o1.consumo.leche === 200 && patch.o2.consumo.leche === 400, "Mover: el consumo de inventario se reparte sin duplicarse");
ok(patch.o1.items[0].servidos + patch.o2.items[0].servidos === 1 && patch.o1.items[0].listos + patch.o2.items[0].listos === 2, "Mover: conserva lo listo y lo servido");
const todo = planMover({ ...base, seleccion: { "o1:0": 3 } });
ok(todo.vacia && todo.patch.o1.cuentaId === "c2" && !todo.patch.o2, "Mover todo: el pedido cambia de mesa completo");
ok(!!planMover({ ...base, cuenta: { ...cuenta, pagos: [{ monto: 16000 }] }, seleccion: { "o1:0": 2 } }).error, "Mover: no deja la cuenta por debajo de lo ya pagado");

let guardado = null, cerrado = false;
const cont = document.createElement("div"); document.body.appendChild(cont);
await act(async () => { createRoot(cont).render(<HojaMoverProductos cuenta={cuenta} orders={orders} cuentas={[cuenta, { id: "c2", mesa: 2, estado: "abierta", ts: Date.now() }]} mesas={[{ id: 5, nombre: "Mesa 5" }, { id: 2, nombre: "Mesa 2" }]} menu={menu} usuarioActual={{ uid: "u", nombre: "Ana", roles: { cajero: true } }} saveOrdersMap={async (p) => { guardado = p; }} onCerrar={() => { cerrado = true; }} />); });
const btn = (t) => [...document.body.querySelectorAll("button")].find((b) => b.textContent.includes(t) || b.getAttribute("aria-label") === t);
const click = (el) => act(async () => { el.click(); await new Promise((r) => setTimeout(r, 30)); });
await click(btn("Mover más Capuchino")); await click(btn("Mesa 2")); await click(btn("Mover 1"));
ok(guardado && Object.values(guardado).some((o) => o.cuentaId === "c2" && o.items[0].qty === 1), "Hoja: mueve 1 producto a la mesa elegida");

console.log(fallas ? `✘ ${fallas} fallas` : "Todo correcto"); process.exit(fallas ? 1 : 0);
