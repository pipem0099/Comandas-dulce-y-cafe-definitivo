import React from "react";
import { Check, ChefHat, Send } from "lucide-react";
import { Hoja } from "../../componentes/Hoja.jsx";
import { money } from "../../logica.js";

/* Comanda en limpio, tipo ticket, ANTES de mandarla a cocina: qué se pide, con qué notas, a dónde va y cuánto suma.
   Solo muestra lo que ya está en el borrador; para cambiar cantidades se vuelve a la lista (un toque en «Seguir pidiendo»). */
export function HojaComanda({ titulo, destino, lineas, nota, onNota, total, editando, enviando, onEnviar, onCerrar }) {
  const unidades = lineas.reduce((a, l) => a + l.qty, 0);
  return (
    <Hoja onCerrar={onCerrar} label="Comanda" ancho={520} padding="0" gap={0}>
      {({ cerrar }) => (
        <div className="cm-hoja">
          <div className="cm-cab">
            <span className="cm-icono"><ChefHat size={18} /></span>
            <div style={{ minWidth: 0 }}>
              <div className="cm-titulo">{editando ? "Cambios del pedido" : "Comanda"} · {titulo}</div>
              {destino && <div className="cm-sub">Va a {destino}</div>}
            </div>
          </div>

          <div className="cm-ticket">
            {lineas.map((l) => (
              <div key={l.key} className="cm-linea">
                <span className="cm-qty">{l.qty}×</span>
                <span className="cm-nombre">
                  {l.nombre}
                  {l.mods ? <span className="cm-mods">{l.mods}</span> : null}
                  {l.nota ? <span className="cm-nota-linea">↳ {l.nota}</span> : null}
                </span>
                <span className="cm-precio">{money(l.precio * l.qty)}</span>
              </div>
            ))}
            <div className="cm-total"><span>{unidades} {unidades === 1 ? "unidad" : "unidades"}</span><b>{money(total)}</b></div>
          </div>

          <label className="cm-campo">
            <span className="cm-et">Nota general para cocina</span>
            <input value={nota} onChange={(e) => onNota(e.target.value)} placeholder="Opcional: «todo para llevar», «sin prisa»…" enterKeyHint="done" />
          </label>

          <div className="cm-pie">
            <button className="tr-cancelar" onClick={() => cerrar()}>Seguir pidiendo</button>
            <button className="tr-confirmar" disabled={enviando} onClick={() => { cerrar(); onEnviar(); }}>
              {editando ? <Check size={18} /> : <Send size={18} />} {editando ? "Guardar cambios" : "Enviar a cocina"}
            </button>
          </div>
        </div>
      )}
    </Hoja>
  );
}
