import React, { useEffect, useMemo, useState } from "react";
import { subscribeCollection, subscribeShared } from "../firebase.js";
import { aplanar } from "../horasTrabajo.js";
import { nominaPorPersona, totalNomina } from "../nomina.js";
import { gastosBoveda } from "../finanzas/libro.js";
import { gastosDelPeriodo } from "../resultado.js";
import { money } from "../logica.js";

/* Tarjeta corta de Reportes: la ganancia del período ya descontando nómina y gastos de caja (el detalle está en Análisis → Lo que me queda).
   Recibe el margen sobre productos que Reportes ya calculó, para que las dos cifras siempre coincidan. */
export function QuedaDelPeriodo({ margen, cobertura, turnos, desde, hasta, ahora, titulo, comision = 0 }) {
  const [arbol, setArbol] = useState(null);
  const [tarifas, setTarifas] = useState(null);
  useEffect(() => subscribeShared("horasTrabajo", {}, setArbol), []);
  useEffect(() => subscribeShared("tarifasPersonal", {}, setTarifas), []);
  const [libro, setLibro] = useState([]);
  useEffect(() => subscribeCollection("finanzas/libro", setLibro), []);
  const r = useMemo(() => {
    const regs = aplanar(arbol).filter((x) => x.entradaTs >= desde && x.entradaTs < hasta);
    const nom = nominaPorPersona(regs, tarifas || {}, ahora);
    const nomina = totalNomina(nom);
    const g = gastosDelPeriodo(turnos, desde, hasta).total + gastosBoveda(libro, desde, hasta).total;
    return { nomina, gastos: g, quedan: margen - nomina - g - comision, sinTarifa: [...nom.values()].filter((p) => p.sinTarifa && p.turnos > 0).length };
  }, [arbol, tarifas, turnos, desde, hasta, ahora, margen, comision, libro]);
  if (arbol === null || tarifas === null) return null;
  return (
    <div style={{ background: "var(--c-fffdf8-b)", border: "1px solid var(--c-e4dfce-o)", borderRadius: 14, padding: "12px 16px", marginTop: 10 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: "var(--c-8a8272-t)", letterSpacing: 0.5 }}>{titulo || "GANANCIA"} · DESPUÉS DE NÓMINA Y GASTOS</div>
      <div style={{ fontSize: 26, fontWeight: 800, fontVariantNumeric: "tabular-nums", color: r.quedan >= 0 ? "var(--pago-ok)" : "var(--c-c1442d-t)" }}>{money(r.quedan)}</div>
      <div style={{ fontSize: 12.5, color: "var(--c-8a8272-t)", lineHeight: 1.45 }}>
        Margen {money(margen)} − nómina {money(r.nomina)} − gastos {money(r.gastos)}
        {comision > 0 ? ` − datáfono ${money(comision)}` : ""}
        {r.sinTarifa > 0 ? ` · ${r.sinTarifa} sin tarifa (cuenta $0)` : ""}
        {cobertura < 0.9 ? ` · solo el ${Math.round(cobertura * 100)}% de la venta tiene costo` : ""}
      </div>
    </div>
  );
}
