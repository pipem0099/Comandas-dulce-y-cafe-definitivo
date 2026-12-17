import React, { useState } from "react";
import { BotonAsync } from "../../componentes/BotonAsync.jsx";
import { createPortal } from "react-dom";
import { Minus, Plus, Trash2 } from "lucide-react";
import { Hoja } from "../../componentes/Hoja.jsx";
import { Segmentado } from "../../componentes/Comunes.jsx";
import { CampoFecha, CampoHora } from "../../componentes/Campos.jsx";
import { aClave, fechaCorta, pad } from "../../fechas.js";
import { styles } from "../../estilos.js";
import { estandarMin, extraSugerida } from "../../turnos.js";
import { diaDe, minutosLegible, salidaDesdeHora, tsDeFechaHora, validarTurno, TIPOS_TURNO } from "../../horasTrabajo.js";

/* Hoja para crear o corregir un turno de una persona (olvidó marcar, llegó antes, hizo horas extra, fue reemplazo…).
   `turno` = el registro a corregir, o null para uno nuevo. `otros` = los demás turnos de esa persona (para no encimarlos). */
const nota = { fontSize: 13, color: "var(--c-5c5648-t)", lineHeight: 1.45 };
const etiqueta = { fontSize: 12, fontWeight: 700, color: "var(--c-8a8272-t)", marginBottom: 4 };
const hhmm = (ts) => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function HojaTurno({ tarifa, persona, turno, otros, onGuardar, onBorrar, onCerrar }) {
  const [fecha, setFecha] = useState(turno ? diaDe(turno.entradaTs) : aClave(new Date()));
  const [entrada, setEntrada] = useState(turno ? hhmm(turno.entradaTs) : "");
  const [salida, setSalida] = useState(turno && turno.salidaTs ? hhmm(turno.salidaTs) : "");
  const [tipo, setTipo] = useState((turno && turno.tipo) || "normal");
  const [extraMin, setExtraMin] = useState(turno && typeof turno.extraMin === "number" ? turno.extraMin : null); // null = automática
  const [festivo, setFestivo] = useState(!!(turno && turno.festivo));
  const [txt, setTxt] = useState((turno && turno.nota) || "");
  const [confirmaBorrar, setConfirmaBorrar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState("");

  const porDia = !!tarifa && tarifa.modo === "dia";
  const [sinReloj, setSinReloj] = useState(turno ? !!turno.sinReloj : porDia);
  const [cantidad, setCantidad] = useState((turno && turno.cantidad) || 1);
  const entradaTs = tsDeFechaHora(fecha, entrada);
  const salidaTs = entradaTs && salida ? salidaDesdeHora(entradaTs, salida) : null;
  const trabajados = entradaTs && salidaTs ? Math.round((salidaTs - entradaTs) / 60000) : 0;
  const hayExtra = salidaTs && (trabajados > estandarMin(tarifa) || extraMin > 0);
  const extraEfectivo = hayExtra ? Math.min(extraMin ?? extraSugerida(trabajados, tarifa), trabajados) : 0;
  const repetido = sinReloj && otros.some((o) => o.sinReloj && diaDe(o.entradaTs) === fecha);
  const problema = sinReloj ? (repetido ? "Ese día ya tiene turnos anotados: corrígelos." : "") : !entrada ? "Falta la hora de entrada." : validarTurno({ entradaTs, salidaTs, extraMin: extraEfectivo }, otros);
  const sigueTrabajando = entradaTs && !salida;
  const cruzaDia = entradaTs && salidaTs && diaDe(salidaTs) !== diaDe(entradaTs);

  const guardar = async () => {
    if (problema || guardando) return;
    setGuardando(true); setFallo("");
    const r = { ...(turno || {}), uid: persona.uid, nombre: persona.nombre, entradaTs, tipo };
    delete r.id; // el id es la llave del registro, no un campo
    delete r.sinReloj; delete r.cantidad;
    if (salidaTs) r.salidaTs = salidaTs; else delete r.salidaTs;
    if (hayExtra) r.extraMin = extraEfectivo; else delete r.extraMin;
    if (sinReloj) { r.entradaTs = r.salidaTs = tsDeFechaHora(fecha, "12:00"); r.sinReloj = true; r.cantidad = cantidad; delete r.extraMin; }
    if (festivo) r.festivo = true; else delete r.festivo;
    if (txt.trim()) r.nota = txt.trim().slice(0, 200); else delete r.nota;
    const ok = await onGuardar(r, turno && turno.id);
    setGuardando(false);
    if (!ok) setFallo("No se pudo guardar. Revisa la conexión e inténtalo de nuevo.");
  };
  const borrar = async () => {
    setGuardando(true);
    const ok = await onBorrar(turno.id);
    setGuardando(false);
    if (!ok) setFallo("No se pudo borrar. Inténtalo de nuevo.");
  };

  return createPortal(
    <Hoja onCerrar={onCerrar} ancho={460} gap={12} label={turno ? "Corregir turno" : "Agregar turno"} z={320}>
      {({ cerrar }) => (
        <>
          <div className="ms-hoja-titulo grande">{turno ? "Corregir turno" : "Agregar turno"}</div>
          <div className="ms-hoja-sub detalle"><b>{persona.nombre}</b>{turno ? ` · ${fechaCorta(diaDe(turno.entradaTs))}` : ""}</div>

          <div>
            <div style={etiqueta}>DÍA EN QUE ENTRÓ</div>
            <CampoFecha value={fecha} onChange={setFecha} max={aClave(new Date())} ariaLabel="Día del turno" />
          </div>
          {porDia && (
            <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, fontSize: 14 }}>
              <input type="checkbox" checked={!sinReloj} onChange={(e) => setSinReloj(!e.target.checked)} style={{ width: 20, height: 20 }} /> Usar reloj de entrada y salida
            </label>
          )}
          {sinReloj ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>Turnos</span>
              <div style={styles.stepper}>
                <button style={styles.stepBtn} disabled={cantidad <= 0.5} aria-label="Medio turno menos" onClick={() => setCantidad(cantidad - 0.5)}><Minus size={14} /></button>
                <span style={{ ...styles.stepVal, minWidth: 90 }}>{cantidad === 0.5 ? "Medio" : `${String(cantidad).replace(".", ",")} ${cantidad === 1 ? "turno" : "turnos"}`}</span>
                <button style={{ ...styles.stepBtn, ...styles.stepBtnPlus }} disabled={cantidad >= 3} aria-label="Medio turno más" onClick={() => setCantidad(cantidad + 0.5)}><Plus size={14} /></button>
              </div>
            </div>
          ) : (<>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div><div style={etiqueta}>ENTRADA</div><CampoHora value={entrada} onChange={setEntrada} placeholder="Hora" ariaLabel="Hora de entrada" titulo="Hora de entrada" /></div>
            <div><div style={etiqueta}>SALIDA</div><CampoHora value={salida} onChange={setSalida} placeholder="Sigue trabajando" ariaLabel="Hora de salida" titulo="Hora de salida" /></div>
          </div>
          {trabajados > 0 && <div style={nota}>Trabajó <b>{minutosLegible(trabajados)}</b>{cruzaDia ? " (la salida es de madrugada, ya del día siguiente)" : ""}.</div>}
          {sigueTrabajando && <div style={nota}>Sin hora de salida el turno queda abierto: la persona sigue trabajando.</div>}
          </>)}

          <div>
            <div style={etiqueta}>TIPO DE TURNO</div>
            <Segmentado className="seg--neutro" ariaLabel="Tipo de turno" radio={9} style={{ display: "flex", background: "var(--c-ede7d8-b)", borderRadius: 12, padding: 3, gap: 2 }}>
              {TIPOS_TURNO.map((t) => (
                <button key={t.v} role="tab" aria-selected={tipo === t.v} onClick={() => setTipo(t.v)} style={{ flex: 1, padding: "9px 6px", border: "none", borderRadius: 9, background: "transparent", color: "var(--c-5c5648-t)", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{t.label}</button>
              ))}
            </Segmentado>
          </div>

          {!sinReloj && hayExtra && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: "var(--c-242019-t)" }}>De esas horas, extra</span>
              <span style={{ fontSize: 12, color: "var(--c-8a8272-t)" }}>Normales: {minutosLegible(trabajados - extraEfectivo)}</span>
            </div>
            <div style={styles.stepper}>
              <button style={styles.stepBtn} aria-label="15 minutos extra menos" onClick={() => setExtraMin(Math.max(0, extraEfectivo - 15))}><Minus size={14} /></button>
              <span style={{ ...styles.stepVal, minWidth: 64 }}>{minutosLegible(extraEfectivo)}</span>
              <button style={{ ...styles.stepBtn, ...styles.stepBtnPlus }} disabled={extraEfectivo >= trabajados} aria-label="15 minutos extra más" onClick={() => setExtraMin(Math.min(trabajados, extraEfectivo + 15))}><Plus size={14} /></button>
            </div>
          </div>
          )}

          <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, cursor: "pointer", fontSize: 14, color: "var(--c-242019-t)" }}>
            <input type="checkbox" checked={festivo} onChange={(e) => setFestivo(e.target.checked)} style={{ width: 20, height: 20 }} />
            <span><b>Día festivo</b><span style={{ display: "block", fontSize: 12, color: "var(--c-8a8272-t)" }}>Se paga como domingo.</span></span>
          </label>

          <div>
            <div style={etiqueta}>NOTA (OPCIONAL)</div>
            <input style={{ ...styles.searchInput, width: "100%", boxSizing: "border-box" }} maxLength={200} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Ej.: cubrió a Luis, se fue por calamidad…" aria-label="Nota del turno" />
          </div>

          {(entrada || sinReloj) && problema && <div style={{ ...nota, color: "var(--c-c1442d-t)", fontWeight: 600 }}>{problema}</div>}
          {fallo && <div style={{ ...nota, color: "var(--c-c1442d-t)", fontWeight: 600 }}>{fallo}</div>}

          <BotonAsync cargando="Guardando…" style={{ ...styles.sendBtn, opacity: problema || guardando ? 0.4 : 1 }} disabled={!!problema || guardando} onClick={guardar}>Guardar turno</BotonAsync>
          {turno && !confirmaBorrar && <button style={{ ...styles.cancelEditBtn, color: "var(--c-c1442d-t)" }} onClick={() => setConfirmaBorrar(true)}><Trash2 size={14} /> Borrar este turno</button>}
          {turno && confirmaBorrar && (
            <>
              <div style={{ ...nota, fontWeight: 600, color: "var(--c-242019-t)" }}>¿Borrar este turno de {persona.nombre}? Sus horas dejan de contarse.</div>
              <BotonAsync cargando="Borrando…" style={{ ...styles.sendBtn, background: "var(--danger-solid)", boxShadow: "none", opacity: guardando ? 0.5 : 1 }} disabled={guardando} onClick={borrar}>Sí, borrar</BotonAsync>
              <button style={styles.cancelEditBtn} onClick={() => setConfirmaBorrar(false)}>No, dejarlo</button>
            </>
          )}
          <button style={styles.cancelEditBtn} onClick={cerrar}>Cancelar</button>
        </>
      )}
    </Hoja>,
    document.body
  );
}
