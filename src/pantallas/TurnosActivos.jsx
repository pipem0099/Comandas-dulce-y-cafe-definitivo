import { useEffect, useState } from "react";
import { subscribeShared, updateRecord } from "../firebase.js";
import { aplanar, estadoTurno, salidaDesdeHora, validarTurno } from "../horasTrabajo.js";
import { parcheSalida } from "../turnos.js";
import { CampoHora } from "../componentes/Campos.jsx";
import { styles } from "../estilos.js";
import { timeLabel } from "../utilidades.js";

/* Turnos de personal aún abiertos al cerrar la caja (solo el administrador los ve: las reglas lo exigen). */
export function useTurnosActivos(activo) {
  const [horas, setHoras] = useState(null);
  const [tarifas, setTarifas] = useState(null);
  const [salidas, setSalidas] = useState({}); // id → "HH:MM" editada
  useEffect(() => {
    if (!activo) return undefined;
    const a = subscribeShared("horasTrabajo", {}, setHoras), b = subscribeShared("tarifasPersonal", {}, setTarifas);
    return () => { if (a) a(); if (b) b(); };
  }, [activo]);
  const lista = aplanar(horas).filter((r) => estadoTurno(r, Date.now()) === "abierto");
  const salidaDe = (r) => (salidas[r.id] ? salidaDesdeHora(r.entradaTs, salidas[r.id]) : Date.now());
  const problema = (r) => validarTurno({ entradaTs: r.entradaTs, salidaTs: salidaDe(r) }, []);
  const finalizar = async () => {
    if (lista.some(problema)) return false;
    for (const r of lista) {
      if (!(await updateRecord(`horasTrabajo/${r.uid}`, r.id, parcheSalida(r, (tarifas || {})[r.uid], salidaDe(r))))) return false;
    }
    return true;
  };
  return { lista, salidas, setSalidas, problema, finalizar, listo: !activo || (horas !== null && tarifas !== null) };
}

export function AvisoTurnosActivos({ activos }) {
  const [editando, setEditando] = useState(null);
  const { lista, salidas, setSalidas, problema } = activos;
  if (!lista.length) return null;
  return (
    <div style={{ ...styles.warnBanner, marginBottom: 0, flexDirection: "column", alignItems: "stretch", gap: 8 }}>
      <b>{lista.length === 1 ? "1 persona sigue en turno" : `${lista.length} personas siguen en turno`}</b>
      {lista.map((r) => (
        <div key={r.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span>{r.nombre} · desde las {timeLabel(r.entradaTs)}</span>
            <button type="button" className="toque44" style={{ ...styles.cancelEditBtn, width: "auto" }} onClick={() => setEditando(editando === r.id ? null : r.id)}>Editar hora</button>
          </div>
          {(editando === r.id || salidas[r.id]) && <CampoHora value={salidas[r.id] || ""} onChange={(v) => setSalidas((x) => ({ ...x, [r.id]: v }))} placeholder="Hora actual" ariaLabel={`Salida de ${r.nombre}`} titulo="Hora de salida" />}
          {problema(r) && <span style={{ color: "var(--c-c1442d-t)" }}>{problema(r)}</span>}
        </div>
      ))}
    </div>
  );
}
