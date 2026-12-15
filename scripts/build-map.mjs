import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as topojson from 'topojson-client';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { CAPITALS, FEATURES, CONTEXT_ISOS } from './features-src.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const ACTIVE_ISOS = new Set([
  '504', // Marokko
  '012', // Algerien
  '788', // Tunesien
  '434', // Libyen
  '818', // Ägypten
  '466', // Mali
  '562', // Niger
  '148', // Tschad
  '686', // Senegal
  '854', // Burkina Faso
  '384', // Elfenbeinküste
  '288', // Ghana
  '566', // Nigeria
  '120', // Kamerun
  '728', // Südsudan
  '231', // Äthiopien
  '178', // Kongo
  '180', // D.R. Kongo
  '404', // Kenia
  '024', // Angola
  '516', // Namibia
  '508', // Mosambik
  '710', // Südafrika
  '450', // Madagaskar
]);

const AFRICA_ISOS = new Set([
  '012', '024', '072', '108', '120', '132', '140', '148', '174', '178',
  '180', '204', '226', '231', '232', '262', '266', '270', '288', '324',
  '384', '404', '426', '430', '434', '450', '454', '466', '478', '480',
  '504', '508', '516', '562', '566', '624', '646', '678', '686', '690',
  '694', '706', '710', '716', '728', '729', '732', '748', '768', '788',
  '800', '818', '834', '854', '894',
]);

// Fine-tuned label offsets (in SVG pixels) to keep labels centered and clear of neighbors
const LABEL_OFFSETS = {
  '710': [-26, 22],  // Südafrika: keep clear of Lesotho
  '508': [14, -14],  // Mosambik: sit cleanly on the wider northern/central body
  '178': [-6, 10],   // Kongo: align along main central lobe
  '120': [0, 14],    // Kamerun: lower wider body
  '504': [4, -4],    // Marokko: centered on main northern body
  '686': [-4, 2],    // Senegal: slightly left of Gambia notch
  '788': [0, 4],     // Tunesien
  '384': [-16, 12],  // Elfenbeinküste: clear of Ghana
  '288': [10, -4],   // Ghana: clear of Elfenbeinküste
  '450': [2, 4],     // Madagaskar
};

function roundPathCoords(d) {
  if (!d) return '';
  return d.replace(/-?\d+\.\d+/g, (m) => {
    const n = Number(m);
    const r = Math.round(n * 10) / 10;
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  });
}

function getLargestPolygonFeature(feature, pathGen) {
  if (!feature.geometry) return feature;
  if (feature.geometry.type === 'Polygon') return feature;
  if (feature.geometry.type !== 'MultiPolygon') return feature;

  let bestPoly = null;
  let bestArea = -1;
  for (const coords of feature.geometry.coordinates) {
    const polyFeature = {
      type: 'Feature',
      properties: feature.properties,
      geometry: { type: 'Polygon', coordinates: coords },
    };
    const area = pathGen.area(polyFeature);
    if (area > bestArea) {
      bestArea = area;
      bestPoly = polyFeature;
    }
  }
  return bestPoly || feature;
}

const atlasPath = path.join(rootDir, 'node_modules', 'world-atlas', 'countries-50m.json');
const world = JSON.parse(fs.readFileSync(atlasPath, 'utf8'));
const allCountries = topojson.feature(world, world.objects.countries);

const africaFeatures = allCountries.features
  .map((f) => {
    const rawId = f.id !== undefined && f.id !== null ? String(f.id).padStart(3, '0') : '';
    const name = f.properties?.name || '';
    return { ...f, _iso: rawId, _name: name };
  })
  .filter((f) => AFRICA_ISOS.has(f._iso) || f._name === 'Somaliland');

const africaCollection = {
  type: 'FeatureCollection',
  features: africaFeatures,
};

const projection = geoNaturalEarth1().fitExtent([[32, 28], [768, 812]], africaCollection);
const pathGen = geoPath(projection);

const active = {};
const backdrop = [];

for (const feature of africaFeatures) {
  const rawD = pathGen(feature);
  const d = roundPathCoords(rawD);
  if (!d) {
    console.warn(`Skipping empty path for ${feature._iso} (${feature._name})`);
    continue;
  }

  if (ACTIVE_ISOS.has(feature._iso)) {
    const mainPoly = getLargestPolygonFeature(feature, pathGen);
    const [cx, cy] = pathGen.centroid(mainPoly);
    const [dx, dy] = LABEL_OFFSETS[feature._iso] || [0, 0];
    active[feature._iso] = {
      d,
      labelX: Math.round((cx + dx) * 10) / 10,
      labelY: Math.round((cy + dy) * 10) / 10,
    };
  } else {
    backdrop.push({
      id: feature._iso || feature._name.toLowerCase().replace(/\s+/g, '-'),
      name: feature._name,
      d,
    });
  }
}

// Assertions
const missing = [...ACTIVE_ISOS].filter((iso) => !active[iso] || !active[iso].d);
if (missing.length > 0) {
  console.error('ERROR: Missing active ISO countries:', missing);
  process.exit(1);
}

const hasSomaliland = backdrop.some((b) => b.name === 'Somaliland');
console.log(`Active countries generated: ${Object.keys(active).length} / ${ACTIVE_ISOS.size}`);
console.log(`Backdrop territories generated: ${backdrop.length} (Somaliland included: ${hasSomaliland})`);

// ---------- Topography & capitals ----------
const r1 = (n) => Math.round(n * 10) / 10;
const proj = (ll) => { const p = projection(ll); return [r1(p[0]), r1(p[1])]; };
const fmt = (p) => `${r1(p[0])},${r1(p[1])}`;

function sampleCatmull(pts, closed, steps = 6) {
  const n = pts.length;
  if (n < 3) return pts.map((p) => [r1(p[0]), r1(p[1])]);
  const get = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const segs = closed ? n : n - 1;
  const out = [];
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([r1(f(p0[0], p1[0], p2[0], p3[0])), r1(f(p0[1], p1[1], p2[1], p3[1]))]);
    }
  }
  if (!closed) out.push([r1(pts[n - 1][0]), r1(pts[n - 1][1])]);
  return out;
}
const polyD = (pts, closed) => 'M' + pts.map(fmt).join('L') + (closed ? 'Z' : '');

function centroidOf(pts) {
  let x = 0, y = 0;
  for (const p of pts) { x += p[0]; y += p[1]; }
  return [x / pts.length, y / pts.length];
}

const capitals = {};
for (const [iso, c] of Object.entries(CAPITALS)) {
  const [x, y] = proj(c.ll);
  const off = c.off || [6, 0];
  capitals[iso] = { x, y, label: [r1(x + off[0]), r1(y + off[1])], anchor: c.anchor || 'start' };
}

const features = {};
for (const [id, f] of Object.entries(FEATURES)) {
  const out = { kind: f.kind === 'country' ? 'area' : f.kind };
  if (f.kind === 'area') {
    const raw = f.ll.map(proj);
    const pts = sampleCatmull(raw, true, 5);
    out.polys = [pts];
    out.d = polyD(pts, true);
    out.label = f.label ? proj(f.label) : centroidOf(pts).map(r1);
  } else if (f.kind === 'country') {
    const feat = africaFeatures.find((x) => x._iso === f.iso);
    const main = getLargestPolygonFeature(feat, pathGen);
    const ring = main.geometry.coordinates[0];
    const step = Math.max(1, Math.floor(ring.length / 90));
    const pts = ring.filter((_, i) => i % step === 0).map(proj);
    out.polys = [pts];
    out.d = polyD(pts, true);
    const c = pathGen.centroid(main);
    const off = f.off || [0, 0];
    out.label = [r1(c[0] + off[0]), r1(c[1] + off[1])];
  } else if (f.kind === 'line') {
    out.lines = f.ll.map((line) => sampleCatmull(line.map(proj), false, 6));
    out.d = out.lines.map((l) => polyD(l, false)).join('');
    if (f.label) out.label = proj(f.label);
    else { const l = out.lines[0]; out.label = l[Math.floor(l.length / 2)]; }
  } else if (f.kind === 'point') {
    out.points = f.ll.map(proj);
    const off = f.off || [8, 0];
    out.label = [r1(out.points[0][0] + off[0]), r1(out.points[0][1] + off[1])];
    if (f.ring) out.ring = f.ring;
    if (f.mountain) out.mountain = true;
  }
  out.anchor = f.anchor || (f.kind === 'point' && !f.anchor ? 'start' : 'middle');
  if (f.kind === 'point' && !f.anchor) out.anchor = 'start';
  features[id] = out;
}

// Context land (Europe / Middle East) clipped to the viewBox
const clipProjection = geoNaturalEarth1()
  .scale(projection.scale())
  .translate(projection.translate())
  .clipExtent([[-5, -5], [805, 845]]);
const clipPath = geoPath(clipProjection);
const contextSet = new Set(CONTEXT_ISOS);
const context = allCountries.features
  .filter((f) => contextSet.has(String(f.id ?? '').padStart(3, '0')))
  .map((f) => roundPathCoords(clipPath(f)))
  .filter((d) => d && d.length > 4);

console.log(`Capitals: ${Object.keys(capitals).length}, features: ${Object.keys(features).length}, context shapes: ${context.length}`);
console.log('Sample projections: Kapverden', features.kapverden.points[0], 'Indik label', features.indik.label, 'Gibraltar', features.gibraltar.points[0]);

const mapData = {
  viewBox: '0 0 800 840',
  active,
  backdrop,
  capitals,
  features,
  context,
};

const output = `// Auto-generated by scripts/build-map.mjs from world-atlas (Natural Earth 50m)\nwindow.AFRICA_MAP_DATA = ${JSON.stringify(mapData)};\n`;
const outPath = path.join(rootDir, 'africa-map-data.js');
fs.writeFileSync(outPath, output, 'utf8');
console.log(`Wrote ${outPath} (${(Buffer.byteLength(output, 'utf8') / 1024).toFixed(1)} KB)`);
