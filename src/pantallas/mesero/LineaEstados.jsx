import React from "react";

/* Los 4 pasos de un pedido vistos por el mesero: Enviado → Preparando → Listo → Servido.
   (En datos ya existían: pendiente, preparando, listo, servido; solo que se juntaban bajo «en cocina».) */
export const PASOS = [
  { id: "pendiente", corto: "Enviado", color: "var(--c-c1442d-t)" },
  { id: "preparando", corto: "Preparando", color: "var(--c-b98a2e-t)" },
  { id: "listo", corto: "Listo", color: "var(--c-2f6690-t)" },
  { id: "servido", corto: "Servido", color: "var(--c-5b7553-t)" },
];
export const pasoDe = (o) => Math.max(0, PASOS.findIndex((p) => p.id === o.estado)) + 1; // 1..4

/** Línea de 4 segmentos; `etiquetas` muestra los nombres debajo. */
export function LineaEstados({ paso, etiquetas = false, alto = 4 }) {
  const color = PASOS[Math.min(Math.max(paso, 1), 4) - 1].color;
  return (
    <div>
      <div className="le-linea" role="img" aria-label={`Estado: ${PASOS[Math.min(Math.max(paso, 1), 4) - 1].corto}`} style={{ height: alto }}>
        {PASOS.map((p, i) => <i key={p.id} style={{ background: i < paso ? color : undefined }} />)}
      </div>
      {etiquetas && (
        <div className="le-etiquetas" aria-hidden="true">
          {PASOS.map((p, i) => <span key={p.id} style={i === paso - 1 ? { color, fontWeight: 700 } : undefined}>{p.corto}</span>)}
        </div>
      )}
    </div>
  );
}
