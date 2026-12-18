import { useEffect, useState } from "react";
import { saveRecord } from "./firebase.js";

/* Color de acento de CADA persona: en su perfil (lo sigue a cualquier equipo) y en este equipo como colors_<uid>. */
const ULTIMO = "colors_ultimo";
const leer = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const escribir = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} };
export const colorInicial = () => leer(`colors_${leer(ULTIMO)}`);
export const olvidarUltimo = () => escribir(ULTIMO, null);

export function useMiColor(usuario) {
  const uid = usuario && usuario.uid;
  const [, repintar] = useState(0);
  useEffect(() => { const f = () => repintar((n) => n + 1); window.addEventListener("mi-color", f); return () => window.removeEventListener("mi-color", f); }, []);
  useEffect(() => { if (uid) { escribir(ULTIMO, uid); escribir(`colors_${uid}`, usuario.color); repintar((n) => n + 1); } }, [uid, usuario && usuario.color]); // eslint-disable-line react-hooks/exhaustive-deps
  return uid ? leer(`colors_${uid}`) || usuario.color || null : null;
}

export async function guardarMiColor(uid, color) {
  escribir(`colors_${uid}`, color);
  window.dispatchEvent(new Event("mi-color"));
  // Se escribe EXACTAMENTE perfiles/<uid>/color: es lo único del perfil que las reglas dejan cambiar a cada persona
  return saveRecord(`perfiles/${uid}`, "color", color || null);
}
