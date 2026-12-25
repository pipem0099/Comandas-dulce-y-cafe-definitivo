import { useState } from "react";
import { createPortal } from "react-dom";
import { Undo2, Scale, Plus } from "lucide-react";
import { BotonAsync } from "../componentes/BotonAsync.jsx";
import { Hoja } from "../componentes/Hoja.jsx";
import { CampoMonto } from "../componentes/Comunes.jsx";
import { saveRecord, estaConectado } from "../firebase.js";
import { ajusteAlConteo, movimientoBoveda, MANUALES, CONSIGNACION, reversoDe, saldos } from "../finanzas/libro.js";
import { money, uid } from "../logica.js";
import { dateTimeLabel } from "../utilidades.js";
import { avisar } from "../avisos.jsx";
import { styles } from "../estilos.js";

const NOMBRES = { saldo_inicial: "Saldo inicial", cierre_boveda: "Cierre de caja", reverso: "Corrección", ajuste: "Ajuste de conteo", gasto: "Gasto", retiro_dueno: "Retiro del dueño", aporte: "Aporte", traslado: "Traslado a banco", consignacion: "Consignación datáfono", propinas: "Propinas al equipo" };

/* Historial de la caja fuerte. Nada se borra: se deshace con un registro contrario o se ajusta al conteo. */
export function HistorialBoveda({ libro, usuario, onCerrar, lugar = "boveda", saldoActual }) {
  const [modo, setModo] = useState(null); // null | "conteo" | "nuevo" | asiento que se va a deshacer
  const [contado, setContado] = useState("0");
  const [clase, setClase] = useState("proveedor");
  const [nota, setNota] = useState("");
  const [visibles, setVisibles] = useState(20);
  const lista = libro.filter((a) => a.desde === lugar || a.hacia === lugar).sort((a, b) => b.ts - a.ts);
  const reversados = new Set(libro.filter((a) => a.tipo === "reverso").map((a) => a.corrige));
  const saldo = saldoActual ?? saldos(libro)[lugar];
  const clases = lugar === "banco" ? { ...MANUALES, consignacion: CONSIGNACION } : MANUALES;

  const elegir = (m) => { setModo(m); setNota(""); setContado("0"); };

  const guardar = async () => {
    if (!estaConectado()) return avisar({ texto: "Sin conexión", tipo: "error" });
    if (!nota.trim()) return avisar({ texto: "Escribe el motivo", tipo: "error" });
    const monto = parseInt(contado, 10) || 0;
    if (modo === "nuevo" && !monto) return avisar({ texto: "Escribe el monto", tipo: "error" });
    if (modo === "nuevo" && !clases[clase].entra && monto > saldo) return avisar({ texto: "No alcanza lo guardado", detalle: money(saldo), tipo: "error" });
    const a = modo === "conteo" ? ajusteAlConteo({ id: uid(), contado: monto, esperado: saldo, usuario, nota, lugar })
      : modo === "nuevo" ? movimientoBoveda({ clase, id: uid(), monto, esperado: saldo, usuario, nota, lugar })
      : reversoDe(modo, { usuario, nota });
    if (!a) { avisar({ texto: "El conteo coincide" }); return elegir(null); }
    if (await saveRecord("finanzas/libro", a.id, a)) { avisar({ texto: "Registrado", detalle: money(a.monto) }); elegir(null); }
    else avisar({ texto: "No se pudo guardar", tipo: "error" });
  };

  return createPortal(
    <Hoja onCerrar={onCerrar} ancho={460} gap={12} label={lugar === "banco" ? "Historial del banco" : "Historial de la caja fuerte"}>
      <div>
        <div style={s.meta}>{lugar === "banco" ? "En el banco" : "En la caja fuerte"}</div>
        <div className="ms-hoja-titulo grande">{money(saldo)}</div>
      </div>
      {modo ? (
        <div className="despliega" style={s.form}>
          <b>{modo === "conteo" ? "¿Cuánto contaste?" : modo === "nuevo" ? "Registrar movimiento" : `Deshacer ${money(modo.monto)}`}</b>
          {modo === "nuevo" && (
            <div style={s.chips} role="radiogroup" aria-label="Tipo de movimiento">
              {Object.entries(clases).map(([k, m]) => (
                <button key={k} type="button" role="radio" aria-checked={clase === k} onClick={() => setClase(k)}
                  style={{ ...s.chip, ...(clase === k ? { background: "var(--chip-on-bg)", color: "var(--chip-on-fg)", border: "1px solid transparent" } : {}) }}>{m.label}</button>
              ))}
            </div>
          )}
          {modo === "nuevo" && <div key={clase} className="despliega" style={s.meta}>{EXPLICA[clase]}</div>}
          {(modo === "conteo" || modo === "nuevo") && <CampoMonto value={contado} onChange={setContado} placeholder={modo === "conteo" ? "Efectivo contado" : "Monto"} />}
          <input style={s.nota} value={nota} maxLength={300} onChange={(e) => setNota(e.target.value)} placeholder="Motivo" aria-label="Motivo" />
          <BotonAsync style={{ ...styles.sendBtn, minHeight: 50 }} onClick={guardar}>Registrar</BotonAsync>
          <button type="button" style={styles.cancelEditBtn} onClick={() => elegir(null)}>Cancelar</button>
        </div>
      ) : (
        <div className="despliega">
          {lugar === "banco" && <button type="button" style={{ ...styles.sendBtn, width: "100%", minHeight: 50, marginBottom: 8 }} onClick={() => elegir("nuevo")}><Plus size={17} /> Registrar movimiento</button>}
          <button type="button" style={{ ...styles.cancelEditBtn, width: "100%", minHeight: 44 }} onClick={() => elegir("conteo")}><Scale size={16} /> {lugar === "banco" ? "Ajustar al extracto" : "Ajustar al conteo"}</button>
          {lista.length === 0 && <div style={s.meta}>Sin movimientos todavía.</div>}
          {lista.slice(0, visibles).map((a) => (
            <div key={a.id} style={s.fila}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={s.tipo}>{NOMBRES[a.tipo] || a.tipo}</span>
                <span style={s.meta}>{a.por} · {dateTimeLabel(a.ts)}{a.nota ? ` · ${a.nota}` : ""}{reversados.has(a.id) ? " · deshecho" : ""}</span>
              </span>
              <b style={{ ...s.monto, color: a.hacia === lugar ? "var(--pago-ok)" : "inherit" }}>{a.hacia === lugar ? "+" : "−"}{money(a.monto)}</b>
              {a.tipo !== "reverso" && a.tipo !== "propinas" && !reversados.has(a.id)
                ? <button type="button" className="toque44" style={s.deshacer} aria-label="Deshacer" onClick={() => elegir(a)}><Undo2 size={16} /></button>
                : <span style={s.deshacer} />}
            </div>
          ))}
          {lista.length > visibles && <button type="button" style={{ ...styles.cancelEditBtn, width: "100%" }} onClick={() => setVisibles(visibles + 20)}>Ver más</button>}
        </div>
      )}
    </Hoja>,
    document.body
  );
}

const EXPLICA = {
  proveedor: "Pagas mercancía o insumos. Sale plata.",
  gasto: "Un gasto del negocio que no es fijo, como un arreglo. Sale plata.",
  retiro: "Plata que te llevas para ti. Sale plata y no es un gasto del negocio.",
  fijo: "Arriendo, servicios, internet. Sale plata.",
  nomina: "Pago a tus trabajadores. Sale plata.",
  aporte: "Pones plata en el negocio. Entra plata.",
  consignacion: "El datáfono te consignó. Entra plata al banco.",
};

const s = {
  chips: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 },
  chip: { minHeight: 44, borderRadius: 999, border: "1px solid var(--btn2-line)", background: "var(--btn2-bg)", color: "inherit", fontSize: 13.5, fontWeight: 600, cursor: "pointer", transition: "background .25s ease, color .25s ease" },
  form: { display: "flex", flexDirection: "column", gap: 10 },
  nota: { minHeight: 46, padding: "0 14px", borderRadius: 14, border: "1px solid var(--btn2-line)", background: "var(--btn2-bg)", color: "inherit", fontSize: 16 },
  fila: { display: "flex", alignItems: "center", gap: 10, padding: "12px 0", borderBottom: "1px solid var(--c-e4dfce-o)" },
  tipo: { display: "block", fontSize: 14, fontWeight: 600 },
  meta: { display: "block", fontSize: 12, color: "var(--btn2-mute)", overflowWrap: "anywhere" },
  monto: { fontVariantNumeric: "tabular-nums", fontSize: 14 },
  deshacer: { display: "inline-flex", justifyContent: "center", width: 28, padding: 0, border: "none", background: "transparent", color: "var(--btn2-mute)", cursor: "pointer" },
};
