import { ESTADOS, TIPOS_DANO, DICTAMENES, SERVICIOS, planDe, serviciosDe, seccionesDe, puntosDe, tiene, conMapa, resumen, fechaCorta, fechaHora } from "./catalogo.js";
import { ZONAS, FONDO, DETALLES, RINES, TEXTOS, RELLENO, ANCHO, ALTO, comandos, peorPorZona, zonaDe } from "./auto.js";
import { fotoBlob } from "./datos.js";

const TINTA = [17, 24, 39], GRIS = [100, 116, 139], LINEA = [226, 232, 240], SUAVE = [248, 250, 252], ROJO = [200, 24, 34];
const W = 210, H = 297, M = 14, AU = W - M * 2, PIE = H - 16;

const comoURL = blob => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => mal(r.error); r.readAsDataURL(blob); });
// Las fuentes estándar del PDF solo tienen letras latinas: se quitan emojis y símbolos.
const limpio = t => String(t ?? "").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/…/g, "...").replace(/\t/g, " ").replace(/[^\n\x20-\x7e\xa1-\xff]/g, "");

export async function crearPdf(insp) {
  const { jsPDF } = window.jspdf;
  const p = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const v = insp.vehiculo, r = resumen(insp), logo = await comoURL(await (await fetch("logo.png")).blob());
  let y = 0;

  const relleno = c => p.setFillColor(...c), trazo = (c, g = 0.25) => { p.setDrawColor(...c); p.setLineWidth(g); };
  const letra = (tam, color = TINTA, negrita = false) => { p.setFont("helvetica", negrita ? "bold" : "normal"); p.setFontSize(tam); p.setTextColor(...color); };
  const texto = (t, x, yy, o) => p.text(typeof t === "string" ? limpio(t) : t, x, yy, o);
  const partir = (t, ancho) => p.splitTextToSize(limpio(t), ancho);
  const recorta = (t, ancho) => { t = limpio(t); if (p.getTextWidth(t) <= ancho) return t; while (t && p.getTextWidth(t + "...") > ancho) t = t.slice(0, -1); return t + "..."; };
  const etiqueta = (t, x, yy, c, o) => { letra(7, c || GRIS, true); texto(t.toUpperCase(), x, yy, o); };

  function pagina() {
    p.addPage();
    relleno(TINTA); p.rect(0, 0, W, 13, "F"); relleno(ROJO); p.rect(0, 13, W, 1, "F");
    letra(9, [255, 255, 255], true); texto("CHECK AUTOS", M, 8.4);
    letra(8.5, [203, 213, 225]); texto(`${v.placa}  |  ${insp.folio}`, W - M, 8.4, { align: "right" });
    y = 24;
  }
  const espacio = alto => { if (y + alto > PIE) { pagina(); return true; } };
  function titulo(t, junto = 20) {
    espacio(10 + junto);
    relleno(ROJO); p.rect(M, y - 4.2, 1.4, 5.6, "F");
    letra(12.5, TINTA, true); texto(t, M + 4, y); y += 7;
  }

  /* ----- Portada ----- */
  relleno(TINTA); p.rect(0, 0, W, 40, "F"); relleno(ROJO); p.rect(0, 40, W, 1.6, "F");
  relleno([255, 255, 255]); p.roundedRect(M, 6, 38, 28, 2.5, 2.5, "F");
  p.addImage(logo, "PNG", M + 2, 8.2, 34, 34 * 361 / 520, "logo", "FAST");
  letra(17, [255, 255, 255], true); texto("Informe de inspección vehicular", M + 44, 18);
  letra(9.5, [203, 213, 225]); texto(`${insp.folio}   |   Inspección: ${fechaCorta(v.fecha)}`, M + 44, 25);
  if (insp.estado !== "finalizada") { letra(9, [252, 165, 165], true); texto("BORRADOR - INSPECCIÓN SIN FINALIZAR", M + 44, 31); }
  const plan = planDe(insp);
  if (plan) {
    letra(9.5, [255, 255, 255], true); const t = insp.plan === "libre" ? "SERVICIO A MEDIDA" : `SERVICIO ${plan.texto.toUpperCase()}`, a = p.getTextWidth(t) + 9;
    relleno(insp.plan === "premium" ? [161, 116, 24] : ROJO); p.roundedRect(W - M - a, 27, a, 7.4, 1.6, 1.6, "F"); texto(t, W - M - a / 2, 32, { align: "center" });
  }
  y = 50;

  // Vehículo
  const conVin = tiene(insp, "vin") && plan;
  trazo(LINEA, 0.4); relleno(SUAVE); p.roundedRect(M, y, AU, conVin ? 50 : 36, 2.5, 2.5, "FD");
  relleno([255, 255, 255]); trazo(TINTA, 0.8); p.roundedRect(M + 5, y + 6, 48, 18, 2, 2, "FD");
  let tam = 23; letra(tam, TINTA, true);
  while (p.getTextWidth(limpio(v.placa || "-")) > 42 && tam > 9) p.setFontSize(--tam);
  texto(v.placa || "-", M + 29, y + 15 + tam * 0.125, { align: "center" });
  etiqueta("Placa", M + 29, y + 30, GRIS, { align: "center" });
  [["Vehículo", v.modelo], ["Año", v.anio], ["Kilometraje", v.km ? `${v.km} km` : ""], ["Cliente", v.cliente], ["Fecha", fechaCorta(v.fecha)], ["Técnico", insp.tecnico.nombre]].forEach(([k, val], i) => {
    const x = M + 61 + [0, 58, 86][i % 3], yy = y + 9 + Math.floor(i / 3) * 15;
    etiqueta(k, x, yy); letra(10.5, TINTA, true); texto(recorta(val || "-", [54, 26, 32][i % 3]), x, yy + 5.5);
  });
  if (conVin) [["VIN", v.vin, 5], ["Número de motor", v.motor, 97]].forEach(([k, val, dx]) => { etiqueta(k, M + dx, y + 39); letra(10.5, TINTA, true); texto(recorta(val || "-", 80), M + dx, y + 44.5); });
  y += conVin ? 56 : 42;

  // Dictamen
  const dic = DICTAMENES[insp.dictamen];
  relleno(dic ? dic.rgb : GRIS); p.roundedRect(M, y, AU, 15, 2.5, 2.5, "F");
  letra(7, [255, 255, 255], true); texto("DICTAMEN DEL TÉCNICO", M + 6, y + 5.4);
  letra(13, [255, 255, 255], true); texto(dic ? dic.texto : "Sin dictamen", M + 6, y + 11.4);
  y += 21;

  // Cifras
  const cifras = [["Bueno", r.bueno, ESTADOS.bueno.rgb], ["Regular", r.regular, ESTADOS.regular.rgb], ["Malo", r.malo, ESTADOS.malo.rgb], ["Daños en carrocería", conMapa(insp) ? r.danos : "-", TINTA]];
  const an = (AU - 12) / 4;
  cifras.forEach(([k, n, c], i) => {
    const x = M + i * (an + 4);
    trazo(LINEA, 0.4); relleno([255, 255, 255]); p.roundedRect(x, y, an, 22, 2.5, 2.5, "FD");
    relleno(c); p.rect(x + 4, y + 4.4, 3, 3, "F");
    letra(8, GRIS, true); texto(k, x + 9, y + 7); letra(20, TINTA, true); texto(String(n), x + 4, y + 17.5);
  });
  y += 27;
  letra(8, GRIS); texto(`${r.total} puntos en la lista: ${r.total - r.sin} atendidos${r.na ? `, de ellos ${r.na} no aplican` : ""}. ${r.sin ? `Sin revisar: ${r.sin}.` : "No quedaron puntos sin revisar."}`, M, y);
  y += 9;

  // Servicios realizados, con el peor resultado de cada uno
  const puntos = puntosDe(insp), servicios = serviciosDe(insp), mitad = Math.ceil(servicios.length / 2);
  titulo("Servicios realizados", Math.min(mitad * 6.8, 80));
  servicios.forEach((id, i) => {
    const x = M + (i < mitad ? 0 : AU / 2 + 3), yy = y + (i % mitad) * 6.8, est = puntos.filter(q => q.servicio === id).map(q => q.e || "sin");
    letra(9, TINTA); texto(SERVICIOS[id], x, yy + 2.4);
    if (est.length) chapa(["malo", "regular", "sin", "bueno", "na"].find(e => est.includes(e)), x + AU / 2 - 23, yy - 1.2);
    else { letra(8, GRIS, true); texto("Incluido", x + AU / 2 - 13, yy + 2.4, { align: "center" }); }
    trazo(LINEA, 0.2); p.line(x, yy + 4.7, x + AU / 2 - 3, yy + 4.7);
  });
  y += mitad * 6.8 + 6;

  // Hallazgos
  const hallazgos = ["malo", "regular"].flatMap(e => puntos.filter(q => q.e === e));
  titulo("Puntos que requieren atención", 14);
  if (!hallazgos.length) { letra(9.5, GRIS); texto(r.sin ? "Ninguno entre los puntos revisados." : "No se encontraron puntos regulares ni malos.", M, y); y += 6; }
  for (const h of hallazgos) {
    letra(9); const nota = partir(h.c || "Sin comentario", AU - 88), alto = Math.max(9, nota.length * 4 + 4.5);
    espacio(alto);
    chapa(h.e, M, y - 0.6); letra(9.5, TINTA, true); texto(recorta(h.nombre, 58), M + 24, y + 3);
    letra(9, h.c ? TINTA : GRIS); texto(nota, M + 86, y + 3);
    trazo(LINEA); p.line(M, y + alto - 2.6, W - M, y + alto - 2.6); y += alto;
  }
  y += 6;

  // Conclusión: ocupa las páginas que haga falta
  letra(10); const lineas = partir(insp.conclusiones || "Sin conclusiones.", AU - 4);
  titulo("Conclusión y recomendación", Math.min(lineas.length, 4) * 5);
  for (const l of lineas) { espacio(5); letra(10, [51, 65, 85]); texto(l, M + 2, y); y += 5; }

  function chapa(e, x, yy) {
    const c = ESTADOS[e];
    relleno(c ? c.rgb : [241, 245, 249]); p.roundedRect(x, yy, 20, 5.2, 1.4, 1.4, "F");
    letra(7.5, c ? (e === "na" ? TINTA : [255, 255, 255]) : GRIS, true); texto(c ? c.texto : "Sin revisar", x + 10, yy + 3.6, { align: "center" });
  }

  /* ----- Mapa de daños ----- */
  if (conMapa(insp)) {
  // Bajo la conclusión solo si entran el dibujo y toda la tabla de daños.
  const libre = PIE - y - 48 - Math.max(1, insp.danos.length) * 8.5, compartida = p.getNumberOfPages() > 1 && libre >= 112;
  if (compartida) y += 8; else pagina();
  titulo("Mapa de daños en carrocería");
  const altoAuto = compartida ? Math.min(150, libre) : insp.danos.length > 8 ? 135 : 160, k = altoAuto / ALTO, x0 = (W - ANCHO * k) / 2, y0 = y + 2;
  relleno(SUAVE); trazo(LINEA, 0.4); p.roundedRect(M, y - 2, AU, altoAuto + 16, 2.5, 2.5, "FD");
  const X = a => x0 + a * k, Y = b => y0 + b * k;
  const trazar = d => {
    for (const { c, n } of comandos(d)) {
      if (c === "M") p.moveTo(X(n[0]), Y(n[1]));
      else if (c === "L") p.lineTo(X(n[0]), Y(n[1]));
      else if (c === "C") for (let i = 0; i < n.length; i += 6) p.curveTo(X(n[i]), Y(n[i + 1]), X(n[i + 2]), Y(n[i + 3]), X(n[i + 4]), Y(n[i + 5]));
      else p.close();
    }
  };
  trazo([148, 163, 184], 0.3); relleno([226, 232, 240]);
  FONDO.forEach(d => { trazar(d); p.fillStroke(); });
  const pintadas = peorPorZona(insp.danos);
  trazo([71, 85, 105], 0.35);
  for (const z of ZONAS) { relleno(pintadas[z.id] ? TIPOS_DANO[pintadas[z.id]].rgb : RELLENO[z.clase]); trazar(z.d); p.fillStroke(); }
  trazo([148, 163, 184], 0.25);
  [...DETALLES, ...RINES].forEach(d => { trazar(d); p.stroke(); });
  letra(7.5, GRIS, true); TEXTOS.forEach(([t, a, b]) => texto(t, X(a), Y(b), { align: "center" }));
  insp.danos.forEach((d, i) => {
    relleno(TINTA); trazo([255, 255, 255], 0.5); p.circle(X(d.x), Y(d.y), 2.6, "FD");
    letra(7.5, [255, 255, 255], true); texto(String(i + 1), X(d.x), Y(d.y) + 0.95, { align: "center" });
  });
  let xl = M + 34;
  for (const t of Object.values(TIPOS_DANO)) { relleno(t.rgb); p.roundedRect(xl, y0 + altoAuto + 5, 4, 4, 0.8, 0.8, "F"); letra(8.5, TINTA); texto(t.texto, xl + 6, y0 + altoAuto + 8.2); xl += 42; }
  y += altoAuto + 24;
  if (!insp.danos.length) { letra(10, GRIS); texto("No se marcaron daños en la carrocería.", M, y); y += 8; }
  const cabeceraDanos = () => { etiqueta("N.°", M + 2, y); etiqueta("Zona", M + 14, y); etiqueta("Daño", M + 76, y); etiqueta("Detalle", M + 106, y); trazo(TINTA, 0.4); p.line(M, y + 2, W - M, y + 2); y += 7.5; };
  if (insp.danos.length) { espacio(20); cabeceraDanos(); }
  insp.danos.forEach((d, i) => {
    letra(9); const nota = partir(d.nota || "-", AU - 108), alto = Math.max(8, nota.length * 4 + 4);
    if (espacio(alto)) cabeceraDanos();
    letra(9.5, TINTA, true); texto(String(i + 1), M + 4, y, { align: "center" }); letra(9.5); texto(recorta(zonaDe(d.zona).nombre, 58), M + 14, y);
    const t = TIPOS_DANO[d.tipo]; relleno(t.rgb); p.roundedRect(M + 76, y - 3.7, 26, 5.2, 1.4, 1.4, "F"); letra(7.5, t.tinta, true); texto(t.texto, M + 89, y - 0.1, { align: "center" });
    letra(9); texto(nota, M + 106, y); trazo(LINEA); p.line(M, y + alto - 5, W - M, y + alto - 5); y += alto;
  });

  }

  /* ----- Lista completa ----- */
  pagina();
  titulo("Detalle de la inspección"); y += 1;
  const cabecera = (s, sigue) => { relleno(TINTA); p.roundedRect(M, y - 4.6, AU, 7.4, 1.2, 1.2, "F"); letra(9.5, [255, 255, 255], true); texto(s.titulo + (sigue ? " (continúa)" : ""), M + 3, y + 0.4); y += 7.4; };
  for (const s of seccionesDe(insp)) {
    espacio(26); cabecera(s);
    s.items.forEach(({ k: clave, nombre: nom }, i) => {
      const c = insp.checks[clave] || {};
      letra(9); const nota = c.c ? partir(c.c, AU - 90) : [], alto = Math.max(7, nota.length * 4 + 3);
      if (espacio(alto)) cabecera(s, true);
      if (i % 2) { relleno(SUAVE); p.rect(M, y - 4.4, AU, alto, "F"); }
      letra(9); texto(nom, M + 3, y); chapa(c.e, M + 62, y - 3.7);
      letra(9, [51, 65, 85]); if (nota.length) texto(nota, M + 88, y);
      y += alto;
    });
    y += 6;
  }

  /* ----- Fotos ----- */
  if (insp.fotos.length) {
    pagina(); titulo("Registro fotográfico");
    const a = (AU - 6) / 2, b = 66;
    for (let i = 0; i < insp.fotos.length; i++) {
      const f = insp.fotos[i], x = M + (i % 2) * (a + 6);
      if (i % 2 === 0) espacio(b + 10);
      relleno([241, 245, 249]); p.roundedRect(x, y, a, b, 2, 2, "F");
      const img = await comoURL(await fotoBlob(insp, f)), q = p.getImageProperties(img), e = Math.min((a - 2) / q.width, (b - 2) / q.height);
      p.addImage(img, "JPEG", x + (a - q.width * e) / 2, y + (b - q.height * e) / 2, q.width * e, q.height * e, f.id, "FAST");
      letra(9, TINTA, true); texto(recorta(`${i + 1}. ${f.titulo || "Foto"}`, a), x, y + b + 5);
      if (i % 2 || i === insp.fotos.length - 1) y += b + 12;
    }
  }

  /* ----- Firma ----- */
  espacio(34); y += 18;
  trazo(TINTA, 0.4); p.line(M, y, M + 70, y); p.line(W - M - 70, y, W - M, y);
  letra(10, TINTA, true); texto(recorta(insp.tecnico.nombre, 70), M, y + 5); texto(recorta(v.cliente || "Cliente", 70), W - M - 70, y + 5);
  letra(8, GRIS); texto("Técnico inspector", M, y + 9.5); texto("Recibí conforme", W - M - 70, y + 9.5);

  const total = p.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    p.setPage(i); trazo(LINEA, 0.3); p.line(M, H - 12, W - M, H - 12);
    letra(7.5, GRIS); texto(insp.finalizada ? `Finalizado el ${fechaHora(insp.finalizada)}` : "Borrador", M, H - 7.5);
    texto(`Página ${i} de ${total}`, W - M, H - 7.5, { align: "right" });
  }
  p.setProperties({ title: `Inspección ${v.placa}`, author: insp.tecnico.nombre, subject: insp.folio });
  return p;
}
export const nombrePdf = i => `INSPECCION_${(i.vehiculo.placa || "SIN_PLACA").replace(/[^\w-]/g, "")}_${i.vehiculo.fecha}.pdf`;
