/* WATTO MATES · tienda (catálogo, carrito y pedido por WhatsApp) */
(function () {
  "use strict";
  document.documentElement.classList.add("js");

  var DATA = window.__WATTO_DATA__ || { config: {}, categorias: [], productos: [] };
  var CFG = DATA.config || {};
  var WA = String(CFG.whatsapp || "").replace(/\D/g, "");
  var CART_KEY = "watto_carrito_v1";

  // ---------- helpers ----------
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var money = function (n) { return "$" + Math.round(Number(n) || 0).toLocaleString("es-AR"); };
  var safe = function (fn, name) { try { fn(); } catch (e) { console.warn("[watto] " + name, e); } };
  var norm = function (s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); };
  var waLink = function (text) { return "https://wa.me/" + WA + (text ? "?text=" + encodeURIComponent(text) : ""); };

  var products = (DATA.productos || []).filter(function (p) { return p.visible !== false; });
  var byId = {};
  products.forEach(function (p) { byId[p.id] = p; });
  var catName = {};
  (DATA.categorias || []).forEach(function (c) { catName[c.id] = c.nombre; });

  var stockOf = function (p) { return Math.max(0, parseInt(p.stock, 10) || 0); };
  var canBuy = function (p) { return stockOf(p) > 0 && Number(p.precio) > 0; };

  // ---------- carrito ----------
  var cart = {};
  try { cart = JSON.parse(localStorage.getItem(CART_KEY) || "{}") || {}; } catch (e) { cart = {}; }
  function cleanCart() {
    Object.keys(cart).forEach(function (id) {
      var p = byId[id];
      if (!p || !canBuy(p)) { delete cart[id]; return; }
      cart[id] = Math.min(Math.max(1, parseInt(cart[id], 10) || 1), stockOf(p));
    });
  }
  function saveCart() { try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {} }
  function cartLines() {
    return Object.keys(cart).map(function (id) { return { p: byId[id], q: cart[id] }; }).filter(function (l) { return l.p; });
  }
  function cartTotal() { return cartLines().reduce(function (s, l) { return s + l.q * Number(l.p.precio); }, 0); }
  function cartCount() { return cartLines().reduce(function (s, l) { return s + l.q; }, 0); }

  function add(id, n) {
    var p = byId[id];
    if (!p || !canBuy(p)) return;
    var cur = cart[id] || 0;
    if (cur >= stockOf(p)) { toast("No hay más stock de este producto"); return; }
    cart[id] = cur + (n || 1);
    saveCart(); renderCart(); bump();
    toast("Agregado: " + p.nombre);
  }
  function setQty(id, q) {
    var p = byId[id];
    if (!p) return;
    if (q <= 0) delete cart[id]; else cart[id] = Math.min(q, stockOf(p));
    saveCart(); renderCart();
  }

  // ---------- UI: tarjetas ----------
  function cardHTML(p) {
    var st = stockOf(p), out = !canBuy(p);
    var img = p.fotos && p.fotos[0]
      ? '<img src="' + esc(p.fotos[0]) + '" alt="' + esc(p.nombre) + '" loading="lazy" decoding="async">'
      : '<span class="noimg">WATTO</span>';
    var badge = out ? '<span class="badge out">Sin stock</span>' : (p.etiqueta ? '<span class="badge">' + esc(p.etiqueta) + "</span>" : "");
    var low = !out && st <= 2 ? '<span class="badge low">' + (st === 1 ? "Último" : "Últimos " + st) + "</span>" : "";
    var nPh = p.fotos && p.fotos.length > 1 ? '<span class="photos-n">' + p.fotos.length + " fotos</span>" : "";
    var inc = p.incluye && p.incluye.length
      ? '<ul class="card-inc">' + p.incluye.slice(0, 4).map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</ul>" : "";
    return '<article class="card' + (out ? " is-out" : "") + '" data-id="' + esc(p.id) + '">' +
      '<button class="card-media" type="button" data-detail="' + esc(p.id) + '" aria-label="Ver ' + esc(p.nombre) + '">' + img + badge + low + nPh + "</button>" +
      '<div class="card-body"><span class="card-tag">' + esc(catName[p.categoria] || "") + "</span>" +
      "<h3>" + esc(p.nombre) + "</h3>" + inc +
      '<div class="card-foot"><span class="price">' + (Number(p.precio) > 0 ? money(p.precio) : "Consultar") + "</span>" +
      (out
        ? '<a class="add" href="' + esc(waLink("Hola WATTO! Quería consultar por: " + p.nombre)) + '" target="_blank" rel="noopener">Consultar</a>'
        : '<button class="add" type="button" data-add="' + esc(p.id) + '">Agregar</button>') +
      "</div></div></article>";
  }

  // ---------- Destacados ----------
  function renderFeatured() {
    var list = products.filter(function (p) { return p.destacado; });
    var sec = $("#destacados");
    if (!list.length) { sec.hidden = true; return; }
    $("#rail-destacados").innerHTML = list.map(cardHTML).join("");
  }

  // ---------- Catálogo ----------
  var state = { cat: "todos", q: "", onlyStock: false };
  function renderChips() {
    var used = {};
    products.forEach(function (p) { used[p.categoria] = true; });
    var cats = [{ id: "todos", nombre: "Todo" }].concat((DATA.categorias || []).filter(function (c) { return used[c.id]; }));
    $("#chips").innerHTML = cats.map(function (c) {
      return '<button class="chip" type="button" role="tab" data-cat="' + esc(c.id) + '" aria-selected="' + (c.id === state.cat) + '">' + esc(c.nombre) + "</button>";
    }).join("");
  }
  function renderGrid() {
    var q = norm(state.q);
    var list = products.filter(function (p) {
      if (state.cat !== "todos" && p.categoria !== state.cat) return false;
      if (state.onlyStock && !canBuy(p)) return false;
      if (q) {
        var hay = norm([p.nombre, p.etiqueta, p.descripcion, catName[p.categoria], (p.incluye || []).join(" ")].join(" "));
        return q.split(/\s+/).every(function (w) { return hay.indexOf(w) > -1; });
      }
      return true;
    });
    // con stock primero
    list.sort(function (a, b) { return (canBuy(b) ? 1 : 0) - (canBuy(a) ? 1 : 0); });
    $("#grid").innerHTML = list.length ? list.map(cardHTML).join("") : '<p class="empty">No encontramos productos con ese filtro.</p>';
  }

  // ---------- Detalle ----------
  function openDetail(id) {
    var p = byId[id];
    if (!p) return;
    var fotos = p.fotos || [];
    var st = stockOf(p), out = !canBuy(p);
    var gal = fotos.length
      ? '<img class="gal-main" id="gal-main" src="' + esc(fotos[0]) + '" alt="' + esc(p.nombre) + '">' +
        (fotos.length > 1 ? '<div class="gal-thumbs">' + fotos.map(function (f, i) {
          return '<button type="button" data-thumb="' + esc(f) + '" aria-current="' + (i === 0) + '" aria-label="Foto ' + (i + 1) + '"><img src="' + esc(f) + '" alt=""></button>';
        }).join("") + "</div>" : "")
      : '<div class="card-media"><span class="noimg">WATTO</span></div>';
    $("#detail-body").innerHTML =
      '<div class="gal">' + gal + "</div>" +
      '<div class="detail-info"><span class="card-tag">' + esc(catName[p.categoria] || "") + (p.etiqueta ? " · " + esc(p.etiqueta) : "") + "</span>" +
      '<h2 id="d-title">' + esc(p.nombre) + "</h2>" +
      '<span class="price">' + (Number(p.precio) > 0 ? money(p.precio) : "Consultar") + "</span>" +
      (p.descripcion ? "<p>" + esc(p.descripcion) + "</p>" : "") +
      (p.incluye && p.incluye.length ? "<div><p class=\"eyebrow\">Incluye</p><ul>" + p.incluye.map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") + "</ul></div>" : "") +
      '<span class="stock-txt ' + (out ? "out" : "ok") + '">' + (out ? "Sin stock por ahora" : (st <= 2 ? "¡Quedan " + st + "!" : "En stock")) + "</span>" +
      (out
        ? '<a class="btn btn-ghost" href="' + esc(waLink("Hola WATTO! Quería consultar por: " + p.nombre)) + '" target="_blank" rel="noopener">Consultar por WhatsApp</a>'
        : '<button class="btn btn-gold" type="button" data-add="' + esc(p.id) + '" data-close-after>Agregar al carrito</button>') +
      "</div>";
    openModal("#detail");
  }

  // ---------- Drawer ----------
  function renderCart() {
    cleanCart();
    var lines = cartLines();
    $$("[data-cart-count]").forEach(function (el) { el.textContent = cartCount(); });
    $("#cart-total").textContent = money(cartTotal());
    $("#go-checkout").disabled = !lines.length;
    $("#cart-items").innerHTML = lines.length ? lines.map(function (l) {
      var p = l.p, max = stockOf(p);
      return '<div class="line">' +
        (p.fotos && p.fotos[0] ? '<img src="' + esc(p.fotos[0]) + '" alt="">' : '<span class="ph"></span>') +
        "<div><h4>" + esc(p.nombre) + '</h4><span class="lp">' + money(p.precio) + "</span>" +
        (l.q >= max ? '<div class="warn">Máximo disponible: ' + max + "</div>" : "") +
        '<div class="qty"><button type="button" data-dec="' + esc(p.id) + '" aria-label="Restar uno">−</button><span>' + l.q +
        '</span><button type="button" data-inc="' + esc(p.id) + '" aria-label="Sumar uno"' + (l.q >= max ? " disabled" : "") + ">+</button></div></div>" +
        '<div><strong>' + money(l.q * p.precio) + '</strong><br><button class="rm" type="button" data-rm="' + esc(p.id) + '">Quitar</button></div></div>';
    }).join("") : '<div class="cart-empty"><p>Tu carrito está vacío.</p><p class="small">Sumá algún mate y volvé por acá.</p></div>';
  }
  function bump() {
    $$("[data-cart-count]").forEach(function (el) { el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); });
  }

  // ---------- overlay / modales ----------
  var lastFocus = null;
  function openDrawer() {
    lastFocus = document.activeElement;
    $("#drawer").classList.add("open");
    $("#drawer").setAttribute("aria-hidden", "false");
    $("[data-overlay]").hidden = false;
    document.body.style.overflow = "hidden";
    setTimeout(function () { var b = $("#drawer [data-close]"); if (b) b.focus(); }, 50);
  }
  function closeDrawer() {
    $("#drawer").classList.remove("open");
    $("#drawer").setAttribute("aria-hidden", "true");
    $("[data-overlay]").hidden = true;
    if (!$(".modal:not([hidden])")) document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function openModal(sel) {
    if (!$("#drawer").classList.contains("open")) lastFocus = document.activeElement;
    $(sel).hidden = false;
    document.body.style.overflow = "hidden";
    setTimeout(function () { var b = $(sel + " .modal-x"); if (b) b.focus(); }, 50);
  }
  function closeModal(el) {
    el.hidden = true;
    if (!$("#drawer").classList.contains("open") && !$(".modal:not([hidden])")) document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  // ---------- Checkout ----------
  function orderCode() {
    var d = new Date();
    return "WM-" + String(d.getDate()).padStart(2, "0") + String(d.getMonth() + 1).padStart(2, "0") + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
  }
  function renderSummary() {
    $("#co-summary").innerHTML = cartLines().map(function (l) {
      return "<div><span>" + l.q + " × " + esc(l.p.nombre) + "</span><span>" + money(l.q * l.p.precio) + "</span></div>";
    }).join("") + '<div class="tot"><span>Total</span><span>' + money(cartTotal()) + "</span></div>";
  }
  function toggleEnvio() {
    var envio = ($("#co-form").entrega.value || "Envío") === "Envío";
    $("#envio-fields").hidden = !envio;
  }
  function buildMessage(f, code) {
    var L = [];
    L.push("Hola WATTO MATES! Quiero hacer este pedido:");
    L.push("");
    L.push("*Pedido " + code + "*");
    cartLines().forEach(function (l) { L.push("• " + l.q + " × " + l.p.nombre + " — " + money(l.q * l.p.precio)); });
    L.push("");
    L.push("*Total: " + money(cartTotal()) + "*");
    L.push("");
    L.push("Nombre: " + f.nombre);
    L.push("Entrega: " + f.entrega);
    if (f.entrega === "Envío") L.push("Dirección: " + f.direccion + (f.localidad ? ", " + f.localidad : ""));
    if (f.nota) L.push("Comentarios: " + f.nota);
    L.push("");
    L.push("¿Me confirmás y me pasás el link de pago? ¡Gracias!");
    return L.join("\n");
  }
  function submitOrder(e) {
    e.preventDefault();
    var form = e.target;
    var f = {
      nombre: form.nombre.value.trim(),
      entrega: form.entrega.value,
      direccion: form.direccion.value.trim(),
      localidad: form.localidad.value.trim(),
      nota: form.nota.value.trim()
    };
    var err = "";
    if (!cartLines().length) err = "Tu carrito está vacío.";
    else if (!f.nombre) err = "Contanos tu nombre.";
    else if (f.entrega === "Envío" && (!f.direccion || !f.localidad)) err = "Completá dirección y localidad para el envío.";
    $("#co-err").textContent = err;
    if (err) return;
    var code = orderCode();
    var url = waLink(buildMessage(f, code));
    $("#co-code").textContent = code;
    $("#co-wa-again").href = url;
    $("#co-form-wrap").hidden = true;
    $("#co-done").hidden = false;
    try { localStorage.setItem("watto_cliente", JSON.stringify({ nombre: f.nombre, direccion: f.direccion, localidad: f.localidad })); } catch (x) {}
    window.open(url, "_blank", "noopener");
  }

  // ---------- Toast ----------
  var tt;
  function toast(msg) {
    var el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(tt);
    tt = setTimeout(function () { el.classList.remove("show"); }, 2200);
  }

  // ---------- Reveal con red de seguridad ----------
  function initReveal() {
    var els = $$(".reveal");
    var show = function (el) { el.classList.add("in"); };
    if (!("IntersectionObserver" in window)) { els.forEach(show); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { show(en.target); io.unobserve(en.target); } });
    }, { threshold: 0.05 });
    els.forEach(function (el) { io.observe(el); });
    setTimeout(function () { els.forEach(show); }, 2500);
  }

  // ---------- Config ----------
  function applyConfig() {
    if (CFG.aviso) $("#aviso").textContent = CFG.aviso;
    $$("[data-wa]").forEach(function (a) { a.href = waLink("Hola WATTO MATES! Quiero hacer una consulta."); });
    if (CFG.instagram) $("#ig-link").href = CFG.instagram;
  }

  // ---------- Eventos ----------
  function initEvents() {
    document.addEventListener("click", function (e) {
      var t = e.target.closest("[data-add],[data-detail],[data-open-cart],[data-close],[data-overlay],[data-inc],[data-dec],[data-rm],[data-cat],[data-thumb]");
      if (!t) return;
      if (t.hasAttribute("data-add")) {
        add(t.getAttribute("data-add"));
        if (t.hasAttribute("data-close-after")) closeModal($("#detail"));
      } else if (t.hasAttribute("data-detail")) openDetail(t.getAttribute("data-detail"));
      else if (t.hasAttribute("data-open-cart")) openDrawer();
      else if (t.hasAttribute("data-overlay")) closeDrawer();
      else if (t.hasAttribute("data-close")) {
        var m = t.closest(".modal");
        if (m) closeModal(m); else closeDrawer();
      } else if (t.hasAttribute("data-inc")) { var i = t.getAttribute("data-inc"); setQty(i, (cart[i] || 0) + 1); }
      else if (t.hasAttribute("data-dec")) { var d = t.getAttribute("data-dec"); setQty(d, (cart[d] || 0) - 1); }
      else if (t.hasAttribute("data-rm")) setQty(t.getAttribute("data-rm"), 0);
      else if (t.hasAttribute("data-cat")) { state.cat = t.getAttribute("data-cat"); renderChips(); renderGrid(); }
      else if (t.hasAttribute("data-thumb")) {
        $("#gal-main").src = t.getAttribute("data-thumb");
        $$(".gal-thumbs button").forEach(function (b) { b.setAttribute("aria-current", String(b === t)); });
      }
    });
    $$(".modal").forEach(function (m) {
      m.addEventListener("click", function (e) { if (e.target === m) closeModal(m); });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      var m = $(".modal:not([hidden])");
      if (m) closeModal(m); else if ($("#drawer").classList.contains("open")) closeDrawer();
    });
    var sTimer;
    $("#search").addEventListener("input", function (e) {
      clearTimeout(sTimer);
      sTimer = setTimeout(function () { state.q = e.target.value; renderGrid(); }, 120);
    });
    $("#only-stock").addEventListener("change", function (e) { state.onlyStock = e.target.checked; renderGrid(); });

    $("#go-checkout").addEventListener("click", function () {
      if (!cartLines().length) return;
      closeDrawer();
      $("#co-form-wrap").hidden = false;
      $("#co-done").hidden = true;
      $("#co-err").textContent = "";
      try {
        var c = JSON.parse(localStorage.getItem("watto_cliente") || "{}");
        var f = $("#co-form");
        if (c.nombre && !f.nombre.value) f.nombre.value = c.nombre;
        if (c.direccion && !f.direccion.value) f.direccion.value = c.direccion;
        if (c.localidad && !f.localidad.value) f.localidad.value = c.localidad;
      } catch (x) {}
      renderSummary(); toggleEnvio();
      openModal("#checkout");
    });
    $("#co-form").addEventListener("change", toggleEnvio);
    $("#co-form").addEventListener("submit", submitOrder);
    $("#co-clear").addEventListener("click", function () {
      cart = {}; saveCart(); renderCart();
      $("#co-form").reset();
      closeModal($("#checkout"));
      toast("¡Gracias por tu pedido!");
    });
    // carrito sincronizado entre pestañas
    window.addEventListener("storage", function (e) {
      if (e.key === CART_KEY) { try { cart = JSON.parse(e.newValue || "{}") || {}; } catch (x) { cart = {}; } renderCart(); }
    });
  }

  function init() {
    safe(applyConfig, "config");
    safe(renderFeatured, "destacados");
    safe(renderChips, "chips");
    safe(renderGrid, "grid");
    safe(renderCart, "carrito");
    safe(initEvents, "eventos");
    safe(initReveal, "reveal");
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
