import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { LineaEstados, PASOS, pasoDe } from "../../src/pantallas/mesero/LineaEstados.jsx";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let fallas = 0; const ok = (c, t) => { if (!c) fallas++; console.log(`${c ? "✔" : "✘"} ${t}`); };
ok(["pendiente", "preparando", "listo", "servido"].map((e) => pasoDe({ estado: e })).join() === "1,2,3,4", "Los 4 estados de datos se ven como 4 pasos: Enviado, Preparando, Listo, Servido");
ok(PASOS.map((p) => p.corto).join(" > ") === "Enviado > Preparando > Listo > Servido", "Nombres de los pasos para el mesero");
const cont = document.createElement("div"); document.body.appendChild(cont);
await act(async () => { createRoot(cont).render(<LineaEstados paso={2} etiquetas />); });
ok(cont.querySelectorAll(".le-linea i").length === 4 && !!cont.querySelector('[aria-label="Estado: Preparando"]') && cont.textContent.includes("Servido"), "La línea dibuja 4 segmentos, anuncia el estado y muestra los nombres");
const llenos = [...cont.querySelectorAll(".le-linea i")].filter((i) => i.style.background).length;
ok(llenos === 2, "En «Preparando» se rellenan 2 de 4 segmentos");
console.log(fallas ? `✘ ${fallas} fallas` : "Todo correcto"); process.exit(fallas ? 1 : 0);
