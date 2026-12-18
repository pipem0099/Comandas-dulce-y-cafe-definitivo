import React, { useEffect, useMemo, useState } from "react";
import { BotonAsync } from "../componentes/BotonAsync.jsx";
import { ChevronLeft, ChevronRight, Download, LogIn, LogOut, Plus, Printer, Trash2 } from "lucide-react";
import { Hoja } from "../componentes/Hoja.jsx";
import { avisar } from "../avisos.jsx";
import { InfoTip } from "../componentes/InfoTip.jsx";
import { imprimir } from "../impresion.jsx";
import { HojaPlanilla } from "./hojasLiquidacion.jsx";
import { CabeceraAdmin } from "../componentes/CabeceraAdmin.jsx";
import { Chevron, Segmentado } from "../componentes/Comunes.jsx";
import { HojaTurno } from "./horas/HojaTurno.jsx";
import { HojaTarifas } from "./horas/HojaTarifas.jsx";
import { nominaPorPersona, totalNomina, claveDePeriodo, esDominical, sinTarifa } from "../nomina.js";
import { money } from "../logica.js";
import { subscribeShared, saveRecord, updateRecord, deleteRecord } from "../firebase.js";
import { useAhora } from "../useAhora.js";
import { uid as nuevoId } from "../logica.js";
import { timeLabel } from "../utilidades.js";
import { MESES, fechaCorta } from "../fechas.js";
import { styles } from "../estilos.js";
import { conExtra, parcheSalida, estandarHoras, estandarMin, reloj } from "../turnos.js";
import { aplanar, csvHoras, diaDe, duracionMin, enPeriodo, estadoTurno, minutosLegible, nuevaEntrada, rangoPeriodo, resumenPorPersona, turnoAbiertoDe } from "../horasTrabajo.js";

/* Horas del equipo (administrador): quién está trabajando ahora, las horas de cada persona por mes o quincena,
   y corregir/agregar turnos (olvidos, horas extra, reemplazos). Cada persona marca su entrada y salida desde «Mis horas». */
const nota = { fontSize: 13, color: "var(--c-5c5648-t)", lineHeight: 1.45 };
const caja = { border: "1px solid var(--c-ede7d8-o)", borderRadius: 14, padding: "12px 14px" };
const etiqueta = { fontSize: 12, fontWeight: 700, color: "var(--c-8a8272-t)" };
const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const PERIODOS = [{ v: "mes", label: "Mes" }, { v: "q1", label: "1.ª quincena" }, { v: "q2", label: "2.ª quincena" }];
const btnChico = { display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 12px", minHeight: 40, borderRadius: 10, border: "1px solid var(--btn2-line)", background: "var(--btn2-bg)", color: "var(--btn2-fg)", fontSize: 13, fontWeight: 600, cursor: "pointer" };

function descargar(texto, nombre) {
  const url = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function HorasEquipo({ equipo = [], usuarioActual, onClose }) {
  const hoy = new Date();
  const [arbol, setArbol] = useState(null);
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState(hoy.getMonth());
  const [tipoPeriodo, setTipoPeriodo] = useState("mes");
  const [abierta, setAbierta] = useState(null);       // persona desplegada
  const [editando, setEditando] = useState(null);     // { persona, turno|null }
  const setAviso = (t) => avisar({ texto: t, tipo: /No se pudo/.test(t) ? "error" : "ok", duracion: 4000 });
  const [corto, setCorto] = useState(null);          // salida de un turno de menos de 15 min: pide confirmar
  const [porBorrar, setPorBorrar] = useState(null);   // { persona, turno } a eliminar
  const [tarifas, setTarifas] = useState(null);       // { uid: tarifa } (solo el administrador las ve)
  const [pagos, setPagos] = useState({});             // { uid: { período: { monto, ts, por } } }
  const [editandoTarifa, setEditandoTarifa] = useState(null);
  const ahora = useAhora(30000);

  useEffect(() => subscribeShared("horasTrabajo", {}, setArbol), []);
  useEffect(() => subscribeShared("tarifasPersonal", {}, setTarifas), []);
  useEffect(() => subscribeShared("pagosPersonal", {}, setPagos), []);

  const todos = useMemo(() => aplanar(arbol).map((r) => conExtra(r, (tarifas || {})[r.uid], Date.now())), [arbol, tarifas]);
  const { desde, hasta } = rangoPeriodo(anio, mes, tipoPeriodo);
  const delPeriodo = useMemo(() => enPeriodo(todos, desde, hasta), [todos, desde, hasta]);
  const resumen = useMemo(() => resumenPorPersona(delPeriodo, ahora), [delPeriodo, ahora]);
  const nomina = useMemo(() => nominaPorPersona(delPeriodo, tarifas || {}, ahora), [delPeriodo, tarifas, ahora]);
  const totalPagar = totalNomina(nomina);
  const clavePeriodo = claveDePeriodo(anio, mes, tipoPeriodo);
  const totalMin = resumen.reduce((s, p) => s + p.min, 0);
  const totalExtra = resumen.reduce((s, p) => s + p.extraMin, 0);

  // Personas: el equipo activo (aunque no tenga turnos) + quien tenga turnos en el período.
  const personas = useMemo(() => {
    const mapa = new Map();
    (equipo || []).filter((p) => p && p.activo).forEach((p) => mapa.set(p.uid, { uid: p.uid, nombre: p.nombre }));
    todos.forEach((r) => { if (!mapa.has(r.uid) && delPeriodo.some((x) => x.uid === r.uid)) mapa.set(r.uid, { uid: r.uid, nombre: r.nombre || "Sin nombre" }); });
    return [...mapa.values()]
      .map((p) => ({ ...p, ...(resumen.find((x) => x.uid === p.uid) || { min: 0, extraMin: 0, turnos: 0, dias: 0, faltaSalida: 0 }) }))
      .sort((a, b) => b.min - a.min || a.nombre.localeCompare(b.nombre, "es"));
  }, [equipo, todos, delPeriodo, resumen]);

  const trabajandoAhora = todos.filter((r) => estadoTurno(r, ahora) === "abierto").sort((a, b) => a.entradaTs - b.entradaTs);
  const sinSalida = todos.filter((r) => estadoTurno(r, ahora) === "olvido").sort((a, b) => b.entradaTs - a.entradaTs);
  const nombreDe = (r) => r.nombre || (equipo.find((p) => p.uid === r.uid) || {}).nombre || "Sin nombre";

  const mover = (d) => { const f = new Date(anio, mes + d, 1); setAnio(f.getFullYear()); setMes(f.getMonth()); };
  const quien = usuarioActual && usuarioActual.nombre;
  const guardar = async (r, id) => {
    const nuevo = { ...r, editadoPor: quien, editadoTs: Date.now() };
    if (!id) nuevo.creadoPor = quien;
    const ok = await saveRecord(`horasTrabajo/${r.uid}`, id || nuevoId(), nuevo);
    if (ok) { setEditando(null); setAviso("Turno guardado."); }
    return ok;
  };
  const borrar = async (persona, id) => {
    const ok = await deleteRecord(`horasTrabajo/${persona.uid}`, id);
    if (ok) { setEditando(null); setAviso("Turno borrado."); }
    return ok;
  };
  const marcarEntrada = async (p) => {
    const ok = await saveRecord(`horasTrabajo/${p.uid}`, nuevoId(), { ...nuevaEntrada({ usuario: p, ahora: Date.now(), creadoPor: quien }) });
    setAviso(ok ? `Entrada de ${p.nombre} marcada.` : "No se pudo marcar la entrada.");
  };
  const pedirSalida = (r) => (Math.round((Date.now() - r.entradaTs) / 60000) < 15 ? setCorto(r) : marcarSalida(r));
  const marcarSalida = async (r) => {
    const ok = await updateRecord(`horasTrabajo/${r.uid}`, r.id, parcheSalida(r, (tarifas || {})[r.uid], Date.now()));
    setAviso(ok ? `Salida de ${nombreDe(r)} marcada.` : "No se pudo marcar la salida.");
  };
  const guardarTarifa = async (persona, t) => {
    const ok = await saveRecord("tarifasPersonal", persona.uid, t);
    if (ok) { setEditandoTarifa(null); setAviso(`Tarifas de ${persona.nombre} guardadas.`); }
    return ok;
  };
  const marcarPagado = async (p, monto) => {
    const ok = await saveRecord(`pagosPersonal/${p.uid}`, clavePeriodo, { monto, ts: Date.now(), por: quien || "" });
    setAviso(ok ? `Pago de ${p.nombre} marcado (${money(monto)}).` : "No se pudo marcar el pago.");
  };
  const quitarPago = async (p) => {
    const ok = await deleteRecord(`pagosPersonal/${p.uid}`, clavePeriodo);
    setAviso(ok ? `Se quitó la marca de pago de ${p.nombre}.` : "No se pudo quitar la marca.");
  };
  const bajar = () => descargar(csvHoras(delPeriodo, ahora), `Horas ${MESES[mes]} ${anio}${tipoPeriodo === "q1" ? " primera quincena" : tipoPeriodo === "q2" ? " segunda quincena" : ""}.csv`);
  const etiquetaPeriodo = `${tipoPeriodo === "q1" ? "1.ª quincena · " : tipoPeriodo === "q2" ? "2.ª quincena · " : ""}${mayus(MESES[mes])} ${anio}`;

  const imprimirPlanilla = () => {
    const filas = resumen.filter((p) => p.turnos > 0).map((p) => {
      const n = nomina.get(p.uid); const t = (tarifas || {})[p.uid] || {};
      const tarifa = sinTarifa(t) ? "sin tarifa" : t.modo === "dia" ? `${money(t.dia || 0)}/día` : `${money(t.hora || 0)}/h`;
      const extra = n ? n.extraMin : p.extraMin;
      return { nombre: p.nombre, turnos: p.turnos, dias: p.dias, regulares: minutosLegible(Math.max(0, p.min - extra)), extra: minutosLegible(extra), tarifa, total: money(n ? n.total : 0) };
    });
    imprimir(<HojaPlanilla filas={filas} totalPagar={totalPagar} etiquetaPeriodo={etiquetaPeriodo} usuario={usuarioActual} config={null} />);
  };

  const hayPagoPend = (p) => { const n = nomina.get(p.uid); return !!n && !n.sinTarifa && n.total > 0 && !(pagos[p.uid] || {})[clavePeriodo]; };
  const nominaTotal = arbol === null || tarifas === null ? "—" : money(totalPagar);

  return (
    <>
      <CabeceraAdmin compacta titulo="Horas del equipo" onClose={onClose} />
      <div className="ancho ancho-admin hq-layout" style={{ ...styles.menuScroll, paddingBottom: 40 }}>

        <div className="hq-col">
          {/* Trabajando ahora */}
          <section className="ios-grupo" aria-label="Trabajando ahora">
            <div style={{ padding: "12px 14px 6px", ...etiqueta, display: "flex", alignItems: "center", gap: 2 }}>TRABAJANDO AHORA
              <InfoTip titulo="Cómo se marcan las horas">Cada persona marca su entrada y su salida desde su menú (<b>Mi cuenta → Mis horas</b>), a su hora: no depende de abrir ni cerrar caja. Aquí ves las horas, corriges olvidos y anotas las horas extra.</InfoTip>
            </div>
            {trabajandoAhora.length === 0 && <div className="ios-fila" style={{ color: "var(--c-8a8272-t)" }}>Nadie ha marcado entrada.</div>}
            {trabajandoAhora.map((r) => {
              const extra = duracionMin(r, ahora) - estandarMin((tarifas || {})[r.uid]);
              return (
                <div key={r.id} className="ios-fila" style={{ alignItems: "center" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>{nombreDe(r)}{r.tipo === "reemplazo" ? " · reemplazo" : ""}</div>
                    <div style={{ fontSize: 12.5, color: "var(--c-5c5648-t)" }}>Desde las {timeLabel(r.entradaTs)} · {reloj(duracionMin(r, ahora))} / {estandarHoras((tarifas || {})[r.uid])}h {extra > 0 && <span className="badge-extra">+{reloj(extra)}</span>}</div>
                  </div>
                  <BotonAsync cargando="Marcando…" className="ios-tinted" onClick={() => pedirSalida(r)}><LogOut size={14} /> Salida</BotonAsync>
                </div>
              );
            })}
            {sinSalida.length > 0 && (
              <>
                <div style={{ padding: "10px 14px 2px", ...etiqueta, color: "var(--c-b98a2e-t)", borderTop: "1px solid var(--c-e4dfce-o)" }}>FALTA MARCAR LA SALIDA</div>
                {sinSalida.map((r) => (
                  <div key={r.id} className="ios-fila" style={{ borderTop: "none" }}>
                    <div style={{ flex: 1, minWidth: 0, fontSize: 13.5 }}><b>{nombreDe(r)}</b> · entró el {fechaCorta(diaDe(r.entradaTs))} a las {timeLabel(r.entradaTs)}</div>
                    <button type="button" className="ios-tinted" onClick={() => setEditando({ persona: { uid: r.uid, nombre: nombreDe(r) }, turno: r })}>Corregir</button>
                  </div>
                ))}
              </>
            )}
          </section>

          {/* Período + nómina */}
          <section className="ios-grupo" aria-label="Período" style={{ padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
            <Segmentado className="seg--neutro" ariaLabel="Período" radio={9} style={{ display: "flex", background: "var(--c-ede7d8-b)", borderRadius: 12, padding: 3, gap: 2 }}>
              {PERIODOS.map((p) => (
                <button key={p.v} role="tab" aria-selected={tipoPeriodo === p.v} onClick={() => setTipoPeriodo(p.v)} style={{ flex: 1, padding: "9px 6px", minHeight: 44, border: "none", borderRadius: 9, background: "transparent", color: "var(--c-5c5648-t)", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{p.label}</button>
              ))}
            </Segmentado>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <button style={styles.stepBtn} aria-label="Mes anterior" onClick={() => mover(-1)}><ChevronLeft size={16} /></button>
              <span style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 700, color: "var(--c-242019-t)", textAlign: "center" }}>{etiquetaPeriodo}</span>
              <button style={styles.stepBtn} aria-label="Mes siguiente" onClick={() => mover(1)}><ChevronRight size={16} /></button>
            </div>
          </section>

          <section className="hq-nomina" aria-label="Nómina del período">
            <div style={{ ...etiqueta, display: "flex", alignItems: "center", gap: 2 }}>NÓMINA DEL PERÍODO
              <InfoTip titulo="Cómo sale la nómina">Los pesos salen de las tarifas que pones por persona (toca la persona y luego «Tarifas»). La app no calcula recargos de ley: sirve de base para liquidar. El turno cuenta en el día en que la persona entró.</InfoTip>
            </div>
            <div style={{ fontSize: 32, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>{nominaTotal}</div>
            {totalMin > 0 && <div style={{ fontSize: 13, color: "var(--c-5c5648-t)" }}>{arbol === null ? "—" : minutosLegible(totalMin)} trabajadas{totalExtra > 0 ? ` · ${minutosLegible(totalExtra)} extra` : ""}</div>}
          </section>
        </div>

        <div className="hq-col">
          {/* Equipo */}
          <section className="ios-grupo" aria-label="Equipo">
            {personas.length === 0 && <div className="ios-fila" style={{ color: "var(--c-8a8272-t)" }}>No hay personas activas en el equipo.</div>}
            {personas.map((p) => {
              const turnos = delPeriodo.filter((r) => r.uid === p.uid).sort((a, b) => b.entradaTs - a.entradaTs);
              const trabajando = turnoAbiertoDe(todos, p.uid, ahora);
              const desplegada = abierta === p.uid;
              const n = nomina.get(p.uid);
              const pago = (pagos[p.uid] || {})[clavePeriodo];
              const total = n ? n.total : 0;
              const estado = tarifas && sinTarifa(tarifas[p.uid]) && p.turnos > 0 ? { t: "Sin tarifa", c: "var(--c-b98a2e-t)" } : pago ? { t: "Pagado", c: "var(--c-5b7553-t)" } : total > 0 ? { t: "Pendiente", c: "var(--c-b98a2e-t)" } : null;
              return (
                <div key={p.uid} style={{ borderTop: "1px solid var(--c-e4dfce-o)" }} className="hq-persona">
                  <button onClick={() => setAbierta(desplegada ? null : p.uid)} aria-expanded={desplegada} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 64, padding: "10px 14px", background: "transparent", border: "none", cursor: "pointer", textAlign: "left", color: "inherit", fontFamily: "inherit" }}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 15.5, fontWeight: 600 }}>{p.nombre}{trabajando ? " · trabajando" : ""}</span>
                      <span style={{ display: "block", fontSize: 12.5, color: "var(--c-8a8272-t)" }}>{p.turnos} {p.turnos === 1 ? "turno" : "turnos"} · {minutosLegible(p.min)}{p.extraMin > 0 ? ` · ${minutosLegible(p.extraMin)} extra` : ""}</span>
                    </span>
                    <span style={{ textAlign: "right" }}>
                      {n && !n.sinTarifa && <span style={{ display: "block", fontSize: 15.5, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(total)}</span>}
                      {estado && <span style={{ display: "inline-block", marginTop: 2, fontSize: 11.5, fontWeight: 700, padding: "2px 8px", borderRadius: 999, color: estado.c, background: `color-mix(in srgb, ${estado.c} 16%, transparent)` }}>{estado.t}</span>}
                    </span>
                    <Chevron abierto={desplegada} />
                  </button>
                  {desplegada && (
                    <div style={{ padding: "0 12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
                      <div className="ios-grupo" style={{ background: "transparent" }}>
                        {turnos.length === 0 && <div className="ios-fila" style={{ color: "var(--c-8a8272-t)" }}>Sin turnos en este período.</div>}
                        {turnos.map((r) => {
                          const e = estadoTurno(r, ahora);
                          return (
                            <div key={r.id} className="ios-fila" style={{ padding: "4px 6px 4px 12px" }}>
                              <button onClick={() => setEditando({ persona: p, turno: r })} aria-label={`Corregir turno del ${fechaCorta(diaDe(r.entradaTs))}`} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 10, padding: "8px 0", background: "transparent", border: "none", cursor: "pointer", textAlign: "left", color: "inherit", fontFamily: "inherit" }}>
                                <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, lineHeight: 1.4 }}>
                                  <b>{fechaCorta(diaDe(r.entradaTs))}</b>{r.tipo === "reemplazo" ? " · reemplazo" : ""}{esDominical(r) ? (r.festivo ? " · festivo" : " · domingo") : ""}<br />
                                  <span style={{ color: "var(--c-5c5648-t)", fontSize: 12.5 }}>{r.sinReloj ? `${String(r.cantidad).replace(".", ",")} turno` : <>{timeLabel(r.entradaTs)} – {e === "cerrado" ? timeLabel(r.salidaTs) : e === "abierto" ? "sigue trabajando" : "sin salida marcada"}</>}{r.extraMin > 0 ? ` · ${minutosLegible(r.extraMin)} extra` : ""}{r.nota ? ` · ${r.nota}` : ""}</span>
                                </span>
                                <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", color: e === "olvido" ? "var(--c-b98a2e-t)" : "inherit" }}>{e === "olvido" ? "revisar" : r.sinReloj ? "" : minutosLegible(duracionMin(r, ahora))}</span>
                              </button>
                              <button type="button" className="ios-quitar" style={{ minWidth: 44, minHeight: 44 }} aria-label={`Eliminar turno del ${fechaCorta(diaDe(r.entradaTs))}`} onClick={() => setPorBorrar({ persona: p, turno: r })}><Trash2 size={16} /></button>
                            </div>
                          );
                        })}
                      </div>

                      <div className="hq-pago">
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14 }}>
                          <span>A pagar · {etiquetaPeriodo}</span>
                          <b style={{ fontVariantNumeric: "tabular-nums" }}>{tarifas && sinTarifa(tarifas[p.uid]) ? "falta la tarifa" : money(total)}</b>
                        </div>
                        {n && n.faltaSalida > 0 && <div style={{ ...nota, fontSize: 12, color: "var(--c-b98a2e-t)" }}>{n.faltaSalida} {n.faltaSalida === 1 ? "turno sin salida no suma" : "turnos sin salida no suman"} todavía.</div>}
                        {pago && (
                          <div style={{ ...nota, color: "var(--c-5b7553-t)", fontWeight: 600 }}>
                            Pagado {money(pago.monto)} el {fechaCorta(diaDe(pago.ts))}{pago.por ? ` · ${pago.por}` : ""}
                            {pago.monto !== total && <span style={{ color: "var(--c-b98a2e-t)" }}> · ahora el total es {money(total)} (diferencia {money(total - pago.monto)})</span>}
                          </div>
                        )}
                        {!pago && total > 0 && <BotonAsync cargando="Guardando…" style={{ ...styles.sendBtn, minHeight: 48 }} onClick={() => marcarPagado(p, total)}>Marcar pagado {money(total)}</BotonAsync>}
                        {pago && <BotonAsync cargando="Quitando…" className="ios-tinted" onClick={() => quitarPago(p)}>Quitar marca de pago</BotonAsync>}
                      </div>

                      <div className="hq-acciones">
                        {!trabajando && <BotonAsync cargando="Marcando…" className="ios-tinted" onClick={() => marcarEntrada(p)}><LogIn size={14} /> Marcar entrada</BotonAsync>}
                        <button type="button" className="ios-tinted" onClick={() => setEditando({ persona: p, turno: null })}><Plus size={14} /> Agregar turno</button>
                        <button type="button" className="ios-tinted" onClick={() => setEditandoTarifa(p)}>Tarifas</button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          <div className="barra-acciones">
            <button type="button" className="copiar-resumen" disabled={delPeriodo.length === 0} onClick={bajar}><Download size={14} /> Descargar para Excel</button>
            <button type="button" className="copiar-resumen" disabled={delPeriodo.length === 0} onClick={imprimirPlanilla}><Printer size={14} /> Imprimir / PDF</button>
          </div>
        </div>
      </div>

      {corto && (
        <Hoja onCerrar={() => setCorto(null)} ancho={440} gap={10} label="Turno muy corto">
          {({ cerrar }) => (
            <>
              <div className="ms-hoja-titulo grande">Turno muy corto</div>
              <div className="ms-hoja-sub detalle">Este turno duró menos de 15 min{(tarifas || {})[corto.uid] && (tarifas || {})[corto.uid].modo === "dia" ? " y se pagaría como un día completo" : ""}. ¿Lo registras igual o lo descartas?</div>
              <BotonAsync cargando="Registrando…" style={styles.sendBtn} onClick={async () => { await marcarSalida(corto); cerrar(); }}>Registrarlo igual</BotonAsync>
              <BotonAsync cargando="Descartando…" className="ios-tinted" style={{ color: "var(--c-c1442d-t)" }} onClick={async () => { await deleteRecord(`horasTrabajo/${corto.uid}`, corto.id); setAviso("Turno descartado."); cerrar(); }}>Descartar este turno</BotonAsync>
              <button type="button" style={styles.cancelEditBtn} onClick={cerrar}>Seguir en turno</button>
            </>
          )}
        </Hoja>
      )}
      {porBorrar && (
        <Hoja onCerrar={() => setPorBorrar(null)} ancho={440} gap={10} label="Eliminar turno">
          {({ cerrar }) => (
            <>
              <div className="ms-hoja-titulo grande">¿Eliminar este turno?</div>
              <div className="ms-hoja-sub detalle">{porBorrar.persona.nombre} · {fechaCorta(diaDe(porBorrar.turno.entradaTs))}. Sus horas y su pago dejan de contarse.</div>
              <BotonAsync cargando="Eliminando…" style={{ ...styles.sendBtn, background: "var(--danger-solid)", color: "var(--danger-fg, #fff)" }} onClick={async () => { await borrar(porBorrar.persona, porBorrar.turno.id); cerrar(); }}>Eliminar turno</BotonAsync>
              <button type="button" style={styles.cancelEditBtn} onClick={cerrar}>Conservarlo</button>
            </>
          )}
        </Hoja>
      )}
      {editandoTarifa && (
        <HojaTarifas persona={editandoTarifa} tarifa={(tarifas || {})[editandoTarifa.uid]} onGuardar={(t) => guardarTarifa(editandoTarifa, t)} onCerrar={() => setEditandoTarifa(null)} />
      )}
      {editando && (
        <HojaTurno
          tarifa={(tarifas || {})[editando.persona.uid]}
          persona={editando.persona}
          turno={editando.turno}
          otros={todos.filter((r) => r.uid === editando.persona.uid && (!editando.turno || r.id !== editando.turno.id))}
          onGuardar={guardar}
          onBorrar={(id) => borrar(editando.persona, id)}
          onCerrar={() => setEditando(null)}
        />
      )}
    </>
  );
}
