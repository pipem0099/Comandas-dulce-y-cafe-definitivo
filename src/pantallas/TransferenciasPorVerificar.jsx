import { useEffect, useState } from "react";
import { Check, Clock } from "lucide-react";
import { BotonAsync } from "../componentes/BotonAsync.jsx";
import { InfoTip } from "../componentes/InfoTip.jsx";
import { subscribeCollection, saveRecord, estaConectado } from "../firebase.js";
import { money } from "../logica.js";
import { mesaNombre, timeLabel } from "../utilidades.js";
import { avisar } from "../avisos.jsx";

/* Transferencias que aún nadie confirmó en el banco. Verificar no cambia el pago: deja constancia aparte. */
export function TransferenciasPorVerificar({ transferencias, mesas, usuario }) {
  const [hechas, setHechas] = useState(null);
  const [confirmando, setConfirmando] = useState(null);
  const [ahora, setAhora] = useState(Date.now());

  useEffect(() => subscribeCollection("finanzas/verificaciones", setHechas), []);
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 60000); return () => clearInterval(t); }, []);

  if (!hechas) return null;
  const listas = new Set(hechas.map((v) => v.id));
  const pendientes = transferencias.filter((t) => !listas.has(String(t.id)));
  if (!pendientes.length) return null;

  const verificar = async (t) => {
    if (confirmando !== t.id) return setConfirmando(t.id); // segundo toque: un registro no se puede deshacer
    if (!estaConectado()) return avisar({ texto: "Sin conexión", tipo: "error" });
    const id = String(t.id);
    if (!(await saveRecord("finanzas/verificaciones", id, { id, ts: Date.now(), uid: usuario.uid, por: usuario.nombre, monto: t.monto, pagoTs: t.ts }))) avisar({ texto: "No se pudo verificar", tipo: "error" });
    setConfirmando(null);
  };

  return (
    <section className="despliega" style={s.panel} aria-label="Transferencias por verificar">
      <div style={s.cabeza}>
        <span style={s.titulo}>Por verificar · {pendientes.length}</span>
        <b style={s.total}>{money(pendientes.reduce((a, t) => a + t.monto, 0))}</b>
        <InfoTip titulo="Verificar transferencias">Confirma en la app del banco que el dinero llegó y toca dos veces. Después de 20 minutos sin verificar se marca en ámbar.</InfoTip>
      </div>
      {pendientes.map((t) => (
        <div key={t.id} style={s.fila}>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b style={s.monto}>{money(t.monto)}</b>
            <span style={{ ...s.meta, ...(ahora - t.ts > 1200000 ? { color: "#c58b1b" } : {}) }}>
              {ahora - t.ts > 1200000 && <Clock size={12} />} {mesaNombre(mesas, t.mesa)} · {timeLabel(t.ts)}{t.referencia ? ` · ${t.referencia}` : ""}
            </span>
          </span>
          <BotonAsync style={{ ...s.boton, ...(confirmando === t.id ? s.confirmar : {}) }} onClick={() => verificar(t)}>
            <Check size={15} /> {confirmando === t.id ? "Confirmar" : "Llegó"}
          </BotonAsync>
        </div>
      ))}
    </section>
  );
}

const s = {
  panel: { padding: "14px 18px 4px", marginBottom: 14, borderRadius: 20, background: "var(--c-fffdf8-b)", border: "1px solid var(--c-e4dfce-o)", color: "var(--c-242019-t)" },
  cabeza: { display: "flex", alignItems: "center", gap: 8 },
  titulo: { flex: 1, fontSize: 14, fontWeight: 600, color: "var(--c-5c5648-t)" },
  total: { fontVariantNumeric: "tabular-nums" },
  fila: { display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderTop: "1px solid var(--c-e4dfce-o)" },
  monto: { display: "block", fontSize: 16, fontVariantNumeric: "tabular-nums" },
  meta: { display: "block", fontSize: 12, color: "var(--btn2-mute)", overflowWrap: "anywhere" },
  boton: { display: "inline-flex", alignItems: "center", gap: 6, minHeight: 44, padding: "0 16px", borderRadius: 999, border: "1px solid var(--btn2-line)", background: "var(--btn2-bg)", color: "inherit", fontWeight: 600, cursor: "pointer", transition: "background .25s ease, color .25s ease" },
  confirmar: { background: "var(--chip-on-bg)", color: "var(--chip-on-fg)", border: "1px solid transparent" },
};
