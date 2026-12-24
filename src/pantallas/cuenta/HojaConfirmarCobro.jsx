import React from "react";
import { BotonAsync } from "../../componentes/BotonAsync.jsx";
import { createPortal } from "react-dom";
import { Lock, Minus, Plus, Users } from "lucide-react";
import { Hoja } from "../../componentes/Hoja.jsx";
import { money } from "../../logica.js";
import { styles } from "../../estilos.js";
import { Vuelto } from "./Vuelto.jsx";
import { METODO_META } from "../../constantes.js";

/* Hoja «¿Cobrar esta cuenta?»: antes de registrar un cobro muestra de qué mesa es y qué se consumió, para que quien cobra
   confirme que es la cuenta correcta (evita cobrar productos de otra mesa por error). `datos` = null → no pinta nada.
   datos: { monto, metodo, fn } · lineas: [{ key, name, qty, price }] · restante: lo que falta por cobrar de la cuenta. */
export function HojaConfirmarCobro({ datos, onCerrar, onConfirmar, titulo, detalleCuenta, lineas, total, restante, cobrando, pedirPersonas = false, personas = 0, onPersonas, referencia = "", onReferencia }) {
  if (!datos) return null;
  const faltaPersonas = pedirPersonas && !(personas > 0); // en mesas hay que decir cuántas personas eran: es un solo toque
  const faltaReferencia = !!datos.pideReferencia && referencia.trim().length < 3; // una transferencia sin referencia no se puede cruzar con el banco
  const meta = datos.metodo ? METODO_META[datos.metodo] : null;
  const quedara = Math.max(0, restante - datos.monto);
  return createPortal(
    <Hoja onCerrar={onCerrar} ancho={460} gap={12} label="Confirmar cobro">
      {({ cerrar: cerrarHoja }) => (
        <>
          <div className="ms-hoja-titulo grande">¿Cobrar esta cuenta?</div>
          <div className="ms-hoja-sub detalle"><b>{titulo}</b>{detalleCuenta ? ` · ${detalleCuenta}` : ""}. Revisa que estos productos sean de esta mesa.</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: "34dvh", overflowY: "auto", padding: "10px 12px", border: "1px solid var(--c-e4dfce-o)", borderRadius: 12, background: "var(--c-fffdf8-b)" }}>
            {lineas.length === 0 && <span style={styles.closeConfirmText}>Esta cuenta no tiene productos.</span>}
            {lineas.map((it) => (
              <div key={it.key} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14, color: "var(--c-242019-t)" }}>
                <span><b>{it.qty}×</b> {it.name}</span>
                <span>{money(it.price * it.qty)}</span>
              </div>
            ))}
          </div>
          {pedirPersonas && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "10px 12px", border: `1px solid ${faltaPersonas ? "var(--c-b98a2e-t)" : "var(--c-e4dfce-o)"}`, borderRadius: 12, background: "var(--c-fffdf8-b)" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, fontWeight: 600, color: "var(--c-242019-t)" }}><Users size={15} /> Personas en la mesa</span>
                {!faltaPersonas && (
                  <div style={styles.stepper}>
                    <button style={styles.stepBtn} aria-label="Una persona menos" onClick={() => onPersonas(Math.max(1, personas - 1))}><Minus size={14} /></button>
                    <span style={styles.stepVal}>{personas}</span>
                    <button style={{ ...styles.stepBtn, ...styles.stepBtnPlus }} aria-label="Una persona más" onClick={() => onPersonas(personas + 1)}><Plus size={14} /></button>
                  </div>
                )}
              </div>
              {faltaPersonas && (
                <>
                  <div style={styles.closeConfirmText}>Toca cuántas personas había para poder cobrar:</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <button key={n} style={{ ...styles.stepBtn, width: 48 }} aria-label={`${n} ${n === 1 ? "persona" : "personas"}`} onClick={() => onPersonas(n)}>{n}</button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          {datos.pideReferencia && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "10px 12px", border: `1px solid ${faltaReferencia ? "var(--c-b98a2e-t)" : "var(--c-e4dfce-o)"}`, borderRadius: 12, background: "var(--c-fffdf8-b)" }}>
              <label htmlFor="ref-transferencia" style={{ fontSize: 14, fontWeight: 600, color: "var(--c-242019-t)" }}>Referencia de la transferencia</label>
              <input id="ref-transferencia" style={{ ...styles.searchInput, width: "100%", boxSizing: "border-box" }} maxLength={60} value={referencia} onChange={(e) => onReferencia(e.target.value)} placeholder="Últimos 4 dígitos o nombre de quien pagó" />
              <span style={styles.closeConfirmText}>Sirve para encontrarla en el banco al cerrar la caja.</span>
            </div>
          )}
          <div style={styles.saldoCard}>
            <span style={styles.saldoEt}>SE COBRA AHORA{meta ? ` · ${meta.label.toUpperCase()}` : ""}</span>
            <span style={styles.saldoMonto}>{money(datos.monto)}</span>
            {total !== datos.monto && <div style={styles.saldoFila}><span>Total de la cuenta</span><b>{money(total)}</b></div>}
            {quedara > 0 && <div style={styles.saldoFila}><span>Quedará por cobrar</span><b>{money(quedara)}</b></div>}
          </div>
          {datos.recibido > 0 && <Vuelto monto={datos.monto} recibido={datos.recibido} propina={datos.propina} />}
          <BotonAsync cargando="Procesando…" autoFocus data-atajo="confirmar" style={{ ...styles.sendBtn, opacity: cobrando || faltaPersonas || faltaReferencia ? 0.4 : 1 }} disabled={cobrando || faltaPersonas || faltaReferencia} onClick={onConfirmar}>
            <Lock size={15} /> Sí, cobrar {money(datos.monto)}
          </BotonAsync>
          <button style={styles.cancelEditBtn} onClick={cerrarHoja}>Revisar de nuevo</button>
        </>
      )}
    </Hoja>,
    document.body
  );
}
