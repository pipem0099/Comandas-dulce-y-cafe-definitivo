import { useState } from "react";
import { createPortal } from "react-dom";
import { BotonAsync } from "../componentes/BotonAsync.jsx";
import { Hoja } from "../componentes/Hoja.jsx";
import { CampoMonto } from "../componentes/Comunes.jsx";
import { saveRecord, updateRecord, estaConectado } from "../firebase.js";
import { movimientoBoveda, traslado, MANUALES } from "../finanzas/libro.js";
import { money, uid } from "../logica.js";
import { avisar } from "../avisos.jsx";
import { styles } from "../estilos.js";

const SALIDAS = ["proveedor", "gasto", "fijo", "nomina", "retiro"];

function Pastillas({ opciones, valor, onElegir, etiqueta }) {
  return (
    <div role="radiogroup" aria-label={etiqueta} style={s.pastillas}>
      {opciones.map(([k, texto]) => (
        <button key={k} type="button" role="radio" aria-checked={valor === k} onClick={() => onElegir(k)} style={{ ...s.pastilla, ...(valor === k ? s.elegida : {}) }}>{texto}</button>
      ))}
    </div>
  );
}

/* Armazón común de las tres tarjetas: título, saldo disponible, monto, nota y un solo botón. */
function Tarjeta({ titulo, disponible, boton, onCerrar, onGuardar, children, nota, setNota, pista, monto, setMonto, extra }) {
  return createPortal(
    <Hoja onCerrar={onCerrar} ancho={420} gap={14} label={titulo}>
      {({ cerrar }) => (
        <>
          <div>
            <div className="ms-hoja-titulo grande">{titulo}</div>
            {disponible !== undefined && <div style={s.disponible}>En caja fuerte: {money(disponible)}</div>}
          </div>
          {children}
          <CampoMonto value={monto} onChange={setMonto} placeholder="Monto" />
          {extra}
          <input style={s.nota} value={nota} maxLength={300} onChange={(e) => setNota(e.target.value)} placeholder={pista} aria-label={pista} />
          <BotonAsync style={{ ...styles.sendBtn, minHeight: 50 }} onClick={() => onGuardar(parseInt(monto, 10) || 0, cerrar)}>{boton}</BotonAsync>
        </>
      )}
    </Hoja>,
    document.body
  );
}

const fallo = (texto, detalle) => { avisar({ texto, detalle, tipo: "error" }); };
const revisar = (monto, tope) => {
  if (!estaConectado()) return fallo("Sin conexión");
  if (!monto) return fallo("Escribe el monto");
  if (tope !== undefined && monto > tope) return fallo("No alcanza lo guardado", money(tope));
  return true;
};
const guardarAsiento = async (a, cerrar) => {
  if (!(await saveRecord("finanzas/libro", a.id, a))) return fallo("No se pudo guardar", "Revisa que las reglas nuevas estén publicadas.");
  avisar({ texto: "Registrado", detalle: money(a.monto) }); cerrar();
};

export function TarjetaSalida({ saldo, usuario, onCerrar, claseInicial = "proveedor" }) {
  const [clase, setClase] = useState(claseInicial);
  const [monto, setMonto] = useState("");
  const [nota, setNota] = useState("");
  return (
    <Tarjeta titulo="Salida o gasto" disponible={saldo} boton="Registrar salida" pista="Motivo" {...{ onCerrar, monto, setMonto, nota, setNota }}
      onGuardar={(n, cerrar) => {
        if (!revisar(n, saldo)) return undefined;
        if (!nota.trim()) return fallo("Escribe el motivo");
        return guardarAsiento(movimientoBoveda({ clase, id: uid(), monto: n, esperado: saldo, usuario, nota }), cerrar);
      }}>
      <Pastillas etiqueta="Tipo de salida" opciones={SALIDAS.map((k) => [k, MANUALES[k].label])} valor={clase} onElegir={setClase} />
    </Tarjeta>
  );
}

export function TarjetaTraslado({ saldo, usuario, onCerrar }) {
  const [monto, setMonto] = useState("");
  const [nota, setNota] = useState("");
  return (
    <Tarjeta titulo="Trasladar a Banco" disponible={saldo} boton="Trasladar" pista="Nota (opcional)" {...{ onCerrar, monto, setMonto, nota, setNota }}
      extra={<button type="button" style={s.enlace} disabled={saldo <= 0} onClick={() => setMonto(String(saldo))}>Trasladar todo</button>}
      onGuardar={(n, cerrar) => (revisar(n, saldo) ? guardarAsiento(traslado({ id: uid(), monto: n, esperado: saldo, usuario, nota }), cerrar) : undefined)} />
  );
}

export function TarjetaAporte({ turnoAbierto, usuario, onCerrar }) {
  const [destino, setDestino] = useState("boveda");
  const [monto, setMonto] = useState("");
  const [nota, setNota] = useState("");
  return (
    <Tarjeta titulo="Aporte" boton="Registrar aporte" pista="Nota (opcional)" {...{ onCerrar, monto, setMonto, nota, setNota }}
      onGuardar={async (n, cerrar) => {
        if (!revisar(n)) return;
        if (destino === "boveda") { await guardarAsiento(movimientoBoveda({ clase: "aporte", id: uid(), monto: n, usuario, nota }), cerrar); return; }
        const id = uid();
        const ok = await updateRecord("turnos", turnoAbierto.id, { [`movimientos/${id}`]: { id, ts: Date.now(), tipo: "entrada", categoria: "Aporte", monto: n, nota: nota.trim(), por: usuario.nombre } });
        if (!ok) { fallo("No se pudo guardar"); return; }
        avisar({ texto: "Aporte en caja", detalle: money(n) }); cerrar();
      }}>
      <Pastillas etiqueta="Destino" opciones={[["boveda", "Caja fuerte"], ...(turnoAbierto ? [["caja", "Caja"]] : [])]} valor={destino} onElegir={setDestino} />
      {!turnoAbierto && <div style={s.disponible}>Para aportar a la caja, primero ábrela.</div>}
    </Tarjeta>
  );
}

const s = {
  pastillas: { display: "flex", flexWrap: "wrap", gap: 8 },
  pastilla: { flex: "1 1 auto", minHeight: 44, padding: "0 16px", borderRadius: 999, border: "1px solid transparent", background: "var(--btn2-bg)", color: "var(--btn2-mute)", fontSize: 13.5, fontWeight: 600, cursor: "pointer", transition: "background .28s cubic-bezier(.32,.72,0,1), color .28s cubic-bezier(.32,.72,0,1)" },
  elegida: { background: "var(--chip-on-bg)", color: "var(--chip-on-fg)" },
  disponible: { fontSize: 13, color: "var(--btn2-mute)", fontVariantNumeric: "tabular-nums" },
  nota: { minHeight: 46, padding: "0 14px", borderRadius: 14, border: "1px solid var(--btn2-line)", background: "var(--btn2-bg)", color: "inherit", fontSize: 16 },
  enlace: { alignSelf: "flex-end", minHeight: 44, marginTop: -8, padding: "0 4px", border: "none", background: "transparent", color: "var(--pago-ok)", fontSize: 13.5, fontWeight: 600, cursor: "pointer" },
};
