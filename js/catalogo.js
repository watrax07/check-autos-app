// Servicios que ofrece Check Autos y desde qué plan se incluyen.
export const SERVICIOS = {
  escaner: "Diagnóstico con escáner", mecanica: "Revisión mecánica integral", motor: "Motor y transmisión", frenos: "Frenos y suspensión",
  electrico: "Sistema eléctrico", abs: "ABS y Airbags", informe: "Informe técnico",
  km: "Kilometraje real", vin: "VIN y número de motor", fotos: "Evidencia fotográfica", historial: "Informe historial vehicular",
  infescaner: "Informe del escáner", videoscopia: "Videoscopía especializada", manejo: "Prueba de manejo",
  aceite: "Analizador de aceite", gases: "Analizador de gases", lunas: "Reporte de lunas polarizadas", fluidos: "Evaluación de calidad de fluidos", seguridad: "Inspección integral de seguridad",
};
const TODOS = Object.keys(SERVICIOS);
export const PLANES = {
  basico: { texto: "Básico", precio: "S/ 220", servicios: TODOS.slice(0, 7), rgb: [200, 24, 34] },
  vip: { texto: "VIP", precio: "S/ 260", servicios: TODOS.slice(0, 14), rgb: [17, 24, 39], nota: "Más solicitado" },
  premium: { texto: "Premium", precio: "S/ 290", servicios: TODOS, rgb: [161, 116, 24] },
  libre: { texto: "No especificado", precio: "", servicios: ["informe"], rgb: [71, 85, 105] },
};

// Qué se revisa. Cada punto pertenece a un servicio y solo aparece si ese servicio está elegido.
const SECCIONES = [
  { id: "carroceria", servicio: "mecanica", titulo: "Carrocería", items: ["Golpe delantero", "Golpe trasero", "Parachoques", "Puertas", "Capó", "Maletera", "Vidrios / Parabrisas"] },
  { id: "habitaculo", servicio: "mecanica", titulo: "Habitáculo", items: ["Asientos", "Controles del volante", "Radio / Multimedia", "Aire acondicionado", "Sunroof", "Luces interiores", "Limpia parabrisas", "Claxon", "Controles adicionales"] },
  { id: "motor-superior", servicio: "motor", titulo: "Motor (parte superior / visual)", items: ["Fugas de aceite", "Fugas de refrigerante", "Mezcla aceite/refrigerante", "Estado del turbo", "Batería"] },
  { id: "motor-inferior", servicio: "motor", titulo: "Motor (parte inferior)", items: ["Fuga por cárter", "Fuga por caja de cambios", "Protecciones inferiores"] },
  { id: "suspension", servicio: "frenos", titulo: "Suspensión y Dirección", items: ["Amortiguadores delanteros", "Amortiguadores traseros", "Rótulas / Bujes", "Dirección"] },
  { id: "llantas", servicio: "frenos", titulo: "Llantas y Frenos", items: ["Llantas (estado general)", "Año de fabricación llantas", "Discos de freno", "Pastillas de freno"] },
  // [punto, servicio]. No cambiar el orden: agregar siempre al final.
  { id: "verif", titulo: "Diagnóstico y verificaciones", items: [
    ["Diagnóstico con escáner", "escaner"], ["Transmisión", "motor"], ["Sistema eléctrico", "electrico"], ["ABS", "abs"], ["Airbags", "abs"],
    ["Kilometraje real", "km"], ["VIN", "vin"], ["Número de motor", "vin"], ["Historial vehicular", "historial"], ["Informe del escáner", "infescaner"],
    ["Videoscopía", "videoscopia"], ["Prueba de manejo", "manejo"], ["Análisis de aceite", "aceite"], ["Análisis de gases", "gases"],
    ["Lunas polarizadas", "lunas"], ["Calidad de fluidos", "fluidos"], ["Seguridad integral", "seguridad"]] },
];
// Las inspecciones anteriores a los planes no tienen `plan`: conservan su lista original.
export const planDe = insp => PLANES[insp.plan] || null;
export function serviciosDe(insp) {
  if (!planDe(insp)) return ["mecanica", "motor", "frenos", "informe", "fotos"];
  const s = new Set([...planDe(insp).servicios, ...insp.extras]);
  return TODOS.filter(x => s.has(x));
}
export const tiene = (insp, servicio) => serviciosDe(insp).includes(servicio);
// El mapa del auto es parte de la revisión mecánica integral.
export const conMapa = insp => tiene(insp, "mecanica") || insp.danos.length > 0;
export function seccionesDe(insp) {
  const s = new Set(serviciosDe(insp));
  return SECCIONES.filter(x => x.id !== "verif" || planDe(insp)).map(x => ({ id: x.id, titulo: x.titulo,
    items: x.items.map((it, i) => ({ k: `${x.id}-${i}`, nombre: Array.isArray(it) ? it[0] : it, servicio: Array.isArray(it) ? it[1] : x.servicio })).filter(it => s.has(it.servicio)),
  })).filter(x => x.items.length);
}
export const puntosDe = insp => seccionesDe(insp).flatMap(s => s.items.map(it => ({ ...it, seccion: s.titulo, ...insp.checks[it.k] })));

export const ESTADOS = {
  bueno: { texto: "Bueno", icono: "✓", rgb: [22, 163, 74] },
  regular: { texto: "Regular", icono: "!", rgb: [217, 119, 6] },
  malo: { texto: "Malo", icono: "✕", rgb: [220, 38, 38] },
  na: { texto: "No aplica", icono: "–", rgb: [148, 163, 184] },
};
// Ordenados de menor a mayor gravedad.
export const TIPOS_DANO = {
  raspon: { texto: "Raspón leve", rgb: [250, 204, 21], tinta: [66, 50, 0] },
  retoque: { texto: "Retoque leve", rgb: [249, 115, 22], tinta: [255, 255, 255] },
  choque: { texto: "Choque fuerte", rgb: [200, 24, 34], tinta: [255, 255, 255] },
};
export const DICTAMENES = {
  recomendado: { texto: "Compra recomendada", rgb: [22, 163, 74] },
  observaciones: { texto: "Recomendada con observaciones", rgb: [217, 119, 6] },
  no: { texto: "Compra no recomendada", rgb: [220, 38, 38] },
};

export function resumen(insp) {
  const r = { bueno: 0, regular: 0, malo: 0, na: 0, sin: 0, total: 0, danos: insp.danos.length };
  for (const p of puntosDe(insp)) { r[p.e || "sin"]++; r.total++; }
  return r;
}
export const fechaCorta = f => {
  if (!f) return "-";
  const d = /^\d{4}-\d\d-\d\d$/.test(f) ? new Date(f + "T12:00:00") : new Date(f);
  return d.toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric" });
};
export const fechaHora = f => f ? new Date(f).toLocaleString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-";
export const isoLocal = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const hoyISO = () => isoLocal(new Date());
