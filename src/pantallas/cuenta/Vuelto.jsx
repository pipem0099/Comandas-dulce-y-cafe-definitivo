import React from "react";
import { money } from "../../logica.js";

/* El total a devolver, grande: es el dato que no se puede leer mal. Se usa al escribir lo recibido y al confirmar. */
export function Vuelto({ monto, recibido, propina = false }) {
  const dif = Math.round(recibido - monto);
  const falta = dif < 0;
  const titulo = falta ? "FALTA" : propina && dif > 0 ? "VUELTA COMO PROPINA" : "TOTAL A DEVOLVER";
  return (
    <div className="despliega" role="status" style={{ padding: "14px 16px", borderRadius: 16, background: falta ? "var(--c-fbe2dc-b)" : "var(--c-e4eee1-b)", color: "var(--c-242019-t)" }}>
      <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: ".08em" }}>{titulo}</div>
      <div style={{ fontFamily: "var(--font-display)", fontSize: 40, fontWeight: 700, lineHeight: 1.15, fontVariantNumeric: "tabular-nums" }}>{money(Math.abs(dif))}</div>
      <div style={{ fontSize: 13, color: "var(--c-5c5648-t)", fontVariantNumeric: "tabular-nums" }}>Recibido {money(recibido)} · A cobrar {money(monto)}</div>
    </div>
  );
}
