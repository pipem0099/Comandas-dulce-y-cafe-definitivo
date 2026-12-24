import React, { useState, useEffect, useRef } from "react";
import { Plus, Minus, Clock, UserCircle2, Printer } from "lucide-react";
import { imprimir } from "../impresion.jsx";
import { HojaReporte } from "../hojas.jsx";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { money } from "../logica.js";
import { MontoSigno, FilaTabs, FilaDato } from "../componentes/Comunes.jsx";
import { InfoTip } from "../componentes/InfoTip.jsx";
import { NumeroAnimado } from "../movimiento.jsx";
import { horaCorta, horasDesdeApertura } from "../horas.js";
import { styles } from "../estilos.js";
import { cuentaGranTotal, cuentaOrders, dateTimeLabel, tieneRol } from "../utilidades.js";
import { pagosDe } from "../dinero.js";
import { ReportesExtra, SeccionR } from "./ReportesExtra.jsx";
import { DetalleVentaHoja } from "../componentes/DetalleVentaHoja.jsx";
import { PanelPropinas } from "./PanelPropinas.jsx";
import { comisionDatafono } from "../finanzas/datafono.js";
import { QuedaDelPeriodo } from "./QuedaDelPeriodo.jsx";
import { FilaFin } from "../componentes/FilaFin.jsx";
import { CopiarResumen, armarTexto } from "../componentes/CopiarResumen.jsx";
import { HojaLiquidacion } from "./hojasLiquidacion.jsx";
import { comparativaPeriodo, limitesDeRango, ventasPorHora, ventasPorProducto, productosTop, ventasPorMesero, totalesDelRango } from "../analiticaReportes.js";
import { prepararVentas, rentabilidad, rangosComparables, resumenPeriodo, comparar } from "../analitica.js";

/* ---------------- Reportes ---------------- */

const RANGOS = [["hoy", "Hoy"], ["semana", "7 días"], ["mes", "30 días"], ["mesActual", "Este mes"], ["mesPasado", "Mes pasado"]];

export function ReportesView({ turnos, equipo, mesas, onVerDia, onVerProducto, onVerCategoria, incrustado = false, cuentas: cuentasVivas, orders: ordersVivos, menu, insumos = [], usuarioActual, onIr, config, cuentasParaHistorial, ordersParaHistorial, historialCompleto, cargarHistorialCompleto }) {
  const [rango, setRango] = useState("hoy");
  // Lo de "en vivo" solo trae los últimos ~35 días: para el mes pasado se pide el historial completo (una sola vez).
  const necesitaHistorial = rango === "mesPasado" || rango === "mesActual" || rango === "mes";   // también para comparar con el período anterior
  useEffect(() => { if (necesitaHistorial && cargarHistorialCompleto) cargarHistorialCompleto(); }, [necesitaHistorial, cargarHistorialCompleto]);
  const cuentas = necesitaHistorial && cuentasParaHistorial ? cuentasParaHistorial : cuentasVivas;
  const orders = necesitaHistorial && ordersParaHistorial ? ordersParaHistorial : ordersVivos;
  const esAdmin = tieneRol(usuarioActual, "admin");

  // Rangos: hoy · últimos 7 días · últimos 30 días · este mes (calendario) · mes pasado (calendario)
  const [desde, hasta] = limitesDeRango(rango);
  const nombreMes = (fecha) => { const s = fecha.toLocaleDateString("es-CO", { month: "long", year: "numeric" }); return s.charAt(0).toUpperCase() + s.slice(1); };
  const etiquetaRango = rango === "hoy" ? "Hoy" : rango === "semana" ? "Últimos 7 días" : rango === "mes" ? "Últimos 30 días" : rango === "mesActual" ? nombreMes(new Date()) : nombreMes(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1));
  const fechaCorta = (ts) => new Date(ts).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
  const rangoTexto = rango === "hoy" ? fechaCorta(Date.now()) : `Del ${fechaCorta(desde)} al ${fechaCorta(Math.min(hasta - 1, Date.now()))}`;
  const pagadasRango = cuentas.filter((c) => c.estado === "pagada" && c.pagadaTs >= desde && c.pagadaTs < hasta);
  const costoPorId = Object.fromEntries(menu.map((m) => [m.id, m.cost || 0]));

  // Tiempo promedio de cocina: de cuando se envió el pedido a cuando se marcó "listo".
  const ordenesConTiempo = orders.filter((o) => o.ts >= desde && o.ts < hasta && o.listoTs && o.estado !== "cancelado");
  const tiempoPromedioMin = ordenesConTiempo.length > 0
    ? Math.round(ordenesConTiempo.reduce((s, o) => s + (o.listoTs - o.ts), 0) / ordenesConTiempo.length / 60000)
    : null;

  const porHora = ventasPorHora(pagadasRango, orders);
  // Las barras empiezan a la hora en que abre el negocio y usan la hora local (4 p. m.), no 00:00–23:00.
  const dataHora = horasDesdeApertura(Array.from({ length: 24 }, (_, h) => porHora[h] || 0)).map((h) => ({ hora: horaCorta(h), total: porHora[h] || 0 }));

  const { mapa: productoMap, venta: ventaProductos } = ventasPorProducto(pagadasRango, orders);
  // Margen: el costo sale de la venta, de la receta o del % estimado por categoría (src/analitica.js). Lo que no tiene
  // costo NO se cuenta como costo 0 (inventaba margen) y los descuentos se restan del margen.
  const rentab = rentabilidad(prepararVentas(pagadasRango, orders), menu, { insumos, plantilla: (config && config.margenActivo && config.plantillaCostos) || {} });
  const huboCostosCargados = rentab.ventaConCosto > 0;
  const costoProductos = rentab.ventaConCosto - rentab.margenTotal;
  const productoPorNombre = Object.fromEntries((menu || []).map((m) => [m.name, m]));
  const topProductos = productosTop(productoMap, 5);
  const margenRango = rentab.margenTotal;
  const margenPct = rentab.margenPct !== null ? Math.round(rentab.margenPct) : 0;
  const aprox = rentab.hayEstimado ? "~" : "";
  const coberturaPct = Math.round(rentab.cobertura * 100);
  // Comparación con el mismo momento del período anterior (solo "hoy" y "7 días": caben en lo que ya está cargado en vivo;
  // para el mes está la pantalla Análisis y control, que carga todo el historial).
  const claveCmp = rango === "hoy" ? "hoy" : rango === "semana" ? "semana" : null;
  let cmpInfo = null;
  if (esAdmin && claveCmp) {
    const todas = prepararVentas(cuentasVivas, ordersVivos); const rc = rangosComparables(claveCmp);
    cmpInfo = { ...comparar(resumenPeriodo(todas, rc.A), resumenPeriodo(todas, rc.B)), etiqueta: rc.etiqueta };
  }

  const { total: totalRango, propinas: propinasRango, descuentos: descuentosRango, bruto: cuentaBrutaRango } = totalesDelRango(pagadasRango, orders);
  const canceladasRango = cuentas.filter((c) => c.estado === "cancelada" && (c.montoCancelado || 0) > 0 && c.canceladaTs >= desde && c.canceladaTs < hasta);
  const totalCanceladoRango = canceladasRango.reduce((s, c) => s + (c.montoCancelado || 0), 0);

  // Lo cobrado en el período, separado por cómo pagaron (para liquidar: cuánto entró en efectivo, en transferencias y en tarjeta)
  const porMetodo = { efectivo: { monto: 0, n: 0 }, transferencia: { monto: 0, n: 0 }, tarjeta: { monto: 0, n: 0 }, otro: { monto: 0, n: 0 } };
  pagadasRango.forEach((c) => pagosDe(c).forEach((p) => {
    const k = porMetodo[p.metodoPago] ? p.metodoPago : "otro";
    porMetodo[k].monto += Number(p.monto) || 0; porMetodo[k].n += 1;
  }));
  // Movimientos de caja del período (gastos, pagos a proveedores, retiros, ingresos): mueven el efectivo
  let salidasCaja = 0, entradasCaja = 0;
  (turnos || []).forEach((t) => Object.values((t && t.movimientos) || {}).forEach((m) => {
    if (!m || m.anulado || !(m.ts >= desde && m.ts < hasta)) return;
    if (m.tipo === "salida") salidasCaja += Number(m.monto) || 0; else if (m.tipo === "entrada") entradasCaja += Number(m.monto) || 0;
  }));
  const efectivoEnCaja = porMetodo.efectivo.monto - salidasCaja + entradasCaja;
  const totalMetodos = Object.values(porMetodo).reduce((s, m) => s + m.monto, 0);

  const meserosOrdenados = ventasPorMesero(pagadasRango, orders);
  const [detalleVenta, setDetalleVenta] = useState(null);   // { cat } o { nombre }: categoría o producto abierto en una hoja (no saca de la pantalla)
  const propinasRef = useRef(null);   // lo que muestra el panel de propinas (para el reporte impreso)

  const imprimirReporte = () => imprimir(
    <HojaReporte etiqueta={etiquetaRango} rangoTxt={rangoTexto} pagadas={pagadasRango} orders={orders} canceladas={canceladasRango} costoPorId={costoPorId} rentab={rentab}
      tiempoCocina={tiempoPromedioMin !== null ? { min: tiempoPromedioMin, n: ordenesConTiempo.length } : null} config={config} usuario={usuarioActual}
      comparativa={!necesitaHistorial || historialCompleto ? comparativaPeriodo(rango, cuentas, orders) : null} propinasReparto={esAdmin ? propinasRef.current : null} />
  );

  const imprimirLiquidacion = () => imprimir(
    <HojaLiquidacion config={config} usuario={usuarioActual} d={{
      etiqueta: etiquetaRango, rangoTxt: rangoTexto, bruto: cuentaBrutaRango, descuentos: descuentosRango, neta: totalRango - propinasRango,
      hayCosto: huboCostosCargados, costo: costoProductos, margen: margenRango, margenPct, aprox, canceladasN: canceladasRango.length, canceladasMonto: totalCanceladoRango,
      efectivo: porMetodo.efectivo.monto, salidas: salidasCaja, entradas: entradasCaja, efectivoNeto: efectivoEnCaja, transferencias: porMetodo.transferencia.monto,
      tarjeta: porMetodo.tarjeta.monto, otros: porMetodo.otro.monto, propinas: propinasRango, totalCobrado: totalMetodos,
    }} />
  );

  // Dato ganador de cada bloque plegable (se ve sin abrirlo)
  const horaPico = Object.entries(porHora).sort((x, y) => y[1] - x[1])[0];
  const resumenes = {
    cuando: horaPico && horaPico[1] > 0 ? `Hora pico: ${horaCorta(Number(horaPico[0]))} · ${money(horaPico[1])}` : undefined,
    que: topProductos.length ? `Top: ${topProductos[0][0]} · ${money(topProductos[0][1].subtotal)}` : undefined,
    quien: meserosOrdenados.length ? `Top: ${meserosOrdenados[0][0]} · ${money(meserosOrdenados[0][1].total)}` : undefined,
  };

  return (
    <div className={incrustado ? undefined : "ancho ancho-admin"} style={incrustado ? undefined : styles.menuScroll}>
      <FilaTabs className="no-imprimir" style={{ ...styles.cajaTabSwitch, padding: "0 0 12px" }}>
        {RANGOS.map(([id, texto]) => (
          <button key={id} style={{ ...styles.cajaTabBtn, ...(rango === id ? styles.cajaTabBtnActive : {}) }} aria-current={rango === id ? "true" : undefined} onClick={() => setRango(id)}>{texto}</button>
        ))}
        {esAdmin && <button data-atajo="imprimir" style={styles.exportLink} onClick={imprimirReporte}><Printer size={15} />Imprimir</button>}
      </FilaTabs>

      {necesitaHistorial && !historialCompleto && <div style={styles.cargandoHistBox}><span>Cargando el historial…</span></div>}

      <div style={styles.cajaTotalCard}>
        <span style={styles.cajaTotalLabel}>Total vendido</span>
        <span style={styles.cajaTotalValue}><NumeroAnimado valor={totalRango} formato={money} /></span>
        <span style={styles.turnoEsperadoLabel}>{pagadasRango.length} {pagadasRango.length === 1 ? "cuenta" : "cuentas"} · {money(propinasRango)} en propinas (venta sin propinas: {money(totalRango - propinasRango)})</span>
        {cmpInfo && cmpInfo.nivel !== "sin-base" && (
          <span style={{ fontSize: 12.5, fontWeight: 700, color: cmpInfo.nivel === "sube" ? "#7BD88F" : cmpInfo.nivel === "baja" ? "#FF8A75" : "#9BA4B0" }}>
            {cmpInfo.nivel === "igual" ? "≈ igual" : `${cmpInfo.pct > 0 ? "▲" : "▼"} ${Math.round(Math.abs(cmpInfo.pct))}%`} {cmpInfo.etiqueta}
          </span>
        )}
        {esAdmin && huboCostosCargados && (
          <div style={styles.margenRow}>
            <span>Margen {rentab.hayEstimado ? "estimado" : "bruto"}: <b>{aprox}{money(margenRango)}</b> ({margenPct}%){coberturaPct < 100 ? ` · costos conocidos en el ${coberturaPct}% de la venta` : ""}</span>
          </div>
        )}
      </div>
      {esAdmin && huboCostosCargados && <QuedaDelPeriodo comision={comisionDatafono(pagadasRango, config && config.finanzas && config.finanzas.tarifas)} margen={margenRango} cobertura={rentab.cobertura} turnos={turnos || []} desde={desde} hasta={hasta} ahora={Date.now()} titulo={etiquetaRango ? String(etiquetaRango).toUpperCase() : "GANANCIA"} />}
      {esAdmin && !huboCostosCargados && ventaProductos > 0 && (
        <div className="rep-sin-costo">
          <div className="rep-sin-costo-texto">Agrégale costo a tus productos para ver aquí el margen de este período.</div>
          {onIr && <button className="rep-sin-costo-btn" onClick={() => onIr("menu")}>Ir a Menú</button>}
        </div>
      )}

      {esAdmin && (
        <>
          <div style={{ ...styles.catLabel, marginTop: 16, display: "flex", alignItems: "center", gap: 2 }}>RESUMEN DE VENTA Y MARGEN
            <InfoTip titulo="Venta neta y margen">La venta neta es el consumo menos descuentos y cortesías, sin propinas. El margen es lo que queda después de restar el costo de los productos vendidos{rentab.hayEstimado ? " (parte del costo es estimado)" : ""}.</InfoTip>
          </div>
          <div style={styles.turnoBox}>
            <FilaFin a="Venta bruta (antes de descuentos)" b={money(cuentaBrutaRango)} />
            <FilaFin a="Descuentos y cortesías" b={<MontoSigno valor={descuentosRango} signo="−" />} />
            <FilaFin total a="Venta neta" b={<NumeroAnimado valor={totalRango - propinasRango} formato={money} />} />
            {huboCostosCargados && (
              <>
                <FilaFin a="Costo de productos vendidos" b={`−${money(costoProductos)}`} />
                <FilaFin total a={`Margen real · ${margenPct}%`} b={`${aprox}${money(margenRango)}`} />
              </>
            )}
            <FilaFin a={`Cuentas canceladas sin cobrar (${canceladasRango.length})`} b={money(totalCanceladoRango)} color={canceladasRango.length > 0 ? "var(--c-c1442d-t)" : undefined} />
            {Math.abs(totalMetodos - totalRango) > 1 && totalMetodos > 0 && (
              <FilaFin a="Por cobrar o sin registrar" b={money(Math.abs(totalMetodos - totalRango))} color="var(--c-b98a2e-t)" sub="Cuentas con saldo pendiente o pagos sin registrar" />
            )}
          </div>
        </>
      )}

      {esAdmin && totalMetodos > 0 && (
        <>
          <div style={{ ...styles.catLabel, marginTop: 16, display: "flex", alignItems: "center", gap: 2 }}>LIQUIDACIÓN · DÓNDE ESTÁ LA PLATA
            <InfoTip titulo="Cómo se calcula">El efectivo no cuenta la base con la que se abrió cada caja. La tarjeta es lo cobrado: el banco suele descontar su comisión al abonar.</InfoTip>
          </div>
          <div style={styles.turnoBox}>
            {[["efectivo", "Efectivo"], ["transferencia", "Transferencias"], ["tarjeta", "Tarjeta"], ["otro", "Otros"]].filter(([k]) => porMetodo[k].monto > 0 || k !== "otro").map(([k, t]) => (
              <FilaFin key={k} a={t} sub={`${porMetodo[k].n} ${porMetodo[k].n === 1 ? "pago" : "pagos"} · ${Math.round((porMetodo[k].monto / totalMetodos) * 100)}%`} b={money(porMetodo[k].monto)} />
            ))}
            <FilaFin total a="Total cobrado (con propinas)" b={money(totalMetodos)} />
            <div style={{ ...styles.catLabel, margin: "12px 0 2px" }}>EN LA CAJA</div>
            <FilaFin a="Efectivo cobrado" b={money(porMetodo.efectivo.monto)} />
            <FilaFin a="Salidas de caja (gastos, proveedores, retiros)" b={<MontoSigno valor={salidasCaja} signo="−" />} />
            {entradasCaja > 0 && <FilaFin a="Ingresos a la caja" b={<MontoSigno valor={entradasCaja} signo="+" positivo />} />}
            <FilaFin total a="Efectivo neto en caja" b={money(efectivoEnCaja)} />
            <FilaFin a="En el banco (transferencias)" b={money(porMetodo.transferencia.monto)} />
            <FilaFin a="Por llegar del datáfono (tarjeta)" b={money(porMetodo.tarjeta.monto)} />
          </div>
          <div className="barra-acciones">
            <CopiarResumen texto={() => armarTexto("Liquidación " + etiquetaRango, rangoTexto, [
              ["Venta", [["Venta bruta", money(cuentaBrutaRango)], ["Descuentos", "−" + money(descuentosRango)], ["Venta neta", money(totalRango - propinasRango)], huboCostosCargados && ["Costo de productos", "−" + money(costoProductos)], huboCostosCargados && ["Margen", aprox + money(margenRango) + " (" + margenPct + "%)"], ["Canceladas sin cobrar (" + canceladasRango.length + ")", money(totalCanceladoRango)]]],
              ["Dónde está la plata", [["Efectivo cobrado", money(porMetodo.efectivo.monto)], ["Salidas de caja", "−" + money(salidasCaja)], entradasCaja > 0 && ["Ingresos a caja", "+" + money(entradasCaja)], ["Efectivo neto en caja", money(efectivoEnCaja)], ["En banco (transferencias)", money(porMetodo.transferencia.monto)], ["Por llegar (datáfono)", money(porMetodo.tarjeta.monto)], ["Total cobrado (con propinas)", money(totalMetodos)]]],
            ])} />
            <button type="button" className="copiar-resumen" onClick={imprimirLiquidacion}><Printer size={14} /><span>Imprimir / PDF</span></button>
          </div>
        </>
      )}

      {esAdmin ? (
        <PanelPropinas cuentasRango={cuentas} cuentasTodas={historialCompleto ? cuentasParaHistorial : cuentas} turnos={turnos || []} equipo={equipo || []} usuarioActual={usuarioActual}
          desde={desde} hasta={hasta} etiquetaRango={etiquetaRango} historialListo={!!historialCompleto} cargarHistorialCompleto={cargarHistorialCompleto} onResumen={(r) => { propinasRef.current = r; }} />
      ) : (
        <>
          <div style={styles.catLabel}>PROPINAS DEL PERÍODO</div>
          <div style={styles.turnoBox}><div style={styles.closeConfirmText}>{money(propinasRango)} en propinas en este rango.</div></div>
        </>
      )}

      {tiempoPromedioMin !== null && (
        <div style={styles.tiempoCocinaBox}>
          <Clock size={14} color="var(--btn2-mute)" />
          <span>Tiempo promedio de cocina: <b>{tiempoPromedioMin} min</b> ({ordenesConTiempo.length} pedidos)</span>
        </div>
      )}

      <div key={rango} className="tab-anim">
      {(() => {
        const grafico = (
          <>
      <div style={{ ...styles.catLabel, marginTop: 18 }}>VENTAS POR HORA</div>
      <div style={styles.chartBox}>
        {dataHora.length === 0 || totalRango === 0 ? (
          <div style={styles.cajaEmptyText}>Sin ventas en este rango todavía.</div>
        ) : (
          <div style={{ overflowX: "auto" }} tabIndex={0} aria-label="Gráfico de ventas por hora; desliza para ver todas las horas">
            <div style={{ minWidth: Math.max(300, 68 + dataHora.length * 46) }}>
          <ResponsiveContainer width="100%" height={220}>
              <BarChart data={dataHora} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                <defs>
                  <linearGradient id="gradVentasHora" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.3} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="0" stroke="var(--grid-line)" />
                <XAxis dataKey="hora" axisLine={false} tickLine={false} tickMargin={8} interval={0} tick={{ fontSize: 11, fill: "var(--c-8a8272-t)" }} />
                <YAxis axisLine={false} tickLine={false} width={40} tick={{ fontSize: 11, fill: "var(--c-8a8272-t)" }} tickFormatter={(v) => (v >= 1000 ? `${v / 1000}k` : v)} />
                <Tooltip cursor={{ fill: "var(--grid-line)" }} formatter={(v) => money(v)} contentStyle={{ fontSize: 12, borderRadius: 10, background: "var(--c-fffdf8-b)", border: "1px solid var(--btn2-line)", color: "var(--c-242019-t)", boxShadow: "var(--shadow-float)" }} />
                <Bar dataKey="total" fill="url(#gradVentasHora)" radius={[4, 4, 0, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
          </>
        );
        const top5 = (
          <>
      <SeccionR inicialAbierto titulo="TOP 5 PRODUCTOS" nota="Toca un producto para ver cuánto se vendió." resumen={topProductos.length ? `${topProductos[0][0]} · ${topProductos[0][1].qty} ${topProductos[0][1].qty === 1 ? "vendido" : "vendidos"}` : undefined}>
        {topProductos.length === 0 ? (
          <div style={styles.cajaEmptyText}>Sin datos todavía.</div>
        ) : (
          topProductos.map(([name, p], i) => (
            <FilaDato key={name} nombre={name} detalle={`${p.qty} ${p.qty === 1 ? "vendido" : "vendidos"}`} valor={`${money(p.subtotal)} ›`} ultima={i === topProductos.length - 1}
              onClick={() => setDetalleVenta({ nombre: name })} />
          ))
        )}
      </SeccionR>
          </>
        );
        const meseros = (
          <>
      <SeccionR titulo="VENTAS POR MESERO" resumen={meserosOrdenados.length ? `${meserosOrdenados.length} ${meserosOrdenados.length === 1 ? "mesero" : "meseros"} · ${money(meserosOrdenados.reduce((t, [, d]) => t + d.total, 0))}` : undefined}>
        {meserosOrdenados.length === 0 ? (
          <div style={styles.cajaEmptyText}>Sin datos todavía.</div>
        ) : (
          meserosOrdenados.map(([nombre, d], i) => (
            <FilaDato key={nombre} nombre={nombre} detalle={`${d.cuentas} ${d.cuentas === 1 ? "cuenta" : "cuentas"}${d.propinas > 0 ? ` · ${money(d.propinas)} propina` : ""}`} valor={money(d.total)} ultima={i === meserosOrdenados.length - 1} />
          ))
        )}
      </SeccionR>
          </>
        );
        return (
          <ReportesExtra rango={rango} pagadas={pagadasRango} orders={orders} menu={menu} cuentasBase={cuentas} ordersBase={orders}
            historialListo={!necesitaHistorial || !!historialCompleto} onVerDia={onVerDia} onAbrirCategoria={(cat) => setDetalleVenta({ cat })} mesas={mesas} config={config} usuarioActual={usuarioActual}
            grafico={grafico} top5={top5} meseros={meseros} resumenes={resumenes} />
        );
      })()}
      </div>
      {detalleVenta && (
        <DetalleVentaHoja filtro={detalleVenta} pagadas={pagadasRango} orders={orders} menu={menu} etiquetaPeriodo={etiquetaRango} onCerrar={() => setDetalleVenta(null)}
          onIrMenu={detalleVenta.cat !== undefined
            ? (onVerCategoria && detalleVenta.cat !== "Sin categoría" ? () => onVerCategoria(detalleVenta.cat) : undefined)
            : (onVerProducto && productoPorNombre[detalleVenta.nombre] ? () => onVerProducto(productoPorNombre[detalleVenta.nombre].id) : undefined)} />
      )}
    </div>
  );
}
