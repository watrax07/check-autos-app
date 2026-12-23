// Dibujo del auto desplegado (vista superior + costados + frente + parte trasera).
// Las mismas formas se usan en pantalla (SVG) y en el PDF (vectorial).
// Solo comandos absolutos M, L, C y Z.
import { TIPOS_DANO } from "./catalogo.js";
export const ANCHO = 600, ALTO = 765;

export function comandos(d) {
  return [...d.matchAll(/([MLCZ])([^MLCZ]*)/g)].map(([, c, n]) => ({ c, n: (n.match(/-?[\d.]+/g) || []).map(Number) }));
}
const espejo = d => comandos(d).map(({ c, n }) => c + n.map((v, i) => i % 2 ? v : ANCHO - v).join(" ")).join("");
const circulo = (x, y, r) => {
  const k = +(r * 0.5523).toFixed(2);
  return `M${x + r} ${y}C${x + r} ${y + k} ${x + k} ${y + r} ${x} ${y + r}C${x - k} ${y + r} ${x - r} ${y + k} ${x - r} ${y}C${x - r} ${y - k} ${x - k} ${y - r} ${x} ${y - r}C${x + k} ${y - r} ${x + r} ${y - k} ${x + r} ${y}Z`;
};

const costado = [
  ["guardafango-del", "Guardafango delantero", "M78 132C92 126 104 130 108 140C114 180 117 220 118 262L66 262L66 243C104 240 104 170 66 167L66 150C66 140 70 134 78 132Z"],
  ["puerta-del", "Puerta delantera", "M66 266L118 266C120 304 120 340 120 378L66 378Z"],
  ["puerta-tras", "Puerta trasera", "M66 382L120 382C120 418 120 452 119 486L66 486Z"],
  ["guardafango-tras", "Guardafango trasero", "M66 490L119 490C118 540 114 590 108 626C100 634 84 634 76 630C68 626 66 612 66 602L66 573C104 570 104 500 66 497Z"],
  ["ventana-del", "Ventana delantera", "M123 284C136 300 150 318 160 332C163 346 164 362 164 378L124 378C124 340 124 310 123 284Z", "vidrio"],
  ["ventana-tras", "Ventana trasera", "M124 382L164 382C164 410 163 440 158 458C148 470 136 480 123 488C124 450 124 410 124 382Z", "vidrio"],
  ["estribo", "Estribo", "M48 240L62 240L62 500L48 500Z"],
  ["espejo", "Espejo", "M122 266L122 246C126 236 144 236 148 246L148 264C140 270 130 270 122 266Z"],
  ["llanta-del", "Llanta delantera", circulo(58, 205, 29), "llanta"],
  ["llanta-tras", "Llanta trasera", circulo(58, 535, 29), "llanta"],
];
const centro = [
  ["parachoques-del", "Parachoques delantero", "M208 42C245 30 355 30 392 42C396 50 398 62 398 72L202 72C202 62 204 50 208 42Z"],
  ["parrilla", "Parrilla", "M254 76L346 76L340 106L260 106Z"],
  ["capo", "Capó", "M222 250C216 200 222 165 238 148C258 134 342 134 362 148C378 165 384 200 378 250C340 236 260 236 222 250Z"],
  ["parabrisas", "Parabrisas", "M222 256C260 242 340 242 378 256L362 316C330 306 270 306 238 316Z", "vidrio"],
  ["techo", "Techo", "M238 322C270 312 330 312 362 322C366 380 366 420 362 476C330 484 270 484 238 476C234 420 234 380 238 322Z"],
  ["luneta", "Luneta trasera", "M238 482C270 490 330 490 362 482L376 532C340 544 260 544 224 532Z", "vidrio"],
  ["maletera", "Maletera", "M223 538C260 550 340 550 377 538C380 570 378 596 370 612C340 624 260 624 230 612C222 596 220 570 223 538Z"],
  ["porton", "Panel trasero", "M252 654L348 654L344 686L256 686Z"],
  ["parachoques-tras", "Parachoques trasero", "M202 690L398 690C398 704 396 716 392 726C355 736 245 736 208 726C204 716 202 704 202 690Z"],
];
const faros = [
  ["faro-del", "Faro delantero", "M204 76L250 76L255 106C236 108 216 104 208 96C205 90 204 84 204 76Z", "faro"],
  ["faro-tras", "Faro trasero", "M208 666C214 658 230 654 248 654L252 686L203 686C203 678 204 672 208 666Z", "faro-tras"],
];
const lado = (lista, sufijo, nombre, voltear) => lista.map(([id, n, d, t]) => ({ id: `${id}-${sufijo}`, nombre: `${n} (${nombre})`, d: voltear ? espejo(d) : d, clase: t || "chapa" }));
export const ZONAS = [
  ...centro.map(([id, nombre, d, t]) => ({ id, nombre, d, clase: t || "chapa" })),
  ...lado(faros, "piloto", "piloto", false), ...lado(faros, "copiloto", "copiloto", true),
  ...lado(costado, "piloto", "piloto", false), ...lado(costado, "copiloto", "copiloto", true),
];
export const zonaDe = id => ZONAS.find(z => z.id === id);
export const RELLENO = { chapa: [255, 255, 255], vidrio: [205, 220, 233], llanta: [55, 65, 81], faro: [254, 243, 199], "faro-tras": [254, 205, 205] };

// Detrás: siluetas. Delante: detalles que no se pueden marcar.
const silueta = ["M118 262C135 280 154 306 168 328C174 370 174 430 164 464C150 482 134 500 118 522L118 262Z", "M219 258L236 320C231 380 231 420 236 478L221 534C211 440 211 340 219 258Z"];
const rin = y => [circulo(58, y, 17), circulo(58, y, 5), `M58 ${y - 17}L58 ${y - 5}`, `M58 ${y + 5}L58 ${y + 17}`, `M41 ${y}L53 ${y}`, `M63 ${y}L75 ${y}`];
const detalle = ["M106 352L110 352L110 370L106 370Z", "M106 458L110 458L110 476L106 476Z", "M250 164C244 184 243 208 245 230"];
export const FONDO = silueta.flatMap(d => [d, espejo(d)]);
export const DETALLES = [...detalle, "M262 86L338 86", "M261 95L339 95", "M276 48L324 48L324 62L276 62Z", "M274 662L326 662L326 678L274 678Z", "M236 713L364 713"].flatMap((d, i) => i < 3 ? [d, espejo(d)] : [d]);
export const RINES = [205, 535].flatMap(rin).flatMap(d => [d, espejo(d)]);
export const TEXTOS = [["FRENTE", 300, 20], ["POSTERIOR", 300, 757], ["PILOTO", 96, 100], ["COPILOTO", 504, 100]];

const orden = Object.keys(TIPOS_DANO);
export function peorPorZona(danos) {
  const r = {};
  for (const d of danos) if (!r[d.zona] || orden.indexOf(d.tipo) > orden.indexOf(r[d.zona])) r[d.zona] = d.tipo;
  return r;
}
export function centroDe(zona) {
  const p = comandos(zonaDe(zona).d).flatMap(({ n }) => n), xs = p.filter((_, i) => !(i % 2)), ys = p.filter((_, i) => i % 2);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}
const rgb = c => `rgb(${c.join(",")})`;

// Acercamientos para tocar con comodidad en el celular: [nombre, x, y, ancho, alto].
export const VISTAS = {
  todo: ["Completo", 22, 0, 556, ALTO], piloto: ["Piloto", 14, 84, 172, 556], arriba: ["Arriba", 198, 126, 204, 506],
  copiloto: ["Copiloto", 414, 84, 172, 556], frente: ["Frente", 190, 4, 220, 116], atras: ["Atrás", 190, 636, 220, 128],
};
export function svgAuto(danos, editable, vista = "todo") {
  const pintadas = peorPorZona(danos);
  return `<svg class="auto${editable ? " editable" : ""}" viewBox="${VISTAS[vista].slice(1).join(" ")}" data-vista="${vista}" role="group" aria-label="Mapa del vehículo">
    ${FONDO.map(d => `<path d="${d}" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>`).join("")}
    ${ZONAS.map(z => `<path class="zona" data-zona="${z.id}" d="${z.d}" ${editable ? `tabindex="0" role="button" aria-label="${z.nombre}"` : ""}
      style="fill:${rgb(pintadas[z.id] ? TIPOS_DANO[pintadas[z.id]].rgb : RELLENO[z.clase])}"><title>${z.nombre}</title></path>`).join("")}
    <g fill="none" stroke="#94a3b8" stroke-width="1.5" pointer-events="none">${[...DETALLES, ...RINES].map(d => `<path d="${d}"/>`).join("")}</g>
    <g class="rotulos" pointer-events="none">${TEXTOS.map(([t, x, y]) => `<text x="${x}" y="${y}">${t}</text>`).join("")}</g>
    ${danos.map((d, i) => `<g class="pin" data-dano="${d.id}" transform="translate(${d.x} ${d.y})"><circle r="24" fill="transparent"/><circle r="13" fill="#111827" stroke="#fff" stroke-width="2.5"/><text y="5">${i + 1}</text></g>`).join("")}
  </svg>`;
}
