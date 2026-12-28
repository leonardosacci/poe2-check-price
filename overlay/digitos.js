// Tamanho das pilhas: lê o número branco no canto de cima à esquerda da casa comparando com os 10 algarismos
// da fonte do jogo (data/digitos.json: máscaras de 16 px de altura). O OCR comum perdia os algarismos que
// encostam no brilho do ícone e lia 117 como 1.
// Algarismos "de texto": 0, 1 e 2 são baixos, 6 e 8 sobem, os outros descem; cada modelo traz a sua altura e o
// deslocamento (dy) em relação ao topo do 1.
const GH = 16, M = 1; // altura de referência e margem (o contorno escuro em volta ajuda a separar do ícone)
let T = null;
function glyphs() {
  if (T) return T;
  const j = require('./data/digitos.json'); T = [];
  for (const [d, list] of Object.entries(j)) for (const g of list) T.push({ d, dy: g.dy, ...prepGlyph(g.w, Buffer.from(g.p, 'base64')) });
  return T;
}
function prepGlyph(w, px) {
  const n = px.length, hi = Math.max(...px) * 0.7, ink = Uint8Array.from(px, (v) => +(v >= hi)), ni = ink.reduce((a, b) => a + b, 0); let s = 0; for (const v of px) s += v; const m = s / n; let q = 0; const v = new Float32Array(n);
  for (let i = 0; i < n; i++) { v[i] = px[i] - m; q += v[i] * v[i]; } q = Math.sqrt(q) || 1; for (let i = 0; i < n; i++) v[i] /= q;
  return { w, h: n / w, v, ink, ni };
}
// canto da casa ampliado para o algarismo ficar com 16 px; "brancura" = menor dos três canais (o ícone colorido some)
function tile(fr, b, k, wf = 0.74, hf = 0.48) {
  const W = fr.width, H = fr.height, d = fr.data, w = Math.round(b.w * wf * k), h = Math.round(b.h * hf * k), out = new Float32Array(w * h);
  const at = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return 0; const i = (y * W + x) * 4; return Math.min(d[i], d[i + 1], d[i + 2]); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = b.x - b.w * 0.06 + (x + 0.5) / k - 0.5, sy = b.y - b.h * 0.04 + (y + 0.5) / k - 0.5, x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
    out[y * w + x] = at(x0, y0) * (1 - fx) * (1 - fy) + at(x0 + 1, y0) * fx * (1 - fy) + at(x0, y0 + 1) * (1 - fx) * fy + at(x0 + 1, y0 + 1) * fx * fy;
  }
  return { p: out, w, h };
}
// semelhança mínima de cada algarismo; o 1 é só um traço, então precisa de mais (e sozinho, mais ainda)
// e a tinta: os algarismos de um mesmo número têm todos o mesmo branco (o brilho da estátua já virou um 1 a mais)
const GOOD = 0.57, SEVEN = 0.52, ONE = 0.66, ALONE = 0.75, BASE = 0.52, BASE1 = 0.6, INK = 155;
// soma e soma dos quadrados acumuladas: descarta num instante os lugares sem contraste
function somas(t) {
  const W = t.w + 1, A = new Float64Array(W * (t.h + 1)), B = new Float64Array(W * (t.h + 1));
  for (let y = 0; y < t.h; y++) { let a = 0, b = 0; for (let x = 0; x < t.w; x++) { const v = t.p[y * t.w + x]; a += v; b += v * v; const i = (y + 1) * W + x + 1; A[i] = A[i - W] + a; B[i] = B[i - W] + b; } }
  return { W, A, B };
}
function readOne(fr, b, o = {}) {
  const GOODx = o.min ?? (o.dim ? 0.72 : 0), mxMin = o.dim ? 80 : 140, inkMin = o.ink ?? (o.dim ? 85 : INK), G = o.glyphs || glyphs(); let best = null;
  for (const f of [0.19, 0.2, 0.21, 0.22]) {
    const t = tile(fr, b, GH / (b.h * f)), xmax = t.w, { W: SW, A: SA, B: SB } = somas(t), sdMin = o.dim ? 14 : 22, rows = [], off = f === 0.2 || f === 0.21 ? 0 : 0.02; // 0,20–0,21 é o tamanho normal
    for (let y = 2; y + GH <= t.h; y++) {
      const at = rows[y] = new Array(xmax).fill(null); // por coluna: o melhor algarismo que começa ali
      for (let x = 0; x < xmax; x++) {
        let top = null;
        for (const g of G) {
          const y1 = y + g.dy, hh = g.h; if (x + g.w > t.w || y1 < 0 || y1 + hh > t.h) continue; const n = g.w * hh, i0 = y1 * SW + x, i1 = i0 + g.w, i2 = i0 + hh * SW, i3 = i2 + g.w, s = SA[i3] - SA[i2] - SA[i1] + SA[i0], s2 = SB[i3] - SB[i2] - SB[i1] + SB[i0], sd = Math.sqrt(Math.max(1e-6, s2 - (s * s) / n)); if (sd / Math.sqrt(n) < sdMin) continue; let c = 0, mx = 0, ik = 0;
          for (let j = 0; j < hh; j++) { const a = (y1 + j) * t.w + x, e = j * g.w; for (let i = 0; i < g.w; i++) { const v = t.p[a + i]; c += v * g.v[e + i]; if (v > mx) mx = v; if (g.ink[e + i]) ik += v; } }
          if (mx < mxMin) continue;
          const r = c / sd; if (r >= (g.d === '1' ? o.um || ONE : g.d === '7' ? SEVEN : GOOD) && r >= GOODx && ik >= (g.d === '1' ? 0.8 : 1) * inkMin * g.ni && (!top || r > top.r)) top = { r, d: g.d, w: g.w, ink: ik / g.ni };
        }
        at[x] = top;
      }
    }
    // sequência de algarismos lado a lado que soma mais semelhança; o vizinho pode estar 1 px acima ou abaixo
    // (o arredondamento da ampliação já fez 119 virar 11)
    for (let y = 2; y < rows.length; y++) {
      const dp = new Array(xmax).fill(null), pick = (x) => { let a = rows[y][x]; for (const z of [y - 1, y + 1]) { const q = rows[z] && rows[z][x]; if (q && (!a || q.r - 0.01 > a.r)) a = { ...q, r: q.r - 0.01 }; } return a; };
      for (let x = xmax - 1; x >= 0; x--) {
        const a = pick(x); if (!a) continue; let nx = null; const e = x + a.w - 2 * M;
        for (let z = Math.max(x + 3, e - (a.d === '7' || a.d === '4' ? 3 : 1)); z <= e + 3 && z < xmax; z++) if (dp[z] && dp[z].n < 5 && Math.min(a.ink, dp[z].lo) >= 0.78 * Math.max(a.ink, dp[z].hi) && (!nx || dp[z].s > nx.s)) nx = dp[z];
        dp[x] = { s: a.r - (a.d === '1' ? BASE1 : BASE) - off + (nx ? nx.s : 0), n: 1 + (nx ? nx.n : 0), t: a.d + (nx ? nx.t : ''), lo: Math.min(a.ink, nx ? nx.lo : 1e9), hi: Math.max(a.ink, nx ? nx.hi : 0), m: Math.min(a.r, nx ? nx.m : 1) };
      }
      for (let x = 0; x <= xmax * 0.42; x++) if (dp[x] && (dp[x].t !== '1' || dp[x].m >= ALONE) && dp[x].t[0] !== '0' && (!best || dp[x].s > best.s)) best = { ...dp[x], x, y, f };
    }
  }
  return best;
}
// 1 quando não há número (itens que não empilham)
// (com o câmbio aberto o jogo escurece o inventário: segunda tentativa para números apagados, exigindo mais semelhança)
const readCount = (fr, b) => { const r = readOne(fr, b) || readOne(fr, b, { dim: true }); return r ? +r.t : 1; };
// Nível das gemas brutas: numeral romano branco embaixo à direita. A fonte é desenhada por pixels fixos, então monta
// o numeral inteiro de cada nível (letras de 10 px numa casa de 52,75 px) e compara com a tela.
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'], RC = 52.75, ADV = { X: 8, V: 9, I: 5, XI: 9, IX: 4 };
const step = (t, i) => ADV[t.slice(i, i + 2)] || ADV[t[i]]; // avanço até a próxima letra (XI e IX têm ajuste próprio)
// desfoque de foto (versão web) aplicado aos modelos
function borra(px, w, s) {
  const h = px.length / w, r = Math.ceil(s * 2.5), k = []; let t = 0, a = Float32Array.from(px); for (let i = -r; i <= r; i++) { const v = Math.exp((-i * i) / (2 * s * s)); k.push(v); t += v; }
  for (const dir of [0, 1]) { const b = new Float32Array(a.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let i = -r; i <= r; i++) { const X = dir ? x : x + i, Y = dir ? y + i : y; if (X >= 0 && Y >= 0 && X < w && Y < h) b[y * w + x] += (k[i + r] / t) * a[Y * w + X]; } a = b; }
  return a;
}
const RT = {};
function romans(blur = 0) {
  if (RT[blur]) return RT[blur]; const G = require('./data/romanos.json');
  RT[blur] = ROMAN.map((t, n) => {
    if (!n) return null; let W = 2; for (let i = 0; i < t.length; i++) W += i === t.length - 1 ? G[t[i]][0].length : step(t, i);
    const H = 12, px = new Float32Array(W * H); let x = 1;
    for (let j = 0; j < t.length; j++) { G[t[j]].forEach((row, y) => row.forEach((v, i) => { const k = (y + 1) * W + x + i; if (k < px.length && v > px[k]) px[k] = v; })); x += step(t, j); }
    return { n, W, H, ...prepGlyph(W, blur ? borra(px, W, blur) : px) };
  }).filter(Boolean); return RT[blur];
}
// o (só na foto): blur dos modelos, n = até que nível procurar, min e folga da nota
function readLevel(fr, b, o = {}) {
  const W = fr.width, H = fr.height, d = fr.data, k = b.w / RC, sc = [];
  const at = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return 0; const i = (y * W + x) * 4; return Math.min(d[i], d[i + 1], d[i + 2]); };
  const px = (sx, sy) => { const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0; return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy; };
  for (const f of [0.96, 1, 1.04]) for (let oy = -4; oy <= 4; oy += 0.5) for (let ox = -6.5; ox <= 4; ox += 0.5) {
    const cw = 40, ch = 12, T = new Float32Array(cw * ch); // faixa que termina na beirada direita da casa
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) T[y * cw + x] = px(b.x + b.w + (x - cw - 1.5 + ox) * k * f, b.y + (33 + y + oy) * k);
    for (const t of romans(o.blur)) { if (t.W > cw || t.n > (o.n || 20)) continue; const x0 = cw - t.W; let s = 0, s2 = 0, c = 0; const n = t.W * ch;
      for (let y = 0; y < ch; y++) for (let x = 0; x < t.W; x++) { const v = T[y * cw + x0 + x]; s += v; s2 += v * v; c += v * t.v[y * t.W + x]; }
      const sd = Math.sqrt(Math.max(1, s2 - (s * s) / n)), r = sd / Math.sqrt(n) < (o.blur ? 14 : 25) ? 0 : c / sd; if (r > (sc[t.n] || 0)) sc[t.n] = r; }
  }
  // um numeral curto cabe no fim de um comprido (V dentro de XV): entre notas próximas, vale o mais comprido
  const top = Math.max(0, ...sc.filter(Boolean)); if (top < (o.min || 0.8)) return 0;
  return sc.map((r, n) => ({ r: r || 0, n })).filter((x) => x.r >= Math.max(o.min || 0.8, top - (o.folga || 0.12))).sort((a, b) => ROMAN[b.n].length - ROMAN[a.n].length || b.r - a.r)[0].n;
}
module.exports = { readLevel, borra, readCount, readOne, tile, prepGlyph, GH, M };
