import { useState } from "react";
import { createPortal } from "react-dom";
import { CalendarClock, ChevronRight, Check, Plus, X } from "lucide-react";
import { BotonAsync } from "../componentes/BotonAsync.jsx";
import { Hoja } from "../componentes/Hoja.jsx";
import { InfoTip } from "../componentes/InfoTip.jsx";
import { CampoMonto } from "../componentes/Comunes.jsx";
import { ajustesFinanzas } from "../finanzas/ajustes.js";
import { estaConectado } from "../firebase.js";
import { money, uid } from "../logica.js";
import { avisar } from "../avisos.jsx";
import { styles } from "../estilos.js";

const INICIALES = ["Arriendo", "Servicios", "Internet"];

/* Gastos fijos mensuales del negocio (solo administrador). */
export function GastosFijos({ config, persistConfig }) {
  const guardados = ajustesFinanzas(config).gastosFijos;
  const total = guardados.reduce((a, g) => a + g.mensual, 0);
  const [abierto, setAbierto] = useState(false);
  const [filas, setFilas] = useState([]);

  const fila = (nombre = "", mensual = 0) => ({ id: uid(), nombre, mensual: String(mensual) });
  const abrir = () => { setFilas(guardados.length ? guardados.map((g) => fila(g.nombre, g.mensual)) : INICIALES.map((n) => fila(n))); setAbierto(true); };
  const cambiar = (id, campo, valor) => setFilas((l) => l.map((f) => (f.id === id ? { ...f, [campo]: valor } : f)));

  const guardar = async (cerrar) => {
    if (!estaConectado()) return avisar({ texto: "Sin conexión", tipo: "error" });
    const lista = filas.map((f) => ({ nombre: f.nombre.trim(), mensual: parseInt(f.mensual, 10) || 0 })).filter((f) => f.mensual > 0);
    if (lista.some((f) => !f.nombre)) return avisar({ texto: "Ponle nombre a cada gasto", tipo: "error" });
    await persistConfig({ ...config, finanzas: { ...((config && config.finanzas) || {}), gastosFijos: lista.length ? lista : null } });
    cerrar();
  };

  return (
    <>
      <button type="button" style={s.fila} onClick={abrir}>
        <CalendarClock size={17} /><span style={{ flex: 1, textAlign: "left" }}>Gastos fijos</span>
        <span style={s.estado}>{total ? `${money(total)} al mes` : "Sin definir"}</span><ChevronRight size={17} />
      </button>
      {abierto && createPortal(
        <Hoja onCerrar={() => setAbierto(false)} ancho={460} gap={12} label="Gastos fijos del mes">
          {({ cerrar }) => (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div className="ms-hoja-titulo grande" style={{ flex: 1 }}>Gastos fijos</div>
                <InfoTip titulo="Gastos fijos">Lo que pagas cada mes, sin contar la nómina. Todavía no se restan en «Lo que me queda»: se usarán en el fondo operativo.</InfoTip>
              </div>
              {filas.map((f) => (
                <div key={f.id} className="despliega" style={s.renglon}>
                  <input style={s.nombre} value={f.nombre} maxLength={40} placeholder="Nombre" aria-label="Nombre del gasto" onChange={(e) => cambiar(f.id, "nombre", e.target.value)} />
                  <div style={{ flex: 1, minWidth: 0 }}><CampoMonto value={f.mensual} onChange={(v) => cambiar(f.id, "mensual", v)} placeholder="Valor al mes" /></div>
                  <button type="button" className="toque44" style={s.quitar} aria-label={`Quitar ${f.nombre}`} onClick={() => setFilas((l) => l.filter((x) => x.id !== f.id))}><X size={17} /></button>
                </div>
              ))}
              <button type="button" style={{ ...styles.cancelEditBtn, minHeight: 44 }} onClick={() => setFilas((l) => [...l, fila()])}><Plus size={16} /> Agregar gasto</button>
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
  estado: { fontSize: 13, fontWeight: 500, color: "var(--btn2-mute)", fontVariantNumeric: "tabular-nums" },
  renglon: { display: "flex", alignItems: "center", gap: 8 },
  nombre: { flex: 1, minWidth: 0, minHeight: 46, padding: "0 12px", borderRadius: 14, border: "1px solid var(--btn2-line)", background: "var(--btn2-bg)", color: "inherit", fontSize: 16 },
  quitar: { display: "inline-flex", justifyContent: "center", width: 28, padding: 0, border: "none", background: "transparent", color: "var(--btn2-mute)", cursor: "pointer" },
};
