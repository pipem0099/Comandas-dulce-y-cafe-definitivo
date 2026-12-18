export const store = { cuentas: {}, deudas: {}, auditoria: [] };
const clon = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
export async function actualizarCuenta(id, mut) { const r = mut(clon(store.cuentas[id]) ?? null); if (r === undefined || r === null) return { ok: true, valor: store.cuentas[id] }; store.cuentas[id] = clon(r); return { ok: true, valor: r }; }
export async function actualizarDeuda(id, mut, { permitirNuevo = false } = {}) { const a = clon(store.deudas[id]) ?? null; if (a === null && !permitirNuevo) return { ok: true, valor: null }; const r = mut(a); if (r === undefined || r === null) return { ok: true, valor: store.deudas[id] }; store.deudas[id] = clon(r); return { ok: true, valor: r }; }
export function registrarAuditoria(e) { store.auditoria.push(e); }
export async function getCollectionRange() { return Object.values(store.deudas); }
export const saveOrdersMap = async () => {};
const noop = () => {};
export const parcharCuenta = async (id, patch) => { store.cuentas[id] = { ...store.cuentas[id], ...patch }; };
export const  avisarFalloGuardado = noop, observarPendientes = noop, ultimoErrorDeEscritura = () => "";
export const obtenerIdToken = async () => "t";
// Las rutas que una prueba siembre en `store` sí se leen y se escriben (el resto no hace nada)
const carpeta = (path) => path.split("/").reduce((o, k) => (o ? (o[k] ||= {}) : o), store[path.split("/")[0]] ? store : null);
export const updateRecord = async (p, id, v) => { const c = carpeta(p); if (c) c[id] = { ...c[id], ...v }; return true; };
export const saveShared = async () => true, getRecord = async () => null, saveCollectionArray = async () => true, mergeCollectionArray = async () => true;
export const subscribeShared = (k, d, cb) => { if (store[k]) cb(clon(store[k])); return () => {}; }, subscribeCollection = () => () => {}, saveRecord = async (p, id, v) => { const c = carpeta(p); if (c) c[id] = v; return true; }, deleteRecord = async () => true, subscribeCollectionSince = () => () => {}, getCollectionAll = async () => [], subscribeCollectionWhere = () => () => {};
// Funciones del trabajo sin conexión (en las pruebas siempre hay "internet")
export const observarConexion = (cb) => { cb({ conectado: true, pendientes: 0, conflictos: 0, sincronizando: false }); return () => {}; };
export const estaConectado = () => true;
export const conflictosSinConexion = () => [];
export const descartarConflictoSinConexion = async () => {};
export const reintentarConflictoSinConexion = async () => {};
export const sincronizarAhora = async () => {};
// Facturación (la usa el detalle de un día en Análisis → Reportes, que muestra «Factura electrónica»): en las pruebas no hay nada en cola.
export const facturasEnCola = () => new Set();
export const solicitarFacturacion = async () => ({ ok: true });
export const emitirFacturaCuenta = async () => ({ ok: true });
// Bitácora de control y reparto de propinas (Análisis → Pérdidas y Reportes los importan): en las pruebas no hay registros ni se guarda nada.
export const leerBitacora = async () => ({ ok: true, lista: [] });
export const borrarBitacora = async () => ({ ok: true });
export const guardarReparto = async () => ({ ok: true });
export const anularRepartoPropinas = async () => ({ ok: true });

export const llamadasAcceso = [];
export const iniciarSesion = async (correo, clave) => { llamadasAcceso.push([correo, clave]); return { ok: true }; };
export const enviarCorreoCambioClave = async () => ({ ok: true }), crearCuentaPropietaria = async () => ({ ok: true }), reenviarVerificacion = async () => ({ ok: true }), sesionVerificada = async () => true;
export const ahoraServidor = () => Date.now();
export const updateShared = (...a) => (typeof a[a.length-1] === 'function' ? () => {} : Promise.resolve(true));
