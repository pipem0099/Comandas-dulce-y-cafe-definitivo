import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { PieChart, ChevronRight } from "lucide-react";
import { Hoja } from "../componentes/Hoja.jsx";
import { InfoTip } from "../componentes/InfoTip.jsx";
import { TarjetaSalida } from "./TarjetasDinero.jsx";
import { subscribeShared } from "../firebase.js";
import { prepararVentas } from "../analitica.js";
import { aplanar } from "../horasTrabajo.js";
import { resultadoDelPeriodo } from "../resultado.js";
import { saldoBolsillos } from "../finanzas/bolsillos.js";
import { ajustesFinanzas } from "../finanzas/ajustes.js";
import { saldos } from "../finanzas/libro.js";
import { money } from "../logica.js";
import { VENTANA_MS } from "../constantes.js";

const FILAS = [
  ["insumos", "Insumos", "Para reponer lo que vendiste", "proveedor", "Registrar compra"],
  ["operativo", "Operación", "Nómina, arriendo, servicios y otros gastos", "gasto", "Registrar gasto"],
  ["ganancia", "Ganancia", "Lo que es tuyo", "retiro", "Registrar retiro"],
];

/* «¿De quién es la plata?»: saldo de cada bolsillo (solo administrador). */
export function Bolsillos(props) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" style={s.fila} onClick={() => setAbierto(true)}>
        <PieChart size={17} /><span style={{ flex: 1, textAlign: "left" }}>Bolsillos</span>
        <span style={s.meta}>Lo que me queda</span><ChevronRight size={17} />
      </button>
      {abierto && <Detalle {...props} onCerrar={() => setAbierto(false)} />}
    </>
  );
}

/* Los datos pesados se piden solo al abrir. */
function Detalle({ config, libro, usuario, menu, insumos, turnos, cuentas, orders, cuentasParaHistorial, ordersParaHistorial, historialCompleto, cargarHistorialCompleto, onCerrar }) {
  const ajustes = ajustesFinanzas(config);
  const desde = ajustes.fechaInicio;
  const antiguo = Date.now() - desde > VENTANA_MS - 86400000; // más viejo que lo que está en vivo
  const [horas, setHoras] = useState(null);
  const [tarifas, setTarifas] = useState(null);
  const [usar, setUsar] = useState(null);
  useEffect(() => subscribeShared("horasTrabajo", {}, setHoras), []);
  useEffect(() => subscribeShared("tarifasPersonal", {}, setTarifas), []);
  useEffect(() => { if (antiguo && !historialCompleto) cargarHistorialCompleto(); }, [antiguo, historialCompleto]); // eslint-disable-line react-hooks/exhaustive-deps
  const listo = horas !== null && tarifas !== null && (!antiguo || historialCompleto);

  const b = useMemo(() => {
    if (!listo) return null;
    const plantilla = config.margenActivo ? Object.fromEntries(Object.entries(config.plantillaCostos || {}).map(([k, v]) => [k, Number(v) || 0])) : {};
    const ventas = prepararVentas((antiguo ? cuentasParaHistorial : cuentas) || [], (antiguo ? ordersParaHistorial : orders) || []);
    const ahora = Date.now();
    const r = resultadoDelPeriodo({ ventas, menu: menu || [], insumos: insumos || [], plantilla, turnos: turnos || [], registrosHoras: aplanar(horas), tarifas, tarifasDatafono: config.finanzas && config.finanzas.tarifas, cuentas: (antiguo ? cuentasParaHistorial : cuentas) || [], gastosFijos: ajustes.gastosFijos, libro, desde, hasta: ahora + 1, ahora });
    return saldoBolsillos({ r, libro, turnos, desde });
  }, [listo, config, libro, menu, insumos, turnos, cuentas, orders, cuentasParaHistorial, ordersParaHistorial, horas, tarifas]); // eslint-disable-line react-hooks/exhaustive-deps

  return createPortal(
    <Hoja onCerrar={onCerrar} ancho={460} gap={14} label="Bolsillos">
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ flex: 1 }}>
          <div className="ms-hoja-titulo grande">Bolsillos</div>
          <div style={s.meta}>Desde {new Date(desde).toLocaleDateString("es-CO", { day: "numeric", month: "long" })}</div>
        </div>
        <InfoTip titulo="Bolsillos">De cada venta se aparta el costo (Insumos), y cada día la nómina y los gastos fijos (Operación). Lo que sobra es Ganancia. Cada compra, gasto o retiro que registras se resta de su bolsillo. No incluye propinas ni las diferencias de arqueo de la caja.</InfoTip>
      </div>
      {!b ? <div style={s.meta}>Calculando…</div> : FILAS.map(([k, nombre, ayuda, clase, boton]) => (
        <div key={k} className="despliega" style={s.bolsillo}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ flex: 1, fontWeight: 700 }}>{nombre}</span>
            <span style={{ ...s.cifra, color: b[k] < 0 ? "var(--danger-solid)" : "inherit" }}>{money(b[k])}</span>
          </div>
          <div style={s.meta}>{ayuda}{b.usado[k] > 0 ? ` · ya usaste ${money(b.usado[k])}` : ""}</div>
          <button type="button" style={s.boton} onClick={() => setUsar(clase)}>{boton}</button>
        </div>
      ))}
      {b && b.sinClasificar > 0.5 && <div style={s.meta}>Sin clasificar: {money(b.sinClasificar)} en ventas de productos sin costo.</div>}
      {usar && <TarjetaSalida claseInicial={usar} saldo={saldos(libro).boveda} usuario={usuario} onCerrar={() => setUsar(null)} />}
    </Hoja>,
    document.body
  );
}

const s = {
  fila: { display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 48, padding: 0, border: "none", background: "transparent", color: "inherit", fontSize: 14.5, fontWeight: 600, cursor: "pointer" },
  meta: { fontSize: 12.5, lineHeight: 1.45, color: "var(--btn2-mute)", fontWeight: 500 },
  bolsillo: { display: "flex", flexDirection: "column", gap: 4, padding: "12px 0", borderTop: "1px solid var(--c-e4dfce-o)" },
  cifra: { fontFamily: "var(--font-display)", fontSize: 24, fontWeight: 700, fontVariantNumeric: "tabular-nums" },
  boton: { alignSelf: "flex-start", minHeight: 44, padding: "0 16px", marginTop: 4, borderRadius: 999, border: "1px solid var(--btn2-line)", background: "var(--btn2-bg)", color: "inherit", fontSize: 13.5, fontWeight: 600, cursor: "pointer" },
};
