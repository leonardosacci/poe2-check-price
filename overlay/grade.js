// A grade 12x10 da janela do Ritual pelo desenho das linhas, sem OCR. Usada pelo app e pela versão web.
const { selo } = require('./stash');
const COLS = 12, ROWS = 10;
const lum = (d, i) => Math.max(d[i], d[i + 1], d[i + 2]);
// nota de quanto as linhas da grade aparecem com esse tamanho de célula e posição
// Conta só as células vazias (escuras no meio): nelas a linha da grade aparece limpa.
function gridScore(f, g) {
  const W = f.width, d = f.data; let tot = 0, n = 0;
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) {
    const x = Math.round(g.x + k * g.c), y = Math.round(g.y + r * g.c), m = Math.round(g.c / 2);
    let line = 0, cell = 0, q = 0;
    for (let t = 4; t < g.c - 4; t += 3) {
      const a = (y * W + x + t) * 4, b = ((y + m) * W + x + t) * 4, e = ((y + t) * W + x) * 4, h = ((y + t) * W + x + m) * 4;
      if (a - 4 * W < 0 || h >= d.length || b >= d.length || e + 4 >= d.length || a + 4 * W >= d.length) continue;
      // linha com tolerância de ±1 px (bordas finas não somem por arredondamento)
      const la = Math.max(lum(d, a - 4 * W), lum(d, a), lum(d, a + 4 * W)), le = Math.max(lum(d, e - 4), lum(d, e), lum(d, e + 4));
      line += la + le; cell += lum(d, b) + lum(d, h); q += 2;
    }
    if (!q || cell / q > 45) continue;
    tot += (line - cell) / q; n++;
  }
  return n >= 6 ? tot / n : -1e9;
}
// Sem texto nenhum (o OCR falha no título em algumas telas): acha a grade 12x10 pelas próprias linhas. O tamanho da casa
// acompanha a altura da tela (0,0488), só a posição muda. Baú (12x12, 24x24) e inventário (12x5) não passam na conferência.
function semTexto(frame, visto) { // visto: o OCR leu "Favours" ou "Tribute"
  const W = frame.width, H = frame.height, d = frame.data, c0 = 0.0488 * H, y0 = Math.round(0.24 * H), y1 = Math.round(0.78 * H); let best = null;
  const L = (x, y) => lum(d, (y * W + x) * 4), risco = (a, b, c) => Math.max(0, Math.min(24, a - Math.max(b, c)));
  const V = new Float32Array(W); for (let y = y0; y < y1; y += 3) for (let x = 4; x < W - 4; x++) V[x] += risco(L(x, y), L(x - 4, y), L(x + 4, y));
  const pente = (P, n, c, ini, fim) => { const o = []; for (let x = ini; x + n * c < fim; x++) { let s = 0; for (let i = 0; i <= n; i++) { const q = Math.round(x + i * c); s += Math.max(P[q - 1] || 0, P[q] || 0, P[q + 1] || 0); } o.push([s, x]); } o.sort((a, b) => b[0] - a[0]); const f = []; for (const q of o) { if (f.every((z) => Math.abs(z[1] - q[1]) > 6)) f.push(q); if (f.length >= 6) break; } return f.map((q) => q[1]); };
  for (const x of pente(V, COLS, c0, 5, W - 5)) {
    const P = new Float32Array(H), xa = Math.round(x), xb = Math.round(x + COLS * c0); for (let y = 4; y < H - 4; y++) for (let q = xa; q < xb; q += 3) P[y] += risco(L(q, y), L(q, y - 4), L(q, y + 4));
    for (const y of pente(P, ROWS, c0, Math.round(0.2 * H), Math.round(0.82 * H))) for (let dx = -3; dx <= 3; dx += 1.5) for (let dy = -3; dy <= 3; dy += 1.5) { const g = { c: c0, x: x + dx, y: y + dy }, s = gridScore(frame, g); if (!best || s > best.s) best = { ...g, s }; }
  }
  if (!best || best.s < 12) return null; const b = best;
  for (let c = b.c * 0.985; c <= b.c * 1.0151; c += b.c * 0.0015) for (let x = b.x - 5; x <= b.x + 5; x++) for (let y = b.y - 4; y <= b.y + 4; y++) { const g = { c, x, y }; if (x < 5 || x + COLS * c >= W - 5) continue; const s = gridScore(frame, g); if (s > best.s) best = { ...g, s }; }
  // a grade se repete: conta as casas com borda (vazias ou não) para achar onde a janela começa e termina
  const g = best, memo = new Map(), borda = (k, r, soLinha) => {
    const key = k + ',' + r + (soLinha ? 'l' : ''); if (memo.has(key)) return memo.get(key); const x = Math.round(g.x + k * g.c), y = Math.round(g.y + r * g.c), z = Math.round(g.c); let v = false;
    if (x > 5 && y > 5 && x + z + 5 < W && y + z + 5 < H) {
      const lado = (f) => { let on = 0, n = 0; for (let t = 6; t < z - 6; t += 3) { n++; const m = Math.max(f(t, -1), f(t, 0), f(t, 1)); if (m - Math.min(f(t, -4), f(t, 4)) > 5 && m < 130) on++; } return on / n; };
      const q = [lado((t, o) => L(x + t, y + o)), lado((t, o) => L(x + t, y + z + o)), lado((t, o) => L(x + o, y + t)), lado((t, o) => L(x + z + o, y + t))]; v = q.filter((u) => u > 0.55).length >= 3;
      // casa com item: fundo azul-escuro em volta da arte (a moldura dourada dos adiados esconde a borda, o fundo não)
      if (!v && !soLinha) { let az = 0, n = 0; for (let t = 0.14; t <= 0.86; t += 0.06) for (const u of [0.14, 0.2, 0.8, 0.86]) for (const [a, b] of [[t, u], [u, t]]) { const i = (Math.round(y + b * z) * W + Math.round(x + a * z)) * 4; n++; if (d[i] > Math.max(d[i + 1], d[i + 2]) + 10 && d[i] < 90) az++; } v = az / n > 0.35 || selo(frame, { x, y, w: g.c, h: g.c }) >= 0.6; } // ou o selo de adiado
    }
    memo.set(key, v); return v;
  };
  let al = null; for (let dr = -3; dr <= 3; dr++) for (let dk = -6; dk <= 6; dk++) { let n = 0; for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) if (borda(k + dk, r + dr)) n++; if (!al || n > al.n || (n === al.n && Math.abs(dk) + Math.abs(dr) < Math.abs(al.dk) + Math.abs(al.dr))) al = { n, dk, dr }; }
  const cont = (f, n) => { let on = 0; for (let i = 0; i < n; i++) if (f(i)) on++; return on; };
  const { dk, dr } = al;
  // o baú continua por mais de uma fileira; o enfeite da janela do Ritual, não
  const lin = (r) => cont((k) => borda(k + dk, dr + r, 1), COLS) / COLS, col = (k) => cont((r) => borda(dk + k, r + dr, 1), ROWS) / ROWS;
  const fora = Math.max(Math.min(lin(-1), lin(-2)), Math.min(lin(ROWS), lin(ROWS + 1)), Math.min(col(-1), col(-2)), Math.min(col(COLS), col(COLS + 1)));
  const segue = (f, a, b) => { let n = 0; for (let i = a; f(i) > 0.85 && n < 3; i--) n++; for (let i = b, m = 0; f(i) > 0.85 && m < 3; i++, m++) n++; return n; }; // fileiras inteiras a mais, somando os dois lados
  if (segue(lin, -1, ROWS) > 1 || segue(col, -1, COLS) > 1) return null;
  g.x += dk * g.c; g.y += dr * g.c; g.n = al.n; g.fora = fora; return al.n >= (visto ? 90 : 108) && (visto || fora < 0.45) ? g : null;
}
module.exports = { COLS, ROWS, lum, gridScore, semTexto };
