import React, { useState } from "react";
import { BotonAsync } from "../../componentes/BotonAsync.jsx";
import { createPortal } from "react-dom";
import { Hoja } from "../../componentes/Hoja.jsx";
import { Segmentado } from "../../componentes/Comunes.jsx";
import { InfoTip } from "../../componentes/InfoTip.jsx";
import { CampoPesos } from "../../extras.jsx";
import { styles } from "../../estilos.js";
import { CAMPOS_TARIFA } from "../../nomina.js";
import { ChevronDown } from "lucide-react";

/* Lo que se le paga a UNA persona (solo lo ve el administrador). Se puede pagar por hora o por día; los valores vacíos usan el normal. */
const nota = { fontSize: 13, color: "var(--c-5c5648-t)", lineHeight: 1.45 };
const etiqueta = { fontSize: 12, fontWeight: 700, color: "var(--c-8a8272-t)", marginBottom: 4 };
const entrada = { width: "100%", boxSizing: "border-box", padding: "12px 14px", minHeight: 44, borderRadius: 12, border: "1px solid var(--c-e4dfce-o)", background: "var(--c-fffdf8-b)", color: "var(--c-242019-t)", fontSize: 16, fontFamily: "inherit" };
const FORMAS = [{ v: "hora", label: "Por hora" }, { v: "dia", label: "Por día" }];

export function HojaTarifas({ persona, tarifa, onGuardar, onCerrar }) {
  const t0 = tarifa || {};
  const [modo, setModo] = useState(t0.modo === "dia" ? "dia" : "hora");
  const [v, setV] = useState(() => Object.fromEntries(CAMPOS_TARIFA.map((k) => [k, t0[k] ? String(t0[k]) : ""])));
  const [guardando, setGuardando] = useState(false);
  const [horasTurno, setHorasTurno] = useState(String(t0.turnoHoras || 8));
  const [avisar, setAvisar] = useState(t0.avisarExtra !== false);
  const [fallo, setFallo] = useState("");
  const poner = (k) => (valor) => setV((x) => ({ ...x, [k]: valor }));
  const principal = Number(modo === "dia" ? v.dia : v.hora) || 0;

  const guardar = async () => {
    if (!principal || guardando) return;
    setGuardando(true); setFallo("");
    const t = { modo };
    const ajenos = modo === "dia" ? ["hora", "horaDominical"] : ["dia", "diaDominical"]; // lo de la otra forma de pago no se guarda
    CAMPOS_TARIFA.filter((k) => !ajenos.includes(k)).forEach((k) => { const n = Number(v[k]) || 0; if (n > 0) t[k] = n; });
    t.turnoHoras = Math.min(24, Math.max(1, Number(horasTurno.replace(",", ".")) || 8));
    t.avisarExtra = avisar;
    t.turnoDesde = t0.turnoDesde || Date.now();
    if (avisar && typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission();
    const ok = await onGuardar(t);
    setGuardando(false);
    if (!ok) setFallo(navigator.onLine ? "Firebase rechazó el guardado: publica las reglas nuevas (database.rules.json)." : "Sin conexión. Inténtalo de nuevo.");
  };
  const [recargos, setRecargos] = useState(() => ["horaExtra", "horaExtraDominical", "horaDominical", "diaDominical"].some((k) => t0[k] > 0));
  const conSimbolo = (hijo) => (
    <div style={{ position: "relative" }}>
      <span aria-hidden="true" style={{ position: "absolute", left: 14, top: 0, bottom: 0, display: "flex", alignItems: "center", fontSize: 16, color: "var(--c-8a8272-t)", pointerEvents: "none" }}>$</span>
      {hijo}
    </div>
  );
  const campo = (k, titulo, placeholder) => (
    <div>
      <div style={etiqueta}>{titulo}</div>
      {conSimbolo(<CampoPesos value={v[k]} onChange={poner(k)} placeholder={placeholder} style={{ ...entrada, paddingLeft: 30 }} />)}
    </div>
  );
  const claveDomingo = modo === "dia" ? "diaDominical" : "horaDominical";

  return createPortal(
    <Hoja onCerrar={onCerrar} ancho={460} gap={12} label="Tarifas de pago" z={320}>
      {({ cerrar }) => (
        <>
          <div className="ms-hoja-titulo grande" style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span>¿Cuánto le pagas?</span>
            <InfoTip titulo="Cómo se paga">
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div>Lo que dejes vacío en «Recargos y horas extra» se paga así: el domingo o festivo, con el valor normal; la hora extra por hora, con el valor de la hora; la hora extra por día, <b>no se paga</b>.</div>
                <div>La hora extra en domingo o festivo, si queda vacía, usa el valor de domingo o el de la hora extra. Los domingos cuentan solos; un festivo se marca en el turno.</div>
                <div>La app no calcula recargos de ley: cada valor lo pones tú.</div>
              </div>
            </InfoTip>
          </div>
          <div className="ms-hoja-sub detalle"><b>{persona.nombre}</b> · solo lo ves tú</div>
          <Segmentado className="seg--neutro" ariaLabel="Forma de pago" radio={9} style={{ display: "flex", background: "var(--c-ede7d8-b)", borderRadius: 12, padding: 3, gap: 2 }}>
            {FORMAS.map((f) => (
              <button key={f.v} role="tab" aria-selected={modo === f.v} onClick={() => setModo(f.v)} style={{ flex: 1, padding: "9px 6px", minHeight: 44, border: "none", borderRadius: 9, background: "transparent", color: "var(--c-5c5648-t)", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{f.label}</button>
            ))}
          </Segmentado>
          {campo(modo === "dia" ? "dia" : "hora", modo === "dia" ? "Valor del turno (un día)" : "Valor de la hora", modo === "dia" ? "Ej.: 60.000" : "Ej.: 7.000")}
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12 }}>
            <div>
              <div style={etiqueta}>Duración estándar del turno (horas)</div>
              <input inputMode="decimal" value={horasTurno} onChange={(e) => setHorasTurno(e.target.value)} aria-label="Duración estándar del turno en horas" style={entrada} />
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, fontSize: 14, cursor: "pointer" }}>
              <input type="checkbox" role="switch" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} style={{ width: 20, height: 20 }} />
              <span>Notificar al cumplir turno (inicio de horas extra)</span>
            </label>
          </div>
          <button type="button" aria-expanded={recargos} onClick={() => setRecargos((x) => !x)} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", minHeight: 48, padding: "0 14px", borderRadius: 12, border: "1px solid var(--c-e4dfce-o)", background: "var(--c-fffdf8-b)", color: "var(--c-242019-t)", fontSize: 14.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
            Recargos y horas extra (opcional)
            <ChevronDown size={18} style={{ color: "var(--c-8a8272-t)", transition: "transform .3s cubic-bezier(.32,.72,0,1)", transform: recargos ? "rotate(180deg)" : "none" }} />
          </button>
          {recargos && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {campo(claveDomingo, "Valor en domingo o festivo", "Igual al valor normal")}
              {campo("horaExtra", "Valor de hora extra", modo === "dia" ? "No se paga hora extra" : "Igual al valor de la hora")}
              {campo("horaExtraDominical", "Hora extra en domingo o festivo", modo === "dia" ? "No se paga hora extra" : "Igual a la hora extra")}
            </div>
          )}
          {fallo && <div style={{ ...nota, color: "var(--c-c1442d-t)", fontWeight: 600 }}>{fallo}</div>}
          <BotonAsync cargando="Guardando…" style={{ ...styles.sendBtn, opacity: !principal || guardando ? 0.4 : 1 }} disabled={!principal || guardando} onClick={guardar}>Guardar tarifas</BotonAsync>
          <button style={styles.cancelEditBtn} onClick={cerrar}>Cancelar</button>
        </>
      )}
    </Hoja>,
    document.body
  );
}
