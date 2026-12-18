import React, { useState } from "react";
import { Hoja } from "./Hoja.jsx";
import { BotonAsync } from "./BotonAsync.jsx";
import { avisar } from "../avisos.jsx";
import { actualizarCuenta, registrarAuditoria } from "../firebase.js";
import { idCuentaNueva } from "../cobros.js";
import { itemNombre, money, uid } from "../logica.js";
import { lineasDe, planMover } from "../moverProductos.js";
import { styles } from "../estilos.js";
import { cuentaCubre, dayKey, mesaNombre, tieneRol } from "../utilidades.js";

export function HojaMoverProductos({ cuenta, orders, cuentas, mesas, menu = [], usuarioActual, saveOrdersMap, onCerrar }) {
  const [sel, setSel] = useState({});
  const [mesa, setMesa] = useState(null);
  const lineas = lineasDe(orders, cuenta.id);
  const abiertaDe = (id) => cuentas.find((c) => c.estado === "abierta" && cuentaCubre(c, id));
  const elegidos = lineas.reduce((a, l) => a + (sel[l.clave] || 0), 0);
  // error que ya se puede avisar antes de elegir mesa (p. ej. ya pagado)
  const previo = elegidos ? planMover({ orders, cuenta, destino: { id: "?", mesa }, seleccion: sel, menu, nuevoId: uid, quien: "", ahora: 0 }).error : "";
  const fallo = (detalle) => { avisar({ texto: "No se movió", detalle, tipo: "error" }); };

  const abrirDestino = async () => {
    const existe = abiertaDe(mesa);
    if (existe) return existe;
    const ahora = Date.now();
    const previas = cuentas.filter((c) => String(c.mesa) === String(mesa) && dayKey(c.ts) === dayKey(ahora)).length;
    for (let n = previas + 1; n <= previas + 6; n++) {
      const nueva = { id: idCuentaNueva(mesa, ahora, n), mesa, ts: ahora, estado: "abierta", mesero: cuenta.mesero || usuarioActual.nombre };
      const r = await actualizarCuenta(nueva.id, (c) => (c ? undefined : nueva), { permitirNuevo: true });
      if (r.ok) return nueva;
      if (r.error) return null;
      if (r.valor && r.valor.estado === "abierta" && cuentaCubre(r.valor, mesa)) return r.valor;
    }
    return null;
  };

  const mover = async (cerrar) => {
    const destino = await abrirDestino();
    if (!destino) return fallo("No se pudo abrir la otra mesa. Revisa la conexión.");
    const plan = planMover({ orders, cuenta, destino: { id: destino.id, mesa }, seleccion: sel, menu, nuevoId: uid, quien: usuarioActual.nombre, ahora: Date.now() });
    if (plan.error) return fallo(plan.error);
    await saveOrdersMap(plan.patch);
    // Si no quedó nada ni hay pagos, la mesa equivocada queda libre
    if (plan.vacia && !(cuenta.pagos || []).length) await actualizarCuenta(cuenta.id, (c) => (c && c.estado === "abierta" ? { ...c, estado: "fusionada", fusionadaEn: destino.id } : undefined));
    registrarAuditoria({ accion: "mover_productos", monto: 0, motivo: `De ${mesaNombre(mesas, cuenta.mesa)} a ${mesaNombre(mesas, mesa)}`, cuentaId: cuenta.id, mesa: cuenta.mesa, responsable: cuenta.mesero || "", uid: usuarioActual.uid, nombre: usuarioActual.nombre, rol: tieneRol(usuarioActual, "admin") ? "admin" : tieneRol(usuarioActual, "cajero") ? "cajero" : "mesero" });
    avisar({ texto: `Movido a ${mesaNombre(mesas, mesa)}`, tipo: "ok" });
    cerrar();
    return true;
  };

  return (
    <Hoja onCerrar={onCerrar} ancho={440} gap={10} label="Mover productos">
      {({ cerrar }) => (
        <>
          <div className="ms-hoja-titulo grande">Mover productos</div>
          <div className="ms-hoja-sub detalle">Desde {mesaNombre(mesas, cuenta.mesa)}</div>
          {lineas.map(({ clave, item }) => {
            const n = sel[clave] || 0;
            return (
              <div key={clave} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <span style={{ fontSize: 14 }}>{itemNombre(item)}<br /><small>{item.qty} × {money(item.price)}</small></span>
                <div style={styles.stepper}>
                  <button type="button" style={styles.stepBtn} disabled={!n} aria-label={`Mover menos ${itemNombre(item)}`} onClick={() => setSel({ ...sel, [clave]: n - 1 })}>−</button>
                  <span style={styles.stepVal}>{n}</span>
                  <button type="button" style={{ ...styles.stepBtn, ...styles.stepBtnPlus }} disabled={n >= item.qty} aria-label={`Mover más ${itemNombre(item)}`} onClick={() => setSel({ ...sel, [clave]: n + 1 })}>+</button>
                </div>
              </div>
            );
          })}
          <div style={{ fontSize: 13, fontWeight: 700 }}>¿A qué mesa?</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {mesas.filter((m) => !cuentaCubre(cuenta, m.id)).map((m) => (
              <button type="button" key={m.id} aria-pressed={mesa === m.id} onClick={() => setMesa(m.id)} style={{ ...styles.propinaPill, minHeight: 44, ...(mesa === m.id ? styles.pillOn : {}) }}>
                {mesaNombre(mesas, m.id)}{abiertaDe(m.id) ? " · ocupada" : ""}
              </button>
            ))}
          </div>
          {previo && <div role="alert" style={styles.warnBanner}>{previo}</div>}
          <BotonAsync cargando="Moviendo…" style={{ ...styles.sendBtn, opacity: elegidos && mesa !== null && !previo ? 1 : 0.4 }} disabled={!elegidos || mesa === null || !!previo} onClick={() => mover(cerrar)}>
            Mover {elegidos || ""} {mesa !== null ? `a ${mesaNombre(mesas, mesa)}` : ""}
          </BotonAsync>
          <button type="button" style={styles.cancelEditBtn} onClick={cerrar}>Cancelar</button>
        </>
      )}
    </Hoja>
  );
}
