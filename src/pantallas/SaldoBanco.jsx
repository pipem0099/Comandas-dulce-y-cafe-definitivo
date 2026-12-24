import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Landmark, ChevronRight, Check } from "lucide-react";
import { BotonAsync } from "../componentes/BotonAsync.jsx";
import { Hoja } from "../componentes/Hoja.jsx";
import { CampoMonto } from "../componentes/Comunes.jsx";
import { HistorialBoveda } from "./HistorialBoveda.jsx";
import { subscribeCollection, saveRecord, estaConectado } from "../firebase.js";
import { saldoBanco, saldoInicial } from "../finanzas/libro.js";
import { money } from "../logica.js";
import { avisar } from "../avisos.jsx";
import { styles } from "../estilos.js";

/* Saldo en banco (solo administrador): saldo inicial, transferencias verificadas y lo anotado en el libro. */
export function SaldoBanco({ libro, usuario }) {
  const [verificadas, setVerificadas] = useState(null);
  const [abierto, setAbierto] = useState(false);
  const [inicial, setInicial] = useState("0");
  useEffect(() => subscribeCollection("finanzas/verificaciones", setVerificadas), []);
  const listo = libro && verificadas;
  const saldo = listo ? saldoBanco(libro, verificadas) : null;

  const activar = async (cerrar) => {
    const monto = parseInt(inicial, 10) || 0;
    if (!monto) return avisar({ texto: "Escribe el saldo de la cuenta", tipo: "error" });
    if (!estaConectado()) return avisar({ texto: "Sin conexión", tipo: "error" });
    const a = saldoInicial({ lugar: "banco", monto, usuario });
    if (await saveRecord("finanzas/libro", a.id, a)) cerrar();
    else avisar({ texto: "No se pudo guardar", tipo: "error" });
  };

  return (
    <>
      <button type="button" style={s.fila} disabled={!listo} onClick={() => setAbierto(true)}>
        <Landmark size={17} /><span style={{ flex: 1, textAlign: "left" }}>Banco</span>
        <span style={s.cifra}>{!listo ? "—" : saldo === null ? "Activar" : money(saldo)}</span><ChevronRight size={17} />
      </button>
      {abierto && saldo !== null && <HistorialBoveda libro={libro} usuario={usuario} lugar="banco" saldoActual={saldo} onCerrar={() => setAbierto(false)} />}
      {abierto && saldo === null && createPortal(
        <Hoja onCerrar={() => setAbierto(false)} ancho={420} gap={12} label="Activar saldo en banco">
          {({ cerrar }) => (
            <>
              <div className="ms-hoja-titulo grande">Banco</div>
              <label style={s.etiqueta}>Saldo de la cuenta hoy<CampoMonto value={inicial} onChange={setInicial} placeholder="0" /></label>
              <BotonAsync style={{ ...styles.sendBtn, minHeight: 50 }} onClick={() => activar(cerrar)}><Check size={17} /> Activar</BotonAsync>
            </>
          )}
        </Hoja>,
        document.body
      )}
    </>
  );
}

const s = {
  fila: { display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 48, padding: 0, border: "none", background: "transparent", color: "inherit", fontSize: 14.5, fontWeight: 600, cursor: "pointer" },
  cifra: { fontVariantNumeric: "tabular-nums" },
  etiqueta: { display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 600 },
};
