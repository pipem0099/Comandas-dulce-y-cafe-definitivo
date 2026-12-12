import React, { useState } from "react";
import { Copy, Check } from "lucide-react";

/* Botón discreto «Copiar resumen»: deja en el portapapeles un texto limpio (para pegar en WhatsApp). */
export function CopiarResumen({ texto, style }) {
  const [ok, setOk] = useState(false);
  const copiar = async () => {
    const t = typeof texto === "function" ? texto() : texto;
    let hecho = false;
    try { await navigator.clipboard.writeText(t); hecho = true; } catch (e) { /* se prueba el plan B */ }
    if (!hecho) {
      try {
        const a = document.createElement("textarea");
        a.value = t; a.style.position = "fixed"; a.style.opacity = "0"; document.body.appendChild(a); a.select();
        hecho = document.execCommand("copy"); a.remove();
      } catch (e) { hecho = false; }
    }
    if (hecho) { setOk(true); setTimeout(() => setOk(false), 1800); }
  };
  return (
    <button type="button" className="copiar-resumen" onClick={copiar} aria-label="Copiar resumen" style={style}>
      {ok ? <Check size={14} /> : <Copy size={14} />}<span>{ok ? "Copiado" : "Copiar resumen"}</span>
    </button>
  );
}

/** Texto plano de líneas [etiqueta, valor] con títulos: lo que se pega en WhatsApp. */
export function armarTexto(titulo, subtitulo, bloques) {
  const out = [`*${titulo}*`];
  if (subtitulo) out.push(subtitulo);
  bloques.forEach(([t, filas]) => {
    out.push("", `*${t}*`);
    filas.filter(Boolean).forEach(([a, b]) => out.push(`${a}: ${b}`));
  });
  return out.join("\n");
}
