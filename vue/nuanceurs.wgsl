// Même fichier pour la fenêtre (WebGPU) et pour l'essai natif (wgpu) : la comparaison porte sur le même travail.
// réglés par le niveau de qualité choisi (rendu.ts les réécrit avant de compiler)
const HERBE: u32 = 300u; const OMBRE: f32 = 2048.0; const DETAIL: u32 = 2u; const PRIS: i32 = 16;      // brins par côté ; taille de l'image d'ombre ; 0 léger, 1 moyen, 2 complet
struct Vue { vp: mat4x4f, ombre0: mat4x4f, ombre1: mat4x4f, plans: array<vec4f, 6>, oeil: vec4f, soleil: vec4f, reglages: vec4f, ecran: vec4f, dessus: mat4x4f, lum: vec4f, plus: vec4f };
// reglages : x = objets, y = facteur de distance, z = distances exactes du jeu (1) ou vue d'éditeur (0), w = temps ; ecran : largeur, hauteur, focale en pixels, taille mini en pixels
struct Inst { a: vec4f, b: vec4f, c: vec4f, e: vec4f, m: vec4u };
struct Modele { centre: vec4f, tirs: vec4u };
struct Tir { d: vec4f, i: vec4u };       // d0, d1 jeu, d1 éditeur, échelle ; matière, début de zone, capacité, porte une ombre
// lum : nuit (0 à 1), côté d'une case de lampes, cases par côté, hauteur du soleil (négative sous l'horizon)
struct Mat { couleur: vec4f, echelle: vec4f, st: vec4f, ids: vec4u, r: vec4f, em: vec4f, mel: vec4f };
struct Lampe { p: vec4f, c: vec4f, d: vec4f };   // place et portée ; couleur et cosinus du cône ; sens

// ---------- tri par la carte graphique : hors champ, trop loin, bon niveau de détail ----------
@group(0) @binding(0) var<uniform> V: Vue;
@group(0) @binding(1) var<storage, read> insts: array<Inst>;
@group(0) @binding(2) var<storage, read> modeles: array<Modele>;
@group(0) @binding(3) var<storage, read> tirs: array<Tir>;
@group(0) @binding(4) var<storage, read_write> args: array<atomic<u32>>;
@group(0) @binding(5) var<storage, read_write> sortie: array<vec2u>;
@compute @workgroup_size(64) fn trier(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (f32(i) >= V.reglages.x) { return; }
  let o = insts[i]; if (o.m.x == 0xffffffffu) { return; }
  let m = modeles[o.m.x]; let p = vec4f(m.centre.xyz, 1.0); let c = vec3f(dot(o.a, p), dot(o.b, p), dot(o.c, p));
  let grand = max(o.e.x, max(o.e.y, o.e.z)); let r = m.centre.w * grand;
  for (var k = 0u; k < 6u; k++) { if (dot(V.plans[k], vec4f(c, 1.0)) < -r) { return; } }
  let d = distance(V.oeil.xyz, vec3f(o.a.w, o.b.w, o.c.w)); let dc = distance(V.oeil.xyz, c);
  if (dc > r && r / dc * V.ecran.z * 2.0 < V.ecran.w) { return; }
  let ombre = V.soleil.w > 0.5;
  for (var t = m.tirs.x; t < m.tirs.x + m.tirs.y; t++) {
    let T = tirs[t]; let k = select(1.0, grand, T.d.w > 0.5) * V.reglages.y; let fin = select(T.d.z, T.d.y, V.reglages.z > 0.5);
    if (d < T.d.x * k || d >= fin * k || (ombre && T.i.w == 0u)) { continue; }
    let n = atomicAdd(&args[t * 5u + 1u], 1u); if (n < T.i.z) { sortie[T.i.y + n] = vec2u(i, T.i.x); } else { atomicSub(&args[t * 5u + 1u], 1u); }
  }
}

// ---------- dessin ----------
@group(1) @binding(0) var<storage, read> visibles: array<vec2u>;
@group(1) @binding(1) var<storage, read> ins: array<Inst>;
@group(1) @binding(2) var<storage, read> mats: array<Mat>;
@group(1) @binding(3) var couleurs: texture_2d_array<f32>;
@group(1) @binding(4) var reliefs: texture_2d_array<f32>;
@group(1) @binding(5) var fin: sampler;
@group(2) @binding(0) var ombres: texture_depth_2d_array;
@group(2) @binding(1) var cmp: sampler_comparison;
@group(2) @binding(2) var<storage, read> lampes: array<Lampe>;
@group(2) @binding(3) var<storage, read> cases: array<u32>;

struct S { @builtin(position) p: vec4f, @location(0) monde: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) loc: vec3f, @location(4) nl: vec3f, @location(5) @interpolate(flat) mi: vec2u };
fn deplie(e: vec2f) -> vec3f { var n = vec3f(e, 1.0 - abs(e.x) - abs(e.y)); let t = max(-n.z, 0.0); n.x += select(t, -t, n.x >= 0.0); n.y += select(t, -t, n.y >= 0.0); return normalize(n); }
@vertex fn sommet(@location(0) p: vec3f, @location(1) n: vec2f, @location(2) uv: vec2f, @builtin(instance_index) k: u32) -> S {
  let v = visibles[k]; let o = ins[v.x]; let q = vec4f(p, 1.0); var w = vec3f(dot(o.a, q), dot(o.b, q), dot(o.c, q)); let nl = deplie(n); let e2 = o.e.xyz * o.e.xyz; let ns = nl / max(e2, vec3f(1e-8));
  var s: S; s.n = vec3f(dot(o.a.xyz, ns), dot(o.b.xyz, ns), dot(o.c.xyz, ns));
  if ((mats[v.y].ids.z & 512u) != 0u) { let f = normalize(vec3f(w.x - V.oeil.x, 0.0, w.z - V.oeil.z) + vec3f(0.0, 0.0, 1e-4)); w += vec3f(f.z, 0.0, -f.x) * n.x * 64.0 * length(vec3f(o.a.x, o.b.x, o.c.x)); s.n = normalize(vec3f(-f.x, 0.6, -f.z)); }      // arbre plat : tourne avec le regard, comme dans le jeu
  s.p = V.vp * vec4f(w, 1.0); s.monde = w; s.uv = uv; s.loc = p * o.e.xyz; s.nl = nl; s.mi = vec2u(v.y, o.m.y); return s;
}
// Le jeu compte la hauteur d'une image depuis le bas, nos images sont rangées depuis le haut : on retourne au moment de lire, jamais avant (le relief a besoin du vrai sens).
fn lit(q: vec2f, dx: vec2f, dy: vec2f, id: u32) -> vec4f { let s = vec2f(1.0, -1.0); return textureSampleGrad(couleurs, fin, q * s, id, dx * s, dy * s); }
fn litRelief(q: vec2f, dx: vec2f, dy: vec2f, id: u32) -> vec4f { let s = vec2f(1.0, -1.0); return textureSampleGrad(reliefs, fin, q * s, id, dx * s, dy * s); }
fn sources(uv: vec2f, loc: vec3f, nl: vec3f, m: Mat) -> array<vec2f, 3> {
  let dx = dpdx(loc); let dy = dpdy(loc); let ux = dpdx(uv); let uy = dpdy(uv);
  if ((m.ids.z & 1u) == 0u) { return array<vec2f, 3>(uv * m.st.xy + m.st.zw, ux * m.st.xy, uy * m.st.xy); }
  let a = abs(nl); let l = loc * m.echelle.xyz; let x = dx * m.echelle.xyz; let y = dy * m.echelle.xyz;      // plaqué dans le repère du cube, comme le jeu
  if (a.y >= a.x && a.y >= a.z) { return array<vec2f, 3>(l.xz, x.xz, y.xz); } if (a.x >= a.z) { return array<vec2f, 3>(l.zy, x.zy, y.zy); } return array<vec2f, 3>(l.xy, x.xy, y.xy);
}
fn ombre1(w: vec3f, n: vec3f) -> f32 {
  if (DETAIL == 0u) { return 1.0; } let d = distance(w, V.oeil.xyz); var c = 0; var h = V.ombre0 * vec4f(w + n * 0.03, 1.0); if (any(abs(h.xy) > vec2f(0.97))) { c = 1; h = V.ombre1 * vec4f(w + n * 0.35, 1.0); if (any(abs(h.xy) > vec2f(0.98))) { return 1.0; } }
  if (h.z >= 1.0) { return 1.0; }      // vu de très haut : au-delà de ce que l'image d'ombre couvre
  let u = h.xy * vec2f(0.5, -0.5) + 0.5; var s = 0.0; let t = 1.0 / OMBRE;
  for (var i = -1; i <= 1; i++) { for (var j = -1; j <= 1; j++) { s += textureSampleCompareLevel(ombres, cmp, u + vec2f(f32(i), f32(j)) * t, c, h.z); } } return s / 9.0;
}
// ciel visible au-dessus d'un point, lu dans une image prise à la verticale : clair dehors, sombre sous un toit
fn cielVu(w: vec3f, n: vec3f) -> f32 {
  let h = V.dessus * vec4f(w + n * 0.25 + vec3f(0.0, 0.12, 0.0), 1.0); let b = max(abs(h.x), abs(h.y)); if (b > 0.97) { return 1.0; }
  let u = h.xy * vec2f(0.5, -0.5) + 0.5; var s = 0.0; for (var i = 0; i < PRIS; i++) { let a = f32(i) * 2.39996; let r = sqrt(f32(i) + 0.5) * 0.0068; s += textureSampleCompareLevel(ombres, cmp, u + vec2f(cos(a), sin(a)) * r, 2, h.z); } return mix(s / f32(PRIS), 1.0, smoothstep(0.85, 0.97, b));
}
fn feux(w: vec3f, n: vec3f, v: vec3f, dif: vec3f, f0: vec3f, r: f32) -> vec3f {
  let k = V.lum.z; let g = vec2i(floor(w.xz / V.lum.y + k * 0.5)); if (any(g < vec2i(0)) || any(g >= vec2i(i32(k)))) { return vec3f(0.0); }
  let e = cases[u32(g.y) * u32(k) + u32(g.x)]; let nb = e >> 24u; let o = e & 0xffffffu; var c = vec3f(0.0); let a2 = r * r * r * r;
  for (var i = 0u; i < nb; i++) { let L = lampes[cases[o + i]]; let t = L.p.xyz - w; let d2 = dot(t, t); let p2 = L.p.w * L.p.w; if (d2 > p2) { continue; } let l = t * inverseSqrt(max(d2, 1e-5)); let x = d2 / p2; let f = 1.0 - x * x; var at = f * f / (1.0 + 25.0 * x);
    if (L.c.w > -0.99) { at *= smoothstep(L.c.w, mix(L.c.w, 1.0, 0.4), -dot(l, L.d.xyz)); } let nl = max(dot(n, l) * 0.85 + 0.15, 0.0); let h = normalize(l + v); let nh = max(dot(n, h), 0.0); let dd = nh * nh * (a2 - 1.0) + 1.0; c += L.c.rgb * at * nl * (dif + f0 * min(a2 / (3.14159 * dd * dd), 4.0) * 0.25); }
  return c;
}
// une couleur telle qu'on la voit à l'écran, ramenée avant le passage de ton()
fn avantTon(c: vec3f) -> vec3f { let y = min(pow(c, vec3f(2.2)), vec3f(0.95)); let a = 2.51 - 2.43 * y; let b = 0.03 - 0.59 * y; return (sqrt(b * b + 0.56 * a * y) - b) / (2.0 * a) / 0.72; }
fn cielNu(d: vec3f) -> vec3f { let h = max(d.y, 0.0); let s = max(dot(d, V.soleil.xyz), 0.0); 
  let j = mix(mix(vec3f(0.30, 0.45, 0.70), vec3f(0.77, 0.91, 0.99), exp(-h * 5.0)), vec3f(0.86, 0.93, 1.0), pow(s, 5.0) * 0.45); let bas = 1.0 - smoothstep(0.06, 0.40, V.lum.w); if (bas <= 0.0) { return j; }
  let cote = dot(normalize(d.xz + vec2f(1e-5, 0.0)), normalize(V.soleil.xz + vec2f(1e-5, 0.0))) * 0.5 + 0.5; let soir = mix(mix(vec3f(0.20, 0.27, 0.48), vec3f(0.62, 0.58, 0.68), exp(-h * 3.5)), vec3f(1.0, 0.66, 0.36), exp(-h * 4.5) * (0.25 + 0.75 * cote * cote)); return mix(j, soir + vec3f(0.3, 0.16, 0.04) * pow(s, 12.0), bas) * mix(0.55, 1.0, smoothstep(-0.08, 0.12, V.lum.w)); }
fn brume(c: vec3f, w: vec3f) -> vec3f { let t = w - V.oeil.xyz; let l = length(t); let k = 1.0 - exp(-l * 0.00028); if (k < 0.004) { return c; } return mix(c, mix(min(avantTon(cielNu(normalize(vec3f(t.x, l * 0.03, t.z)))) * 0.8, vec3f(1.5, 1.7, 2.6)) * mix(0.35, 1.0, smoothstep(0.0, 0.35, V.lum.w)), vec3f(0.006, 0.012, 0.02), V.lum.x), k); }
fn eclaire(alb: vec3f, n: vec3f, w: vec3f, lisse: f32, metal: f32, feuille: bool) -> vec3f {
  let v = normalize(V.oeil.xyz - w); let l = V.soleil.xyz; let h = normalize(v + l); var nl = dot(n, l); if (feuille) { nl = nl * 0.6 + 0.4; } nl = max(nl, 0.0); let nv = max(dot(n, v), 0.02); let nh = max(dot(n, h), 0.0);
  let r = max(1.0 - lisse, 0.12); let a2 = r * r * r * r; let dd = nh * nh * (a2 - 1.0) + 1.0; let f0 = mix(vec3f(0.04), alb, metal); let f = f0 + (1.0 - f0) * pow(1.0 - max(dot(h, v), 0.0), 5.0); let sp = f * a2 / (3.14159 * dd * dd) * 0.25 / max(nl * nv, 0.1);
  var o = 1.0; if (nl > 0.0) { o = ombre1(w, n); } let vu = cielVu(w, n); let N = V.lum.x;
  let ciel = mix(vec3f(0.98, 0.92, 0.80), vec3f(1.12, 1.24, 1.38), n.y * 0.5 + 0.5) * mix(vec3f(0.24, 0.225, 0.20), vec3f(1.0), vu) * mix(mix(vec3f(0.36, 0.36, 0.44), vec3f(1.0), smoothstep(0.0, 0.35, V.lum.w)), vec3f(0.018, 0.026, 0.040), N); let dif = alb * (1.0 - metal * 0.7); let jour = mix(mix(vec3f(2.9, 1.25, 0.42), vec3f(3.1, 2.8, 2.3), smoothstep(0.02, 0.42, V.lum.w)) * smoothstep(-0.03, 0.14, V.lum.w), vec3f(0.035, 0.05, 0.075) * smoothstep(0.05, 0.2, -V.lum.w), N);
  var c = (dif + sp) * jour * nl * o + dif * ciel + f0 * ciel * lisse * 0.7; if (feuille) { c += alb * alb * vec3f(2.2, 2.6, 0.9) * (0.35 + 0.65 * max(-dot(n, l), 0.0)) * mix(1.0, 0.015, N) * mix(0.3, 1.0, o); }
  return brume(c + feux(w, n, v, dif, f0, r) * mix(0.3 + 0.35 * (1.0 - vu), 0.8, N), w);
}
fn ton(c: vec3f) -> vec3f { let x = c * 0.72; let y = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0)); return pow(y, vec3f(1.0 / 2.2)); }
fn matiere(s: S, face: bool, decoupe: bool) -> vec4f {
  let m = mats[s.mi.x]; let q = sources(s.uv, s.loc, s.nl, m); let t = lit(q[0], q[1], q[2], m.ids.x); let r = litRelief(q[0], q[1], q[2], m.ids.y);
  if (decoupe && t.a < m.r.w) { discard; }
  var n = normalize(s.n); if (!face) { n = -n; }
  let a = dpdx(s.monde); let b = dpdy(s.monde); let pa = cross(b, n); let pb = cross(n, a); let T = pa * q[1].x + pb * q[2].x; let B = pa * q[1].y + pb * q[2].y; let im = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  var nt = (r.xy * 2.0 - 1.0) * m.r.z; if (DETAIL != 0u && (m.ids.z & 2048u) != 0u && (m.ids.w >> 16u) != 0u) { nt += litRelief(q[0] * m.mel.zw, q[1] * m.mel.zw, q[2] * m.mel.zw, m.ids.w >> 16u).xy * 2.0 - 1.0; } let sens = sign(dot(cross(a, b), n)); n = normalize(n + (T * nt.x + B * nt.y) * im * sens);
  var alb = t.rgb * m.couleur.rgb; var li = r.z * m.r.x; var me = max(r.w, m.r.y);
  if ((m.ids.z & 2048u) != 0u) {      // grain fin du jeu : une ou deux images répétées, multipliées, à leur propre teinte
    alb *= mix(vec3f(1.0), lit(q[0] * m.mel.zw, q[1] * m.mel.zw, q[2] * m.mel.zw, m.ids.w & 65535u).rgb * m.em.x, m.mel.x);
    if (m.em.z > 0.0) { alb *= mix(vec3f(1.0), lit(q[0] * m.mel.y, q[1] * m.mel.y, q[2] * m.mel.y, u32(m.em.z)).rgb * m.em.y, fract(m.em.z) / 0.9); } alb = min(alb, vec3f(0.9)); }
  if ((m.ids.z & 256u) != 0u) { let x = lit(q[0] * m.mel.zw, q[1] * m.mel.zw, q[2] * m.mel.zw, m.ids.w); let k = pow(clamp(x.a * m.mel.x, 0.0, 1.0), max(m.mel.y, 0.2)); alb = mix(alb, x.rgb, k); me *= 1.0 - k; li = mix(li, 0.15, k); }
  if ((m.ids.z & 128u) != 0u) { let u = s.monde.xz / sol.taille.x + 0.5; let hs = s.monde.y - hauteur(s.monde.xz); let k = clamp(smoothstep(0.35, 0.85, n.y) * (1.15 - hs * 0.03) + 1.0 - max(hs, 0.0) * 2.5, 0.0, 1.0) * 0.9; if (k > 0.01) { alb = mix(alb, leSol(s.monde.xz, u, a.xz, b.xz, distance(s.monde, V.oeil.xyz)).c, k); li *= 1.0 - k; } }
  if ((m.ids.z & 1024u) != 0u) { alb = mix(alb * 0.85, pow(alb, vec3f(1.25)) * 0.62, smoothstep(0.03, 0.12, dot(alb, vec3f(0.3, 0.6, 0.1)))); li = 0.1; me = 0.0; }      // arbre plat vu de loin : ses feuilles ne se font pas d'ombre, on la lui rend
  var c = eclaire(alb, n, s.monde, li, me, (m.ids.z & 64u) != 0u);
  if ((m.ids.z & 2048u) == 0u && (m.em.w != 0.0 || m.em.x + m.em.y > 0.0)) { var g = m.em.rgb; if (m.em.w >= 0.0) { g *= lit(q[0], q[1], q[2], u32(m.em.w)).rgb; } c += g * min(1.0, 1.3 / max(max(g.x, max(g.y, g.z)), 0.01)); }
  if (s.mi.y == 1u) { c = mix(c, vec3f(1.6, 0.75, 0.1), 0.28) + vec3f(0.10, 0.05, 0.0); }
  return vec4f(c, t.a * m.couleur.a);
}
@fragment fn plein(s: S, @builtin(front_facing) f: bool) -> @location(0) vec4f { return vec4f(ton(matiere(s, f, false).rgb), 1.0); }
@fragment fn decoupe(s: S, @builtin(front_facing) f: bool) -> @location(0) vec4f { return vec4f(ton(matiere(s, f, true).rgb), 1.0); }
@fragment fn fondu(s: S, @builtin(front_facing) f: bool) -> @location(0) vec4f { let c = matiere(s, f, false); return vec4f(ton(c.rgb), c.a); }
@fragment fn additif(s: S) -> @location(0) vec4f { let m = mats[s.mi.x]; let t = textureSample(couleurs, fin, (s.uv * m.st.xy + m.st.zw) * vec2f(1.0, -1.0), m.ids.x); return vec4f(t.rgb * min(m.couleur.rgb, vec3f(2.0)) * t.a * mix(0.6, 1.0, V.lum.x), 0.0); }
@fragment fn ombreDecoupe(s: S) { let m = mats[s.mi.x]; let q = sources(s.uv, s.loc, s.nl, m); if (lit(q[0], q[1], q[2], m.ids.x).a < m.r.w) { discard; } }

// ---------- relief, eau, ciel ----------
@group(1) @binding(6) var haut: texture_2d<f32>;
@group(1) @binding(7) var normales: texture_2d<f32>;
@group(1) @binding(8) var s0: texture_2d<f32>;
@group(1) @binding(9) var s1: texture_2d<f32>;
@group(1) @binding(10) var trous: texture_2d<f32>;
struct Sol { taille: vec4f, tuile: array<vec4f, 8>, ids: array<vec4u, 8>, teinte: array<vec4f, 40>, dessus: array<vec4f, 40>, regle: array<vec4f, 40> };   // réglages lus dans le jeu : huit sols, cinq climats
@group(1) @binding(11) var<uniform> sol: Sol;
@group(1) @binding(12) var lin: sampler;
@group(1) @binding(13) var zones: texture_2d<f32>;
@group(1) @binding(14) var climats: texture_2d<f32>;
struct T { @builtin(position) p: vec4f, @location(0) w: vec3f };
@vertex fn terrain(@builtin(vertex_index) k: u32, @location(0) d: vec4f) -> T {
  let i = k % 35u; let j = k / 35u; let bord = i == 0u || j == 0u || i == 34u || j == 34u; let g = vec2i(d.xy) + vec2i(clamp(vec2i(i32(i), i32(j)) - 1, vec2i(0), vec2i(32))) * i32(d.z);
  let y = textureLoad(haut, g, 0).x - select(0.0, d.z * 1.5 + 0.2, bord); let c = vec2f(g) * sol.taille.y - sol.taille.x * 0.5; var o: T; o.w = vec3f(c.x, y, c.y); o.p = V.vp * vec4f(o.w, 1.0); return o;
}
fn hauteur(p: vec2f) -> f32 { let g = (p + sol.taille.x * 0.5) / sol.taille.y; let i = vec2i(floor(g)); let f = fract(g); return mix(mix(textureLoad(haut, i, 0).x, textureLoad(haut, i + vec2i(1, 0), 0).x, f.x), mix(textureLoad(haut, i + vec2i(0, 1), 0).x, textureLoad(haut, i + vec2i(1, 1), 0).x, f.x), f.y); }
// Le sol comme le jeu le fabrique : huit images dont la hauteur décide qui passe devant, une couleur par climat, une deuxième taille d'image au loin contre les répétitions.
struct Terre { c: vec3f, n: vec2f, li: f32, ao: f32 };
fn leSol(q: vec2f, u: vec2f, gx: vec2f, gy: vec2f, d: f32) -> Terre {
  let a = textureSampleLevel(s0, lin, u, 0.0); let b = textureSampleLevel(s1, lin, u, 0.0); var p = array<f32, 8>(a.x, a.y, a.z, a.w, b.x, b.y, b.z, b.w); let e = textureSampleLevel(climats, lin, u, 0.0); var cl = array<f32, 5>(e.x, e.y, e.z, e.w, max(1.0 - e.x - e.y - e.z - e.w, 0.0));
  var o = Terre(vec3f(0.0), vec2f(0.0), 0.0, 1.0); var reste = 0.0;
  for (var k = 0u; k < 8u; k++) {      // un sol trop peu présent pour dépasser n'est pas lu
    let force = select(select(4.5, 8.0, k == 2u), 16.0, k == 0u); if (p[k] < 0.02 || (reste > 0.0 && p[k] * force < 0.6)) { continue; } let R = sol.tuile[k]; let id = sol.ids[k]; let t = clamp((d - R.z) / R.w, 0.0, 1.0); let e0 = 1.0 / R.x; let e1 = e0 * R.y; var x = vec4f(0.0); var r = vec4f(0.0);
    if (t < 1.0) { x = textureSampleGrad(couleurs, fin, q * e0, id.x, gx * e0, gy * e0); if (DETAIL > 0u) { r = textureSampleGrad(reliefs, fin, q * e0, id.y, gx * e0, gy * e0); } else { r = vec4f(0.5, 0.5, 0.15, 1.0); } }
    if (t > 0.0) { x = mix(x, textureSampleGrad(couleurs, fin, q * e1, id.x, gx * e1, gy * e1), t); if (DETAIL > 0u) { r = mix(r, textureSampleGrad(reliefs, fin, q * e1, id.y, gx * e1, gy * e1), t); } else { r = vec4f(0.5, 0.5, 0.15, 1.0); } }
    var c = vec3f(0.0); var li = 0.0; var f = 0.0; for (var j = 0u; j < 5u; j++) { if (cl[j] < 0.01) { continue; } let i = k * 5u + j; let D = sol.dessus[i]; let G = sol.regle[i]; let m = D.a * clamp(pow(1.0 - x.a + G.z, G.w), 0.0, 1.0); c += cl[j] * mix(x.rgb * sol.teinte[i].rgb, D.rgb, m); li += cl[j] * mix(r.z, G.x, m); f += cl[j] * mix(1.0, G.y, m); }
    // chaque sol se pose sur les précédents là où il est assez présent et assez haut : bords nets, comme dans le jeu
    let dur = select(16.0, 4.0, k == 2u); let w = select(clamp(pow(p[k] * x.a * force, dur), 0.0, 1.0), 1.0, reste == 0.0); reste = 1.0;
    o.c = mix(o.c, c, w); o.n = mix(o.n, (r.xy * 2.0 - 1.0) * f, w); o.li = mix(o.li, li, w); o.ao = mix(o.ao, r.w, w);
  }
  return o;
}
@fragment fn solCouleur(t: T) -> @location(0) vec4f {
  let u = t.w.xz / sol.taille.x + 0.5; let q = t.w.xz; let gx = dpdx(q); let gy = dpdy(q); if (textureSampleLevel(trous, lin, u, 0.0).x < 0.5) { discard; }
  var n = normalize(textureSampleLevel(normales, lin, u, 0.0).xyz * 2.0 - 1.0); let S = leSol(q, u, gx, gy, distance(t.w, V.oeil.xyz)); n = normalize(n + normalize(vec3f(n.y, -n.x, 0.0)) * S.n.x + normalize(vec3f(0.0, -n.z, n.y)) * S.n.y);
  let zo = textureSampleLevel(zones, lin, u, 0.0); let mouille = 1.0 - smoothstep(0.1, 0.9, t.w.y); let c = mix(S.c * mix(1.0, 0.5, mouille), zo.rgb * zo.rgb * 0.75, zo.a);
  var r = ton(eclaire(c * mix(1.0, S.ao, 0.6), n, t.w, mix(S.li, 0.6, mouille * 0.8), 0.0, false));
  // lignes de hauteur : fines tous les « pas » mètres, épaisses toutes les cinq, bleue au niveau de la mer ; elles s'effacent quand elles se toucheraient
  if (V.plus.x > 0.0) { let h = t.w.y / V.plus.x; let e = max(fwidth(h), 1e-5); let k = round(h); let gros = abs(k - 5.0 * round(k / 5.0)) < 0.5; let l = (1.0 - smoothstep(0.0, 1.0, abs(h - k) / e - select(0.35, 0.9, gros))) * (1.0 - smoothstep(0.25, 0.6, select(e, e / 5.0, gros))); r = mix(r, select(vec3f(0.03), vec3f(0.05, 0.35, 0.95), abs(k) < 0.5), l * select(0.45, 0.85, gros)); }
  return vec4f(r, 1.0);
}
// ---------- ciel et halos des lampes ----------
struct C { @builtin(position) p: vec4f, @location(0) d: vec2f, @location(1) c: vec3f };
@vertex fn ciel(@builtin(vertex_index) k: u32) -> C { let q = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(-1.0, 3.0), vec2f(3.0, -1.0))[k]; var o: C; o.p = vec4f(q, 0.0, 1.0); o.d = q; return o; }
fn alea(p: vec2f) -> f32 { let q = fract(p * vec2f(0.1031, 0.1130)); let r = q + dot(q, q.yx + 33.33); return fract((r.x + r.y) * r.x); }
fn bruit(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); return mix(mix(alea(i), alea(i + vec2f(1.0, 0.0)), u.x), mix(alea(i + vec2f(0.0, 1.0)), alea(i + vec2f(1.0, 1.0)), u.x), u.y); }
@fragment fn cielCouleur(o: C) -> @location(0) vec4f {
  // sens du regard retrouvé à partir des lignes de la matrice
  let m = transpose(V.vp); let X = m[0].xyz; let Y = m[1].xyz; let Z = m[3].xyz; let d = normalize(Z + X * o.d.x / dot(X, X) + Y * o.d.y / dot(Y, Y)); let h = clamp(d.y, 0.0, 1.0); let N = V.lum.x;
  let s = max(dot(d, V.soleil.xyz), 0.0); var c = cielNu(d); let p = d.xz / (h + 0.18) * 1.5; let g = vec2f(bruit(p * 0.7 + 3.1), bruit(p * 0.7 + 19.7)) * 0.7; let q = vec2f(p.x * 0.85 + p.y * 0.3, p.y * 1.15 - p.x * 0.35) + g;
  let n = bruit(q) * 0.46 + bruit(q * 2.3 + g) * 0.26 + bruit(q * 5.1) * 0.15 + bruit(q * 11.0) * 0.08 + bruit(q * 23.0) * 0.05; c = mix(c, mix(mix(c, vec3f(1.0, 0.72, 0.55), 0.6), vec3f(0.93, 0.96, 1.0), smoothstep(0.05, 0.4, V.lum.w)), smoothstep(0.47, 0.80, n) * smoothstep(0.0, 0.14, h) * 0.85); c = avantTon(c) + vec3f(1.0, 0.9, 0.7) * pow(s, 5000.0) * 20.0 + vec3f(1.0, 0.8, 0.5) * pow(s, 300.0) * 0.5;
  let nu = mix(vec3f(0.010, 0.020, 0.032), vec3f(0.003, 0.008, 0.018), h) + vec3f(0.5) * step(0.9985, alea(floor(d.xz / (h + 0.3) * 260.0))) * smoothstep(0.05, 0.3, h) + vec3f(0.55, 0.6, 0.7) * smoothstep(0.99955, 0.9997, s) + vec3f(0.02, 0.03, 0.05) * pow(s, 40.0); return vec4f(ton(mix(c, nu, N)), 1.0);
}
@vertex fn halo(@builtin(vertex_index) k: u32, @builtin(instance_index) i: u32) -> C {
  let L = lampes[i]; let q = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0))[k]; let d = distance(L.p.xyz, V.oeil.xyz); let petit = L.p.w < 0.5; let r = select(0.07 + min(L.p.w, 20.0) * 0.012, 0.035, petit) * mix(1.0, 1.7, V.lum.x);
  var o: C; o.d = q; o.p = V.vp * vec4f(L.p.xyz, 1.0); o.p.z *= 1.0 + 0.12 / max(d, 0.3); o.p.x += q.x * r * V.ecran.z * 2.0 / V.ecran.x; o.p.y += q.y * r * V.ecran.z * 2.0 / V.ecran.y * select(1.0, 1.7, petit); let m = max(L.c.x, max(L.c.y, L.c.z)); o.c = L.c.rgb / max(m, 0.01) * mix(0.5, 1.0, V.lum.x) * select(1.0, 2.2, petit); if (L.d.w > 0.5) { o.p = vec4f(2.0, 2.0, 2.0, 1.0); } return o;
}
@fragment fn haloCouleur(o: C) -> @location(0) vec4f { let r = 1.0 - min(length(o.d), 1.0); return vec4f(o.c * (r * r * 0.55 + smoothstep(0.62, 0.9, r)), 0.0); }
@vertex fn eau(@builtin(vertex_index) k: u32) -> T { let c = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0))[k] * 30000.0; var o: T; o.w = vec3f(c.x, 0.0, c.y); o.p = V.vp * vec4f(o.w, 1.0); return o; }
// longues vagues molles et petites rides : rien de régulier, sinon on voit des rayures au loin
fn houle(q: vec2f) -> f32 { let g = bruit(q * 0.045) * 5.0; let a = q.x * 0.83 + q.y * 0.55; let b = q.x * 0.42 - q.y * 0.91; return bruit(vec2f(a * 0.10 + g, b * 0.045)) * 1.3 + bruit(vec2f(a * 0.31, b * 0.17 + g)) * 0.42 + bruit(q * 0.9 + g) * 0.13 + bruit(q * 2.9) * 0.03; }
fn eauEn(p: vec3f) -> vec4f {
  let t = V.oeil.xyz - p; let ds = length(t); let v = t / ds; let q = p.xz; let e2 = 0.25 + ds * 0.004; let k = 0.60 * exp(-ds / 260.0) / e2; let h0 = houle(q); let gr = vec2f(houle(q + vec2f(e2, 0.0)) - h0, houle(q + vec2f(0.0, e2)) - h0) * k; let n = normalize(vec3f(-gr.x, 1.0, -gr.y));
  let nv = max(dot(n, v), 0.0); let f = (0.03 + 0.97 * pow(1.0 - nv, 4.0)) * mix(0.55, 1.0, smoothstep(40.0, 900.0, ds)); var r = reflect(-v, n); r.y = abs(r.y); let N = V.lum.x; let h = normalize(v + V.soleil.xyz); let e = select(p.y - hauteur(p.xz), 50.0, max(abs(p.x), abs(p.z)) > sol.taille.x * 0.5 - sol.taille.y);
  var c = mix(avantTon(vec3f(0.235, 0.345, 0.50)), avantTon(cielNu(normalize(r))), f) + vec3f(1.0, 0.9, 0.7) * pow(max(dot(n, h), 0.0), 500.0) * 3.0; let ec = bruit(q * 0.6 + gr * 2.0) * 0.6 + bruit(q * 2.7) * 0.4; let blanc = smoothstep(0.55, 0.8, ec) * (smoothstep(1.4, 0.2, e) * 0.55 + smoothstep(1.15, 1.45, h0) * 0.25 * exp(-ds / 120.0)); c = mix(c, vec3f(1.6, 1.75, 1.9), blanc);
  c = mix(c, vec3f(0.002, 0.005, 0.009) + vec3f(0.01, 0.018, 0.03) * f, N) + feux(p, n, v, vec3f(0.03), vec3f(0.3), 0.25); return vec4f(ton(brume(c, p)), max(mix(mix(0.10, 0.96, 1.0 - exp(-max(e, 0.0) * 0.8)), 0.98, f), blanc));
}
// ---------- herbe : pour l'œil seulement, elle n'est pas dans la carte ; le jeu fait pousser la sienne là où le sol est peint en herbe ou en forêt ----------
struct H { @builtin(position) p: vec4f, @location(0) c: vec3f };
@vertex fn herbe(@builtin(vertex_index) k: u32, @builtin(instance_index) i: u32) -> H {
  var o: H; o.p = vec4f(2.0, 2.0, 2.0, 1.0); o.c = vec3f(0.0); let cote = HERBE; let pas = 0.4; let m = transpose(V.vp); let av = normalize(m[3].xz + vec2f(1e-5, 0.0));
  let g = floor((V.oeil.xz + av * 50.0) / pas) + vec2f(f32(i % cote), f32(i / cote)) - f32(cote / 2u); let a1 = alea(g); let a2 = alea(g + 71.7); let q = (g + vec2f(a1, a2)) * pas; let u = q / sol.taille.x + 0.5; if (any(u < vec2f(0.001)) || any(u > vec2f(0.999))) { return o; }
  let y = hauteur(q); if (y < 0.6) { return o; } let r = vec3f(q.x, y, q.y); let d = distance(r, V.oeil.xyz); let e = 1.0 - smoothstep(55.0, 95.0, d); if (e <= 0.0) { return o; }
  let b = textureSampleLevel(s1, lin, u, 0.0); let dose = smoothstep(0.12, 0.6, b.x + b.y * 0.7); if (dose < a2 || textureSampleLevel(trous, lin, u, 0.0).x < 0.5) { return o; }
  let n = normalize(textureSampleLevel(normales, lin, u, 0.0).xyz * 2.0 - 1.0); if (n.y < 0.72) { return o; }
  let t = V.dessus * vec4f(r + vec3f(0.0, 0.10, 0.0), 1.0); if (max(abs(t.x), abs(t.y)) < 0.98 && textureSampleCompareLevel(ombres, cmp, t.xy * vec2f(0.5, -0.5) + 0.5, 2, t.z) < 0.5) { return o; }      // pas d'herbe sous un plancher
  let brin = k / 9u; let s = k % 9u; let c = array<vec2f, 9>(vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(-0.6, 0.55), vec2f(-0.6, 0.55), vec2f(1.0, 0.0), vec2f(0.6, 0.55), vec2f(-0.6, 0.55), vec2f(0.6, 0.55), vec2f(0.0, 1.0))[s];
  let z = alea(g + vec2f(f32(brin) * 13.3, 5.1)); let an = (z + f32(brin) * 0.33) * 6.2832; let sens = vec2f(cos(an), sin(an)); let H0 = (0.20 + 0.30 * z) * (0.6 + 0.4 * dose) * e; let la = 0.012 + d * 0.0007;
  let vx = normalize(m[0].xyz); let w = r + vec3f(sens.x, 0.0, sens.y) * (0.10 + c.y * c.y * 0.16 * z) + vx * c.x * la + vec3f(0.0, c.y * H0 - 0.02, 0.0);
  let e4 = textureSampleLevel(climats, lin, u, 0.0); let vert = textureSampleLevel(couleurs, fin, q * 0.013, sol.ids[4].x, 6.0).rgb * (sol.teinte[20].rgb * e4.x + sol.teinte[21].rgb * e4.y + sol.teinte[22].rgb * e4.z + sol.teinte[23].rgb * e4.w + sol.teinte[24].rgb * max(1.0 - e4.x - e4.y - e4.z - e4.w, 0.0));
  let alb = mix(leSol(q, u, vec2f(0.4, 0.0), vec2f(0.0, 0.4), d).c, vert, 0.75) * mix(0.55, 1.35, c.y) * (0.85 + 0.3 * a1); o.p = V.vp * vec4f(w, 1.0); o.c = eclaire(alb, normalize(n + vec3f(sens.x, 0.0, sens.y) * 0.25), r + n * 0.15, 0.1, 0.0, false); return o;
}
@fragment fn herbeCouleur(o: H) -> @location(0) vec4f { return vec4f(ton(o.c), 1.0); }
@fragment fn eauCouleur(t: T) -> @location(0) vec4f { return eauEn(t.w); }
// ---------- routes, rails et rivières : ce que Rust fabriquera au chargement ----------
struct Vo { @builtin(position) p: vec4f, @location(0) w: vec3f, @location(1) q: vec3f };   // q : en travers en mètres, le long en mètres, demi-largeur (négative : des rails)
@vertex fn voie(@location(0) p: vec3f, @location(1) q: vec3f) -> Vo { var o: Vo; var y = p.y; if (q.z > 0.0) { y = hauteur(p.xz) + 0.05; } o.w = vec3f(p.x, y, p.z); o.q = q; o.p = V.vp * vec4f(o.w, 1.0); return o; }
@fragment fn voieCouleur(o: Vo) -> @location(0) vec4f {
  var n = normalize(cross(dpdx(o.w), dpdy(o.w))); if (n.y < 0.0) { n = -n; } let x = abs(o.q.x); let g = bruit(o.w.xz * 1.7) * 0.5 + bruit(o.w.xz * 9.0) * 0.5; let fl = fwidth(o.q.x) + 0.01;
  if (o.q.z > 0.0) { let bord = o.q.z - x; if (bord < 0.35 * g) { discard; } var c = vec3f(0.085, 0.085, 0.09) * (0.75 + 0.5 * g); let tr = smoothstep(0.10 + fl, 0.10, x) * step(fract(o.q.y / 6.0), 0.55) * smoothstep(0.25, 0.6, g); c = mix(c, vec3f(0.42, 0.33, 0.10), tr * 0.7); return vec4f(ton(eclaire(c, n, o.w, 0.2, 0.0, false)), 1.0); }
  if (x > -o.q.z - 0.5 * g) { discard; } var c = vec3f(0.16, 0.15, 0.14) * (0.6 + 0.8 * g); var li = 0.1; var me = 0.0; if (x < 1.3 && fract(o.q.y / 0.65) < 0.4) { c = vec3f(0.10, 0.065, 0.04) * (0.7 + 0.6 * g); } let k = smoothstep(0.06 + fl, 0.05, abs(x - 0.75)); c = mix(c, vec3f(0.30, 0.27, 0.25), k); li = mix(li, 0.6, k); me = k * 0.7; return vec4f(ton(eclaire(c, n, o.w, li, me, false)), 1.0);
}
@fragment fn rivCouleur(o: Vo) -> @location(0) vec4f { return eauEn(o.w); }
@vertex fn riviere(@location(0) p: vec3f, @location(1) q: vec3f) -> Vo { var o: Vo; o.w = p; o.q = q; o.p = V.vp * vec4f(p, 1.0); return o; }
