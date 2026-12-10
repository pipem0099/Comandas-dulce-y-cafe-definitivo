// Prueba que un cambio de precio en el menú llegue a las cuentas abiertas (y solo a ellas). Uso:  npm run precios:probar
import { preciosAjustados } from "../src/preciosVigentes.js";

let fallos = 0, total = 0;
const ok = (cond, texto) => { total++; if (!cond) { fallos++; console.log("✘", texto); } };

const menu = [
  { id: "cafe", name: "Capuchino", price: 8000 },
  { id: "helado", name: "Helado", price: 7000, grupos: [] },
  { id: "brownie", name: "Brownie", price: 5000 },
];
const it = (baseId, price, qty = 1, mods = []) => ({ id: baseId, baseId, name: baseId, price, qty, mods });
const cuentas = [
  { id: "c1", estado: "abierta" },
  { id: "c2", estado: "abierta", pagos: [{ id: "p", monto: 3000 }] },   // pago parcial: se deja igual
  { id: "c3", estado: "pagada" },                                       // historia: no cambia
  { id: "c4", estado: "abierta" },
];
const orders = [
  { id: "o1", cuentaId: "c1", estado: "servido", items: [it("cafe", 7000, 2), it("brownie", 5000)] },    // el café subió de 7.000 a 8.000
  { id: "o2", cuentaId: "c2", estado: "servido", items: [it("cafe", 7000)] },
  { id: "o3", cuentaId: "c3", estado: "servido", items: [it("cafe", 7000)] },
  { id: "o4", cuentaId: "c4", estado: "cancelado", items: [it("cafe", 7000)] },                          // cancelado: no se toca
  { id: "o5", cuentaId: "c4", estado: "pendiente", items: [it("helado", 6500, 1, [{ g: "t", o: "g", p: 2000 }]), it("raro", 1234)] }, // helado con extra de 2.000; "raro" ya no está en el menú
];
const r = preciosAjustados(menu, orders, cuentas);
ok(Object.keys(r.cambios).sort().join() === "o1,o5", "solo cambian los pedidos de cuentas abiertas sin pagos");
ok(r.cambios.o1.items[0].price === 8000 && r.cambios.o1.items[0].qty === 2, "el café pasa a 8.000 y conserva la cantidad");
ok(r.cambios.o1.items[1].price === 5000, "lo que no cambió queda igual");
ok(r.cambios.o5.items[0].price === 9000, "el precio nuevo conserva el extra elegido (7.000 + 2.000)");
ok(r.cambios.o5.items[1].price === 1234, "un producto que ya no está en el menú no se toca");
ok(r.lineas === 2 && r.cuentas === 2 && r.conPagos === 1, `cuenta de líneas, cuentas y cuentas con pagos (${r.lineas}/${r.cuentas}/${r.conPagos})`);
ok(orders[0].items[0].price === 7000, "no modifica los datos originales");
ok(Object.keys(preciosAjustados(menu, [orders[0]].map((o) => ({ ...o, items: [it("cafe", 8000, 2), it("brownie", 5000)] })), cuentas).cambios).length === 0, "si ya están al día no hay nada que escribir");
ok(Object.keys(preciosAjustados([], orders, cuentas).cambios).length === 0, "menú vacío: no toca nada");
const bajo = preciosAjustados([{ id: "cafe", name: "Capuchino", price: 6000 }], [orders[0]], cuentas);
ok(bajo.cambios.o1.items[0].price === 6000, "también aplica cuando el precio baja");

console.log(fallos ? `✘ ${fallos} de ${total} pruebas de precios fallaron.` : `✔ ${total} de ${total} pruebas de precios cumplen lo esperado.`);
process.exit(fallos ? 1 : 0);
