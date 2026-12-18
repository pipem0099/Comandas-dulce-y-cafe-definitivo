import React, { useRef, useState } from "react";
import { ArrowRightLeft, ChevronLeft, ChevronRight, Package, Users, X } from "lucide-react";
import { Hoja } from "../../componentes/Hoja.jsx";
import { vibrar } from "../../theme.js";

/* «Gestionar» una mesa: trasladar, unir o mover productos, en la misma hoja flotante de siempre.
   Paso 1: elegir la acción · Paso 2: elegir la mesa destino (la hoja cambia de contenido, no se abre otra encima).
   Tocar una mesa del paso 2 ejecuta la acción. La hoja no decide nada de negocio: el padre pasa las mesas elegibles y qué hace cada acción. */
export function HojaGestionMesa({
  nombre, inicial = null, vacia = false, puedeMover = false,
  trasladar, unir, onMover, onCerrar,
}) {
  // trasladar / unir: { sub, aviso?, mesas: [{ id, nombre, ocupada }], pisos?, pisoActual?, onPiso?, onElegir(mesa) => Promise }
  const [accion, setAccion] = useState(inicial && !vacia ? inicial : null);
  const [sentido, setSentido] = useState("adelante");
  const [ocupada, setOcupada] = useState(null);   // id de la mesa que se está procesando
  const enCurso = useRef(false);

  const ir = (a) => { vibrar(8); setSentido(a ? "adelante" : "atras"); setAccion(a); };
  const cfg = accion === "trasladar" ? trasladar : accion === "unir" ? unir : null;

  const elegir = async (m, cerrar) => {
    if (enCurso.current) return;
    enCurso.current = true; setOcupada(m.id); vibrar(20);
    try { const ok = await cfg.onElegir(m); if (ok !== false) cerrar(); } finally { enCurso.current = false; setOcupada(null); }
  };

  const Tarjeta = ({ icono, titulo, detalle, onClick, off }) => (
    <button type="button" className="gm-tarjeta" disabled={off} aria-disabled={off} onClick={onClick}>
      <span className="gm-icono">{icono}</span>
      <span className="gm-textos"><span className="gm-tit">{titulo}</span><span className="gm-det">{detalle}</span></span>
      <ChevronRight size={18} className="gm-chev" aria-hidden="true" />
    </button>
  );

  return (
    <Hoja onCerrar={onCerrar} label="Gestionar mesa" ancho={520} padding="0" gap={0}>
      {({ cerrar }) => (
        <div className="gm-hoja">
          <div className="gm-cab">
            {accion ? <button type="button" className="gm-atras" onClick={() => ir(null)}><ChevronLeft size={18} aria-hidden="true" /> Atrás</button> : <span />}
            <button type="button" className="gm-x" aria-label="Cerrar" onClick={() => cerrar()}><X size={16} aria-hidden="true" /></button>
          </div>

          <div key={accion || "inicio"} className={"gm-paso gm-paso--" + sentido}>
            {!accion && (
              <>
                <div className="gm-titulo">{nombre}</div>
                <div className="gm-sub">Gestionar mesa</div>
                <div className="gm-lista">
                  <Tarjeta off={vacia} icono={<ArrowRightLeft size={18} />} titulo="Trasladar mesa" detalle="Mover este pedido a otra mesa" onClick={() => ir("trasladar")} />
                  <Tarjeta off={vacia} icono={<Users size={18} />} titulo="Unir con otra mesa" detalle="Juntar pedidos en una sola cuenta" onClick={() => ir("unir")} />
                  {puedeMover && <Tarjeta icono={<Package size={18} />} titulo="Mover productos" detalle="Pasar solo algunos productos a otra mesa" onClick={() => { cerrar(); setTimeout(onMover, 340); }} />}
                </div>
                {vacia && <div className="gm-aviso">Agrega productos para trasladar o unir</div>}
              </>
            )}

            {cfg && (
              <>
                <div className="gm-titulo">{accion === "trasladar" ? `Trasladar ${nombre}` : `Unir ${nombre} con…`}</div>
                <div className="gm-sub">{cfg.sub}</div>
                {cfg.pisos && cfg.pisos.length > 1 && (
                  <div className="tr-pisos" role="tablist" aria-label="Piso">
                    {cfg.pisos.map((p) => (
                      <button key={p.id} type="button" role="tab" aria-selected={cfg.pisoActual === p.id} className={"tr-piso" + (cfg.pisoActual === p.id ? " on" : "")} onClick={() => cfg.onPiso(p.id)}>{p.nombre}</button>
                    ))}
                  </div>
                )}
                <div className="gm-grilla" role="list">
                  {cfg.mesas.length === 0 && <div className="gm-vacio">No hay mesas disponibles{cfg.pisos && cfg.pisos.length > 1 ? " en este piso" : ""}.</div>}
                  {cfg.mesas.map((m) => (
                    <button key={m.id} type="button" role="listitem" className={"gm-mesa" + (m.ocupada ? " gm-mesa--ocupada" : "")} disabled={!!ocupada} aria-busy={ocupada === m.id} onClick={() => elegir(m, cerrar)}>
                      <span className="gm-mesa-n">{ocupada === m.id ? <span className="btn-giro" /> : m.nombre}</span>
                      <span className="gm-mesa-e">{m.ocupada ? "Ocupada" : "Libre"}</span>
                    </button>
                  ))}
                </div>
                {cfg.aviso && <div className="gm-aviso">{cfg.aviso}</div>}
              </>
            )}
          </div>
        </div>
      )}
    </Hoja>
  );
}
