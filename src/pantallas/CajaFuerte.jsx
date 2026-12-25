import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Vault, ArrowDownToLine, Check, Settings2, ChevronRight } from "lucide-react";
import { BotonAsync } from "../componentes/BotonAsync.jsx";
import { Hoja } from "../componentes/Hoja.jsx";
import { GastosFijos } from "./GastosFijos.jsx";
import { PropinasPorEntregar } from "./PropinasPorEntregar.jsx";
import { Bolsillos } from "./Bolsillos.jsx";
import { SaldoBanco } from "./SaldoBanco.jsx";
import { AjusteDatafono } from "./AjusteDatafono.jsx";
import { TarjetaSalida, TarjetaTraslado, TarjetaAporte } from "./TarjetasDinero.jsx";
import { HistorialBoveda } from "./HistorialBoveda.jsx";
import { InfoTip } from "../componentes/InfoTip.jsx";
import { CampoMonto } from "../componentes/Comunes.jsx";
import { subscribeCollection, saveRecord, getRecord, estaConectado } from "../firebase.js";
import { ajustesFinanzas } from "../finanzas/ajustes.js";
import { cierreABoveda, saldoInicial, saldos, cicloBoveda } from "../finanzas/libro.js";
import { money } from "../logica.js";
import { movimientosDe } from "../utilidades.js";
import { avisar } from "../avisos.jsx";
import { styles } from "../estilos.js";

/* Caja fuerte dentro de «Resumen»: el administrador ve el saldo; quien cierra ve solo lo que debe guardar. */
export function CajaFuerte({ config, persistConfig, usuario, esAdmin, ultimoCierre, turnoAbierto, cuentas, turnos, datos }) {
  const [tarjeta, setTarjeta] = useState(null); // "salida" | "traslado" | "aporte"
  const ajustes = ajustesFinanzas(config);
  const [libro, setLibro] = useState(null);
  const [pendiente, setPendiente] = useState(null); // asiento que falta guardar
  const [configurando, setConfigurando] = useState(false);
  const [historial, setHistorial] = useState(false);
  const [base, setBase] = useState("0");
  const [inicial, setInicial] = useState("0");

  useEffect(() => (esAdmin ? subscribeCollection("finanzas/libro", setLibro) : undefined), [esAdmin]);

  const turnoId = ultimoCierre && ultimoCierre.id;
  const [dejar, setDejar] = useState(null); // lo que queda en la caja; null = la base de siempre
  const [ayuda, setAyuda] = useState(false);
  useEffect(() => setDejar(null), [turnoId]);
  const contado = (ultimoCierre && ultimoCierre.contado) || 0;
  const queda = Math.min(contado, dejar === null ? ajustes.baseDiaria : parseInt(dejar, 10) || 0);
  const listo = ajustes.fechaInicio && ajustes.baseDiaria > 0 && turnoId && ultimoCierre.cierreTs > ajustes.fechaInicio;
  // lo que se sacó durante el turno como «Retiro a caja fuerte» también tiene que llegar a la bóveda
  const retiros = listo ? movimientosDe(ultimoCierre).filter((m) => !m.anulado && m.categoria === "Retiro a caja fuerte").reduce((a, m) => a + (Number(m.monto) || 0), 0) : 0;
  const asiento = listo ? cierreABoveda({ turnoId, cajaId: ultimoCierre.cajaId || "principal", contado, baseDiaria: queda, retiros, usuario }) : null;
  const montoPorGuardar = asiento ? asiento.monto : 0;

  const hayQueRevisar = !!listo && contado + retiros > 0;
  useEffect(() => {
    let vivo = true;
    setPendiente(null);
    if (hayQueRevisar) getRecord(`finanzas/libro/cierre-${turnoId}`).then((ya) => { if (vivo && !ya) setPendiente(turnoId); });
    return () => { vivo = false; };
  }, [turnoId, hayQueRevisar]);

  const guardarCierre = async () => {
    if (!estaConectado()) return avisar({ texto: "Sin conexión", detalle: "El cierre se guarda cuando vuelva internet.", tipo: "error" });
    const ok = await saveRecord("finanzas/libro", asiento.id, { ...asiento, ts: Date.now() });
    if (ok || (await getRecord(`finanzas/libro/${asiento.id}`))) { setPendiente(null); avisar({ texto: "Guardado en Caja Fuerte", detalle: money(asiento.monto) }); }
    else avisar({ texto: "No se pudo guardar", detalle: "Revisa la conexión e inténtalo de nuevo.", tipo: "error" });
  };

  const activar = async (cerrar) => {
    const baseNum = parseInt(base, 10) || 0, monto = parseInt(inicial, 10) || 0;
    if (!baseNum) return avisar({ texto: "Escribe la base diaria", tipo: "error" });
    if (!estaConectado()) return avisar({ texto: "Sin conexión", tipo: "error" });
    if (monto > 0) {
      const a = saldoInicial({ lugar: "boveda", monto, usuario });
      if (!(await saveRecord("finanzas/libro", a.id, a)) && !(await getRecord(`finanzas/libro/${a.id}`))) return avisar({ texto: "No se pudo guardar el saldo", tipo: "error" });
    }
    await persistConfig({ ...config, finanzas: { ...(config.finanzas || {}), baseDiaria: baseNum, fechaInicio: Date.now() } });
    cerrar();
  };

  const porGuardar = hayQueRevisar && pendiente === turnoId;
  if (!esAdmin && !porGuardar) return null;

  return (
    <section className="despliega" style={s.panel} aria-label="Caja fuerte">
      <div style={s.cabeza}>
        <span style={s.icono}><Vault size={18} /></span>
        <span style={s.titulo}>Caja fuerte</span>
        <InfoTip titulo="Caja fuerte">Guarda lo contado al cerrar menos la base diaria, más los «Retiros a caja fuerte» del turno. Los registros no se pueden editar ni borrar.</InfoTip>
      </div>
      {esAdmin && ajustes.fechaInicio && (
        <button type="button" style={s.saldo} disabled={!libro} onClick={() => setHistorial(true)} aria-label="Ver historial de la caja fuerte">
          <span style={s.cifra}>{libro ? money(saldos(libro).boveda) : "—"}</span><ChevronRight size={20} />
        </button>
      )}
      {esAdmin && ajustes.fechaInicio && <div style={s.ayuda}>Efectivo guardado. Toca la cifra para ver el historial o ajustar al conteo.</div>}
      {esAdmin && ajustes.fechaInicio && libro && (() => {
        const c = cicloBoveda(libro);
        return <div style={{ ...s.ayuda, marginTop: -6, fontVariantNumeric: "tabular-nums" }}>{c.desde ? "Acumulado desde último vaciado" : "Acumulado desde que activaste"}: {money(c.acumulado)}{c.desde ? ` · ${new Date(c.desde).toLocaleString("es-CO", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : ""}</div>;
      })()}
      {esAdmin && ajustes.fechaInicio && libro && (
        <div style={{ display: "flex", gap: 8 }}>
          {[["salida", "Salida"], ["traslado", "A banco"], ["aporte", "Aporte"]].map(([k, texto]) => (
            <button key={k} type="button" style={s.accionChica} onClick={() => (k === "traslado" && !libro.some((a) => a.id === "inicial-banco") ? avisar({ texto: "Primero activa el Banco", tipo: "info" }) : setTarjeta(k))}>{texto}</button>
          ))}
        </div>
      )}
      {tarjeta === "salida" && <TarjetaSalida saldo={saldos(libro).boveda} usuario={usuario} onCerrar={() => setTarjeta(null)} />}
      {tarjeta === "traslado" && <TarjetaTraslado saldo={saldos(libro).boveda} usuario={usuario} onCerrar={() => setTarjeta(null)} />}
      {tarjeta === "aporte" && <TarjetaAporte turnoAbierto={turnoAbierto} usuario={usuario} onCerrar={() => setTarjeta(null)} />}
      {historial && libro && <HistorialBoveda libro={libro} usuario={usuario} onCerrar={() => setHistorial(false)} />}
      {esAdmin && !ajustes.fechaInicio && (
        <button type="button" style={{ ...styles.cancelEditBtn, minHeight: 44 }} onClick={() => setConfigurando(true)}><Settings2 size={16} /> Activar caja fuerte</button>
      )}
      {porGuardar && (
        <div className="despliega" style={s.accion}>
          <b style={{ fontSize: 14.5 }}>Cierre por guardar</b>
          <div style={s.fila}><span>Contaste en la caja</span><b>{money(contado)}</b></div>
          <label style={s.etiqueta}>¿Cuánto dejas en la caja para el próximo turno?
            <CampoMonto value={dejar === null ? String(queda) : dejar} onChange={setDejar} placeholder="0" />
          </label>
          {retiros > 0 && <div style={s.fila}><span>Ya retirado durante el turno</span><b>{money(retiros)}</b></div>}
          <div style={{ ...s.fila, fontSize: 15.5 }}><span>Pasa a la caja fuerte</span><b>{money(montoPorGuardar)}</b></div>
          {asiento
            ? <BotonAsync style={{ ...styles.sendBtn, width: "100%", minHeight: 50 }} onClick={guardarCierre}><ArrowDownToLine size={17} /> Guardar {money(asiento.monto)}</BotonAsync>
            : <div style={s.ayuda}>Con esta base no queda nada para guardar.</div>}
          <div style={s.ayuda}>Guárdalo antes de abrir el siguiente turno.</div>
        </div>
      )}
      {esAdmin && ajustes.fechaInicio && libro && <Bolsillos config={config} libro={libro} usuario={usuario} cuentas={cuentas} turnos={turnos} {...datos} />}
      {esAdmin && <PropinasPorEntregar cuentas={cuentas} turnos={turnos} />}
      {esAdmin && <SaldoBanco libro={libro} usuario={usuario} />}
      {esAdmin && <AjusteDatafono config={config} persistConfig={persistConfig} />}
      {esAdmin && <GastosFijos config={config} persistConfig={persistConfig} />}
      <button type="button" style={s.enlace} onClick={() => setAyuda(true)}>¿Cómo funciona?</button>
      {ayuda && createPortal(<ComoFunciona onCerrar={() => setAyuda(false)} />, document.body)}
      {configurando && createPortal(
        <Hoja onCerrar={() => setConfigurando(false)} ancho={420} gap={12} label="Activar caja fuerte">
          {({ cerrar }) => (
            <>
              <div className="ms-hoja-titulo grande">Caja fuerte</div>
              <label style={s.etiqueta}>Base que sueles dejar (la puedes cambiar en cada cierre)<CampoMonto value={base} onChange={setBase} placeholder="Base diaria" /></label>
              <label style={s.etiqueta}>Guardado hoy en la caja fuerte<CampoMonto value={inicial} onChange={setInicial} placeholder="0" /></label>
              <BotonAsync style={{ ...styles.sendBtn, minHeight: 50 }} onClick={() => activar(cerrar)}><Check size={17} /> Activar</BotonAsync>
              <button type="button" style={styles.cancelEditBtn} onClick={cerrar}>Ahora no</button>
            </>
          )}
        </Hoja>,
        document.body
      )}
    </section>
  );
}

const PASOS = [
  ["La app lo hace sola", ["Suma lo que se cobra y calcula cuánto debe haber en la caja.", "Propone la base que dejaste en el último cierre.", "Suma al banco las transferencias que marcan con «Llegó»."]],
  ["Lo confirmas tú", ["Al cerrar: cuentas, decides cuánto dejas y tocas «Guardar».", "Cada vez que sacas o metes plata de la caja fuerte o del banco, la registras.", "Cada transferencia: revisas el banco y tocas «Llegó»."]],
];

function ComoFunciona({ onCerrar }) {
  return (
    <Hoja onCerrar={onCerrar} ancho={460} gap={14} label="Cómo funciona">
      {({ cerrar }) => (
        <>
          <div className="ms-hoja-titulo grande">Cómo funciona</div>
          <div style={s.ejemplo}>Ejemplo: cuentas $420.000, dejas $150.000 en la caja y $270.000 pasan a la caja fuerte.</div>
          {PASOS.map(([titulo, lista]) => (
            <div key={titulo}>
              <b>{titulo}</b>
              {lista.map((t) => <div key={t} style={s.paso}>{t}</div>)}
            </div>
          ))}
          <button type="button" style={{ ...styles.sendBtn, minHeight: 48 }} onClick={cerrar}>Entendido</button>
        </>
      )}
    </Hoja>
  );
}

const s = {
  accionChica: { flex: 1, minHeight: 44, borderRadius: 999, border: "1px solid var(--btn2-line)", background: "var(--btn2-bg)", color: "inherit", fontSize: 13.5, fontWeight: 600, cursor: "pointer" },
  ayuda: { fontSize: 12.5, lineHeight: 1.45, color: "var(--btn2-mute)" },
  enlace: { alignSelf: "flex-start", minHeight: 44, padding: 0, border: "none", background: "transparent", color: "var(--pago-ok)", fontWeight: 600, fontSize: 13.5, cursor: "pointer" },
  ejemplo: { padding: "12px 14px", borderRadius: 14, background: "var(--btn2-bg)", fontSize: 13.5, lineHeight: 1.5 },
  paso: { padding: "10px 0", borderBottom: "1px solid var(--c-e4dfce-o)", fontSize: 13.5, lineHeight: 1.45 },
  panel: { display: "flex", flexDirection: "column", gap: 12, padding: "16px 18px", marginBottom: 28, borderRadius: 20, background: "var(--c-fffdf8-b)", border: "1px solid var(--c-e4dfce-o)", color: "var(--c-242019-t)" },
  cabeza: { display: "flex", alignItems: "center", gap: 10 },
  icono: { display: "inline-flex", color: "var(--pago-ok)" },
  titulo: { flex: 1, fontSize: 14, fontWeight: 600, color: "var(--c-5c5648-t)" },
  cifra: { fontFamily: "var(--font-display)", fontSize: 34, fontWeight: 700, lineHeight: 1.1, fontVariantNumeric: "tabular-nums" },
  saldo: { display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 44, padding: 0, border: "none", background: "transparent", color: "inherit", cursor: "pointer" },
  accion: { display: "flex", flexDirection: "column", gap: 8 },
  fila: { display: "flex", justifyContent: "space-between", fontSize: 13.5, color: "var(--c-5c5648-t)", fontVariantNumeric: "tabular-nums" },
  etiqueta: { display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 600 },
};
