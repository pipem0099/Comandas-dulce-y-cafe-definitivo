import React, { useState } from "react";
import { BotonAsync } from "./BotonAsync.jsx";
import { createPortal } from "react-dom";
import { styles } from "../estilos.js";
import { IslaHost } from "./Isla.jsx";
import { Hoja } from "./Hoja.jsx";
import { mesaNombre } from "../utilidades.js";
import { describirConflicto } from "../sinConexion/textos.js";
import { conflictosSinConexion, descartarConflictoSinConexion, reintentarConflictoSinConexion } from "../firebase.js";

/*
 * Estado de la conexión, siempre visible cuando importa:
 *  · sin internet: se trabaja con los últimos datos guardados y los cambios se enviarán solos;
 *  · volviendo: cuántos cambios se están enviando;
 *  · choques: cambios que no se pudieron aplicar porque otro dispositivo tocó lo mismo (se revisan aquí).
 */
export function BannerConexion({ conexion, esAdmin, cuentas, mesas }) {
  const [abierto, setAbierto] = useState(false);
  const [, refrescar] = useState(0);
  const [porQuitar, setPorQuitar] = useState(null); // segundo toque para quitar
  const lista = abierto ? conflictosSinConexion() : [];
  return (
    <>
      <IslaHost conexion={conexion} onRevisarConflictos={() => setAbierto(true)} />
      {abierto && createPortal(
        <Hoja onCerrar={() => setAbierto(false)} ancho={480} gap={10} label="Cambios que no se pudieron aplicar" z={85}>
          {({ cerrar }) => (
            <>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 700, color: "var(--c-242019-t)" }}>Cambios que no se pudieron aplicar</div>
              <div style={{ fontSize: 13.5, color: "var(--c-5c5648-t)", lineHeight: 1.5 }}>Se hicieron sin internet y otro dispositivo tocó lo mismo. No se perdió nada: aquí puedes decidir qué hacer con cada uno.{!esAdmin && " Antes de quitar uno, avísale al administrador."}</div>
              {lista.length === 0 && <div style={{ fontSize: 14, color: "var(--c-5c5648-t)" }}>Ya no hay cambios por revisar.</div>}
              <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: "50vh", overflowY: "auto" }}>
                {lista.map((cf) => {
                  const d = describirConflicto(cf, { cuentas, nombreMesa: (m) => mesaNombre(mesas, m) });
                  return (
                    <div key={cf.id} style={{ padding: 12, borderRadius: 12, border: "1px solid var(--btn2-line)", background: "var(--btn2-bg)" }}>
                      <div style={{ fontSize: 14.5, fontWeight: 600, color: "var(--c-242019-t)" }}>{d.titulo}</div>
                      <div style={{ fontSize: 13, color: "var(--c-5c5648-t)", lineHeight: 1.5, marginTop: 4 }}>{d.detalle}</div>
                      {d.hecho.length > 0 && (
                        <div style={{ marginTop: 8, fontSize: 13, color: "var(--c-242019-t)", lineHeight: 1.5 }}>
                          <b>Lo que se hizo aquí:</b>
                          {d.hecho.map((h, i) => <div key={i}>• {h}</div>)}
                        </div>
                      )}
                      {d.ahora && <div style={{ marginTop: 6, fontSize: 13, color: "var(--c-242019-t)", lineHeight: 1.5 }}><b>Ahora:</b> {d.ahora}</div>}
                      <div style={{ marginTop: 8, padding: "8px 10px", borderRadius: 8, background: "var(--c-fffdf8-b)", border: "1px solid var(--c-b98a2e-t)", fontSize: 13, lineHeight: 1.5, color: "var(--c-242019-t)" }}><b>Qué hacer:</b> {d.consejo}</div>
                      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                        {esAdmin && (
                          <BotonAsync cargando="Reintentando…" style={{ ...styles.btnRestringido, minHeight: 44, justifyContent: "center", flex: 1, fontSize: 13 }} onClick={async () => { await reintentarConflictoSinConexion(cf.id); refrescar((n) => n + 1); }}>Reintentar (puede duplicar)</BotonAsync>
                        )}
                        {/* Quien tiene el aviso en su equipo puede quitarlo: el cambio solo está guardado ahí */}
                        <BotonAsync cargando="Quitando…" style={{ ...styles.btnRestringido, minHeight: 44, justifyContent: "center", flex: 1, fontSize: 13 }} onClick={async () => { if (porQuitar !== cf.id) return setPorQuitar(cf.id); await descartarConflictoSinConexion(cf.id); setPorQuitar(null); refrescar((n) => n + 1); }}>{porQuitar === cf.id ? "Sí, quitar" : "Quitar aviso"}</BotonAsync>
                      </div>
                    </div>
                  );
                })}
              </div>
              <button style={styles.cancelEditBtn} onClick={cerrar}>Cerrar</button>
            </>
          )}
        </Hoja>,
        document.body
      )}
    </>
  );
}
