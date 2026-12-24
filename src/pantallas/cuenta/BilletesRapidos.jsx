import React, { useState } from "react";
import { Pencil, Check, X, Plus } from "lucide-react";
import { money } from "../../logica.js";
import { vibrar } from "../../theme.js";
import { CampoPesos } from "../../extras.jsx";

const CLAVE = "comandas_billetes";
const POR_DEFECTO = [100000, 50000, 20000, 10000, 5000, 2000, 1000];

function leer() {
  try {
    const l = JSON.parse(localStorage.getItem(CLAVE) || "null");
    if (Array.isArray(l) && l.length > 0) { const v = l.map(Number).filter((n) => n > 0 && n <= 10000000); if (v.length) return v; }
  } catch (e) { /* se usan los de siempre */ }
  return POR_DEFECTO;
}
const ordenar = (l) => [...new Set(l)].sort((a, b) => b - a);

/* Atajos para «con cuánto paga»: «Exacto» y billetes. Cada toque SUMA (50.000 + 20.000 = 70.000); «Borrar» vuelve a cero.
   Los valores se editan con el lápiz (solo si se pasa `editable`; en caja no se muestra para evitar toques por error).
   Solo escriben en el campo «recibido»: el cobro no cambia. */
export function BilletesRapidos({ monto, recibido, onRecibido, editable = false }) {
  const [valores, setValores] = useState(leer);
  const [editando, setEditando] = useState(false);
  const [nuevo, setNuevo] = useState("");
  const actual = Math.round(parseFloat(recibido) || 0);

  const persistir = (v) => { setValores(v); try { localStorage.setItem(CLAVE, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };
  // el botón no se queda con el foco: así «Enter» confirma el cobro y no vuelve a sumar el billete
  const tocar = (e, fn) => { fn(); if (e && e.currentTarget) e.currentTarget.blur(); };
  const agregar = () => {
    const n = Math.round(Number(nuevo));
    if (n > 0 && n <= 10000000) persistir(ordenar([...valores, n]));
    setNuevo("");
  };

  if (editando) {
    return (
      <div className="bill-edit">
        <span className="bill-et">Toca ✕ para quitar un valor o agrega uno nuevo</span>
        <div className="bill-fila">
          {valores.map((n) => (
            <button key={n} type="button" className="bill-chip" aria-label={`Quitar ${money(n)}`} onClick={() => { if (valores.length > 1) persistir(valores.filter((x) => x !== n)); }}>{money(n)} <X size={13} /></button>
          ))}
        </div>
        <div className="bill-fila" style={{ alignItems: "center", flexWrap: "nowrap" }}>
          <div style={{ flex: 1, minWidth: 0 }}><CampoPesos value={nuevo} onChange={setNuevo} placeholder="Nuevo valor, ej. 100.000" style={{ width: "100%", boxSizing: "border-box", padding: "12px 14px", fontSize: 16, borderRadius: 12, border: "1px solid var(--c-e4dfce-o)", background: "var(--c-fffdf8-b)", color: "var(--c-242019-t)" }} /></div>
          <button type="button" className="bill-chip" onClick={agregar} disabled={!nuevo}><Plus size={14} /> Agregar</button>
        </div>
        <div className="bill-fila">
          <button type="button" className="bill-chip" onClick={() => persistir(POR_DEFECTO)}>Restablecer</button>
          <button type="button" className="bill-chip bill-chip--ok" onClick={() => setEditando(false)}><Check size={14} /> Listo</button>
        </div>
      </div>
    );
  }
  return (
    <div className="bill-fila" role="group" aria-label="Con cuánto paga">
      <button type="button" className="bill-chip bill-chip--exacto" onClick={(e) => tocar(e, () => { vibrar(8); onRecibido(String(Math.round(monto))); })}>Exacto</button>
      {valores.map((n) => (
        <button key={n} type="button" className="bill-chip" onClick={(e) => tocar(e, () => { vibrar(8); onRecibido(String(actual + n)); })}>{money(n)}</button>
      ))}
      {actual > 0 && <button type="button" className="bill-chip" onClick={(e) => tocar(e, () => onRecibido(""))} aria-label="Borrar lo recibido"><X size={14} /> Borrar</button>}
      {editable && <button type="button" className="bill-chip bill-chip--lapiz" onClick={() => setEditando(true)} aria-label="Editar los valores de los atajos" title="Editar valores"><Pencil size={14} /></button>}
    </div>
  );
}
