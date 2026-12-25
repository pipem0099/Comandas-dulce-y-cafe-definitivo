import { useEffect, useState } from "react";
import { subscribeCollection, getCollectionAll } from "../firebase.js";
import { money } from "../logica.js";
import { dateTimeLabel } from "../utilidades.js";
import { Acordeon } from "../componentes/Comunes.jsx";

const TIPOS = { traslado: "Traslado a banco", gasto: "Salida", retiro_dueno: "Retiro del dueño", aporte: "Aporte", propinas: "Propinas", consignacion: "Consignación datáfono", cierre_boveda: "Cierre a caja fuerte", ajuste: "Ajuste de conteo", reverso: "Corrección", saldo_inicial: "Saldo inicial" };
const LUGAR = { boveda: "Caja fuerte", banco: "Banco", caja: "Caja" };

/* Historial (solo administrador): traslados, salidas y aportes de la caja fuerte, el banco y la caja. */
export function MovimientosDinero() {
  const [libro, setLibro] = useState([]);
  const [turnos, setTurnos] = useState([]);
  const [visibles, setVisibles] = useState(15);
  useEffect(() => subscribeCollection("finanzas/libro", setLibro), []);
  useEffect(() => { let vivo = true; getCollectionAll("turnos").then((t) => { if (vivo) setTurnos(Object.values(t || {})); }); return () => { vivo = false; }; }, []);
  const aportesCaja = turnos.flatMap((t) => Object.values(t.movimientos || {}).filter((m) => m.categoria === "Aporte" && !m.anulado).map((m) => ({ ...m, tipo: "aporte", hacia: "caja" })));
  const lista = [...libro, ...aportesCaja].sort((a, b) => b.ts - a.ts);
  if (!lista.length) return null;
  return (
    <Acordeon titulo="Movimientos de dinero" resumen="Caja fuerte, banco y aportes">
      {lista.slice(0, visibles).map((a) => (
        <div key={a.id} style={s.fila}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={s.tipo}>{TIPOS[a.tipo] || a.tipo}</span>
            <span style={s.meta}>{a.desde ? LUGAR[a.desde] : "Entra"} → {a.hacia ? LUGAR[a.hacia] : "Sale"} · {a.por} · {dateTimeLabel(a.ts)}{a.nota ? ` · ${a.nota}` : ""}</span>
          </span>
          <b style={{ fontVariantNumeric: "tabular-nums" }}>{money(a.monto)}</b>
        </div>
      ))}
      {lista.length > visibles && <button type="button" style={s.mas} onClick={() => setVisibles(visibles + 15)}>Ver más</button>}
    </Acordeon>
  );
}

const s = {
  fila: { display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: "1px solid var(--c-e4dfce-o)" },
  tipo: { display: "block", fontSize: 14, fontWeight: 600 },
  meta: { display: "block", fontSize: 12, color: "var(--btn2-mute)", overflowWrap: "anywhere" },
  mas: { width: "100%", minHeight: 44, border: "none", background: "transparent", color: "var(--pago-ok)", fontWeight: 600, cursor: "pointer" },
};
