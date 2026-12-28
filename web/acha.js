// Acha uma janela com grade (Ritual 12x10, baú 12x12, inventário 12x5) direto na foto, de perto ou de longe, sem ninguém
// marcar os cantos da TV. As linhas da grade dão a inclinação e a perspectiva; o espaço entre elas dá o tamanho.
const F = require('./foto');
const LADO = 1500, D = 3, TETO = 24;
function cinza(img) { // o canal mais forte, reduzido pela média
  const k = Math.max(1, Math.max(img.width, img.height) / LADO), W = Math.floor(img.width / k), H = Math.floor(img.height / k), L = new Float32Array(W * H), d = img.data, n = Math.max(1, Math.round(k));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, q = 0; const X = Math.floor(x * k), Y = Math.floor(y * k); for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const u = Math.min(img.width - 1, X + a), v = Math.min(img.height - 1, Y + b), i = (v * img.width + u) * 4; s += Math.max(d[i], d[i + 1], d[i + 2]); q++; } L[y * W + x] = s / q; }
  return { L, W, H, k };
}
// risco claro e fino: mais claro que os dois lados. dx, dy = direção em que se atravessa a linha
function riscos({ L, W, H }, vert) {
  const R = new Float32Array(W * H), p = vert ? D : D * W, m = D + 1;
  for (let y = m; y < H - m; y++) for (let x = m; x < W - m; x++) { const i = y * W + x, v = L[i], a = L[i - p], b = L[i + p]; if (a < 0 || b < 0) continue; const r = v - (a > b ? a : b); if (r > 3) R[i] = r > TETO ? TETO : r; }
  return R;
}
// feixe de linhas quase paralelas: posição a no meio da foto e inclinação al + be*a. A melhor combinação junta os riscos
// nas mesmas posições (soma dos quadrados do histograma)
function feixe(R, W, H, vert) {
  const P = [], N = vert ? W : H, M = vert ? H : W; let t = 0; for (let i = 0; i < R.length; i++) if (R[i] > 5) t++; const passo = Math.max(1, t / 45000); let q = 0;
  for (let i = 0, c = 0; i < R.length; i++) if (R[i] > 5 && ++c >= q) { q += passo; const x = i % W, y = (i / W) | 0; P.push(vert ? x - W / 2 : y - H / 2, (vert ? y - H / 2 : x - W / 2) / M); }
  const h = new Float32Array(2 * N), nota = (al, be) => { h.fill(0); for (let i = 0; i < P.length; i += 2) { const a = (P[i] - al * M * P[i + 1]) / (1 + be * P[i + 1]) + N, z = a | 0; if (z >= 0 && z < 2 * N - 1) { h[z] += 1 - (a - z); h[z + 1] += a - z; } } let s = 0; for (let i = 0; i < 2 * N; i++) s += h[i] * h[i]; return s; };
  let b = { s: -1, al: 0, be: 0 }; for (let al = -0.24; al <= 0.2401; al += 0.008) for (let be = -0.4; be <= 0.401; be += 0.05) { const s = nota(al, be); if (s > b.s) b = { s, al, be }; }
  for (let da = 0.004, db = 0.025; da > 0.0004; da /= 2, db /= 2) { const c = b; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const al = c.al + i * da, be = c.be + j * db, s = nota(al, be); if (s > b.s) b = { s, al, be }; } }
  return b;
}
const cruza = (v, h, a, b, W, H) => { // vertical em a (meio) com horizontal em b
  const kv = (v.al * H + v.be * a) / H, kh = (h.al * W + h.be * b) / W, y = (b + kh * a) / (1 - kh * kv); return [a + kv * y + W / 2, y + H / 2];
};
function reta(c, v, h) { // desfaz inclinação e perspectiva; devolve a imagem e a volta para a foto
  const { L, W, H } = c, m = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => cruza(v, h, i * W * 0.35, j * H * 0.35, W, H)), x0 = 0.15 * W, y0 = 0.15 * H, G = F.homografia(0.7 * W, 0.7 * H, m); if (!G) return null;
  const vai = (x, y) => { const X = x - x0, Y = y - y0, z = G[6] * X + G[7] * Y + 1; return [(G[0] * X + G[1] * Y + G[2]) / z, (G[3] * X + G[4] * Y + G[5]) / z, z]; }, O = new Float32Array(W * H).fill(-1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [u, w, z] = vai(x, y), a = Math.floor(u), b = Math.floor(w); if (z <= 0 || a < 0 || b < 0 || a + 1 >= W || b + 1 >= H) continue; const fx = u - a, fy = w - b, i = b * W + a; O[y * W + x] = (L[i] * (1 - fx) + L[i + 1] * fx) * (1 - fy) + (L[i + W] * (1 - fx) + L[i + W + 1] * fx) * fy; }
  return { img: { L: O, W, H }, vai };
}
// soma das linhas menos o meio das casas. Metade das linhas fortes e metade fracas = é meia casa. A borda pode sair da foto
function pente(P, x, c, n) {
  let par = 0, imp = 0, meio = 0; for (let i = 0; i <= n; i++) { const v = P[Math.round(x + i * c)] || 0; if (i & 1) imp += v; else par += v; if (i < n) meio += P[Math.round(x + (i + 0.5) * c)] || 0; }
  const np = (n >> 1) + 1, ni = n + 1 - np; return par + imp - meio - Math.abs(par / np - imp / ni) * n * 0.6;
}
// primeira passada: posições juntadas de 3 em 3 (9x menos contas), só nos tamanhos de casa pedidos
const perfil = (IV, W, col, y, alt) => { for (let x = 1; x < W - 1; x++) { let m = 0; for (let e = -1; e <= 1; e++) { const s = IV[(y + alt) * W + x + e] - IV[y * W + x + e]; if (s > m) m = s; } col[x] = Math.min(10, m / alt); } };
function grosso({ IV, W, H, cols, rows, fs }) {
  const Z3 = 3, w3 = Math.ceil(W / Z3), baixo = new Float32Array(w3), col = new Float32Array(W), top = [];
  for (const f of fs) { // faixas com a altura da grade nesse tamanho
    const alt = Math.min(H - 2, Math.round(rows * f)), pulo = Math.max(8, Math.round(f * 1.2));
    for (let y = 0; y + alt < H; y += pulo) {
      perfil(IV, W, col, y, alt); baixo.fill(0); for (let x = 0; x < W; x++) { const i = (x / Z3) | 0; if (col[x] > baixo[i]) baixo[i] = col[x]; }
      for (let c = f / 1.09 / Z3; c < f * 1.09 / Z3; c += 1.2 / cols) for (let x = Math.ceil(-c); x + (cols - 1) * c < w3 - 1; x++) { const s = pente(baixo, x, c, cols); if (s > 9) { top.push({ s, x: x * Z3 + 1, c: c * Z3, y, alt }); if (top.length > 1500) { top.sort((a, b) => b.s - a.s); top.length = 500; } } }
    }
  }
  return top;
}
// segunda passada, no detalhe: L = candidatas da primeira
const FINO = {
  colunas: ({ IV, W, cols, L }) => { const col = new Float32Array(W); return L.map((t) => { perfil(IV, W, col, t.y, t.alt); let m = { ...t, s: -1e9 }; for (let c = t.c - 0.6; c <= t.c + 0.6; c += 0.1) for (let x = t.x - 5; x <= t.x + 5; x++) { const s = pente(col, x, c, cols); if (s > m.s) m = { ...t, s, x, c }; } return m; }); },
  linhas: ({ IH, W, H, cols, rows, L }) => { const lin = new Float32Array(H); return L.map((t) => {
    const a = Math.max(0, Math.round(t.x)), b = Math.min(W, Math.round(t.x + cols * t.c)); for (let y = 1; y < H - 1; y++) { let m = 0; for (let e = -1; e <= 1; e++) { const o = (y + e) * (W + 1), s = IH[o + b] - IH[o + a]; if (s > m) m = s; } lin[y] = Math.min(10, m / (b - a)); }
    let m = null; for (let c = t.c * 0.8; c < t.c * 1.25; c += 1 / rows) for (let y = Math.max(-c, t.y - t.alt * 0.5) | 0; y + (rows - 1) * c < H - 1 && y < t.y + t.alt * 0.5; y++) { const s = pente(lin, y, c, rows); if (!m || s > m.s) m = { s, y, c }; }
    return m && m.s > 8 ? { s: t.s / (cols + 1) + m.s / (rows + 1), x: t.x, y: m.y, cx: t.c, cy: m.c } : null; }); },
};
// procura a grade cols x rows já reta: pente de linhas verticais em faixas, depois as horizontais de cada candidata
async function pentes(im, cols, rows, eq, quantas = 6) {
  const { W, H } = im, V = riscos(im, true), Z = riscos(im, false), IV = new Float32Array(W * (H + 1)), IH = new Float32Array((W + 1) * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { IV[(y + 1) * W + x] = IV[y * W + x] + V[y * W + x]; IH[y * (W + 1) + x + 1] = IH[y * (W + 1) + x] + Z[y * W + x]; }
  const cmax = Math.min(W / (cols - 1), H / (rows - 1)), fs = []; for (let f = Math.max(20, W / 70); f < cmax; f *= 1.16) fs.push(f);
  // primeiro por alto (dividido entre os ajudantes, se houver), depois no detalhe só em volta das melhores
  const n = eq && eq.n > 1 ? eq.n : 1, partes = Array.from({ length: n }, (_, i) => fs.filter((_, k) => k % n === i)), top = n > 1 ? (await eq.roda('grosso', partes.map((fs) => ({ IV, W, H, cols, rows, fs })))).flat() : grosso({ IV, W, H, cols, rows, fs });
  const separa = (L, n) => { L.sort((a, b) => b.s - a.s); const o = []; for (const t of L) { if (o.every((b) => Math.abs(b.c - t.c) > 0.8 || Math.abs(b.x - t.x) > 5 || Math.abs(b.y - t.y) > t.alt / 3)) o.push(t); if (o.length >= n) break; } return o; };
  const divide = async (nome, L, a) => { if (n === 1) return FINO[nome]({ ...a, L }); const p = Array.from({ length: n }, (_, i) => L.filter((_, k) => k % n === i)); const r = await eq.roda(nome, p.map((L) => ({ ...a, L }))); return L.map((_, k) => r[k % n][(k / n) | 0]); }; // mesma ordem de sempre
  const bons = separa(await divide('colunas', separa(top, 40), { IV, W, H, cols }), 24), out = (await divide('linhas', bons, { IH, W, H, cols, rows })).filter(Boolean);
  return out.sort((a, b) => b.s - a.s).slice(0, quantas);
}
// foto -> cantos da TV (podem cair fora da foto) que põem a grade achada no lugar px, py e tamanho c de uma tela 1920x1080.
// Sem px, py, o meio da foto fica no meio da tela: assim cabe tudo o que aparece nela
function prepara(img) {
  const g = cinza(img), v = feixe(riscos(g, true), g.W, g.H, true), h = feixe(riscos(g, false), g.W, g.H, false), r = reta(g, v, h); return r && { g, r };
}
async function cantos(pre, { cols, rows, px, py, c }, eq = null) {
  if (!pre) return []; const { g, r } = pre;
  return (await pentes(r.img, cols, rows, eq)).map((p) => { const X = px ?? 960 - ((g.W / 2 - p.x) / p.cx) * c, Y = py ?? 540 - ((g.H / 2 - p.y) / p.cy) * c; return { s: p.s, p, X, Y, q: [[0, 0], [1920, 0], [1920, 1080], [0, 1080]].map(([x, y]) => { const [u, w, z] = r.vai(p.x + ((x - X) / c) * p.cx, p.y + ((y - Y) / c) * p.cy); return z > 0 ? [u * g.k, w * g.k] : null; }) }; }).filter((x) => x.q.every(Boolean));
}
if (typeof module !== 'undefined') module.exports = { cantos, prepara, cinza, riscos, feixe, reta, pentes, grosso, FINO };
