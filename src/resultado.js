import { rentabilidad } from "./analitica.js";
import { nominaPorPersona, totalNomina } from "./nomina.js";
import { estadoTurno } from "./horasTrabajo.js";

/*
 * «Lo que me queda» de un período (funciones puras, con pruebas: npm run resultado:probar):
 *   ventas netas (sin propinas, con descuentos aplicados)
 *   − costo de los productos vendidos (solo los que tienen costo; `cobertura` dice qué parte de la venta lo tiene)
 *   = margen sobre productos
 *   − nómina del período (turnos con salida marcada, según las tarifas)
 *   − gastos del negocio registrados en caja
 *   = lo que me queda (antes de arriendo, servicios e impuestos, que la app no conoce)
 * Los pagos a proveedores y los retiros NO se restan: las compras ya están en el costo de los productos y un retiro no es un gasto.
 */
export const CATEGORIA_GASTO = "Gasto del negocio";

export function gastosDelPeriodo(turnos, desde, hasta) {
  let total = 0, cuantos = 0;
  (turnos || []).forEach((t) => {
    Object.values((t && t.movimientos) || {}).forEach((m) => {
      if (!m || m.anulado || m.tipo !== "salida" || m.categoria !== CATEGORIA_GASTO) return;
      if (m.ts >= desde && m.ts < hasta) { total += Number(m.monto) || 0; cuantos += 1; }
    });
  });
  return { total, cuantos };
}

export function resultadoDelPeriodo({ ventas, menu, insumos, plantilla, turnos, registrosHoras, tarifas, desde, hasta, ahora }) {
  const rent = rentabilidad(ventas || [], menu || [], { rango: [desde, hasta], insumos: insumos || [], plantilla: plantilla || {} });
  const costoProductos = Math.max(0, rent.ventaConCosto - rent.margenTotal);
  const margenProductos = rent.ventaTotal - costoProductos;
  const delPeriodo = (registrosHoras || []).filter((r) => r.entradaTs >= desde && r.entradaTs < hasta);
  const nom = nominaPorPersona(delPeriodo, tarifas || {}, ahora);
  const nomina = totalNomina(nom);
  const gastos = gastosDelPeriodo(turnos, desde, hasta);
  const quedan = margenProductos - nomina - gastos.total;
  return {
    ventas: rent.ventaTotal, costoProductos, cobertura: rent.cobertura, margenProductos, nomina, gastos: gastos.total, cuantosGastos: gastos.cuantos, quedan,
    quedaPct: rent.ventaTotal > 0 ? (quedan / rent.ventaTotal) * 100 : null,
    personasSinTarifa: [...nom.values()].filter((p) => p.sinTarifa && p.turnos > 0).length,
    turnosSinSalida: [...nom.values()].reduce((s, p) => s + p.faltaSalida, 0),
    trabajandoAhora: delPeriodo.filter((r) => estadoTurno(r, ahora) === "abierto").length,
  };
}
