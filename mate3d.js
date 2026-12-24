/* WATTO MATES · mate torpedo 3D (procedural, sin texturas de imagen)
   Piezas con nombre para animarlas por separado:
   cuerpo (cuero), costura (trenza de cuero), virola (alpaca cincelada),
   base (bronce con bolitas), yerba y bombilla (alpaca con pico de bronce).
   Uso: var m = WattoMate3D.build(THREE); scene.add(m.group); m.parts.bombilla ... */
(function () {
  "use strict";

  function noiseCanvas(size, base, spread, grain) {
    var c = document.createElement("canvas");
    c.width = c.height = size;
    var g = c.getContext("2d"), img = g.createImageData(size, size), d = img.data;
    // ruido de "poros" de cuero: varias octavas simples
    var seed = 1337;
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    var cells = [];
    for (var k = 0; k < grain; k++) cells.push([rnd() * size, rnd() * size, 2 + rnd() * 5]);
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var v = base + (rnd() - 0.5) * spread;
        var i = (y * size + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    g.globalCompositeOperation = "multiply";
    cells.forEach(function (p) {
      var gr = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], p[2]);
      gr.addColorStop(0, "rgba(90,90,90,0.55)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.beginPath(); g.arc(p[0], p[1], p[2], 0, Math.PI * 2); g.fill();
    });
    return c;
  }

  function build(THREE, opts) {
    opts = opts || {};
    var leatherColor = opts.cuero || 0x4a2410;

    // ---------- materiales ----------
    var bumpTex = new THREE.CanvasTexture(noiseCanvas(256, 200, 70, 900));
    bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;
    bumpTex.repeat.set(6, 4);
    var cuero = new THREE.MeshPhysicalMaterial({
      color: leatherColor, vertexColors: true, roughness: 0.5, metalness: 0, bumpMap: bumpTex, bumpScale: 0.004,
      clearcoat: 0.35, clearcoatRoughness: 0.4
    });
    var cueroOscuro = cuero.clone(); cueroOscuro.vertexColors = false; cueroOscuro.color = new THREE.Color(0x3a1e0d);
    var alpaca = new THREE.MeshPhysicalMaterial({ color: 0xd8d4cb, metalness: 1, roughness: 0.24, clearcoat: 0.2 });
    var alpacaVieja = new THREE.MeshPhysicalMaterial({ color: 0xa9a395, metalness: 1, roughness: 0.42 });
    var bronce = new THREE.MeshPhysicalMaterial({ color: 0xb98a3e, metalness: 1, roughness: 0.28, clearcoat: 0.25 });
    var yerbaMat = new THREE.MeshStandardMaterial({ color: 0x5f7a35, roughness: 0.95, bumpMap: bumpTex, bumpScale: 0.05 });

    var group = new THREE.Group();
    group.name = "mate";
    var parts = {};

    // ---------- cuerpo: perfil de torpedo ----------
    // (radio, altura) — panza ancha abajo, cintura hacia la boca
    var ctrl = [
      [0.02, 0.16], [0.34, 0.17], [0.56, 0.24], [0.74, 0.40], [0.84, 0.62], [0.86, 0.86],
      [0.82, 1.12], [0.75, 1.38], [0.67, 1.62], [0.62, 1.82], [0.6, 1.95]
    ].map(function (p) { return new THREE.Vector3(p[0], p[1], 0); });
    var spl = new THREE.CatmullRomCurve3(ctrl, false, "centripetal");
    var prof = spl.getPoints(64).map(function (p) { return new THREE.Vector2(Math.max(0, p.x), p.y); });
    prof[0].x = 0;
    var cuerpoGeo = new THREE.LatheGeometry(prof, 128);
    // pátina: más oscuro abajo y cerca de la virola, como el cuero curtido
    var cp = cuerpoGeo.attributes.position, cols = new Float32Array(cp.count * 3);
    for (var ci = 0; ci < cp.count; ci++) {
      var yy = cp.getY(ci), ang2 = Math.atan2(cp.getZ(ci), cp.getX(ci));
      var shade = 0.62 + 0.38 * Math.sin(Math.min(1, Math.max(0, (yy - 0.16) / 1.8)) * Math.PI);
      shade *= 0.94 + 0.06 * Math.sin(ang2 * 3 + yy * 4);
      cols[ci * 3] = cols[ci * 3 + 1] = cols[ci * 3 + 2] = shade;
    }
    cuerpoGeo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
    var cuerpo = new THREE.Mesh(cuerpoGeo, cuero);
    cuerpo.name = "cuerpo";
    group.add(cuerpo);
    parts.cuerpo = cuerpo;

    // ---------- costura trenzada vertical (como los torpedos de cuero crudo) ----------
    var costura = new THREE.Group(); costura.name = "costura";
    var curve = new THREE.CatmullRomCurve3(prof.slice(8, 60).filter(function (_, i) { return i % 4 === 0; })
      .map(function (p) { return new THREE.Vector3(0, p.y, p.x + 0.006); }));
    var tira = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.05, 12, false), cueroOscuro);
    tira.scale.set(1.5, 1, 0.4);
    costura.add(tira);
    var nudoGeo = new THREE.BoxGeometry(0.11, 0.022, 0.03);
    var steps = 46;
    for (var s2 = 0; s2 <= steps; s2++) {
      var t = s2 / steps, pt = curve.getPoint(t), tg = curve.getTangent(t);
      var nudo = new THREE.Mesh(nudoGeo, cueroOscuro);
      nudo.position.copy(pt).add(new THREE.Vector3(0, 0, 0.022));
      nudo.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tg);
      nudo.rotateZ(s2 % 2 ? 0.5 : -0.5); // trenza en espiga
      costura.add(nudo);
    }
    group.add(costura);
    parts.costura = costura;

    // ---------- virola de alpaca cincelada ----------
    var virola = new THREE.Group(); virola.name = "virola";
    var vProf = [[0.58, 1.88], [0.63, 1.90], [0.655, 1.98], [0.66, 2.08], [0.655, 2.16], [0.68, 2.20], [0.66, 2.235], [0.585, 2.235], [0.565, 2.21]]
      .map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    var vGeo = new THREE.LatheGeometry(vProf, 160);
    // cincelado: ondas en relieve sobre la banda
    var pos = vGeo.attributes.position, v3 = new THREE.Vector3();
    for (var i = 0; i < pos.count; i++) {
      v3.fromBufferAttribute(pos, i);
      if (v3.y > 1.94 && v3.y < 2.17) {
        var ang = Math.atan2(v3.z, v3.x);
        var r = Math.hypot(v3.x, v3.z);
        var wave = 0.011 * Math.sin(ang * 72 + Math.sin((v3.y - 1.94) * 40) * 2.2) + 0.004 * Math.sin(ang * 18) * Math.sin((v3.y - 1.94) * 28);
        var k2 = (r + wave) / r;
        pos.setXYZ(i, v3.x * k2, v3.y, v3.z * k2);
      }
    }
    vGeo.computeVertexNormals();
    virola.add(new THREE.Mesh(vGeo, alpaca));
    // aros de bronce arriba y abajo
    var aro1 = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.02, 12, 140), bronce);
    aro1.rotation.x = Math.PI / 2; aro1.position.y = 1.92; virola.add(aro1);
    var aro2 = new THREE.Mesh(new THREE.TorusGeometry(0.67, 0.018, 12, 140), bronce);
    aro2.rotation.x = Math.PI / 2; aro2.position.y = 2.185; virola.add(aro2);
    // labio interno (se ve por dentro de la boca)
    var labio = new THREE.Mesh(new THREE.CylinderGeometry(0.565, 0.53, 0.22, 96, 1, true), alpacaVieja);
    labio.material.side = THREE.DoubleSide; labio.position.y = 2.12; virola.add(labio);
    group.add(virola);
    parts.virola = virola;

    // ---------- yerba ----------
    var yerbaGeo = new THREE.CircleGeometry(0.55, 64);
    var yp = yerbaGeo.attributes.position;
    for (var j = 0; j < yp.count; j++) {
      var x = yp.getX(j), y = yp.getY(j);
      // montañita de yerba hacia un costado, como cebado
      yp.setZ(j, 0.12 * Math.exp(-((x + 0.25) * (x + 0.25) + y * y) * 3) + 0.01 * Math.sin(x * 40) * Math.cos(y * 37));
    }
    yerbaGeo.computeVertexNormals();
    var yerba = new THREE.Mesh(yerbaGeo, yerbaMat);
    yerba.rotation.x = -Math.PI / 2; yerba.position.y = 2.05; yerba.name = "yerba";
    group.add(yerba);
    parts.yerba = yerba;

    // ---------- base de bronce con bolitas ----------
    var base = new THREE.Group(); base.name = "base";
    var bProf = [[0.0, 0.0], [0.5, 0.0], [0.56, 0.03], [0.56, 0.07], [0.48, 0.12], [0.38, 0.2], [0.0, 0.2]]
      .map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    base.add(new THREE.Mesh(new THREE.LatheGeometry(bProf, 96), bronce));
    var bolitaGeo = new THREE.SphereGeometry(0.06, 20, 14);
    for (var b = 0; b < 3; b++) {
      var a = b / 3 * Math.PI * 2 + Math.PI / 6;
      var bol = new THREE.Mesh(bolitaGeo, bronce);
      bol.position.set(Math.cos(a) * 0.4, -0.045, Math.sin(a) * 0.4);
      base.add(bol);
    }
    base.position.y = 0.02;
    group.add(base);
    parts.base = base;
    // apoyamos el mate sobre las bolitas
    group.children.forEach(function (c) { c.position.y += 0.105; });

    // ---------- bombilla ----------
    var bombilla = new THREE.Group(); bombilla.name = "bombilla";
    var bc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, 0.0, 0), new THREE.Vector3(0.0, 0.9, 0), new THREE.Vector3(0.02, 1.7, 0),
      new THREE.Vector3(0.09, 2.15, 0), new THREE.Vector3(0.2, 2.42, 0)
    ]);
    bombilla.add(new THREE.Mesh(new THREE.TubeGeometry(bc, 80, 0.032, 16, false), alpaca));
    // virola decorativa y pico de bronce
    var anillo = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 24), bronce);
    anillo.position.copy(bc.getPoint(0.62)); bombilla.add(anillo);
    var tip = bc.getPoint(1), tipDir = bc.getTangent(1);
    var pico = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.04, 0.2, 24), bronce);
    pico.position.copy(tip).add(tipDir.clone().multiplyScalar(0.08));
    pico.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir);
    bombilla.add(pico);
    // filtro (cuchara) — queda dentro del mate
    var filtro = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), alpacaVieja);
    filtro.scale.set(1, 0.35, 1.5); filtro.rotation.x = Math.PI; bombilla.add(filtro);
    bombilla.position.set(0.2, 1.0, -0.05);
    bombilla.rotation.z = -0.16; bombilla.rotation.x = 0.05;
    group.add(bombilla);
    parts.bombilla = bombilla;

    return {
      group: group,
      parts: parts,
      dispose: function () {
        group.traverse(function (o) {
          if (o.geometry) o.geometry.dispose();
          if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { m.dispose(); });
        });
        bumpTex.dispose();
      }
    };
  }

  // Entorno de estudio sin imágenes (para que brille el metal)
  function studioEnv(THREE, renderer) {
    var s = new THREE.Scene();
    var room = new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: 0x2a241c, side: THREE.BackSide }));
    s.add(room);
    var panel = function (w, h, color, x, y, z, ry) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); if (ry) m.rotation.z = ry; s.add(m);
    };
    panel(8, 3, 0xfff1d6, 0, 5.5, 0);            // softbox arriba
    panel(3, 7, 0xffe2b0, -9, 1, 2);             // lateral cálido
    panel(3, 7, 0xbfd3ff, 9, 1, -3);             // lateral frío
    panel(6, 2, 0x9b7a45, 0, -2, 9);             // rebote dorado
    var pm = new THREE.PMREMGenerator(renderer);
    var rt = pm.fromScene(s, 0.04);
    s.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    pm.dispose();
    return rt;
  }

  window.WattoMate3D = { build: build, studioEnv: studioEnv };
})();
