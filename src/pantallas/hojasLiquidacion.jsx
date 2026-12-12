import React from "react";
import { Hoja, Seccion, Tabla, Firmas } from "../impresion.jsx";
import { money } from "../logica.js";

/* Hojas para imprimir / guardar como PDF: Comprobante de liquidación (Reportes) y Planilla de horas y nómina (Horas del equipo).
   Solo dibujan cifras que la pantalla ya calculó; no calculan nada nuevo. */
export function HojaLiquidacion({ d, config, usuario }) {
  const fila = (a, b, fuerte) => ({ a, b, fuerte });
  const venta = [
    fila("Venta bruta (antes de descuentos)", money(d.bruto)),
    fila("Descuentos y cortesías", `−${money(d.descuentos)}`),
    fila("Venta neta", money(d.neta), true),
    ...(d.hayCosto ? [fila("Costo de productos vendidos", `−${money(d.costo)}`), fila(`Margen ${d.margenPct}%`, `${d.aprox}${money(d.margen)}`, true)] : []),
    fila(`Cuentas canceladas sin cobrar (${d.canceladasN})`, money(d.canceladasMonto)),
  ];
  const dinero = [
    fila("Efectivo cobrado", money(d.efectivo)),
    fila("Salidas de caja (gastos, proveedores, retiros)", `−${money(d.salidas)}`),
    ...(d.entradas > 0 ? [fila("Ingresos a la caja", `+${money(d.entradas)}`)] : []),
    fila("Efectivo neto en caja", money(d.efectivoNeto), true),
    fila("Transferencias (en banco)", money(d.transferencias)),
    fila("Tarjeta (por llegar del datáfono)", money(d.tarjeta)),
    ...(d.otros > 0 ? [fila("Otros métodos", money(d.otros))] : []),
    fila("Propinas incluidas en lo cobrado", money(d.propinas)),
    fila("Total cobrado (con propinas)", money(d.totalCobrado), true),
  ];
  const cols = [{ t: "Concepto", v: (f) => (f.fuerte ? <b>{f.a}</b> : f.a) }, { t: "Valor", d: true, w: "28%", v: (f) => (f.fuerte ? <b>{f.b}</b> : f.b) }];
  return (
    <Hoja config={config} usuario={usuario} titulo="Comprobante de liquidación" subtitulo={`${d.etiqueta} · ${d.rangoTxt}`}>
      <Seccion titulo="1. Resumen de ventas"><Tabla cols={cols} filas={venta} /></Seccion>
      <Seccion titulo="2. Arqueo de dinero"><Tabla cols={cols} filas={dinero} /></Seccion>
      <Firmas etiquetas={["Firma de quien entrega / liquida", "Recibe"]} />
      <div className="imp-nota" style={{ marginTop: 8 }}>Fecha: ____ / ____ / ________</div>
    </Hoja>
  );
}

export function HojaPlanilla({ filas, totalPagar, etiquetaPeriodo, config, usuario }) {
  const cols = [
    { t: "Colaborador", v: (f) => f.nombre },
    { t: "Turnos / días", v: (f) => `${f.turnos} / ${f.dias}` },
    { t: "Horas regulares", d: true, v: (f) => f.regulares },
    { t: "Horas extra", d: true, v: (f) => f.extra },
    { t: "Tarifa", d: true, v: (f) => f.tarifa },
    { t: "Total a pagar", d: true, v: (f) => <b>{f.total}</b> },
    { t: "Firma de recibido", w: "24%", v: () => <span style={{ display: "block", height: 26 }} /> },
  ];
  return (
    <Hoja config={config} usuario={usuario} titulo="Planilla de horas y nómina" subtitulo={etiquetaPeriodo}>
      <Seccion titulo="Detalle por colaborador" nota="Los pesos salen de las tarifas anotadas por persona; no incluyen recargos de ley (confirmar con el contador).">
        <Tabla cols={cols} filas={filas} pie={["Total nómina del período", "", "", "", "", money(totalPagar), ""]} />
      </Seccion>
      <Firmas etiquetas={["Elaboró", "Autorizó"]} />
    </Hoja>
  );
}
