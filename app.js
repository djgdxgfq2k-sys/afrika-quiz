(() => {
  'use strict';

  const MAP = window.AFRICA_MAP_DATA;
  const COUNTRIES = window.AFRICA_COUNTRIES;
  const REGIONS = window.AFRICA_REGIONS;
  const CATS = window.AFRICA_CATEGORIES;
  const TOPO = window.AFRICA_TOPO;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MAP_W = 800;
  const MAP_H = 840;
  const TOL = MAP_W * 0.01;       // 0–1 % Fehlergrenze (8 px)
  const TRACE_TOL = MAP_W * 0.015; // 1,5 % Linienbreite beim Nachzeichnen (12 px)
  const STORAGE_KEY = 'afrika_trainer_v1';
  const ALL_CAT_IDS = CATS.map((c) => c.id);
  const TOPO_CAT_IDS = ALL_CAT_IDS.filter((c) => c !== 'laender' && c !== 'hauptstaedte');
  const CAT_BY_ID = Object.fromEntries(CATS.map((c) => [c.id, c]));
  const OPEN_OCEANS = new Set(['f:atlantik', 'f:indik']);

  // ==================== UNIFIED ITEM LIST ====================
  const ITEMS = [];
  for (const c of COUNTRIES) {
    ITEMS.push({
      id: 'c:' + c.iso, cat: 'laender', kind: 'country', iso: c.iso, country: c, region: c.region,
      name: c.name, accepted: [c.name, c.fullName], hint: c.hint,
      sub: `Hauptstadt: ${c.capital}`,
    });
  }
  for (const c of COUNTRIES) {
    const g = MAP.capitals[c.iso];
    ITEMS.push({
      id: 'cap:' + c.iso, cat: 'hauptstaedte', kind: 'capital', iso: c.iso, country: c, region: c.region,
      name: c.capital, accepted: [c.capital, ...(c.acceptedCapitals || [])],
      hint: `Hauptstadt von ${c.name}.${c.capitalNote ? ' ' + c.capitalNote + '.' : ''}`,
      sub: `Hauptstadt von ${c.name}`, note: c.capitalNote,
      geo: { kind: 'point', points: [[g.x, g.y]], label: g.label, anchor: g.anchor },
    });
  }
  for (const t of TOPO) {
    ITEMS.push({
      id: 'f:' + t.id, cat: t.cat, kind: 'feature', name: t.name,
      accepted: [t.name, ...(t.accepted || [])], hint: t.hint,
      sub: CAT_BY_ID[t.cat].label, geo: MAP.features[t.id],
    });
  }
  const ITEM_BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

  function requiredAction(item) {
    if (!item) return 'point';
    if (item.kind === 'country') return 'country';
    if (item.kind === 'capital' || item.geo.kind === 'point') return 'point';
    if (item.geo.kind === 'line') return 'trace';
    return 'circle';
  }

  // ==================== PERSISTENCE (NUR AUF DIESEM GERÄT) ====================
  function loadSaved() {
    const def = {
      learned: [],
      bestScores: {},
      soundOn: true,
      learnCats: ALL_CAT_IDS,
      testCats: ALL_CAT_IDS,
      onboardingDone: false,
      roundsCompleted: 0,
      accuracySum: 0,
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      const learned = (Array.isArray(p.learned) ? p.learned : []).map((x) => (/^\d{3}$/.test(x) ? 'c:' + x : x));
      const validCats = (arr) => {
        const a = Array.isArray(arr) ? arr.filter((c) => ALL_CAT_IDS.includes(c)) : [];
        return a.length ? a : ALL_CAT_IDS;
      };
      return {
        learned: learned.filter((id) => ITEM_BY_ID[id]),
        bestScores: p.bestScores && typeof p.bestScores === 'object' ? p.bestScores : {},
        soundOn: typeof p.soundOn === 'boolean' ? p.soundOn : true,
        learnCats: validCats(p.learnCats),
        testCats: validCats(p.testCats),
        onboardingDone: Boolean(p.onboardingDone),
        roundsCompleted: Number.isFinite(p.roundsCompleted) ? p.roundsCompleted : 0,
        accuracySum: Number.isFinite(p.accuracySum) ? p.accuracySum : 0,
      };
    } catch {
      return def;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        learned: [...state.learned],
        bestScores: state.bestScores,
        soundOn: state.soundOn,
        learnCats: [...state.learnCats],
        testCats: [...state.testCats],
        onboardingDone: state.onboardingDone,
        roundsCompleted: state.roundsCompleted,
        accuracySum: state.accuracySum,
      }));
    } catch { /* ignore */ }
  }

  // ==================== AUDIO ====================
  let audioCtx = null;
  function playTone(kind) {
    if (!state.soundOn) return;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      if (!audioCtx) audioCtx = new Ctor();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const tone = (type, f1, f2, start, dur, vol) => {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f1, now + start);
        if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + start + dur * 0.6);
        g.gain.setValueAtTime(vol, now + start);
        g.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(now + start); o.stop(now + start + dur + 0.01);
      };
      if (kind === 'ok') tone('sine', 523.25, 783.99, 0, 0.22, 0.11);
      else if (kind === 'wrong') tone('triangle', 210, 140, 0, 0.2, 0.12);
      else if (kind === 'win') [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone('sine', f, null, i * 0.09, 0.25, 0.09));
    } catch { /* ignore */ }
  }

  // ==================== STATE ====================
  const saved = loadSaved();
  const state = {
    stage: 'learn',
    soundOn: saved.soundOn,
    learned: new Set(saved.learned),
    bestScores: saved.bestScores,
    learnCats: new Set(saved.learnCats),
    testCats: new Set(saved.testCats),
    onboardingDone: saved.onboardingDone,
    roundsCompleted: saved.roundsCompleted,
    accuracySum: saved.accuracySum,

    learnTab: 'list',
    learnRegion: 'Alle',
    showNames: true,
    revealMode: false,
    selectedId: null,

    fcQueue: [],
    fcIndex: 0,
    fcRevealed: false,

    testMode: 'point', // point | name | capital
    testRegion: 'Alle',
    customTestIds: null, // null = nach Kategorien, Set = einzelne gewählte Begriffe
    cqStyle: 'mc',
    cqAwaitingNext: false,
    quiz: null,

    guideStep: 0,
    zoom: 1, tx: 0, ty: 0,
  };

  // ==================== DOM ====================
  const $ = (id) => document.getElementById(id);
  const dom = {};
  [
    'tab-learn', 'tab-test', 'learned-count', 'learned-total', 'btn-sound', 'btn-help', 'btn-progress-info',
    'map-banner', 'map-wrapper', 'africa-svg', 'map-viewport', 'layer-context', 'layer-feat-below',
    'layer-backdrop', 'layer-active', 'layer-feat-above', 'layer-labels', 'layer-draw', 'map-toast',
    'zoom-in', 'zoom-out', 'zoom-reset', 'btn-fullscreen', 'legend-learn', 'legend-test',
    'summary-overlay', 'summary-trophy', 'summary-title', 'summary-subtitle', 'summary-accuracy', 'summary-time',
    'summary-best', 'summary-breakdown', 'summary-mistakes-wrap', 'summary-mistakes-list', 'btn-retry-mistakes',
    'btn-retry-all', 'btn-back-learn', 'panel-learn', 'subtab-list', 'subtab-cards', 'learn-cats',
    'learn-filter-summary', 'learn-region-wrap', 'learn-regions', 'learn-toggles', 'toggle-names', 'toggle-reveal',
    'selected-card', 'learn-list-view', 'item-list', 'learn-cards-view', 'fc-counter', 'fc-shuffle',
    'flashcard-box', 'fc-badge', 'fc-front', 'fc-back', 'fc-reveal-btn', 'fc-name', 'fc-sub', 'fc-note',
    'fc-hint', 'fc-again-btn', 'fc-know-btn', 'fc-done', 'fc-restart', 'fc-go-test', 'btn-ready-test',
    'panel-test', 'test-mode-selector', 'test-cat-block', 'test-cats', 'test-settings-drawer',
    'test-filter-summary', 'test-region-wrap', 'test-regions', 'btn-restart-quiz', 'stat-progress',
    'stat-accuracy', 'stat-time', 'stat-streak', 'answer-box', 'cq-label', 'cq-style-mc', 'cq-style-type',
    'cq-prompt', 'cq-mc-wrap', 'cq-type-form', 'cq-type-input', 'cq-submit-btn', 'cq-skip-btn', 'cq-feedback',
    'map-quiz-helper', 'helper-action-text', 'btn-hint', 'btn-show-answer', 'helper-hint-text', 'solved-log',
    'guide-modal', 'guide-step-pill', 'guide-skip', 'guide-icon', 'guide-title', 'guide-body', 'guide-dots',
    'guide-prev', 'guide-next', 'progress-modal', 'progress-close', 'progress-ok', 'pm-learned', 'pm-rounds',
    'pm-avg', 'btn-reset-device', 'btn-custom-pick', 'picker-modal', 'picker-close', 'picker-select-all',
    'picker-select-none', 'picker-count', 'picker-list', 'picker-reset', 'picker-start',
  ].forEach((id) => { dom[id.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase())] = $(id); });

  // ==================== HELPERS ====================
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const formatTime = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  const normalize = (s) => String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`´.\-]/g, ' ').replace(/\s+/g, ' ').trim();
  const isAnswerMatch = (input, item) => {
    const n = normalize(input).replace(/\s+/g, '');
    if (!n) return false;
    return item.accepted.some((a) => normalize(a).replace(/\s+/g, '') === n);
  };
  const catLabel = (catId) => `${CAT_BY_ID[catId].icon} ${CAT_BY_ID[catId].label}`;

  function itemsFor(cats, region) {
    return ITEMS.filter((it) => {
      if (!cats.has(it.cat)) return false;
      if ((it.kind === 'country' || it.kind === 'capital') && region !== 'Alle' && it.region !== region) return false;
      return true;
    });
  }
  const usesRegion = (cats) => cats.has('laender') || cats.has('hauptstaedte');

  let toastTimer = null;
  function showToast(text, kind = 'info', duration = 2000) {
    clearTimeout(toastTimer);
    dom.mapToast.textContent = text;
    dom.mapToast.className = `map-toast toast-${kind}`;
    toastTimer = setTimeout(() => dom.mapToast.classList.add('hidden'), duration);
  }

  function updateMasteryUI() {
    dom.learnedCount.textContent = String(state.learned.size);
    dom.learnedTotal.textContent = String(ITEMS.length);
  }
  function updateSoundUI() { dom.btnSound.textContent = state.soundOn ? '🔊' : '🔇'; }

  // ==================== GEOMETRY & STRICT GRADING ====================
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  function distSeg(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    let t = len2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  }

  function pointInPoly(p, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  function polyDist(p, poly, closed) {
    let m = Infinity;
    const n = poly.length;
    for (let i = 0; i < n - (closed ? 0 : 1); i++) m = Math.min(m, distSeg(p, poly[i], poly[(i + 1) % n]));
    return m;
  }

  function polylineLength(pts) {
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += dist(pts[i - 1], pts[i]);
    return total;
  }

  function resamplePolyline(pts, step) {
    if (!pts.length) return [];
    const out = [pts[0]];
    let carry = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const segLen = dist(a, b);
      if (segLen < 0.001) continue;
      let d = step - carry;
      while (d <= segLen) {
        const t = d / segLen;
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        d += step;
      }
      carry = segLen - (d - step);
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  function samplePolygonInterior(polys, gridN = 18, clipToMap = true) {
    const all = polys.flat();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of all) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    if (clipToMap) {
      minX = Math.max(0, minX); maxX = Math.min(MAP_W, maxX);
      minY = Math.max(0, minY); maxY = Math.min(MAP_H, maxY);
    }
    const w = Math.max(1, maxX - minX);
    const h = Math.max(1, maxY - minY);
    const pts = [];
    for (let ix = 0; ix < gridN; ix++) {
      const x = minX + ((ix + 0.5) / gridN) * w;
      for (let iy = 0; iy < gridN; iy++) {
        const y = minY + ((iy + 0.5) / gridN) * h;
        if (polys.some((poly) => pointInPoly([x, y], poly))) pts.push([x, y]);
      }
    }
    if (!pts.length) pts.push([(minX + maxX) / 2, (minY + maxY) / 2]);
    return { pts, w, h };
  }

  const pathByIso = {};
  function insideCountry(iso, p) {
    const path = pathByIso[iso];
    if (!path) return false;
    try {
      if (typeof path.isPointInFill === 'function') {
        const svgPt = typeof DOMPoint === 'function' ? new DOMPoint(p[0], p[1]) : Object.assign(dom.africaSvg.createSVGPoint(), { x: p[0], y: p[1] });
        return path.isPointInFill(svgPt);
      }
    } catch { /* fallthrough */ }
    const g = MAP.active[iso];
    return dist(p, [g.labelX, g.labelY]) < 25;
  }
  function countryAt(p) {
    for (const c of COUNTRIES) if (insideCountry(c.iso, p)) return c;
    return null;
  }

  function itemDistance(item, p) {
    if (item.kind === 'country') return insideCountry(item.iso, p) ? 0 : Infinity;
    const g = item.geo;
    if (g.kind === 'point') return Math.min(...g.points.map((q) => dist(p, q)));
    if (g.kind === 'line') return Math.min(...g.lines.map((l) => polyDist(p, l, false)));
    if (g.kind === 'area') {
      if (g.polys.some((poly) => pointInPoly(p, poly))) return 0;
      return Math.min(...g.polys.map((poly) => polyDist(p, poly, true)));
    }
    return Infinity;
  }

  function itemMaxDim(item) {
    if (item.kind === 'country') {
      try { const b = pathByIso[item.iso].getBBox(); return Math.max(b.width, b.height); } catch { return 60; }
    }
    const g = item.geo;
    if (g.kind === 'point') return 0;
    const pts = g.kind === 'line' ? g.lines.flat() : g.polys.flat();
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  }

  function itemLabelPos(item) {
    if (item.kind === 'country') { const g = MAP.active[item.iso]; return { x: g.labelX, y: g.labelY, anchor: 'middle' }; }
    return { x: item.geo.label[0], y: item.geo.label[1], anchor: item.geo.anchor || 'middle' };
  }

  // Evaluate tracing a river or mountain ridge (almost 100% of the path!)
  function gradeTrace(item, drawnPts) {
    const lines = item.geo.lines;
    const userSamples = resamplePolyline(drawnPts, 6);
    if (userSamples.length < 4 || polylineLength(drawnPts) < 20) {
      return { ok: false, reason: 'too-short', coverage: 0, precision: 0 };
    }

    // Build candidate routes (for Nil: White+Main, Blue+Main, or All branches)
    const routes = [];
    if (item.id === 'f:nil' && lines.length === 3) {
      routes.push([...resamplePolyline(lines[0], 8), ...resamplePolyline(lines[2], 8)]);
      routes.push([...resamplePolyline(lines[1], 8), ...resamplePolyline(lines[2], 8)]);
    } else {
      routes.push(lines.flatMap((l) => resamplePolyline(l, 8)));
    }

    // Precision: how much of user's stroke stays within TRACE_TOL of the river/line
    let nearTarget = 0;
    for (const up of userSamples) {
      const d = Math.min(...lines.map((l) => polyDist(up, l, false)));
      if (d <= TRACE_TOL) nearTarget += 1;
    }
    const precision = nearTarget / userSamples.length;

    // Coverage: best route coverage within TRACE_TOL of user's stroke
    let bestCoverage = 0;
    for (const route of routes) {
      let covered = 0;
      for (const tp of route) {
        if (polyDist(tp, drawnPts, false) <= TRACE_TOL) covered += 1;
      }
      bestCoverage = Math.max(bestCoverage, covered / route.length);
    }

    const ok = bestCoverage >= 0.85 && precision >= 0.80;
    return {
      ok,
      coverage: bestCoverage,
      precision,
      score: Math.round(Math.min(bestCoverage, precision) * 100),
      reason: bestCoverage < 0.85 ? 'coverage' : 'precision',
    };
  }

  // Evaluate circling an area (Sahara, lakes, basins, seas — almost 100%!)
  function gradeAreaCircle(item, drawnPts) {
    const xs = drawnPts.map((p) => p[0]), ys = drawnPts.map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs);
    const h = Math.max(...ys) - Math.min(...ys);
    const lassoDim = Math.max(w, h);
    if (lassoDim < 18) return { ok: false, reason: 'too-small', coverage: 0, precision: 0 };

    const targetPolys = item.geo.polys;
    const lassoSample = samplePolygonInterior([drawnPts], 16, false);

    // Open edge oceans (Atlantik / Indik): circle must be reasonably sized and >=85% inside the ocean
    if (OPEN_OCEANS.has(item.id)) {
      if (lassoDim < 48) return { ok: false, reason: 'too-small', coverage: 0, precision: 0 };
      let insideOcean = 0;
      for (const p of lassoSample.pts) {
        if (targetPolys.some((poly) => pointInPoly(p, poly))) insideOcean += 1;
      }
      const prec = insideOcean / lassoSample.pts.length;
      return { ok: prec >= 0.85, coverage: prec, precision: prec, score: Math.round(prec * 100), reason: 'precision' };
    }

    const targetSample = samplePolygonInterior(targetPolys, 18, true);
    const targetDim = Math.max(targetSample.w, targetSample.h);
    const edgeTol = Math.min(12, Math.max(8, targetDim * 0.12));

    // Coverage (recall): % of target area inside user's circle (or within slight edge cushion)
    let covered = 0;
    for (const tp of targetSample.pts) {
      if (pointInPoly(tp, drawnPts) || polyDist(tp, drawnPts, true) <= edgeTol) covered += 1;
    }
    const coverage = covered / targetSample.pts.length;

    // Precision: % of user's circle inside target area (or within edge cushion)
    let accurate = 0;
    for (const lp of lassoSample.pts) {
      if (
        targetPolys.some((poly) => pointInPoly(lp, poly)) ||
        Math.min(...targetPolys.map((poly) => polyDist(lp, poly, true))) <= edgeTol
      ) {
        accurate += 1;
      }
    }
    const precision = accurate / lassoSample.pts.length;

    const minCov = targetDim < 75 ? 0.80 : 0.82;
    const minPrec = targetDim < 75 ? 0.65 : 0.78;
    const ok = coverage >= minCov && precision >= minPrec;
    return {
      ok,
      coverage,
      precision,
      minCov,
      minPrec,
      score: Math.round(((coverage + precision) / 2) * 100),
      reason: coverage < minCov ? 'coverage' : 'precision',
    };
  }

  // ==================== MAP INIT ====================
  function el(tag, attrs, parent) {
    const e = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  }

  function initMap() {
    dom.africaSvg.setAttribute('viewBox', MAP.viewBox);
    for (const d of MAP.context || []) el('path', { d, class: 'country-context' }, dom.layerContext);
    for (const b of MAP.backdrop) el('path', { d: b.d, class: 'country-backdrop' }, dom.layerBackdrop);
    for (const c of COUNTRIES) {
      const g = MAP.active[c.iso];
      if (!g) continue;
      pathByIso[c.iso] = el('path', { d: g.d, class: 'country-active', 'data-iso': c.iso }, dom.layerActive);
    }
  }

  function drawItemShape(item, extraClass) {
    const g = el('g', { class: `feat-group ${extraClass || ''}`.trim() });
    if (item.kind === 'capital') {
      const [x, y] = item.geo.points[0];
      el('circle', { cx: x, cy: y, r: 3.6, class: 'cap-dot' }, g);
      return g;
    }
    const geo = item.geo;
    const cat = item.cat;
    if (geo.kind === 'area') el('path', { d: geo.d, class: `feat-area feat-${cat}` }, g);
    else if (geo.kind === 'line') el('path', { d: geo.d, class: `feat-line feat-${cat}` }, g);
    else if (geo.kind === 'point') {
      for (const [x, y] of geo.points) {
        if (geo.mountain) {
          el('polygon', { points: `${x},${y - 7} ${x - 7},${y + 5} ${x + 7},${y + 5}`, class: 'feat-mount' }, g);
        } else {
          el('circle', { cx: x, cy: y, r: geo.ring ? 2.6 : 4, class: `feat-point feat-${cat}` }, g);
        }
        if (geo.ring) el('circle', { cx: x, cy: y, r: geo.ring, class: 'feat-ring' }, g);
      }
    }
    return g;
  }

  // ==================== ZOOM / PAN (INCL. 2-FINGER PINCH ON iPAD & iPHONE) ====================
  function applyTransform() {
    dom.mapViewport.setAttribute('transform', `translate(${state.tx.toFixed(1)},${state.ty.toFixed(1)}) scale(${state.zoom.toFixed(3)})`);
  }
  function clampPan() {
    state.tx = Math.min(0, Math.max(MAP_W * (1 - state.zoom), state.tx));
    state.ty = Math.min(0, Math.max(MAP_H * (1 - state.zoom), state.ty));
  }
  function zoomAt(vx, vy, factor) {
    const z2 = Math.max(1, Math.min(8, state.zoom * factor));
    const px = (vx - state.tx) / state.zoom, py = (vy - state.ty) / state.zoom;
    state.zoom = z2;
    state.tx = vx - px * z2;
    state.ty = vy - py * z2;
    clampPan();
    applyTransform();
  }
  function resetZoom() { state.zoom = 1; state.tx = 0; state.ty = 0; applyTransform(); }

  function clientXYToView(cx, cy) {
    const pt = new DOMPoint(cx, cy).matrixTransform(dom.africaSvg.getScreenCTM().inverse());
    return [pt.x, pt.y];
  }
  function clientXYToMap(cx, cy) {
    const pt = new DOMPoint(cx, cy).matrixTransform(dom.mapViewport.getScreenCTM().inverse());
    return [pt.x, pt.y];
  }

  // ==================== POINTER & MULTI-TOUCH INTERACTION ====================
  const drawingAllowed = () => state.stage === 'test' && state.testMode === 'point' && state.quiz && !state.quiz.finished;

  function initPointer() {
    const pointers = new Map(); // pointerId -> { x, y }
    let down = null;
    let strokeEl = null;
    let pinch = null;
    let ignoreUntilAllUp = false;

    // Prevent iOS Safari native page pinch-zoom on the map area
    const preventGesture = (e) => e.preventDefault();
    dom.mapWrapper.addEventListener('gesturestart', preventGesture, { passive: false });
    dom.mapWrapper.addEventListener('gesturechange', preventGesture, { passive: false });

    function startPinch() {
      // Cancel any active 1-finger stroke immediately
      if (down) {
        down = null;
        strokeEl = null;
        dom.layerDraw.innerHTML = '';
      }
      const [p1, p2] = [...pointers.values()];
      const d0 = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const midView = clientXYToView((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
      const mapAnchor = [(midView[0] - state.tx) / state.zoom, (midView[1] - state.ty) / state.zoom];
      pinch = { d0, startZoom: state.zoom, mapAnchor };
      ignoreUntilAllUp = true;
    }

    dom.mapWrapper.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest('button, .summary-overlay, .zoom-controls')) return;
      e.preventDefault();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { dom.mapWrapper.setPointerCapture(e.pointerId); } catch { /* ignore */ }

      if (pointers.size === 2) {
        startPinch();
        return;
      }
      if (pointers.size > 2 || ignoreUntilAllUp) return;

      const curItem = state.quiz && state.quiz.currentId ? ITEM_BY_ID[state.quiz.currentId] : null;
      const isTrace = drawingAllowed() && requiredAction(curItem) === 'trace';
      down = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        moved: false,
        mode: null,
        isTrace,
        pts: [clientXYToMap(e.clientX, e.clientY)],
        tx: state.tx,
        ty: state.ty,
        view: clientXYToView(e.clientX, e.clientY),
      };
    });

    dom.mapWrapper.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pinch && pointers.size >= 2) {
        const [p1, p2] = [...pointers.values()];
        const d1 = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
        const midView = clientXYToView((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
        const newZoom = Math.max(1, Math.min(8, pinch.startZoom * (d1 / pinch.d0)));
        state.zoom = newZoom;
        state.tx = midView[0] - pinch.mapAnchor[0] * newZoom;
        state.ty = midView[1] - pinch.mapAnchor[1] * newZoom;
        clampPan();
        applyTransform();
        return;
      }

      if (!down || down.id !== e.pointerId) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (!down.moved && moved > 9) {
        down.moved = true;
        down.mode = drawingAllowed() ? 'draw' : (state.zoom > 1 ? 'pan' : 'none');
        if (down.mode === 'draw') {
          dom.layerDraw.innerHTML = '';
          strokeEl = el('path', { class: down.isTrace ? 'trace-path' : 'lasso-path' }, dom.layerDraw);
        }
      }
      if (down.mode === 'draw') {
        const mapPt = clientXYToMap(e.clientX, e.clientY);
        const prev = down.pts[down.pts.length - 1];
        if (!prev || dist(prev, mapPt) >= 2.5) {
          down.pts.push(mapPt);
          const pathStr = 'M' + down.pts.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join('L') + (down.isTrace ? '' : 'Z');
          strokeEl.setAttribute('d', pathStr);
        }
      } else if (down.mode === 'pan') {
        const v = clientXYToView(e.clientX, e.clientY);
        state.tx = down.tx + (v[0] - down.view[0]);
        state.ty = down.ty + (v[1] - down.view[1]);
        down.view = v; down.tx = state.tx; down.ty = state.ty;
        clampPan();
        applyTransform();
      }
    });

    const release = (e, cancelled) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0 && ignoreUntilAllUp) {
        ignoreUntilAllUp = false;
        down = null;
        strokeEl = null;
        return;
      }
      if (!down || down.id !== e.pointerId) return;
      const d = down;
      const elRef = strokeEl;
      down = null;
      strokeEl = null;
      if (cancelled || ignoreUntilAllUp) {
        dom.layerDraw.innerHTML = '';
        return;
      }
      if (!d.moved) onMapClick(d.pts[0]);
      else if (d.mode === 'draw') {
        if (d.pts.length < 4) onMapClick(d.pts[0]);
        else onDrawComplete(d.pts, elRef);
      }
    };

    dom.mapWrapper.addEventListener('pointerup', (e) => release(e, false));
    dom.mapWrapper.addEventListener('pointercancel', (e) => release(e, true));

    dom.mapWrapper.addEventListener('wheel', (e) => {
      e.preventDefault();
      const [vx, vy] = clientXYToView(e.clientX, e.clientY);
      zoomAt(vx, vy, e.deltaY < 0 ? 1.18 : 1 / 1.18);
    }, { passive: false });

    dom.zoomIn.addEventListener('click', () => zoomAt(MAP_W / 2, MAP_H / 2, 1.35));
    dom.zoomOut.addEventListener('click', () => zoomAt(MAP_W / 2, MAP_H / 2, 1 / 1.35));
    dom.zoomReset.addEventListener('click', resetZoom);
  }

  function drawMarker(p, ok, ringTarget) {
    dom.layerDraw.innerHTML = '';
    const g = el('g', { class: 'fade-out' }, dom.layerDraw);
    if (ringTarget) el('circle', { cx: p[0], cy: p[1], r: TOL, class: 'tol-ring' }, g);
    el('circle', { cx: p[0], cy: p[1], r: 5 / state.zoom + 1.5, class: `click-marker ${ok ? 'ok' : 'bad'}` }, g);
  }

  // ==================== RENDERING ====================
  function learnItems() { return itemsFor(state.learnCats, state.learnRegion); }

  function renderMap() {
    renderCountryStyles();
    renderFeatures();
    renderLabels();
    dom.mapWrapper.classList.toggle('mode-point', drawingAllowed());
  }

  function renderCountryStyles() {
    const q = state.quiz;
    for (const c of COUNTRIES) {
      const path = pathByIso[c.iso];
      if (!path) continue;
      const cls = ['country-active'];
      const cid = 'c:' + c.iso;
      if (state.stage === 'learn') {
        const show = state.learnCats.has('laender');
        const inRegion = state.learnRegion === 'Alle' || c.region === state.learnRegion;
        if (!show) cls.push('neutral');
        if (!inRegion) cls.push('dimmed');
        if (state.learnTab === 'cards') {
          if (state.fcQueue[state.fcIndex] === cid) cls.push('flashcard-target');
        } else if (state.selectedId === cid) cls.push('selected');
      } else if (q) {
        const inPool = q.poolSet.has(cid) || (state.testMode === 'capital' && q.poolSet.has('cap:' + c.iso));
        if (!inPool) cls.push('neutral');
        const solvedKey = state.testMode === 'capital' ? 'cap:' + c.iso : cid;
        const grade = q.solved[solvedKey];
        const current = q.currentId === solvedKey;
        if (grade) cls.push(`solved-${grade}`);
        else if (current && (state.testMode === 'name' || state.testMode === 'capital')) cls.push('flashcard-target');
        else if (current && q.hintPulsing) cls.push('pulse-hint');
      }
      path.setAttribute('class', cls.join(' '));
    }
  }

  function renderFeatures() {
    dom.layerFeatBelow.innerHTML = '';
    dom.layerFeatAbove.innerHTML = '';
    const list = [];
    const q = state.quiz;

    if (state.stage === 'learn') {
      const target = state.learnTab === 'cards' ? state.fcQueue[state.fcIndex] : null;
      for (const it of learnItems()) {
        if (it.kind === 'country') continue;
        let cls = '';
        if (target === it.id) cls = 'feat-target';
        else if (state.learnTab === 'list' && state.selectedId === it.id) cls = 'feat-selected';
        list.push([it, cls]);
      }
      if (target && ITEM_BY_ID[target] && ITEM_BY_ID[target].kind !== 'country' && !list.some(([i]) => i.id === target)) {
        list.push([ITEM_BY_ID[target], 'feat-target']);
      }
    } else if (q) {
      for (const id of q.pool) {
        const it = ITEM_BY_ID[id];
        if (it.kind === 'country' || state.testMode === 'capital') continue;
        if (q.solved[id]) list.push([it, '']);
        else if (id === q.currentId) {
          if (state.testMode === 'name') list.push([it, 'feat-target']);
          else if (q.hintPulsing) list.push([it, 'feat-reveal']);
        }
      }
    }

    list.sort((a, b) => itemMaxDim(b[0]) - itemMaxDim(a[0]));
    for (const [it, cls] of list) {
      const parent = it.cat === 'meere' && it.geo && it.geo.kind === 'area' ? dom.layerFeatBelow : dom.layerFeatAbove;
      parent.appendChild(drawItemShape(it, cls));
    }
  }

  function renderLabels() {
    dom.layerLabels.innerHTML = '';
    const frag = document.createDocumentFragment();
    const add = (item, cls) => {
      const pos = itemLabelPos(item);
      const t = el('text', { x: pos.x, y: pos.y, 'text-anchor': pos.anchor });
      if (item.kind === 'country') t.setAttribute('class', `map-label-name ${cls || ''}`);
      else t.setAttribute('class', `map-label-feat lbl-${item.cat} ${cls || ''}`);
      t.textContent = item.name;
      frag.appendChild(t);
    };

    if (state.stage === 'learn') {
      if (state.learnTab === 'list') {
        if (state.revealMode) {
          if (state.selectedId) add(ITEM_BY_ID[state.selectedId]);
        } else if (state.showNames) {
          for (const it of learnItems()) add(it);
        }
      } else if (state.fcRevealed && state.fcQueue[state.fcIndex]) {
        add(ITEM_BY_ID[state.fcQueue[state.fcIndex]]);
      }
    } else if (state.quiz) {
      const q = state.quiz;
      for (const [id, grade] of Object.entries(q.solved)) {
        const it = ITEM_BY_ID[id];
        if (state.testMode === 'capital') add(ITEM_BY_ID['c:' + it.iso]);
        else add(it, it.kind === 'country' ? '' : `lbl-g${grade}`);
      }
    }
    dom.layerLabels.appendChild(frag);
  }

  // ==================== CHIPS & PILLS ====================
  function renderCatChips(container, set, onChange) {
    container.innerHTML = '';
    for (const c of CATS) {
      const count = ITEMS.filter((i) => i.cat === c.id).length;
      const on = set.has(c.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `cat-chip${on ? ' on' : ''}`;
      b.title = c.label;
      b.innerHTML = `<span class="chip-check">${on ? '✓' : ''}</span>${c.icon} ${esc(c.short || c.label)} <span style="opacity:.6">(${count})</span>`;
      b.addEventListener('click', () => {
        if (on && set.size === 1) { showToast('Mindestens eine Kategorie bleibt an', 'info', 1500); return; }
        if (on) set.delete(c.id); else set.add(c.id);
        saveState();
        onChange();
      });
      container.appendChild(b);
    }
  }

  function renderRegionPills(container, active, onSelect) {
    container.innerHTML = '';
    for (const r of REGIONS) {
      const n = r.id === 'Alle' ? COUNTRIES.length : COUNTRIES.filter((c) => c.region === r.id).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `region-pill${active === r.id ? ' active' : ''}`;
      b.textContent = `${r.label} (${n})`;
      b.addEventListener('click', () => onSelect(r.id));
      container.appendChild(b);
    }
  }

  function updateFilterSummaries() {
    const lCount = learnItems().length;
    dom.learnFilterSummary.textContent = `${state.learnCats.size} Kat. · ${lCount} Begriffe`;
    const modeNames = { point: 'Auf Karte zeigen', name: 'Benennen', capital: 'Hauptstädte' };
    const tCount = buildPool().length;
    const customSuffix = state.customTestIds ? ' (Eigene Auswahl)' : '';
    dom.testFilterSummary.textContent = `${modeNames[state.testMode]} · ${tCount}${customSuffix}`;
    if (dom.btnCustomPick) {
      dom.btnCustomPick.textContent = state.customTestIds
        ? `☑️ Eigene Auswahl (${state.customTestIds.size} Begriffe)`
        : '☑️ Einzelne Begriffe auswählen';
    }
  }

  // ==================== STAGE ====================
  function setStage(stage) {
    state.stage = stage;
    dom.tabLearn.classList.toggle('active', stage === 'learn');
    dom.tabTest.classList.toggle('active', stage === 'test');
    dom.panelLearn.classList.toggle('hidden', stage !== 'learn');
    dom.panelTest.classList.toggle('hidden', stage !== 'test');
    dom.legendLearn.classList.toggle('hidden', stage !== 'learn');
    dom.legendTest.classList.toggle('hidden', stage !== 'test');
    dom.summaryOverlay.classList.add('hidden');
    dom.layerDraw.innerHTML = '';
    if (stage === 'learn') {
      stopTimer();
      state.quiz = null;
      renderLearnUI();
    } else {
      startQuiz();
    }
  }

  // ==================== LEARN ====================
  function renderLearnBanner() {
    if (state.learnTab === 'cards') {
      const id = state.fcQueue[state.fcIndex];
      if (!id) { dom.mapBanner.innerHTML = '<div class="banner-prompt"><span class="banner-target">Alle Lernkarten geschafft! 🎉</span></div>'; return; }
      const it = ITEM_BY_ID[id];
      dom.mapBanner.innerHTML = `<div class="banner-prompt"><span class="banner-label">Lernkarten:</span>
        <span class="banner-target">${state.fcRevealed ? esc(it.name) : 'Was ist gelb markiert?'}</span></div>
        <span class="banner-sub">${catLabel(it.cat)} · noch ${state.fcQueue.length - state.fcIndex}</span>`;
      return;
    }
    dom.mapBanner.innerHTML = state.revealMode
      ? `<div class="banner-prompt"><span class="banner-label">Aufdecken:</span><span class="banner-target">Tippe etwas auf der Karte an</span></div>
         <span class="banner-sub">Erst überlegen, dann tippen</span>`
      : `<div class="banner-prompt"><span class="banner-label">Lernen:</span><span class="banner-target">Tippe auf Karte oder Liste</span></div>
         <span class="banner-sub">2 Finger zum Zoomen</span>`;
  }

  function toggleLearned(id) {
    if (state.learned.has(id)) state.learned.delete(id);
    else { state.learned.add(id); playTone('ok'); }
    saveState();
    updateMasteryUI();
  }

  function renderSelectedCard() {
    const it = state.selectedId && ITEM_BY_ID[state.selectedId];
    if (state.learnTab !== 'list' || !it) { dom.selectedCard.classList.add('hidden'); return; }
    const learned = state.learned.has(it.id);
    dom.selectedCard.classList.remove('hidden');
    dom.selectedCard.innerHTML = `
      <div class="info-card-top">
        <div>
          <div class="info-card-name">${esc(it.name)}</div>
          <div class="info-card-cap">${esc(it.sub)}</div>
          ${it.kind === 'country' && it.country.capitalNote ? `<div class="info-card-note">${esc(it.country.capitalNote)}</div>` : ''}
          <span class="cat-tag">${catLabel(it.cat)}</span>
        </div>
        <button id="card-learned-btn" class="learned-toggle${learned ? ' is-learned' : ''}" type="button">${learned ? '✓ Gelernt' : 'Als gelernt'}</button>
      </div>
      <p class="info-card-hint">💡 ${esc(it.hint)}</p>`;
    $('card-learned-btn').addEventListener('click', () => { toggleLearned(it.id); renderSelectedCard(); renderItemList(); });
  }

  function selectItem(id) {
    state.selectedId = id;
    renderSelectedCard();
    renderItemList();
    renderMap();
    if (id && state.revealMode) {
      const it = ITEM_BY_ID[id];
      showToast(it.kind === 'country' ? `${it.name} — Hauptstadt: ${it.country.capital}` : it.name, 'info', 2200);
    }
  }

  function renderItemList() {
    dom.itemList.innerHTML = '';
    const items = learnItems();
    if (!items.length) { dom.itemList.innerHTML = '<div class="empty-note">Keine Begriffe in dieser Auswahl.</div>'; return; }
    for (const c of CATS) {
      const group = items.filter((i) => i.cat === c.id);
      if (!group.length) continue;
      const wrap = document.createElement('div');
      wrap.className = 'item-group';
      const learnedN = group.filter((i) => state.learned.has(i.id)).length;
      wrap.innerHTML = `<div class="item-group-title"><span>${c.icon} ${esc(c.label)}</span><span>${learnedN}/${group.length} ✓</span></div>`;
      const ul = document.createElement('ul');
      for (const it of group) {
        const li = document.createElement('li');
        li.className = `country-row${state.selectedId === it.id ? ' selected' : ''}`;
        const sub = it.kind === 'country' ? `${it.country.capital} · ${it.region}` : it.kind === 'capital' ? `Hauptstadt von ${it.country.name}` : '';
        li.innerHTML = `<div class="country-row-main"><span class="country-row-name">${esc(it.name)}</span>${sub ? `<span class="country-row-sub">${esc(sub)}</span>` : ''}</div>`;
        const btn = document.createElement('button');
        btn.type = 'button';
        const learned = state.learned.has(it.id);
        btn.className = `learned-toggle${learned ? ' is-learned' : ''}`;
        btn.textContent = learned ? '✓ Gelernt' : 'Lernen';
        btn.addEventListener('click', (e) => { e.stopPropagation(); toggleLearned(it.id); renderItemList(); renderSelectedCard(); });
        li.addEventListener('click', () => selectItem(state.selectedId === it.id ? null : it.id));
        li.appendChild(btn);
        ul.appendChild(li);
      }
      wrap.appendChild(ul);
      dom.itemList.appendChild(wrap);
    }
  }

  function initFlashcards() {
    state.fcQueue = shuffle(learnItems().map((i) => i.id));
    state.fcIndex = 0;
    state.fcRevealed = false;
    renderFlashcardUI();
  }

  function renderFlashcardUI() {
    const has = state.fcIndex < state.fcQueue.length;
    dom.flashcardBox.classList.toggle('hidden', !has);
    dom.fcDone.classList.toggle('hidden', has);
    if (has) {
      const it = ITEM_BY_ID[state.fcQueue[state.fcIndex]];
      dom.fcCounter.textContent = `Karte ${state.fcIndex + 1} / ${state.fcQueue.length}`;
      dom.fcBadge.textContent = it.kind === 'country' ? 'Welches Land ist markiert?' : it.kind === 'capital' ? 'Welche Hauptstadt?' : catLabel(it.cat);
      dom.fcFront.classList.toggle('hidden', state.fcRevealed);
      dom.fcBack.classList.toggle('hidden', !state.fcRevealed);
      if (state.fcRevealed) {
        dom.fcName.textContent = it.name;
        dom.fcSub.textContent = it.sub;
        const note = it.kind === 'country' ? it.country.capitalNote : it.note;
        dom.fcNote.textContent = note || '';
        dom.fcNote.classList.toggle('hidden', !note);
        dom.fcHint.textContent = `💡 ${it.hint}`;
      }
    } else dom.fcCounter.textContent = 'Alle Karten erledigt!';
    renderLearnBanner();
    renderMap();
  }

  function renderLearnUI() {
    dom.subtabList.classList.toggle('active', state.learnTab === 'list');
    dom.subtabCards.classList.toggle('active', state.learnTab === 'cards');
    dom.learnListView.classList.toggle('hidden', state.learnTab !== 'list');
    dom.learnCardsView.classList.toggle('hidden', state.learnTab !== 'cards');
    dom.learnToggles.classList.toggle('hidden', state.learnTab !== 'list');

    const onFilterChange = () => {
      if (state.selectedId && !learnItems().some((i) => i.id === state.selectedId)) state.selectedId = null;
      if (state.learnTab === 'cards') initFlashcards();
      renderLearnUI();
    };
    renderCatChips(dom.learnCats, state.learnCats, onFilterChange);
    dom.learnRegionWrap.classList.toggle('hidden', !usesRegion(state.learnCats));
    renderRegionPills(dom.learnRegions, state.learnRegion, (r) => { state.learnRegion = r; onFilterChange(); });
    updateFilterSummaries();

    if (state.learnTab === 'list') {
      renderSelectedCard();
      renderItemList();
      renderLearnBanner();
      renderMap();
    } else {
      dom.selectedCard.classList.add('hidden');
      if (!state.fcQueue.length) initFlashcards();
      else renderFlashcardUI();
    }
  }

  function learnClick(p) {
    if (state.learnTab !== 'list') return;
    const items = learnItems();
    const labelsShown = state.showNames && !state.revealMode;
    if (labelsShown) {
      let best = null, bd = 16;
      for (const it of items) {
        const pos = itemLabelPos(it);
        const d = dist(p, [pos.x, pos.y]);
        if (d < bd) { bd = d; best = it; }
      }
      if (best) return selectItem(best.id);
    }
    let best = null, bd = 14 / state.zoom + 4;
    for (const it of items) {
      if (it.kind === 'country' || it.geo.kind === 'area') continue;
      const d = itemDistance(it, p);
      if (d < bd) { bd = d; best = it; }
    }
    if (best) return selectItem(best.id);
    const areas = items.filter((it) => it.kind !== 'country' && it.geo.kind === 'area' && itemDistance(it, p) === 0)
      .sort((a, b) => itemMaxDim(a) - itemMaxDim(b));
    if (areas.length && itemMaxDim(areas[0]) < 90) return selectItem(areas[0].id);
    if (state.learnCats.has('laender')) {
      const c = countryAt(p);
      if (c && items.some((i) => i.id === 'c:' + c.iso)) return selectItem('c:' + c.iso);
    }
    if (areas.length) return selectItem(areas[0].id);
    selectItem(null);
  }

  // ==================== TEST ====================
  let timer = null;
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
  function startTimer() {
    stopTimer();
    timer = setInterval(() => {
      const q = state.quiz;
      if (!q || q.finished) return;
      q.elapsedSec = Math.floor((Date.now() - q.startedAt) / 1000);
      dom.statTime.textContent = formatTime(q.elapsedSec);
    }, 500);
  }

  function buildPool() {
    if (state.testMode === 'capital') {
      return COUNTRIES.filter((c) => state.testRegion === 'Alle' || c.region === state.testRegion).map((c) => 'cap:' + c.iso);
    }
    if (state.customTestIds && state.customTestIds.size > 0) {
      return [...state.customTestIds].filter((id) => ITEM_BY_ID[id]);
    }
    return itemsFor(state.testCats, state.testRegion).map((i) => i.id);
  }

  function startQuiz(customIds) {
    const pool = customIds || buildPool();
    const queue = shuffle(pool);
    state.quiz = {
      pool, poolSet: new Set(pool), queue, currentIndex: 0, currentId: queue[0] || null,
      attempts: 0, hintPulsing: false, usedReveal: false, solved: {}, history: [],
      totalAttempts: 0, totalCorrect: 0, streak: 0, startedAt: Date.now(), elapsedSec: 0,
      finished: false, isRetry: Boolean(customIds),
    };
    state.cqAwaitingNext = false;
    dom.summaryOverlay.classList.add('hidden');
    dom.helperHintText.classList.add('hidden');
    dom.cqFeedback.classList.add('hidden');
    dom.layerDraw.innerHTML = '';
    resetZoom();
    renderTestControls();
    renderQuiz();
    startTimer();
  }

  function renderTestControls() {
    dom.testModeSelector.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.testmode === state.testMode));
    const isCap = state.testMode === 'capital';
    dom.testCatBlock.classList.toggle('hidden', isCap);
    renderCatChips(dom.testCats, state.testCats, () => { state.customTestIds = null; startQuiz(); });
    dom.testRegionWrap.classList.toggle('hidden', !(isCap || usesRegion(state.testCats)));
    renderRegionPills(dom.testRegions, state.testRegion, (r) => { state.customTestIds = null; state.testRegion = r; startQuiz(); });
    const answer = state.testMode !== 'point';
    dom.answerBox.classList.toggle('hidden', !answer);
    dom.mapQuizHelper.classList.toggle('hidden', answer);
    dom.cqStyleMc.classList.toggle('active', state.cqStyle === 'mc');
    dom.cqStyleType.classList.toggle('active', state.cqStyle === 'type');
    dom.cqMcWrap.classList.toggle('hidden', state.cqStyle !== 'mc');
    dom.cqTypeForm.classList.toggle('hidden', state.cqStyle !== 'type');
    updateFilterSummaries();
  }

  function renderTestBanner() {
    const q = state.quiz;
    if (!q || !q.currentId) {
      dom.mapBanner.innerHTML = q && !q.queue.length
        ? '<div class="banner-prompt"><span class="banner-target">Keine Begriffe ausgewählt</span></div>'
        : '<div class="banner-prompt"><span class="banner-target">Runde abgeschlossen!</span></div>';
      return;
    }
    const it = ITEM_BY_ID[q.currentId];
    const pos = `${q.currentIndex + 1} / ${q.queue.length}`;
    if (state.testMode === 'point') {
      const act = requiredAction(it);
      const labelMap = {
        country: '👆 Land antippen:',
        point: '🎯 Genau antippen (0–1 %):',
        trace: '〰️ Verlauf nachzeichnen:',
        circle: '⭕ Ganz einkreisen:',
      };
      dom.mapBanner.innerHTML = `<div class="banner-prompt"><span class="banner-label">${labelMap[act]}</span><span class="banner-target">${esc(it.name)}</span></div>
        <span class="banner-sub">${catLabel(it.cat)} · ${pos}</span>`;
      if (dom.helperActionText) {
        const tipMap = {
          country: '<strong>👆 Tippe direkt ins Land</strong> (oder kreise es ein). Nach 3 Fehlern blinkt es.',
          point: '<strong>🎯 Tippe genau auf die Stelle</strong> (max. <strong>0–1 %</strong> daneben). Mit 2 Fingern kannst du weit reinzoomen!',
          trace: '<strong>〰️ Zeichne den ganzen Verlauf</strong> mit einem Finger genau nach (fast 100 % entlang der Linie).',
          circle: '<strong>⭕ Kreise das ganze Gebiet</strong> möglichst genau ein (nicht zu klein, nicht zu groß).',
        };
        dom.helperActionText.innerHTML = tipMap[act];
      }
    } else if (state.testMode === 'name') {
      dom.mapBanner.innerHTML = `<div class="banner-prompt"><span class="banner-label">Was ist gelb markiert?</span><span class="banner-target">${catLabel(it.cat)}</span></div>
        <span class="banner-sub">${pos}</span>`;
    } else {
      dom.mapBanner.innerHTML = `<div class="banner-prompt"><span class="banner-label">Hauptstadt von:</span><span class="banner-target">${esc(it.country.name)}</span></div>
        <span class="banner-sub">${pos}</span>`;
    }
  }

  function renderStats() {
    const q = state.quiz;
    if (!q) return;
    dom.statProgress.textContent = `${Object.keys(q.solved).length} / ${q.queue.length}`;
    dom.statAccuracy.textContent = `${q.totalAttempts ? Math.round((q.totalCorrect / q.totalAttempts) * 100) : 100}%`;
    dom.statTime.textContent = formatTime(q.elapsedSec);
    dom.statStreak.textContent = `🔥 ${q.streak}`;
  }

  function renderSolvedLog() {
    const q = state.quiz;
    dom.solvedLog.innerHTML = '';
    if (!q || !q.history.length) { dom.solvedLog.innerHTML = '<li class="solved-empty">Noch nichts gelöst – leg los!</li>'; return; }
    const labels = { 1: '1. Versuch', 2: '2. Versuch', 3: '3. Versuch', 4: 'Geübt' };
    for (const h of q.history.slice(-8).reverse()) {
      const it = ITEM_BY_ID[h.id];
      const sub = it.kind === 'country' ? it.country.capital : it.kind === 'capital' ? it.country.name : CAT_BY_ID[it.cat].short || CAT_BY_ID[it.cat].label;
      const li = document.createElement('li');
      li.className = 'solved-item';
      li.innerHTML = `<span><strong>${esc(it.name)}</strong> <span style="color:#64748b">(${esc(sub)})</span></span><span class="solved-badge badge-try${h.grade}">${labels[h.grade]}</span>`;
      dom.solvedLog.appendChild(li);
    }
  }

  function renderAnswerQuestion() {
    const q = state.quiz;
    if (!q || !q.currentId || state.testMode === 'point') return;
    const it = ITEM_BY_ID[q.currentId];
    state.cqAwaitingNext = false;
    dom.cqFeedback.classList.add('hidden');
    if (state.testMode === 'capital') {
      dom.cqLabel.textContent = 'Wie heißt die Hauptstadt von:';
      dom.cqPrompt.textContent = it.country.name;
    } else {
      dom.cqLabel.textContent = 'Was ist auf der Karte gelb markiert?';
      dom.cqPrompt.textContent = catLabel(it.cat);
    }
    if (state.cqStyle === 'mc') {
      const same = shuffle(ITEMS.filter((i) => i.cat === it.cat && i.id !== it.id && i.name !== it.name));
      const others = shuffle(ITEMS.filter((i) => i.cat !== it.cat && i.kind === 'feature' && i.name !== it.name));
      const distractors = [...same, ...others].filter((v, i, a) => a.findIndex((x) => x.name === v.name) === i).slice(0, 3);
      const options = shuffle([it, ...distractors]);
      dom.cqMcWrap.innerHTML = '';
      options.forEach((opt, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'cq-option-btn';
        b.innerHTML = `<span class="opt-key">${idx + 1}</span><span>${esc(opt.name)}</span>`;
        b.addEventListener('click', () => answerMc(opt, b));
        dom.cqMcWrap.appendChild(b);
      });
    } else {
      dom.cqTypeInput.value = '';
      dom.cqTypeInput.disabled = false;
      dom.cqSubmitBtn.textContent = 'Prüfen';
      dom.cqSkipBtn.disabled = false;
      if (window.innerWidth > 768) setTimeout(() => dom.cqTypeInput.focus(), 20);
    }
  }

  function renderQuiz() {
    renderTestBanner();
    renderStats();
    renderSolvedLog();
    renderMap();
    renderAnswerQuestion();
  }

  function advance(grade) {
    const q = state.quiz;
    q.solved[q.currentId] = grade;
    q.history.push({ id: q.currentId, grade });
    q.currentIndex += 1;
    q.attempts = 0;
    q.hintPulsing = false;
    q.usedReveal = false;
    dom.helperHintText.classList.add('hidden');
    if (q.currentIndex >= q.queue.length) {
      q.currentId = null;
      q.finished = true;
      stopTimer();
      renderTestBanner();
      renderStats();
      renderSolvedLog();
      renderMap();
      showSummary();
    } else {
      q.currentId = q.queue[q.currentIndex];
      renderQuiz();
    }
  }

  function registerCorrect(msg) {
    const q = state.quiz;
    q.totalAttempts += 1;
    q.totalCorrect += 1;
    const grade = q.usedReveal ? 4 : Math.min(4, q.attempts + 1);
    q.streak = grade === 1 ? q.streak + 1 : 0;
    playTone('ok');
    showToast(msg, 'ok', 1600);
    advance(grade);
  }

  function registerWrong(msg) {
    const q = state.quiz;
    q.totalAttempts += 1;
    q.attempts += 1;
    q.streak = 0;
    playTone('wrong');
    showToast(msg, 'wrong', 2200);
    if (q.attempts >= 3 && !q.hintPulsing) {
      q.hintPulsing = true;
      showToast(`${msg} – die Lösung blinkt jetzt!`, 'wrong', 2400);
      renderMap();
    }
    renderStats();
  }

  const pct = (d) => ((d / MAP_W) * 100).toFixed(1).replace('.', ',');

  function onMapClick(p) {
    if (state.stage === 'learn') return learnClick(p);
    const q = state.quiz;
    if (!q || q.finished || !q.currentId || state.testMode !== 'point') return;
    const it = ITEM_BY_ID[q.currentId];
    const act = requiredAction(it);

    if (act === 'trace') {
      showToast(`〰️ Bitte den ganzen Verlauf von „${it.name}“ nachzeichnen!`, 'info', 2200);
      return;
    }
    if (act === 'circle') {
      showToast(`⭕ Bitte „${it.name}“ komplett einkreisen!`, 'info', 2200);
      return;
    }
    if (act === 'country') {
      if (insideCountry(it.iso, p)) { drawMarker(p, true); registerCorrect(`✓ Richtig: ${it.name}!`); return; }
      const c = countryAt(p);
      if (c && q.solved['c:' + c.iso]) { showToast(`Schon gelöst: ${c.name}`, 'info', 1300); return; }
      drawMarker(p, false);
      registerWrong(c ? `Das war ${c.name}` : 'Daneben – das ist keines deiner Länder');
      return;
    }

    // Point (capitals, Gibraltar, peaks, small islands) — strict 0–1 %!
    const d = itemDistance(it, p);
    if (d <= TOL) {
      drawMarker(p, true);
      registerCorrect(d <= 3 ? `✓ Volltreffer: ${it.name}!` : `✓ Richtig: ${it.name} (${pct(d)} % daneben)`);
    } else {
      drawMarker(p, false, true);
      registerWrong(`Daneben – ${pct(d)} % entfernt (max. 1 % erlaubt)`);
    }
  }

  function onDrawComplete(pts, strokeEl) {
    const q = state.quiz;
    if (!q || !q.currentId) return;
    const it = ITEM_BY_ID[q.currentId];
    const act = requiredAction(it);
    const finishStroke = (cls) => {
      if (strokeEl) { strokeEl.classList.add(cls); strokeEl.classList.add('fade-out'); }
    };

    if (act === 'trace') {
      const res = gradeTrace(it, pts);
      if (res.ok) {
        finishStroke('ok');
        registerCorrect(`✓ Super nachgezeichnet: ${it.name} (${res.score} %)`);
      } else {
        finishStroke('bad');
        if (res.reason === 'too-short') registerWrong('Zu kurz gezeichnet – bitte den ganzen Verlauf nachzeichnen!');
        else if (res.reason === 'coverage') registerWrong(`Noch nicht komplett (${Math.round(res.coverage * 100)} % vom Verlauf – mind. 85 % nötig)`);
        else registerWrong(`Zu weit neben dem Verlauf (${Math.round(res.precision * 100)} % genau – mind. 80 % nötig)`);
      }
      return;
    }

    if (act === 'circle') {
      const res = gradeAreaCircle(it, pts);
      if (res.ok) {
        finishStroke('ok');
        registerCorrect(`✓ Super eingekreist: ${it.name} (${res.score} %)`);
      } else {
        finishStroke('bad');
        if (res.reason === 'too-small') registerWrong('Kreis zu klein – bitte das ganze Gebiet einkreisen!');
        else if (res.reason === 'coverage') registerWrong(`Nicht ganz eingekreist (${Math.round(res.coverage * 100)} % abgedeckt)`);
        else registerWrong(`Kreis zu ungenau / zu groß (${Math.round(res.precision * 100)} % im Gebiet)`);
      }
      return;
    }

    // Country or Point circled tightly
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const centroid = [xs.reduce((a, b) => a + b, 0) / xs.length, ys.reduce((a, b) => a + b, 0) / ys.length];
    if (act === 'country') {
      const limit = Math.max(MAP_W * 0.22, itemMaxDim(it) * 1.45);
      if (size > limit) { finishStroke('bad'); showToast('Kreis zu groß – bitte direkt ins Land tippen!', 'info', 1800); return; }
      const g = MAP.active[it.iso];
      if (insideCountry(it.iso, centroid) || pointInPoly([g.labelX, g.labelY], pts)) {
        finishStroke('ok');
        registerCorrect(`✓ Richtig: ${it.name}!`);
      } else {
        finishStroke('bad');
        registerWrong('Daneben eingekreist');
      }
      return;
    }

    // Point circled
    if (size > TOL * 4) {
      finishStroke('bad');
      showToast('Kreis zu groß – bitte genau auf den Punkt tippen (0–1 %)!', 'info', 1800);
      return;
    }
    const d = itemDistance(it, centroid);
    if (d <= TOL || it.geo.points.some((pt) => pointInPoly(pt, pts))) {
      finishStroke('ok');
      registerCorrect(`✓ Richtig: ${it.name}!`);
    } else {
      finishStroke('bad');
      registerWrong(`Daneben – ${pct(d)} % entfernt (max. 1 % erlaubt)`);
    }
  }

  function answerMc(opt, btn) {
    const q = state.quiz;
    if (!q || q.finished || !q.currentId || state.cqAwaitingNext) return;
    const it = ITEM_BY_ID[q.currentId];
    if (opt.id === it.id || opt.name === it.name) {
      btn.classList.add('opt-correct');
      dom.cqMcWrap.querySelectorAll('button').forEach((b) => (b.disabled = true));
      showFeedback(true, `✓ Richtig! ${answerText(it)}`);
      state.cqAwaitingNext = true;
      const grade = Math.min(4, q.attempts + 1);
      q.totalAttempts += 1; q.totalCorrect += 1;
      q.streak = grade === 1 ? q.streak + 1 : 0;
      playTone('ok');
      renderStats();
      setTimeout(() => { if (state.quiz === q && q.currentId === it.id) advance(grade); }, 750);
    } else {
      btn.classList.add('opt-wrong');
      btn.disabled = true;
      q.totalAttempts += 1; q.attempts += 1; q.streak = 0;
      playTone('wrong');
      showFeedback(false, `Nicht ganz – das ist nicht ${opt.name}.`);
      renderStats();
    }
  }

  function answerText(it) {
    if (state.testMode === 'capital') return `${it.country.name} → ${it.name}${it.note ? ` (${it.note})` : ''}`;
    return it.name;
  }
  function showFeedback(ok, text) {
    dom.cqFeedback.className = `cq-feedback ${ok ? 'fb-ok' : 'fb-wrong'}`;
    dom.cqFeedback.textContent = text;
  }

  function onTypeSubmit(e) {
    e.preventDefault();
    const q = state.quiz;
    if (!q || q.finished || !q.currentId) return;
    if (state.cqAwaitingNext) { advance(q.pendingGrade || 4); return; }
    const raw = dom.cqTypeInput.value.trim();
    if (!raw) return;
    const it = ITEM_BY_ID[q.currentId];
    q.totalAttempts += 1;
    if (isAnswerMatch(raw, it)) {
      q.totalCorrect += 1;
      const grade = Math.min(4, q.attempts + 1);
      q.streak = grade === 1 ? q.streak + 1 : 0;
      q.pendingGrade = grade;
      playTone('ok');
      showFeedback(true, `✓ Richtig! ${answerText(it)}`);
      dom.cqTypeInput.disabled = true;
      dom.cqSkipBtn.disabled = true;
      dom.cqSubmitBtn.textContent = 'Weiter (Enter)';
      state.cqAwaitingNext = true;
      renderStats();
      setTimeout(() => { if (state.cqAwaitingNext && state.quiz === q && q.currentId === it.id) advance(grade); }, 1000);
    } else {
      q.attempts += 1; q.streak = 0;
      playTone('wrong');
      showFeedback(false, 'Falsch – versuch es nochmal oder tippe auf „Auflösen“.');
      dom.cqTypeInput.select();
      renderStats();
    }
  }

  function onTypeSkip() {
    const q = state.quiz;
    if (!q || q.finished || !q.currentId || state.cqAwaitingNext) return;
    const it = ITEM_BY_ID[q.currentId];
    q.totalAttempts += 1; q.streak = 0; q.pendingGrade = 4;
    playTone('wrong');
    dom.cqTypeInput.value = it.name;
    dom.cqTypeInput.disabled = true;
    dom.cqSkipBtn.disabled = true;
    dom.cqSubmitBtn.textContent = 'Weiter (Enter)';
    showFeedback(false, `Lösung: ${answerText(it)}`);
    state.cqAwaitingNext = true;
    renderStats();
    dom.cqSubmitBtn.focus();
  }

  function showSummary() {
    const q = state.quiz;
    const acc = q.totalAttempts ? Math.round((q.totalCorrect / q.totalAttempts) * 100) : 100;
    const key = `${state.testMode}|${state.testMode === 'capital' ? '-' : [...state.testCats].sort().join(',')}|${state.testRegion}`;
    const prev = state.bestScores[key];
    let isNewBest = false;
    state.roundsCompleted += 1;
    state.accuracySum += acc;
    if (!q.isRetry && (!prev || acc > prev.acc || (acc === prev.acc && q.elapsedSec < prev.sec))) {
      state.bestScores[key] = { acc, sec: q.elapsedSec };
      isNewBest = true;
    }
    saveState();
    const best = state.bestScores[key];
    playTone('win');
    const g1 = q.history.filter((h) => h.grade === 1).length;
    const g23 = q.history.filter((h) => h.grade === 2 || h.grade === 3).length;
    const g4 = q.history.filter((h) => h.grade === 4).length;
    const mistakes = q.history.filter((h) => h.grade > 1).map((h) => h.id);

    dom.summaryTrophy.textContent = acc >= 90 ? '🏆' : acc >= 70 ? '🌟' : '💪';
    dom.summaryTitle.textContent = acc === 100 ? 'Perfekt! 100 % geschafft!' : 'Runde abgeschlossen!';
    dom.summarySubtitle.textContent = isNewBest ? 'Neue Bestleistung auf diesem Gerät!' : `${q.queue.length} Begriffe getestet`;
    dom.summaryAccuracy.textContent = `${acc}%`;
    dom.summaryTime.textContent = formatTime(q.elapsedSec);
    dom.summaryBest.textContent = best ? `${best.acc}% · ${formatTime(best.sec)}` : `${acc}%`;
    dom.summaryBreakdown.innerHTML = `<span>✅ Auf Anhieb: <strong>${g1}</strong></span><span>⚠️ Mit Fehlern: <strong>${g23}</strong></span><span>🔴 Nicht gewusst: <strong>${g4}</strong></span>`;
    if (mistakes.length) {
      dom.summaryMistakesWrap.classList.remove('hidden');
      dom.summaryMistakesList.innerHTML = '';
      for (const id of mistakes) {
        const it = ITEM_BY_ID[id];
        const li = document.createElement('li');
        const right = it.kind === 'country' ? it.country.capital : it.kind === 'capital' ? it.country.name : CAT_BY_ID[it.cat].short || CAT_BY_ID[it.cat].label;
        li.innerHTML = `<strong>${esc(it.name)}</strong><span>${esc(right)}</span>`;
        dom.summaryMistakesList.appendChild(li);
      }
      dom.btnRetryMistakes.classList.remove('hidden');
      dom.btnRetryMistakes.textContent = `Nur Fehler üben (${mistakes.length})`;
      dom.btnRetryMistakes.onclick = () => startQuiz(mistakes);
    } else {
      dom.summaryMistakesWrap.classList.add('hidden');
      dom.btnRetryMistakes.classList.add('hidden');
    }
    dom.summaryOverlay.classList.remove('hidden');
  }

  // ==================== FIRST-OPEN GERMAN GUIDE ====================
  const GUIDE_STEPS = [
    {
      icon: '🌍',
      title: 'Willkommen beim Topo Trainer!',
      body: `<p>Hier übst du alle <strong>Länder, Hauptstädte, Flüsse, Wüsten, Gebirge, Seen &amp; Becken</strong> Afrikas.</p>
        <ul class="guide-list">
          <li><strong>1. Lernen:</strong> Schau dir alles erst auf der Karte oder mit Lernkarten an.</li>
          <li><strong>2. Testen:</strong> Danach prüfst du dich selbst!</li>
        </ul>`,
    },
    {
      icon: '🎛️',
      title: 'Du wählst, was getestet wird',
      body: `<p>Du musst nicht alles auf einmal lernen!</p>
        <ul class="guide-list">
          <li>Schalte ganze <strong>Kategorien</strong> an oder aus (z. B. nur Flüsse &amp; Wüsten).</li>
          <li>Oder tippe auf <strong>„Einzelne Begriffe auswählen“</strong>, um dir deinen ganz eigenen Test zusammenzustellen.</li>
        </ul>`,
    },
    {
      icon: '🎯',
      title: 'So funktioniert der Test',
      body: `<ul class="guide-list">
          <li><strong>👆 Länder &amp; Punkte:</strong> Sehr genau antippen (<strong>0–1 % Fehlergrenze</strong> – einfach reinzoomen!).</li>
          <li><strong>〰️ Flüsse &amp; Gebirgszüge:</strong> Mit dem Finger den <strong>ganzen Verlauf nachzeichnen</strong>.</li>
          <li><strong>⭕ Wüsten, Seen, Becken &amp; Meere:</strong> Das <strong>ganze Gebiet genau einkreisen</strong>.</li>
        </ul>`,
    },
    {
      icon: '🤏',
      title: 'Zoomen & dein Fortschritt',
      body: `<ul class="guide-list">
          <li><strong>2 Finger:</strong> Einfach auf der Karte zusammen- oder auseinanderziehen zum <strong>Zoomen &amp; Verschieben</strong>.</li>
          <li><strong>🔒 Nur auf diesem Gerät:</strong> Dein Stand und deine Bestleistungen bleiben privat auf deinem Handy/iPad.</li>
        </ul>
        <p style="font-size:0.84rem;text-align:center;">Über <strong>?</strong> oben rechts kannst du diese Anleitung jederzeit wieder öffnen.</p>`,
    },
  ];

  function renderGuideStep() {
    const s = GUIDE_STEPS[state.guideStep];
    dom.guideStepPill.textContent = `Schritt ${state.guideStep + 1} von ${GUIDE_STEPS.length}`;
    dom.guideIcon.textContent = s.icon;
    dom.guideTitle.textContent = s.title;
    dom.guideBody.innerHTML = s.body;
    dom.guideDots.innerHTML = GUIDE_STEPS.map((_, i) => `<span class="guide-dot${i === state.guideStep ? ' active' : ''}"></span>`).join('');
    dom.guidePrev.classList.toggle('hidden', state.guideStep === 0);
    dom.guideNext.textContent = state.guideStep === GUIDE_STEPS.length - 1 ? 'Los geht’s! 🚀' : 'Weiter →';
  }

  function openGuide() {
    state.guideStep = 0;
    renderGuideStep();
    dom.guideModal.classList.remove('hidden');
  }

  function closeGuide() {
    dom.guideModal.classList.add('hidden');
    if (!state.onboardingDone) {
      state.onboardingDone = true;
      saveState();
    }
  }

  // ==================== LOCAL DEVICE PROGRESS MODAL ====================
  function openProgressModal() {
    dom.pmLearned.textContent = `${state.learned.size} / ${ITEMS.length}`;
    dom.pmRounds.textContent = String(state.roundsCompleted);
    dom.pmAvg.textContent = state.roundsCompleted > 0 ? `${Math.round(state.accuracySum / state.roundsCompleted)}%` : '—';
    dom.progressModal.classList.remove('hidden');
  }

  function resetDeviceProgress() {
    if (!window.confirm('Wirklich deinen gesamten Fortschritt auf diesem Gerät löschen?')) return;
    state.learned.clear();
    state.bestScores = {};
    state.roundsCompleted = 0;
    state.accuracySum = 0;
    saveState();
    updateMasteryUI();
    dom.progressModal.classList.add('hidden');
    if (state.stage === 'learn') renderLearnUI();
    showToast('Fortschritt auf diesem Gerät zurückgesetzt', 'info', 2000);
  }

  // ==================== CUSTOM TEST PICKER ====================
  let pickerDraft = new Set();

  function renderPicker() {
    dom.pickerCount.textContent = `${pickerDraft.size} ausgewählt`;
    dom.pickerStart.disabled = pickerDraft.size === 0;
    dom.pickerStart.textContent = pickerDraft.size ? `Test starten (${pickerDraft.size})` : 'Mind. 1 wählen';
    dom.pickerList.innerHTML = '';

    for (const c of CATS) {
      const groupItems = ITEMS.filter((i) => i.cat === c.id);
      const wrap = document.createElement('div');
      wrap.className = 'picker-group';

      const head = document.createElement('div');
      head.className = 'picker-group-head';
      const title = document.createElement('span');
      title.textContent = `${c.icon} ${c.label}`;
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'text-btn';
      const allOn = groupItems.every((i) => pickerDraft.has(i.id));
      toggleBtn.textContent = allOn ? 'Alle aus' : 'Alle an';
      toggleBtn.addEventListener('click', () => {
        if (allOn) groupItems.forEach((i) => pickerDraft.delete(i.id));
        else groupItems.forEach((i) => pickerDraft.add(i.id));
        renderPicker();
      });
      head.appendChild(title);
      head.appendChild(toggleBtn);
      wrap.appendChild(head);

      const itemsWrap = document.createElement('div');
      itemsWrap.className = 'picker-items';
      for (const it of groupItems) {
        const checked = pickerDraft.has(it.id);
        const lbl = document.createElement('label');
        lbl.className = `picker-item${checked ? ' checked' : ''}`;
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = checked;
        cb.addEventListener('change', () => {
          if (cb.checked) pickerDraft.add(it.id);
          else pickerDraft.delete(it.id);
          renderPicker();
        });
        lbl.appendChild(cb);
        lbl.appendChild(document.createTextNode(it.name));
        itemsWrap.appendChild(lbl);
      }
      wrap.appendChild(itemsWrap);
      dom.pickerList.appendChild(wrap);
    }
  }

  function openPicker() {
    pickerDraft = new Set(state.customTestIds ? state.customTestIds : buildPool());
    renderPicker();
    dom.pickerModal.classList.remove('hidden');
  }

  // ==================== EVENTS ====================
  function bindEvents() {
    dom.tabLearn.addEventListener('click', () => setStage('learn'));
    dom.tabTest.addEventListener('click', () => setStage('test'));
    dom.btnSound.addEventListener('click', () => { state.soundOn = !state.soundOn; saveState(); updateSoundUI(); });
    dom.btnHelp.addEventListener('click', openGuide);
    dom.btnProgressInfo.addEventListener('click', openProgressModal);

    // Fullscreen toggle (works on iPhone, iPad & Desktop)
    const mapSection = dom.mapWrapper.closest('.map-section');
    function setFullscreen(on) {
      mapSection.classList.toggle('map-fullscreen', on);
      document.body.classList.toggle('has-fullscreen', on);
      dom.btnFullscreen.classList.toggle('is-fs', on);
      dom.btnFullscreen.textContent = on ? '✕' : '⛶';
      dom.btnFullscreen.title = on ? 'Vollbild beenden' : 'Vollbild';
    }
    dom.btnFullscreen.addEventListener('click', () => {
      setFullscreen(!mapSection.classList.contains('map-fullscreen'));
    });

    // Guide modal
    dom.guideSkip.addEventListener('click', closeGuide);
    dom.guidePrev.addEventListener('click', () => { if (state.guideStep > 0) { state.guideStep -= 1; renderGuideStep(); } });
    dom.guideNext.addEventListener('click', () => {
      if (state.guideStep < GUIDE_STEPS.length - 1) { state.guideStep += 1; renderGuideStep(); }
      else closeGuide();
    });
    dom.guideModal.addEventListener('click', (e) => { if (e.target === dom.guideModal) closeGuide(); });

    // Progress modal
    dom.progressClose.addEventListener('click', () => dom.progressModal.classList.add('hidden'));
    dom.progressOk.addEventListener('click', () => dom.progressModal.classList.add('hidden'));
    dom.progressModal.addEventListener('click', (e) => { if (e.target === dom.progressModal) dom.progressModal.classList.add('hidden'); });
    dom.btnResetDevice.addEventListener('click', resetDeviceProgress);

    // Custom test picker modal
    dom.btnCustomPick.addEventListener('click', openPicker);
    dom.pickerClose.addEventListener('click', () => dom.pickerModal.classList.add('hidden'));
    dom.pickerModal.addEventListener('click', (e) => { if (e.target === dom.pickerModal) dom.pickerModal.classList.add('hidden'); });
    dom.pickerSelectAll.addEventListener('click', () => { pickerDraft = new Set(ITEMS.map((i) => i.id)); renderPicker(); });
    dom.pickerSelectNone.addEventListener('click', () => { pickerDraft = new Set(); renderPicker(); });
    dom.pickerReset.addEventListener('click', () => {
      state.customTestIds = null;
      dom.pickerModal.classList.add('hidden');
      startQuiz();
    });
    dom.pickerStart.addEventListener('click', () => {
      if (!pickerDraft.size) return;
      state.customTestIds = new Set(pickerDraft);
      dom.pickerModal.classList.add('hidden');
      startQuiz();
    });

    // Learn controls
    dom.subtabList.addEventListener('click', () => { state.learnTab = 'list'; renderLearnUI(); });
    dom.subtabCards.addEventListener('click', () => { state.learnTab = 'cards'; initFlashcards(); renderLearnUI(); });

    dom.toggleNames.addEventListener('change', () => {
      state.showNames = dom.toggleNames.checked;
      if (state.showNames) { state.revealMode = false; dom.toggleReveal.checked = false; }
      renderLearnBanner(); renderMap();
    });
    dom.toggleReveal.addEventListener('change', () => {
      state.revealMode = dom.toggleReveal.checked;
      if (state.revealMode) { state.selectedId = null; renderSelectedCard(); renderItemList(); }
      renderLearnBanner(); renderMap();
    });

    document.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => {
      const [stage, what] = b.dataset.quick.split('-');
      const set = stage === 'learn' ? state.learnCats : state.testCats;
      set.clear();
      const targetList = what === 'all' ? ALL_CAT_IDS : what === 'laender' ? ['laender'] : TOPO_CAT_IDS;
      targetList.forEach((c) => set.add(c));
      if (stage === 'test') state.customTestIds = null;
      saveState();
      if (stage === 'learn') {
        if (state.selectedId && !learnItems().some((i) => i.id === state.selectedId)) state.selectedId = null;
        if (state.learnTab === 'cards') initFlashcards();
        renderLearnUI();
      } else startQuiz();
    }));

    dom.fcShuffle.addEventListener('click', initFlashcards);
    dom.fcRevealBtn.addEventListener('click', () => { state.fcRevealed = true; renderFlashcardUI(); });
    dom.fcAgainBtn.addEventListener('click', () => {
      const id = state.fcQueue[state.fcIndex];
      state.fcQueue.splice(Math.min(state.fcQueue.length, state.fcIndex + 4), 0, id);
      state.fcIndex += 1; state.fcRevealed = false; renderFlashcardUI();
    });
    dom.fcKnowBtn.addEventListener('click', () => {
      state.learned.add(state.fcQueue[state.fcIndex]);
      saveState(); updateMasteryUI(); playTone('ok');
      state.fcIndex += 1; state.fcRevealed = false; renderFlashcardUI();
    });
    dom.fcRestart.addEventListener('click', initFlashcards);
    const goTest = () => {
      state.testCats = new Set(state.learnCats);
      state.testRegion = state.learnRegion;
      saveState();
      setStage('test');
    };
    dom.fcGoTest.addEventListener('click', goTest);
    dom.btnReadyTest.addEventListener('click', goTest);

    dom.testModeSelector.querySelectorAll('.mode-btn').forEach((b) => b.addEventListener('click', () => {
      state.testMode = b.dataset.testmode; startQuiz();
    }));
    dom.btnRestartQuiz.addEventListener('click', () => startQuiz());

    dom.btnHint.addEventListener('click', () => {
      const q = state.quiz;
      if (!q || !q.currentId) return;
      const it = ITEM_BY_ID[q.currentId];
      dom.helperHintText.textContent = `💡 ${it.hint}`;
      dom.helperHintText.classList.remove('hidden');
    });
    dom.btnShowAnswer.addEventListener('click', () => {
      const q = state.quiz;
      if (!q || !q.currentId) return;
      q.hintPulsing = true; q.usedReveal = true; q.streak = 0;
      renderMap(); renderStats();
      showToast('Die Lösung blinkt jetzt – zeichne/tippe sie an!', 'info', 2200);
    });

    dom.cqStyleMc.addEventListener('click', () => { state.cqStyle = 'mc'; renderTestControls(); renderAnswerQuestion(); });
    dom.cqStyleType.addEventListener('click', () => { state.cqStyle = 'type'; renderTestControls(); renderAnswerQuestion(); });
    dom.cqTypeForm.addEventListener('submit', onTypeSubmit);
    dom.cqSkipBtn.addEventListener('click', onTypeSkip);

    dom.btnRetryAll.addEventListener('click', () => startQuiz());
    dom.btnBackLearn.addEventListener('click', () => setStage('learn'));

    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (!dom.guideModal.classList.contains('hidden')) {
        if (e.key === 'Escape') closeGuide();
        return;
      }
      if (e.key === 'Escape' && mapSection.classList.contains('map-fullscreen')) {
        setFullscreen(false);
        return;
      }
      if (state.stage === 'learn' && state.learnTab === 'cards') {
        if (e.code === 'Space' && !state.fcRevealed && state.fcIndex < state.fcQueue.length) {
          e.preventDefault(); state.fcRevealed = true; renderFlashcardUI();
        }
      } else if (state.stage === 'test' && state.testMode !== 'point' && state.cqStyle === 'mc' && ['1', '2', '3', '4'].includes(e.key)) {
        const b = dom.cqMcWrap.querySelectorAll('button')[Number(e.key) - 1];
        if (b && !b.disabled) b.click();
      }
    });
  }

  // ==================== BOOT ====================
  initMap();
  initPointer();
  bindEvents();
  updateMasteryUI();
  updateSoundUI();
  renderLearnUI();
  if (!state.onboardingDone) openGuide();
})();
