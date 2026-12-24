import { CONFIG } from "./config.js";
import * as D from "./datos.js";
import { claveSugerida, idAleatorio } from "./cripto.js";
import { ESTADOS, TIPOS_DANO, DICTAMENES, SERVICIOS, PLANES, planDe, serviciosDe, seccionesDe, puntosDe, tiene, conMapa, resumen, fechaCorta, fechaHora, hoyISO, isoLocal } from "./catalogo.js";
import { svgAuto, VISTAS, zonaDe, centroDe } from "./auto.js";
import { crearPdf, nombrePdf } from "./pdf.js";
import * as local from "./local.js";

const $ = (s, r = document) => r.querySelector(s), app = $("#app"), dialogo = $("#dialogo");
const esc = t => String(t ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const color = o => `rgb(${o.rgb.join(",")})`;
const opciones = (obj, sel) => Object.entries(obj).map(([k, o]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${esc(o.texto ?? o)}</option>`).join("");

let insp = null, paso = "datos", vista = "todo", ocupado = false, lista = [], errorLista = null, usuarios = [];
const filtro = { texto: "", tecnico: "", estado: "", periodo: "mes", desde: "", hasta: "" };

function avisar(t, tipo = "") {
  const a = $("#aviso"); a.textContent = t; a.className = `ver ${tipo}`;
  clearTimeout(avisar.t); avisar.t = setTimeout(() => a.className = "", tipo === "mal" ? 7000 : 3500);
}
// Ejecuta algo lento bloqueando su botón y mostrando el error si falla.
async function con(boton, fn) {
  if (boton?.disabled) return;
  const antes = boton?.innerHTML;
  if (boton) { boton.disabled = true; boton.classList.add("espera"); }
  try { await fn(); } catch (e) { console.error(e); avisar(e.message || "Ocurrió un error.", "mal"); }
  finally { if (boton?.isConnected) { boton.disabled = false; boton.classList.remove("espera"); boton.innerHTML = antes; } }
}

/* ---------- Marco y rutas ---------- */
const icono = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const COMPARTIR = icono("M12 15V3M7.5 7 12 3l4.5 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7");
const ICONOS = { "": icono("M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"), panel: icono("M5 20v-7M12 20V4M19 20v-11"), usuarios: icono("M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM1.500 21c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4a4 4 0 0 1 0 7M18 15c3 .5 4.500 2.500 4.500 6"), llaves: icono("M8 20a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM11.500 11.500 20 3M16 7l3 3") };
const marco = (cuerpo, activa) => `
  <header class="barra${D.esAdmin() ? " admin" : ""}"><a class="marca" href="#/"><span><img src="logo.png" alt=""></span><b>Check Autos</b></a>
    <nav>${D.esAdmin() ? [["", "Inspecciones"], ["panel", "Panel"], ["usuarios", "Usuarios"], ["llaves", "Llaves"]].map(([r, t]) => `<a href="#/${r}" ${activa === r ? 'aria-current="page"' : ""}>${ICONOS[r]}<span>${t}</span></a>`).join("") : ""}</nav>
    <div class="quien"><span>${esc(D.sesion.nombre)}</span><button class="chico" data-ac="salir">Salir</button></div></header>
  <main>${cuerpo}</main>`;

async function ruta() {
  if (dialogo.open) dialogo.close();
  if (insp) await guardarYa();
  const [r, id] = location.hash.slice(2).split("/");
  if (!D.sesion) return vistaEntrada();
  insp = null;
  if (r === "i") return abrir(id);
  if (D.esAdmin() && { panel: 1, usuarios: 1, llaves: 1 }[r]) return { panel: vistaPanel, usuarios: vistaUsuarios, llaves: vistaLlaves }[r]();
  if (r) history.replaceState(null, "", "#/"); // dirección desconocida o sin permiso
  return vistaLista();
}
async function cargar() {
  const r = await D.listar(); lista = r.lista; errorLista = r.error;
}
const bandaError = () => errorLista ? `<p class="banda mal">${esc(errorLista.message)} Solo se muestra lo guardado en este dispositivo.</p>` : "";

/* ---------- Entrada y configuración ---------- */
async function vistaEntrada() {
  let listo = true;
  try { listo = await D.estaConfigurado(); } catch (e) { avisar(e.message, "mal"); }
  if (!listo) return vistaConfigurar();
  app.innerHTML = `<div class="entrada"><form class="tarjeta" data-form="entrar">
    <img src="logo.png" alt="Check Autos" class="logo"><h1>Ingresar</h1>
    <label>Usuario<input name="usuario" autocomplete="username" autocapitalize="none" required></label>
    <label>Contraseña<input name="clave" type="password" autocomplete="current-password" required></label>
    <button class="primario">Ingresar</button><p class="nota">¿Olvidaste tu contraseña? El administrador puede darte una nueva.</p></form></div>`;
}
const camposLlaves = `
  <label>Llave de administrador<input name="tokenAdmin" type="password" autocomplete="off" placeholder="github_pat_…" required>
    <small>Acceso a <b>${CONFIG.repoPagina}</b> y <b>${CONFIG.repoDatos}</b>, permiso Contents: Read and write.</small></label>
  <label>Llave de datos<input name="tokenDatos" type="password" autocomplete="off" placeholder="github_pat_…" required>
    <small>Acceso <b>solo</b> a <b>${CONFIG.repoDatos}</b>, permiso Contents: Read and write.</small></label>`;
function vistaConfigurar() {
  app.innerHTML = `<div class="entrada"><form class="tarjeta ancha" data-form="configurar">
    <img src="logo.png" alt="Check Autos" class="logo"><h1>Configuración inicial</h1>
    <p class="nota">Se hace una sola vez. Los pasos para crear el repositorio privado y las llaves están en el archivo README del proyecto.</p>
    <div class="rejilla"><label>Tu nombre<input name="nombre" required maxlength="60"></label>
    <label>Usuario<input name="usuario" autocapitalize="none" autocomplete="username" required></label></div>
    <label>Contraseña<input name="clave" type="password" autocomplete="new-password" minlength="12" required><small>Mínimo 12 caracteres. Protege todo el sistema: que no sea fácil de adivinar.</small></label>
    ${camposLlaves}<button class="primario">Crear administrador</button></form></div>`;
}

/* ---------- Lista ---------- */
const chapaPlan = i => planDe(i) ? `<span class="plan plan-${i.plan}">${planDe(i).texto}</span>` : "";
const insignia = i => i.estado === "finalizada" ? `<span class="chapa ok">Finalizada</span>` : `<span class="chapa">Borrador</span>`;
function filtradas() {
  const t = filtro.texto.toLowerCase();
  return lista.filter(i => (!t || `${i.vehiculo.placa} ${i.vehiculo.modelo} ${i.vehiculo.cliente} ${i.folio}`.toLowerCase().includes(t))
    && (!filtro.tecnico || i.tecnico.id === filtro.tecnico) && (!filtro.estado || i.estado === filtro.estado));
}
function filas() {
  const f = filtradas();
  if (!f.length) return `<p class="vacio">${lista.length ? "Ninguna inspección coincide con la búsqueda." : "Todavía no hay inspecciones."}</p>`;
  return f.map(i => { const r = resumen(i); return `<a class="fila" href="#/i/${i.id}">
    <span class="placa">${esc(i.vehiculo.placa || "SIN PLACA")}</span>
    <span class="cuerpo"><b>${esc(i.vehiculo.modelo || "Sin modelo")} ${esc(i.vehiculo.anio)}</b><small>${esc(i.folio)} · ${fechaCorta(i.vehiculo.fecha)}${D.esAdmin() ? ` · ${esc(i.tecnico.nombre)}` : ""}</small></span>
    <span class="datos">${chapaPlan(i)}${r.malo ? `<small>${r.malo} malo</small>` : ""}${r.regular ? `<small>${r.regular} regular</small>` : ""}${r.danos ? `<small>${r.danos} daños</small>` : ""}</span>
    ${i._pendiente ? `<span class="chapa aviso">Sin subir</span>` : ""}${insignia(i)}</a>`; }).join("");
}
async function vistaLista() {
  app.innerHTML = marco(`<p class="cargando">Cargando inspecciones…</p>`, "");
  await cargar();
  if (location.hash.length > 2) return;
  const tecs = [...new Map(lista.map(i => [i.tecnico.id, i.tecnico.nombre]))];
  if (filtro.tecnico && !tecs.some(t => t[0] === filtro.tecnico)) filtro.tecnico = "";
  $("main").innerHTML = `${bandaError()}<div class="titular"><h1>${D.esAdmin() ? "Inspecciones" : "Mis inspecciones"}</h1><button class="primario" data-ac="nueva">+ Nueva inspección</button></div>
    <div class="filtros"><input type="search" data-filtro="texto" placeholder="Buscar placa, modelo o cliente" aria-label="Buscar" value="${esc(filtro.texto)}">
    ${D.esAdmin() ? `<select data-filtro="tecnico" aria-label="Técnico"><option value="">Todos los técnicos</option>${opciones(Object.fromEntries(tecs), filtro.tecnico)}</select>` : ""}
    <select data-filtro="estado" aria-label="Estado"><option value="">Todos los estados</option>${opciones({ borrador: "Borradores", finalizada: "Finalizadas" }, filtro.estado)}</select></div>
    <div id="filas" class="tarjeta lista">${filas()}</div>`;
}

/* ---------- Editor ---------- */
const TODOS_PASOS = [["datos", "Datos"], ["auto", "Carrocería"], ["revision", "Revisión"], ["fotos", "Fotos"], ["cierre", "Cierre"]];
const pasos = () => TODOS_PASOS.filter(([k]) => k === "fotos" ? tiene(insp, "fotos") || insp.fotos.length : k !== "auto" || conMapa(insp));
async function abrir(id) {
  app.innerHTML = marco(`<p class="cargando">Abriendo…</p>`, "");
  const b = await local.leer("borradores", id);
  if (b?._editor === D.sesion.id) insp = b;
  else { if (!lista.some(i => i.id === id)) await cargar(); insp = structuredClone(lista.find(i => i.id === id) || null); }
  if (location.hash !== `#/i/${id}`) { insp = null; return; }
  if (!insp) { $("main").innerHTML = `${bandaError()}<p class="vacio">No se encontró la inspección. <a href="#/">Volver</a></p>`; return; }
  insp._rev ??= 0;
  if (insp.estado === "finalizada") return vistaFinalizada();
  paso = "datos"; vista = "todo"; vistaEditor();
}
let reloj;
function cambio() {
  if (!insp) return;
  D.anotar(insp, "editó"); insp._rev++; insp._pendiente = true; pintarEstado();
  clearTimeout(reloj); reloj = setTimeout(guardarYa, 300);
}
async function guardarYa() {
  clearTimeout(reloj);
  if (!insp?._pendiente) return;
  try { await D.guardarLocal(insp); } catch (e) { console.error(e); avisar("Este dispositivo no tiene espacio para guardar el borrador.", "mal"); }
}
function pintarEstado(t) {
  const e = $("#estado"); if (e) e.textContent = t || (insp._pendiente ? "Guardado en este dispositivo. Falta subir." : "Todo subido.");
}
function vistaEditor() {
  const r = resumen(insp), cuenta = { auto: insp.danos.length, revision: `${r.total - r.sin}/${r.total}`, fotos: insp.fotos.length };
  app.innerHTML = marco(`<div class="titular ficha"><div><a href="#/">← Inspecciones</a><h1>${esc(insp.vehiculo.placa || "Nueva inspección")}</h1><small>${esc(insp.folio)} · ${esc(insp.tecnico.nombre)}</small> ${chapaPlan(insp)}</div>
      <button data-ac="eliminar">Eliminar</button></div>
    <div class="pasos">${pasos().map(([k, t]) => `<button data-paso="${k}" ${k === paso ? 'aria-current="step"' : ""}>${t}${k in cuenta ? ` <i data-cuenta="${k}">${cuenta[k]}</i>` : ""}</button>`).join("")}</div>
    <section id="paso"></section>
    <footer class="pie"><span id="estado"></span><button data-ac="pdf">PDF</button><button data-ac="subir">Guardar</button>
    ${paso === "cierre" ? `<button class="primario" data-ac="finalizar">Finalizar</button>` : `<button class="primario" data-ac="siguiente">Siguiente</button>`}</footer>`, "");
  ({ datos: pasoDatos, auto: pasoAuto, revision: pasoRevision, fotos: pasoFotos, cierre: pasoCierre })[paso]();
  pintarEstado();
}
const campo = (k, t, extra = "") => `<label>${t}<input data-veh="${k}" value="${esc(insp.vehiculo[k])}" ${extra}></label>`;
function pasoDatos() {
  $("#paso").innerHTML = `<div class="tarjeta"><h2>Datos del vehículo</h2><div class="rejilla">
    ${campo("placa", "Placa *", 'placeholder="ABC123" autocapitalize="characters" maxlength="12"')}${campo("modelo", "Marca y modelo *", 'placeholder="Toyota Corolla" maxlength="60"')}
    ${campo("anio", "Año", 'inputmode="numeric" maxlength="4" placeholder="2018"')}${campo("km", `Kilometraje${planDe(insp) && tiene(insp, "km") ? " *" : ""}`, 'inputmode="numeric" maxlength="10" placeholder="85000"')}
    ${campo("cliente", "Cliente", 'maxlength="60"')}${campo("fecha", "Fecha de inspección", 'type="date"')}
    ${planDe(insp) && tiene(insp, "vin") ? campo("vin", "VIN *", 'maxlength="17" autocapitalize="characters" placeholder="17 caracteres"') + campo("motor", "Número de motor *", 'maxlength="30" autocapitalize="characters"') : ""}</div></div>${tarjetaServicio()}`;
}
function tarjetaServicio() {
  const plan = planDe(insp); if (!plan) return "";
  const libre = insp.plan === "libre";
  return `<div class="tarjeta"><div class="titular"><h2>Servicio ${chapaPlan(insp)}</h2><button class="chico" data-ac="cambiar-plan">Cambiar servicio</button></div>
    <p class="nota">${libre ? "Elige qué se va a revisar." : "Lo incluido ya está marcado. Puedes agregar servicios de otros planes."} Todo lo marcado es obligatorio para finalizar.</p>
    <div class="servicios">${Object.entries(SERVICIOS).map(([k, t]) => { const fijo = plan.servicios.includes(k); return `<label class="servicio"><input type="checkbox" data-servicio="${k}" ${tiene(insp, k) ? "checked" : ""} ${fijo ? "disabled" : ""}><span>${t}</span><small>${fijo ? "Incluido" : insp.extras.includes(k) ? "Agregado" : ""}</small></label>`; }).join("")}</div></div>`;
}
function dialogoPlan(actual) {
  dialogo.innerHTML = `<h2>${actual ? "Cambiar servicio" : "¿Qué servicio es?"}</h2><div class="planes">${Object.entries(PLANES).map(([k, p]) => `<button class="eleccion eleccion-${k}" data-plan="${k}" ${k === actual ? 'aria-current="true"' : ""}>
    <span><b>${k === "libre" ? "No sé / No especificado" : p.texto}</b>${p.nota ? `<em>${p.nota}</em>` : ""}<small>${k === "libre" ? "Eliges uno por uno qué se revisa" : `${p.servicios.length} servicios`}</small></span>${p.precio ? `<strong>${p.precio}<small>sin IGV</small></strong>` : ""}</button>`).join("")}</div>
    <div class="botones"><button data-ac="cerrar">Cancelar</button></div>`;
  dialogo._cambiar = !!actual; dialogo.showModal();
}
function pasoAuto() {
  $("#paso").innerHTML = `<div class="doble"><div class="tarjeta"><h2>Toca la parte dañada</h2>
    <div class="leyenda">${Object.values(TIPOS_DANO).map(t => `<span><i style="background:${color(t)}"></i>${t.texto}</span>`).join("")}</div>
    <div class="vistas" role="group" aria-label="Acercar el dibujo">${Object.entries(VISTAS).map(([k, [t]]) => `<button data-vista-auto="${k}" aria-pressed="${k === vista}">${t}</button>`).join("")}</div>${svgAuto(insp.danos, true, vista)}</div>
    <div class="tarjeta"><h2>Daños marcados</h2>${insp.danos.length ? insp.danos.map((d, i) => `<button class="dano" data-dano="${d.id}"><b>${i + 1}</b><span><strong>${esc(zonaDe(d.zona).nombre)}</strong><small>${esc(d.nota || "Sin detalle")}</small></span><i style="background:${color(TIPOS_DANO[d.tipo])}"></i><em>${TIPOS_DANO[d.tipo].texto}</em></button>`).join("") : `<p class="vacio">Ninguno. Toca el dibujo para agregar el primero.</p>`}</div></div>`;
  const c = $('[data-cuenta="auto"]'); if (c) c.textContent = insp.danos.length;
}
function dialogoDano(d, esNuevo) {
  dialogo.innerHTML = `<form data-form="dano"><h2 tabindex="-1" autofocus>${esc(zonaDe(d.zona).nombre)}</h2>
    <fieldset class="tipos"><legend>¿Qué daño tiene?</legend>${Object.entries(TIPOS_DANO).map(([k, t]) => `<label class="opcion"><input type="radio" name="tipo" value="${k}" ${d.tipo === k ? "checked" : ""} required><i style="background:${color(t)}"></i>${t.texto}</label>`).join("")}</fieldset>
    <label>Comentario<textarea name="nota" maxlength="300" rows="3" placeholder="Ej: rayón de 10 cm">${esc(d.nota)}</textarea></label>
    <div class="botones">${esNuevo ? "" : `<button type="button" data-ac="quitar-dano">Quitar</button>`}<button type="button" data-ac="cerrar">Cancelar</button><button class="primario">Guardar</button></div></form>`;
  dialogo._dano = d; dialogo._nuevo = esNuevo; dialogo.showModal();
}
const conNota = c => c.c || c.e === "malo" || c.e === "regular";
const avance = s => `${s.items.filter(it => insp.checks[it.k]?.e).length}/${s.items.length}`;
function pasoRevision() {
  $("#paso").innerHTML = seccionesDe(insp).map(s => `<div class="tarjeta seccion"><div class="titular"><h2>${s.titulo} <small data-avance="${s.id}">${avance(s)}</small></h2><button class="chico" data-resto="${s.id}">Marcar lo que falta como bueno</button></div>
    ${s.items.map(({ k, nombre: nom }) => { const c = insp.checks[k] || {}; return `<div class="punto ${conNota(c) ? "con-nota" : ""}" data-punto="${k}"><b>${nom}</b>
      <div class="estados" role="group" aria-label="${nom}">${Object.entries(ESTADOS).map(([e, o]) => `<button data-estado="${e}" aria-pressed="${c.e === e}"><span>${o.icono}</span> ${o.texto}</button>`).join("")}</div>
      <input data-nota="${k}" value="${esc(c.c)}" maxlength="300" placeholder="Comentario" aria-label="Comentario de ${nom}"><button class="comentar" data-comentar="${k}">+ Comentario</button></div>`; }).join("")}</div>`).join("") || `<div class="tarjeta"><p class="vacio">Todavía no elegiste servicios. Márcalos en el paso Datos.</p></div>`;
}
function marcar(k, e) {
  const c = insp.checks[k] ??= {}; if (c.e === e) delete c.e; else c.e = e;
  document.querySelectorAll(`[data-punto="${k}"] [data-estado]`).forEach(b => b.setAttribute("aria-pressed", b.dataset.estado === c.e));
  const p = $(`[data-punto="${k}"]`); if (conNota(c)) p.classList.add("con-nota");
  const s = seccionesDe(insp).find(s => s.items.some(it => it.k === k)), r = resumen(insp); $(`[data-avance="${s.id}"]`).textContent = avance(s);
  $('[data-cuenta="revision"]').textContent = `${r.total - r.sin}/${r.total}`;
}
const urls = new Map();
async function ponerFotos(i) {
  for (const f of i.fotos) {
    const img = $(`[data-img="${f.id}"]`); if (!img) continue;
    try { if (!urls.has(f.id)) urls.set(f.id, URL.createObjectURL(await D.fotoBlob(i, f))); img.src = urls.get(f.id); }
    catch { img.alt = "No se pudo cargar la foto"; }
  }
}
function pasoFotos() {
  $("#paso").innerHTML = `<div class="tarjeta"><div class="titular"><h2>Fotos</h2><div class="botones"><label class="boton primario solo-tactil">Tomar foto<input type="file" accept="image/*" capture="environment" data-fotos></label><label class="boton">Elegir fotos<input type="file" accept="image/*" multiple data-fotos></label></div></div>
    <p class="nota">Hasta 20. El título aparece en el informe.</p>${insp.fotos.length ? `<div class="fotos">${insp.fotos.map(f => `<figure><img data-img="${f.id}" alt="${esc(f.titulo)}"><input data-titulo="${f.id}" value="${esc(f.titulo)}" maxlength="50" aria-label="Título de la foto"><button class="chico" data-quitar-foto="${f.id}">Quitar</button></figure>`).join("")}</div>` : `<p class="vacio">Sin fotos.</p>`}</div>`;
  $('[data-cuenta="fotos"]').textContent = insp.fotos.length;
  ponerFotos(insp);
}
function faltantes() {
  const f = [], r = resumen(insp);
  if (!insp.vehiculo.placa.trim()) f.push("Escribe la placa.");
  if (!insp.vehiculo.modelo.trim()) f.push("Escribe la marca y el modelo.");
  const plan = planDe(insp), v = insp.vehiculo;
  if (plan && tiene(insp, "km") && !v.km.trim()) f.push("Escribe el kilometraje.");
  if (plan && tiene(insp, "vin") && !(v.vin.trim() && v.motor.trim())) f.push("Escribe el VIN y el número de motor.");
  if (!r.total) f.push("Elige al menos un servicio para revisar.");
  if (r.sin) f.push(`Faltan ${r.sin} puntos por revisar.`);
  if (plan && tiene(insp, "fotos") && !insp.fotos.length) f.push("Agrega al menos una foto.");
  if (!insp.dictamen) f.push("Elige el dictamen.");
  return f;
}
const htmlFaltantes = () => { const f = faltantes(); return f.length ? `<h3>Para finalizar falta</h3><ul>${f.map(x => `<li>${x}</li>`).join("")}</ul>` : `<h3>Lista para finalizar</h3><p class="nota">Al finalizar se sube, se descarga el informe y ya no se puede editar.</p>`; };
function pasoCierre() {
  $("#paso").innerHTML = `<div class="tarjeta"><h2>Dictamen</h2><div class="dictamenes">${Object.entries(DICTAMENES).map(([k, d]) => `<label class="opcion"><input type="radio" name="dictamen" value="${k}" ${insp.dictamen === k ? "checked" : ""}><i style="background:${color(d)}"></i>${d.texto}</label>`).join("")}</div>
    <label>Conclusión y recomendación<textarea data-conclusion rows="6" maxlength="4000" placeholder="Ej: vehículo en buen estado general, se recomienda…">${esc(insp.conclusiones)}</textarea></label></div><div class="tarjeta" id="faltan">${htmlFaltantes()}</div>`;
}

async function subirAhora() {
  if (ocupado) return false;
  ocupado = true;
  const i = insp;
  try {
    await guardarYa();
    try { await D.subir(i, pintarEstado); }
    catch (e) {
      if (![409, 422].includes(e.estado) || !confirm("Esta inspección se guardó desde otro dispositivo. ¿Reemplazarla con lo que ves aquí?")) throw e;
      await D.tomarControl(i); await D.subir(i, pintarEstado);
    }
    if (i._rev === i._subida) i._pendiente = false;
    return true;
  } catch (e) { await D.guardarLocal(i); throw new Error(`${e.message} El borrador sigue guardado en este dispositivo.`); }
  finally { ocupado = false; if (insp === i) pintarEstado(); }
}
async function finalizar() {
  const f = faltantes(); if (f.length) return avisar(f[0], "mal");
  if (ocupado || !confirm("¿Finalizar la inspección? Después ya no podrás editarla.")) return;
  const i = insp, antes = structuredClone(i.historial);
  Object.assign(i, { estado: "finalizada", finalizada: new Date().toISOString() }); D.anotar(i, "finalizó"); i._rev++; i._pendiente = true;
  try { await subirAhora(); }
  catch (e) { Object.assign(i, { estado: "borrador", finalizada: null, historial: antes }); i._rev++; await D.guardarLocal(i); throw e; }
  lista = []; avisar("Inspección finalizada."); vistaFinalizada();
  if (puedeCompartir) { const a = await prepararPdf(i); if (insp === i) dialogoPdf(a); } else await descargar(i);
}
async function descargar(i) { (await crearPdf(i)).save(nombrePdf(i)); }

/* Compartir: usa el menú del teléfono (WhatsApp, correo, AirDrop, Archivos…). El iPhone solo
   lo abre justo después de un toque, por eso el PDF se prepara antes. */
const puedeCompartir = (() => {
  try { return matchMedia("(pointer:coarse)").matches && navigator.canShare({ files: [new File(["x"], "a.pdf", { type: "application/pdf" })] }); } catch { return false; }
})();
let listo = null; // {clave, promesa, archivo}
function prepararPdf(i) {
  const clave = `${i.id}-${i._rev}-${i.estado}-${i.actualizada}`;
  if (listo?.clave === clave) return listo.promesa;
  const este = listo = { clave };
  este.promesa = crearPdf(i).then(p => este.archivo = new File([p.output("blob")], nombrePdf(i), { type: "application/pdf" }));
  este.promesa.catch(() => { if (listo === este) listo = null; });
  return este.promesa;
}
async function compartir(archivo) {
  try { await navigator.share({ files: [archivo] }); }
  catch (e) {
    if (e.name === "AbortError") return; // la persona cerró el menú
    if (e.name === "NotAllowedError" && !dialogo.open) return dialogoPdf(archivo); // pasó mucho tiempo desde el toque
    throw new Error("No se pudo compartir. Usa Descargar.");
  }
}
function dialogoPdf(archivo) {
  dialogo.innerHTML = `<h2 tabindex="-1" autofocus>Informe listo</h2><p class="nota">${esc(archivo.name)}</p><div class="entrega"><button class="primario" data-ac="compartir-listo">${COMPARTIR} Compartir</button><button data-ac="descargar">Descargar</button><button data-ac="cerrar">Cerrar</button></div>`;
  dialogo._archivo = archivo; if (!dialogo.open) dialogo.showModal();
}

function vistaFinalizada() {
  const v = insp.vehiculo, r = resumen(insp), d = DICTAMENES[insp.dictamen];
  const malos = ["malo", "regular"].flatMap(e => puntosDe(insp).filter(c => c.e === e));
  app.innerHTML = marco(`<div class="titular"><div><a href="#/">← Inspecciones</a><h1>${esc(v.placa)} · ${esc(v.modelo)} ${esc(v.anio)}</h1><small>${esc(insp.folio)} · ${esc(insp.tecnico.nombre)} · ${fechaHora(insp.finalizada)}</small> ${chapaPlan(insp)}</div>
    <div class="botones">${D.esAdmin() ? `<button data-ac="eliminar">Eliminar</button><button data-ac="reabrir">Reabrir</button>` : ""}${puedeCompartir ? `<button data-ac="descargar">Descargar</button><button class="primario" data-ac="compartir">${COMPARTIR} Compartir PDF</button>` : `<button class="primario" data-ac="descargar">Descargar PDF</button>`}</div></div>
    <div class="dictamen" style="background:${d ? color(d) : "#64748b"}">${d?.texto || "Sin dictamen"}</div>
    <div class="cifras">${[["Bueno", r.bueno, "bueno"], ["Regular", r.regular, "regular"], ["Malo", r.malo, "malo"], ["Daños", conMapa(insp) ? r.danos : "-", "danos"]].map(([k, n, c]) => `<div class="c-${c}"><small>${k}</small><b>${n}</b></div>`).join("")}</div>
    <div class="${conMapa(insp) ? "doble" : ""}">${conMapa(insp) ? `<div class="tarjeta"><h2>Carrocería</h2>${svgAuto(insp.danos, false)}</div>` : ""}<div>
      <div class="tarjeta"><h2>Requieren atención</h2>${malos.length ? `<ul class="hallazgos">${malos.map(c => `<li><span class="estado-${c.e}">${ESTADOS[c.e].icono} ${ESTADOS[c.e].texto}</span><div><b>${c.nombre}</b>${c.c ? `<small>${esc(c.c)}</small>` : ""}</div></li>`).join("")}</ul>` : `<p class="nota">Ningún punto regular ni malo.</p>`}</div><div class="tarjeta"><h2>Conclusión</h2><p class="conclusion">${esc(insp.conclusiones || "Sin conclusiones.")}</p></div>
      ${planDe(insp) ? `<div class="tarjeta"><h2>Servicios realizados</h2><ul class="hechos">${serviciosDe(insp).map(s => `<li>${SERVICIOS[s]}</li>`).join("")}</ul></div>` : ""}
      <div class="tarjeta"><h2>Historial</h2><ul class="historial">${insp.historial.toReversed().map(h => `<li><b>${esc(h.quien)}</b> ${esc(h.accion)}<small>${fechaHora(h.fecha)}</small></li>`).join("")}</ul></div></div></div>
    ${insp.fotos.length ? `<div class="tarjeta"><h2>Fotos</h2><div class="fotos">${insp.fotos.map(f => `<figure><img data-img="${f.id}" alt="${esc(f.titulo)}"><figcaption>${esc(f.titulo)}</figcaption></figure>`).join("")}</div></div>` : ""}`, "");
  ponerFotos(insp);
  if (puedeCompartir) prepararPdf(insp).catch(e => console.error(e));
}

/* ---------- Panel del administrador ---------- */
const PERIODOS = { hoy: "Hoy", semana: "7 días", mes: "Este mes", anterior: "Mes pasado", todo: "Todo" };
function elegirPeriodo(p) {
  const h = new Date(), a = h.getFullYear(), m = h.getMonth(), d = h.getDate();
  const [x, y] = { hoy: [h, h], semana: [new Date(a, m, d - 6), h], mes: [new Date(a, m, 1), h], anterior: [new Date(a, m - 1, 1), new Date(a, m, 0)],
    todo: [new Date(Math.min(h, ...lista.map(i => new Date(i.creada)))), h] }[p];
  Object.assign(filtro, { periodo: p, desde: isoLocal(x), hasta: isoLocal(y) });
}
const dia = iso => new Date(`${iso}T12:00:00`), diaDe = f => isoLocal(new Date(f));
const plural = (n, u, v) => `${n} ${n === 1 ? u : v}`;

// Agrupa por día, semana o mes según lo largo del periodo, para que siempre se pueda leer.
function grupos(en) {
  const dias = Math.round((dia(filtro.hasta) - dia(filtro.desde)) / 864e5) + 1, tipo = dias <= 31 ? "día" : dias <= 180 ? "semana" : "mes", g = [];
  for (let d = dia(filtro.desde), fin = dia(filtro.hasta); d <= fin;) {
    const sig = tipo === "mes" ? new Date(d.getFullYear(), d.getMonth() + 1, 1, 12) : new Date(d.getFullYear(), d.getMonth(), d.getDate() + (tipo === "día" ? 1 : 7), 12);
    const de = isoLocal(d), a = isoLocal(new Date(Math.min(fin, sig - 864e5))), l = en.filter(i => diaDe(i.creada) >= de && diaDe(i.creada) <= a);
    g.push({ n: l.length, f: l.filter(i => i.estado === "finalizada").length, largo: de === a ? fechaCorta(de) : `${fechaCorta(de)} al ${fechaCorta(a)}`,
      corto: tipo === "mes" ? d.toLocaleDateString("es-PE", { month: "short", year: "2-digit" }) : `${d.getDate()}/${d.getMonth() + 1}` });
    d = sig;
  }
  return { g, tipo };
}
function grafico(en) {
  const { g, tipo } = grupos(en), max = Math.max(1, ...g.map(x => x.n)), paso = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(p => max / p <= 4) || max, tope = Math.ceil(max / paso) * paso;
  const marcas = Array.from({ length: tope / paso + 1 }, (_, i) => i * paso), cada = Math.ceil(g.length / (innerWidth < 760 ? 5 : 12));
  return `<div class="tarjeta"><h2>Inspecciones por ${tipo}</h2><div class="grafico" role="img" aria-label="Inspecciones por ${tipo}. El detalle está en la tabla de abajo.">
    <div class="eje">${marcas.map(m => `<span style="bottom:${m / tope * 100}%">${m}</span>`).join("")}</div>
    <div class="barras">${marcas.map(m => `<hr style="bottom:${m / tope * 100}%">`).join("")}${g.map((x, i) => `<div class="col" data-tip="${x.largo}: ${plural(x.n, "inspección", "inspecciones")}, ${plural(x.f, "finalizada", "finalizadas")}"><i style="height:${x.n / tope * 100}%"></i>${i % cada === 0 ? `<span>${x.corto}</span>` : ""}</div>`).join("")}<output></output></div></div>
    <details><summary>Ver como tabla</summary><table class="simple"><thead><tr><th>Fecha</th><th class="n">Inspecciones</th><th class="n">Finalizadas</th></tr></thead><tbody>${g.filter(x => x.n).map(x => `<tr><td>${x.largo}</td><td class="n">${x.n}</td><td class="n">${x.f}</td></tr>`).join("") || `<tr><td colspan="3">Sin inspecciones en estas fechas.</td></tr>`}</tbody></table></details></div>`;
}
async function vistaPanel() {
  app.innerHTML = marco(`<p class="cargando">Cargando panel…</p>`, "panel");
  await cargar(); try { usuarios = await D.listarUsuarios(); } catch (e) { errorLista ??= e; }
  if (location.hash !== "#/panel") return;
  if (filtro.periodo || !filtro.desde) elegirPeriodo(filtro.periodo || "mes");
  $("main").innerHTML = `${bandaError()}<div class="titular"><h1>Panel</h1><button class="primario" data-ac="nueva">+ Nueva inspección</button></div>
    <div class="tarjeta periodo"><div class="rapidos" role="group" aria-label="Periodo">${Object.entries(PERIODOS).map(([k, t]) => `<button class="chico" data-periodo="${k}">${t}</button>`).join("")}</div>
    <label>Desde<input type="date" data-fecha="desde"></label><label>Hasta<input type="date" data-fecha="hasta"></label></div><div id="datos-panel"></div>`;
  pintarPanel();
}
function pintarPanel() {
  document.querySelectorAll("[data-fecha]").forEach(e => { if (e.value !== filtro[e.dataset.fecha]) e.value = filtro[e.dataset.fecha]; });
  document.querySelectorAll("[data-periodo]").forEach(b => b.setAttribute("aria-pressed", b.dataset.periodo === filtro.periodo));
  const dentro = f => diaDe(f) >= filtro.desde && diaDe(f) <= filtro.hasta;
  const sub = lista.filter(i => i._sha), en = sub.filter(i => dentro(i.creada));
  const personas = new Map(usuarios.map(u => [u.id, { id: u.id, nombre: u.nombre, activo: u.activo, rol: u.rol, l: [] }]));
  for (const i of en) { if (!personas.has(i.tecnico.id)) personas.set(i.tecnico.id, { ...i.tecnico, l: [] }); personas.get(i.tecnico.id).l.push(i); }
  const orden = [...personas.values()].filter(t => t.l.length || (t.activo && t.rol === "tecnico")).sort((a, b) => b.l.length - a.l.length || a.nombre.localeCompare(b.nombre)), max = Math.max(1, ...orden.map(t => t.l.length));
  const fin = l => l.filter(i => i.estado === "finalizada").length;
  const act = sub.flatMap(i => i.historial.map(h => ({ ...h, i }))).filter(h => dentro(h.fecha)).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 40);
  const porPlan = Object.entries(PLANES).map(([k, p]) => [p.texto, en.filter(i => (planDe(i) ? i.plan : "libre") === k).length]), maxPlan = Math.max(1, ...porPlan.map(p => p[1]));
  $("#datos-panel").innerHTML = `<div class="cifras">${[["Inspecciones", en.length], ["Finalizadas", fin(en)], ["Borradores", en.length - fin(en)], ["Personas con trabajo", orden.filter(t => t.l.length).length]].map(([k, n]) => `<div><small>${k}</small><b>${n}</b></div>`).join("")}</div>
    <div class="doble">${grafico(en)}<div class="tarjeta"><h2>Por servicio</h2><dl class="por-plan">${porPlan.map(([t, n]) => `<dt>${t}</dt><dd class="medida"><i style="width:${n / maxPlan * 100}%"></i><b>${n}</b></dd>`).join("")}</dl></div></div>
    <div class="tarjeta"><h2>Trabajo por persona</h2><div class="desliza"><table class="equipo"><thead><tr><th>Nombre</th><th>Inspecciones</th><th class="n">Finalizadas</th><th class="n">Borradores</th><th>Última</th></tr></thead><tbody>
    ${orden.map(t => `<tr title="${esc(t.nombre)}: ${t.l.length} inspecciones"><td><a href="#/" data-ver-tecnico="${t.id}">${esc(t.nombre)}</a>${t.activo === false ? " <small>(inactivo)</small>" : ""}</td><td><div class="medida"><i style="width:${t.l.length / max * 100}%"></i><b>${t.l.length}</b></div></td><td class="n" data-t="Finalizadas">${fin(t.l)}</td><td class="n" data-t="Borradores">${t.l.length - fin(t.l)}</td><td data-t="Última">${t.l.length ? fechaHora(t.l[0].creada) : "-"}</td></tr>`).join("") || `<tr><td colspan="5" class="vacio">Sin técnicos todavía.</td></tr>`}</tbody></table></div></div>
    <div class="tarjeta"><h2>Actividad</h2>${act.length ? `<ul class="historial">${act.map(h => `<li><span><b>${esc(h.quien)}</b> ${esc(h.accion)} <a href="#/i/${h.i.id}">${esc(h.i.vehiculo.placa || h.i.folio)}</a></span><small>${fechaHora(h.fecha)}</small></li>`).join("")}</ul>` : `<p class="vacio">Sin actividad en estas fechas.</p>`}</div>`;
}
// Detalle de cada barra al pasar el mouse o tocarla.
for (const ev of ["pointerover", "pointerdown"]) document.addEventListener(ev, e => {
  const caja = $(".barras output"); if (!caja) return;
  const c = e.target.closest?.(".col"); caja.className = c ? "ver" : ""; if (!c) return;
  caja.textContent = c.dataset.tip; const ancho = c.parentNode.clientWidth, medio = caja.offsetWidth / 2;
  caja.style.left = `${Math.max(medio, Math.min(ancho - medio, c.offsetLeft + c.offsetWidth / 2))}px`;
});
async function vistaUsuarios() {
  app.innerHTML = marco(`<p class="cargando">Cargando usuarios…</p>`, "usuarios");
  try { usuarios = await D.listarUsuarios(); } catch (e) { $("main").innerHTML = `<p class="banda mal">${esc(e.message)}</p>`; return; }
  if (location.hash !== "#/usuarios") return;
  $("main").innerHTML = `<div class="titular"><h1>Usuarios</h1><button class="primario" data-ac="crear-usuario">+ Nuevo usuario</button></div><div class="tarjeta lista">
    ${usuarios.map(u => `<div class="fila usuario"><span class="cuerpo"><b>${esc(u.nombre)}</b><small>${esc(u.usuario)} · ${u.rol === "admin" ? "Administrador" : "Técnico"}</small></span><span class="chapa ${u.activo ? "ok" : ""}">${u.activo ? "Activo" : "Inactivo"}</span>
    <button class="chico" data-clave="${u.id}">${u.activo ? "Cambiar contraseña" : "Reactivar"}</button>${u.activo && u.id !== D.sesion.id ? `<button class="chico" data-desactivar="${u.id}">Desactivar</button>` : ""}</div>`).join("")}</div>
    <p class="nota">Si un técnico deja de trabajar contigo, desactívalo y luego renueva las llaves.</p>`;
}
function dialogoUsuario(u) {
  dialogo.innerHTML = `<form data-form="${u ? "clave" : "usuario"}"><h2>${u ? `Contraseña de ${esc(u.nombre)}` : "Nuevo usuario"}</h2>
    ${u ? `<input type="hidden" name="id" value="${u.id}">` : `<label>Nombre completo<input name="nombre" maxlength="60" required></label><label>Usuario<input name="usuario" autocapitalize="none" required placeholder="jperez"></label>
    <label>Tipo<select name="rol"><option value="tecnico">Técnico</option><option value="admin">Administrador</option></select></label>`}
    <label>Contraseña<input name="clave" value="${claveSugerida()}" minlength="12" autocomplete="off" required><small>Cópiala ahora y entrégasela en persona: no se vuelve a mostrar.</small></label>
    <div class="botones"><button type="button" data-ac="cerrar">Cancelar</button><button class="primario">Guardar</button></div></form>`;
  dialogo.showModal();
}
function vistaLlaves() {
  app.innerHTML = marco(`<div class="titular"><h1>Llaves de GitHub</h1></div><form class="tarjeta" data-form="llaves">
    <p>Renuévalas cuando estén por vencer o cuando un técnico deje el equipo. Las contraseñas de todos siguen siendo las mismas.</p>${camposLlaves}
    <button class="primario">Renovar llaves</button><p class="nota">Después, elimina las llaves anteriores en GitHub.</p></form>`, "llaves");
}

/* ---------- Eventos ---------- */
const formularios = {
  async entrar(f) { await D.entrar(f.usuario, f.clave); filtro.texto = filtro.tecnico = filtro.estado = ""; location.hash = "#/"; await ruta(); },
  async configurar(f) { await D.configurar({ ...f, tokenAdmin: f.tokenAdmin.trim(), tokenDatos: f.tokenDatos.trim() }); location.hash = "#/usuarios"; await ruta(); },
  async usuario(f) { await D.crearUsuario(f); dialogo.close(); avisar("Usuario creado."); await vistaUsuarios(); },
  async clave(f) { await D.cambiarClave(f.id, f.clave); dialogo.close(); avisar("Contraseña cambiada."); await vistaUsuarios(); },
  async llaves(f) { await D.renovarLlaves(f.tokenAdmin.trim(), f.tokenDatos.trim()); avisar("Llaves renovadas."); vistaLlaves(); },
  async dano(f) {
    const d = dialogo._dano;
    Object.assign(d, { tipo: f.tipo, nota: f.nota.trim() });
    if (dialogo._nuevo) insp.danos.push(d);
    dialogo.close(); cambio(); pasoAuto();
  },
};
document.addEventListener("submit", e => {
  e.preventDefault();
  const f = e.target; con($("button.primario", f), () => formularios[f.dataset.form](Object.fromEntries(new FormData(f))));
});
const acciones = {
  async salir() { await guardarYa(); insp = null; lista = []; urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); await D.salir(); location.hash = "#/"; await vistaEntrada(); },
  nueva() { dialogoPlan(); },
  "cambiar-plan"() { dialogoPlan(insp.plan); },
  cerrar() { dialogo.close(); },
  "crear-usuario"() { dialogoUsuario(); },
  "quitar-dano"() { insp.danos = insp.danos.filter(d => d !== dialogo._dano); dialogo.close(); cambio(); pasoAuto(); },
  siguiente() { paso = pasos()[pasos().findIndex(p => p[0] === paso) + 1][0]; vistaEditor(); scrollTo(0, 0); },
  async subir() { if (await subirAhora()) { lista = []; avisar("Inspección guardada."); } },
  finalizar,
  descargar: () => descargar(insp),
  async pdf() { if (puedeCompartir) { const i = insp, a = await prepararPdf(i); if (insp === i) dialogoPdf(a); } else await descargar(insp); },
  async compartir() { await compartir(listo?.archivo && listo.clave.startsWith(insp.id) ? listo.archivo : await prepararPdf(insp)); },
  "compartir-listo": () => compartir(dialogo._archivo),
  async eliminar() {
    if (ocupado || !confirm(`¿Eliminar la inspección ${insp.vehiculo.placa || insp.folio}? Desaparecerá para todos.`)) return;
    clearTimeout(reloj); await D.eliminar(insp); insp = null; lista = []; location.hash = "#/"; avisar("Inspección eliminada.");
  },
  async reabrir() {
    if (!confirm("¿Reabrir para que se pueda editar otra vez?")) return;
    const antes = structuredClone(insp);
    Object.assign(insp, { estado: "borrador", finalizada: null }); D.anotar(insp, "reabrió"); insp._rev++; insp._pendiente = true;
    try { await subirAhora(); } catch (e) { await local.quitar("borradores", insp.id); insp = antes; throw e; }
    lista = []; paso = "datos"; vistaEditor();
  },
};
document.addEventListener("click", e => {
  const b = e.target.closest("button, a, .zona, .pin"); if (!b) return;
  const d = b.dataset;
  if (d.ac) return con(b, () => acciones[d.ac](b));
  if (d.plan) return con(null, async () => {
    const plan = PLANES[d.plan];
    dialogo.close();
    if (!dialogo._cambiar) { const i = D.nueva(hoyISO(), d.plan); await D.guardarLocal(i); location.hash = `#/i/${i.id}`; return; }
    if (d.plan === insp.plan) return;
    insp.plan = d.plan; insp.extras = insp.extras.filter(x => !plan.servicios.includes(x));
    D.anotar(insp, `cambió el servicio a ${plan.texto}`); cambio(); vistaEditor();
  });
  if (d.periodo) { elegirPeriodo(d.periodo); return pintarPanel(); }
  if (d.paso) { paso = d.paso; vistaEditor(); return scrollTo(0, 0); }
  if (d.verTecnico) { filtro.tecnico = d.verTecnico; return; }
  if (d.clave) return dialogoUsuario(usuarios.find(u => u.id === d.clave));
  if (d.desactivar) return confirm("¿Desactivar este usuario? Ya no podrá ingresar.") && con(b, async () => { await D.desactivar(d.desactivar); avisar("Usuario desactivado."); await vistaUsuarios(); });
  if (!insp || insp.estado !== "borrador") return;
  if (d.dano) return dialogoDano(insp.danos.find(x => x.id === d.dano));
  if (d.vistaAuto) { vista = d.vistaAuto; return pasoAuto(); }
  if (d.comentar) { b.closest(".punto").classList.add("con-nota"); return $(`[data-nota="${d.comentar}"]`).focus(); }
  if (d.zona) {
    const svg = b.ownerSVGElement, p = e.detail ? new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()) : centroDe(d.zona);
    return dialogoDano({ id: idAleatorio(8), zona: d.zona, x: Math.round(p.x), y: Math.round(p.y), tipo: "", nota: "" }, true);
  }
  if (d.estado) { marcar(b.closest("[data-punto]").dataset.punto, d.estado); return cambio(); }
  if (d.resto) { seccionesDe(insp).find(s => s.id === d.resto).items.forEach(({ k }) => { if (!insp.checks[k]?.e) marcar(k, "bueno"); }); return cambio(); }
  if (d.quitarFoto) { insp.fotos = insp.fotos.filter(f => f.id !== d.quitarFoto); cambio(); pasoFotos(); }
});
document.addEventListener("keydown", e => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches?.(".zona[tabindex]")) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent("click", { bubbles: true })); }
});
document.addEventListener("input", e => {
  const t = e.target, d = t.dataset;
  if (d.filtro) { filtro[d.filtro] = t.value; $("#filas").innerHTML = filas(); return; }
  if (d.fecha) {
    if (!(t.value >= "2000-01-01")) return; // todavía se está escribiendo
    filtro[d.fecha] = t.value; filtro.periodo = "";
    if (filtro.desde > filtro.hasta) filtro[d.fecha === "desde" ? "hasta" : "desde"] = t.value;
    return pintarPanel();
  }
  if (!insp || insp.estado !== "borrador") return;
  if (d.servicio) {
    if (t.checked) insp.extras.push(d.servicio); else insp.extras = insp.extras.filter(x => x !== d.servicio);
    D.anotar(insp, `${t.checked ? "agregó" : "quitó"} ${SERVICIOS[d.servicio]}`); cambio(); vistaEditor();
    return $(`[data-servicio="${d.servicio}"]`).focus({ preventScroll: true });
  }
  if (d.veh) { if (["placa", "vin", "motor"].includes(d.veh)) { const s = t.selectionStart; t.value = t.value.toUpperCase(); t.setSelectionRange(s, s); } insp.vehiculo[d.veh] = t.value; }
  else if (d.nota) (insp.checks[d.nota] ??= {}).c = t.value;
  else if (d.titulo) insp.fotos.find(f => f.id === d.titulo).titulo = t.value;
  else if (d.conclusion !== undefined) insp.conclusiones = t.value;
  else if (t.name === "dictamen") { insp.dictamen = t.value; $("#faltan").innerHTML = htmlFaltantes(); }
  else return;
  cambio();
});
document.addEventListener("change", e => {
  if (e.target.dataset.fotos === undefined) return;
  const i = insp, archivos = [...e.target.files];
  con(null, async () => {
    const fallos = [];
    for (const a of archivos) {
      if (i.fotos.length >= 20) { fallos.push("El máximo es 20 fotos."); break; }
      try { i.fotos.push({ id: await D.agregarFoto(a), titulo: `Foto ${i.fotos.length + 1}`, subida: false }); } catch (x) { fallos.push(x.message); }
    }
    if (insp !== i) return D.guardarLocal(i);
    cambio(); if (paso === "fotos") pasoFotos();
    if (fallos.length) avisar(fallos.join(" "), "mal");
  });
});
addEventListener("hashchange", ruta);
addEventListener("visibilitychange", () => { if (document.hidden) guardarYa(); });

await D.recuperarSesion();
await ruta();
