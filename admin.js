/* WATTO MATES · panel para cargar productos, precios y stock.
   El catálogo es el archivo data/productos.js. El panel lo edita y lo publica
   en el repositorio de GitHub (Netlify vuelve a publicar la web solo). */
(function () {
  "use strict";

  var DATA_PATH = "data/productos.js";
  var IMG_DIR = "assets/img/productos/";
  var GH_KEY = "watto_admin_github";
  var DRAFT_KEY = "watto_admin_borrador";

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var money = function (n) { return "$" + Math.round(Number(n) || 0).toLocaleString("es-AR"); };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var slug = function (s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "producto";
  };
  var norm = function (s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); };

  // ---------- estado ----------
  var data = clone(window.__WATTO_DATA__ || { config: {}, categorias: [], productos: [] });
  var baseJSON = JSON.stringify(data);   // lo publicado
  var remoteSha = null;
  var gh = {};
  try { gh = JSON.parse(localStorage.getItem(GH_KEY) || "{}") || {}; } catch (e) { gh = {}; }
  var editingId = null;
  var editPhotos = [];

  // ---------- utilidades base64 (UTF-8 seguro) ----------
  function bytesToB64(bytes) {
    var bin = "", chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(bin);
  }
  function textToB64(s) { return bytesToB64(new TextEncoder().encode(s)); }
  function b64ToText(b) {
    var bin = atob(String(b).replace(/\s/g, "")), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  // ---------- archivo del catálogo ----------
  function serialize(d) {
    d.config = d.config || {};
    d.config.actualizado = new Date().toISOString();
    return "/* Catálogo de WATTO MATES. Lo edita el panel (admin.html). */\nwindow.__WATTO_DATA__ = " + JSON.stringify(d, null, 1) + ";\n";
  }
  function parseFile(text) {
    var a = text.indexOf("{"), b = text.lastIndexOf("}");
    if (a < 0 || b < a) throw new Error("archivo de catálogo inválido");
    return JSON.parse(text.slice(a, b + 1));
  }

  // ---------- GitHub ----------
  var ghReady = function () { return !!(gh.owner && gh.repo && gh.token); };
  function ghPath(p) { var f = String(gh.folder || "").replace(/^\/+|\/+$/g, ""); return (f ? f + "/" : "") + p; }
  function ghApi(method, path, body) {
    var url = "https://api.github.com/repos/" + encodeURIComponent(gh.owner) + "/" + encodeURIComponent(gh.repo) + "/contents/" +
      ghPath(path).split("/").map(encodeURIComponent).join("/") + (method === "GET" ? "?ref=" + encodeURIComponent(gh.branch || "main") : "");
    return fetch(url, {
      method: method,
      headers: { "Accept": "application/vnd.github+json", "Authorization": "Bearer " + gh.token, "X-GitHub-Api-Version": "2022-11-28" },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store"
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.message || ("Error " + r.status)); e.status = r.status; throw e; }
        return j;
      });
    });
  }
  function ghLoad() {
    return ghApi("GET", DATA_PATH).then(function (j) {
      remoteSha = j.sha;
      return parseFile(b64ToText(j.content));
    });
  }
  function ghPut(path, b64, message, sha) {
    var body = { message: message, content: b64, branch: gh.branch || "main" };
    if (sha) body.sha = sha;
    return ghApi("PUT", path, body);
  }
  function friendlyErr(e) {
    if (!e) return "Error desconocido";
    if (e.status === 401) return "La clave de acceso no es válida o venció.";
    if (e.status === 403) return "La clave no tiene permiso para escribir en ese repositorio (revisá Contents: Read and write).";
    if (e.status === 404) return "No encontramos el repositorio, la rama o el archivo data/productos.js. Revisá los datos de conexión.";
    if (e.status === 409 || e.status === 422) return "El archivo cambió en GitHub mientras editabas. Probá publicar de nuevo.";
    if (e instanceof TypeError) return "Sin conexión a internet o GitHub no respondió.";
    return e.message;
  }

  // ---------- borrador local ----------
  function dirty() { return JSON.stringify(data) !== baseJSON; }
  function saveDraft() {
    try {
      if (dirty()) localStorage.setItem(DRAFT_KEY, JSON.stringify({ base: baseJSON, data: data, at: Date.now() }));
      else localStorage.removeItem(DRAFT_KEY);
    } catch (e) {}
    renderPending();
  }
  function checkDraft() {
    var d;
    try { d = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch (e) { d = null; }
    if (d && d.data && JSON.stringify(d.data) !== baseJSON) {
      $("#draft-banner").hidden = false;
      $("#draft-restore").onclick = function () { data = d.data; $("#draft-banner").hidden = true; renderAll(); saveDraft(); toast("Cambios recuperados"); };
      $("#draft-discard").onclick = function () { localStorage.removeItem(DRAFT_KEY); $("#draft-banner").hidden = true; };
    }
  }
  function renderPending() {
    var el = $("#pending");
    el.hidden = !dirty();
    el.textContent = "● Cambios sin publicar";
  }

  // ---------- render: productos ----------
  function catName(id) { var c = (data.categorias || []).filter(function (x) { return x.id === id; })[0]; return c ? c.nombre : id; }
  function findP(id) { return data.productos.filter(function (p) { return p.id === id; })[0]; }

  function renderCatSelects() {
    var opts = (data.categorias || []).map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.nombre) + "</option>"; }).join("");
    var cur = $("#p-cat").value;
    $("#p-cat").innerHTML = '<option value="">Todas las categorías</option>' + opts;
    $("#p-cat").value = cur;
    $("#ed-form").categoria.innerHTML = opts;
  }
  function renderStats() {
    var ps = data.productos, out = ps.filter(function (p) { return !(p.stock > 0); }).length;
    var low = ps.filter(function (p) { return p.stock > 0 && p.stock <= 2; }).length;
    var units = ps.reduce(function (s, p) { return s + (parseInt(p.stock, 10) || 0); }, 0);
    $("#stats").innerHTML = "<span><b>" + ps.length + "</b> productos</span><span><b>" + units + "</b> unidades en stock</span>" +
      "<span><b>" + out + "</b> sin stock</span><span><b>" + low + "</b> con poco stock</span>";
  }
  function renderRows() {
    var q = norm($("#p-search").value), cat = $("#p-cat").value, f = $("#p-filter").value;
    var list = data.productos.filter(function (p) {
      if (cat && p.categoria !== cat) return false;
      if (f === "sin" && p.stock > 0) return false;
      if (f === "poco" && !(p.stock > 0 && p.stock <= 2)) return false;
      if (f === "ocultos" && p.visible !== false) return false;
      if (q && norm(p.nombre + " " + (p.etiqueta || "")).indexOf(q) < 0) return false;
      return true;
    });
    $("#p-rows").innerHTML = list.length ? list.map(function (p) {
      var st = parseInt(p.stock, 10) || 0;
      return '<tr data-id="' + esc(p.id) + '" class="' + (p.visible === false ? "is-hidden" : "") + '">' +
        "<td>" + (p.fotos && p.fotos[0] ? '<img class="th-img" src="' + esc(p.fotos[0]) + '" alt="" loading="lazy">' : '<span class="th-img"></span>') + "</td>" +
        '<td><div class="pname">' + esc(p.nombre) + '</div><div class="pcat">' + esc(catName(p.categoria)) + (p.etiqueta ? " · " + esc(p.etiqueta) : "") + "</div></td>" +
        '<td><input class="in-price" type="number" min="0" step="50" inputmode="numeric" value="' + (Number(p.precio) || 0) + '" data-f="precio" aria-label="Precio de ' + esc(p.nombre) + '"></td>' +
        '<td><span class="stock-ctl' + (st <= 0 ? " stock-0" : "") + '"><button type="button" data-step="-1" aria-label="Restar stock">−</button>' +
        '<input type="number" min="0" step="1" inputmode="numeric" value="' + st + '" data-f="stock" aria-label="Stock de ' + esc(p.nombre) + '">' +
        '<button type="button" data-step="1" aria-label="Sumar stock">+</button></span></td>' +
        '<td><input type="checkbox" data-f="visible"' + (p.visible !== false ? " checked" : "") + ' aria-label="Visible"></td>' +
        '<td><input type="checkbox" data-f="destacado"' + (p.destacado ? " checked" : "") + ' aria-label="Destacado"></td>' +
        '<td><button class="edit" type="button" data-edit>Editar</button></td></tr>';
    }).join("") : '<tr><td colspan="7" class="hint" style="text-align:center;padding:30px">No hay productos con ese filtro.</td></tr>';
  }

  // ---------- render: ajustes ----------
  function renderConfig() {
    var f = $("#cfg-form"), c = data.config || {};
    ["tienda", "lema", "whatsapp", "instagram", "aviso", "entregas"].forEach(function (k) { f[k].value = c[k] || ""; });
  }
  function renderCats() {
    $("#cat-list").innerHTML = (data.categorias || []).map(function (c, i) {
      return '<div class="cat-row" data-i="' + i + '"><input data-k="nombre" value="' + esc(c.nombre) + '" placeholder="Nombre" aria-label="Nombre de categoría">' +
        '<input data-k="descripcion" value="' + esc(c.descripcion || "") + '" placeholder="Descripción corta" aria-label="Descripción">' +
        '<button type="button" data-del-cat title="Eliminar categoría">Eliminar</button></div>';
    }).join("");
  }
  function renderGh() {
    var f = $("#gh-form");
    ["owner", "repo", "branch", "folder", "token"].forEach(function (k) { f[k].value = gh[k] || (k === "branch" ? "main" : ""); });
    var s = $("#conn-state");
    s.textContent = ghReady() ? "Conectado a " + gh.owner + "/" + gh.repo : "Sin conectar a GitHub";
    s.classList.toggle("ok", ghReady());
  }
  function renderAll() { renderCatSelects(); renderStats(); renderRows(); renderConfig(); renderCats(); renderGh(); renderPending(); }

  // ---------- editor ----------
  function openEditor(id) {
    var p = id ? findP(id) : null;
    editingId = id || null;
    var f = $("#ed-form");
    f.reset();
    $("#ed-title").textContent = p ? "Editar producto" : "Nuevo producto";
    f.nombre.value = p ? p.nombre : "";
    f.categoria.value = p ? p.categoria : ((data.categorias[0] || {}).id || "");
    f.etiqueta.value = p ? (p.etiqueta || "") : "";
    f.precio.value = p ? (p.precio || 0) : "";
    f.stock.value = p ? (p.stock || 0) : 1;
    f.descripcion.value = p ? (p.descripcion || "") : "";
    f.incluye.value = p ? (p.incluye || []).join("\n") : "";
    f.visible.checked = p ? p.visible !== false : true;
    f.destacado.checked = p ? !!p.destacado : false;
    editPhotos = p ? (p.fotos || []).slice() : [];
    $("#ed-delete").hidden = !p;
    $("#ed-err").textContent = "";
    $("#ph-hint").textContent = ghReady()
      ? "Las fotos se achican, se optimizan y se suben solas al elegirlas."
      : "Sin conexión a GitHub: la foto optimizada se descarga a tu compu y tenés que copiarla en la carpeta assets/img/productos/ de la web.";
    renderPhotos();
    $("#editor").hidden = false;
    document.body.style.overflow = "hidden";
    setTimeout(function () { f.nombre.focus(); }, 50);
  }
  function closeEditor() { $("#editor").hidden = true; document.body.style.overflow = ""; }
  function renderPhotos() {
    $("#ph-list").innerHTML = editPhotos.map(function (src, i) {
      var shown = typeof src === "object" ? src.preview : src;
      return '<div class="ph' + (i === 0 ? " first" : "") + '"><img src="' + esc(shown) + '" alt="Foto ' + (i + 1) + '">' +
        (typeof src === "object" ? '<span class="new">' + esc(src.status) + "</span>" : "") +
        '<div class="ph-btns"><button type="button" data-ph-move="-1" data-i="' + i + '" aria-label="Mover a la izquierda">←</button>' +
        '<button type="button" data-ph-del data-i="' + i + '" aria-label="Quitar foto">✕</button>' +
        '<button type="button" data-ph-move="1" data-i="' + i + '" aria-label="Mover a la derecha">→</button></div></div>';
    }).join("") || '<span class="muted small">Todavía no hay fotos.</span>';
  }
  function saveEditor(e) {
    e.preventDefault();
    var f = $("#ed-form");
    var nombre = f.nombre.value.trim();
    if (!nombre) { $("#ed-err").textContent = "Poné un nombre."; return; }
    if (editPhotos.some(function (x) { return typeof x === "object"; })) { $("#ed-err").textContent = "Esperá a que terminen de subirse las fotos."; return; }
    var p = editingId ? findP(editingId) : null;
    if (!p) {
      var id = slug(nombre), base = id, n = 2;
      while (findP(id)) id = base + "-" + n++;
      p = { id: id };
      data.productos.unshift(p);
    }
    p.nombre = nombre;
    p.categoria = f.categoria.value;
    p.etiqueta = f.etiqueta.value.trim();
    p.precio = Math.max(0, Math.round(Number(f.precio.value) || 0));
    p.stock = Math.max(0, parseInt(f.stock.value, 10) || 0);
    p.descripcion = f.descripcion.value.trim();
    p.incluye = f.incluye.value.split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
    p.visible = f.visible.checked;
    p.destacado = f.destacado.checked;
    p.fotos = editPhotos.slice();
    closeEditor();
    renderStats(); renderRows(); saveDraft();
    toast("Producto guardado. Acordate de publicar.");
  }

  // ---------- fotos: achicar a WebP y subir ----------
  function toWebp(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var max = 1200, s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) {
          if (b && b.type === "image/webp") return res(b);
          c.toBlob(function (j) { j ? res(j) : rej(new Error("No se pudo procesar la foto")); }, "image/jpeg", 0.85);
        }, "image/webp", 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("Formato de foto no soportado")); };
      img.src = url;
    });
  }
  function addFiles(files) {
    var nombre = $("#ed-form").nombre.value.trim() || "producto";
    Array.prototype.slice.call(files).forEach(function (file, k) {
      var slot = { preview: URL.createObjectURL(file), status: "procesando" };
      editPhotos.push(slot); renderPhotos();
      toWebp(file).then(function (blob) {
        var ext = blob.type === "image/webp" ? ".webp" : ".jpg";
        var name = slug(nombre) + "-" + Date.now().toString(36) + k + ext;
        var path = IMG_DIR + name;
        if (!ghReady()) {
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
          return path;
        }
        slot.status = "subiendo"; renderPhotos();
        return blob.arrayBuffer().then(function (buf) {
          return ghPut(path, bytesToB64(new Uint8Array(buf)), "Foto: " + nombre);
        }).then(function () { return path; });
      }).then(function (path) {
        var i = editPhotos.indexOf(slot);
        if (i > -1) editPhotos[i] = path;
        renderPhotos();
      }).catch(function (err) {
        var i = editPhotos.indexOf(slot);
        if (i > -1) editPhotos.splice(i, 1);
        renderPhotos();
        $("#ed-err").textContent = "No se pudo subir una foto: " + friendlyErr(err);
      });
    });
  }

  // ---------- publicar / descargar ----------
  var publishing = false;
  function publish() {
    if (publishing) return;
    if (!ghReady()) {
      toast("Primero conectá GitHub (pestaña Conexión), o usá Descargar catálogo.");
      selectTab("conexion");
      return;
    }
    if (!dirty()) { toast("No hay cambios para publicar."); return; }
    publishing = true;
    var btn = $("#btn-publish");
    btn.disabled = true; btn.textContent = "Publicando…";
    var out = clone(data);
    var text = serialize(out);
    var doPut = function (sha) { return ghPut(DATA_PATH, textToB64(text), "Panel: actualizo catálogo y stock", sha); };
    var getSha = function () { return ghApi("GET", DATA_PATH).then(function (j) { return j.sha; }); };
    (remoteSha ? doPut(remoteSha) : getSha().then(doPut))
      .catch(function (e) { if (e.status === 409 || e.status === 422) return getSha().then(doPut); throw e; })
      .then(function (j) {
        remoteSha = j && j.content ? j.content.sha : null;
        data = out;
        baseJSON = JSON.stringify(data);
        saveDraft();
        toast("¡Publicado! La tienda se actualiza en 1–2 minutos.");
      })
      .catch(function (e) { toast("No se pudo publicar: " + friendlyErr(e), 6000); })
      .then(function () { publishing = false; btn.disabled = false; btn.textContent = "Publicar cambios"; });
  }
  function download() {
    var blob = new Blob([serialize(clone(data))], { type: "text/javascript" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "productos.js";
    document.body.appendChild(a); a.click(); a.remove();
    toast("Descargado. Reemplazá data/productos.js de la web por este archivo.", 5000);
  }

  // ---------- pestañas ----------
  function selectTab(name) {
    $$("[data-tab]").forEach(function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === name)); });
    $$("[data-panel]").forEach(function (s) { s.hidden = s.getAttribute("data-panel") !== name; });
  }

  // ---------- toast ----------
  var tt;
  function toast(msg, ms) {
    var el = $("#toast"); el.textContent = msg; el.classList.add("show");
    clearTimeout(tt); tt = setTimeout(function () { el.classList.remove("show"); }, ms || 2800);
  }

  // ---------- eventos ----------
  function initEvents() {
    $$("[data-tab]").forEach(function (b) { b.addEventListener("click", function () { selectTab(b.getAttribute("data-tab")); }); });
    ["#p-search", "#p-cat", "#p-filter"].forEach(function (s) { $(s).addEventListener("input", renderRows); });
    $("#p-new").addEventListener("click", function () { openEditor(null); });

    // edición rápida en la tabla
    $("#p-rows").addEventListener("change", function (e) {
      var t = e.target, tr = t.closest("tr[data-id]"); if (!tr) return;
      var p = findP(tr.getAttribute("data-id")), k = t.getAttribute("data-f"); if (!p || !k) return;
      if (k === "precio") p.precio = Math.max(0, Math.round(Number(t.value) || 0));
      if (k === "stock") p.stock = Math.max(0, parseInt(t.value, 10) || 0);
      if (k === "visible") p.visible = t.checked;
      if (k === "destacado") p.destacado = t.checked;
      if (k === "stock" || k === "visible") renderRows();
      renderStats(); saveDraft();
    });
    $("#p-rows").addEventListener("click", function (e) {
      var tr = e.target.closest("tr[data-id]"); if (!tr) return;
      var p = findP(tr.getAttribute("data-id")); if (!p) return;
      var step = e.target.closest("[data-step]");
      if (step) {
        p.stock = Math.max(0, (parseInt(p.stock, 10) || 0) + Number(step.getAttribute("data-step")));
        var inp = tr.querySelector('[data-f="stock"]'); inp.value = p.stock;
        inp.parentNode.classList.toggle("stock-0", p.stock <= 0);
        renderStats(); saveDraft();
      }
      if (e.target.closest("[data-edit]")) openEditor(p.id);
    });

    // editor
    $("#ed-form").addEventListener("submit", saveEditor);
    $$("#editor [data-close]").forEach(function (b) { b.addEventListener("click", closeEditor); });
    $("#editor").addEventListener("click", function (e) { if (e.target === $("#editor")) closeEditor(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("#editor").hidden) closeEditor(); });
    $("#ed-delete").addEventListener("click", function () {
      var p = findP(editingId); if (!p) return;
      if (!window.confirm("¿Eliminar “" + p.nombre + "” del catálogo? (Si solo no hay stock, mejor poné stock 0.)")) return;
      data.productos = data.productos.filter(function (x) { return x.id !== editingId; });
      closeEditor(); renderStats(); renderRows(); saveDraft();
      toast("Producto eliminado. Acordate de publicar.");
    });
    $("#ph-input").addEventListener("change", function (e) { if (e.target.files.length) addFiles(e.target.files); e.target.value = ""; });
    $("#ph-list").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-i]"); if (!b) return;
      var i = Number(b.getAttribute("data-i"));
      if (b.hasAttribute("data-ph-del")) editPhotos.splice(i, 1);
      else {
        var j = i + Number(b.getAttribute("data-ph-move"));
        if (j < 0 || j >= editPhotos.length) return;
        var tmp = editPhotos[i]; editPhotos[i] = editPhotos[j]; editPhotos[j] = tmp;
      }
      renderPhotos();
    });

    // ajustes
    $("#cfg-form").addEventListener("input", function (e) {
      var k = e.target.name; if (!k) return;
      data.config = data.config || {};
      data.config[k] = k === "whatsapp" ? e.target.value.replace(/\D/g, "") : e.target.value;
      saveDraft();
    });
    $("#cfg-form").addEventListener("submit", function (e) { e.preventDefault(); });
    $("#cat-list").addEventListener("input", function (e) {
      var row = e.target.closest("[data-i]"); if (!row) return;
      data.categorias[Number(row.getAttribute("data-i"))][e.target.getAttribute("data-k")] = e.target.value;
      renderCatSelects(); saveDraft();
    });
    $("#cat-list").addEventListener("click", function (e) {
      if (!e.target.closest("[data-del-cat]")) return;
      var i = Number(e.target.closest("[data-i]").getAttribute("data-i")), c = data.categorias[i];
      var used = data.productos.filter(function (p) { return p.categoria === c.id; }).length;
      if (used) { toast("Esa categoría tiene " + used + " productos. Cambialos de categoría primero.", 4000); return; }
      data.categorias.splice(i, 1); renderCats(); renderCatSelects(); saveDraft();
    });
    $("#cat-add").addEventListener("click", function () {
      var id = "cat-" + Date.now().toString(36);
      data.categorias.push({ id: id, nombre: "Nueva categoría", descripcion: "" });
      renderCats(); renderCatSelects(); saveDraft();
    });

    // conexión
    $("#gh-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var f = e.target, msg = $("#gh-msg");
      gh = { owner: f.owner.value.trim(), repo: f.repo.value.trim(), branch: f.branch.value.trim() || "main", folder: f.folder.value.trim(), token: f.token.value.trim() };
      try { localStorage.setItem(GH_KEY, JSON.stringify(gh)); } catch (x) {}
      renderGh();
      if (!ghReady()) { msg.className = "form-msg bad"; msg.textContent = "Completá usuario, repositorio y clave."; return; }
      msg.className = "form-msg"; msg.textContent = "Probando conexión…";
      loadRemote().then(function () {
        msg.className = "form-msg ok"; msg.textContent = "✓ Conectado. El panel ya muestra el catálogo publicado en GitHub.";
      }).catch(function (err) { msg.className = "form-msg bad"; msg.textContent = friendlyErr(err); });
    });
    $("#gh-forget").addEventListener("click", function () {
      gh = {}; try { localStorage.removeItem(GH_KEY); } catch (x) {}
      renderGh(); $("#gh-msg").textContent = "Datos de conexión borrados de este navegador.";
    });

    $("#btn-publish").addEventListener("click", publish);
    $("#btn-download").addEventListener("click", download);
    window.addEventListener("beforeunload", function (e) { if (dirty()) { e.preventDefault(); e.returnValue = ""; } });
  }

  function loadRemote() {
    return ghLoad().then(function (remote) {
      data = remote; baseJSON = JSON.stringify(data);
      renderAll(); checkDraft();
    });
  }

  function init() {
    initEvents();
    renderAll();
    if (ghReady()) {
      loadRemote().catch(function (e) { toast("No pude leer el catálogo de GitHub: " + friendlyErr(e), 6000); checkDraft(); });
    } else {
      checkDraft();
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
