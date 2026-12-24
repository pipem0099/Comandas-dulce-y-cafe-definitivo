import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Vault, ArrowDownToLine, Check, Settings2, ChevronRight } from "lucide-react";
import { BotonAsync } from "../componentes/BotonAsync.jsx";
import { Hoja } from "../componentes/Hoja.jsx";
import { GastosFijos } from "./GastosFijos.jsx";
import { SaldoBanco } from "./SaldoBanco.jsx";
import { AjusteDatafono } from "./AjusteDatafono.jsx";
import { HistorialBoveda } from "./HistorialBoveda.jsx";
import { InfoTip } from "../componentes/InfoTip.jsx";
import { CampoMonto } from "../componentes/Comunes.jsx";
import { subscribeCollection, saveRecord, getRecord, estaConectado } from "../firebase.js";
import { ajustesFinanzas } from "../finanzas/ajustes.js";
import { cierreABoveda, saldoInicial, saldos } from "../finanzas/libro.js";
import { money } from "../logica.js";
import { movimientosDe } from "../utilidades.js";
import { avisar } from "../avisos.jsx";
import { styles } from "../estilos.js";

/* Caja fuerte dentro de «Resumen»: el administrador ve el saldo; quien cierra ve solo lo que debe guardar. */
export function CajaFuerte({ config, persistConfig, usuario, esAdmin, ultimoCierre }) {
  const ajustes = ajustesFinanzas(config);
  const [libro, setLibro] = useState(null);
  const [pendiente, setPendiente] = useState(null); // asiento que falta guardar
  const [configurando, setConfigurando] = useState(false);
  const [historial, setHistorial] = useState(false);
  const [base, setBase] = useState("0");
  const [inicial, setInicial] = useState("0");

  useEffect(() => (esAdmin ? subscribeCollection("finanzas/libro", setLibro) : undefined), [esAdmin]);

  const turnoId = ultimoCierre && ultimoCierre.id;
  const listo = ajustes.fechaInicio && ajustes.baseDiaria > 0 && turnoId && ultimoCierre.cierreTs > ajustes.fechaInicio;
  // lo que se sacó durante el turno como «Retiro a caja fuerte» también tiene que llegar a la bóveda
  const retiros = listo ? movimientosDe(ultimoCierre).filter((m) => !m.anulado && m.categoria === "Retiro a caja fuerte").reduce((a, m) => a + (Number(m.monto) || 0), 0) : 0;
  const asiento = listo ? cierreABoveda({ turnoId, cajaId: ultimoCierre.cajaId || "principal", contado: ultimoCierre.contado || 0, baseDiaria: ajustes.baseDiaria, retiros, usuario }) : null;
  const montoPorGuardar = asiento ? asiento.monto : 0;

  useEffect(() => {
    let vivo = true;
    setPendiente(null);
    if (montoPorGuardar) getRecord(`finanzas/libro/cierre-${turnoId}`).then((ya) => { if (vivo && !ya) setPendiente(turnoId); });
    return () => { vivo = false; };
  }, [turnoId, montoPorGuardar]);

  const guardarCierre = async () => {
    if (!estaConectado()) return avisar({ texto: "Sin conexión", detalle: "El cierre se guarda cuando vuelva internet.", tipo: "error" });
    const ok = await saveRecord("finanzas/libro", asiento.id, { ...asiento, ts: Date.now() });
    if (ok || (await getRecord(`finanzas/libro/${asiento.id}`))) { setPendiente(null); avisar({ texto: "Guardado en Caja Fuerte", detalle: money(asiento.monto) }); }
    else avisar({ texto: "No se pudo guardar", detalle: "Revisa la conexión e inténtalo de nuevo.", tipo: "error" });
  };

  const activar = async (cerrar) => {
    const baseNum = parseInt(base, 10) || 0, monto = parseInt(inicial, 10) || 0;
    if (!baseNum) return avisar({ texto: "Escribe la base diaria", tipo: "error" });
    if (!estaConectado()) return avisar({ texto: "Sin conexión", tipo: "error" });
    if (monto > 0) {
      const a = saldoInicial({ lugar: "boveda", monto, usuario });
      if (!(await saveRecord("finanzas/libro", a.id, a)) && !(await getRecord(`finanzas/libro/${a.id}`))) return avisar({ texto: "No se pudo guardar el saldo", tipo: "error" });
    }
    await persistConfig({ ...config, finanzas: { ...(config.finanzas || {}), baseDiaria: baseNum, fechaInicio: Date.now() } });
    cerrar();
  };

  const porGuardar = asiento && pendiente === turnoId;
  if (!esAdmin && !porGuardar) return null;

  return (
    <section className="despliega" style={s.panel} aria-label="Caja fuerte">
      <div style={s.cabeza}>
        <span style={s.icono}><Vault size={18} /></span>
        <span style={s.titulo}>Caja fuerte</span>
        <InfoTip titulo="Caja fuerte">Guarda lo contado al cerrar menos la base diaria, más los «Retiros a caja fuerte» del turno. Los registros no se pueden editar ni borrar.</InfoTip>
      </div>
      {esAdmin && ajustes.fechaInicio && (
        <button type="button" style={s.saldo} disabled={!libro} onClick={() => setHistorial(true)} aria-label="Ver historial de la caja fuerte">
          <span style={s.cifra}>{libro ? money(saldos(libro).boveda) : "—"}</span><ChevronRight size={20} />
        </button>
      )}
      {historial && libro && <HistorialBoveda libro={libro} usuario={usuario} onCerrar={() => setHistorial(false)} />}
      {esAdmin && !ajustes.fechaInicio && (
        <button type="button" style={{ ...styles.cancelEditBtn, minHeight: 44 }} onClick={() => setConfigurando(true)}><Settings2 size={16} /> Activar caja fuerte</button>
      )}
      {porGuardar && (
        <div className="despliega" style={s.accion}>
          <div style={s.fila}><span>Contado − base</span><b>{money(asiento.monto - retiros)}</b></div>
          {retiros > 0 && <div style={s.fila}><span>Retiros del turno</span><b>{money(retiros)}</b></div>}
          <BotonAsync style={{ ...styles.sendBtn, width: "100%", minHeight: 50 }} onClick={guardarCierre}><ArrowDownToLine size={17} /> Guardar {money(asiento.monto)}</BotonAsync>
        </div>
      )}
      {esAdmin && <SaldoBanco libro={libro} usuario={usuario} />}
      {esAdmin && <AjusteDatafono config={config} persistConfig={persistConfig} />}
      {esAdmin && <GastosFijos config={config} persistConfig={persistConfig} />}
      {configurando && createPortal(
        <Hoja onCerrar={() => setConfigurando(false)} ancho={420} gap={12} label="Activar caja fuerte">
          {({ cerrar }) => (
            <>
              <div className="ms-hoja-titulo grande">Caja fuerte</div>
              <label style={s.etiqueta}>Base diaria de la caja<CampoMonto value={base} onChange={setBase} placeholder="Base diaria" /></label>
              <label style={s.etiqueta}>Guardado hoy en la caja fuerte<CampoMonto value={inicial} onChange={setInicial} placeholder="0" /></label>
              <BotonAsync style={{ ...styles.sendBtn, minHeight: 50 }} onClick={() => activar(cerrar)}><Check size={17} /> Activar</BotonAsync>
              <button type="button" style={styles.cancelEditBtn} onClick={cerrar}>Ahora no</button>
            </>
          )}
        </Hoja>,
        document.body
      )}
    </section>
  );
}

const s = {
  panel: { display: "flex", flexDirection: "column", gap: 12, padding: "16px 18px", marginBottom: 14, borderRadius: 20, background: "var(--c-fffdf8-b)", border: "1px solid var(--c-e4dfce-o)", color: "var(--c-242019-t)" },
  cabeza: { display: "flex", alignItems: "center", gap: 10 },
  icono: { display: "inline-flex", color: "var(--pago-ok)" },
  titulo: { flex: 1, fontSize: 14, fontWeight: 600, color: "var(--c-5c5648-t)" },
  cifra: { fontFamily: "var(--font-display)", fontSize: 34, fontWeight: 700, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" },
  saldo: { display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 44, padding: 0, border: "none", background: "transparent", color: "inherit", cursor: "pointer" },
  accion: { display: "flex", flexDirection: "column", gap: 8 },
  fila: { display: "flex", justifyContent: "space-between", fontSize: 13.5, color: "var(--c-5c5648-t)", fontVariantNumeric: "tabular-nums" },
  etiqueta: { display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 600 },
};
