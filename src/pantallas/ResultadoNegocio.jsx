import React, { useEffect, useMemo, useState } from "react";
import { subscribeCollection, subscribeShared } from "../firebase.js";
import { aplanar } from "../horasTrabajo.js";
import { resultadoDelPeriodo } from "../resultado.js";
import { ajustesFinanzas } from "../finanzas/ajustes.js";
import { inicioDia } from "../analitica.js";
import { money } from "../logica.js";
import { Printer } from "lucide-react";
import { InfoTip } from "../componentes/InfoTip.jsx";
import { CopiarResumen, armarTexto } from "../componentes/CopiarResumen.jsx";
import { imprimir, Hoja, Seccion, Tabla } from "../impresion.jsx";

/* «Lo que me queda»: ventas − costo de productos − nómina − gastos, por día, semana o mes. Solo administración.
   Todo el cálculo vive en src/resultado.js (con pruebas); aquí solo se dibuja. */
const C = { texto: "var(--c-242019-t)", suave: "var(--c-8a8272-t)", rojo: "var(--c-c1442d-t)", verde: "var(--pago-ok)", oro: "var(--c-b98a2e-t)", borde: "var(--c-e4dfce-o)", fondo: "var(--c-fffdf8-b)" };
const PERIODOS = [["hoy", "Hoy"], ["semana", "Semana"], ["mes", "Mes"], ["pasado", "Mes pasado"]];

function rangoDe(clave, ahora) {
  const hoy = inicioDia(ahora);
  if (clave === "hoy") return [hoy, ahora + 1];
  if (clave === "semana") { const d = new Date(hoy); const dif = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dif); return [d.getTime(), ahora + 1]; } // lunes a hoy
  const f = new Date(hoy);
  if (clave === "mes") { f.setDate(1); return [f.getTime(), ahora + 1]; }
  f.setDate(1); const fin = f.getTime(); f.setMonth(f.getMonth() - 1); return [f.getTime(), fin];
}

function Fila({ a, b, color, fuerte, menos }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, padding: "9px 0", borderTop: `1px solid ${C.borde}`, fontSize: fuerte ? 16 : 14.5 }}>
      <span style={{ flex: 1, minWidth: 0, color: fuerte ? C.texto : "var(--c-5c5648-t)", fontWeight: fuerte ? 700 : 500 }}>{menos ? "− " : ""}{a}</span>
      <span style={{ color: color || C.texto, fontWeight: fuerte ? 800 : 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{money(b)}</span>
    </div>
  );
}

export function ResultadoNegocio({ ventas, menu, insumos, plantilla, turnos, ahora, config, cuentas }) {
  const [libro, setLibro] = useState([]);
  useEffect(() => subscribeCollection("finanzas/libro", setLibro), []);
  const [clave, setClave] = useState("mes");
  const [arbolHoras, setArbolHoras] = useState(null);
  const [tarifas, setTarifas] = useState(null);
  useEffect(() => subscribeShared("horasTrabajo", {}, setArbolHoras), []);
  useEffect(() => subscribeShared("tarifasPersonal", {}, setTarifas), []);
  const [desde, hasta] = rangoDe(clave, ahora);
  const [espera, setEspera] = useState(false); // si horas o tarifas no llegan (p. ej. reglas sin actualizar), no se queda cargando para siempre
  useEffect(() => { const t = setTimeout(() => setEspera(true), 4000); return () => clearTimeout(t); }, []);
  const cargado = arbolHoras !== null && tarifas !== null;
  const listo = cargado;
  const sinLeer = !cargado && espera;
  const registros = useMemo(() => aplanar(arbolHoras), [arbolHoras]);
  const r = useMemo(() => resultadoDelPeriodo({ ventas, menu, insumos, plantilla, turnos, registrosHoras: registros, tarifas: tarifas || {}, tarifasDatafono: config && config.finanzas && config.finanzas.tarifas, libro, cuentas, gastosFijos: ajustesFinanzas(config).gastosFijos, desde, hasta, ahora }), [ventas, menu, insumos, plantilla, turnos, registros, tarifas, libro, config, cuentas, desde, hasta, ahora]);

  const imprimirResultado = () => imprimir(
    <Hoja titulo="Lo que me queda" subtitulo={(PERIODOS.find((x) => x[0] === clave) || [])[1]}>
      <Seccion titulo="Resultado del período">
        <Tabla cols={[{ t: "Concepto", v: (f) => f[0] }, { t: "Valor", d: true, w: "28%", v: (f) => f[1] }]}
          filas={[["Ventas (sin propinas, con descuentos)", money(r.ventas)], ["Costo de los productos vendidos", "−" + money(r.costoProductos)], ["Margen sobre productos", money(r.margenProductos)], ["Nómina del período", "−" + money(r.nomina)], ["Gastos del negocio", "−" + money(r.gastos)], ...(r.comision ? [["Comisión datáfono", "−" + money(r.comision)]] : [])]}
          pie={["Lo que me queda", money(r.quedan)]} />
      </Seccion>
    </Hoja>
  );

  return (
    <>
      <div role="tablist" aria-label="Período" style={{ display: "flex", background: "var(--c-ede7d8-b)", borderRadius: 12, padding: 3, gap: 2, marginBottom: 12 }}>
        {PERIODOS.map(([k, t]) => (
          <button key={k} role="tab" aria-selected={clave === k} onClick={() => setClave(k)} style={{ flex: 1, padding: "9px 4px", border: "none", borderRadius: 9, background: clave === k ? C.fondo : "transparent", color: clave === k ? C.texto : "var(--c-5c5648-t)", fontSize: 13, fontWeight: 600, cursor: "pointer", boxShadow: clave === k ? "0 1px 3px rgba(0,0,0,.18)" : "none" }}>{t}</button>
        ))}
      </div>

      <div className="an-grid-resultado">
      <div style={{ background: C.fondo, border: `1px solid ${C.borde}`, borderRadius: 16, padding: "16px 18px", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: C.suave, letterSpacing: 0.5 }}>LO QUE ME QUEDA</span>
          <InfoTip titulo="Cómo se calcula">
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {r.ventas > 0 && <div>{Math.round(r.cobertura * 100)}% de lo vendido tiene costo anotado.</div>}
              <div>La nómina cuenta los turnos con salida marcada.</div>
              <div>{r.cuantosGastos > 0 ? `Los gastos son los ${r.cuantosGastos} anotados en caja como «Gasto del negocio».` : "Los gastos son los que anotas en la caja como «Gasto del negocio»."}</div>
              <div>No incluye arriendo, servicios ni impuestos (la app no los conoce). Los pagos a proveedores y los retiros tampoco se restan: las compras ya están en el costo de los productos y un retiro no es un gasto.</div>
            </div>
          </InfoTip>
        </div>
        <div style={{ fontSize: 34, fontWeight: 800, fontVariantNumeric: "tabular-nums", color: !listo ? C.suave : r.quedan >= 0 ? C.verde : C.rojo }}>{listo ? money(r.quedan) : sinLeer ? money(r.quedan) : "Calculando…"}</div>
        {listo && r.quedaPct !== null && <div style={{ fontSize: 13, color: C.suave }}>{Math.round(r.quedaPct)}% de lo vendido</div>}
      </div>

      <div style={{ background: C.fondo, border: `1px solid ${C.borde}`, borderRadius: 16, padding: "4px 18px 8px", marginBottom: 12 }}>
        <Fila a="Ventas (sin propinas, con descuentos)" b={r.ventas} />
        <Fila menos a="Costo de los productos vendidos" b={r.costoProductos} />
        <Fila a="Margen sobre productos" b={r.margenProductos} fuerte />
        <Fila menos a="Nómina del período" b={r.nomina} />
        <Fila menos a="Gastos del negocio" b={r.gastos} />
        {r.comision > 0 && <Fila menos a="Comisión datáfono" b={r.comision} />}
      </div>
      </div>

      {listo && r.ventas > 0 && (
        <div className="despliega" style={{ padding: "14px 16px 6px", marginBottom: 12, borderRadius: 18, background: C.fondo, border: `1px solid ${C.borde}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
            <span style={{ flex: 1, fontWeight: 700, color: C.texto }}>Bolsillos del período</span>
            <InfoTip titulo="Bolsillos">Insumos: costo de lo vendido. Operativo: nómina, gastos, datáfono y gastos fijos por día. Ganancia: lo que sobra. No es el saldo que tienes guardado.</InfoTip>
          </div>
          <div aria-hidden="true" style={{ display: "flex", gap: 3, height: 8, borderRadius: 8, overflow: "hidden", marginBottom: 6 }}>
            {[[r.bolsillos.insumos, C.oro], [r.bolsillos.operativo, C.suave], [r.bolsillos.ganancia, C.verde]].map(([v, color], i) => (
              <span key={i} style={{ flexGrow: Math.max(0, v), background: color, transition: "flex-grow .5s cubic-bezier(.32,.72,0,1)" }} />
            ))}
          </div>
          <Fila a="Insumos" b={r.bolsillos.insumos} color={C.oro} />
          <Fila a="Operativo" b={r.bolsillos.operativo} />
          <Fila a="Ganancia" b={r.bolsillos.ganancia} color={r.bolsillos.ganancia < 0 ? C.rojo : C.verde} fuerte />
          {r.bolsillos.sinClasificar > 0.5 && <Fila a="Sin clasificar (sin costo)" b={r.bolsillos.sinClasificar} />}
        </div>
      )}

      {sinLeer && (
        <div className="an-nota" style={{ color: C.oro, marginBottom: 8 }}>No se pudieron leer las horas ni las tarifas: la nómina no está incluida. Publica las reglas más recientes de Firebase.</div>
      )}
      {listo && r.ventas > 0 && r.cobertura < 0.9 && (
        <div className="an-nota" style={{ color: C.oro, marginBottom: 8 }}>Solo el {Math.round(r.cobertura * 100)}% de lo vendido tiene costo. Lo que te queda puede ser MENOR de lo que ves aquí. Anota los costos en la pestaña Costos.</div>
      )}
      {listo && r.personasSinTarifa > 0 && (
        <div className="an-nota" style={{ color: C.oro, marginBottom: 8 }}>{r.personasSinTarifa} {r.personasSinTarifa === 1 ? "persona trabajó pero no tiene" : "personas trabajaron pero no tienen"} tarifa: su pago cuenta como $0. Ponla en Horas del equipo → la persona → Tarifas.</div>
      )}
      {listo && r.turnosSinSalida > 0 && (
        <div className="an-nota" style={{ color: C.oro, marginBottom: 8 }}>{r.turnosSinSalida} {r.turnosSinSalida === 1 ? "turno no tiene" : "turnos no tienen"} la salida marcada y no {r.turnosSinSalida === 1 ? "suma" : "suman"} a la nómina todavía.</div>
      )}
      {listo && r.trabajandoAhora > 0 && clave !== "pasado" && (
        <div className="an-nota suave" style={{ marginBottom: 8 }}>{r.trabajandoAhora} {r.trabajandoAhora === 1 ? "persona sigue trabajando" : "personas siguen trabajando"}: su pago entra cuando marque la salida.</div>
      )}
      <div className="barra-acciones">
        <CopiarResumen texto={() => armarTexto("Lo que me queda · " + (PERIODOS.find((x) => x[0] === clave) || [])[1], null, [["Resultado", [["Ventas (sin propinas)", money(r.ventas)], ["Costo de productos", "−" + money(r.costoProductos)], ["Margen sobre productos", money(r.margenProductos)], ["Nómina", "−" + money(r.nomina)], ["Gastos del negocio", "−" + money(r.gastos)], ...(r.comision ? [["Comisión datáfono", "−" + money(r.comision)]] : []), ["Lo que me queda", money(r.quedan)]]]])} />
        <button type="button" className="copiar-resumen" onClick={imprimirResultado}><Printer size={14} /><span>Imprimir / PDF</span></button>
      </div>
    </>
  );
}
