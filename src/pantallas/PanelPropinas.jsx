import React, { useEffect, useMemo, useRef, useState } from "react";
import { BotonAsync } from "../componentes/BotonAsync.jsx";
import { Wallet, ChevronDown, Undo2 } from "lucide-react";
import { Hoja } from "../componentes/Hoja.jsx";
import { Despliegue } from "../componentes/Comunes.jsx";
import { CampoFecha } from "../componentes/Campos.jsx";
import { subscribeShared, subscribeCollection, guardarReparto, anularRepartoPropinas, getCollectionAll } from "../firebase.js";
import { salidaPropinas, reversoDe, saldos } from "../finanzas/libro.js";
import { clasificarPropinas, desglosePorTurno, dividirPropina, armarReparto } from "../propinas.js";
import { money, uid } from "../logica.js";
import { dateTimeLabel, dayLabel } from "../utilidades.js";
import { dayKey } from "../dinero.js";
import { fechaCorta } from "../fechas.js";
import { styles } from "../estilos.js";
import { InfoTip } from "../componentes/InfoTip.jsx";
import { avisar } from "../avisos.jsx";

/* Reparto de propinas (solo administradores). Lo ya repartido queda con candado y NUNCA se vuelve a sumar;
   al repartir un rango (semana, mes, fechas propias) solo entra lo pendiente de turnos CERRADOS. */
const pill = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 38, padding: "0 14px", borderRadius: 999, border: "1px solid var(--btn2-line)", background: "var(--btn2-bg)", color: "var(--btn2-fg)", fontSize: 13.5, fontWeight: 600, cursor: "pointer" };
const pillOn = { ...pill, background: "var(--accent)", color: "var(--accent-fg, #fff)", border: "1px solid transparent" };
// Selección (pestañas, modos): tinte suave; el color pleno del acento queda solo para la acción principal.
const pillSel = { ...pill, background: "var(--chip-on-bg)", color: "var(--chip-on-fg)", border: "1px solid var(--chip-on-line)" };
const dm = (ts) => new Date(ts).toLocaleDateString("es-CO", { day: "numeric", month: "short" }).replace(".", "");
const horaC = (ts) => new Date(ts).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
// Cómo se pinta cada día en el calendario de «Fechas propias»: verde = todo repartido, rojo = queda por repartir, neutro = sin propinas.
const LEYENDA_DIAS = [{ tono: "ok", texto: "Todo repartido" }, { tono: "alerta", texto: "Por repartir" }, { tono: "neutro", texto: "Sin propinas" }];
const diasTxt = (n) => `${n} ${n === 1 ? "día" : "días"}`;
const nota = { fontSize: 13, color: "var(--c-5c5648-t)", lineHeight: 1.45 };
const verde = "var(--c-5b7553-t)", ambar = "var(--c-b98a2e-t)", gris = "var(--c-8a8272-t)", rojo = "var(--c-c1442d-t)";
const diaCorto = (clave) => dayLabel(new Date(`${clave}T12:00:00`).getTime());
const nuevoId = () => `r${uid()}`;

function HojaReparto({ pendientes, total, equipo, etiqueta, desde, hasta, usuarioActual, onListo, onCerrar, turnos }) {
  const [origen, setOrigen] = useState("aparte"); // de dónde sale el efectivo (se elige Caja o Caja Fuerte para que quede anotado)
  const abiertos = (turnos || []).filter((t) => t.estado === "abierto");
  const [modo, setModo] = useState("varios");
  const [elegidos, setElegidos] = useState([]);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState("");
  const gente = useMemo(() => (equipo || []).filter((p) => p.activo).sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "")), [equipo]);
  const quienes = gente.filter((p) => elegidos.includes(p.uid));
  const lineas = modo === "uno" ? dividirPropina(total, quienes.slice(0, 1)) : dividirPropina(total, quienes);
  const alternar = (uid) => setElegidos((prev) => (modo === "uno" ? (prev.includes(uid) ? [] : [uid]) : prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));
  const cambiarModo = (m) => { setModo(m); setElegidos((prev) => (m === "uno" ? prev.slice(0, 1) : prev)); };

  const confirmar = async (cerrar) => {
    if (trabajando || lineas.length === 0) return;
    setTrabajando(true); setError("");
    const repartoId = nuevoId();
    const arm = armarReparto({ pendientes, destinatarios: quienes, modo, repartoId, ahora: Date.now(), usuario: usuarioActual, desde, hasta, periodo: etiqueta });
    let extra = {};
    if (arm && origen === "boveda") {
      const libro = await getCollectionAll("finanzas/libro");
      if (saldos(libro).boveda < total) { setTrabajando(false); return setError("No alcanza lo guardado en la Caja Fuerte. Elige otro origen."); }
      const a = salidaPropinas({ repartoId, monto: total, usuario: usuarioActual });
      extra = { [`finanzas/libro/${a.id}`]: a }; arm.reparto.origen = { tipo: "boveda" };
    } else if (arm && origen !== "aparte") {
      const movId = `prop-${repartoId}`;
      extra = { [`turnos/${origen}/movimientos/${movId}`]: { id: movId, ts: Date.now(), tipo: "salida", categoria: "Propinas al equipo", monto: total, nota: "Reparto de propinas", por: usuarioActual.nombre } };
      arm.reparto.origen = { tipo: "caja", turnoId: origen, movId };
    }
    const r = arm ? await guardarReparto({ repartoId, ...arm, extra }) : { ok: false, motivo: "vacio" };
    setTrabajando(false);
    if (r.ok) { onListo && onListo(); cerrar(); }
    else setError(r.motivo === "sin-conexion" ? "Sin conexión: el reparto necesita internet para quedar guardado. Inténtalo cuando vuelva." : "No se pudo guardar. Puede que otro administrador ya haya repartido alguna de estas propinas: cierra esta ventana, revisa y vuelve a intentar.");
  };

  return (
    <Hoja onCerrar={onCerrar} ancho={520} gap={12} label="Repartir propinas" z={300} centro>
      {({ cerrar }) => (
        <>
          <div>
            <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 700, color: "var(--c-242019-t)" }}>Repartir {money(total)}</div>
            <div style={nota}>{etiqueta} · {pendientes.length} {pendientes.length === 1 ? "cuenta" : "cuentas"} de turnos ya cerrados. Se entrega en efectivo, sin importar cómo pagó el cliente.</div>
          </div>
          <div style={{ display: "flex", gap: 8 }} role="radiogroup" aria-label="Cómo repartir">
            <button type="button" role="radio" aria-checked={modo === "uno"} style={{ ...(modo === "uno" ? pillSel : pill), flex: 1 }} onClick={() => cambiarModo("uno")}>Una persona</button>
            <button type="button" role="radio" aria-checked={modo === "varios"} style={{ ...(modo === "varios" ? pillSel : pill), flex: 1 }} onClick={() => cambiarModo("varios")}>Varias (partes iguales)</button>
          </div>
          <div style={{ ...nota, fontWeight: 600 }}>{modo === "uno" ? "¿Quién se la lleva?" : "¿Entre quiénes se divide?"}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: "38vh", overflowY: "auto" }}>
            {gente.length === 0 && <div style={nota}>No hay personas activas en el equipo.</div>}
            {gente.map((p) => {
              const on = elegidos.includes(p.uid); const l = lineas.find((x) => x.uid === p.uid);
              return (
                <button key={p.uid} type="button" role={modo === "uno" ? "radio" : "checkbox"} aria-checked={on} onClick={() => alternar(p.uid)}
                  style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 46, padding: "0 12px", borderRadius: 12, border: on ? "1.5px solid var(--accent)" : "1px solid var(--btn2-line)", background: "var(--btn2-bg)", color: "var(--btn2-fg)", font: "inherit", cursor: "pointer", textAlign: "left" }}>
                  <span style={{ width: 20, height: 20, borderRadius: modo === "uno" ? 10 : 6, border: on ? "none" : "1.5px solid var(--btn2-line)", background: on ? "var(--accent)" : "transparent", color: "var(--accent-fg, #fff)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, flexShrink: 0 }}>{on ? "✓" : ""}</span>
                  <span style={{ flex: 1, fontWeight: 600 }}>{p.nombre}</span>
                  {l && <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{money(l.monto)}</span>}
                </button>
              );
            })}
          </div>
          <div role="radiogroup" aria-label="De dónde sale el efectivo" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[["boveda", "Caja Fuerte"], ...abiertos.map((t) => [t.id, t.cajaNombre || "Caja"]), ["aparte", "No registrar"]].map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={origen === k} style={{ ...(origen === k ? pillSel : pill), flex: 1 }} onClick={() => { setOrigen(k); setError(""); }}>{l}</button>
            ))}
          </div>
          {error && <div role="alert" style={{ fontSize: 13, color: rojo }}>{error}</div>}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" style={{ ...pill, flex: 1, minHeight: 46 }} onClick={cerrar} disabled={trabajando}>Cancelar</button>
            <BotonAsync cargando="Guardando…" type="button" data-atajo="confirmar" disabled={lineas.length === 0 || trabajando} onClick={() => confirmar(cerrar)}
              style={{ ...pillOn, flex: 2, minHeight: 46, opacity: lineas.length === 0 || trabajando ? 0.45 : 1 }}>
              {trabajando ? "Guardando…" : lineas.length === 0 ? "Elige a quién" : `Repartir ${money(total)}${lineas.length > 1 ? ` entre ${lineas.length}` : ""}`}
            </BotonAsync>
          </div>
          <div style={{ ...nota, fontSize: 12.5 }}>Queda guardado con tu nombre y la fecha. Cada persona verá lo suyo en «Mis propinas». Si te equivocas, puedes anular el reparto y esas propinas vuelven a quedar pendientes.</div>
        </>
      )}
    </Hoja>
  );
}

/* Vista previa de un día del calendario (mantener presionado / doble clic en un día verde o rojo). */
const sumaM = (l) => l.reduce((s, x) => s + x.monto, 0);
const filaP = { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: "5px 0", fontSize: 14 };
function FilaP({ t, v, color, fuerte }) {
  return <div style={filaP}><span style={{ color: gris }}>{t}</span><span style={{ color: color || "var(--c-242019-t)", fontWeight: fuerte ? 800 : 600, fontVariantNumeric: "tabular-nums" }}>{v}</span></div>;
}
function RepartosDelDia({ d, repartoPorId }) {
  const ids = Array.from(new Set(d.repartido.map((i) => i.repartoId)));
  return ids.map((id) => {
    const r = repartoPorId[id]; const delDia = sumaM(d.repartido.filter((i) => i.repartoId === id));
    return (
      <div key={id} style={{ marginTop: 10, padding: "10px 12px", borderRadius: 14, border: "1px solid var(--btn2-line)", background: "var(--btn2-bg)" }}>
        {!r ? <div style={nota}>No se encontró el detalle de este reparto ({money(delDia)} de este día).</div> : (
          <>
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>Repartido el {dateTimeLabel(r.ts)}</div>
            {r.nombre && <div style={{ ...nota, fontSize: 12.5 }}>por {r.nombre}</div>}
            <div style={{ marginTop: 6 }}>{(r.lineas || []).map((l, i) => <FilaP key={l.uid || i} t={l.nombre || "—"} v={money(l.monto)} color={verde} />)}</div>
            {r.total > delDia + 0.5 && <div style={{ ...nota, fontSize: 12, marginTop: 4 }}>Este reparto incluyó también otros días (total {money(r.total)}; de este día, {money(delDia)}).</div>}
          </>
        )}
      </div>
    );
  });
}
function TarjetaDiaPropinas({ k, marca, d, repartoPorId, turnos }) {
  const pend = sumaM(d.pendiente), rep = sumaM(d.repartido), curso = sumaM(d.enCurso), recaudado = pend + rep + curso;
  const ok = marca === "ok", color = ok ? verde : rojo;
  const porTurnoDia = desglosePorTurno(d.pendiente, turnos);
  const hora = (ts) => new Date(ts).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
  return (
    <div>
      <div style={{ ...styles.catLabel, marginBottom: 2 }}>{diaCorto(k)}</div>
      <div style={{ display: "inline-flex", alignItems: "center", gap: 7, fontFamily: "var(--font-display)", fontSize: 21, fontWeight: 700, color }}>
        <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: "50%", background: color }} />{ok ? "Todo repartido" : "Por repartir"}
      </div>
      <div style={{ marginTop: 8 }}>
        <FilaP t={ok ? "Total recaudado" : "Total recaudado hasta ahora"} v={money(recaudado)} fuerte />
        {ok ? <FilaP t="Total repartido" v={money(rep)} color={verde} fuerte /> : (
          <>
            <FilaP t="Falta por repartir" v={money(pend)} color={rojo} fuerte />
            {rep > 0 && <FilaP t="Ya abonado" v={money(rep)} color={verde} />}
          </>
        )}
        {curso > 0 && <FilaP t="En un turno abierto" v={money(curso)} color={ambar} />}
      </div>
      {!ok && porTurnoDia.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div style={styles.catLabel}>Falta por liquidar</div>
          {porTurnoDia.map((f) => (
            <div key={f.turnoId || "sin"} style={{ marginBottom: 8 }}>
              <div style={{ ...nota, fontWeight: 700 }}>Turno {hora(f.ts)}{f.cierreTs ? ` – ${hora(f.cierreTs)}` : ""}</div>
              {f.meseros.map((m) => <FilaP key={m.nombre} t={`${m.nombre} · ${m.cuentas} ${m.cuentas === 1 ? "cuenta" : "cuentas"}`} v={money(m.pendiente)} color={rojo} />)}
            </div>
          ))}
        </div>
      )}
      {rep > 0 && (
        <div style={{ marginTop: 10 }}>
          <div style={styles.catLabel}>{ok ? "Reparto" : "Reparto parcial"}</div>
          <RepartosDelDia d={d} repartoPorId={repartoPorId} />
        </div>
      )}
      {curso > 0 && <div style={{ ...nota, marginTop: 8 }}>Lo de un turno abierto se podrá repartir cuando ese turno cierre.</div>}
    </div>
  );
}

export function PanelPropinas({ cuentasRango, cuentasTodas, turnos, equipo, usuarioActual, desde, hasta, etiquetaRango, historialListo, cargarHistorialCompleto, onResumen }) {
  const [candados, setCandados] = useState({});
  const [repartos, setRepartos] = useState([]);
  const [propio, setPropio] = useState(false);              // fechas propias en vez del período del reporte
  const hoy = new Date(); const aISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const [fDesde, setFDesde] = useState(aISO(new Date(hoy.getFullYear(), hoy.getMonth(), 1)));
  const [fHasta, setFHasta] = useState(aISO(hoy));
  const [reparto, setReparto] = useState(false);
  const [detalle, setDetalle] = useState(false);
  const [anular, setAnular] = useState(null);
  const setMensaje = (t) => avisar({ texto: t, tipo: "ok", duracion: 5000 });
  const refRepartos = useRef(null);
  const [recienRepartido, setRecienRepartido] = useState(false);   // justo después de repartir: ofrece ir al reparto hecho

  // Al repartir o anular, el aviso queda a la vista (si no, pasaba abajo del panel y no se notaba que se guardó).
  useEffect(() => subscribeShared("propinasPagadas", {}, setCandados), []);
  useEffect(() => subscribeCollection("repartosPropinas", setRepartos), []);
  useEffect(() => { if (propio && cargarHistorialCompleto) cargarHistorialCompleto(); }, [propio]); // eslint-disable-line react-hooks/exhaustive-deps

  const d0 = propio ? new Date(`${fDesde}T00:00:00`).getTime() : desde;
  const h0 = propio ? new Date(`${fHasta}T00:00:00`).getTime() + 86400000 : hasta;
  const etiqueta = propio ? `Del ${diaCorto(fDesde)} al ${diaCorto(fHasta)}` : etiquetaRango;
  const base = propio ? cuentasTodas : cuentasRango;
  const datos = useMemo(() => clasificarPropinas({ cuentas: base, turnos, candados, desde: d0, hasta: h0 }), [base, turnos, candados, d0, h0]);
  const porTurno = useMemo(() => desglosePorTurno([...datos.pendientes, ...datos.repartidas], turnos), [datos, turnos]);
  const turnosPend = useMemo(() => desglosePorTurno(datos.pendientes, turnos), [datos, turnos]);
  const rangoPend = useMemo(() => { if (!datos.pendientes.length) return ""; const ts = datos.pendientes.map((x) => x.ts); const a = dm(Math.min(...ts)), b = dm(Math.max(...ts)); return a === b ? a : `${a} al ${b}`; }, [datos]);
  const repartoPorId = useMemo(() => Object.fromEntries(repartos.map((r) => [r.id || "", r])), [repartos]);
  const idsEnRango = useMemo(() => Array.from(new Set(datos.repartidas.map((x) => x.repartoId))), [datos]);
  const repartosRango = repartos.filter((r) => idsEnRango.includes(r.id) && !r.anulado).sort((a, b) => b.ts - a.ts);
  const total = datos.totalPendiente + datos.totalRepartido + datos.totalEnCurso;
  // Estado de cada día (con TODO el historial cargado, no solo el rango elegido) para colorear el calendario.
  const { marcasDias, detalleDias, leyendaDias } = useMemo(() => {
    if (!propio) return { marcasDias: {}, detalleDias: {}, leyendaDias: LEYENDA_DIAS };
    const todo = clasificarPropinas({ cuentas: cuentasTodas, turnos, candados, desde: 0, hasta: Infinity });
    const m = {}, det = {};
    todo.porDia.forEach((d) => { if (d.pendiente > 0) m[d.dia] = "alerta"; else if (d.repartido > 0) m[d.dia] = "ok"; });
    const dia = (ts) => { const k = dayKey(ts); return (det[k] = det[k] || { pendiente: [], repartido: [], enCurso: [] }); };
    todo.pendientes.forEach((i) => dia(i.ts).pendiente.push(i));
    todo.repartidas.forEach((i) => dia(i.ts).repartido.push(i));
    todo.enCurso.forEach((i) => dia(i.ts).enCurso.push(i));
    // La leyenda del calendario dice cuántos días hay de cada color y cuánto suman, para ver el panorama sin recorrer los meses.
    const verdes = todo.porDia.filter((d) => m[d.dia] === "ok"), rojos = todo.porDia.filter((d) => m[d.dia] === "alerta");
    const leyenda = [
      { tono: "ok", texto: verdes.length ? `Todo repartido · ${diasTxt(verdes.length)}` : "Todo repartido" },
      { tono: "alerta", texto: rojos.length ? `Por repartir · ${diasTxt(rojos.length)} · ${money(rojos.reduce((t, d) => t + d.pendiente, 0))}` : "Por repartir" },
      LEYENDA_DIAS[2],
    ];
    return { marcasDias: m, detalleDias: det, leyendaDias: leyenda };
  }, [propio, cuentasTodas, turnos, candados]);
  // Solo los días verdes y rojos tienen vista previa; un día neutro devuelve null y no abre nada.
  const vistaPrevia = (k) => (marcasDias[k] && detalleDias[k] ? <TarjetaDiaPropinas k={k} marca={marcasDias[k]} d={detalleDias[k]} repartoPorId={repartoPorId} turnos={turnos} /> : null);
  useEffect(() => { onResumen && onResumen({ etiqueta, datos, repartos: repartosRango, porTurno }); }); // eslint-disable-line react-hooks/exhaustive-deps

  const confirmarAnular = async () => {
    const r = anular; if (!r) return;
    const extra = {};
    const o = r.origen || {};
    if (o.tipo === "boveda") {
      const a = reversoDe({ id: `prop-${r.id}`, tipo: "propinas", monto: r.total, desde: "boveda" }, { usuario: usuarioActual, nota: "Reparto anulado" });
      extra[`finanzas/libro/${a.id}`] = a;
    }
    const sigueAbierto = o.tipo === "caja" && (turnos || []).some((t) => t.id === o.turnoId && t.estado === "abierto");
    if (sigueAbierto) { const m = `turnos/${o.turnoId}/movimientos/${o.movId}`; extra[`${m}/anulado`] = true; extra[`${m}/anuladoPor`] = usuarioActual.nombre; extra[`${m}/anuladoTs`] = Date.now(); }
    const res = await anularRepartoPropinas({ repartoId: r.id, reparto: r, quien: usuarioActual.nombre, extra });
    if (res.ok && o.tipo === "caja" && !sigueAbierto) avisar({ texto: "Ese turno ya cerró", detalle: "Registra como ingreso el dinero que vuelva a la caja." });
    setRecienRepartido(false);
    res.ok ? setMensaje("Reparto anulado") : avisar({ texto: res.motivo === "sin-conexion" ? "Sin conexión: no se pudo anular" : "No se pudo anular el reparto", tipo: "error" });
    setAnular(null);
  };

  return (
    <>
      <div style={{ ...styles.catLabel, display: "flex", alignItems: "center", gap: 4 }}>
        <span>PROPINAS · {(propio ? `${fechaCorta(fDesde)} – ${fechaCorta(fHasta)}` : etiqueta).toUpperCase()}</span>
        <InfoTip titulo="Cómo funcionan las propinas">
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div>Solo se reparten las propinas de turnos ya cerrados. Lo repartido queda guardado con tu nombre y la fecha, y cada persona lo ve en «Mis propinas».</div>
            <div>Si te equivocas, puedes anular el reparto: esas propinas vuelven a quedar pendientes.</div>
            <div>Si no ves propinas, prueba con «Fechas propias» para mirar otro rango.</div>
          </div>
        </InfoTip>
      </div>
      <div style={{ ...styles.turnoBox, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" aria-pressed={!propio} style={!propio ? pillSel : pill} onClick={() => setPropio(false)}>Período del reporte</button>
          <button type="button" aria-pressed={propio} style={propio ? pillSel : pill} onClick={() => setPropio(true)}>Fechas propias</button>
          {propio && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, width: "100%" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ ...nota, fontWeight: 700, marginBottom: 4, letterSpacing: ".04em" }}>DESDE</div>
                <CampoFecha value={fDesde} max={fHasta} onChange={(k) => k && setFDesde(k)} ariaLabel="Desde" titulo="Desde" marcas={marcasDias} leyenda={leyendaDias} vistaPrevia={vistaPrevia} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ ...nota, fontWeight: 700, marginBottom: 4, letterSpacing: ".04em" }}>HASTA</div>
                <CampoFecha value={fHasta} min={fDesde} onChange={(k) => k && setFHasta(k)} ariaLabel="Hasta" titulo="Hasta" marcas={marcasDias} leyenda={leyendaDias} vistaPrevia={vistaPrevia} />
              </div>
            </div>
          )}
        </div>
        {propio && !historialListo && <div style={nota}>Cargando el historial para tener todas las fechas…</div>}

        {total === 0 ? (
          <div style={{ ...nota, color: gris }}>Sin propinas en este período.</div>
        ) : (
          <>
            <div className="ios-grupo">
              <div className="ios-fila"><Linea2 nombre="Por repartir ahora" detalle={datos.pendientes.length ? `De ${turnosPend.length} ${turnosPend.length === 1 ? "turno cerrado" : "turnos cerrados"} · ${rangoPend}` : "—"} valor={money(datos.totalPendiente)} color={datos.totalPendiente > 0 ? ambar : gris} fuerte /></div>
              <div className="ios-fila"><Linea2 nombre="Ya repartido" detalle={repartosRango.length ? `${repartosRango.length} ${repartosRango.length === 1 ? "reparto" : "repartos"}` : "—"} valor={money(datos.totalRepartido)} color={verde} /></div>
              {datos.totalEnCurso > 0 && <div className="ios-fila"><Linea2 nombre="En turno abierto" detalle="se reparte cuando cierre el turno" valor={money(datos.totalEnCurso)} color={gris} /></div>}
              <button type="button" className="ios-fila ios-fila--boton" onClick={() => setDetalle((v) => !v)} aria-expanded={detalle}>
                <span style={{ flex: 1, fontWeight: 600 }}>Ver por día y por turno</span>
                <ChevronDown size={16} style={{ color: gris, transition: "transform .3s cubic-bezier(.32,.72,0,1)", transform: detalle ? "rotate(180deg)" : "none" }} />
              </button>
            </div>
            {datos.totalPendiente > 0 && (
              <div className="ios-grupo" aria-label="Qué se va a repartir">
                <div style={{ padding: "10px 14px 4px", fontSize: 12, fontWeight: 700, color: gris, letterSpacing: ".04em" }}>LO QUE SE VA A REPARTIR</div>
                {turnosPend.slice(0, 4).map((t) => (
                  <div key={t.turnoId || "sin"} className="ios-fila" style={{ minHeight: 40 }}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ fontWeight: 600 }}>Turno del {dm(t.ts)}</span>
                      <span style={{ display: "block", fontSize: 12.5, color: gris }}>{horaC(t.ts)}{t.cierreTs ? ` – ${horaC(t.cierreTs)}` : ""} · {t.meseros.map((m) => m.nombre).join(", ")}</span>
                    </span>
                    <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(t.meseros.reduce((a, m) => a + m.pendiente, 0))}</span>
                  </div>
                ))}
                {turnosPend.length > 4 && <div className="ios-fila" style={{ minHeight: 40, color: gris }}>y {turnosPend.length - 4} {turnosPend.length - 4 === 1 ? "turno más" : "turnos más"} (míralos en «Ver por día y por turno»)</div>}
                <div style={{ padding: 10 }}>
                  <button type="button" style={{ ...pillOn, minHeight: 48, width: "100%" }} onClick={() => setReparto(true)}><Wallet size={16} /> Repartir {money(datos.totalPendiente)}</button>
                </div>
              </div>
            )}
          </>
        )}
        {recienRepartido && repartosRango.length > 0 && (
          <button type="button" style={{ ...pill, alignSelf: "flex-start", minHeight: 40 }}
            onClick={() => { const el = refRepartos.current; if (el && el.scrollIntoView) el.scrollIntoView({ block: "start", behavior: "smooth" }); }}>Ver el reparto hecho</button>
        )}

        <Despliegue abierto={detalle}>
          <div style={{ display: "flex", flexDirection: "column", gap: 14, paddingTop: 4 }}>
            <div>
              <div style={{ ...nota, fontWeight: 700, marginBottom: 4 }}>Por día</div>
              {datos.porDia.map((d) => (
                <div key={d.dia} style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", padding: "6px 0", borderTop: "1px solid var(--c-ede7d8-o)", fontSize: 13.5 }}>
                  <span style={{ fontWeight: 600, minWidth: 130 }}>{diaCorto(d.dia)}</span>
                  {d.repartido > 0 && <span style={{ color: verde }}>Repartido {money(d.repartido)}{d.repartos.length ? ` · ${d.repartos.map((id) => (repartoPorId[id] ? dateTimeLabel(repartoPorId[id].ts) : "")).filter(Boolean).join(", ")}` : ""}</span>}
                  {d.pendiente > 0 && <span style={{ color: ambar, fontWeight: 600 }}>Pendiente {money(d.pendiente)}</span>}
                  {d.enCurso > 0 && <span style={{ color: gris }}>Turno abierto {money(d.enCurso)}</span>}
                </div>
              ))}
            </div>
            <div>
              <div style={{ ...nota, fontWeight: 700, marginBottom: 4 }}>Por turno y mesero <span style={{ fontWeight: 400 }}>(quién abrió las cuentas)</span></div>
              {porTurno.map((t) => (
                <div key={t.turnoId || "en-curso"} style={{ padding: "6px 0", borderTop: "1px solid var(--c-ede7d8-o)" }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{t.turnoId ? `Turno del ${dateTimeLabel(t.ts)}` : "Turno abierto"}</div>
                  {t.meseros.map((m) => (
                    <div key={m.nombre} style={{ display: "flex", gap: 8, fontSize: 13, padding: "2px 0 2px 10px" }}>
                      <span style={{ flex: 1 }}>{m.nombre} <span style={{ color: gris }}>· {m.cuentas} {m.cuentas === 1 ? "cuenta" : "cuentas"}</span></span>
                      {m.repartido > 0 && <span style={{ color: verde }}>Repartido {money(m.repartido)}</span>}
                      {m.pendiente > 0 && <span style={{ color: ambar, fontWeight: 600 }}>Pendiente {money(m.pendiente)}</span>}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </Despliegue>

        {repartosRango.length > 0 && (
          <div ref={refRepartos}>
            <div style={{ ...nota, fontWeight: 700, margin: "4px 2px 6px" }}>Repartos hechos en este período</div>
            <div className="ios-grupo">
              {repartosRango.map((r) => (
                <div key={r.id} className="ios-fila" style={{ alignItems: "flex-start", padding: "10px 8px 10px 14px" }}>
                  <div style={{ flex: 1, minWidth: 0, fontSize: 13.5, lineHeight: 1.4 }}>
                    <div><b style={{ fontVariantNumeric: "tabular-nums" }}>{money(r.total)}</b> · {dateTimeLabel(r.ts)}</div>
                    <div style={{ color: gris, fontSize: 12.5 }}>Lo entregó {r.nombre || "—"}</div>
                    <div style={{ color: "var(--c-5c5648-t)" }}>{(r.lineas || []).map((l) => `${l.nombre} ${money(l.monto)}`).join(" · ")}</div>
                  </div>
                  <button type="button" className="ios-quitar" onClick={() => setAnular(r)}>Anular</button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {reparto && <HojaReparto turnos={turnos} pendientes={datos.pendientes} total={datos.totalPendiente} equipo={equipo} etiqueta={etiqueta} desde={d0} hasta={h0} usuarioActual={usuarioActual} onListo={() => { setMensaje(`Reparto de ${money(datos.totalPendiente)} guardado`); setRecienRepartido(true); }} onCerrar={() => setReparto(false)} />}
      {anular && (
        <Hoja onCerrar={() => setAnular(null)} ancho={420} gap={12} label="Anular reparto" z={320} centro>
          {({ cerrar }) => (
            <>
              <div style={{ fontFamily: "var(--font-display)", fontSize: 21, fontWeight: 700 }}>¿Anular este reparto de {money(anular.total)}?</div>
              <div style={nota}>Esas propinas vuelven a quedar pendientes y a cada persona se le marca como anulado. Úsalo solo si te equivocaste.</div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" style={{ ...pill, flex: 1, minHeight: 46 }} onClick={cerrar}>No, dejarlo</button>
                <BotonAsync cargando="Guardando…" type="button" style={{ ...pill, flex: 1, minHeight: 46, background: rojo, color: "#fff", border: "none" }} onClick={() => { cerrar(); return confirmarAnular(); }}>Sí, anular</BotonAsync>
              </div>
            </>
          )}
        </Hoja>
      )}
    </>
  );
}

function Linea2({ nombre, detalle, valor, color, fuerte }) {
  return (
    <>
      <span style={{ flex: 1, minWidth: 0 }}><span style={{ fontWeight: fuerte ? 700 : 600, fontSize: 14.5 }}>{nombre}</span><span style={{ display: "block", fontSize: 12.5, color: gris }}>{detalle}</span></span>
      <span style={{ fontWeight: 700, fontSize: fuerte ? 18 : 15.5, color, fontVariantNumeric: "tabular-nums" }}>{valor}</span>
    </>
  );
}
function Linea({ nombre, detalle, valor, color, fuerte }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 10, padding: "7px 0", borderTop: "1px solid var(--c-ede7d8-o)" }}>
      <span style={{ flex: 1, minWidth: 0 }}><span style={{ fontWeight: fuerte ? 700 : 600, fontSize: 14.5 }}>{nombre}</span><span style={{ display: "block", fontSize: 12.5, color: gris }}>{detalle}</span></span>
      <span style={{ fontWeight: 700, fontSize: fuerte ? 18 : 15.5, color, fontVariantNumeric: "tabular-nums" }}>{valor}</span>
    </div>
  );
}
