/*
 * Libro de movimientos: solo se agrega. Cada asiento mueve un monto `desde` un lugar `hacia` otro
 * (null = fuera del negocio). Los saldos se calculan sumando; un error se corrige con un reverso.
 * Las reglas de Firebase (finanzas/libro) exigen lo mismo que este archivo. Pruebas: npm run libro:probar
 */
export const LUGARES = ["caja", "boveda", "banco", "datafono"];

const base = ({ id, monto, usuario, nota, ahora = Date.now() }) => {
  if (!Number.isInteger(monto) || monto <= 0) throw new Error("monto-invalido");
  return { id, ts: ahora, monto, uid: usuario.uid, por: usuario.nombre, ...(nota && nota.trim() ? { nota: nota.trim().slice(0, 300) } : {}) };
};

/** Saldo inicial de un lugar. El id es fijo: solo puede existir uno por lugar (y por caja). */
export function saldoInicial({ lugar, cajaId = "principal", ...d }) {
  if (!LUGARES.includes(lugar)) throw new Error("lugar-invalido");
  const id = lugar === "caja" ? `inicial-caja-${cajaId}` : `inicial-${lugar}`;
  return { ...base({ ...d, id }), tipo: "saldo_inicial", hacia: lugar, ...(lugar === "caja" ? { cajaId } : {}) };
}

/** Excedente sobre la base que pasa de la caja a la bóveda (null si no hay excedente). */
export function cierreABoveda({ turnoId, cajaId = "principal", contado, baseDiaria, retiros = 0, ...d }) {
  const excedente = Math.max(0, Math.round(contado) - Math.round(baseDiaria)) + Math.round(retiros);
  if (excedente <= 0) return null;
  // id fijo por turno: un doble toque o un reintento no guarda el cierre dos veces
  return { ...base({ ...d, id: `cierre-${turnoId}`, monto: excedente }), dejado: Math.round(baseDiaria), tipo: "cierre_boveda", desde: "caja", hacia: "boveda", cajaId, turnoId };
}

/** Asiento contrario a uno existente. Id fijo: cada asiento se reversa una sola vez. */
export function reversoDe(original, { usuario, nota, ahora }) {
  if (!nota || !nota.trim()) throw new Error("nota-obligatoria");
  if (original.tipo === "reverso") throw new Error("no-se-reversa-un-reverso");
  return {
    ...base({ id: `rev-${original.id}`, monto: original.monto, usuario, nota, ahora }), tipo: "reverso", corrige: original.id,
    ...(original.hacia ? { desde: original.hacia } : {}), ...(original.desde ? { hacia: original.desde } : {}),
    ...(original.cajaId ? { cajaId: original.cajaId } : {}),
  };
}

/** Iguala la bóveda al conteo físico (null si ya coincide). La diferencia afecta solo la ganancia. */
export function ajusteAlConteo({ id, contado, esperado, usuario, nota, ahora, lugar = "boveda" }) {
  const dif = Math.round(contado) - Math.round(esperado);
  if (!dif) return null;
  if (!nota || !nota.trim()) throw new Error("nota-obligatoria");
  return { ...base({ id, monto: Math.abs(dif), usuario, nota, ahora }), tipo: "ajuste", bolsillo: "ganancia", ...(dif > 0 ? { hacia: lugar } : { desde: lugar }) };
}

/* Lo que se registra a mano en la bóveda: cada motivo sale de (o entra a) un solo bolsillo. */
export const MANUALES = {
  proveedor: { label: "Proveedor", tipo: "gasto", bolsillo: "insumos" },
  gasto: { label: "Gasto", tipo: "gasto", bolsillo: "operativo" },
  retiro: { label: "Retiro dueño", tipo: "retiro_dueno", bolsillo: "ganancia" },
  fijo: { label: "Gasto fijo", tipo: "gasto", bolsillo: "operativo", concepto: "fijo" }, // arriendo, servicios: ya se apartan por día
  nomina: { label: "Nómina", tipo: "gasto", bolsillo: "operativo", concepto: "nomina" }, // ya se calcula por horas: no se resta dos veces
  aporte: { label: "Aporte", tipo: "aporte", bolsillo: "ganancia", entra: true },
};

/* Lo que el datáfono consigna al banco (ya sin comisión): no es ganancia nueva, la venta ya se contó. */
export const CONSIGNACION = { label: "Consignación datáfono", tipo: "consignacion", entra: true };

/** Banco = lo anotado en el libro + las transferencias verificadas que se pagaron después del saldo inicial. */
export function saldoBanco(asientos, verificaciones) {
  const inicial = Object.values(asientos || {}).find((a) => a.id === "inicial-banco");
  if (!inicial) return null;
  const transferencias = Object.values(verificaciones || {}).filter((v) => (v.pagoTs || v.ts) > inicial.ts).reduce((s, v) => s + (Number(v.monto) || 0), 0);
  return saldos(asientos).banco + transferencias;
}

export function movimientoBoveda({ clase, id, monto, esperado, usuario, nota, ahora, lugar = "boveda" }) {
  const m = clase === "consignacion" && lugar === "banco" ? CONSIGNACION : MANUALES[clase];
  if (!m) throw new Error("clase-invalida");
  if (!m.entra && (!nota || !nota.trim())) throw new Error("nota-obligatoria");
  if (!m.entra && monto > esperado) throw new Error("saldo-insuficiente");
  return { ...base({ id, monto, usuario, nota, ahora }), tipo: m.tipo, bolsillo: m.bolsillo, ...(m.concepto ? { concepto: m.concepto } : {}), ...(m.entra ? { hacia: lugar } : { desde: lugar }) };
}

/** Salida de la bóveda al repartir propinas. Id ligado al reparto. */
export function salidaPropinas({ repartoId, monto, usuario, ahora }) {
  return { ...base({ id: `prop-${repartoId}`, monto, usuario, ahora }), tipo: "propinas", bolsillo: "propinas", desde: "boveda" };
}

/** Gastos pagados desde la bóveda que se restan en «Lo que me queda» (sin nómina ni proveedores, ni los deshechos). */
export function gastosBoveda(asientos, desde, hasta) {
  const lista = Object.values(asientos || {});
  const deshechos = new Set(lista.filter((a) => a.tipo === "reverso").map((a) => a.corrige));
  const validos = lista.filter((a) => a.tipo === "gasto" && a.bolsillo === "operativo" && !a.concepto && !deshechos.has(a.id) && a.ts >= desde && a.ts < hasta);
  return { total: validos.reduce((s, a) => s + a.monto, 0), cuantos: validos.length };
}

/** Traslado de la caja fuerte al banco: mueve plata, no es gasto (no lleva bolsillo). */
export function traslado({ id, monto, esperado, usuario, nota, ahora }) {
  if (monto > esperado) throw new Error("saldo-insuficiente");
  return { ...base({ id, monto, usuario, nota, ahora }), tipo: "traslado", desde: "boveda", hacia: "banco" };
}

/** Ciclo de la caja fuerte: lo que ha entrado desde la última vez que quedó en $0. Los registros deshechos no cuentan. */
export function cicloBoveda(asientos) {
  const lista = Object.values(asientos || {});
  const deshechos = new Set(lista.filter((a) => a.tipo === "reverso").map((a) => a.corrige));
  let saldo = 0, acumulado = 0, desde = null;
  lista.filter((a) => a.tipo !== "reverso" && !deshechos.has(a.id) && (a.desde === "boveda" || a.hacia === "boveda")).sort((a, b) => a.ts - b.ts).forEach((a) => {
    if (a.hacia === "boveda") { saldo += a.monto; acumulado += a.monto; }
    else { saldo -= a.monto; if (saldo <= 0) { acumulado = 0; desde = a.ts; } }
  });
  return { acumulado, desde };
}

export function saldos(asientos) {
  const s = { caja: 0, boveda: 0, banco: 0, datafono: 0 };
  Object.values(asientos || {}).forEach((a) => {
    if (a.desde) s[a.desde] -= a.monto;
    if (a.hacia) s[a.hacia] += a.monto;
  });
  return s;
}
