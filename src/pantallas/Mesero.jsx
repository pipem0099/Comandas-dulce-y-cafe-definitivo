import { HojaMoverProductos } from "../componentes/HojaMoverProductos.jsx";
import React, { useState, useEffect, useRef, useMemo } from "react";
import { BotonAsync } from "../componentes/BotonAsync.jsx";
import { Printer, Plus, Minus, Send, Check, Pencil, Ban, AlertTriangle, Users, ArrowRightLeft, Volume2, VolumeX, MessageSquarePlus, PencilLine, Bike, Phone, MapPin, Search, X, Trash2, Repeat, MoreHorizontal, RotateCcw, Utensils, Link2, CheckCircle2, ChevronRight } from "lucide-react";
import { avisar } from "../avisos.jsx";
import { actualizarCuenta, registrarAuditoria, ahoraServidor } from "../firebase.js";
import { parcharCuenta, avisarFalloGuardado } from "../cuentasOps.js";
import { idCuentaNueva } from "../cobros.js";
import { orderTotal, pagosDe } from "../dinero.js";
import { vibrar } from "../theme.js";
import { getUmbrales, useAhora } from "../tiempos.js";
import { estacionDeLinea, claveLinea, precioUnitario, costoUnitario, modsTexto, itemNombre, tieneOpciones, estacionDe, consumoDeItems, difConsumo, negar, faltaStock, TIPO_META, esExterna, etiquetaExterna, uid, money, pedidoEditable, MENSAJE_PEDIDO_LISTO } from "../logica.js";
import { ModalOpciones, NuevoPedidoExterno } from "../extras.jsx";
import { mostrarNotificacionSistema, playBeep, leerSonido, leerAvisosMesero } from "../avisos.js";
import { AvisoActivarNotificaciones, Chevron, Segmentado } from "../componentes/Comunes.jsx";
import { Transicion, HojaAcciones } from "../movimiento.jsx";
import { STATE_META } from "../constantes.js";
import { styles } from "../estilos.js";
import { PlanoSalon } from "../pantallas/Mesas.jsx";
import { tieneRol, cuentaItemCount, itemsAgregados, NOMBRES_EXTERNOS, faltaEntregar, conProgreso, cuentaCubre, cuentaDeMesa, cuentaOrders, cuentaSubtotal, dayKey, esPorLiberar, itemListos, itemServidos, mesaMatch, mesaNombre, porServir, timeLabel } from "../utilidades.js";

import { Hoja } from "../componentes/Hoja.jsx";
import { LineaEstados, PASOS, pasoDe } from "./mesero/LineaEstados.jsx";
import { HojaGestionMesa } from "./mesero/HojaGestionMesa.jsx";
import { HojaComanda } from "./mesero/HojaComanda.jsx";
import { ParaServirAhora } from "./mesero/ParaServirAhora.jsx";
import { GrillaMesas } from "./mesero/GrillaMesas.jsx";
import { ExternosLista } from "./mesero/ExternosLista.jsx";
import { SelectorPisos } from "./mesero/SelectorPisos.jsx";
import { HojaLiberarMesa } from "./mesero/HojaLiberarMesa.jsx";
import { HojaAvisosMesero } from "./mesero/HojaAvisosMesero.jsx";
import { DestinoPedido, DESTINO_INICIAL, destinoCompleto, resumenDestino } from "../componentes/DestinoPedido.jsx";
import { getPisos, nombrePiso, pisoIdDeMesa, pisoDeMesaId, mesasDelPiso, planoDe, pisoPrepDeLinea, pisoEntregaDeLinea } from "../pisos.js";
import { getEstaciones } from "../logica.js";
import { impresora } from "../termica/impresora.js";
import { servicioComandas } from "../termica/imprimirComandas.js";
import { imprimeAlEnviar, numeroRonda, ajusteDePedido } from "../termica/comandaMesero.js";
/* ---------------- MESERO ---------------- */

/**
 * Qué cambió entre la versión enviada y la nueva, para avisar a cocina:
 *  · textos: frases cortas para el aviso ("Se quitó 1× Fresas", "Cambió de producto: …")
 *  · detalle: lo que cocina verá TACHADO en el pedido (quitado / cambió de producto)
 *  · items: los productos nuevos que reemplazan a otro quedan marcados con "cambioDe"
 * Un producto quitado + un producto nuevo en la misma modificación se cuenta como "cambió de producto".
 */
function analizarCambios(antes, despues) {
  const previos = new Map(antes.map((i) => [i.id, i]));
  const textos = []; const quitados = []; const agregados = [];
  despues.forEach((it) => {
    const p = previos.get(it.id);
    if (!p) agregados.push(it);
    else if (it.qty < p.qty) { textos.push(`${itemNombre(it)}: ${p.qty} → ${it.qty}`); quitados.push({ ...p, qty: p.qty - it.qty }); }
    else if (it.qty > p.qty) textos.push(`${itemNombre(it)}: ${p.qty} → ${it.qty}`);
    else if ((it.nota || "") !== (p.nota || "")) textos.push(`${itemNombre(it)}: nota cambió`);
    previos.delete(it.id);
  });
  previos.forEach((p) => quitados.push(p));
  const ts = Date.now(); const detalle = []; const marcas = new Map();
  quitados.forEach((q, i) => {
    const a = agregados[i];
    if (a) {
      textos.push(`Cambió de producto: ${q.qty}× ${itemNombre(q)} → ${a.qty}× ${itemNombre(a)}`);
      detalle.push({ ts, tipo: "cambio", name: itemNombre(q), qty: q.qty, estacion: q.estacion || "", ...(q.pisoPrep ? { pisoPrep: q.pisoPrep } : {}), aName: itemNombre(a), aQty: a.qty });
      marcas.set(a.id, itemNombre(q));
    } else {
      textos.push(`Se quitó ${q.qty}× ${itemNombre(q)}`);
      detalle.push({ ts, tipo: "quito", name: itemNombre(q), qty: q.qty, estacion: q.estacion || "", ...(q.pisoPrep ? { pisoPrep: q.pisoPrep } : {}) });
    }
  });
  agregados.slice(quitados.length).forEach((a) => textos.push(`Nuevo: ${a.qty}× ${itemNombre(a)}`));
  return { textos, detalle, items: despues.map((it) => (marcas.has(it.id) ? { ...it, cambioDe: marcas.get(it.id) } : it)) };
}

const FRECUENTES = "★ Más pedidos";
export function MeseroView({ volverAMesas = 0, reservas = [], menu, orders, cuentas, usuarioActual, config, mesas, persistMesas, saveOrder, saveOrdersMap, saveCuenta, persistMenu, persistConfig, insumos, ajustarInventario }) {
  // Editar el menú, precios y mesas queda reservado al administrador — un
  // mesero normal no debería poder cambiar precios ni borrar productos.
  const meseroActual = usuarioActual.nombre;

  // ── Pisos: cada mesero ve un piso a la vez (el último que usó queda guardado en este dispositivo) ──
  // OJO: los hooks van SIEMPRE arriba, antes del `if (selectedMesa) return` de más abajo (si no, al abrir una mesa React se rompe)
  const ahoraServir = useAhora(30000);
  const umbralesServir = getUmbrales(config);
  const pisos = getPisos(config);
  const variosPisos = pisos.length > 1;
  const [pisoVistaSel, setPisoVistaSel] = useState(() => { try { return localStorage.getItem("comandas_piso_vista") || ""; } catch (e) { return ""; } });
  const pisoVista = variosPisos && pisos.some((p) => p.id === pisoVistaSel) ? pisoVistaSel : pisos[0].id;
  const elegirPisoVista = (id) => { setPisoVistaSel(id); try { localStorage.setItem("comandas_piso_vista", id); } catch (e) {} };
  const estaciones = getEstaciones(config);
  const hayEstaciones = estaciones.length > 1;

  // ── Destino del pedido: el mesero elige estación y pisos al enviar (se recuerda lo último que usó) ──
  const [destino, setDestinoEstado] = useState(() => { try { const d = JSON.parse(localStorage.getItem("comandas_destino") || "null"); return d ? { ...DESTINO_INICIAL, estacion: d.estacion || null, pisoPrep: d.pisoPrep || null, pisoEntrega: d.pisoEntrega || null } : DESTINO_INICIAL; } catch (e) { return DESTINO_INICIAL; } });
  const setDestino = (d) => { setDestinoEstado(d); try { localStorage.setItem("comandas_destino", JSON.stringify({ estacion: d.estacion, pisoPrep: d.pisoPrep, pisoEntrega: d.pisoEntrega })); } catch (e) {} };
  const [verDestino, setVerDestino] = useState(false);
  // lo recordado puede apuntar a una estación o piso que ya no existe: entonces se vuelve a preguntar
  const destinoNorm = {
    ...destino,
    estacion: destino.estacion === "auto" || estaciones.some((e) => e.id === destino.estacion) ? destino.estacion : null,
    pisoPrep: destino.pisoPrep === "mesa" || pisos.some((p) => p.id === destino.pisoPrep) ? destino.pisoPrep : null,
    pisoEntrega: destino.pisoEntrega === "mesa" || pisos.some((p) => p.id === destino.pisoEntrega) ? destino.pisoEntrega : null,
  };
  const necesitaDestino = hayEstaciones || variosPisos;
  const destinoListo = !necesitaDestino || destinoCompleto(destinoNorm, hayEstaciones, variosPisos);
  const destinoDeLinea = (m, key, mesaNum, heredar = null) => {
    if (heredar && (heredar.estacion || heredar.pisoPrep)) {
      const r = { estacion: heredar.estacion || estacionDe(m, config) };
      if (variosPisos) { r.pisoPrep = pisoPrepDeLinea(heredar, config); r.pisoEntrega = pisoEntregaDeLinea(heredar, config); }
      return r;
    }
    const pl = (destinoNorm.porLinea && destinoNorm.porLinea[key]) || {};
    const pisoMesa = pisoDeMesaId(mesas, mesaNum, config) || pisoVista;
    const est = pl.estacion || (destinoNorm.estacion && destinoNorm.estacion !== "auto" ? destinoNorm.estacion : null) || estacionDe(m, config);
    if (!variosPisos) return { estacion: est };
    return {
      estacion: est,
      pisoPrep: pl.pisoPrep || (destinoNorm.pisoPrep && destinoNorm.pisoPrep !== "mesa" ? destinoNorm.pisoPrep : pisoMesa),
      pisoEntrega: destinoNorm.pisoEntrega && destinoNorm.pisoEntrega !== "mesa" ? destinoNorm.pisoEntrega : pisoMesa,
    };
  };

  // Aviso sonoro para el mesero: cuando cocina marca "listo" un pedido de
  // alguna de SUS mesas todavía abiertas, suena y aparece un mensaje — así
  // no tiene que estar entrando a cada mesa a chequear si ya puede servir.
  const idsListosVistosRef = useRef(null);
  const [avisoListo, setAvisoListo] = useState(null);
  const [sonidoAviso, setSonidoAviso] = useState(leerSonido);      // sonido de ESTE dispositivo (el mismo que usa Cocina)
  const [avisosMesero, setAvisosMesero] = useState(leerAvisosMesero); // de qué mesas avisar
  const [verAvisos, setVerAvisos] = useState(false);
  const alcanceVistoRef = useRef(avisosMesero.alcance);
  // quien es administrador y no atiende mesas no tiene «mis mesas»: siempre ve todo lo que hay para servir
  const todasLasMesas = avisosMesero.alcance === "todas" || (tieneRol(usuarioActual, "admin") && !tieneRol(usuarioActual, "mesero"));
  const timerAvisoListo = useRef(null);
  useEffect(() => () => clearTimeout(timerAvisoListo.current), []);
  useEffect(() => {
    const vivaC = (c) => c.estado === "abierta" || faltaEntregar(c, cuentaOrders(orders, c.id));
    const misCuentaIds = new Set(cuentas.filter((c) => c.mesero === meseroActual && vivaC(c)).map((c) => c.id));
    const abiertasIds = new Set(cuentas.filter(vivaC).map((c) => c.id));
    const listosAhora = [];
    orders.forEach((o) => {
      if (o.estado === "cancelado" || !abiertasIds.has(o.cuentaId)) return;
      const mia = misCuentaIds.has(o.cuentaId);
      o.items.forEach((it, idx) => {
        // lo de otro mesero también suena si se preparó en OTRO piso y hay que entregarlo en el que estoy atendiendo
        const traspasoAqui = variosPisos && pisoEntregaDeLinea(it, config) === pisoVista && pisoPrepDeLinea(it, config) !== pisoVista;
        if (!mia && !traspasoAqui && !todasLasMesas) return;
        const n = itemListos(o, it) - itemServidos(o, it);
        // una "marca" por cada unidad lista sin servir, para detectar cuando sale una nueva
        for (let k = 1; k <= n; k++) listosAhora.push({ id: `${o.id}#${idx}#${itemServidos(o, it) + k}`, mesa: o.mesa, nombre: itemNombre(it) });
      });
    });
    const idsActuales = new Set(listosAhora.map((o) => o.id));
    // al cambiar «mis mesas» / «todas», lo que entra en el alcance ya estaba listo: no debe sonar como si fuera nuevo
    if (alcanceVistoRef.current !== avisosMesero.alcance) { alcanceVistoRef.current = avisosMesero.alcance; idsListosVistosRef.current = null; }
    if (idsListosVistosRef.current === null) {
      idsListosVistosRef.current = idsActuales; // primera carga: no suena por lo que ya estaba listo antes
      return;
    }
    const nuevos = listosAhora.filter((o) => !idsListosVistosRef.current.has(o.id));
    idsListosVistosRef.current = idsActuales;
    if (nuevos.length > 0) {
      playBeep();
      try { if (navigator.vibrate) navigator.vibrate([120, 80, 120]); } catch (e) {}
      // "Mesa 3: 2× Limonada Natural" — qué mesa y qué producto, agrupando lo que salió junto
      const grupos = new Map();
      nuevos.forEach((u) => {
        const k = `${u.mesa}|${u.nombre}`;
        grupos.set(k, { mesa: u.mesa, nombre: u.nombre, n: (grupos.get(k)?.n || 0) + 1 });
      });
      const lista = [...grupos.values()];
      const partes = lista.slice(0, 3).map((g) => `${mesaNombre(mesas, g.mesa)}: ${g.n}× ${g.nombre}`);
      const texto = partes.join("  ·  ") + (lista.length > 3 ? `  · +${lista.length - 3} más` : "");
      const mesasUnicas = [...new Set(lista.map((g) => g.mesa))];
      setAvisoListo({ texto, mesa: mesasUnicas.length === 1 ? mesasUnicas[0] : null });
      mostrarNotificacionSistema("Para servir", texto);
      clearTimeout(timerAvisoListo.current);
      timerAvisoListo.current = setTimeout(() => setAvisoListo(null), 15000); // en un salón con ruido 7 s se pasaba de largo
    }
  }, [orders, cuentas, meseroActual, mesas, pisoVista, avisosMesero.alcance]);

  const [selectedMesa, setSelectedMesa] = useState(null);
  const [draft, setDraft] = useState({}); // { itemId: { qty, nota } }
  const [notaAbierta, setNotaAbierta] = useState(false); // la nota para cocina se muestra solo si se pide
  const [menuRonda, setMenuRonda] = useState(null);
  const [verPedidos, setVerPedidos] = useState(false); // lista de pedidos de la mesa: compacta por defecto
  const [note, setNote] = useState("");
  const [editingOrderId, setEditingOrderId] = useState(null);
  const [confirmCancelId, setConfirmCancelId] = useState(null);
  const [motivoCancel, setMotivoCancel] = useState(""); // por qué se cancela una ronda (queda en la bitácora)
  const [justSent, setJustSent] = useState(false);
  const [verComanda, setVerComanda] = useState(false);   // hoja con la comanda en limpio antes de enviar
  const [activeCat, setActiveCat] = useState(null);
  // Lo más pedido en las últimas 2 semanas (pestaña "★ Más pedidos") y las notas que más se repiten (atajos al anotar un producto)
  const { masPedidos, notasComunes } = useMemo(() => {
    const desde = Date.now() - 14 * 86400000;
    const porProd = {}, porNota = {}; // porNota: { idProducto: { nota: veces } }
    orders.forEach((o) => {
      if (o.estado === "cancelado" || !o.ts || o.ts < desde) return;
      o.items.forEach((it) => {
        const id = it.baseId || it.id;
        porProd[id] = (porProd[id] || 0) + (it.qty || 0);
        const n = (it.nota || "").trim();
        if (n && n.length <= 30) { const m = (porNota[id] = porNota[id] || {}); m[n] = (m[n] || 0) + 1; }
      });
    });
    const ids = Object.keys(porProd).sort((a, b) => porProd[b] - porProd[a]);
    const top = ids.map((id) => menu.find((m) => m.id === id)).filter((m) => m && !m.agotado).slice(0, 8);
    // Atajos de nota POR PRODUCTO: solo las que ya se repitieron al menos 2 veces en ese producto (una sola vez no basta)
    const notasPorProd = {};
    Object.keys(porNota).forEach((id) => { notasPorProd[id] = Object.keys(porNota[id]).filter((n) => porNota[id][n] >= 2).sort((a, b) => porNota[id][b] - porNota[id][a]).slice(0, 5); });
    return { masPedidos: top, notasComunes: notasPorProd };
  }, [orders, menu]);
  const [search, setSearch] = useState("");
  const [notingItemId, setNotingItemId] = useState(null);
  const [mesaAction, setMesaAction] = useState(null); // 'trasladar' | 'unir'
  const [pisoTraslado, setPisoTraslado] = useState(null); // piso donde se busca la mesa destino al trasladar
  const [mesasJuntas, setMesasJuntas] = useState([]); // mesas juntadas ANTES del primer pedido (aún sin cuenta)
  const [vistaMesas, setVistaMesas] = useState("grid"); // 'grid' | 'plano'
  const [modalItem, setModalItem] = useState(null);       // producto con opciones que se está personalizando
  const [lineaAbierta, setLineaAbierta] = useState(null); // { orderId, idx }: producto de un pedido con sus acciones rápidas abiertas
  const [cambiando, setCambiando] = useState(null);       // { orderId, idx, q }: eligiendo por cuál producto cambiarlo
  const [cambioOpc, setCambioOpc] = useState(null);       // cambio pendiente de elegir opciones (productos con opciones)
  const [nuevoExterno, setNuevoExterno] = useState(null); // 'llevar' | 'domicilio'

  const [liberarCuenta, setLiberarCuenta] = useState(null); // mesa ya pagada que se está por liberar
  const [menuMesa, setMenuMesa] = useState(null); // mesa a la que se le mantuvo pulsado: abre sus acciones rápidas
  const tocarMesa = (id) => {
    const c = cuentaDeMesa(cuentas, id);
    if (c && esPorLiberar(c)) setLiberarCuenta(c); else enterMesa(id);
  };
  const liberarMesa = async (c) => { await parcharCuenta(c.id, { liberada: true, liberadaTs: Date.now(), liberadaPor: meseroActual });
    setLiberarCuenta(null);
    avisar({ texto: `${mesaNombre(mesas, c.mesa)} liberada`, deshacer: () => parcharCuenta(c.id, { liberada: false, liberadaTs: null, liberadaPor: null }) });
  };
  const accionesMesa = (id) => {
    const c = cuentaDeMesa(cuentas, id);
    const abierta = c && c.estado === "abierta";
    return [
      { texto: c && !esPorLiberar(c) ? "Abrir cuenta" : "Abrir mesa", icono: Utensils, abre: true, onClick: () => tocarMesa(id) },
      abierta && { texto: "Trasladar a otra mesa", icono: ArrowRightLeft, abre: true, onClick: () => { enterMesa(id); setMesaAction("trasladar"); } },
      abierta && { texto: "Unir con otra mesa", icono: Link2, abre: true, onClick: () => { enterMesa(id); setMesaAction("unir"); } },
      c && esPorLiberar(c) && { texto: "Liberar mesa", icono: CheckCircle2, onClick: () => liberarMesa(c) },
    ];
  };
  const cuentaAbiertaDe = (mesaId) => cuentas.find((c) => cuentaCubre(c, mesaId) && c.estado === "abierta");

  const totalItems = Object.values(draft).reduce((a, b) => a + b.qty, 0);

  const resetDraft = () => { setDestinoEstado((d) => (d.porLinea && Object.keys(d.porLinea).length ? { ...d, porLinea: {} } : d)); setNotaAbierta(false); setMesasJuntas([]); setDraft({}); setNote(""); setEditingOrderId(null); setNotingItemId(null); };
  const [avisoOcupada, setAvisoOcupada] = useState(false);
  const mesaConfirmadaRef = useRef(null); // mesa a la que se llegó a propósito (trasladar/unir): no vuelve a preguntar «¿ocupada?»
  const [moviendo, setMoviendo] = useState(false);
  const enterMesa = (n) => { mesaConfirmadaRef.current = null; resetDraft(); setActiveCat(null); setSearch(""); setConfirmCancelId(null); setMesaAction(null); setSelectedMesa(n); };
  const exitMesa = () => { mesaConfirmadaRef.current = null; resetDraft(); setActiveCat(null); setSearch(""); setMesaAction(null); setSelectedMesa(null); };
  // Tocar "Mesero" en el menú (estando ya en Mesero) vuelve a la lista de mesas
  const salirMesaRef = useRef(exitMesa);
  salirMesaRef.current = exitMesa;
  useEffect(() => { if (volverAMesas) salirMesaRef.current(); }, [volverAMesas]);

  const agregarConOpciones = (item, mods, qty, nota) => {
    const key = claveLinea(item.id, mods, nota);
    setDraft((prev) => {
      const cur = prev[key];
      return { ...prev, [key]: { baseId: item.id, mods, qty: (cur ? cur.qty : 0) + qty, nota: nota || (cur ? cur.nota : "") } };
    });
    setModalItem(null);
  };
  const addQty = (id, d) => {
    if (d > 0) vibrar(8);
    // al modificar un pedido enviado, lo que ya se sirvió no se puede quitar
    let minimo = 0;
    if (editingOrderId) {
      const orig = orders.find((o) => o.id === editingOrderId);
      const prevIt = orig && orig.items.find((x) => x.id === id);
      if (prevIt) minimo = itemServidos(orig, prevIt);
    }
    setDraft((prev) => {
      const cur = prev[id] || { qty: 0, nota: "" };
      const nextQty = Math.max(minimo, cur.qty + d);
      const next = { ...prev };
      if (nextQty === 0) delete next[id];
      else next[id] = { ...cur, qty: nextQty };
      return next;
    });
  };
  const setItemNota = (id, text) => {
    setDraft((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], nota: text } } : prev));
  };

  const startEdit = (order) => {
    const actual = orders.find((o) => o.id === order.id) || order;   // el estado más reciente: cocina pudo terminarlo hace un momento
    if (!pedidoEditable(actual)) { avisar({ texto: "Pedido listo en cocina", detalle: MENSAJE_PEDIDO_LISTO, tipo: "error", duracion: 8000 }); setConfirmCancelId(null); return; }
    const d = {};
    order.items.forEach((it) => (d[it.id] = { qty: it.qty, nota: it.nota || "", baseId: it.baseId, mods: it.mods || [] }));
    setDraft(d);
    setNote(order.nota || "");
    setEditingOrderId(order.id);
  };

  const repetirUltimoPedido = (cuenta) => {
    const propios = cuentaOrders(orders, cuenta.id).sort((a, b) => b.ts - a.ts);
    if (propios.length === 0) return;
    const d = {};
    propios[0].items.forEach((it) => (d[it.id] = { qty: it.qty, nota: it.nota || "", baseId: it.baseId, mods: it.mods || [] }));
    setDraft(d); setNote(""); setEditingOrderId(null);
  };

  const cancelarPedido = async (orderId) => {
    const order = orders.find((o) => o.id === orderId);
    if (order && !pedidoEditable(order)) { avisar({ texto: "Pedido listo en cocina", detalle: MENSAJE_PEDIDO_LISTO, tipo: "error", duracion: 8000 }); setConfirmCancelId(null); return; }
    if (order) {
      // lo que ese pedido había descontado del inventario vuelve a su lugar, en la MISMA escritura que cancela el pedido
      const devolver = order.consumo && Object.keys(order.consumo).length > 0 ? order.consumo : null;
      await saveOrder({ ...order, estado: "cancelado", consumo: {}, canceladoTs: Date.now(), canceladoPor: meseroActual, cancelAvisoVisto: false }, devolver);
      const cu = cuentas.find((c) => c.id === order.cuentaId);
      registrarAuditoria({ accion: "cancelar_pedido", monto: Math.round(orderTotal(order)), motivo: motivoCancel || "", cuentaId: order.cuentaId, mesa: order.mesa, responsable: (cu && cu.mesero) || "", uid: usuarioActual.uid, nombre: meseroActual, rol: "mesero" });
    }
    setConfirmCancelId(null); setMotivoCancel("");
    if (editingOrderId === orderId) resetDraft();
  };

  // Sirve UNA unidad de un producto (solo si cocina ya la marcó lista).
  const servirItem = async (orderId, idx) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;
    const it = order.items[idx];
    if (!it || itemServidos(order, it) >= itemListos(order, it)) return;
    vibrar(15);
    const items = order.items.map((x, i) => (i === idx ? { ...x, listos: itemListos(order, x), servidos: itemServidos(order, x) + 1 } : x));
    await saveOrder(conProgreso(order, items));
  };
  // Sirve todas las unidades listas de UN producto (para el panel "Para servir ahora").
  const servirLinea = async (orderId, idx) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;
    const it = order.items[idx];
    if (!it || itemServidos(order, it) >= itemListos(order, it)) return;
    vibrar(15);
    const items = order.items.map((x, i) => (i === idx ? { ...x, listos: itemListos(order, x), servidos: itemListos(order, x) } : x));
    await saveOrder(conProgreso(order, items));
  };
  // Sirve de una vez todo lo que ya está listo en ese pedido.
  const servirTodoListo = async (orderId) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;
    const items = order.items.map((x) => ({ ...x, listos: itemListos(order, x), servidos: itemListos(order, x) }));
    await saveOrder(conProgreso(order, items));
  };

  // Abre la cuenta de una mesa con un id PREVISIBLE (mesa + día + número): si dos meseros envían el primer pedido de la misma
  // mesa a la vez, ambos generan el mismo id y queda UNA sola cuenta (antes quedaban dos abiertas).
  const abrirCuentaSegura = async (mesaNum, extra) => {
    const ahora = Date.now();
    const previas = cuentas.filter((c) => String(c.mesa) === String(mesaNum) && dayKey(c.ts) === dayKey(ahora)).length;
    for (let n = previas + 1; n <= previas + 6; n++) {
      const nueva = { id: idCuentaNueva(mesaNum, ahora, n), mesa: mesaNum, ts: ahora, estado: "abierta", mesero: meseroActual, ...extra };
      const r = await actualizarCuenta(nueva.id, (c) => (c ? undefined : nueva), { permitirNuevo: true });
      if (r.ok) return nueva;
      if (r.error) return null; // falló la escritura
      if (r.valor && r.valor.estado === "abierta" && cuentaCubre(r.valor, mesaNum)) return r.valor; // otro mesero la abrió justo ahora
    }
    return null;
  };

  /* ─── Modificar un pedido ya enviado (compartido por "Editar" y por las acciones rápidas de cada producto) ─── */
  const aplicarEdicion = async (original, items, nota) => {
    const conservados0 = items.map((it) => {
      const prev = original.items.find((x) => x.id === it.id);
      if (!prev) return it;
      const l = Math.min(itemListos(original, prev), it.qty);
      return { ...it, listos: l, servidos: Math.min(itemServidos(original, prev), l), ...(prev.cambioDe && !it.cambioDe ? { cambioDe: prev.cambioDe } : {}) };
    });
    const { textos, detalle, items: conservados } = analizarCambios(original.items, conservados0);
    const consumoNuevo = consumoDeItems(conservados, menu);
    const dif = difConsumo(consumoNuevo, original.consumo || {});
    const ajusteStock = Object.keys(dif).length > 0 ? negar(dif) : null; // se mueve junto con el guardado del pedido
    if ((original.nota || "") !== nota) textos.push("nota general");
    const aviso = textos.length > 0
      ? { cambio: { ts: Date.now(), por: meseroActual, texto: textos.join(" · ") }, cambioVisto: false, historialCambios: [...(original.historialCambios || []), ...detalle].slice(-30) }
      : {};
    const ajuste = ajusteDePedido(original.items, conservados, Date.now(), original.nota, nota); // lo agregado (+) y lo cancelado (-) para el ticket de ajuste
    const guardado = conProgreso({ ...original, nota, editado: true, consumo: consumoNuevo, ...aviso, ...(ajuste ? { ultimoAjuste: ajuste } : {}) }, conservados);
    await saveOrder(guardado, ajusteStock);
    imprimirAjustePedido(guardado, ajuste);
    return { dif };
  };
  // ── Imprimir la comanda desde este equipo (opción local de «Impresora de tickets») ──
  // Si la impresora falla el pedido se envía igual: sale un aviso con «Reintentar». Lo ya impreso se anota en el pedido (sin duplicar con Cocina).
  const hayDestinos = hayEstaciones || variosPisos;
  const textoDestino = (it) => {
    const est = estaciones.find((e) => e.id === estacionDeLinea(it, config)) || estaciones[0];
    const prep = pisoPrepDeLinea(it, config), ent = pisoEntregaDeLinea(it, config);
    return [hayEstaciones ? est.nombre : "", variosPisos ? (prep === ent ? nombrePiso(config, prep) : `${nombrePiso(config, prep)} -> ${nombrePiso(config, ent)}`) : ""].filter(Boolean).join(" · ");
  };
  const contextoComanda = (pedido, todos) => ({
    por: meseroActual, equipo: "Mesero", lugar: mesaNombre(mesas, pedido.mesa), mesero: meseroActual, ronda: numeroRonda(todos, pedido),
    items: hayDestinos ? (pedido.items || []).map((it) => ({ ...it, dest: textoDestino(it) })) : pedido.items,
  });
  const imprimirConAviso = async (hacer, motivoTitulo = "No se pudo imprimir la comanda") => {
    const r = await hacer();
    if (!r.ok) avisar({ texto: motivoTitulo, detalle: `${r.motivo} El pedido sí se envió.`, tipo: "error", duracion: 20000, accion: { texto: "Reintentar", fn: () => imprimirConAviso(hacer, motivoTitulo) } });
    return r;
  };
  const imprimirPedidoNuevo = (pedido) => { if (imprimeAlEnviar(impresora.config())) imprimirConAviso(() => servicioComandas.imprimirNuevo(pedido, contextoComanda(pedido, [...orders.filter((o) => o.id !== pedido.id), pedido]))); };
  const imprimirAjustePedido = (pedido, ajuste) => { if (ajuste && imprimeAlEnviar(impresora.config())) imprimirConAviso(() => servicioComandas.imprimirAjuste(pedido, ajuste, { ...contextoComanda(pedido, orders), ajuste }), "No se pudo imprimir el ajuste"); };
  const reimprimirComanda = (pedido) => imprimirConAviso(() => servicioComandas.reimprimir(pedido, contextoComanda(pedido, orders)), "No se pudo reimprimir la comanda");

  const construirItem = (m, mods = [], qty, nota = "", heredar = null) => ({ id: claveLinea(m.id, mods, nota), baseId: m.id, name: m.name, price: precioUnitario(m, mods), cost: costoUnitario(m, mods), qty, nota, mods, ...destinoDeLinea(m, claveLinea(m.id, mods), selectedMesa, heredar) });

  // Acciones rápidas sobre UN producto de un pedido: quitar 1, quitar el producto o cambiarlo por otro.
  // Lo ya servido nunca se toca. Queda un aviso con "Deshacer" por si fue un toque equivocado.
  const modificarLinea = async (order, idx, accion, nuevo) => {
    const actual = orders.find((o) => o.id === order.id) || order;
    if (!pedidoEditable(actual)) { avisar({ texto: "Pedido listo en cocina", detalle: MENSAJE_PEDIDO_LISTO, tipo: "error", duracion: 8000 }); setLineaAbierta(null); setCambiando(null); return; }
    const it = order.items[idx];
    if (!it) return;
    const sv = itemServidos(order, it);
    const pendientes = it.qty - sv;
    if (pendientes <= 0) return;
    const nuevos = order.items.map((x) => ({ ...x }));
    let texto = "";
    if (accion === "menos") {
      nuevos[idx].qty = it.qty - 1;
      if (nuevos[idx].qty <= 0) nuevos.splice(idx, 1);
      texto = `Quitaste 1× ${itemNombre(it)}`;
    } else if (accion === "quitar") {
      if (sv > 0) nuevos[idx].qty = sv; else nuevos.splice(idx, 1);
      texto = `Quitaste ${pendientes}× ${itemNombre(it)}`;
    } else if (accion === "cambiar") {
      const reemplazo = construirItem(nuevo.m, nuevo.mods || [], nuevo.qty || pendientes, nuevo.nota || "", it);
      if (sv > 0) nuevos[idx].qty = sv; else nuevos.splice(idx, 1);
      const igual = nuevos.find((x) => x.id === reemplazo.id);
      if (igual) igual.qty += reemplazo.qty; else nuevos.splice(Math.min(idx, nuevos.length), 0, reemplazo);
      texto = `Cambiaste ${itemNombre(it)} por ${itemNombre(reemplazo)}`;
    }
    if (nuevos.length === 0) { setConfirmCancelId(order.id); return; } // era lo único del pedido: se pide confirmar la cancelación
    setLineaAbierta(null);
    const { dif } = await aplicarEdicion(order, nuevos, order.nota || "");
    {
      const cu = cuentas.find((c) => c.id === order.cuentaId);
      const unidades = accion === "menos" ? 1 : pendientes;
      registrarAuditoria({ accion: accion === "cambiar" ? "cambiar_producto" : "quitar_producto", monto: Math.round(precioUnitario(it, it.mods || []) * unidades) || 0, motivo: texto, cuentaId: order.cuentaId, mesa: order.mesa, responsable: (cu && cu.mesero) || "", uid: usuarioActual.uid, nombre: meseroActual, rol: "mesero" });
    }
    vibrar(12);
    avisar({
      texto, detalle: "cocina ya fue avisada", tipo: "info",
      deshacer: async () => {
        if (Object.keys(dif).length > 0) await ajustarInventario(dif);
        await saveOrder(order);
      },
    });
  };

  const enviandoRef = useRef(false);
  const buscadorProdRef = useRef(null);
  const enviarAtajoRef = useRef(null);
  enviarAtajoRef.current = null; // solo vale en la pantalla de una mesa (se vuelve a asignar abajo)
  useEffect(() => {
    const alTeclear = (e) => {
      const el = document.activeElement; const tag = el && el.tagName;
      const escribiendo = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !escribiendo && buscadorProdRef.current) { e.preventDefault(); buscadorProdRef.current.focus(); }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && enviarAtajoRef.current) { e.preventDefault(); enviarAtajoRef.current(); }
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, []);
  const [enviando, setEnviando] = useState(false);
  const enviarPedido = async (mesaNum, confirmado = false) => {
    if (totalItems === 0) return;
    // Mesa que ya tiene consumo: se muestra lo que hay antes de sumarle (evita cobrarle a otro cliente)
    const ocupada = cuentaAbiertaDe(mesaNum);
    if (!confirmado && !editingOrderId && mesaConfirmadaRef.current !== mesaNum && ocupada && !String(mesaNum).startsWith("ext-") && cuentaItemCount(orders, ocupada.id) > 0) { setAvisoOcupada(true); return; }
    // varias estaciones o pisos: el mesero decide a dónde va (la primera vez, o si lo recordado ya no existe)
    if (!editingOrderId && !destinoListo) { setVerDestino(true); return; }
    if (enviandoRef.current) return; // ya se está enviando — ignora el segundo toque para no duplicar el pedido
    enviandoRef.current = true;
    setEnviando(true);
    try {
      // Si alguien borró un producto del menú desde otro dispositivo justo mientras
      // este mesero lo tenía en el carrito, lo ignoramos en vez de romper el envío.
      const items = Object.entries(draft)
        .map(([key, e]) => {
          const baseId = e.baseId || key;
          const m = menu.find((x) => x.id === baseId);
          if (!m) return null;
          const mods = e.mods || [];
          // Se guarda el costo y el precio de ESTE momento junto al pedido (el precio ya incluye
          // lo que suman las opciones) — así una venta vieja no cambia si luego editas el menú.
          // al editar, lo que ya estaba conserva su destino original; lo nuevo usa el destino elegido
          const previo = editingOrderId ? ((orders.find((x) => x.id === editingOrderId) || {}).items || []).find((x) => x.id === key) : null;
          return { id: key, baseId, name: m.name, price: precioUnitario(m, mods), cost: costoUnitario(m, mods), qty: e.qty, nota: (e.nota || "").trim(), mods, ...destinoDeLinea(m, key, mesaNum, previo) };
        })
        .filter(Boolean);
      if (items.length === 0) { resetDraft(); return; }

      if (editingOrderId) {
        const original = orders.find((o) => o.id === editingOrderId);
        if (original && !pedidoEditable(original)) { avisar({ texto: "Pedido listo en cocina", detalle: `${MENSAJE_PEDIDO_LISTO} Tus cambios no se guardaron.`, tipo: "error", duracion: 10000 }); resetDraft(); return; }
        if (original) await aplicarEdicion(original, items, note.trim());
      } else {
        let cuenta = cuentaAbiertaDe(mesaNum);
        // un pedido para llevar / domicilio ya cobrado no se puede seguir llenando
        if (!cuenta && String(mesaNum).startsWith("ext-")) { exitMesa(); return; }
        if (!cuenta) {
          for (const vieja of cuentas.filter((c) => cuentaCubre(c, mesaNum) && esPorLiberar(c))) await parcharCuenta(vieja.id, { liberada: true, liberadaTs: Date.now(), liberadaPor: meseroActual });
          const extras = mesasJuntas.filter((id) => !cuentaDeMesa(cuentas, id));
          cuenta = await abrirCuentaSegura(mesaNum, extras.length ? { mesasExtra: extras } : {});
          if (!cuenta) { avisarFalloGuardado(); return; } // no se pudo abrir: no se envía nada (y no se descuenta inventario)
        }
        const consumo = consumoDeItems(items, menu);
        const order = { id: uid(), mesa: mesaNum, cuentaId: cuenta.id, items, nota: note.trim(), estado: "pendiente", ts: ahoraServidor(), tipo: cuenta.tipo || "mesa", consumo, ...(variosPisos ? { pisoOrigen: pisoDeMesaId(mesas, mesaNum, config) || pisoVista } : {}) };
        await saveOrder(order, Object.keys(consumo).length > 0 ? negar(consumo) : null); // pedido + inventario en una sola escritura
        imprimirPedidoNuevo(order); // si este equipo tiene la opción activa: sale la comanda al instante (con o sin internet)
        vibrar(30);
        setJustSent(true);
        setTimeout(() => setJustSent(false), 2200);
      }
      resetDraft();
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  };

  const crearExterno = async ({ tipo, cliente, costoEnvio, entregaMin = 0 }) => {
    const mesaId = `ext-${uid()}`;
    const hoy = dayKey(Date.now());
    const n = cuentas.filter((c) => c.tipo === tipo && dayKey(c.ts) === hoy).length + 1;
    const cuenta = { id: uid(), mesa: mesaId, tipo, cliente: { ...cliente, nombre: cliente.nombre || `#${n}` }, costoEnvio, ts: Date.now(), estado: "abierta", mesero: meseroActual, ...(entregaMin > 0 ? { entregaPara: ahoraServidor() + entregaMin * 60000 } : {}) };
    NOMBRES_EXTERNOS[mesaId] = etiquetaExterna(cuenta);
    await saveCuenta(cuenta);
    setNuevoExterno(null);
    enterMesa(mesaId);
  };

  const mesasLibres = (excluir, pisoId = null) => mesas.filter((m) => !mesaMatch(m.id, excluir) && !cuentaAbiertaDe(m.id) && (!pisoId || pisoIdDeMesa(m, config) === pisoId));
  // Mesas que se pueden juntar a la actual: libres (sin cuenta ni "por liberar") y que no estén ya juntadas.
  const mesasParaJuntar = (excluir, cuenta) => mesas.filter((m) => !mesaMatch(m.id, excluir) && !cuentaDeMesa(cuentas, m.id) && !mesasJuntas.some((j) => mesaMatch(j, m.id)) && !(cuenta && cuentaCubre(cuenta, m.id)));
  const mesasOcupadas = (excluir, cuenta) => mesas.filter((m) => !mesaMatch(m.id, excluir) && cuentaAbiertaDe(m.id) && !(cuenta && cuentaCubre(cuenta, m.id)));

  const juntarMesaLibre = async (cuenta, mesaId) => {
    if (cuenta) await parcharCuenta(cuenta.id, (c) => ({ ...c, mesasExtra: [...(c.mesasExtra || []), mesaId] }));
    else setMesasJuntas((p) => [...p, mesaId]);
  };
  const separarMesa = async (cuenta, mesaId) => {
    if (cuenta) await parcharCuenta(cuenta.id, (c) => ({ ...c, mesasExtra: (c.mesasExtra || []).filter((m) => !mesaMatch(m, mesaId)) }));
    else setMesasJuntas((p) => p.filter((m) => !mesaMatch(m, mesaId)));
  };

  const trasladarA = async (cuenta, nuevaMesa) => {
    const afectadas = cuentaOrders(orders, cuenta.id);
    const patch = {};
    // Si la mesa cambia de PISO: lo que falta entregar se entrega en el piso nuevo, y lo que ya se está preparando
    // sigue preparándose donde estaba (cada línea guarda explícitamente su piso de preparación).
    const pisoViejo = pisoDeMesaId(mesas, cuenta.mesa, config), pisoNuevo = pisoDeMesaId(mesas, nuevaMesa, config);
    const cambiaPiso = variosPisos && pisoViejo && pisoNuevo && pisoViejo !== pisoNuevo;
    afectadas.forEach((o) => {
      const base = { ...o, mesa: nuevaMesa };
      if (!cambiaPiso) { patch[o.id] = base; return; }
      patch[o.id] = {
        ...base, pisoOrigen: pisoNuevo,
        items: o.items.map((it) => ({ ...it, pisoPrep: pisoPrepDeLinea(it, config), pisoEntrega: pisoEntregaDeLinea(it, config) === pisoViejo ? pisoNuevo : pisoEntregaDeLinea(it, config) })),
      };
    });
    if (Object.keys(patch).length > 0) await saveOrdersMap(patch);
    await parcharCuenta(cuenta.id, { mesa: nuevaMesa });
    if (cambiaPiso) elegirPisoVista(pisoNuevo);
    setSelectedMesa(nuevaMesa);
  };

  const unirCon = async (cuentaOrigen, cuentaDestino) => {
    // Los pagos ya registrados no se mueven de una cuenta a otra: si hay alguno, primero se termina de cobrar esa cuenta.
    if (pagosDe(cuentaOrigen).length > 0 || pagosDe(cuentaDestino).length > 0) {
      avisar({ texto: "No se pueden juntar estas cuentas", detalle: "Una de las dos ya tiene pagos registrados. Termina de cobrarla en Caja y luego júntalas.", tipo: "error", duracion: 9000 });
      return;
    }
    const afectadas = cuentaOrders(orders, cuentaOrigen.id);
    const patch = {};
    afectadas.forEach((o) => { patch[o.id] = { ...o, cuentaId: cuentaDestino.id, mesa: cuentaDestino.mesa }; });
    if (Object.keys(patch).length > 0) await saveOrdersMap(patch);
    // La mesa de la cuenta que se une (y las que ya tenía juntas) quedan pegadas a la cuenta destino: siguen ocupadas, en una sola cuenta.
    const mesasQueSeSuman = [cuentaOrigen.mesa, ...(cuentaOrigen.mesasExtra || [])].filter((m) => !cuentaCubre(cuentaDestino, m));
    if (mesasQueSeSuman.length) await parcharCuenta(cuentaDestino.id, (c) => ({ ...c, mesasExtra: [...(c.mesasExtra || []), ...mesasQueSeSuman] }));
    await parcharCuenta(cuentaOrigen.id, { mesasExtra: [], estado: "fusionada", fusionadaEnId: cuentaDestino.id });
    setSelectedMesa(cuentaDestino.mesa);
  };

  if (selectedMesa) {
    const categories = [...new Set(menu.map((m) => m.cat))];
    const cuenta = cuentaAbiertaDe(selectedMesa);
    const pending = cuenta ? cuentaOrders(orders, cuenta.id).filter((o) => o.estado !== "cancelado") : [];
    const esMesaNormal = !(cuenta && esExterna(cuenta)) && !String(selectedMesa).startsWith("ext-");
    const idsMesas = cuenta ? [cuenta.mesa, ...(cuenta.mesasExtra || [])] : [selectedMesa, ...mesasJuntas];
    const tituloMesas = idsMesas.map((id) => mesaNombre(mesas, id)).join(" + ");
    enviarAtajoRef.current = () => { if (totalItems > 0 && !enviando) enviarPedido(selectedMesa); }; // Ctrl+Enter
    const lineasDraft = Object.entries(draft).map(([key, e]) => {
      const m = menu.find((x) => x.id === (e.baseId || key));
      if (!m) return null;
      return { key, nombre: m.name, mods: e.mods && e.mods.length ? modsTexto(e.mods) : "", nota: (e.nota || "").trim(), qty: e.qty, precio: precioUnitario(m, e.mods || []) };
    }).filter(Boolean);
    const totalDraft = lineasDraft.reduce((a, l) => a + l.precio * l.qty, 0);

    return (
      <div style={styles.screen}>
        {avisoListo && (
          <button type="button" className="isla-aviso" aria-label={`${avisoListo.texto}. Ir a la lista del mesero`} onClick={() => {
            if (totalItems > 0 && !window.confirm("Tienes productos sin enviar en esta mesa. ¿Salir y descartarlos?")) return;
            setAvisoListo(null); exitMesa();
          }}>
            <Volume2 size={16} /> <span className="isla-aviso-txt">{avisoListo.texto}</span><span className="isla-aviso-ir">Ver ›</span>
          </button>
        )}
        {verDestino && (
          <DestinoPedido
            valor={destinoNorm} estaciones={estaciones} pisos={pisos}
            nombrePisoMesa={variosPisos ? nombrePiso(config, pisoDeMesaId(mesas, selectedMesa, config) || pisoVista) : ""}
            lineas={Object.entries(draft).map(([key, e]) => { const m = menu.find((x) => x.id === (e.baseId || key)); return { key, nombre: m ? m.name : "—", qty: e.qty }; })}
            onGuardar={setDestino} onCerrar={() => setVerDestino(false)}
          />
        )}
        {modalItem && <ModalOpciones unica={!!cambioOpc} item={modalItem} onClose={() => { setModalItem(null); setCambioOpc(null); }} onAdd={(mods, qty, nota) => {
          if (cambioOpc) {
            const ord = orders.find((x) => x.id === cambioOpc.orderId);
            const m = modalItem; setModalItem(null); setCambioOpc(null);
            if (ord) modificarLinea(ord, cambioOpc.idx, "cambiar", { m, mods, qty: null, nota });
          } else agregarConOpciones(modalItem, mods, qty, nota);
        }} />}
        {cambiando && (() => {
          const ord = orders.find((x) => x.id === cambiando.orderId);
          const actual = ord && ord.items[cambiando.idx];
          if (!ord || !actual) return null;
          const q = cambiando.q.trim().toLowerCase();
          const lista = menu.filter((m) => !q || m.name.toLowerCase().includes(q) || String(m.cat || "").toLowerCase().includes(q)).slice(0, 60);
          return (
            <Hoja onCerrar={() => setCambiando(null)} ancho={460} gap={10} label="Cambiar producto">
              <div className="ms-hoja-titulo">Cambiar por otro</div>
              <div className="ms-hoja-sub">Reemplaza <b>{itemNombre(actual)}</b> ({actual.qty - itemServidos(ord, actual)} pendiente{actual.qty - itemServidos(ord, actual) > 1 ? "s" : ""}). Cocina verá el cambio.</div>
              <div className="ms-buscar">
                <Search size={17} className="ms-buscar-icono" />
                <input autoFocus data-enter="blur" style={{ ...styles.searchInput, width: "100%", boxSizing: "border-box", paddingLeft: 40 }} placeholder="Buscar el producto nuevo…" value={cambiando.q} onChange={(e) => setCambiando({ ...cambiando, q: e.target.value })} />
              </div>
              <div className="ms-lista-cambio">
                {lista.length === 0 && <div className="ms-lista-vacia">No encontré ese producto.</div>}
                {lista.map((m) => (
                  <button key={m.id} disabled={m.agotado} style={{ ...styles.lineaAccion, justifyContent: "space-between", width: "100%", opacity: m.agotado ? 0.45 : 1, minHeight: 44 }}
                    onClick={() => {
                      if (tieneOpciones(m)) { setCambioOpc({ orderId: ord.id, idx: cambiando.idx }); setModalItem(m); setCambiando(null); }
                      else { const o2 = ord, i2 = cambiando.idx; setCambiando(null); modificarLinea(o2, i2, "cambiar", { m, mods: [], qty: null, nota: "" }); }
                    }}>
                    <span style={{ textAlign: "left" }}>{m.name}{m.agotado ? " · agotado" : ""}</span><span style={{ color: "var(--c-8a8272-t)", fontWeight: 600 }}>{money(m.price)}</span>
                  </button>
                ))}
              </div>
            </Hoja>
          );
        })()}
        <div className="ancho mesa-cab">
          <div className="mesa-cab-tit">
            {cuenta && cuenta.tipo && cuenta.tipo !== "mesa" && <span style={styles.mesaEyebrow}>{TIPO_META[cuenta.tipo].corto}</span>}
            <span style={styles.mesaTitle}>{cuenta && esExterna(cuenta) && cuenta.cliente && cuenta.cliente.nombre ? cuenta.cliente.nombre : tituloMesas}</span>
            {cuenta && <span style={styles.cuentaOpenSub}>Cuenta abierta · {timeLabel(cuenta.ts)}</span>}
          </div>
          {esMesaNormal && <button type="button" className="mesa-cab-gestionar" onClick={() => setMesaAction("menu")}>Gestionar</button>}
        </div>

        {cuenta && esExterna(cuenta) && (
          <div className="ancho" style={styles.extInfo}>
            {cuenta.cliente && cuenta.cliente.telefono && <span style={styles.extInfoItem}><Phone size={12} /> {cuenta.cliente.telefono}</span>}
            {cuenta.cliente && cuenta.cliente.direccion && <span style={styles.extInfoItem}><MapPin size={12} /> {cuenta.cliente.direccion}{cuenta.cliente.referencia ? ` · ${cuenta.cliente.referencia}` : ""}</span>}
            {cuenta.costoEnvio > 0 && <span style={styles.extInfoItem}><Bike size={12} /> Domicilio {money(cuenta.costoEnvio)}</span>}
            {!(cuenta.cliente && (cuenta.cliente.telefono || cuenta.cliente.direccion)) && !(cuenta.costoEnvio > 0) && <span style={styles.extInfoItem}>Se cobra en Caja al entregar</span>}
          </div>
        )}

        {moviendo && cuenta && <HojaMoverProductos cuenta={cuenta} orders={orders} cuentas={cuentas} mesas={mesas} menu={menu} usuarioActual={usuarioActual} saveOrdersMap={saveOrdersMap} onCerrar={() => setMoviendo(false)} />}
        {avisoOcupada && cuenta && (
          <Hoja onCerrar={() => setAvisoOcupada(false)} ancho={440} gap={10} label="Mesa ocupada">
            {({ cerrar }) => (
              <>
                <div className="ms-hoja-titulo grande">{mesaNombre(mesas, selectedMesa)} ya está ocupada</div>
                <div className="ms-hoja-sub detalle">{itemsAgregados(orders, cuenta.id).map((x) => `${x.qty} ${x.name}`).join(", ")}<br />{money(cuentaSubtotal(orders, cuenta.id))} · hace {Math.max(0, Math.round((Date.now() - cuenta.ts) / 60000))} min{cuenta.mesero ? ` · atendió ${cuenta.mesero}` : ""}</div>
                <BotonAsync cargando="Enviando…" style={styles.sendBtn} onClick={async () => { await enviarPedido(selectedMesa, true); setAvisoOcupada(false); }}>Sí, sumar a esta cuenta</BotonAsync>
                <div style={{ fontSize: 13, fontWeight: 700 }}>No, el pedido es de otra mesa:</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {mesas.filter((m) => !cuentaCubre(cuenta, m.id)).map((m) => (
                    <button type="button" key={m.id} style={{ ...styles.propinaPill, minHeight: 44 }} onClick={() => { setAvisoOcupada(false); setMesaAction(null); setSelectedMesa(m.id); }}>{mesaNombre(mesas, m.id)}{cuentaAbiertaDe(m.id) ? " · ocupada" : ""}</button>
                  ))}
                </div>
                <button type="button" style={styles.cancelEditBtn} onClick={cerrar}>Cancelar</button>
              </>
            )}
          </Hoja>
        )}
        {mesaAction && esMesaNormal && (() => {
          const vacia = totalItems === 0 && !(cuenta && cuentaItemCount(orders, cuenta.id) > 0);
          const conCuenta = !!cuenta;
          const pisoSel = variosPisos ? (pisoTraslado || pisoDeMesaId(mesas, selectedMesa, config) || pisoVista) : null;
          const deEsePiso = (variosPisos ? mesas.filter((m) => pisoIdDeMesa(m, config) === pisoSel) : mesas).filter((m) => !mesaMatch(m.id, selectedMesa));
          const lista = (arr) => arr.map((m) => ({ id: m.id, nombre: m.nombre, ocupada: !!cuentaAbiertaDe(m.id) })).sort((a, b) => Number(a.ocupada) - Number(b.ocupada));
          const aviso = (t) => avisar({ texto: t, tipo: "ok", duracion: 2000 });
          const confirmadas = (id) => { mesaConfirmadaRef.current = id; };
          return (
            <HojaGestionMesa
              nombre={tituloMesas} inicial={mesaAction === "menu" ? null : mesaAction} vacia={vacia}
              puedeMover={conCuenta && cuentaItemCount(orders, cuenta.id) > 0} onMover={() => setMoviendo(true)}
              onCerrar={() => { setMesaAction(null); setPisoTraslado(null); }}
              trasladar={{
                sub: conCuenta ? "La cuenta y lo que ya está en cocina se mueven juntos" : "Todo el pedido pasa a la otra mesa",
                aviso: conCuenta ? "Las mesas ocupadas no aparecen: para juntarlas usa «Unir con otra mesa»" : "",
                pisos: variosPisos ? pisos : [], pisoActual: pisoSel, onPiso: setPisoTraslado,
                mesas: conCuenta ? lista(mesasLibres(selectedMesa, pisoSel)) : lista(deEsePiso),
                onElegir: async (m) => {
                  if (conCuenta) await trasladarA(cuenta, m.id);
                  else { confirmadas(m.id); setMesasJuntas((p) => p.filter((j) => !mesaMatch(j, m.id))); setSelectedMesa(m.id); } // el borrador (productos, notas) no depende de la mesa: viaja intacto
                  aviso(conCuenta ? `Cuenta trasladada a ${m.nombre}` : `Pedido trasladado a ${m.nombre}`);
                },
              }}
              unir={{
                sub: "Quedarán en una sola cuenta",
                aviso: mesasOcupadas(selectedMesa, cuenta).length ? "Las mesas ocupadas pasan a ser una sola cuenta con esta" : "",
                mesas: [...mesasParaJuntar(selectedMesa, cuenta).map((m) => ({ id: m.id, nombre: m.nombre, ocupada: false })), ...mesasOcupadas(selectedMesa, cuenta).map((m) => ({ id: m.id, nombre: m.nombre, ocupada: true }))],
                onElegir: async (m) => {
                  if (conCuenta) { if (m.ocupada) await unirCon(cuenta, cuentaAbiertaDe(m.id)); else await juntarMesaLibre(cuenta, m.id); }
                  else if (m.ocupada) { confirmadas(m.id); setSelectedMesa(m.id); }
                  else await juntarMesaLibre(null, m.id);
                  aviso(`${m.nombre} unida`);
                },
              }}
            />
          );
        })()}

        {esMesaNormal && idsMesas.length > 1 && (
          <div className="ancho" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "8px 12px", borderRadius: 12, border: "1px solid var(--c-e4dfce-o)", background: "var(--c-fffdf8-b)" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "var(--c-5c5648-t)" }}><Users size={14} /> Mesas juntas</span>
            {idsMesas.slice(1).map((id) => (
              <span key={id} style={{ display: "inline-flex", alignItems: "center", borderRadius: 999, border: "1px solid var(--c-e4dfce-o)", background: "var(--btn2-bg)", overflow: "hidden" }}>
                <span style={{ padding: "0 4px 0 12px", fontSize: 13.5, fontWeight: 600, color: "var(--c-242019-t)" }}>{mesaNombre(mesas, id)}</span>
                <BotonAsync cargando="Separando…" className="toque44" aria-label={`Separar ${mesaNombre(mesas, id)}`} title="Separar esta mesa" style={{ minWidth: 44, minHeight: 36, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "transparent", border: "none", color: "var(--c-8a8272-t)", cursor: "pointer" }} onClick={() => separarMesa(cuenta, id)}><X size={15} /></BotonAsync>
              </span>
            ))}
          </div>
        )}

        <div className="col-fija" style={styles.cuerpoScroll}>
        {pending.length > 0 && (() => {
          const activos = pending.filter((o) => o.estado !== "servido");
          const enCocinaU = activos.reduce((a, o) => a + o.items.reduce((x, it) => x + (it.qty - itemListos(o, it)), 0), 0);
          const listosU = activos.reduce((a, o) => a + porServir(o), 0);
          const totalCuenta = cuentaSubtotal(orders, cuenta.id);
          const ext = esExterna(cuenta);
          const vServir = ext ? "Entregar" : "Servir";
          const vParaServir = ext ? "para entregar" : "para servir";
          const esperaU = activos.filter((o) => o.estado === "pendiente").reduce((a, o) => a + o.items.reduce((x, it) => x + it.qty, 0), 0);
          const prepU = Math.max(0, enCocinaU - esperaU);
          const rondaFoco = activos.find((o) => porServir(o) > 0) || activos.slice().sort((a, b) => a.ts - b.ts)[0];
          const mins = rondaFoco ? Math.max(0, Math.round((Date.now() - rondaFoco.ts) / 60000)) : 0;
          const foco = !rondaFoco
            ? { texto: `Todo ${ext ? "entregado" : "servido"}`, color: PASOS[3].color, paso: 4, hace: "" }
            : listosU > 0
              ? { texto: `${listosU} ${vParaServir}${prepU + esperaU > 0 ? ` · ${prepU + esperaU} en cocina` : ""}`, color: PASOS[2].color, paso: 3, hace: `hace ${mins} min` }
              : prepU > 0
                ? { texto: `${prepU} preparando${esperaU > 0 ? ` · ${esperaU} enviado${esperaU > 1 ? "s" : ""}` : ""}`, color: PASOS[1].color, paso: 2, hace: `hace ${mins} min` }
                : { texto: `${esperaU} enviado${esperaU > 1 ? "s" : ""} a cocina`, color: PASOS[0].color, paso: 1, hace: `hace ${mins} min` };
          return (
            <div className="ancho" style={{ padding: "8px 16px" }}>
              <button className="cap-rondas" onClick={() => setVerPedidos(true)} aria-label="Ver la cuenta y el estado de los pedidos">
                <span className="cap-fila">
                  <span className="cap-estado" style={{ color: foco.color }}><b />{foco.texto}</span>
                  {foco.hace && <span className="cap-tiempo">{foco.hace}</span>}
                  <span className="cap-total">{money(totalCuenta)} <ChevronRight size={16} aria-hidden="true" /></span>
                </span>
                <LineaEstados paso={foco.paso} />
              </button>
              {verPedidos && (
                <Hoja onCerrar={() => { setVerPedidos(false); setMenuRonda(null); }} ancho={520} padding="0" gap={0} label="Cuenta de la mesa">
                  {({ cerrar }) => (
                    <div className="gm-hoja">
                      <div className="gm-cab">
                        <span />
                        <button type="button" className="gm-x" aria-label="Cerrar" onClick={() => cerrar()}><X size={16} aria-hidden="true" /></button>
                      </div>
                      <div className="gm-titulo">{tituloMesas}</div>
                      <div className="gm-sub">{pending.filter((o) => o.estado !== "servido").length} en curso · {money(totalCuenta)}</div>
                      <div style={{ ...styles.pedidosLista, maxHeight: "none", overflow: "visible", marginTop: 0, gap: 12 }}>
                  {pending.map((o) => {
                    const puedeModificar = pedidoEditable(o);
                    const hayServidos = o.items.some((it) => itemServidos(o, it) > 0);
                    const numRonda = pending.slice().sort((a, b) => a.ts - b.ts).findIndex((x) => x.id === o.id) + 1;
                    if (o.estado === "servido") {
                      return (
                        <div key={o.id} style={styles.pedidoServidoRow}>
                          <span className="ms-ok">✓</span> {o.items.reduce((a, i) => a + i.qty, 0)} ítems {ext ? "entregados" : "servidos"} · {money(orderTotal(o))}
                          <span style={styles.miniTicketTime}>{timeLabel(o.ts)}</span>
                        </div>
                      );
                    }
                    return (
                      <div key={o.id} className="anim-in" style={styles.pedidoCard}>
                        <div style={styles.pedidoCardHead}>
                          <span style={styles.pedidoCardInfo}>
                            <span style={{ ...styles.stateDot, background: STATE_META[o.estado].color }} />
                            Ronda {numRonda} · {timeLabel(o.ts)} · {money(orderTotal(o))}
                            {o.editado && <span style={styles.editedTag}>editado</span>}
                          </span>
                          {puedeModificar && confirmCancelId !== o.id && (
                            <button className="toque44" style={{ ...styles.iconBtn, ...(menuRonda === o.id ? { background: "var(--seg-on-bg)", color: "var(--seg-on-fg)" } : {}) }} aria-label="Más acciones de la ronda" aria-expanded={menuRonda === o.id} onClick={() => setMenuRonda(menuRonda === o.id ? null : o.id)}><MoreHorizontal size={16} /></button>
                          )}
                        </div>
                        <LineaEstados paso={pasoDe(o)} etiquetas />
                        {menuRonda === o.id && puedeModificar && (
                          <div className="ronda-menu despliega">
                            <button onClick={() => { setMenuRonda(null); setVerPedidos(false); startEdit(o); }}><Pencil size={15} /> Modificar la ronda</button>
                            <button onClick={() => { setMenuRonda(null); setVerPedidos(false); setMoviendo(true); }}><ArrowRightLeft size={15} /> Mover productos a otra mesa</button>
                            {!hayServidos && <button className="peligro" onClick={() => { setMenuRonda(null); setMotivoCancel(""); setConfirmCancelId(o.id); }}><Ban size={15} /> Cancelar la ronda</button>}
                          </div>
                        )}
                        {confirmCancelId === o.id && (
                          <div role="alertdialog" aria-label="Confirmar cancelar la ronda" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "8px 10px", borderRadius: 10, border: "1px solid var(--c-c1442d-t)", background: "var(--btn2-bg)" }}>
                            <span style={{ flex: "1 1 100%", fontSize: 13.5, fontWeight: 600, color: "var(--c-c1442d-t)" }}>¿Cancelar esta ronda? Elige el motivo:</span>
                            <div style={{ flex: "1 1 100%", display: "flex", flexWrap: "wrap", gap: 6 }}>
                              {["Error al tomar el pedido", "El cliente cambió de opinión", "Tardó mucho", "Otro"].map((m) => (
                                <button key={m} className="toque44" aria-pressed={motivoCancel === m} style={{ ...styles.mesaPickerBtn, ...(motivoCancel === m ? { background: "var(--seg-on-bg)", color: "var(--seg-on-fg)" } : {}) }} onClick={() => setMotivoCancel(m)}>{m}</button>
                              ))}
                            </div>
                            <BotonAsync cargando="Cancelando…" className="toque44" disabled={!motivoCancel} style={{ ...styles.confirmYes, ...(motivoCancel ? {} : { opacity: 0.45 }) }} onClick={() => cancelarPedido(o.id)}>Sí, cancelar</BotonAsync>
                            <button className="toque44" style={styles.confirmNo} onClick={() => { setConfirmCancelId(null); setMotivoCancel(""); }}>No</button>
                          </div>
                        )}
                        {o.items.map((it, idx) => {
                          const l = itemListos(o, it), sv = itemServidos(o, it);
                          const disponibles = l - sv;
                          const pendientes = it.qty - sv;
                          const abierta = !!lineaAbierta && lineaAbierta.orderId === o.id && lineaAbierta.idx === idx;
                          return (
                            <div key={idx} className="ms-col-gap4">
                              <div style={styles.itemEstadoRow}>
                                <span style={styles.itemEstadoName}>
                                  {it.qty}× {itemNombre(it)}
                                  <span style={{ ...styles.itemEstadoTag, color: sv >= it.qty ? "var(--c-5b7553-t)" : disponibles > 0 ? "var(--c-2f6690-t)" : "var(--c-8a8272-t)" }}>
                                    {sv >= it.qty ? (ext ? "entregado" : "servido") : disponibles > 0 ? `${disponibles} listo${disponibles > 1 ? "s" : ""} ${vParaServir}`   : o.estado === "pendiente" ? "enviado" : "preparando"}
                                    {it.qty > 1 && ` · ${sv}/${it.qty} servidos`}
                                  </span>
                                  {it.cambioDe && <span style={{ ...styles.itemEstadoTag, color: "var(--c-b98a2e-t)" }}>↳ cambió de producto (antes: {it.cambioDe})</span>}
                                </span>
                                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                                  {disponibles > 0 && (
                                    <BotonAsync cargando="Sirviendo…" style={styles.marcarServidoBtn} onClick={() => servirItem(o.id, idx)}><Check size={12} /> {vServir}{it.qty > 1 ? " 1" : ""}</BotonAsync>
                                  )}
                                  {puedeModificar && pendientes > 0 && (
                                    <button className="toque44" style={{ ...styles.iconBtn, ...(abierta ? { background: "var(--seg-on-bg)", color: "var(--seg-on-fg)" } : {}) }} aria-label="Quitar o cambiar este producto" aria-expanded={abierta} onClick={() => setLineaAbierta(abierta ? null : { orderId: o.id, idx })}><MoreHorizontal size={15} /></button>
                                  )}
                                </span>
                              </div>
                              {abierta && (
                                <div className="despliega" style={styles.lineaAcciones}>
                                  {it.qty - sv > 1 && <BotonAsync cargando="Guardando…" style={styles.lineaAccion} onClick={() => modificarLinea(o, idx, "menos")}><Minus size={14} /> Quitar 1</BotonAsync>}
                                  <BotonAsync cargando="Guardando…" style={{ ...styles.lineaAccion, color: "var(--c-c1442d-t)" }} onClick={() => modificarLinea(o, idx, "quitar")}><Trash2 size={14} /> {sv > 0 ? "Quitar pendientes" : "Quitar"}</BotonAsync>
                                  <button style={styles.lineaAccion} onClick={() => { setLineaAbierta(null); setCambiando({ orderId: o.id, idx, q: "" }); }}><Repeat size={14} /> Cambiar por otro</button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                        {(o.historialCambios || []).slice(-4).map((h, i) => (
                          <div key={`h${i}`} style={styles.cambioLinea}>
                            <s>{h.qty}× {h.name}</s>
                            <span style={styles.cambioTag}>{h.tipo === "cambio" ? `cambió de producto → ${h.aName}` : "quitado"}</span>
                          </div>
                        ))}
                        {impresora.config().tipo && (
                          <button className="toque44" style={{ ...styles.marcarServidoBtn, alignSelf: "flex-start", minHeight: 44 }} aria-label="Reimprimir comanda" onClick={() => reimprimirComanda(o)}><Printer size={13} /> Reimprimir comanda</button>
                        )}
                        {porServir(o) > 1 && (
                          <BotonAsync cargando="Sirviendo…" style={{ ...styles.marcarServidoBtn, alignSelf: "flex-start" }} onClick={() => servirTodoListo(o.id)}><Check size={12} /> {vServir} todo lo listo ({porServir(o)})</BotonAsync>
                        )}
                      </div>
                    );
                  })}
                      </div>
                    </div>
                  )}
                </Hoja>
              )}
            </div>
          );
        })()}

        {editingOrderId && (
          <div style={styles.editingBanner}><AlertTriangle size={14} /> Modificando pedido ya enviado — los cambios se reflejan en cocina.</div>
        )}
        {verComanda && totalItems > 0 && (
          <HojaComanda
            titulo={tituloMesas} lineas={lineasDraft} total={totalDraft} nota={note} onNota={setNote} editando={!!editingOrderId} enviando={enviando}
            destino={necesitaDestino && !editingOrderId && destinoListo ? resumenDestino(destinoNorm, estaciones, pisos, nombrePiso(config, pisoDeMesaId(mesas, selectedMesa, config) || pisoVista)) : ""}
            onEnviar={() => enviarPedido(selectedMesa)} onCerrar={() => setVerComanda(false)}
          />
        )}
        {justSent && (
          <div className="enviado-pop" style={styles.sentBanner}><Check size={14} /> Pedido enviado a cocina</div>
        )}

        <div style={{ ...styles.catPillsWrap, position: "sticky", top: 0, zIndex: 6, background: "var(--c-f7f4ec-b)", boxShadow: "0 1px 0 var(--c-e4dfce-o)" }}>
          <div className="ms-buscar">
            <Search size={17} className="ms-buscar-icono" />
            <input style={{ ...styles.searchInput, width: "100%", boxSizing: "border-box", paddingLeft: 40, paddingRight: search ? 38 : 12 }} ref={buscadorProdRef} data-enter="blur" placeholder="Buscar producto…  ( / )" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && (
              <button aria-label="Borrar búsqueda" onClick={() => setSearch("")} style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", border: "none", color: "var(--c-8a8272-t)", cursor: "pointer" }}><X size={15} /></button>
            )}
          </div>
          {!search.trim() && (
            <Segmentado ariaLabel="Categoría" style={styles.catPills}>
              {(masPedidos.length >= 3 ? [FRECUENTES, ...categories] : categories).map((cat) => {
                const qtyInCat = (cat === FRECUENTES ? masPedidos : menu.filter((m) => m.cat === cat)).reduce((s, m) => s + (draft[m.id]?.qty || 0), 0);
                const isActive = (activeCat || categories[0]) === cat;
                return (
                  <button key={cat} role="tab" aria-selected={isActive} style={{ ...styles.catPill, ...(isActive ? styles.catPillActive : {}) }} onClick={() => setActiveCat(cat)}>
                    {cat}
                    {qtyInCat > 0 && <span style={styles.catPillBadge}>{qtyInCat}</span>}
                  </button>
                );
              })}
            </Segmentado>
          )}
        </div>

        <div className="ancho pedido-rejilla" style={{ ...styles.menuScroll, flex: "none", overflowY: "visible" }}>
          {(search.trim()
            ? menu.filter((m) => m.name.toLowerCase().includes(search.trim().toLowerCase()))
            : activeCat === FRECUENTES && masPedidos.length >= 3 ? masPedidos : menu.filter((m) => m.cat === (activeCat === FRECUENTES ? categories[0] : (activeCat || categories[0])))
          ).map((item) => {
            const conOpc = tieneOpciones(item);
            const d = draft[item.id];
            const lineas = conOpc ? Object.entries(draft).filter(([k, v]) => (v.baseId || k) === item.id) : [];
            const qtyTot = conOpc ? lineas.reduce((a, [, v]) => a + v.qty, 0) : (d?.qty || 0);
            const agotadoManual = !!item.agotado;
            const sinStock = !agotadoManual && faltaStock(item, insumos);
            const agotado = agotadoManual || (sinStock && !!config.inventarioBloquear);
            return (
              <div key={item.id} className="fila-prod" style={{ ...styles.menuRow, flexWrap: "wrap", opacity: agotado ? 0.5 : 1 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={styles.menuItemName}>{item.name} {agotadoManual && <span style={styles.agotadoTag}>AGOTADO</span>}{sinStock && <span style={styles.agotadoTag}>SIN STOCK</span>}</div>
                  {search.trim() && <div style={styles.menuItemCat}>{item.cat}</div>}
                  <div style={styles.menuItemPrice}>{conOpc ? "desde " : ""}{money(item.price)}</div>
                  {lineas.map(([k, v]) => (
                    <div key={k} style={styles.lineaOpc} className="anim-in">
                      <span style={styles.lineaOpcTxt}>{v.qty}× {v.mods && v.mods.length ? modsTexto(v.mods) : "Normal"}{v.nota ? ` · ${v.nota}` : ""}</span>
                      <button aria-label="Quitar una de esta opción" className="toque44" style={styles.lineaOpcBtn} onClick={() => addQty(k, -1)}><Minus size={11} /></button>
                      <button aria-label="Agregar una de esta opción" className="toque44" style={styles.lineaOpcBtn} onClick={() => addQty(k, 1)}><Plus size={11} /></button>
                    </div>
                  ))}
                </div>
                {conOpc ? (
                  <div style={styles.stepper}>
                    {qtyTot > 0 && <span style={styles.stepVal}>{qtyTot}</span>}
                    <button style={{ ...styles.stepBtn, ...(qtyTot > 0 ? {} : { width: 72, fontSize: 12.5, fontWeight: 600 }) }} disabled={agotado} aria-label={qtyTot > 0 ? "Agregar uno" : "Elegir opciones"} onClick={() => setModalItem(item)}>
                      {qtyTot > 0 ? <Plus size={14} /> : <span>Elegir</span>}
                    </button>
                  </div>
                ) : (
                  <div style={styles.stepper}>
                    <button aria-label={`Quitar uno de ${item.name}`} style={styles.stepBtn} disabled={agotado} onClick={() => addQty(item.id, -1)}><Minus size={14} /></button>
                    <span key={d?.qty || 0} className="num-bump" style={styles.stepVal}>{d?.qty || 0}</span>
                    <button aria-label={`Agregar uno de ${item.name}`} style={{ ...styles.stepBtn, ...styles.stepBtnPlus }} disabled={agotado} onClick={() => addQty(item.id, 1)}><Plus size={14} /></button>
                  </div>
                )}
                {!conOpc && d && d.qty > 0 && (
                  <div style={{ flexBasis: "100%", display: "flex", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "center", gap: 8, marginTop: 2 }}>
                    {notingItemId === item.id ? (
                      <>
                        <input
                          autoFocus style={{ ...styles.itemNoteInput, flex: "1 1 160px", minWidth: 0, width: "auto", marginTop: 0, padding: "10px 12px", fontSize: 16, borderRadius: 10 }} placeholder="Nota para este producto…" enterKeyHint="done"
                          value={d.nota} onChange={(e) => setItemNota(item.id, e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter") setNotingItemId(null); }}
                        />
                        <button style={styles.notaListoBtn} onMouseDown={(e) => e.preventDefault()} onClick={() => setNotingItemId(null)}><Check size={16} /> Listo</button>
                        {(notasComunes[item.id] || []).length > 0 && (
                          <div style={{ flexBasis: "100%", display: "flex", flexWrap: "wrap", gap: 6, justifyContent: "flex-end", marginTop: 6 }}>
                            {(notasComunes[item.id] || []).map((n) => (
                              <button key={n} type="button" className="toque44" onMouseDown={(e) => e.preventDefault()} onClick={() => setItemNota(item.id, n)} style={{ ...styles.notaBtn, ...(d.nota === n ? styles.notaBtnOn : {}) }}>{n}</button>
                            ))}
                          </div>
                        )}
                      </>
                    ) : (
                      <button style={{ ...styles.notaBtn, ...(d.nota ? styles.notaBtnOn : {}) }} onClick={() => setNotingItemId(item.id)}>
                        <PencilLine size={14} /> {d.nota ? d.nota : "Agregar nota"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {search.trim() && menu.filter((m) => m.name.toLowerCase().includes(search.trim().toLowerCase())).length === 0 && (
            <div style={styles.noResults}>Sin resultados para "{search}"</div>
          )}
          {!editingOrderId && totalItems === 0 && cuenta && cuentaOrders(orders, cuenta.id).length > 0 && (
            <div className="ms-fila-centro">
              <button style={{ ...styles.repeatBtn, margin: 0, alignSelf: "center" }} onClick={() => repetirUltimoPedido(cuenta)}><RotateCcw size={14} /> Repetir último pedido de esta cuenta</button>
            </div>
          )}
        </div>
        </div>

        <div className="ancho vidrio cap-barra" style={styles.orderBar}>
          {totalItems > 0 && (
            <button type="button" className="cap-resumen" onClick={() => setVerComanda(true)} aria-label="Ver la comanda antes de enviar">
              <span className="cap-cuenta" key={totalItems}>{totalItems}</span>
              <span className="cap-txt">{totalItems === 1 ? "producto" : "productos"} · <b>{money(totalDraft)}</b></span>
              <span className="cap-ver">Ver comanda ›</span>
            </button>
          )}
          {(notaAbierta || note) && (
            <input autoFocus={!note} placeholder="Nota general para cocina (opcional)" value={note} onChange={(e) => setNote(e.target.value)} style={styles.noteInput} />
          )}
          {necesitaDestino && !editingOrderId && totalItems > 0 && (
            <button type="button" onClick={() => setVerDestino(true)} aria-label="Elegir a dónde va el pedido"
              style={{ display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 8, minHeight: 44, padding: "0 14px", borderRadius: 14, border: `1px solid ${destinoListo ? "var(--btn2-line)" : "var(--accent)"}`, background: "var(--btn2-bg)", color: "var(--c-242019-t)", fontSize: 14, fontWeight: 600, cursor: "pointer", textAlign: "left" }}>
              <span style={{ opacity: 0.7, fontWeight: 600 }}>Va a</span>
              <span style={{ flex: "0 1 auto", textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: destinoListo ? "var(--btn2-fg)" : "var(--accent)", fontWeight: 700 }}>
                {destinoListo ? resumenDestino(destinoNorm, estaciones, pisos, nombrePiso(config, pisoDeMesaId(mesas, selectedMesa, config) || pisoVista)) : "Elegir a dónde va ›"}
              </span>
              {destinoListo && <span aria-hidden="true" style={{ marginLeft: "auto", opacity: 0.5, fontWeight: 700 }}>›</span>}
            </button>
          )}
          <div className="ms-fila-gap8">
            {editingOrderId && <button style={styles.cancelEditBtn} onClick={resetDraft}>Descartar</button>}
            {!(notaAbierta || note) && (
              <button style={{ ...styles.cancelEditBtn, flex: "0 0 auto", padding: "0 14px", display: "inline-flex", alignItems: "center", justifyContent: "center" }} onClick={() => setNotaAbierta(true)} aria-label="Agregar nota para cocina" title="Nota para cocina"><MessageSquarePlus size={18} /></button>
            )}
            <BotonAsync cargando="Enviando…" data-atajo="confirmar" style={{ ...styles.sendBtn, flex: 1, opacity: totalItems === 0 || enviando ? 0.4 : 1 }} disabled={totalItems === 0 || enviando} onClick={() => enviarPedido(selectedMesa)}>
              {editingOrderId ? <Check size={16} /> : <Send size={16} />}
              {enviando ? "Enviando…" : editingOrderId ? `Guardar cambios (${totalItems})` : `Enviar pedido ${totalItems > 0 ? `(${totalItems})` : ""}`}
            </BotonAsync>
          </div>
        </div>
      </div>
    );
  }

  const mesasVisibles = variosPisos ? mesasDelPiso(mesas, pisoVista, config) : mesas;

  // Todo lo que ya salió de cocina y falta llevar, por mesa: de todas las mesas o solo de las mías, según lo elegido en «Avisos» (más lo que sube/baja hacia el piso que atiendo).
  const paraServirPorMesa = (() => {
    const grupos = [];
    cuentas
      .filter((c) => c.estado === "abierta" || faltaEntregar(c, cuentaOrders(orders, c.id)))
      .forEach((c) => {
        const mia = c.mesero === meseroActual;
        const lineas = [];
        cuentaOrders(orders, c.id).forEach((o) => {
          if (o.estado === "cancelado") return;
          o.items.forEach((it, idx) => {
            const n = itemListos(o, it) - itemServidos(o, it);
            const traspasoAqui = variosPisos && pisoEntregaDeLinea(it, config) === pisoVista && pisoPrepDeLinea(it, config) !== pisoVista;
            if (!mia && !traspasoAqui && !todasLasMesas) return;
            if (n > 0) lineas.push({ orderId: o.id, idx, nombre: itemNombre(it), n, faltan: it.qty - itemListos(o, it), ts: o.ts, desde: traspasoAqui ? nombrePiso(config, pisoPrepDeLinea(it, config)) : null, de: mia ? null : c.mesero });
          });
        });
        if (lineas.length > 0) grupos.push({ mesa: c.mesa, externa: esExterna(c), pagada: c.estado === "pagada", nombre: mesaNombre(mesas, c.mesa), lineas: lineas.sort((a, b) => a.ts - b.ts), ts: Math.min(...lineas.map((l) => l.ts)) });
      });
    return grupos.sort((a, b) => a.ts - b.ts);
  })();

  return (
    <div style={styles.screen}>
      {avisoListo && (
        <button type="button" className="isla-aviso" onClick={() => (avisoListo.mesa ? enterMesa(avisoListo.mesa) : setAvisoListo(null))}>
          <Volume2 size={16} /> <span className="isla-aviso-txt">{avisoListo.texto}</span>{avisoListo.mesa && <span className="isla-aviso-ir">Ir a la mesa ›</span>}
        </button>
      )}
      <AvisoActivarNotificaciones />
      {menuMesa != null && (() => {
        const c = cuentaDeMesa(cuentas, menuMesa);
        return <HojaAcciones titulo={mesaNombre(mesas, menuMesa)} subtitulo={c ? (esPorLiberar(c) ? "Ya pagó · por liberar" : `Con cuenta desde ${timeLabel(c.ts)}`) : "Libre"} acciones={accionesMesa(menuMesa)} onCerrar={() => setMenuMesa(null)} />;
      })()}
      <HojaLiberarMesa liberarCuenta={liberarCuenta} setLiberarCuenta={setLiberarCuenta} mesas={mesas} liberarMesa={liberarMesa} enterMesa={enterMesa} />
      <div className="ancho" style={styles.mesaGridHeader}>
        <div>
          <div style={styles.pageEyebrow}>SALÓN</div>
          <div style={styles.pageTitle}>Mesas</div>
        </div>
        <button type="button" className="ms-btn-avisos" onClick={() => setVerAvisos(true)} aria-label="Avisos de platos listos" title="Avisos de platos listos">
          {sonidoAviso.silencio ? <VolumeX size={18} /> : <Volume2 size={18} />}
          <span>{sonidoAviso.silencio ? "Sin sonido" : todasLasMesas ? "Todas las mesas" : "Mis mesas"}</span>
        </button>
      </div>
      {verAvisos && <HojaAvisosMesero sonido={sonidoAviso} setSonido={setSonidoAviso} avisos={avisosMesero} setAvisos={setAvisosMesero} onCerrar={() => setVerAvisos(false)} />}
      <Segmentado className="ancho" ariaLabel="Vista de mesas" style={styles.vistaMesasSwitch}>
        <button role="tab" aria-selected={vistaMesas === "grid"} style={{ ...styles.vistaMesasBtn, ...(vistaMesas === "grid" ? styles.vistaMesasBtnActive : {}) }} onClick={() => setVistaMesas("grid")}>Cuadrícula</button>
        <button role="tab" aria-selected={vistaMesas === "plano"} style={{ ...styles.vistaMesasBtn, ...(vistaMesas === "plano" ? styles.vistaMesasBtnActive : {}) }} onClick={() => setVistaMesas("plano")}>Plano</button>
      </Segmentado>
      {variosPisos && <SelectorPisos pisos={pisos} pisoVista={pisoVista} cuentas={cuentas} mesas={mesas} config={config} elegirPisoVista={elegirPisoVista} />}
      <div style={styles.mesasScroll} data-swipe-pestanas="">
        <ParaServirAhora paraServirPorMesa={paraServirPorMesa} umbralesServir={umbralesServir} ahoraServir={ahoraServir} enterMesa={enterMesa} servirLinea={servirLinea} servirItem={servirItem} />
      <Transicion clave={`${vistaMesas}|${pisoVista}`} indice={(vistaMesas === "plano" ? 1000 : 0) + Math.max(0, pisos.findIndex((p) => p.id === pisoVista))}>
      {vistaMesas === "plano" ? (
        <div style={{ padding: "0 16px 16px" }}>
          <PlanoSalon mesas={mesasVisibles} zonas={planoDe(config, pisoVista).zonas || []} alto={planoDe(config, pisoVista).alto || 100} cuentas={cuentas} orders={orders} editable={false} onTapMesa={tocarMesa} />
        </div>
      ) : (
        <GrillaMesas mesasVisibles={mesasVisibles} mesas={mesas} cuentas={cuentas} orders={orders} reservas={reservas} variosPisos={variosPisos} tocarMesa={tocarMesa} setMenuMesa={setMenuMesa} />
      )}
      </Transicion>
      <ExternosLista cuentas={cuentas} orders={orders} mesas={mesas} enterMesa={enterMesa} setNuevoExterno={setNuevoExterno} />
      </div>
      {nuevoExterno && <NuevoPedidoExterno tipo={nuevoExterno} onCancel={() => setNuevoExterno(null)} onCrear={crearExterno} />}
    </div>
  );
}
