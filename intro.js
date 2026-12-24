/* WATTO MATES · entrada con scroll
   El mate 3D entra en diagonal (75°) girando, las palabras viajan a través de
   la profundidad real de la escena y al final el mate se acomoda a la derecha
   con el titular de cierre. Todo depende del scroll (sin reproducción automática):
   al subir se recorre exactamente el mismo camino al revés. */
(function () {
  "use strict";

  var root = document.getElementById("intro");
  if (!root) return;

  var WORDS = (root.getAttribute("data-words") || "WATTO MATES WATTO").split(/\s+/);
  var N = WORDS.length;
  var TOTAL = 1 + (N - 1) * 0.3 + 0.5 + 0.5;          // 2.6 con 3 palabras
  var EXIT0 = 1 + (N - 1) * 0.3, EXIT1 = EXIT0 + 0.5;  // salida del mate
  var ANG = 75 * Math.PI / 180;
  var BG0 = [13, 12, 10], BG1 = [27, 22, 15];          // carbón -> marrón cálido
  var reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  var runway = root.querySelector(".intro-runway");
  var sticky = root.querySelector(".intro-sticky");
  var canvas = root.querySelector("canvas");
  var heading = root.querySelector(".intro-heading");
  var hint = root.querySelector(".intro-hint");
  var bg = root.querySelector(".intro-bg");
  var fallback = root.querySelector(".intro-fallback");
  var btnPause = document.getElementById("intro-pause");
  var btnReplay = document.getElementById("intro-replay");

  // ---------- curvas ----------
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var j = function (e) { return [e * Math.cos(ANG), -e * Math.sin(ANG), 0]; };
  var backOut = function (u, s) { s = s || 1.7; u -= 1; return u * u * ((s + 1) * u + s) + 1; };
  var backIn = function (u) { return 2.7 * u * u * u - 1.7 * u * u; };
  var p1Out = function (u) { return 1 - (1 - u) * (1 - u); };
  var cubicOut = function (u) { return 1 - Math.pow(1 - u, 3); };

  // ---------- altura del header (el escenario queda debajo) ----------
  function headerH() {
    var h = document.querySelector(".header");
    return h ? h.getBoundingClientRect().height : 0;
  }
  function setHeader() { root.style.setProperty("--intro-top", headerH() + "px"); }
  setHeader();

  // ---------- movimiento reducido: sin pin, cuadro final estático ----------
  if (reduced) root.classList.add("is-static");

  // ---------- progreso del scroll con "alcance" suave de 1.5 s ----------
  function scrollTarget() {
    if (reduced) return 1;
    var r = runway.getBoundingClientRect();
    var range = runway.offsetHeight - sticky.offsetHeight;
    return range > 0 ? clamp((headerH() - r.top) / range, 0, 1) : 1;
  }
  var pShown = scrollTarget(), pFrom = pShown, pTo = pShown, pT0 = 0;

  // ---------- 3D ----------
  var THREE = window.THREE, ok = false;
  var renderer, scene, cam, mate, pivot, words = [], env, ro, io, raf = 0, visible = true, paused = false;
  var spin = 0, lastNow = 0;

  function webglOK() {
    try { var c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); }
    catch (e) { return false; }
  }

  function wordTexture(text) {
    var c = document.createElement("canvas");
    c.width = 2048; c.height = 512;
    var g = c.getContext("2d");
    if ("fontStretch" in g) g.fontStretch = "condensed";
    g.font = "800 440px Archivo, 'Arial Narrow', sans-serif";
    g.fillStyle = text === "WATTO" ? "#e6c983" : "#f3ebdc";
    g.textAlign = "center"; g.textBaseline = "middle";
    var w = g.measureText(text).width;
    if (w > 1960) { g.save(); g.translate(1024, 270); g.scale(1960 / w, 1); g.fillText(text, 0, 0); g.restore(); }
    else g.fillText(text, 1024, 270);
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }

  function layout() {
    var w = sticky.clientWidth, h = sticky.clientHeight;
    if (!w || !h) return;
    var a = w / h;
    renderer.setSize(w, h, false);
    cam.aspect = a;
    cam.position.set(0, 0, a < 0.65 ? 7.1 : 5.2);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    var portrait = a < 0.65;
    pivot.userData.scale = portrait ? 0.58 : 0.8;  // mate ≈ alto de la botella original (1.1 / .8)
    words.forEach(function (m) { m.scale.setScalar(portrait ? 0.57 : 1); });
    pivot.userData.final = portrait ? [0.3, -0.75, 0] : a < 1.25 ? [0.55, -0.1, 0] : [1.1, -0.1, 0];
  }

  function build() {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.setClearColor(0x000000, 0);
    scene = new THREE.Scene();
    env = window.WattoMate3D.studioEnv(THREE, renderer);
    scene.environment = env.texture;
    scene.add(new THREE.HemisphereLight(0xffe7c2, 0x1a140c, 0.5));
    var key = new THREE.DirectionalLight(0xfff0d8, 1.5); key.position.set(3, 4, 5); scene.add(key);
    var rim = new THREE.DirectionalLight(0xcfa960, 1.3); rim.position.set(-4, 2, -3); scene.add(rim);
    cam = new THREE.PerspectiveCamera(38, 1, 0.1, 80);

    // mate: una sola pieza rígida, centrada en su origen
    mate = window.WattoMate3D.build(THREE);
    pivot = new THREE.Group();
    var tilt = new THREE.Group();   // inclinación Z
    var spinG = new THREE.Group();  // giro Y
    mate.group.position.y = -1.75;
    spinG.add(mate.group); tilt.add(spinG); pivot.add(tilt);
    pivot.userData.tilt = tilt; pivot.userData.spin = spinG;
    scene.add(pivot);

    // palabras: planos planos con textura, en profundidad real
    var geo = new THREE.PlaneGeometry(5.3, 1.325);
    WORDS.forEach(function (wd) {
      var m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: wordTexture(wd), transparent: true, depthWrite: false, toneMapped: false }));
      m.visible = false;
      scene.add(m); words.push(m);
    });

    ro = new ResizeObserver(function () { setHeader(); layout(); draw(); });
    ro.observe(sticky);
    layout();
  }

  // ---------- pose para un progreso p ----------
  function pose(p) {
    var t = p * TOTAL;
    var s = pivot.userData.scale || 0.8;
    // mate
    var pos, rz = 0.5;
    if (t < 0.3) { var a0 = j(-4), e0 = backOut(t / 0.3); pos = [lerp(a0[0], 0, e0), lerp(a0[1], 0, e0), 0]; }
    else if (t < EXIT0) pos = [0, 0, 0];
    else if (t < EXIT1) { var a1 = j(4), e1 = backIn((t - EXIT0) / 0.5); pos = [a1[0] * e1, a1[1] * e1, 0]; }
    else pos = j(4);
    if (p >= 0.82) {
      var u = cubicOut((p - 0.82) / 0.18), a2 = j(4), f = pivot.userData.final || [1.1, -0.1, 0];
      pos = [lerp(a2[0], f[0], u), lerp(a2[1], f[1], u), 0];
      rz = lerp(0.5, -0.12, u);
    }
    pivot.position.set(pos[0], pos[1], pos[2]);
    pivot.scale.setScalar(s);
    pivot.userData.tilt.rotation.z = rz;
    // palabras: escalonadas cada 0.3
    words.forEach(function (m, i) {
      var local = (t - i * 0.3) / 1;
      if (local <= 0 || local >= 1) { m.visible = false; return; }
      m.visible = true;
      var A, B, u2;
      if (local < 0.5) { var s7 = j(7); A = [s7[0], s7[1], 2]; B = [0, 0, -1]; u2 = p1Out(local / 0.5); }
      else { var e7 = j(-7); A = [0, 0, -1]; B = [e7[0], e7[1], -7]; u2 = p1Out((local - 0.5) / 0.5); }
      m.position.set(lerp(A[0], B[0], u2), lerp(A[1], B[1], u2), lerp(A[2], B[2], u2));
    });
    // fondo y titular de cierre
    var k = p >= 0.82 ? cubicOut((p - 0.82) / 0.18) : 0;
    sticky.style.backgroundColor = "rgb(" + BG0.map(function (c, i) { return Math.round(lerp(c, BG1[i], k)); }).join(",") + ")";
    heading.style.opacity = String(k);
    heading.style.transform = "translateY(" + lerp(45, 0, k) + "px)";
    heading.setAttribute("aria-hidden", k < 0.5 ? "true" : "false");
    // sol de fondo: gira con el scroll y sigue al mate hacia su lugar final
    if (bg) {
      var v = new THREE.Vector3(pivot.position.x, pivot.position.y, 0).project(cam);
      var gx = k > 0 ? lerp(50, (v.x * 0.5 + 0.5) * 100, k) : 50, gy = k > 0 ? lerp(50, (-v.y * 0.5 + 0.5) * 100, k) : 50;
      bg.style.setProperty("--rot", (p * 140).toFixed(2) + "deg");
      bg.style.setProperty("--sc", (0.85 + 0.25 * Math.sin(p * Math.PI)).toFixed(3));
      bg.style.setProperty("--gx", gx.toFixed(2) + "%");
      bg.style.setProperty("--gy", gy.toFixed(2) + "%");
    }
    if (hint) hint.style.opacity = String(clamp(1 - p / 0.05, 0, 1));
  }

  function draw() {
    if (!ok) return;
    pose(pShown);
    pivot.userData.spin.rotation.y = spin;
    renderer.render(scene, cam);
  }

  function frame(now) {
    raf = 0;
    if (!ok) return;
    setHeader();
    var dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
    lastNow = now;
    // alcanzar el scroll en 1.5 s (cubic-out)
    var u = clamp((now - pT0) / 1500, 0, 1);
    pShown = lerp(pFrom, pTo, cubicOut(u));
    var t = pShown * TOTAL;
    var mateVisible = t > 0 && !(t >= EXIT1 && pShown < 0.82);
    if (!paused && !reduced && mateVisible) spin += dt * (Math.PI * 2 / 1.7);
    draw();
    var settling = u < 1;
    if (visible && !document.hidden && (settling || (!paused && !reduced && mateVisible))) loop();
    else lastNow = 0;
  }
  function loop() { if (!raf) raf = requestAnimationFrame(frame); }

  // menú de categorías oculto mientras dura la intro; vuelve al llegar a la tienda
  var navOff = null;
  function updateNav() {
    var off = runway.getBoundingClientRect().bottom > window.innerHeight * 0.6;
    if (off === navOff) return;
    navOff = off;
    document.body.classList.toggle("intro-nav-off", off);
  }
  var nav = document.querySelector(".navbar");
  if (nav) nav.addEventListener("transitionend", function () { setHeader(); onScroll(); });

  function onScroll() {
    updateNav();
    var p = scrollTarget();
    if (Math.abs(p - pTo) < 1e-5) return;
    pFrom = pShown; pTo = p; pT0 = performance.now();
    loop();
  }

  // ---------- controles ----------
  if (btnPause) btnPause.addEventListener("click", function () {
    paused = !paused;
    btnPause.setAttribute("aria-pressed", String(paused));
    btnPause.textContent = paused ? "Reanudar animación" : "Pausar animación";
    if (!paused) loop();
  });
  if (btnReplay) btnReplay.addEventListener("click", function () {
    spin = 0;
    window.scrollTo({ top: root.getBoundingClientRect().top + window.pageYOffset - headerH(), behavior: reduced ? "auto" : "smooth" });
  });

  // ---------- arranque (después de las fuentes) ----------
  function start() {
    updateNav();
    window.addEventListener("scroll", updateNav, { passive: true });
    if (!THREE || !window.WattoMate3D || !webglOK()) {
      root.classList.add("no-webgl");
      if (fallback) fallback.hidden = false;
      return;
    }
    try { build(); ok = true; } catch (e) {
      console.warn("[watto] intro 3D", e);
      root.classList.add("no-webgl"); if (fallback) fallback.hidden = false; return;
    }
    root.classList.add("is-ready");
    pShown = pFrom = pTo = scrollTarget();
    draw();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    io = new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) loop(); });
    io.observe(root);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) loop(); });
    loop();
    // gancho para capturas/pruebas: dibuja un progreso y un giro exactos
    window.__wattoIntro = { draw: function (p, s) { pShown = pFrom = pTo = p; spin = s; draw(); } };
  }
  var fontsReady = document.fonts && document.fonts.load ? document.fonts.load('800 100px "Archivo"').catch(function () {}) : Promise.resolve();
  Promise.race([fontsReady, new Promise(function (r) { setTimeout(r, 2500); })]).then(start);

  // limpieza si la página se descarga
  window.addEventListener("pagehide", function () {
    if (!ok) return;
    ok = false;
    if (raf) cancelAnimationFrame(raf);
    if (ro) ro.disconnect(); if (io) io.disconnect();
    window.removeEventListener("scroll", onScroll);
    words.forEach(function (m) { m.material.map.dispose(); m.material.dispose(); });
    if (words[0]) words[0].geometry.dispose();
    mate.dispose(); env.dispose(); renderer.dispose();
  });
})();
