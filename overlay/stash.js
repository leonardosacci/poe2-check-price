// Baú, inventário e janelas de recompensa: acha as casas, decide quais têm item e reconhece o item pelo ícone.
// Ideias adaptadas do Exalt Eye (MIT, github.com/exalteye-poe2/exalt-eye):
//  - comparação por correlação normalizada (ignora brilho/contraste, que no jogo é diferente do ícone do site),
//    com os cantos do número da pilha e do tier (I/II/III) fora da conta;
//  - casa vazia = escura e lisa; "fantasma" (arte apagada de casa vazia nas abas especiais) = sem pixels claros;
//  - únicos de várias casas comparados na área toda, com gama (a arte no jogo é mais escura) e exigindo
//    folga sobre o segundo colocado (melhor não mostrar nada do que mostrar um "Mageblood" falso);
//  - Lesser/Greater/Perfect têm o mesmo ícone: decide pelo número romano no canto.
const { readLevel } = require('./digitos');
const S = 32, C = 8; // tamanho do vetor fino e do grosso (triagem)
const NAVY = [5, 6, 30]; // fundo azul da casa (medido em prints reais)

// pedaço da tela (BGRA) -> RGB float n×n, média de cada bloco
function grab(fr, r, n) {
  const W = fr.width, H = fr.height, d = fr.data, out = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) {
    const y0 = Math.max(0, Math.floor(r.y + (j * r.h) / n)), y1 = Math.min(H, Math.max(y0 + 1, Math.floor(r.y + ((j + 1) * r.h) / n)));
    for (let i = 0; i < n; i++) {
      const x0 = Math.max(0, Math.floor(r.x + (i * r.w) / n)), x1 = Math.min(W, Math.max(x0 + 1, Math.floor(r.x + ((i + 1) * r.w) / n)));
      let R = 0, G = 0, B = 0, c = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = (y * W + x) * 4; B += d[k]; G += d[k + 1]; R += d[k + 2]; c++; }
      const o = (j * n + i) * 3; if (c) { out[o] = R / c; out[o + 1] = G / c; out[o + 2] = B / c; }
    }
  }
  return out;
}
// ícone com transparência -> RGB n×n sobre o fundo azul da casa
function iconRGB(img, n) {
  const W = img.width, H = img.height, d = img.data, out = new Uint8Array(n * n * 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const y0 = Math.floor((j * H) / n), y1 = Math.max(y0 + 1, Math.floor(((j + 1) * H) / n)), x0 = Math.floor((i * W) / n), x1 = Math.max(x0 + 1, Math.floor(((i + 1) * W) / n));
    let R = 0, G = 0, B = 0, c = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = (y * W + x) * 4, a = d[k + 3] / 255; B += d[k] * a + NAVY[2] * (1 - a); G += d[k + 1] * a + NAVY[1] * (1 - a); R += d[k + 2] * a + NAVY[0] * (1 - a); c++; }
    const o = (j * n + i) * 3; out[o] = R / c; out[o + 1] = G / c; out[o + 2] = B / c;
  }
  return out;
}
const down = (rgb, n, m) => { const out = new Float32Array(m * m * 3), f = n / m; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) for (let c = 0; c < 3; c++) { let s = 0, k = 0; for (let y = Math.floor(j * f); y < Math.floor((j + 1) * f); y++) for (let x = Math.floor(i * f); x < Math.floor((i + 1) * f); x++) { s += rgb[(y * n + x) * 3 + c]; k++; } out[(j * m + i) * 3 + c] = s / k; } return out; };
// fora da conta: número da pilha (em cima à esquerda) e tier (embaixo à direita)
const maskOf = (n) => { const m = new Uint8Array(n * n * 3); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const off = (y < n * 11 / 32 && x < n * 13 / 32) || (y >= n * 23 / 32 && x >= n * 21 / 32); for (let c = 0; c < 3; c++) m[(y * n + x) * 3 + c] = off ? 0 : 1; } return m; };
const M32 = maskOf(S), M8 = maskOf(C);
// itens com numeral romano comprido (XVIII ocupa mais da metade de baixo da casa)
const L32 = M32.slice(); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (y >= S * 0.58 && y < S * 0.88 && x >= S * 0.36) for (let c = 0; c < 3; c++) L32[(y * S + x) * 3 + c] = 0;
function unit(v, m) {
  const o = new Float32Array(v.length); let s = 0, k = 0;
  for (let i = 0; i < v.length; i++) if (!m || m[i]) { s += v[i]; k++; }
  const mean = s / k; let nn = 0;
  for (let i = 0; i < v.length; i++) if (!m || m[i]) { o[i] = v[i] - mean; nn += o[i] * o[i]; }
  nn = Math.sqrt(nn) || 1; for (let i = 0; i < v.length; i++) o[i] /= nn; return o;
}
// únicos: fundo vermelho de recompensa vira azul, gama (raiz) para clarear as sombras
function noRed(rgb) {
  const v = Float32Array.from(rgb);
  for (let i = 0; i < v.length; i += 3) { const r = v[i], g = v[i + 1], b = v[i + 2]; if (r >= 25 && r < 95 && g < 40 && b < 40 && r > g + 18 && r > b + 18) { v[i] = NAVY[0]; v[i + 1] = NAVY[1]; v[i + 2] = NAVY[2]; } }
  return v;
}
const uvec = (rgb) => unit(noRed(rgb).map(Math.sqrt), null);
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

// Banco de vetores dos ícones (refeito quando chegam ícones novos)
function bank(icons, isUnique) {
  if (icons._bank && icons._bank.n === icons.size) return icons._bank;
  const st = [], un = new Map(), lv = new Map();
  for (const [name, e] of icons.db) {
    if (!e.c) continue; const rgb = Float32Array.from(e.c);
    if (isUnique(name)) { const k = e.w + 'x' + e.h; if (!un.has(k)) un.set(k, []); un.get(k).push({ name, rgb: noRed(rgb), v: uvec(rgb), g: uvec(down(rgb, S, 12)) }); }
    else if (e.w === 1 && e.h === 1 && LEVEL.test(name)) { const b = name.replace(LEVEL, ''); if (lv.has(b)) lv.get(b).names.push(name); else { const t = { name, names: [name], v: unit(rgb, L32), g: unit(down(rgb, S, C), M8), long: true }; lv.set(b, t); st.push(t); } }
    else if (e.w === 1 && e.h === 1) st.push({ name, v: unit(rgb, M32), g: unit(down(rgb, S, C), M8) });
  }
  icons._bank = { n: icons.size, st, un }; return icons._bank;
}

// estatísticas da casa: contraste, fração de pixels claros, p95 (sem a borda)
function stats(rgb, n) {
  const g = []; for (let y = 3; y < n - 3; y++) for (let x = 3; x < n - 3; x++) { const o = (y * n + x) * 3; g.push((rgb[o] + rgb[o + 1] + rgb[o + 2]) / 3); }
  const m = g.reduce((a, b) => a + b, 0) / g.length, sd = Math.sqrt(g.reduce((a, b) => a + (b - m) * (b - m), 0) / g.length);
  const br = g.filter((v) => v > 90).length / g.length; g.sort((a, b) => a - b);
  return { sd, br, p95: g[Math.floor(g.length * 0.95)] };
}
const occupied = (s) => s.sd > 8 || s.br > 0.04;
const ghost = (s, name) => (/^Essence of /i.test(name || '') ? s.br < 0.03 && s.p95 < 90 : /^Omen of /i.test(name || '') ? s.br < 0.005 && s.p95 < 90 : s.br < 0.005 && s.p95 < 60);

// I / II / III no canto de baixo à direita: 0 (base), 2 (Greater), 3 (Perfect)
// só vale traço cheio, de largura parecida e com o mesmo espaço entre eles: qualquer outra coisa clara no canto
// (brilho do ícone, texto por cima) já fez um Exalted comum passar por Perfect
function tierStrokes(fr, r) {
  const x0 = Math.round(r.x + r.w * 0.62), y0 = Math.round(r.y + r.h * 0.7), x1 = Math.round(r.x + r.w), y1 = Math.round(r.y + r.h), W = fr.width, d = fr.data;
  const k = Math.max(1, (y1 - y0) * 0.27), G = []; let cur = null;
  for (let x = x0; x < x1; x++) {
    let c = 0, t = 1e9, b = -1; for (let y = y0; y < y1; y++) { const i = (y * W + x) * 4; if ((d[i] + d[i + 1] + d[i + 2]) / 3 > 150) { c++; if (y < t) t = y; b = y; } }
    if (c < k) { cur = null; continue; }
    if (!cur) G.push(cur = { x, w: 0, c: 0, t: 1e9, b: -1 }); cur.w++; cur.c = Math.max(cur.c, c); cur.t = Math.min(cur.t, t); cur.b = Math.max(cur.b, b);
  }
  if (G.length !== 2 && G.length !== 3) return 0;
  const gaps = G.slice(1).map((g, i) => (g.x + g.w / 2 - G[i].x - G[i].w / 2) / r.w), tol = Math.max(0.025, 1.6 / r.w);
  const ok = G.every((g) => g.c >= 0.88 * (g.b - g.t + 1) && g.w <= Math.max(2, r.w * 0.07)) && gaps.every((g) => g > 0.065 && g < 0.125) && Math.max(...gaps) - Math.min(...gaps) <= tol;
  return ok ? G.length : 0;
}
const TIERS = /^(Lesser|Greater|Perfect) /i, LEVEL = / \(Level (\d+)\)$/;
const FOTO = { blur: 1, min: 0.65, folga: 0.12 };
function resolveTier(names, fr, r, foto) {
  // gemas brutas e Flux: a mesma arte em todos os níveis; vale o numeral romano do canto. Ilegível = sem preço
  if (LEVEL.test(names[0])) { const n = readLevel(fr, r, foto ? FOTO : {}); return (n && names.find((x) => +x.match(LEVEL)?.[1] === n)) || null; }
  if (names.length === 1) return names[0];
  const bases = new Set(names.map((n) => n.replace(TIERS, '')));
  if (bases.size !== 1) return names[0];
  const want = { 3: 'Perfect ', 2: 'Greater ', 0: '', 1: '' }[foto ? readLevel(fr, r, { ...FOTO, n: 3 }) : tierStrokes(fr, r)];
  return names.find((n) => (want ? n.startsWith(want) : !TIERS.test(n))) || names[0];
}
// recortes: a casa inteira, sem a faixa de baixo, e três margens (o ícone ocupa a casa de jeitos diferentes)
// a casa pode estar alguns px fora: testa pequenos deslocamentos da casa inteira
const crops = (r, wide) => { const j = Math.max(2, Math.round(r.w * 0.045)), out = [], J = wide ? [-2 * j, -j, 0, j, 2 * j] : [-j, 0, j];
  for (const dy of J) for (const dx of J) { const q = { x: r.x + dx, y: r.y + dy, w: r.w, h: r.h }; out.push(q, { ...q, h: q.h * 0.8, bottom: true }); }
  return [...out, ...[0.05, 0.11, 0.18].map((f) => ({ x: r.x + r.w * f, y: r.y + r.h * f, w: r.w * (1 - 2 * f), h: r.h * (1 - 2 * f) }))]; };

// recorte com fração de pixel (o grab arredonda, e meio pixel já embaralha runas parecidas)
function grabF(fr, r, n) {
  const W = fr.width, H = fr.height, d = fr.data, out = new Float32Array(n * n * 3), K = 2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = (j * n + i) * 3;
    for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) {
      const x = r.x + ((i + (b + 0.5) / K) * r.w) / n - 0.5, y = r.y + ((j + (a + 0.5) / K) * r.h) / n - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      if (x0 < 0 || y0 < 0 || x0 + 1 >= W || y0 + 1 >= H) continue; const p = (y0 * W + x0) * 4, q = p + W * 4;
      for (let c = 0; c < 3; c++) out[o + 2 - c] += ((d[p + c] * (1 - fx) + d[p + 4 + c] * fx) * (1 - fy) + (d[q + c] * (1 - fx) + d[q + 4 + c] * fx) * fy) / (K * K);
    } }
  return out;
}
function refine(fr, r, list) {
  const best = new Map(list.map((t) => [t, -1])); let at = null, top = -1;
  const run = (dx, dy, k) => { const w = r.w * k, v = grabF(fr, { x: r.x + (r.w - w) / 2 + dx * r.w, y: r.y + (r.h - w) / 2 + dy * r.h, w, h: w }, S), a = unit(v, M32), b = list.some((t) => t.long) ? unit(v, L32) : null;
    for (const t of list) { const s = dot(t.v, t.long ? b : a); if (s > best.get(t)) best.set(t, s); if (s > top) { top = s; at = [dx, dy, k]; } } };
  for (const k of [0.82, 0.91, 1]) for (let y = -0.06; y < 0.07; y += 0.03) for (let x = -0.06; x < 0.07; x += 0.03) run(x, y, k);
  const [x0, y0, k0] = at; for (const k of [k0 - 0.03, k0, k0 + 0.03]) for (const y of [-0.015, 0, 0.015]) for (const x of [-0.015, 0, 0.015]) run(x0 + x, y0 + y, k);
  return [...best].sort((a, b) => b[1] - a[1]);
}

// moedas e afins (1 casa): melhor ícone acima de 0.75
// Nota baixa só vale com folga sobre o 2º de arte diferente: um item que não está na lista (nota 0,76, 2º com 0,70)
// já virou "Mirror of Kalandra"
function matchStack(fr, r, B, thr = 0.75) {
  const best = new Map();
  for (const c of crops(r, B.wide)) {
    let rgb = grab(fr, c.bottom ? { ...c, h: c.h / 0.8 } : c, S);
    if (c.bottom) { rgb = Float32Array.from(rgb); for (let y = Math.floor(S * 0.8); y < S; y++) for (let x = 0; x < S; x++) for (let k = 0; k < 3; k++) rgb[(y * S + x) * 3 + k] = NAVY[k]; }
    const v = unit(rgb, M32), g = unit(down(rgb, S, C), M8); let vl = null;
    const short = B.st.map((t) => [dot(t.g, g), t]).sort((a, b) => b[0] - a[0]).slice(0, 24);
    for (const [, t] of short) { const d = dot(t.v, t.long ? (vl = vl || unit(rgb, L32)) : v); if (!(best.get(t) >= d)) best.set(t, d); }
  }
  const L = [...best].sort((a, b) => b[1] - a[1]); if (!L.length || L[0][1] < thr) return null;
  const [t0, top] = L[0], tie = L.filter(([t, d]) => d >= top - 0.005 && (t === t0 || dot(t.v, t0.v) > 0.97)).map(([t]) => t), second = L.find(([t]) => dot(t.v, t0.v) < 0.9);
  if (second && top - second[1] < (0.82 - top) * 1.3) return null;
  // artes irmãs (runas só mudam o risco do meio): decide com alinhamento fino, igual para todas
  const kin = L.filter(([t, d]) => d >= top - 0.08 && (t === t0 || dot(t.v, t0.v) > 0.8)).slice(0, 8);
  if (kin.length > tie.length) {
    const f = refine(fr, r, kin.map(([t]) => t)), w = f[0][1], same = f.filter(([t, d]) => d >= w - 0.004 && (t === f[0][0] || dot(t.v, f[0][0].v) > 0.97)).map(([t]) => t);
    const nm = resolveTier(same.flatMap((t) => t.names || [t.name]), fr, r, B.wide); return nm ? { name: nm, score: Math.max(top, w) } : null;
  }
  const name = resolveTier(tie.flatMap((t) => t.names || [t.name]), fr, r, B.wide);
  return name ? { name, score: top } : null;
}
// Forgemarks (arte escura sobre o azul) ficam abaixo de 0.75 mesmo alinhados: segunda tentativa só com eles
function forge(fr, r, B, o) {
  if (!o.typeOf) return null; const st = B.st.filter((t) => o.typeOf(t.name) === 'Forgemarks');
  return st.length ? matchStack(fr, r, { st }, 0.68) : null;
}
// nota mínima e folga sobre o 2º único. Em telas reais os certos ficam de 0,76 para cima, mesmo com uma etiqueta
// tapando parte da arte; armas comuns e pares de casas parecidos com um único ficam até 0,61
function bar(w, h, px) {
  let m = w === 1 && h === 1 ? 0.12 : w === 1 && h === 2 ? 0.28 : 0.14; if (px < 64) m = Math.max(0.08, m - 0.02);
  return [w * h === 1 ? 0.66 : 0.7, m];
}
// azul contra amarelo, ponto a ponto: um anel comum com o mesmo formato e as cores trocadas já deu 0,80 de nota
// (-0,28 aqui; os certos dão 0,69 ou mais)
function hue(a, b) {
  const v = (x) => { const o = new Float32Array(x.length / 3); let m = 0; for (let i = 0; i < o.length; i++) { o[i] = x[i * 3] - x[i * 3 + 2]; m += o[i] / o.length; } let s = 0; for (let i = 0; i < o.length; i++) { o[i] -= m; s += o[i] * o[i]; } s = Math.sqrt(s) || 1; return o.map((q) => q / s); };
  return dot(v(a), v(b));
}
// nota um pouco baixa (etiqueta por cima, arte cortada) só com as cores batendo bem
const good = (u, t, m) => u.score - u.second >= m && (u.score >= t || (u.score >= 0.62 && u.hue >= 0.65));
function matchUnique(fr, r, list) {
  if (!list?.length) return null;
  const rgb = grab(fr, r, S), v = uvec(rgb), g = uvec(down(rgb, S, 12));
  const short = list.map((t) => [dot(t.g, g), t]).sort((a, b) => b[0] - a[0]).slice(0, 12);
  const q = noRed(rgb), one = Math.abs(r.w / r.h - 1) < 0.1 && r.w < fr.height * 0.08;
  const sc = short.map(([, t]) => [t, dot(t.v, v)]).map(([t, d]) => { const u = t.rgb ? hue(q, t.rgb) : 1; return [one && u < 0.3 ? 0 : d, t.name, u]; }).sort((a, b) => b[0] - a[0]);
  const second = sc.find((x) => x[1] !== sc[0][1]);
  return { name: sc[0][1], score: sc[0][0], hue: sc[0][2], second: second ? second[0] : 0 };
}

// ---------- casas
const isSlotBg = (B, G, R) =>
  (B >= 17 && B < 115 && B - R >= 12 && B - G >= 8 && R < 48) || // azul (item normal)
  (R >= 28 && R < 75 && G < 20 && B < 20 && R - G > 22 && R - B > 22) || // vermelho (recompensa)
  (R >= 42 && R < 118 && G >= 26 && G < 78 && B < 48 && R - G > 14 && G - B > 8); // marrom (único)
function regions(W, H) {
  return { stash: { x: 0, y: 0.105 * H, w: Math.min(0.52 * W, 0.63 * H), h: (0.86 - 0.105) * H }, inv: { x: W - 0.71 * H, y: 0.52 * H, w: 0.71 * H, h: 0.345 * H } };
}
const inside = (b, r) => b.x + b.w / 2 >= r.x && b.x + b.w / 2 <= r.x + r.w && b.y + b.h / 2 >= r.y && b.y + b.h / 2 <= r.y + r.h;
// máscara do fundo de casa em resolução reduzida (st px por ponto)
function bgMask(fr, st, test = isSlotBg) {
  const W = fr.width, H = fr.height, d = fr.data, mw = Math.floor(W / st), mh = Math.floor(H / st), m = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { const k = ((y * st) * W + x * st) * 4; if (test(d[k], d[k + 1], d[k + 2])) m[y * mw + x] = 1; }
  return { m, mw, mh };
}
function close(m, mw, mh, k) { // dilata e erode (fecha os buracos que a arte do ícone faz no fundo)
  const pass = (src, fn) => { const h = new Uint8Array(mw * mh), o = new Uint8Array(mw * mh), r = k >> 1;
    for (let y = 0; y < mh; y++) { let s = 0; for (let x = -r; x < mw + r; x++) { if (x + r < mw && x + r >= 0) s += src[y * mw + x + r]; if (x - r - 1 >= 0 && x - r - 1 < mw) s -= src[y * mw + x - r - 1]; if (x >= 0 && x < mw) h[y * mw + x] = fn(s, Math.min(mw - 1, x + r) - Math.max(0, x - r) + 1) ? 1 : 0; } }
    for (let x = 0; x < mw; x++) { let s = 0; for (let y = -r; y < mh + r; y++) { if (y + r < mh && y + r >= 0) s += h[(y + r) * mw + x]; if (y - r - 1 >= 0 && y - r - 1 < mh) s -= h[(y - r - 1) * mw + x]; if (y >= 0 && y < mh) o[y * mw + x] = fn(s, Math.min(mh - 1, y + r) - Math.max(0, y - r) + 1) ? 1 : 0; } }
    return o; };
  return pass(pass(m, (s) => s > 0), (s, a) => s === a);
}
function comps(m, mw, mh) {
  const lab = new Int32Array(mw * mh).fill(-1), out = [];
  for (let p = 0; p < mw * mh; p++) {
    if (!m[p] || lab[p] >= 0) continue; const q = [p]; lab[p] = out.length; let x0 = mw, y0 = mh, x1 = 0, y1 = 0, a = 0;
    while (q.length) { const c = q.pop(), x = c % mw, y = (c / mw) | 0; a++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const n of [c - 1, c + 1, c - mw, c + mw]) { if (n < 0 || n >= mw * mh || (n % mw !== x && Math.abs((n % mw) - x) !== 1) || !m[n] || lab[n] >= 0) continue; lab[n] = out.length; q.push(n); } }
    out.push({ x0, y0, x1: x1 + 1, y1: y1 + 1, a });
  }
  return out;
}
// separa uma mancha nas faixas sem fundo de casa (os vãos entre as casas das abas especiais)
function splitGaps(raw, mw, b, minGap) {
  const cut = (lo, hi, frac) => { const out = []; let s = lo, gap = 0;
    for (let i = lo; i < hi; i++) { if (frac(i) < 0.04) gap++; else { if (gap >= minGap && i - gap > s) { out.push([s, i - gap]); s = i; } else if (gap >= minGap) s = i; gap = 0; } }
    out.push([s, hi - gap]); return out.filter(([a, z]) => z - a >= minGap * 2); };
  const res = [];
  for (const [x0, x1] of cut(b.x0, b.x1, (x) => { let c = 0; for (let y = b.y0; y < b.y1; y++) c += raw[y * mw + x]; return c / (b.y1 - b.y0); }))
    for (const [y0, y1] of cut(b.y0, b.y1, (y) => { let c = 0; for (let x = x0; x < x1; x++) c += raw[y * mw + x]; return c / (x1 - x0); }))
      res.push({ x0, y0, x1, y1 });
  return res;
}
// grade dentro de uma área de casas encostadas (aba comum, inventário). A área cobre casas inteiras, então o lado
// da casa é a largura dividida por um número inteiro que também feche na altura; entre os que fecham, fica o que
// alinha as linhas mais fortes. Medida com fração de pixel: em 12 casas, 1 px de erro já desloca meia arte.
function gridIn(fr, r0, lo, hi, prefer) {
  const W = fr.width, H = fr.height, d = fr.data, pad = Math.round(lo * 0.25);
  const X0 = Math.max(0, Math.round(r0.x) - pad), Y0 = Math.max(0, Math.round(r0.y) - pad), w = Math.min(W - 1, Math.round(r0.x + r0.w) + pad) - X0, h = Math.min(H - 1, Math.round(r0.y + r0.h) + pad) - Y0;
  const gray = (x, y) => { const k = (y * W + x) * 4; return d[k] + d[k + 1] + d[k + 2]; };
  const col = new Float32Array(w), row = new Float32Array(h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const g = gray(X0 + x, Y0 + y); col[x] += Math.min(90, Math.abs(gray(X0 + x + 1, Y0 + y) - g)); row[y] += Math.min(90, Math.abs(gray(X0 + x, Y0 + y + 1) - g)); }
  for (let i = 0; i < w; i++) col[i] /= h * 3; for (let i = 0; i < h; i++) row[i] /= w * 3;
  const mean = (p) => p.reduce((a, b) => a + b, 0) / p.length, mc = 3 * mean(col), mr = 3 * mean(row);
  // força da linha em volta de i, com fração de pixel (um máximo de ±1 px empatava e a grade saía 2 px acima)
  const at = (p, i) => { const a = Math.floor(i), f = i - a; return (p[a] || 0) * (1 - f) + (p[a + 1] || 0) * f; }, line = (p, i) => at(p, i - 0.7) + at(p, i) + at(p, i + 0.7);
  // melhor começo para n casas de lado c, perto do começo da mancha
  const fit = (p, m, n, c, start) => { let best = [-1e9, 0]; const R = c * (n >= 6 ? 0.5 : 0.22); // mancha grande pode começar com uma casa cortada ou um pedaço da moldura
    for (let o = start - R; o <= start + R; o += 0.5) { let s = 0, k = 0; for (let i = 0; i <= n; i++) { const q = o + i * c; if (q < 0 || q >= p.length) continue; s += line(p, q); k++; } if (k > n * 0.8 && s / k - m > best[0]) best = [s / k - m, o]; }
    return best; };
  let best = null;
  for (let nx = Math.max(1, Math.ceil(r0.w / hi - 0.25)); nx <= r0.w / lo + 0.25; nx++) for (let ny = Math.max(1, Math.ceil(r0.h / hi - 0.25)); ny <= r0.h / lo + 0.25; ny++) {
    const a = r0.w / nx, b = r0.h / ny; if (Math.abs(a - b) > 0.5 * Math.max(a, b) / Math.min(nx, ny) || a < lo * 0.95 || a > hi * 1.05) continue;
    const big = nx >= ny ? [a, nx] : [b, ny], tol = Math.min(0.06, 0.25 / big[1]);
    for (let c = big[0] * (1 - tol); c <= big[0] * (1 + tol); c += Math.max(0.05, big[0] * 0.002)) {
      if (Math.abs(nx * c - r0.w) > c * 0.4 || Math.abs(ny * c - r0.h) > c * 0.4) continue;
      const fx = fit(col, mc, nx, c, r0.x - X0 + (r0.w - nx * c) / 2), fy = fit(row, mr, ny, c, r0.y - Y0 + (r0.h - ny * c) / 2);
      const s = fx[0] + fy[0] - (prefer ? 25 * Math.abs(c / prefer - 1) : 0);
      if (!best || s > best.s) best = { s, x: X0 + fx[1] + 1, y: Y0 + fy[1] + 1, c, cols: nx, rows: ny };
    }
  }
  // aba quádrupla: se no meio de cada casa também há linha, a casa é a metade
  if (best && best.c / 2 >= lo && best.cols >= 4 && best.rows >= 4) { const c = best.c / 2, a = fit(col, mc, best.cols * 2, c, best.x - X0 - 1), b = fit(row, mr, best.rows * 2, c, best.y - Y0 - 1);
    if (a[0] + b[0] > 0.8 * (best.s + (prefer ? 25 * Math.abs(best.c / prefer - 1) : 0))) best = { s: a[0] + b[0], x: X0 + a[1] + 1, y: Y0 + b[1] + 1, c, cols: best.cols * 2, rows: best.rows * 2 }; }
  return best;
}

// foto: as linhas da grade somem no desfoque e a arte pode cobrir a beirada da mancha. Testa algumas grades
// (tamanho da casa e de que lado encosta) e fica com a que mais tem casas parecidas com itens conhecidos
function gridByItems(fr, r, cell, B) {
  const like = (x, y, c) => { const rgb = grab(fr, { x, y, w: c, h: c }, S); if (!occupied(stats(rgb, S))) return null; const g = unit(down(rgb, S, C), M8), v = unit(rgb, M32); let t = B.st.map((q) => [dot(q.g, g), q]).sort((p, q) => q[0] - p[0]).slice(0, 6), m = 0; for (const [, q] of t) m = Math.max(m, dot(q.v, v)); return m; };
  const nxs = new Set(), nys = new Set(); for (const k of [-0.35, 0, 0.35]) { nxs.add(Math.max(1, Math.round((r.w + 2) / cell + k))); nys.add(Math.max(1, Math.round((r.h + 2) / cell + k))); }
  const cs = new Set([cell]); for (const n of nxs) cs.add((r.w + 2) / n); for (const n of nys) cs.add((r.h + 2) / n);
  const test = (x0, y0, c, nx, ny) => { let s = 0, k = 0; const step = Math.max(1, Math.round(Math.sqrt((nx * ny) / 14))); for (let j = 0; j < ny; j += step) for (let i = (j / step) % step; i < nx; i += step) { const m = like(x0 + i * c, y0 + j * c, c); if (m != null) { s += m; k++; } } return k ? s / k : 0; };
  let best = null;
  for (const c of cs) { if (Math.abs(c / cell - 1) > 0.09) continue;
    const nx = Math.max(1, Math.round((r.w + 2) / c + 0.12)), ny = Math.max(1, Math.round((r.h + 2) / c + 0.12));
    for (const x of new Set([r.x - 1, r.x + r.w + 1 - nx * c])) for (const y of new Set([r.y - 1, r.y + r.h + 1 - ny * c])) { const s = test(x, y, c, nx, ny); if (!best || s > best.s) best = { s, x, y, c, cols: nx, rows: ny }; } }
  if (!best) return null;
  for (const d of [0.05, 0.02]) for (const [dx, dy, dc] of [[-d, 0, 0], [d, 0, 0], [0, -d, 0], [0, d, 0], [0, 0, -d / 5], [0, 0, d / 5]]) { const c = best.c * (1 + dc), x = best.x + dx * c, y = best.y + dy * c, s = test(x, y, c, best.cols, best.rows); if (s > best.s) best = { ...best, s, x, y, c }; }
  return best;
}

// frame BGRA; icons: Icons; o.isUnique(nome); o.skip: áreas já lidas (Ritual). Devolve itens reconhecidos.
function scanSlots(frame, icons, o = {}) {
  const W = frame.width, H = frame.height, sc = o.scale || H / 1440, st = 2;
  const isU = o.isUnique || (() => false), B = o.isBg ? { ...bank(icons, isU), wide: true } : bank(icons, isU), RG = regions(W, H);
  const { m: raw, mw, mh } = bgMask(o.mask || frame, st, o.isBg); // foto (versão web): máscara numa cópia suavizada, com outra régua de cor
  const closed = close(raw, mw, mh, Math.max(3, Math.round((10 * sc) / st) | 1));
  const blobs = comps(closed, mw, mh).filter((b) => (b.x1 - b.x0) * st >= 34 * sc && (b.y1 - b.y0) * st >= 34 * sc && b.a >= (o.fill || 0.35) * (b.x1 - b.x0) * (b.y1 - b.y0));
  let rects = [];
  // (na foto, uma casa só com a arte cobrindo quase tudo não pode ser partida ao meio)
  const lone = (b) => o.isBg && (b.x1 - b.x0) * st < H * 0.068 && (b.y1 - b.y0) * st < H * 0.068;
  for (const b of blobs) for (const s of lone(b) ? [b] : splitGaps(raw, mw, b, Math.max(2, Math.round((6 * sc) / st))))
    rects.push({ x: s.x0 * st, y: s.y0 * st, w: (s.x1 - s.x0) * st, h: (s.y1 - s.y0) * st });
  rects = rects.filter((r) => r.w >= 34 * sc && r.h >= 34 * sc && r.w < W * 0.95 && r.h < H * 0.95 && !(o.skip || []).some((s) => inside(r, s)));
  // tamanho de uma casa: o mais comum entre as manchas pequenas e quadradas
  const sq = rects.filter((r) => r.w / r.h > 0.8 && r.w / r.h < 1.25 && r.w < 110 * sc).map((r) => (r.w + r.h) / 2).sort((a, b) => a - b);
  // (aba especial). Com poucas manchas parecidas, vale o tamanho padrão do jogo: 1/20 da altura da tela
  const med = sq[Math.floor(sq.length / 2)] || 0, unitC = H * 0.05;
  const cell0 = med > H * 0.043 && sq.filter((v) => Math.abs(v / med - 1) < 0.08).length >= 6 ? med : unitC;
  // encaixa cada casa avulsa no tamanho padrão, na posição com mais fundo de casa (o ícone que encosta na
  // borda esconde o fundo e a mancha sai cortada ou deslocada)
  const ii = new Float64Array((mw + 1) * (mh + 1));
  for (let y = 0; y < mh; y++) { let row = 0; for (let x = 0; x < mw; x++) { row += raw[y * mw + x]; ii[(y + 1) * (mw + 1) + x + 1] = ii[y * (mw + 1) + x + 1] + row; } }
  const navy = (x, y, w, h) => { const a = Math.max(0, Math.round(x / st)), b = Math.max(0, Math.round(y / st)), c = Math.min(mw, Math.round((x + w) / st)), d = Math.min(mh, Math.round((y + h) / st)); if (c <= a || d <= b) return 0; return (ii[d * (mw + 1) + c] - ii[b * (mw + 1) + c] - ii[d * (mw + 1) + a] + ii[b * (mw + 1) + a]) / ((c - a) * (d - b)); };
  const snapped = [];
  for (const r of rects) {
    if (r.w > cell0 * 1.45 || r.h > cell0 * 1.45) { snapped.push(r); continue; }
    let best = null; const R0 = Math.round(cell0 * 0.4);
    for (let dy = -R0; dy <= R0; dy += 2) for (let dx = -R0; dx <= R0; dx += 2) {
      const x = r.x + (r.w - cell0) / 2 + dx, y = r.y + (r.h - cell0) / 2 + dy;
      // a casa tem que conter a mancha quase toda
      const ov = Math.max(0, Math.min(x + cell0, r.x + r.w) - Math.max(x, r.x)) * Math.max(0, Math.min(y + cell0, r.y + r.h) - Math.max(y, r.y));
      if (ov < r.w * r.h * 0.85) continue;
      const f = navy(x, y, cell0, cell0) - 0.6 * navy(x - 6 * sc, y - 6 * sc, cell0 + 12 * sc, cell0 + 12 * sc) + 0.6 * navy(x, y, cell0, cell0);
      if (!best || f > best.f + 1e-9) best = { f, x, y };
    }
    const b = best ? { x: best.x, y: best.y, w: cell0, h: cell0 } : r;
    if (!snapped.some((q) => Math.abs(q.x - b.x) < cell0 * 0.4 && Math.abs(q.y - b.y) < cell0 * 0.4)) snapped.push(b);
  }
  rects = snapped;
  const items = [], where = (b) => (inside(b, RG.inv) ? 'inv' : inside(b, RG.stash) ? 'stash' : 'reward');
  const push = (name, score, box, w, h) => items.push({ name, score, dd: 1 - score, box, w, h, where: where(box) });
  const dbg = [];
  for (const r of rects) {
    const big = r.w > cell0 * 1.45 || r.h > cell0 * 1.45;
    // mancha pequena (um item ou poucos encostados) tem casas do tamanho padrão; só uma aba inteira pode ser a quádrupla
    const tab = r.w > cell0 * 3.5 && r.h > cell0 * 3.5, g = big && o.isBg ? gridByItems(frame, r, cell0, B) : big ? gridIn(frame, r, cell0 * (tab ? 0.45 : 0.8), cell0 * (tab ? 1.3 : 1.2), cell0) : null;
    if (g && g.cols * g.rows > 1) { dbg.push({ ...r, grid: g }); scanGrid(frame, g, B, push, o); continue; }
    dbg.push(r);
    // casa avulsa (aba especial, recompensa, inventário com vãos): 1 casa ou um item de várias casas
    const fw = Math.max(1, Math.round(r.w / cell0)), fh = Math.max(1, Math.round(r.h / cell0));
    const s = stats(grab(frame, r, S), S); if (!occupied(s)) continue;
    if (fw === 1 && fh === 1) {
      const m = matchStack(frame, r, B) || forge(frame, r, B, o); if (m && !ghost(s, m.name)) { push(m.name, m.score, r, 1, 1); continue; }
    }
    const u = matchUnique(frame, r, B.un.get(fw + 'x' + fh)), [t, mg] = bar(fw, fh, r.w / fw);
    // anel ou joia solto fora do baú e do inventário: um brilho do cenário já virou "Blackflame", então exige mais
    const loose = fw * fh === 1 && where(r) === 'reward' ? 0.7 : 0;
    if (u && u.score >= loose && good(u, t, mg) && !ghost(s)) { push(u.name, u.score, r, fw, fh); continue; }
    // itens encostados (comum no inventário) viram uma mancha só, baixa demais para achar a grade: divide pelas casas
    if (fw * fh > 1) { const c = (r.w + r.h) / (fw + fh); scanGrid(frame, { x: r.x, y: r.y, c, cols: fw, rows: fh }, B, push, o); }
  }
  return { items, comps: rects.length, list: o.debug ? dbg : undefined, cell: cell0 };
}
// aba comum: cada casa da grade; primeiro os únicos de várias casas (área toda), depois o que sobrou, casa a casa
// conta que outro núcleo já adiantou (versão web); sem memo, faz na hora
const lembra = (memo, k, f) => { if (!memo) return f(); if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
function scanGrid(frame, g, B, push, o) {
  const cellR = (k, r) => ({ x: g.x + k * g.c, y: g.y + r * g.c, w: g.c, h: g.c });
  const occ = [], stt = [];
  for (let r = 0; r < g.rows; r++) for (let k = 0; k < g.cols; k++) { const s = stats(grab(frame, cellR(k, r), S), S); stt.push(s); occ.push(occupied(s)); }
  const taken = new Uint8Array(occ.length), cand = [];
  for (const [key, list] of B.un) {
    const [fw, fh] = key.split('x').map(Number), [t, mg] = bar(fw, fh, g.c);
    for (let r = 0; r + fh <= g.rows; r++) for (let k = 0; k + fw <= g.cols; k++) {
      if (!occ[r * g.cols + k]) continue; let n = 0; for (let a = 0; a < fw; a++) for (let b = 0; b < fh; b++) n += occ[(r + b) * g.cols + k + a];
      if (n < fw * fh * 0.6) continue;
      const box = { x: g.x + k * g.c, y: g.y + r * g.c, w: fw * g.c, h: fh * g.c }, u = lembra(o.memo, `U${key},${k},${r}`, () => matchUnique(frame, box, list));
      if (!u || !good(u, t, mg)) continue;
      // casa única: a moeda também concorre (com poucos ícones baixados, um Exalted Orb já virou "Andvarius")
      if (fw * fh === 1) { const c = matchStack(frame, box, B); if (c && c.score >= u.score) continue; }
      cand.push({ ...u, k, r, fw, fh, box, gain: u.score - t + (u.score - u.second - mg) });
    }
  }
  for (const c of cand.sort((a, b) => b.gain - a.gain)) {
    const cells = []; for (let a = 0; a < c.fw; a++) for (let b = 0; b < c.fh; b++) cells.push((c.r + b) * g.cols + c.k + a);
    if (cells.some((i) => taken[i])) continue; cells.forEach((i) => { taken[i] = 1; }); push(c.name, c.score, c.box, c.fw, c.fh);
  }
  for (let i = 0; i < occ.length; i++) {
    if (!occ[i] || taken[i] || (o.depois && o.depois(i))) continue; const r = cellR(i % g.cols, Math.floor(i / g.cols)), m = lembra(o.memo, 'S' + i, () => matchStack(frame, r, B)) || forge(frame, r, B, o);
    if (m && !ghost(stt[i], m.name)) { taken[i] = 1; push(m.name, m.score, r, 1, 1); }
  }
}
// ----- Ritual: itens adiados (Defer). O jogo põe uma moldura dourada e um selo no canto de baixo à direita, e deixa
// em cinza os que já não dá para pegar. O selo diz que a casa é adiada; o item sai da parte do ícone que continua à vista.
const SN = 14; let SELO = null;
function selo(fr, b) { // semelhança do canto com o selo (data/selo.json: luz média do selo, 14×14)
  if (!SELO) { const j = require('./data/selo.json'), q = Math.sqrt(j.reduce((s, v) => s + v * v, 0)); SELO = j.map((v) => v / q); }
  const e = b.w / 70, at = (dx, dy) => {
    const a = grabF(fr, { x: b.x + b.w * 0.58 + dx * e, y: b.y + b.h * 0.58 + dy * e, w: b.w * 0.42, h: b.h * 0.42 }, SN); let s = 0, q = 0, c = 0;
    for (let i = 0; i < SN * SN; i++) { const v = Math.max(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); s += v; q += v * v; c += v * SELO[i]; }
    const sd = Math.sqrt(Math.max(1e-6, q - (s * s) / (SN * SN))); return sd / SN > 12 ? c / sd : 0;
  };
  // passo largo primeiro; de perto só onde já lembra o selo
  let top = 0, px = 0, py = 0; for (const y of [-2, 0, 2]) for (const x of [-2, 0, 2]) { const v = at(x, y); if (v > top) { top = v; px = x; py = y; } }
  if (top > 0.4) for (let y = py - 1; y <= py + 1; y++) for (let x = px - 1; x <= px + 1; x++) top = Math.max(top, at(x, y));
  return top;
}
const cinza = (v) => { const o = new Float32Array(v.length); for (let i = 0; i < v.length; i += 3) o[i] = o[i + 1] = o[i + 2] = 0.3 * v[i] + 0.59 * v[i + 1] + 0.11 * v[i + 2]; return o; };
// À vista, por tamanho: sem a moldura, o número da pilha e (se adiado) o selo. Item de várias casas não tem número.
const masc = new Map();
function vista(w, h, comSelo) {
  const key = `${w}x${h}${comSelo}`; if (masc.has(key)) return masc.get(key);
  const m = new Uint8Array(S * S * 3), bx = 3 / w, by = 3 / h, um = w * h === 1;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const off = x < bx || y < by || x >= S - bx || y >= S - by || (um && y < 11 && x < 10) || (comSelo && x >= S - 13 / w && y >= S - 13 / h); for (let c = 0; c < 3; c++) m[(y * S + x) * 3 + c] = off ? 0 : 1; }
  masc.set(key, m); return m;
}
const vet = (icons, w, h, comSelo) => {
  if (!icons._vista || icons._vista.n !== icons.size) icons._vista = { n: icons.size, m: new Map() };
  const key = `${w}x${h}${comSelo}`, M = vista(w, h, comSelo); let L = icons._vista.m.get(key);
  if (!L) { L = [...icons.db].filter(([, e]) => e.c && e.w === w && e.h === h).map(([name, e]) => { const f = Float32Array.from(e.c); return { name, v: unit(f, M), g: unit(cinza(f), M) }; }); icons._vista.m.set(key, L); }
  return L;
};
// Reconhece pela parte à vista. r: área na tela; w,h: tamanho em casas; comSelo: item adiado.
function matchVista(fr, r, icons, w = 1, h = 1, comSelo = true, foto = false, rapido = false) { // foto: em vez de calar, a leitura com pouca folga volta como duvidosa
  let lista = vet(icons, w, h, comSelo); if (!lista.length) return null; const M = vista(w, h, comSelo), um = w * h === 1;
  // sem cor? compara com o ícone sem cor. O fundo azul da casa não conta: olha só o que é claro
  const m = grab(fr, r, S); let cor = 0, n = 0; for (let i = 0; i < m.length; i += 3) { if (!M[i]) continue; const a = Math.max(m[i], m[i + 1]), b = m[i + 2]; if (a > 70) { n++; if (Math.abs(m[i] - m[i + 1]) > 0.22 * Math.max(a, b) || a - b > 0.22 * a) cor++; } }
  const semCor = n > 0 && cor / n < 0.12, best = new Map(), e = r.w / w / 70, k = semCor ? 'g' : 'v', pega = (x, y, z) => { const W = r.w * z, H = r.h * z, a = grabF(fr, { x: r.x + x * e + (r.w - W) / 2, y: r.y + y * e + (r.h - H) / 2, w: W, h: H }, S); return unit(semCor ? cinza(a) : a, M); };
  // olhada rápida no meio: a maioria das posições nem lembra um item
  const c0 = pega(0, 0, 1); if (!lista.some((t) => dot(t[k], c0) > (um ? 0.3 : 0.42))) return null;
  // rápido (foto): uma olhada em 8x8 tira da disputa quem não tem nada a ver
  if (rapido && lista.length > 90) { const mini = (v) => { const o = new Float32Array(192); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 3; c++) o[((y >> 2) * 8 + (x >> 2)) * 3 + c] += v[(y * S + x) * 3 + c]; let q = 0; for (const z of o) q += z * z; q = Math.sqrt(q) || 1; return o.map((z) => z / q); }; const kk = 'm' + k, p = mini(c0); lista = lista.map((t) => [dot(t[kk] || (t[kk] = mini(t[k])), p), t]).sort((a, b) => b[0] - a[0]).slice(0, 90).map((x) => x[1]); }
  const v0 = [-3, 0, 3].flatMap((y) => [-3, 0, 3].map((x) => pega(x, y, 1))), nota = (t) => { let d = 0; for (const v of v0) d = Math.max(d, dot(t[k], v)); return d; };
  lista = lista.map((t) => [nota(t), t]).sort((a, b) => b[0] - a[0]); if (lista[0][0] < (um ? 0.45 : 0.55)) return null; if (rapido) { const t = lista[0][0]; lista = lista.filter((x, i) => i < 3 || x[0] > t - 0.22); } lista = lista.slice(0, um ? 25 : 8).map((x) => x[1]);
  for (let dy = -4; dy <= 4; dy += 2) for (let dx = -4; dx <= 4; dx += 2) for (const z of [1, 0.94]) { const v = pega(dx, dy, z); for (const t of lista) { const d = dot(t[k], v); if (!(best.get(t) >= d)) best.set(t, d); } }
  const L = [...best].sort((a, b) => b[1] - a[1]), [t0, top] = L[0], tie = L.filter(([t, d]) => d > top - 0.02 && dot(t.v, t0.v) > 0.985).map(([t]) => t.name), seg = L.find(([t]) => !tie.includes(t.name));
  const gap = seg ? top - seg[1] : 1, entre = seg ? dot(seg[0][k], t0[k]) : 0;
  // omens irmãos (mesma arte, outra faísca): a folga se mede contra o quanto as duas artes diferem de fato
  const irmao = entre > 0.6 && gap < (semCor ? 0.1 : 0.03), claro = gap / Math.max(1e-6, 1 - entre);
  const fraca = foto && um && comSelo && top >= 0.66 && gap >= 0.02 && tie.length === 1;
  if (fraca) return { name: t0.name, score: top, ...(top < 0.72 || gap < 0.06 || (irmao && claro < 0.5) ? { aprox: true } : {}) };
  if (um && comSelo) { if (top < 0.68 || (gap < (top > 0.8 ? 0.03 : 0.06) && !(irmao && top > 0.75))) return null; }
  else if (top < (um ? 0.8 : 0.72) || (gap < 0.12 && !(irmao && um && top > (claro >= 0.5 ? 0.8 : 0.85)))) return null;
  if (irmao && !semCor && claro < 0.3) return null;
  // o selo tapa o II/III: Greater e Perfect ficam iguais ao comum. Vale o comum, e "mín" avisa que pode ser mais
  if (tie.length > 1) { const bs = new Set(tie.map((x) => x.replace(TIERS, '').replace(LEVEL, ''))); if (bs.size > 1 || LEVEL.test(tie[0])) return null; return { name: tie.find((x) => !TIERS.test(x)) || tie[0], score: top, min: true }; }
  // "≈" avisa que o nome pode ser o do irmão
  return { name: t0.name, score: top, ...(irmao && (semCor || claro < 0.5) ? { aprox: true } : {}) };
}
const matchAdiado = (fr, r, icons) => matchVista(fr, r, icons);

// grade já conhecida (a do Ritual): os itens reconhecidos pelo mesmo critério do baú
function gridItems(frame, g, icons, o = {}) {
  const items = [], isU = o.isUnique || (() => false);
  // foto: a casa com selo de adiado é lida pela parte à vista; a comparação comum só se essa falhar
  if (o.adiados && o.foto) o = { ...o, depois: (i) => selo(frame, { x: g.x + (i % g.cols) * g.c, y: g.y + Math.floor(i / g.cols) * g.c, w: g.c, h: g.c }) >= 0.69 };
  scanGrid(frame, g, bank(icons, isU), (name, score, box, w, h) => items.push({ name, score, box, w, h, k: Math.round((box.x - g.x) / g.c), r: Math.round((box.y - g.y) / g.c) }), o);
  if (o.adiados) resgata(frame, g, icons, items, o.foto, bank(icons, isU), o.memo);
  return items;
}
// Ritual, segunda passada: adiados, itens em cinza e únicos de várias casas que o critério do baú não pega
// Adianta a parte i de n das comparações de gridItems (modo foto). Devolve [chave, resultado]; quem junta usa como memo
function adianta(frame, g, icons, isU, i, n) {
  const B = bank(icons, isU), memo = new Map(), occ = [], N = g.cols; let vez = 0; const minha = () => vez++ % n === i, cel = (k, r, w = 1, h = 1) => ({ x: g.x + k * g.c, y: g.y + r * g.c, w: w * g.c, h: h * g.c });
  for (let r = 0; r < g.rows; r++) for (let k = 0; k < N; k++) occ.push(occupied(stats(grab(frame, cel(k, r), S), S)));
  for (const [key, list] of B.un) { const [w, h] = key.split('x').map(Number); for (let r = 0; r + h <= g.rows; r++) for (let k = 0; k + w <= N; k++) { if (!occ[r * N + k]) continue; let c = 0; for (let a = 0; a < w; a++) for (let b = 0; b < h; b++) c += occ[(r + b) * N + k + a]; if (c >= w * h * 0.6 && minha()) memo.set(`U${key},${k},${r}`, matchUnique(frame, cel(k, r, w, h), list)); } }
  for (let c = 0; c < occ.length; c++) if (occ[c] && minha()) { const k = c % N, r = Math.floor(c / N), v = selo(frame, cel(k, r)), a = v >= 0.5 ? encaixa(frame, g, cel(k, r)) : null; if (v < 0.69) memo.set('S' + c, matchStack(frame, cel(k, r), B)); if (v >= 0.69 || (a && selo(frame, a) >= 0.69)) memo.set('A' + c, matchVista(frame, a, icons, 1, 1, true, true, true)); }
  return [...memo];
}
// foto: a grade nunca encaixa ao pixel. O próprio selo mostra quanto a casa está deslocada
function encaixa(frame, g, b) { let top = 0, o = b; for (const y of [0, -4, 4]) for (const x of [0, -4, 4]) { const t = { ...b, x: b.x + (x * g.c) / 70, y: b.y + (y * g.c) / 70 }, v = selo(frame, t); if (v > top + 0.02) { top = v; o = t; } } return o; }
function resgata(frame, g, icons, items, foto, B, memo) {
  const N = g.cols, cel = (k, r, w = 1, h = 1) => ({ x: g.x + k * g.c, y: g.y + r * g.c, w: w * g.c, h: h * g.c }), occ = [], sel = [], quase = [], dono = new Array(N * g.rows).fill(null);
  const casas = (i) => { const o = []; for (let y = Math.floor(i.r); y < i.r + i.h; y++) for (let x = Math.floor(i.k); x < i.k + i.w; x++) o.push(y * N + x); return o; };
  for (let r = 0; r < g.rows; r++) for (let k = 0; k < N; k++) { const b = cel(k, r), oc = occupied(stats(grab(frame, b, S), S)); const v = oc ? selo(frame, b) : 0; occ.push(oc); sel.push(v >= 0.69); quase.push(v >= 0.5); }
  for (const i of items) for (const c of casas(i)) dono[c] = i;
  const tira = (i) => { items.splice(items.indexOf(i), 1); casas(i).forEach((c) => { dono[c] = null; }); }, poe = (i) => { items.push(i); casas(i).forEach((c) => { dono[c] = i; }); };
  const ajuste = (b) => { return foto ? encaixa(frame, g, b) : b; };
  if (foto) for (let c = 0; c < occ.length; c++) if (!sel[c] && quase[c]) { const k = c % N, r = Math.floor(c / N); sel[c] = selo(frame, ajuste(cel(k, r))) >= 0.69; }
  // foto: moeda lida com nota média pode ser um único parecido; a leitura mais fina desempata
  if (foto) for (const i of [...items]) if (i.w * i.h === 1 && i.score < 0.93 && !sel[i.r * N + i.k]) { const m = matchVista(frame, i.box, icons, 1, 1, false, false, foto); if (m && m.name !== i.name && m.score > i.score) { tira(i); poe({ ...i, ...m }); } else if (i.score < 0.86 && (!m || m.name !== i.name)) i.aprox = true; }
  // 1 casa com selo: o item sai da parte à vista
  for (let c = 0; c < occ.length; c++) if (sel[c]) { const j = dono[c]; if (j && j.w * j.h > 1) { j.adiado = true; continue; } const k = c % N, r = Math.floor(c / N), box = ajuste(cel(k, r)), m = lembra(memo, 'A' + c, () => matchVista(frame, box, icons, 1, 1, true, foto, foto)); if (m) { if (j) tira(j); poe({ ...m, box, w: 1, h: 1, k, r, adiado: true }); } else if (foto && !j) { const b = cel(k, r), z = matchStack(frame, b, B); if (z && !ghost(stats(grab(frame, b, S), S), z.name)) poe({ ...z, box: b, w: 1, h: 1, k, r }); } }
  // várias casas: também no meio de uma área maior (cajado de 1 numa área de 2, foco de 2x2 numa de 2x3)
  const tam = new Set([...icons.db.values()].filter((e) => e.w * e.h > 1).map((e) => e.w + 'x' + e.h)), C = [];
  for (const t of tam) { const [w, h] = t.split('x').map(Number), pos = [[0, 0]]; if (w === 1 && h > 2) pos.push([0.5, 0]); if (w === 2 && h < 4) pos.push([0, 0.5]);
    for (const [dx, dy] of pos) for (let r = 0; r + dy + h <= g.rows; r++) for (let k = 0; k + dx + w <= N; k++) {
      const q = casas({ k: k + dx, r: r + dy, w, h }); if (q.some((c) => dono[c])) continue; const on = q.filter((c) => occ[c]).length; if (on < Math.max(2, q.length * 0.25)) continue; // em cinza quase metade das casas parece vazia
      const fim = (Math.ceil(r + dy + h) - 1) * N + Math.ceil(k + dx + w) - 1; if (q.some((c) => sel[c] && c !== fim)) continue;
      const box = cel(k + dx, r + dy, w, h), m = matchVista(frame, box, icons, w, h, sel[fim], false, foto); if (m) C.push({ ...m, box, w, h, k: k + dx, r: r + dy, ...(sel[fim] ? { adiado: true } : {}) });
    } }
  for (const c of C.sort((a, b) => b.score * Math.sqrt(b.w * b.h) - a.score * Math.sqrt(a.w * a.h))) if (!casas(c).some((q) => dono[q])) poe(c);
  // o que sobrou de 1 casa, sem selo (em cinza porque falta tributo, ou logo abaixo do critério do baú)
  for (let c = 0; c < occ.length; c++) if (occ[c] && !dono[c] && !sel[c]) { const k = c % N, r = Math.floor(c / N), box = cel(k, r), ad = quase[c] && matchVista(frame, box, icons, 1, 1, true, false, foto); // selo ofuscado pelo brilho da moldura
    const m = ad || matchVista(frame, box, icons, 1, 1, false, false, foto); if (m) poe({ ...m, box, w: 1, h: 1, k, r, ...(ad ? { adiado: true } : {}) }); }
}
// deixa prontos os modelos de comparação (a versão web faz isso antes da foto)
function aquece(icons, isUnique) { bank(icons, isUnique); for (const t of new Set([...icons.db.values()].map((e) => e.w + 'x' + e.h))) { const [w, h] = t.split('x').map(Number); for (const s of [true, false]) vet(icons, w, h, s); } }
module.exports = { aquece, adianta, matchVista, selo, matchAdiado, _match: matchStack, _down: down, _M8: M8, _C: C, _occupied: occupied, _stats: stats, _ghost: ghost, gridItems, refine, scanSlots, regions, isSlotBg, iconRGB, tierStrokes, grab, S, _bank: bank, _crops: crops, _unit: unit, _M32: M32, _dot: dot };
