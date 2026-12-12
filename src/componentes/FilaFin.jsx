import React from "react";

/* Fila contable: etiqueta a la izquierda (se parte en varias líneas si hace falta) y cifra a la derecha sin cortarse. */
export function FilaFin({ a, b, sub, total, color, children }) {
  return (
    <div className={"fila-fin" + (total ? " total" : "")}>
      <span className="fila-fin-a">{a}{children}{sub ? <span className="fila-fin-chica">{sub}</span> : null}</span>
      <span className="fila-fin-b" style={color ? { color } : undefined}>{b}</span>
    </div>
  );
}
