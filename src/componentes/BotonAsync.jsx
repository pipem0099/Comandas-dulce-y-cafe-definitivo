import React, { useEffect, useRef, useState } from "react";
import { avisar } from "../avisos.jsx";

/* Botón para acciones que tardan: se bloquea al primer toque (sin duplicados), muestra un giro con el texto en gerundio
   sin cambiar de tamaño y se restaura siempre. Cada pantalla sigue dando su propio mensaje de éxito o de fallo;
   aquí solo se atrapa lo inesperado. */
export function BotonAsync({ onClick, cargando = "Guardando…", disabled, children, style, ...resto }) {
  const [ocupado, setOcupado] = useState(false);
  const enCurso = useRef(false);
  const montado = useRef(true);
  useEffect(() => { montado.current = true; return () => { montado.current = false; }; }, []);
  const tocar = async (e) => {
    if (enCurso.current || !onClick) return;
    enCurso.current = true;
    try {
      const r = onClick(e);
      if (r && typeof r.then === "function") { setOcupado(true); await r; }
    } catch (error) {
      console.error(error);
      avisar({ texto: "No se pudo completar", detalle: "Revisa la conexión e inténtalo de nuevo.", tipo: "error" });
    } finally {
      enCurso.current = false;
      if (montado.current) setOcupado(false);
    }
  };
  return (
    <button {...resto} type={resto.type || "button"} onClick={tocar} disabled={disabled || ocupado} aria-busy={ocupado}
      style={{ ...style, ...(ocupado ? { position: (style && style.position) || "relative", cursor: "progress" } : {}) }}>
      {ocupado ? (
        <>
          <span aria-hidden="true" style={{ visibility: "hidden", display: "contents" }}>{children}</span>
          <span className="btn-cargando"><span className="btn-giro" />{cargando && <span>{cargando}</span>}</span>
        </>
      ) : children}
    </button>
  );
}
