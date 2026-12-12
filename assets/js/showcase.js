/* ==========================================================================
   AIMAURA SHOWCASE (December 2026)
   Loaded after script.js. Two jobs:
     1. Streaming links: makes sure every channel button points at the right
        profile and is visible.
     2. Interactive 3D model: the Dual Strike prototype from the Aimaura
        Controller Config app ("Aurora"), adapted for the website. Drag to turn
        it, scroll or pinch to zoom, tap a control to see it move.

   The 3D files live in assets/3d/ and are only downloaded when the visitor
   scrolls near the 3D section (about 2.6 MB in total):
     three-r147-bundle.js           three.js r147 + GLTFLoader, DRACOLoader,
                                    OrbitControls, RoomEnvironment (MIT)
     draco/draco_wasm_wrapper.js    Draco mesh decoder (Apache-2.0)
     draco/draco_decoder.wasm
     dual-strike.glb                the alpha prototype model
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* 1. STREAMING LINKS                                                  */
  /* ------------------------------------------------------------------ */
  var STREAM_LINKS = {
    twitch:   'https://www.twitch.tv/aimauraltd',
    youtube:  'https://www.youtube.com/@AimauraLTD',
    tiktok:   'https://www.tiktok.com/@aimauraltd',
    facebook: 'https://www.facebook.com/profile.php?id=61582179182803'
  };

  function wireStreamLinks() {
    var links = document.querySelectorAll('[data-stream]');
    for (var i = 0; i < links.length; i++) {
      var a = links[i], url = STREAM_LINKS[a.getAttribute('data-stream')];
      if (!url) continue;
      a.href = url;
      a.hidden = false;
    }
    // The original live section showed placeholder text until a date was set.
    var date = document.getElementById('live-date');
    if (date && /to be announced/i.test(date.textContent)) date.textContent = 'Follow us to be notified the moment we go live';
    var tag = document.getElementById('live-tag-text'), banner = document.getElementById('live-banner');
    if (tag && /coming soon/i.test(tag.textContent) && (!banner || banner.hidden)) tag.textContent = 'Streaming now';
  }

  /* ------------------------------------------------------------------ */
  /* 2. 3D MODEL                                                         */
  /* ------------------------------------------------------------------ */
  var here = document.currentScript && document.currentScript.src;
  var BASE = here ? new URL('../3d/', here).href : 'assets/3d/';

  // Control names in the model, as used by the config app.
  var NAMES = {
    L_STICK: ['Analogue stick', 'Left grip'],
    L_DU: ['D-pad up', 'Left grip'], L_DD: ['D-pad down', 'Left grip'],
    L_DL: ['D-pad left', 'Left grip'], L_DR: ['D-pad right', 'Left grip'],
    L_SH: ['Left bumper', 'Left grip'], L_TRIG: ['Left trigger', 'Left grip'],
    L_B1: ['Side button 1', 'Left grip'], L_B2: ['Side button 2', 'Left grip'], L_B3: ['Side button 3', 'Left grip'],
    R_DU: ['Y button', 'Right grip'], R_DD: ['A button', 'Right grip'],
    R_DL: ['X button', 'Right grip'], R_DR: ['B button', 'Right grip'],
    R_SH: ['Right bumper', 'Right grip'], R_TRIG: ['Right trigger', 'Right grip'],
    R_B1: ['Side button 1', 'Right grip'], R_B2: ['Side button 2', 'Right grip'], R_B3: ['Side button 3', 'Right grip'],
    R_MOUSE: ['Mouse sensor', 'Right grip base']
  };
  var GROUPS = {
    stick: { ids: ['L_STICK'], title: 'Analogue stick',
      text: 'A full analogue thumbstick on the left grip for smooth, multi-directional movement, with a click for sprint or crouch.' },
    dpad: { ids: ['L_DU', 'L_DD', 'L_DL', 'L_DR'], title: 'D-pad',
      text: 'A familiar four-way D-pad just below the stick, for menus, weapon swaps and quick-fire navigation.' },
    abxy: { ids: ['R_DU', 'R_DD', 'R_DL', 'R_DR'], title: 'ABXY buttons',
      text: 'The classic face-button layout under your right thumb, ready for jumps, reloads and abilities.' },
    shoulders: { ids: ['L_SH', 'R_SH'], title: 'Bumpers',
      text: 'A bumper on the upper edge of each grip, right under your index finger.' },
    triggers: { ids: ['L_TRIG', 'R_TRIG'], title: 'Analogue triggers',
      text: 'Variable-travel triggers on both grips for nuanced shooting, braking and acceleration.' },
    side: { ids: ['L_B1', 'L_B2', 'L_B3', 'R_B1', 'R_B2', 'R_B3'], title: 'Programmable side buttons',
      text: 'Three buttons on the inside of each grip. Bind them to anything, from melee to push-to-talk.' },
    sensor: { ids: ['R_MOUSE'], title: 'Mouse sensor',
      text: 'A high-resolution optical sensor in the base of the right grip tracks across your desk for true mouse-level aim.' }
  };
  var GROUP_OF = {};
  Object.keys(GROUPS).forEach(function (g) { GROUPS[g].ids.forEach(function (id) { GROUP_OF[id] = g; }); });

  // Node names in the CAD export -> control ids (same table as the config app).
  var PART_ALIAS = {
    analogstick: 'L_STICK', dpad: 'L_DPAD',
    lefttrigger: 'L_TRIG', righttrigger: 'R_TRIG', rigthtrigger: 'R_TRIG',
    leftshoulder: 'L_SH', rightshoulder: 'R_SH',
    ll1: 'L_B1', ll2: 'L_B2', ll3: 'L_B3', rr1: 'R_B1', rr2: 'R_B2', rr3: 'R_B3',
    y: 'R_DU', a: 'R_DD', x: 'R_DL', b: 'R_DR',
    rightbottom: 'R_MOUSE'
  };

  // Colourways: material name -> sRGB colour. Missing entries keep the original.
  var COLOURWAYS = {
    prototype: {},
    violet:   { 'Candy paint': 0x7c3aed },
    graphite: { 'Candy paint': 0x3b3f47 },
    arctic:   { 'Candy paint': 0xb07a45, 'Mould texture VDI 21 (fine)': 0xeef0f3 }
  };

  var $ = function (id) { return document.getElementById(id); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var M = { started: false, ready: false, visible: false, r: null, scene: null, cam: null, ctl: null,
            root: null, parts: {}, pick: [], rig: [], home: null, hover: null, group: null,
            t0: 0, dirty: true, accent: null };

  function setStatus(t) { var s = $('ds3d-status'); if (s) s.textContent = t || ''; }

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = res;
      s.onerror = function () { rej(new Error('a 3D file could not be downloaded')); };
      document.head.appendChild(s);
    });
  }
  function fetchBuf(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('a 3D file could not be downloaded');
      return r.arrayBuffer();
    });
  }
  function webglAvailable() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) { return false; }
  }

  /* ---- Draco on the main thread (as in the config app) ---- */
  var dracoPending = null;
  function dracoMain() {
    if (dracoPending) return dracoPending;
    dracoPending = Promise.all([loadScript(BASE + 'draco/draco_wasm_wrapper.js'), fetchBuf(BASE + 'draco/draco_decoder.wasm')])
      .then(function (r) {
        return new Promise(function (res) {
          window.DracoDecoderModule({ wasmBinary: r[1], onModuleLoaded: function (d) { res({ draco: d }); } });
        });
      });
    return dracoPending;
  }
  function dracoDecode(draco, decoder, buf, cfg) {
    var type = decoder.GetEncodedGeometryType(buf);
    if (type !== draco.TRIANGULAR_MESH) throw new Error('Draco: only triangle meshes are supported');
    var g = new draco.Mesh(), st = decoder.DecodeBufferToMesh(buf, g);
    if (!st.ok() || g.ptr === 0) throw new Error('Draco decoding failed: ' + st.error_msg());
    var out = { index: null, attributes: [] };
    var dtype = function (T) {
      return ({ Float32Array: draco.DT_FLOAT32, Int8Array: draco.DT_INT8, Int16Array: draco.DT_INT16,
                Int32Array: draco.DT_INT32, Uint8Array: draco.DT_UINT8, Uint16Array: draco.DT_UINT16,
                Uint32Array: draco.DT_UINT32 })[T.name];
    };
    for (var name in cfg.attributeIDs) {
      var T = window[cfg.attributeTypes[name]], att;
      if (cfg.useUniqueIDs) att = decoder.GetAttributeByUniqueId(g, cfg.attributeIDs[name]);
      else {
        var id = decoder.GetAttributeId(g, draco[cfg.attributeIDs[name]]);
        if (id === -1) continue;
        att = decoder.GetAttribute(g, id);
      }
      var nc = att.num_components(), nv = g.num_points() * nc, bytes = nv * T.BYTES_PER_ELEMENT;
      var ptr = draco._malloc(bytes);
      decoder.GetAttributeDataArrayForAllPoints(g, att, dtype(T), bytes, ptr);
      out.attributes.push({ name: name, array: new T(draco.HEAPF32.buffer, ptr, nv).slice(), itemSize: nc });
      draco._free(ptr);
    }
    var ni = g.num_faces() * 3, ip = draco._malloc(ni * 4);
    decoder.GetTrianglesUInt32Array(g, ni * 4, ip);
    out.index = { array: new Uint32Array(draco.HEAPF32.buffer, ip, ni).slice(), itemSize: 1 };
    draco._free(ip);
    draco.destroy(g);
    return out;
  }

  /* ---- start ---- */
  function start() {
    if (M.started) return;
    M.started = true;
    var btn = $('ds3d-load'); if (btn) btn.hidden = true;
    if (!webglAvailable()) { setStatus('3D isn\u2019t available in this browser, so here\u2019s a still render.'); return; }
    setStatus('Loading the 3D model\u2026');
    var glbP = fetchBuf(BASE + 'dual-strike.glb');
    var libP = (window.THREE && window.THREE.GLTFLoader) ? Promise.resolve() : loadScript(BASE + 'three-r147-bundle.js');
    libP.then(function () {
      var THREE = window.THREE;
      var stage = $('ds3d-stage'), cv = $('ds3d-canvas');
      var r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      r.outputEncoding = THREE.sRGBEncoding;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.5;                       // the plastics are near-black; lift them
      r.physicallyCorrectLights = true;
      r.setClearColor(0x000000, 0);
      var scene = new THREE.Scene();
      var pm = new THREE.PMREMGenerator(r);
      scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
      var key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-1, 2, -1.5); scene.add(key);
      var rim = new THREE.DirectionalLight(0xffffff, 1.2); rim.position.set(1.5, 1, 2); scene.add(rim);
      var violet = new THREE.DirectionalLight(0xa78bfa, 0.9); violet.position.set(0, -0.6, 1.8); scene.add(violet);
      var cam = new THREE.PerspectiveCamera(30, 1, 0.005, 5);
      var ctl = new THREE.OrbitControls(cam, cv);
      ctl.enableDamping = true; ctl.dampingFactor = 0.12; ctl.enablePan = false;
      ctl.autoRotate = !reduceMotion; ctl.autoRotateSpeed = 1.4;
      ctl.addEventListener('start', function () { setSpin(false); M.touched = true; });
      M.r = r; M.scene = scene; M.cam = cam; M.ctl = ctl;
      M.accent = new THREE.Color(0xa78bfa);
      if (window.ResizeObserver) new ResizeObserver(size).observe(stage);
      else window.addEventListener('resize', size);
      size();
      hookPointer(cv);
      setSpin(ctl.autoRotate);
      return glbP;
    }).then(function (buf) {
      return loadModel(buf);
    }).then(function () {
      M.ready = true; M.dirty = true;
      $('ds3d-stage').classList.add('is-ready');
      setStatus('');
      if (M.pendingColour) applyColourway(M.pendingColour);
      if (M.group) selectGroup(M.group, true);
      loop();
    }).catch(function (e) {
      if (window.console) console.warn('[Aimaura 3D] The 3D view could not start. If the console also shows a ' +
        'Content Security Policy error, the policy needs \'wasm-unsafe-eval\' in script-src and blob: in img-src and connect-src.', e);
      setStatus('The 3D view couldn\u2019t load, so here\u2019s a still render.');
    });
  }

  function size() {
    if (!M.r) return;
    var st = $('ds3d-stage'), R = st.getBoundingClientRect();
    var w = Math.round(R.width), h = Math.round(R.height);
    if (!w || !h || (w === M.w && h === M.h)) return;   // unchanged: skip, so a resize can never feed itself
    M.w = w; M.h = h;
    M.r.setSize(w, h, false);
    M.cam.aspect = w / h; M.cam.updateProjectionMatrix();
    M.dirty = true;
    if (M.root && !M.touched) frameModel();
  }

  function loadModel(buf) {
    var THREE = window.THREE;
    var dr = new THREE.DRACOLoader();
    dr.decodeGeometry = function (buffer, cfg) {
      return dracoMain().then(function (o) {
        var draco = o.draco, dec = new draco.Decoder(), db = new draco.DecoderBuffer();
        db.Init(new Int8Array(buffer), buffer.byteLength);
        try { return dr._createGeometry(dracoDecode(draco, dec, db, cfg)); }
        finally { draco.destroy(db); draco.destroy(dec); }
      });
    };
    dr.preload = function () { return dr; };
    var L = new THREE.GLTFLoader(); L.setDRACOLoader(dr);
    return new Promise(function (res, rej) { L.parse(buf, '', res, rej); }).then(function (gltf) {
      M.root = gltf.scene; M.scene.add(M.root);
      M.root.traverse(function (o) {
        if (o.isMesh) {
          var mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach(function (m) { if (m.color && !m.userData.orig) m.userData.orig = m.color.clone(); });
        }
      });
      wireModel(M.root);
      frameModel();
    });
  }

  /* ---- naming -> controls ---- */
  function ctlOf(o) {
    for (var n = o; n; n = n.parent) {
      var raw = n.name || '', nm = PART_ALIAS[raw.toLowerCase()] || raw;
      if (NAMES[nm] || nm === 'L_DPAD' || nm === 'L_STK') return { id: nm === 'L_STK' ? 'L_STICK' : nm, node: n };
      if (raw.indexOf('BODY_') === 0) return null;
    }
    return null;
  }
  function addPart(mesh, id) {
    mesh.material = mesh.material.clone();             // shared materials would light together
    if (mesh.material.color && !mesh.material.userData.orig) mesh.material.userData.orig = mesh.material.color.clone();
    mesh.userData.id = id;
    (M.parts[id] = M.parts[id] || []).push(mesh);
    M.pick.push(mesh);
  }
  function wireModel(root) {
    M.parts = {}; M.pick = []; M.rig = [];
    root.updateMatrixWorld(true);
    var ax = readAxes(root), found = [], nodes = {};
    root.traverse(function (o) { if (o.isMesh) { var c = ctlOf(o); if (c) found.push([o, c.id, c.node]); } });
    var dpad = found.filter(function (f) { return f[1] === 'L_DPAD'; }).map(function (f) { return f[0]; });
    found.forEach(function (f) {
      if (f[1] === 'L_DPAD') return;
      addPart(f[0], f[1]); nodes[f[1]] = f[2];
    });
    if (dpad.length >= 4) nodes.L_DPAD = segmentedDpad(dpad, ax);
    else dpad.forEach(function (m) { addPart(m, 'L_DU'); });
    if (ax) buildRig(nodes, ax);
  }
  function readAxes(root) {
    var THREE = window.THREE, ax = null;
    root.traverse(function (o) {
      var s = o.userData && o.userData.innovateSketches;
      if (!s || ax) return;
      ax = {};
      s.forEach(function (sk) {
        (sk.lines || []).forEach(function (L) {
          ax[(sk.name || '').toLowerCase()] = {
            a: o.localToWorld(new THREE.Vector3(L[0], L[1], L[2])),
            b: o.localToWorld(new THREE.Vector3(L[3], L[4], L[5])) };
        });
      });
    });
    return ax && Object.keys(ax).length ? ax : null;
  }
  function worldCentre(o) { var T = window.THREE; return new T.Box3().setFromObject(o).getCenter(new T.Vector3()); }
  function segmentedDpad(meshes, ax) {
    var THREE = window.THREE;
    var cs = meshes.map(worldCentre);
    var mid = cs.reduce(function (s, c) { return s.add(c); }, new THREE.Vector3()).multiplyScalar(1 / cs.length);
    var hub = 0;
    cs.forEach(function (c, i) { if (c.distanceTo(mid) < cs[hub].distanceTo(mid)) hub = i; });
    var up = new THREE.Vector3(0, 0.6, 0.8), left = new THREE.Vector3(1, 0, 0);
    if (ax && ax.dleftright && ax.dupdown) {
      up = ax.dleftright.b.clone().sub(ax.dleftright.a).normalize();
      left = ax.dupdown.b.clone().sub(ax.dupdown.a).normalize();
    }
    if (up.y + up.z < 0) up.negate();
    if (left.x < 0) left.negate();
    var finish = meshes[hub].material;
    meshes.forEach(function (m, i) {
      if (i === hub) return;
      if (/^SW /.test(m.material.name || '')) m.material = finish;   // CAD cut markers take the pad's finish
      var d = cs[i].clone().sub(cs[hub]), u = d.dot(up), l = d.dot(left);
      addPart(m, Math.abs(u) > Math.abs(l) ? (u > 0 ? 'L_DU' : 'L_DD') : (l > 0 ? 'L_DL' : 'L_DR'));
    });
    return meshes[0].parent;
  }

  /* ---- motion from the CAD axes ---- */
  function pivotAt(node, P) {
    var g = new window.THREE.Group();
    node.parent.add(g);
    g.position.copy(node.parent.worldToLocal(P.clone()));
    g.updateMatrixWorld(true);
    g.attach(node);
    return g;
  }
  function toLocalDir(g, d) { return d.clone().transformDirection(new window.THREE.Matrix4().copy(g.parent.matrixWorld).invert()); }
  function turnSign(axis, P, C, want) { return want(axis.clone().cross(C.clone().sub(P))) ? 1 : -1; }
  function buildRig(nodes, ax) {
    var THREE = window.THREE, rig = M.rig;
    var line = function (n) { return ax[n] && { P: ax[n].a.clone().add(ax[n].b).multiplyScalar(0.5), d: ax[n].b.clone().sub(ax[n].a) }; };
    var sx = line('xaxis'), sy = line('yaxis'), stick = nodes.L_STICK;
    if (stick && sx && sy) {
      var C = worldCentre(stick), g = pivotAt(stick, sx.P);
      var ux = sx.d.clone().normalize(), uy = sy.d.clone().normalize();
      rig.push({ kind: 'stick', g: g, ax: toLocalDir(g, ux), ay: toLocalDir(g, uy),
        kx: 0.35 * turnSign(ux, sx.P, C, function (v) { return v.x < 0; }),
        ky: 0.35 * turnSign(uy, sx.P, C, function (v) { return v.z > 0; }), x: 0, y: 0 });
    }
    [['L_TRIG', 'leftanalogtrigger'], ['R_TRIG', 'rightanalogtrigger']].forEach(function (p) {
      var h = line(p[1]), node = nodes[p[0]];
      if (!h || !node) return;
      var C2 = worldCentre(node), g2 = pivotAt(node, h.P), u = h.d.clone().normalize();
      rig.push({ kind: 'hinge', id: p[0], g: g2, a: toLocalDir(g2, u),
        k: 0.28 * turnSign(u, h.P, C2, function (v) { return v.z < 0; }), v: 0 });
    });
    var ud = line('dupdown'), lr = line('dleftright'), pad = nodes.L_DPAD;
    if (pad && ud && lr && M.parts.L_DU && M.parts.L_DL) {
      var uu = ud.d.clone().normalize(), ul = lr.d.clone().normalize();
      var out = uu.clone().cross(ul).normalize(); if (out.y < 0) out.negate();
      var g3 = pivotAt(pad, ud.P);
      rig.push({ kind: 'dpad', g: g3, aud: toLocalDir(g3, uu), alr: toLocalDir(g3, ul),
        kud: 0.12 * turnSign(uu, ud.P, worldCentre(M.parts.L_DU[0]), function (v) { return v.dot(out) < 0; }),
        klr: 0.12 * turnSign(ul, ud.P, worldCentre(M.parts.L_DL[0]), function (v) { return v.dot(out) < 0; }), u: 0, l: 0 });
    }
    [['L_SH', 'leftshoulderaxis'], ['R_SH', 'rightshoulderaxis'],
     ['R_DU', 'xybaaxis'], ['R_DD', 'xybaaxis'], ['R_DL', 'xybaaxis'], ['R_DR', 'xybaaxis'],
     ['L_B1', 'leftsidebuttonaxis'], ['L_B2', 'leftsidebuttonaxis'], ['L_B3', 'leftsidebuttonaxis'],
     ['R_B1', 'rightsidebuttonaxis'], ['R_B2', 'rightsidebuttonaxis'], ['R_B3', 'rightsidebuttonaxis']].forEach(function (p) {
      var L = line(p[1]), node = nodes[p[0]];
      if (!L || !node) return;
      rig.push({ kind: 'press', id: p[0], node: node, base: node.position.clone(),
        vec: L.d.clone().transformDirection(new THREE.Matrix4().copy(node.parent.matrixWorld).invert()).multiplyScalar(L.d.length()), v: 0 });
    });
  }

  /* ---- demo input: what the selected control is "doing" at time t ---- */
  function demo(t) {
    var s = { ox: 0, oy: 0, lt: 0, rt: 0, on: {} }, g = M.group;
    if (!g || reduceMotion) return s;
    var seq = function (ids, rate) {
      var slot = t * rate, i = Math.floor(slot) % ids.length;
      if (slot - Math.floor(slot) < 0.55) s.on[ids[i]] = 1;
    };
    if (g === 'stick') { s.ox = Math.sin(t * 2.2) * 0.95; s.oy = Math.cos(t * 2.2) * 0.95; }
    else if (g === 'triggers') { s.lt = (1 - Math.cos(t * 2.6)) / 2; s.rt = (1 - Math.cos(t * 2.6 + 1.6)) / 2; }
    else if (g === 'dpad') seq(['L_DU', 'L_DR', 'L_DD', 'L_DL'], 2.2);
    else if (g === 'abxy') seq(['R_DU', 'R_DR', 'R_DD', 'R_DL'], 2.2);
    else if (g === 'side') seq(['L_B1', 'L_B2', 'L_B3', 'R_B1', 'R_B2', 'R_B3'], 2.6);
    else if (g === 'shoulders') { if ((t * 1.6) % 1 < 0.5) { s.on.L_SH = 1; } else { s.on.R_SH = 1; } }
    return s;
  }
  var rigMoved = false;
  function ease(cur, tgt) {
    var nxt = Math.abs(tgt - cur) < 1e-3 ? tgt : cur + (tgt - cur) * 0.3;
    if (nxt !== cur) rigMoved = true;
    return nxt;
  }
  function updateRig(s) {
    var THREE = window.THREE; rigMoved = false;
    var q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
    var on = function (id) { return s.on[id] ? 1 : 0; };
    M.rig.forEach(function (r) {
      if (r.kind === 'stick') {
        r.x = ease(r.x, clamp(s.ox, -1, 1)); r.y = ease(r.y, clamp(s.oy, -1, 1));
        r.g.quaternion.copy(q1.setFromAxisAngle(r.ax, r.x * r.kx)).multiply(q2.setFromAxisAngle(r.ay, r.y * r.ky));
      } else if (r.kind === 'hinge') {
        r.v = ease(r.v, clamp(r.id === 'L_TRIG' ? s.lt : s.rt, 0, 1));
        r.g.quaternion.setFromAxisAngle(r.a, r.v * r.k);
      } else if (r.kind === 'dpad') {
        r.u = ease(r.u, on('L_DU') - on('L_DD')); r.l = ease(r.l, on('L_DL') - on('L_DR'));
        r.g.quaternion.copy(q1.setFromAxisAngle(r.aud, r.u * r.kud)).multiply(q2.setFromAxisAngle(r.alr, r.l * r.klr));
      } else if (r.kind === 'press') {
        r.v = ease(r.v, on(r.id));
        r.node.position.copy(r.base).addScaledVector(r.vec, r.v);
      }
    });
    return rigMoved;
  }

  /* ---- glow ---- */
  function updateGlow(s) {
    var dirty = false, sel = M.group ? GROUPS[M.group].ids : [], hex = M.accent.getHex();
    Object.keys(M.parts).forEach(function (id) {
      var lvl = 0;
      if (sel.indexOf(id) >= 0) {
        lvl = 0.45;
        if (s.on[id]) lvl = 1;
        if (id === 'L_TRIG') lvl = 0.35 + 0.65 * s.lt;
        if (id === 'R_TRIG') lvl = 0.35 + 0.65 * s.rt;
        if (id === 'R_MOUSE') lvl = 0.22 + 0.12 * Math.sin(performance.now() / 300);
      } else if (M.hover && GROUP_OF[M.hover] === GROUP_OF[id]) lvl = 0.3;
      lvl = Math.round(lvl * 50) / 50;
      M.parts[id].forEach(function (m) {
        var mat = m.material;
        if (!mat.emissive) return;
        var sig = lvl ? lvl + ':' + hex : 0;
        if (mat.userData.glow === sig) return;
        mat.userData.glow = sig; dirty = true;
        if (lvl) { mat.emissive.copy(M.accent); mat.emissiveIntensity = lvl * 1.1; }
        else { mat.emissive.setRGB(0, 0, 0); mat.emissiveIntensity = 0; }
      });
    });
    return dirty;
  }

  /* ---- camera ---- */
  function frameModel() {
    var THREE = window.THREE;
    var box = new THREE.Box3().setFromObject(M.root);
    var c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    var r = sz.length() / 2, t = Math.tan(THREE.MathUtils.degToRad(M.cam.fov / 2));
    var dist = Math.max(sz.y / 2 / t, sz.x / 2 / (t * Math.max(M.cam.aspect, 0.4))) * 1.22 + sz.z / 2;
    var dir = new THREE.Vector3(0, 0.45, -1).normalize();    // from the player's seat, a little above
    M.home = { target: c.clone(), pos: c.clone().addScaledVector(dir, dist) };
    M.ctl.minDistance = r * 0.8; M.ctl.maxDistance = dist * 2.5;
    M.cam.near = dist / 100; M.cam.far = dist * 10; M.cam.updateProjectionMatrix();
    resetView();
  }
  function resetView() {
    if (!M.home) return;
    M.touched = false;
    M.ctl.target.copy(M.home.target);
    M.cam.position.copy(M.home.pos);
    M.ctl.update();
    M.dirty = true;
  }
  function setSpin(on) {
    if (M.ctl) M.ctl.autoRotate = on;
    var b = $('ds3d-spin'); if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  /* ---- pointer: hover label and tap to explore ---- */
  function hookPointer(cv) {
    var THREE = window.THREE, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), down = null;
    var hit = function (e) {
      var R = cv.getBoundingClientRect();
      ndc.set(((e.clientX - R.left) / R.width) * 2 - 1, -((e.clientY - R.top) / R.height) * 2 + 1);
      ray.setFromCamera(ndc, M.cam);
      var h = ray.intersectObjects(M.pick, false)[0];
      return h ? h.object.userData.id : null;
    };
    var tip = $('ds3d-tip');
    cv.addEventListener('pointermove', function (e) {
      if (!M.ready || e.buttons || e.pointerType === 'touch') return;
      var id = hit(e);
      if (id !== M.hover) { M.hover = id; M.dirty = true; }
      cv.style.cursor = id ? 'pointer' : '';
      if (!id) { tip.style.display = 'none'; return; }
      tip.innerHTML = '<span class="n">' + NAMES[id][0] + '</span><span class="s">' + NAMES[id][1] + '</span>';
      var R = $('ds3d-stage').getBoundingClientRect();
      tip.style.left = Math.min(e.clientX - R.left + 14, R.width - 170) + 'px';
      tip.style.top = (e.clientY - R.top + 14) + 'px';
      tip.style.display = 'block';
    });
    cv.addEventListener('pointerleave', function () { M.hover = null; tip.style.display = 'none'; M.dirty = true; });
    cv.addEventListener('pointerdown', function (e) { down = [e.clientX, e.clientY]; });
    cv.addEventListener('pointerup', function (e) {
      if (!down || !M.ready) return;
      var moved = Math.hypot(e.clientX - down[0], e.clientY - down[1]); down = null;
      if (moved > 6) return;                              // that was a drag to orbit
      var id = hit(e);
      if (id) { tip.style.display = 'none'; selectGroup(GROUP_OF[id]); }
    });
    cv.addEventListener('dblclick', resetView);
  }

  /* ---- panel ---- */
  function selectGroup(g, keep) {
    if (!keep && M.group === g) g = null;                 // tapping the active control clears it
    M.group = g; M.t0 = performance.now(); M.dirty = true;
    var chips = document.querySelectorAll('.ds3d__chip');
    for (var i = 0; i < chips.length; i++) chips[i].setAttribute('aria-pressed', chips[i].getAttribute('data-group') === g ? 'true' : 'false');
    var T = $('ds3d-info-title'), P = $('ds3d-info-text');
    if (g) { T.textContent = GROUPS[g].title; P.textContent = GROUPS[g].text; }
    else { T.textContent = T.getAttribute('data-default'); P.textContent = P.getAttribute('data-default'); }
    if (!M.started) start();
  }
  function applyColourway(name) {
    var sw = document.querySelectorAll('.ds3d__swatch');
    for (var i = 0; i < sw.length; i++) sw[i].setAttribute('aria-checked', sw[i].getAttribute('data-colourway') === name ? 'true' : 'false');
    if (!M.root) { M.pendingColour = name; if (!M.started) start(); return; }
    var map = COLOURWAYS[name] || {}, seen = [];
    M.root.traverse(function (o) {
      if (!o.isMesh) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) {
        if (!m.color || seen.indexOf(m) >= 0) return;
        seen.push(m);
        var hex = map[m.name];
        if (hex !== undefined) m.color.setHex(hex).convertSRGBToLinear();
        else if (m.userData.orig) m.color.copy(m.userData.orig);
      });
    });
    M.dirty = true;
  }

  /* ---- render loop: only while the section is on screen ---- */
  var raf = 0;
  function loop() {
    if (raf || !M.ready || !M.visible || document.hidden) return;
    raf = requestAnimationFrame(function frame() {
      raf = 0;
      if (!M.visible || document.hidden) return;
      var s = demo((performance.now() - M.t0) / 1000);
      var dirty = M.dirty; M.dirty = false;
      if (M.rig.length && updateRig(s)) dirty = true;
      if (updateGlow(s)) dirty = true;
      if (M.ctl.update()) dirty = true;
      if (dirty) M.r.render(M.scene, M.cam);
      raf = requestAnimationFrame(frame);
    });
  }

  function init3d() {
    var stage = $('ds3d-stage');
    if (!stage) return;
    var T = $('ds3d-info-title'), P = $('ds3d-info-text');
    T.setAttribute('data-default', T.textContent); P.setAttribute('data-default', P.textContent);

    var chips = document.querySelectorAll('.ds3d__chip');
    for (var i = 0; i < chips.length; i++) chips[i].addEventListener('click', function () { selectGroup(this.getAttribute('data-group')); });
    var sw = document.querySelectorAll('.ds3d__swatch');
    for (var j = 0; j < sw.length; j++) sw[j].addEventListener('click', function () { applyColourway(this.getAttribute('data-colourway')); });
    $('ds3d-spin').addEventListener('click', function () { setSpin(!(M.ctl && M.ctl.autoRotate)); M.dirty = true; });
    $('ds3d-reset').addEventListener('click', function () { resetView(); });
    $('ds3d-load').addEventListener('click', start);
    document.addEventListener('visibilitychange', loop);

    // Visitors on "data saver" choose when to download the model.
    var saveData = navigator.connection && navigator.connection.saveData;
    if (saveData) { setStatus(''); $('ds3d-load').hidden = false; }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.target !== stage) return;
          M.visible = en.isIntersecting;
          if (M.visible) loop();
        });
      }).observe(stage);
      if (!saveData) {
        var pre = new IntersectionObserver(function (entries, obs) {
          if (entries.some(function (en) { return en.isIntersecting; })) { obs.disconnect(); start(); }
        }, { rootMargin: '600px 0px' });
        pre.observe(stage);
      }
    } else {
      M.visible = true;
      if (!saveData) start();
    }
  }

  function boot() { wireStreamLinks(); init3d(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', wireStreamLinks);
})();
