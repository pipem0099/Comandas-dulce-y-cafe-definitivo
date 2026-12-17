import React, { useState } from "react";
import { BotonAsync } from "../../componentes/BotonAsync.jsx";
import { createPortal } from "react-dom";
import { Hoja } from "../../componentes/Hoja.jsx";
import { Segmentado } from "../../componentes/Comunes.jsx";
import { InfoTip } from "../../componentes/InfoTip.jsx";
import { CampoPesos } from "../../extras.jsx";
import { styles } from "../../estilos.js";
import { CAMPOS_TARIFA } from "../../nomina.js";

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
    CAMPOS_TARIFA.forEach((k) => { const n = Number(v[k]) || 0; if (n > 0) t[k] = n; });
    t.turnoHoras = Math.min(24, Math.max(1, Number(horasTurno.replace(",", ".")) || 8));
    t.avisarExtra = avisar;
    t.turnoDesde = t0.turnoDesde || Date.now();
    if (avisar && typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission();
    const ok = await onGuardar(t);
    setGuardando(false);
    if (!ok) setFallo(navigator.onLine ? "Firebase rechazó el guardado: publica las reglas nuevas (database.rules.json)." : "Sin conexión. Inténtalo de nuevo.");
  };
  const campo = (k, titulo) => (
    <div>
      <div style={etiqueta}>{titulo}</div>
      <CampoPesos value={v[k]} onChange={poner(k)} placeholder={modo === "dia" && k.startsWith("horaExtra") && !v.hora ? "Sin pago extra" : "Igual al normal"} style={entrada} />
    </div>
  );

  return createPortal(
    <Hoja onCerrar={onCerrar} ancho={460} gap={12} label="Tarifas de pago" z={320}>
      {({ cerrar }) => (
        <>
          <div className="ms-hoja-titulo grande">¿Cuánto le pagas?</div>
          <div className="ms-hoja-sub detalle"><b>{persona.nombre}</b> · solo lo ves tú</div>
          <Segmentado className="seg--neutro" ariaLabel="Forma de pago" radio={9} style={{ display: "flex", background: "var(--c-ede7d8-b)", borderRadius: 12, padding: 3, gap: 2 }}>
            {FORMAS.map((f) => (
              <button key={f.v} role="tab" aria-selected={modo === f.v} onClick={() => setModo(f.v)} style={{ flex: 1, padding: "9px 6px", border: "none", borderRadius: 9, background: "transparent", color: "var(--c-5c5648-t)", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{f.label}</button>
            ))}
          </Segmentado>
          {modo === "hora" ? (
            <>
              <div>
                <div style={etiqueta}>VALOR DE LA HORA</div>
                <CampoPesos value={v.hora} onChange={poner("hora")} placeholder="Ej.: 7.000" style={entrada} />
              </div>
              {campo("horaExtra", "HORA EXTRA")}
              {campo("horaDominical", "HORA EN DOMINGO O FESTIVO")}
              {campo("horaExtraDominical", "HORA EXTRA EN DOMINGO O FESTIVO")}
            </>
          ) : (
            <>
              <div>
                <div style={etiqueta}>VALOR DEL DÍA (UN TURNO)</div>
                <CampoPesos value={v.dia} onChange={poner("dia")} placeholder="Ej.: 60.000" style={entrada} />
              </div>
              {campo("diaDominical", "DÍA EN DOMINGO O FESTIVO")}
              {campo("horaExtra", "HORA EXTRA (si se queda más)")}
              {campo("horaExtraDominical", "HORA EXTRA EN DOMINGO O FESTIVO")}
            </>
          )}
          <div>
            <div style={etiqueta}>Duración estándar del turno (horas)</div>
            <input inputMode="decimal" value={horasTurno} onChange={(e) => setHorasTurno(e.target.value)} aria-label="Duración estándar del turno en horas" style={entrada} />
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, fontSize: 14, cursor: "pointer" }}>
            <input type="checkbox" role="switch" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} style={{ width: 20, height: 20 }} />
            <span>Notificar al cumplir turno (inicio de horas extra)</span>
          </label>
          <div style={{ ...nota, fontSize: 12, display: "flex", alignItems: "center", gap: 4 }}>Vacío = valor normal.
            <InfoTip titulo="Cómo se paga">Los domingos cuentan solos; un festivo se marca en el turno. La app no calcula recargos de ley: cada valor lo pones tú.</InfoTip>
          </div>
          {fallo && <div style={{ ...nota, color: "var(--c-c1442d-t)", fontWeight: 600 }}>{fallo}</div>}
          <BotonAsync cargando="Guardando…" style={{ ...styles.sendBtn, opacity: !principal || guardando ? 0.4 : 1 }} disabled={!principal || guardando} onClick={guardar}>Guardar tarifas</BotonAsync>
          <button style={styles.cancelEditBtn} onClick={cerrar}>Cancelar</button>
        </>
      )}
    </Hoja>,
    document.body
  );
}
