// Lê a tela já endireitada com o mesmo reconhecimento do app de Windows (overlay/stash.js e overlay/digitos.js)
const F = require('./foto'), SL = require('../overlay/stash'), D = require('../overlay/digitos'), G = require('../overlay/grade'), A = require('./acha');
// Quantidade: três leituras com o desfoque da foto em forças diferentes. Concordaram = certeza; senão a página pede
// para conferir (o app nunca inventa um número sem avisar)
const LEITURAS = [[0.7, 0.65, 0.76], [1, 0.7, 0.82], [1.3, 0.7, 0.82]], GL = []; // desfoque, semelhança mínima, mínima do 1 (qualquer risco parece 1)
function glifos(i) {
  if (GL[i]) return GL[i]; const j = require('../overlay/data/digitos.json'), L = [];
  for (const [d, list] of Object.entries(j)) for (const g of list) { const px = Uint8Array.from(atob(g.p), (c) => c.charCodeAt(0)); L.push({ d, dy: g.dy, ...D.prepGlyph(g.w, D.borra(px, g.w, LEITURAS[i][0])) }); }
  return (GL[i] = L);
}
function quantos(fr, b) {
  const v = LEITURAS.map(([, min, um], i) => { const r = D.readOne(fr, b, { glyphs: glifos(i), dim: true, min, um, ink: 95 }); return r ? { q: +r.t, m: r.m } : { q: 1, m: 0, nada: true }; });
  const soma = new Map(); v.forEach((r, i) => soma.set(r.q, (soma.get(r.q) || 0) + (i === 1 ? 1.1 : 1) + (r.nada ? 0 : 0.3))); const q = [...soma].sort((x, y) => y[1] - x[1])[0][0];
  const m = Math.min(...v.map((r) => (r.q === q && !r.nada ? r.m : 0)));
  return { q, certeza: m };
}
// (só o fundo azul: a cor das abas vermelhas do baú parecia casa)
// Segunda passada: na foto parte das casas não fecha uma mancha. Desliza uma casa pela tela, só onde aparece fundo de
// casa e nada foi lido ainda, e confere de perto as posições que mais lembram um ícone
// realça o contorno dos números antes de ler (a foto sempre sai um pouco desfocada)
function nitido(fr, blur, k = 2) { const d = fr.data, b = blur.data, o = new Uint8ClampedArray(d.length); for (let i = 0; i < d.length; i++) o[i] = d[i] + k * (d[i] - b[i]); return { data: o, width: fr.width, height: fr.height }; }
function varre(fr, mask, cell, ja, B) {
  const W = fr.width, H = fr.height, C = SL._C, k = cell / C, st = Math.round(cell / 7), W1 = W + 1, I = [0, 1, 2].map(() => new Float64Array(W1 * (H + 1))), N = new Int32Array(W1 * (H + 1));
  for (let y = 0; y < H; y++) { const r = [0, 0, 0]; let n = 0; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, o = (y + 1) * W1 + x + 1, m = mask.data; for (let c = 0; c < 3; c++) I[c][o] = I[c][o - W1] + (r[c] += fr.data[i + 2 - c]); N[o] = N[o - W1] + (n += m[i] > m[i + 2] && F.fundoFoto(m[i], m[i + 1], m[i + 2]) ? 1 : 0); } }
  const sum = (A, x0, y0, x1, y1) => A[y1 * W1 + x1] - A[y0 * W1 + x1] - A[y1 * W1 + x0] + A[y0 * W1 + x0];
  const livre = (x, y, L, f) => L.every((b) => { const ox = Math.min(x + cell, b.x + b.w) - Math.max(x, b.x), oy = Math.min(y + cell, b.y + b.h) - Math.max(y, b.y); return ox <= 0 || oy <= 0 || ox * oy < f * cell * cell; });
  const cand = [], g = new Float32Array(C * C * 3), c0 = Math.round(cell);
  for (let y = 0; y + c0 + 1 < H; y += st) for (let x = 0; x + c0 + 1 < W; x += st) {
    const f = sum(N, x, y, x + c0, y + c0) / (c0 * c0); if (f < 0.06 || f > 0.93 || !livre(x, y, ja, 0.3)) continue;
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const a = Math.round(x + i * k), b = Math.round(y + j * k), c = Math.round(x + (i + 1) * k), d = Math.round(y + (j + 1) * k), n = (c - a) * (d - b); for (let q = 0; q < 3; q++) g[(j * C + i) * 3 + q] = sum(I[q], a, b, c, d) / n; }
    const v = SL._unit(g, SL._M8); let s = 0; for (const t of B.st) { const d = SL._dot(t.g, v); if (d > s) s = d; } if (s > 0.62) cand.push({ x, y, s });
  }
  cand.sort((a, b) => b.s - a.s); const perto = []; for (const c of cand) if (livre(c.x, c.y, perto, 0.55)) { perto.push({ ...c, w: cell, h: cell }); if (perto.length >= 90) break; }
  const lidos = []; for (const r of perto) { const m = SL._match(fr, r, B, 0.75); if (m && !SL._ghost(SL._stats(SL.grab(fr, r, SL.S), SL.S), m.name)) lidos.push({ ...m, box: { x: r.x, y: r.y, w: cell, h: cell }, w: 1, h: 1, talvez: m.score < 0.81 }); }
  const out = []; for (const m of lidos.sort((a, b) => b.score - a.score)) if (livre(m.box.x, m.box.y, out.map((o) => o.box), 0.3)) out.push(m);
  return out;
}
function escurece(fr, preto, ganho) { const d = fr.data, o = new Uint8ClampedArray(d.length), t = Uint8ClampedArray.from({ length: 256 }, (_, v) => (v - preto) * ganho); for (let i = 0; i < d.length; i++) o[i] = t[d[i]]; return { data: o, width: fr.width, height: fr.height }; }
// Janela do Ritual: acha a grade 12x10 pelo desenho e lê casa por casa, inclusive os itens adiados e os em cinza.
// Baú também tem grade: sem nenhum selo de adiado, só vale quando a janela inteira confere
function ritual(fr, icons, { isU, ty }) {
  // câmera de celular costuma estourar a luz: se a grade não aparece, procura de novo com o preto rebaixado
  let g = null; for (const [preto, ganho] of [[0, 1], [22, 0.8], [40, 0.7], [60, 0.7]]) {
    const q = G.semTexto(preto ? escurece(fr, preto, ganho) : fr, true); if (q && (!g || q.n > g.n)) g = q; if (g && g.n >= 108) break;
  }
  if (!g || g.n < 95) return null;
  // os adiados vêm primeiro (colunas da esquerda): o selo deles mostra o deslocamento exato da grade na foto
  const conta = (x, y, c, cols) => { let n = 0, t = 0; for (let k = 0; k < cols; k++) for (let r = 0; r < G.ROWS; r++) { const v = SL.selo(fr, { x: x + k * c, y: y + r * c, w: c, h: c }); if (v >= 0.6) { n++; t += v; } } return { n, t }; };
  let m = { ...conta(g.x, g.y, g.c, 2), x: g.x, y: g.y, c: g.c }; const u = g.c / 70;
  for (const dy of [-6, -3, 0, 3, 6]) for (const dx of [-9, -6, -3, 0, 3, 6, 9]) if (dx || dy) { const x = g.x + dx * u, y = g.y + dy * u, c = g.c - (dx * u) / G.COLS, q = conta(x, y, c, 2); if (q.t > m.t + 0.05) m = { ...q, x, y, c }; }
  if (m.n >= 2) Object.assign(g, { x: m.x, y: m.y, c: m.c }); const selos = conta(g.x, g.y, g.c, 6).n;
  if (selos < 3 && (g.n < 110 || g.fora > 0.6)) return null;
  const area = { x: g.x, y: g.y, w: G.COLS * g.c, h: G.ROWS * g.c };
  return { area, items: SL.gridItems(fr, { x: g.x, y: g.y, c: g.c, cols: G.COLS, rows: G.ROWS }, icons, { isUnique: isU, typeOf: (x) => ty.get(x), adiados: true, foto: true }).map((i) => ({ ...i, talvez: !!i.aprox || i.score < 0.72 })) };
}
// Foto de perto ou de longe, sem marcar cantos: acha a janela pela grade e põe na escala certa. Só o Ritual:
// no baú e no inventário cheios os itens tapam as linhas, e aí a página pede os cantos
function sozinho(img, icons, env) {
  const pre = A.prepara(img), tela = (q) => { const fr = F.endireita(img, q, 1920, 1080); if (fr) F.niveis(fr); return fr; };
  for (const c of A.cantos(pre, { cols: G.COLS, rows: G.ROWS, px: 306, py: 266, c: 52.7 }).slice(0, 3)) { const fr = tela(c.q), rit = fr && ritual(fr, icons, env); if (rit) return { fr, itens: le(fr, icons, env, rit) }; }
  return null;
}
// Pontos nos cantos da grade (e não da TV): prolonga até os cantos da TV, com a grade no tamanho certo
const GRADES = { ritual: [12, 10, 306, 266], bau: [12, 12], inventario: [12, 5] };
function daGrade(q, qual) {
  const [cols, rows, px, py] = GRADES[qual], c = 52.7, X = px ?? 960 - (cols / 2) * c, Y = py ?? 540 - (rows / 2) * c, h = F.homografia(cols * c, rows * c, q); if (!h) return null;
  const o = [[0, 0], [1920, 0], [1920, 1080], [0, 1080]].map(([x, y]) => { const u = x - X, v = y - Y, z = h[6] * u + h[7] * v + 1; return z > 0.05 ? [(h[0] * u + h[1] * v + h[2]) / z, (h[3] * u + h[4] * v + h[5]) / z] : null; });
  return o.every(Boolean) ? o : null;
}
function le(fr, icons, { isU, ty }, rit = ritual(fr, icons, { isU, ty })) {
  const mask = F.suave(fr), s = SL.scanSlots(fr, icons, { ...(rit ? { skip: [rit.area] } : {}), isUnique: isU, typeOf: (x) => ty.get(x), mask, isBg: F.fundoFoto, fill: 0.18 }), unico = (i) => i.w * i.h > 1 || isU(i.name);
  // casa única de única/anel só com nota boa: na foto o brilho do cenário parece joia
  const items = s.items.filter((i) => !(i.w * i.h === 1 && isU(i.name) && i.score < 0.88));
  // moeda só fica em casa de fundo azul: sem azul em volta (ícone das abas) ou com nota baixa, vira pergunta
  const azul = (b) => { let n = 0, k = 0; for (let y = Math.round(b.y); y < b.y + b.h; y += 2) for (let x = Math.round(b.x); x < b.x + b.w; x += 2) { const i = (y * mask.width + x) * 4, m = mask.data; k++; if (m[i] > m[i + 2] && F.fundoFoto(m[i], m[i + 1], m[i + 2])) n++; } return n / k; };
  for (const i of items) if (i.w * i.h === 1 && !isU(i.name)) i.talvez = i.score < 0.81 || azul(i.box) < 0.06;
  items.push(...varre(fr, mask, s.cell || 0.0488 * fr.height, [...items.map((i) => i.box), ...(rit ? [rit.area] : [])], { ...SL._bank(icons, isU), wide: true }));
  if (rit) items.unshift(...rit.items);
  const nf = nitido(fr, mask);
  // a moldura do item adiado é um risco claro ao lado do número (1 virava 11): lê com ela e sem ela
  const semMoldura = (i) => {
    const b = i.box, e = b.w * 0.085, cru = quantos(fr, b), c1 = quantos(nf, b), com = cru.certeza > c1.certeza ? cru : c1, // com a luz estourada, realçar o contorno atrapalha
      W = nf.width, guarda = [];
    for (let y = Math.max(0, Math.floor(b.y - 2)); y < b.y + b.h * 0.45; y++) for (let x = Math.max(0, Math.floor(b.x - 3)); x < b.x + b.w * 0.6; x++) if (x < b.x + e || y < b.y + e) { const k = (y * W + x) * 4; guarda.push(k, nf.data[k], nf.data[k + 1], nf.data[k + 2]); nf.data.fill(20, k, k + 3); }
    const sem = quantos(nf, b); for (let j = 0; j < guarda.length; j += 4) for (let c = 0; c < 3; c++) nf.data[guarda[j] + c] = guarda[j + 1 + c];
    return com.q === sem.q ? (com.certeza > sem.certeza ? com : sem) : String(com.q) === '1' + sem.q ? sem : com.certeza > sem.certeza ? com : sem;
  };
  return items.map((i) => ({ name: i.name, score: i.score, box: i.box, w: i.w, h: i.h, talvez: !!i.talvez, ...(i.min ? { min: true } : {}), ...(i.adiado ? { adiado: true } : {}), unico: unico(i), ...(unico(i) || / \(Level \d+\)$/.test(i.name) ? { q: 1, certeza: 1 } : i.adiado && i.w * i.h === 1 ? semMoldura(i) : quantos(nf, i.box)) }));
}
module.exports = { ritual, sozinho, daGrade, ...F, le, quantos };
