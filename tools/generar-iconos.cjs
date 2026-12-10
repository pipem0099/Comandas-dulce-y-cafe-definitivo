const { chromium } = require("/opt/node22/lib/node_modules/playwright");
const fs = require("fs"), path = require("path");
// escala del dibujo dentro del lienzo: «any» lo llena más; «maskable» queda dentro de la zona segura (círculo del 80 %)
const svg = (esc, redondo = false) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
<defs>
  <linearGradient id="fondo" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#165C45"/><stop offset="0.55" stop-color="#0D3B2D"/><stop offset="1" stop-color="#082219"/></linearGradient>
  <radialGradient id="luz" cx="0.3" cy="0.18" r="0.7"><stop offset="0" stop-color="#3FBF8F" stop-opacity="0.30"/><stop offset="1" stop-color="#3FBF8F" stop-opacity="0"/></radialGradient>
  <linearGradient id="taza" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FBF4E4"/><stop offset="1" stop-color="#E7D9B8"/></linearGradient>
  <linearGradient id="vapor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9C77D"/><stop offset="1" stop-color="#C99B4A"/></linearGradient>
</defs>
<rect width="512" height="512" ${redondo ? 'rx="112"' : ""} fill="url(#fondo)"/>
<rect width="512" height="512" ${redondo ? 'rx="112"' : ""} fill="url(#luz)"/>
<g transform="translate(256 256) scale(${esc}) translate(-253 -262)">
  <!-- vapor -->
  <g fill="none" stroke="url(#vapor)" stroke-width="13" stroke-linecap="round">
    <path d="M222 194 C203 172 241 156 222 128"/>
    <path d="M268 194 C249 172 287 156 268 128"/>
  </g>
  <!-- asa -->
  <path d="M334 246 H352 C392 246 392 322 346 322 H326" fill="none" stroke="url(#taza)" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- cuerpo de la taza -->
  <path d="M148 224 H340 V272 C340 334 298 374 244 374 C190 374 148 334 148 272 Z" fill="url(#taza)"/>
  <!-- café en el borde -->
  <ellipse cx="244" cy="224" rx="96" ry="14" fill="#0D3B2D"/>
  <ellipse cx="244" cy="226" rx="84" ry="9" fill="#2B1A12"/>
  <!-- plato -->
  <rect x="124" y="388" width="240" height="13" rx="6.5" fill="url(#vapor)"/>
</g>
</svg>`;
(async () => {
  const b = await chromium.launch(); const sal = process.argv[2]; fs.mkdirSync(sal, { recursive: true });
  const hacer = async (nombre, lado, esc, redondo = false) => {
    const p = await b.newPage({ viewport: { width: lado, height: lado }, deviceScaleFactor: 1 });
    await p.setContent(`<body style="margin:0;background:${redondo ? "transparent" : "#082219"}">${svg(esc, redondo)}</body>`);
    await p.screenshot({ path: path.join(sal, nombre), omitBackground: redondo });
    await p.close();
  };
  await hacer("icon-512.png", 512, 1.2); await hacer("icon-192.png", 192, 1.2);
  await hacer("icon-maskable-512.png", 512, 0.95);
  await hacer("apple-touch-icon.png", 180, 1.2);
  await hacer("favicon-64.png", 64, 1.3); await hacer("favicon-32.png", 32, 1.35);
  // vista previa: cuadrado completo, recorte redondo (Android) y tamaño pequeño
  const p = await b.newPage({ viewport: { width: 1100, height: 420 }, deviceScaleFactor: 1 });
  await p.setContent(`<body style="margin:0;background:#1b1c20;display:flex;gap:28px;align-items:center;justify-content:center;height:420px;font:12px sans-serif;color:#aaa">
   <div style="text-align:center"><div style="width:300px;height:300px">${svg(1.2)}</div>cuadrado</div>
   <div style="text-align:center"><div style="width:300px;height:300px;border-radius:50%;overflow:hidden">${svg(0.95)}</div>recorte redondo (maskable)</div>
   <div style="text-align:center"><div style="width:120px;height:120px;border-radius:27px;overflow:hidden;margin:0 auto 10px">${svg(1.2)}</div><div style="width:48px;height:48px;border-radius:11px;overflow:hidden;margin:0 auto 10px">${svg(1.2)}</div><div style="width:32px;height:32px;border-radius:7px;overflow:hidden;margin:0 auto">${svg(1.35)}</div>pequeños</div></body>`);
  await p.screenshot({ path: path.join(sal, "vista-previa.png") });
  await b.close();
})();
