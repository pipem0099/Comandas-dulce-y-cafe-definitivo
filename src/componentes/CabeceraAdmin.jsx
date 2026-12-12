import React from "react";
import { styles } from "../estilos.js";

// Encabezado común de las pantallas de administración (menú, mesas, equipo, respaldos, ajustes).
export function CabeceraAdmin({ titulo, onClose, eyebrow = "ADMINISTRACIÓN", compacta = false }) {
  if (compacta) {
    // Variante compacta: flecha redonda sin texto y título centrado (menos altura). Solo la usan las pantallas que la piden.
    return (
      <div className="ancho cab-compacta" style={{ ...styles.subHeader, display: "grid", gridTemplateColumns: "40px 1fr 40px", alignItems: "center", gap: 8 }}>
        <button className="cab-flecha" onClick={onClose} aria-label="Volver" title="Volver">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <div style={{ ...styles.mesaTitleWrap, alignItems: "center", textAlign: "center", minWidth: 0 }}><span style={styles.mesaEyebrow}>{eyebrow}</span><span style={styles.mesaTitle}>{titulo}</span></div>
        <div />
      </div>
    );
  }
  return (
    <div className="ancho" style={styles.subHeader}>
      <button style={styles.backBtn} onClick={onClose}>← Volver</button>
      <div style={styles.mesaTitleWrap}><span style={styles.mesaEyebrow}>{eyebrow}</span><span style={styles.mesaTitle}>{titulo}</span></div>
      <div style={{ width: 70 }} />
    </div>
  );
}
