import { useEffect, useState } from "react";
import { HandCoins } from "lucide-react";
import { InfoTip } from "../componentes/InfoTip.jsx";
import { subscribeShared } from "../firebase.js";
import { clasificarPropinas } from "../propinas.js";
import { money } from "../logica.js";

/* Propinas cobradas que aún no se han repartido: está en la caja o en el banco, pero no es del negocio. */
export function PropinasPorEntregar({ cuentas, turnos }) {
  const [candados, setCandados] = useState(null);
  useEffect(() => subscribeShared("propinasPagadas", {}, setCandados), []);
  const d = candados ? clasificarPropinas({ cuentas, turnos, candados, desde: 0 }) : null;
  const total = d ? d.totalPendiente + d.totalEnCurso : null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 48, fontSize: 14.5, fontWeight: 600 }}>
      <HandCoins size={17} />
      <span style={{ flex: 1 }}>Propinas por entregar</span>
      <InfoTip titulo="Propinas por entregar">Son del equipo, no del negocio. Se reparten en Análisis y Reportes → Propinas. Aquí cuentan las ventas de los últimos 35 días.</InfoTip>
      <span style={{ fontVariantNumeric: "tabular-nums" }}>{total === null ? "—" : money(total)}</span>
    </div>
  );
}
