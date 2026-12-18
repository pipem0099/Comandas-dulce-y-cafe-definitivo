import React, { useEffect, useMemo, useState } from "react";
import { BotonAsync } from "./BotonAsync.jsx";
import { LogIn, LogOut, Clock } from "lucide-react";
import { Hoja } from "./Hoja.jsx";
import { Segmentado } from "./Comunes.jsx";
import { subscribeShared, saveRecord, updateRecord } from "../firebase.js";
import { useAhora } from "../useAhora.js";
import { uid as nuevoId } from "../logica.js";
import { timeLabel } from "../utilidades.js";
import { fechaCorta } from "../fechas.js";
import { styles } from "../estilos.js";
import { aplanar, estadoTurno, duracionMin, minutosLegible, nuevaEntrada, turnoAbiertoDe, rangoPeriodo, enPeriodo, resumenPorPersona, diaDe, TIPOS_TURNO } from "../horasTrabajo.js";

/* «Mis horas»: cada persona marca SU entrada y SU salida (no depende de abrir ni cerrar caja) y ve solo lo suyo.
   Las horas extra las anota el administrador; aquí aparecen cuando él las registra. */
const nota = { fontSize: 13, color: "var(--c-5c5648-t)", lineHeight: 1.45 };
const caja = { border: "1px solid var(--c-ede7d8-o)", borderRadius: 14, padding: "12px 14px" };
const etiqueta = { fontSize: 12, fontWeight: 700, color: "var(--c-8a8272-t)" };

export function MisHoras({ usuarioActual, onCerrar }) {
  const uid = usuarioActual && usuarioActual.uid;
  const [mios, setMios] = useState(null);
  const [tipo, setTipo] = useState("normal");
  const [confirmaSalida, setConfirmaSalida] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState("");
  const ahora = useAhora(30000);

  useEffect(() => { if (uid) return subscribeShared(`horasTrabajo/${uid}`, {}, setMios); }, [uid]);

  const registros = useMemo(() => aplanar({ [uid]: mios || {} }), [uid, mios]);
  const abierto = turnoAbiertoDe(registros, uid, ahora);
  const olvidado = registros.find((r) => estadoTurno(r, ahora) === "olvido");
  const hoy = new Date();
  const { desde, hasta } = rangoPeriodo(hoy.getFullYear(), hoy.getMonth(), "mes");
  const delMes = enPeriodo(registros, desde, hasta).sort((a, b) => b.entradaTs - a.entradaTs);
  const resumen = resumenPorPersona(delMes, ahora)[0] || { min: 0, extraMin: 0, turnos: 0, dias: 0 };

  const marcarEntrada = async () => {
    if (trabajando || abierto) return;
    setTrabajando(true); setError("");
    const ok = await saveRecord(`horasTrabajo/${uid}`, nuevoId(), nuevaEntrada({ usuario: usuarioActual, ahora: Date.now(), tipo }));
    setTrabajando(false);
    if (!ok) setError("No se pudo guardar tu entrada. Revisa la conexión e inténtalo de nuevo.");
  };
  const marcarSalida = async () => {
    if (trabajando || !abierto) return;
    setTrabajando(true); setError("");
    const ok = await updateRecord(`horasTrabajo/${uid}`, abierto.id, { salidaTs: Date.now() });
    setTrabajando(false); setConfirmaSalida(false);
    if (!ok) setError("No se pudo guardar tu salida. Revisa la conexión e inténtalo de nuevo.");
  };

  return (
    <Hoja onCerrar={onCerrar} ancho={460} gap={14} label="Mis horas" z={300} centro>
      {({ cerrar }) => (
        <>
          <div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700, color: "var(--c-242019-t)" }}>Mis horas</div>
            <div style={nota}>Marca tu entrada cuando llegas y tu salida cuando te vas. Solo tú y el administrador ven esto.</div>
          </div>

          <div style={{ ...caja, display: "flex", flexDirection: "column", gap: 10, background: abierto ? "var(--c-e4eee1-b)" : "transparent" }}>
            {mios === null ? <div style={nota}>Cargando…</div> : abierto ? (
              <>
                <div style={etiqueta}>ESTÁS TRABAJANDO</div>
                <div style={{ fontSize: 24, fontWeight: 800, color: "var(--c-5b7553-t)", fontVariantNumeric: "tabular-nums" }}>{minutosLegible(duracionMin(abierto, ahora))}</div>
                <div style={nota}>Entraste a las {timeLabel(abierto.entradaTs)}{abierto.tipo === "reemplazo" ? " · como reemplazo" : ""}.</div>
                {!confirmaSalida ? (
                  <button style={styles.sendBtn} onClick={() => setConfirmaSalida(true)}><LogOut size={16} /> Marcar mi salida</button>
                ) : (
                  <>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "var(--c-242019-t)" }}>{duracionMin(abierto, ahora) < 15 ? `Llevas solo ${minutosLegible(duracionMin(abierto, ahora))} en este turno. Si marcaste por error, toca «Todavía no».` : `¿Te vas ahora? Quedan ${minutosLegible(duracionMin(abierto, ahora))} de hoy.`}</div>
                    <BotonAsync cargando="Marcando…" style={{ ...styles.sendBtn, opacity: trabajando ? 0.5 : 1 }} disabled={trabajando} onClick={marcarSalida}><LogOut size={16} /> Sí, marcar salida</BotonAsync>
                    <button style={styles.cancelEditBtn} onClick={() => setConfirmaSalida(false)}>Todavía no</button>
                  </>
                )}
              </>
            ) : (
              <>
                <div style={etiqueta}>NO HAS MARCADO ENTRADA</div>
                {olvidado && <div style={{ ...nota, color: "var(--c-b98a2e-t)", fontWeight: 600 }}>Quedó sin salida tu turno del {fechaCorta(diaDe(olvidado.entradaTs))}. Avísale al administrador para que lo corrija; ese turno no suma horas hasta entonces.</div>}
                <Segmentado className="seg--neutro" ariaLabel="Tipo de turno" radio={9} style={{ display: "flex", background: "var(--c-ede7d8-b)", borderRadius: 12, padding: 3, gap: 2 }}>
                  {TIPOS_TURNO.map((t) => (
                    <button key={t.v} role="tab" aria-selected={tipo === t.v} onClick={() => setTipo(t.v)} style={{ flex: 1, padding: "9px 6px", border: "none", borderRadius: 9, background: "transparent", color: "var(--c-5c5648-t)", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{t.label}</button>
                  ))}
                </Segmentado>
                {tipo === "reemplazo" && <div style={nota}>Úsalo si hoy cubres a un compañero.</div>}
                <BotonAsync cargando="Marcando…" style={{ ...styles.sendBtn, opacity: trabajando ? 0.5 : 1 }} disabled={trabajando} onClick={marcarEntrada}><LogIn size={16} /> Marcar mi entrada</BotonAsync>
              </>
            )}
            {error && <div style={{ ...nota, color: "var(--c-c1442d-t)", fontWeight: 600 }}>{error}</div>}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div style={caja}>
              <div style={etiqueta}>HORAS ESTE MES</div>
              <div style={{ fontSize: 20, fontWeight: 800, fontVariantNumeric: "tabular-nums", color: "var(--c-242019-t)" }}>{minutosLegible(resumen.min)}</div>
              <div style={{ ...nota, fontSize: 12 }}>{resumen.turnos} {resumen.turnos === 1 ? "turno" : "turnos"} · {resumen.dias} {resumen.dias === 1 ? "día" : "días"}</div>
            </div>
            <div style={caja}>
              <div style={etiqueta}>HORAS EXTRA</div>
              <div style={{ fontSize: 20, fontWeight: 800, fontVariantNumeric: "tabular-nums", color: "var(--c-b98a2e-t)" }}>{minutosLegible(resumen.extraMin)}</div>
              <div style={{ ...nota, fontSize: 12 }}>Las anota el administrador</div>
            </div>
          </div>

          <div>
            <div style={{ ...etiqueta, marginBottom: 4 }}>TUS TURNOS DE ESTE MES</div>
            {delMes.length === 0 ? <div style={nota}>Todavía no hay turnos este mes.</div> : (
              <div style={{ maxHeight: "30vh", overflowY: "auto" }}>
                {delMes.map((r) => {
                  const e = estadoTurno(r, ahora);
                  return (
                    <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderTop: "1px solid var(--c-ede7d8-o)" }}>
                      <div style={{ flex: 1, minWidth: 0, fontSize: 13.5, lineHeight: 1.4 }}>
                        <div style={{ fontWeight: 600 }}>{fechaCorta(diaDe(r.entradaTs))}{r.tipo === "reemplazo" ? " · reemplazo" : ""}</div>
                        <div style={{ color: "var(--c-5c5648-t)", fontSize: 12.5 }}>
                          {r.sinReloj ? `${String(r.cantidad).replace(".", ",")} turno (sin reloj)` : <>{timeLabel(r.entradaTs)} – {e === "cerrado" ? timeLabel(r.salidaTs) : e === "abierto" ? "sigue trabajando" : "sin salida marcada"}</>}
                          {r.extraMin > 0 ? ` · ${minutosLegible(r.extraMin)} extra` : ""}
                        </div>
                      </div>
                      <div style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", color: e === "olvido" ? "var(--c-b98a2e-t)" : "inherit" }}>{e === "olvido" ? "revisar" : minutosLegible(duracionMin(r, ahora))}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <button style={styles.cancelEditBtn} onClick={cerrar}><Clock size={14} /> Cerrar</button>
        </>
      )}
    </Hoja>
  );
}
