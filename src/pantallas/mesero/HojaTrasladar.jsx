import React, { useRef, useState } from "react";
import { ArrowRight, Check, Layers, User } from "lucide-react";
import { Hoja } from "../../componentes/Hoja.jsx";
import { money } from "../../logica.js";
import { vibrar } from "../../theme.js";

/* Trasladar una cuenta a otra mesa: se ve QUÉ se mueve (origen), A DÓNDE va (destino elegido) y se confirma con un solo botón.
   No mueve nada por sí sola: al confirmar llama a `onConfirmar(idMesaDestino)`, que es la misma función de traslado de siempre. */
export function HojaTrasladar({ origen, pisos = [], pisoActual, onPiso, libres, ocupadas = 0, onConfirmar, onCerrar }) {
  const [elegida, setElegida] = useState(null);   // { id, nombre }
  const [fase, setFase] = useState("elegir");     // elegir | ok
  const enCurso = useRef(false);
  const destino = elegida && libres.find((m) => m.id === elegida.id) ? elegida : null;

  const confirmar = () => {
    if (!destino || enCurso.current) return;
    enCurso.current = true;
    vibrar(30);
    setFase("ok");
    // un instante para que se vea el ✓ y luego se hace el traslado real
    setTimeout(async () => { try { await onConfirmar(destino.id); } finally { enCurso.current = false; } }, 700);
  };

  return (
    <Hoja onCerrar={onCerrar} label="Trasladar mesa" ancho={520} padding="0" gap={0}>
      {({ cerrar }) => (
        <div className="tr-hoja">
          <div className="tr-cab">
            <div className="tr-titulo">Trasladar mesa</div>
            <div className="tr-sub">La cuenta, sus pedidos y lo que ya está en cocina se mueven juntos.</div>
          </div>

          <div className={"tr-ruta" + (fase === "ok" ? " tr-ruta--ok" : "")}>
            <div className="tr-nodo tr-nodo--origen">
              <span className="tr-et">Sale de</span>
              <span className="tr-nombre">{origen.nombre}</span>
              <span className="tr-dato">{origen.productos} {origen.productos === 1 ? "producto" : "productos"} · <b>{money(origen.total)}</b></span>
              {origen.mesero && <span className="tr-dato"><User size={11} /> {origen.mesero}</span>}
            </div>
            <div className="tr-flecha" aria-hidden="true">{fase === "ok" ? <Check size={20} /> : <ArrowRight size={20} />}</div>
            <div className={"tr-nodo tr-nodo--destino" + (destino ? " tr-nodo--lleno" : "")}>
              <span className="tr-et">Va a</span>
              <span className="tr-nombre">{destino ? destino.nombre : "Elige una mesa"}</span>
              <span className="tr-dato">{destino ? "Mesa libre" : "Toca una de abajo"}</span>
            </div>
          </div>

          {pisos.length > 1 && (
            <div className="tr-pisos" role="tablist" aria-label="Piso de la mesa destino">
              <Layers size={14} aria-hidden="true" />
              {pisos.map((p) => (
                <button key={p.id} role="tab" aria-selected={pisoActual === p.id} className={"tr-piso" + (pisoActual === p.id ? " on" : "")} onClick={() => { setElegida(null); onPiso(p.id); }}>{p.nombre}</button>
              ))}
            </div>
          )}

          <div className="tr-grilla" role="listbox" aria-label="Mesas libres">
            {libres.length === 0 && <div className="tr-vacio">No hay mesas libres{pisos.length > 1 ? " en este piso" : ""}.</div>}
            {libres.map((m) => (
              <button key={m.id} role="option" aria-selected={destino && destino.id === m.id} disabled={fase === "ok"} className={"tr-mesa" + (destino && destino.id === m.id ? " on" : "")} onClick={() => { vibrar(8); setElegida({ id: m.id, nombre: m.nombre }); }}>
                {m.nombre}
              </button>
            ))}
          </div>
          {ocupadas > 0 && <div className="tr-nota">{ocupadas} {ocupadas === 1 ? "mesa ocupada no aparece" : "mesas ocupadas no aparecen"}. Para juntar con una ocupada usa «Juntar cuentas».</div>}

          <div className="tr-pie">
            <button className="tr-cancelar" onClick={() => cerrar()} disabled={fase === "ok"}>Cancelar</button>
            <button className={"tr-confirmar" + (fase === "ok" ? " ok" : "")} disabled={!destino || fase === "ok"} onClick={confirmar}>
              {fase === "ok" ? <><span className="btn-giro" /> Trasladando…</> : destino ? `Trasladar a ${destino.nombre}` : "Elige la mesa destino"}
            </button>
          </div>
        </div>
      )}
    </Hoja>
  );
}
