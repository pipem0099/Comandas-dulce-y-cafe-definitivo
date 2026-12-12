import { resultadoDelPeriodo, gastosDelPeriodo } from "../src/resultado.js";
let ok = 0, mal = 0;
const igual = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { mal++; console.log("✘", n, "→", a, "esperaba", b); } };
const H = 3600000, D = new Date(2026, 11, 7, 12, 0).getTime();
const desde = new Date(2026, 11, 7).getTime(), hasta = desde + 24 * H, ahora = D + 8 * H;
const menu = [{ id: "p1", name: "Pizza", cat: "x", price: 20000, costo: 8000 }, { id: "p2", name: "Café", cat: "x", price: 5000 }];
const venta = (ts, items, descuento = 0) => ({ id: "v" + ts, ts, items, subtotal: items.reduce((s, i) => s + i.qty * i.price, 0), descuento, venta: 0 });
const ventas = [venta(D, [{ id: "p1", qty: 2, price: 20000, cost: 8000 }]), venta(D + H, [{ id: "p2", qty: 2, price: 5000 }])];
const turnos = [{ movimientos: {
  a: { ts: D, tipo: "salida", categoria: "Gasto del negocio", monto: 15000 },
  b: { ts: D, tipo: "salida", categoria: "Pago a proveedor", monto: 99999 },
  c: { ts: D, tipo: "salida", categoria: "Gasto del negocio", monto: 5000, anulado: true },
  d: { ts: D - 2 * 86400000, tipo: "salida", categoria: "Gasto del negocio", monto: 7000 },
} }];
igual("gastos: solo 'Gasto del negocio' vigente del período", gastosDelPeriodo(turnos, desde, hasta), { total: 15000, cuantos: 1 });
const horas = [{ uid: "a", nombre: "Ana", entradaTs: D, salidaTs: D + 8 * H }, { uid: "b", nombre: "Beto", entradaTs: D, salidaTs: D + 4 * H }, { uid: "a", entradaTs: D - 3 * 86400000, salidaTs: D - 3 * 86400000 + 8 * H }];
const tarifas = { a: { modo: "hora", hora: 6000 } };
const r = resultadoDelPeriodo({ ventas, menu, insumos: [], plantilla: {}, turnos, registrosHoras: horas, tarifas, desde, hasta, ahora });
igual("ventas netas", r.ventas, 50000);
igual("nómina del día (solo Ana tiene tarifa)", r.nomina, 48000);
igual("gastos", r.gastos, 15000);
igual("personas sin tarifa", r.personasSinTarifa, 1);
igual("queda = margen − nómina − gastos", r.quedan, r.margenProductos - 48000 - 15000);
igual("costo de los productos con costo", r.costoProductos, 16000);
igual("cobertura (40.000 de 50.000 tienen costo)", Math.round(r.cobertura * 100), 80);
igual("margen sobre productos", r.margenProductos, 34000);
igual("lo que queda", r.quedan, 34000 - 48000 - 15000);
igual("sin ventas: porcentaje nulo", resultadoDelPeriodo({ ventas: [], menu, turnos: [], registrosHoras: [], tarifas: {}, desde, hasta, ahora }).quedaPct, null);
console.log(mal ? `✘ ${mal} fallan, ${ok} bien` : `✔ resultado: ${ok} pruebas OK`);
process.exit(mal ? 1 : 0);
