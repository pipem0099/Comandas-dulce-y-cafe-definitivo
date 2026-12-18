/* Personas que ya entraron en ESTE equipo: nombre y correo (nunca la clave). Sirve para elegir «quién eres» y escribir solo la clave. */
const CLAVE = "cuentas_recientes";
const MAX = 8;
export function cuentasRecientes() {
  try { const l = JSON.parse(localStorage.getItem(CLAVE) || "[]"); return Array.isArray(l) ? l.filter((c) => c && c.correo) : []; } catch (e) { return []; }
}
const guardar = (l) => { try { localStorage.setItem(CLAVE, JSON.stringify(l.slice(0, MAX))); } catch (e) {} };
export function recordarCuenta({ correo, nombre }) {
  const c = String(correo || "").trim().toLowerCase();
  if (!c) return;
  const previa = cuentasRecientes().find((x) => x.correo === c);
  guardar([{ correo: c, nombre: nombre || (previa && previa.nombre) || "", ts: Date.now() }, ...cuentasRecientes().filter((x) => x.correo !== c)]);
}
export function olvidarCuenta(correo) { guardar(cuentasRecientes().filter((x) => x.correo !== String(correo || "").toLowerCase())); }
