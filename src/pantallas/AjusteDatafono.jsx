import { useState } from "react";
import { createPortal } from "react-dom";
import { CreditCard, ChevronRight, Check } from "lucide-react";
import { BotonAsync } from "../componentes/BotonAsync.jsx";
import { Hoja } from "../componentes/Hoja.jsx";
import { InfoTip } from "../componentes/InfoTip.jsx";
import { tarifaEn } from "../finanzas/datafono.js";
import { estaConectado } from "../firebase.js";
import { avisar } from "../avisos.jsx";
import { styles } from "../estilos.js";

const pct = (v) => Math.min(100, Math.max(0, parseFloat(String(v).replace(",", ".")) || 0));

/* Activa o apaga el cobro con tarjeta y fija su comisión para toda la app (solo administrador). */
export function AjusteDatafono({ config, persistConfig }) {
  const finanzas = (config && config.finanzas) || {};
  const activo = !finanzas.datafono || finanzas.datafono.activo !== false;
  const vigente = tarifaEn(finanzas.tarifas, Date.now()) || { comisionPct: 0, retencionPct: 0 };
  const [abierto, setAbierto] = useState(false);
  const [on, setOn] = useState(activo);
  const [comision, setComision] = useState("");
  const [retencion, setRetencion] = useState("");

  const abrir = () => { setOn(activo); setComision(String(vigente.comisionPct)); setRetencion(String(vigente.retencionPct)); setAbierto(true); };
  const guardar = async (cerrar) => {
    if (!estaConectado()) return avisar({ texto: "Sin conexión", tipo: "error" });
    const desde = Date.now(), nueva = { desde, comisionPct: pct(comision), retencionPct: pct(retencion) };
    const cambio = nueva.comisionPct !== vigente.comisionPct || nueva.retencionPct !== vigente.retencionPct;
    await persistConfig({ ...config, finanzas: { ...finanzas, datafono: { activo: on }, tarifas: cambio ? { ...(finanzas.tarifas || {}), [`t${desde}`]: nueva } : finanzas.tarifas || null } });
    cerrar();
  };

  return (
    <>
      <button type="button" style={s.fila} onClick={abrir}>
        <CreditCard size={17} /><span style={{ flex: 1, textAlign: "left" }}>Datáfono</span>
        <span style={s.estado}>{activo ? `Activo · ${+(vigente.comisionPct + vigente.retencionPct).toFixed(3)}%` : "Apagado"}</span><ChevronRight size={17} />
      </button>
      {abierto && createPortal(
        <Hoja onCerrar={() => setAbierto(false)} ancho={420} gap={12} label="Ajuste del datáfono">
          {({ cerrar }) => (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div className="ms-hoja-titulo grande" style={{ flex: 1 }}>Datáfono</div>
                <InfoTip titulo="Datáfono">La comisión y las retenciones se descuentan en «Lo que me queda». Un cambio solo aplica a las ventas desde ahora.</InfoTip>
              </div>
              <button type="button" role="switch" aria-checked={on} style={s.fila} onClick={() => setOn(!on)}>
                <span style={{ flex: 1, textAlign: "left" }}>Cobrar con tarjeta</span>
                <span style={{ ...s.riel, background: on ? "var(--pago-ok)" : "var(--btn2-line)" }}><span style={{ ...s.perilla, transform: on ? "translateX(20px)" : "none" }} /></span>
              </button>
              <label style={s.etiqueta}>Comisión %<input style={s.campo} inputMode="decimal" value={comision} onChange={(e) => setComision(e.target.value)} /></label>
              <label style={s.etiqueta}>Retenciones %<input style={s.campo} inputMode="decimal" value={retencion} onChange={(e) => setRetencion(e.target.value)} /></label>
              <BotonAsync style={{ ...styles.sendBtn, minHeight: 50 }} onClick={() => guardar(cerrar)}><Check size={17} /> Guardar</BotonAsync>
            </>
          )}
        </Hoja>,
        document.body
      )}
    </>
  );
}

const s = {
  fila: { display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 48, padding: 0, border: "none", background: "transparent", color: "inherit", fontSize: 14.5, fontWeight: 600, cursor: "pointer" },
  estado: { fontSize: 13, fontWeight: 500, color: "var(--btn2-mute)" },
  riel: { width: 50, height: 30, borderRadius: 15, padding: 3, boxSizing: "border-box", transition: "background .25s ease" },
  perilla: { display: "block", width: 24, height: 24, borderRadius: 12, background: "#fff", transition: "transform .3s cubic-bezier(.32,.72,0,1)" },
  etiqueta: { display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 600 },
  campo: { minHeight: 46, padding: "0 14px", borderRadius: 14, border: "1px solid var(--btn2-line)", background: "var(--btn2-bg)", color: "inherit", fontSize: 16 },
};
