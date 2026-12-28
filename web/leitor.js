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
  const uma = (i) => { const [, min, um] = LEITURAS[i], r = D.readOne(fr, b, { glyphs: glifos(i), dim: true, min, um, ink: 95 }); return r ? { q: +r.t, m: r.m, i } : { q: 1, m: 0, nada: true, i }; }, v = [uma(1), uma(0)];
  if (!(v[0].q === v[1].q && Math.min(v[0].m, v[1].m) >= 0.86 && !/^1./.test(v[0].q))) v.push(uma(2)); // duas claras e iguais bastam (menos 11, 12...: o risco da moldura parece 1)
  const soma = new Map(); v.forEach((r) => soma.set(r.q, (soma.get(r.q) || 0) + (r.i === 1 ? 1.1 : 1) + (r.nada ? 0 : 0.3))); const q = [...soma].sort((x, y) => y[1] - x[1])[0][0];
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
async function ritual(fr, icons, env, eq = so) {
  // câmera de celular costuma estourar a luz: se a grade não aparece, procura de novo com o preto rebaixado
  const luz = [[0, 1], [22, 0.8], [40, 0.7], [60, 0.7]], juntas = eq.n > 1 ? await eq.roda('sem', luz, fr) : null; let g = null;
  for (let i = 0; i < luz.length; i++) { const q = juntas ? juntas[i] : TAREFAS.sem(luz[i], fr); if (q && (!g || q.n > g.n)) g = q; if (g && g.n >= 108) break;
  }
  if (!g || g.n < 95) return null;
  // os adiados vêm primeiro (colunas da esquerda): o selo deles mostra o deslocamento exato da grade na foto
  const conta = (x, y, c, cols) => { let n = 0, t = 0; for (let k = 0; k < cols; k++) for (let r = 0; r < G.ROWS; r++) { const v = SL.selo(fr, { x: x + k * c, y: y + r * c, w: c, h: c }); if (v >= 0.6) { n++; t += v; } } return { n, t }; };
  let m = { ...conta(g.x, g.y, g.c, 2), x: g.x, y: g.y, c: g.c }; const u = g.c / 70;
  for (const dy of [-6, -3, 0, 3, 6]) for (const dx of [-9, -6, -3, 0, 3, 6, 9]) if (dx || dy) { const x = g.x + dx * u, y = g.y + dy * u, c = g.c - (dx * u) / G.COLS, q = conta(x, y, c, 2); if (q.t > m.t + 0.05) m = { ...q, x, y, c }; }
  if (m.n >= 2) Object.assign(g, { x: m.x, y: m.y, c: m.c }); const selos = conta(g.x, g.y, g.c, 6).n;
  if (selos < 3 && (g.n < 110 || g.fora > 0.6)) return null;
  const area = { x: g.x, y: g.y, w: G.COLS * g.c, h: G.ROWS * g.c };
  // dentro da janela e em volta dela ao mesmo tempo
  const casas = { x: g.x, y: g.y, c: g.c, cols: G.COLS, rows: G.ROWS }, n = eq.n, r = await eq.junto([['resto', area], ...(n > 1 ? Array.from({ length: n * 2 }, (_, i) => ['adianta', { g: casas, i, n: n * 2 }]) : [])], fr, icons, env), resto = r.shift(); // a mais longa primeiro
  const items = TAREFAS.grade(casas, fr, icons, env, new Map(r.flat()));
  return { area, resto, items: items.map((i) => ({ ...i, talvez: !!i.aprox || i.score < 0.72 })) };
}
// Foto de perto ou de longe, sem marcar cantos: acha a janela pela grade e põe na escala certa. Primeiro
// o Ritual, depois baú e mochila. Muito cheios, os itens tapam as linhas: aí a página pede os cantos
async function sozinho(img, icons, env, eq = so) {
  const pre = A.prepara(img), tela = (c) => { const fr = F.endireita(img, c.q, 1920, 1080); if (fr) { F.niveis(fr); fr.ox = c.X; fr.oy = c.Y; } return fr; };
  for (const c of (await A.cantos(pre, { cols: G.COLS, rows: G.ROWS, px: 306, py: 266, c: 52.7 }, eq)).slice(0, 3)) { const fr = tela(c), rit = fr && await ritual(fr, icons, env, eq); if (rit) return { fr, itens: await le(fr, icons, env, rit, eq) }; }
  for (const c of (await A.cantos(pre, { cols: 12, rows: 5, c: LADO }, eq)).slice(0, 4)) { const fr = tela(c), g = fr && janela(fr); if (g) { const j = daJanela(fr, g, icons, env); if (!j.items.length && !j.outros.length) continue; return { fr, itens: await le(fr, icons, env, j, eq), outros: j.outros }; } }
  return null;
}
const LADO = 52.7; // casa de uma tela 1920x1080
// A casa existe? Vazia: risco em pelo menos 3 lados. Com item: fundo azul em volta da arte
function temCasa(fr, X, Y, c) {
  const d = fr.data, W = fr.width, H = fr.height, x = Math.round(X), y = Math.round(Y), z = Math.round(c), L = (a, b) => { const i = (b * W + a) * 4; return Math.max(d[i], d[i + 1], d[i + 2]); }; if (x < 6 || y < 6 || x + z + 6 >= W || y + z + 6 >= H) return false;
  const lado = (f) => { let on = 0, n = 0; for (let t = 6; t < z - 6; t += 3) { n++; const m = Math.max(f(t, -2), f(t, -1), f(t, 0), f(t, 1), f(t, 2)); if (m - Math.min(f(t, -5), f(t, 5)) > 6 && m > 12) on++; } return on / n; };
  if ([lado((t, o) => L(x + t, y + o)), lado((t, o) => L(x + t, y + z + o)), lado((t, o) => L(x + o, y + t)), lado((t, o) => L(x + z + o, y + t))].filter((u) => u > 0.55).length >= 3) return true;
  return temFundo(fr, x, y, z);
}
function temFundo(fr, x, y, z) {
  const d = fr.data, W = fr.width; let az = 0, n = 0; for (let t = 0.12; t <= 0.88; t += 0.06) for (const u of [0.1, 0.16, 0.84, 0.9]) for (const [a, b] of [[t, u], [u, t]]) { const i = (Math.round(y + b * z) * W + Math.round(x + a * z)) * 4; n++; if (d[i] > d[i + 2] && F.fundoFoto(d[i], d[i + 1], d[i + 2])) az++; } return az / n > 0.35;
}
// Com as casas já alinhadas em (X, Y): em volta, qual bloco de 12 colunas é a janela inteira? 12 linhas é baú, 5 é mochila
function janela(fr) {
  const c = LADO, m = new Map(), X = fr.ox, Y = fr.oy, t = (k, r) => { const q = k + ',' + r; if (!m.has(q)) m.set(q, temCasa(fr, X + k * c, Y + r * c, c)); return m.get(q); };
  for (const rows of [12, 5]) { let b = null; for (let r = -rows; r <= 5; r++) for (let k = -12; k <= 12; k++) { let n = 0; for (let j = 0; j < rows; j++) for (let i = 0; i < 12; i++) if (t(k + i, r + j)) n++; if (!b || n > b.n) b = { n, k, r }; }
    if (b.n < 12 * rows * 0.83) continue; let fora = 0; for (let j = 0; j < rows; j++) fora += t(b.k - 1, b.r + j) + t(b.k + 12, b.r + j); for (let i = 0; i < 12; i++) fora += t(b.k + i, b.r - 1) + t(b.k + i, b.r + rows);
    if (fora > (24 + 2 * rows) * 0.3) return null; return { x: X + b.k * c, y: Y + b.r * c, c, cols: 12, rows, n: b.n }; } // continua para fora: baú de 24x24 ou outra coisa
  return null;
}
function daJanela(fr, g, icons, { isU, ty }) {
  const items = SL.gridItems(fr, g, icons, { isUnique: isU, typeOf: (x) => ty.get(x), foto: true }).map((i) => ({ ...i, talvez: i.score < 0.78 })), outros = [];
  // casa com item que não foi reconhecido: a página avisa em vez de esconder
  for (let r = 0; r < g.rows; r++) for (let k = 0; k < g.cols; k++) { const x = g.x + k * g.c, y = g.y + r * g.c, X = x + g.c / 2, Y = y + g.c / 2; if (!items.some(({ box: b }) => X > b.x && X < b.x + b.w && Y > b.y && Y < b.y + b.h) && temFundo(fr, Math.round(x), Math.round(y), Math.round(g.c))) outros.push({ x, y, w: g.c, h: g.c }); }
  return { area: { x: g.x, y: g.y, w: g.cols * g.c, h: g.rows * g.c }, items, outros };
}
// Pontos marcados à mão: são os cantos da TV ou só os da grade? Testa cada janela e fica com a que tem casas no lugar certo
const GRADES = [[12, 5], [12, 10, 306, 266], [12, 12]];
async function marcado(img, q, icons, env, eq = so) {
  let m = null; for (const [cols, rows, px, py] of GRADES) {
    const c = LADO, X = px ?? 960 - (cols / 2) * c, Y = py ?? 540 - (rows / 2) * c, t = daGrade(q, cols, rows, X, Y), fr = t && F.endireita(img, t, 1920, 1080); if (!fr) continue; F.niveis(fr);
    // a mão treme e muita gente inclui a moldura: aceita a grade um pouco menor ou deslocada
    for (const e of [0, 0.012, 0.025, 0.04]) for (const f of e ? [0, 0.012, 0.025, 0.04, 0.06] : [0, 0.03]) { const w = cols * c * (1 - 2 * e), h = rows * c * (1 - 2 * f), x = X + cols * c * e, y = Y + rows * c * f; let n = 0; for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) if (temCasa(fr, x + (k * w) / cols, y + (r * h) / rows, (w / cols + h / rows) / 2)) n++; if (!m || n / (cols * rows) > m.p) m = { p: n / (cols * rows), cols, rows, px, py, e, f }; }
  }
  if (m && m.p >= 0.6) {
    // refaz a procura das linhas só na parte marcada; sem linhas à vista (tudo cheio), usa os pontos corrigidos
    const { cols, rows, e, f } = m, W = cols * 110, H = rows * 110, h = F.homografia(W, H, q), P = ([x, y]) => { const z = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / z, (h[3] * x + h[4] * y + h[5]) / z]; }, X = m.px ?? 960 - (cols / 2) * LADO, Y = m.py ?? 540 - (rows / 2) * LADO;
    const mao = daGrade([[e, f], [1 - e, f], [1 - e, 1 - f], [e, 1 - f]].map(([x, y]) => P([x * W, y * H])), cols, rows, X, Y), nota = (fr, x, y) => { let n = 0; for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) if (temCasa(fr, x + k * LADO, y + r * LADO, LADO)) n++; return n; };
    let b = null; const testa = (t, x, y) => { const fr = t && F.endireita(img, t, 1920, 1080); if (!fr) return; F.niveis(fr); for (const r of [-1, 0, 1]) for (const k of [-1, 0, 1]) { const n = nota(fr, x + k * LADO, y + r * LADO); if (!b || n > b.n) b = { fr, n, x: x + k * LADO, y: y + r * LADO }; } };
    testa(mao, X, Y); for (const c of (await A.cantos(A.prepara(F.endireita(img, q, W, H)), { cols, rows, px: m.px, py: m.py, c: LADO }, eq)).slice(0, 3)) testa(c.q.map(P), c.X, c.Y);
    const j = (rows === 10 && await ritual(b.fr, icons, env, eq)) || daJanela(b.fr, { x: b.x, y: b.y, c: LADO, cols, rows }, icons, env); const itens = await le(b.fr, icons, env, j, eq), certos = (L) => L.filter((i) => !i.talvez).length;
    if (certos(itens) >= 3 && b.n >= cols * rows * 0.8) return { fr: b.fr, itens, outros: j.outros };
    const fr = F.endireita(img, q, 1920, 1080); F.niveis(fr); const tv = await le(fr, icons, env, undefined, eq); return certos(tv) > certos(itens) || !(itens.length + (j.outros || []).length) ? { fr, itens: tv } : { fr: b.fr, itens, outros: j.outros }; // na dúvida, lê dos dois jeitos
  }
  const fr = F.endireita(img, q, 1920, 1080); F.niveis(fr); return { fr, itens: await le(fr, icons, env, undefined, eq) };
}
// cantos da grade -> cantos da TV, com a grade em X, Y e a casa no tamanho certo
function daGrade(q, cols, rows, X, Y) {
  const h = F.homografia(cols * LADO, rows * LADO, q); if (!h) return null;
  const o = [[0, 0], [1920, 0], [1920, 1080], [0, 1080]].map(([x, y]) => { const u = x - X, v = y - Y, z = h[6] * u + h[7] * v + 1; return z > 0.05 ? [(h[0] * u + h[1] * v + h[2]) / z, (h[3] * u + h[4] * v + h[5]) / z] : null; });
  return o.every(Boolean) ? o : null;
}
// uma vez por tela: a versão suave (acha as casas) e a nítida (lê os números)
const FEITO = new WeakMap(), suaveDe = (fr) => { let v = FEITO.get(fr); if (!v) FEITO.set(fr, (v = { mask: F.suave(fr) })); return v.mask; }, nitidaDe = (fr) => { const m = suaveDe(fr), v = FEITO.get(fr); return (v.nf = v.nf || nitido(fr, m)); };
// tudo o que está fora da janela já lida (area pode ser null)
function resto(fr, icons, { isU, ty }, area) {
  const mask = suaveDe(fr), s = SL.scanSlots(fr, icons, { ...(area ? { skip: [area] } : {}), isUnique: isU, typeOf: (x) => ty.get(x), mask, isBg: F.fundoFoto, fill: 0.18 });
  // casa única de única/anel só com nota boa: na foto o brilho do cenário parece joia
  const items = s.items.filter((i) => !(i.w * i.h === 1 && isU(i.name) && i.score < 0.88));
  // moeda só fica em casa de fundo azul: sem azul em volta (ícone das abas) ou com nota baixa, vira pergunta
  const azul = (b) => { let n = 0, k = 0; for (let y = Math.round(b.y); y < b.y + b.h; y += 2) for (let x = Math.round(b.x); x < b.x + b.w; x += 2) { const i = (y * mask.width + x) * 4, m = mask.data; k++; if (m[i] > m[i + 2] && F.fundoFoto(m[i], m[i + 1], m[i + 2])) n++; } return n / k; };
  for (const i of items) if (i.w * i.h === 1 && !isU(i.name)) i.talvez = i.score < 0.81 || azul(i.box) < 0.06;
  items.push(...varre(fr, mask, s.cell || 0.0488 * fr.height, [...items.map((i) => i.box), ...(area ? [area] : [])], { ...SL._bank(icons, isU), wide: true }));
  return items;
}
// quantidade de cada item
function conta(fr, L) {
  const nf = nitidaDe(fr);
  // a moldura do item adiado é um risco claro ao lado do número (1 virava 11): lê com ela e sem ela
  const semMoldura = (i) => {
    const b = i.box, e = b.w * 0.085, cru = quantos(fr, b), W = nf.width, guarda = []; // com a luz estourada, realçar o contorno atrapalha: lê dos dois jeitos
    for (let y = Math.max(0, Math.floor(b.y - 2)); y < b.y + b.h * 0.45; y++) for (let x = Math.max(0, Math.floor(b.x - 3)); x < b.x + b.w * 0.6; x++) if (x < b.x + e || y < b.y + e) { const k = (y * W + x) * 4; guarda.push(k, nf.data[k], nf.data[k + 1], nf.data[k + 2]); nf.data.fill(20, k, k + 3); }
    const sem = quantos(nf, b), volta = () => { for (let j = 0; j < guarda.length; j += 4) for (let c = 0; c < 3; c++) nf.data[guarda[j] + c] = guarda[j + 1 + c]; }; volta();
    if (cru.q === sem.q && !/^1./.test(cru.q) && Math.max(cru.certeza, sem.certeza) >= 0.85) return cru.certeza > sem.certeza ? cru : sem; // as duas claras: não precisa da terceira
    const c1 = quantos(nf, b), com = cru.certeza > c1.certeza ? cru : c1;
    return com.q === sem.q ? (com.certeza > sem.certeza ? com : sem) : String(com.q) === '1' + sem.q ? sem : com.certeza > sem.certeza ? com : sem;
  };
  return L.map((i) => (i.adiado && i.w * i.h === 1 ? semMoldura(i) : quantos(nf, i.box)));
}
async function le(fr, icons, env, rit, eq = so) {
  if (rit === undefined) rit = await ritual(fr, icons, env, eq); const { isU, pilha } = env, unico = (i) => i.w * i.h > 1 || isU(i.name);
  const items = [...(rit ? rit.items : []), ...((rit && rit.resto) || (await eq.junto([['resto', rit ? rit.area : null]], fr, icons, env))[0])];
  const lidos = items.map((i) => ({ name: i.name, score: i.score, box: i.box, w: i.w, h: i.h, talvez: !!i.talvez, ...(i.min ? { min: true } : {}), ...(i.adiado ? { adiado: true } : {}), unico: unico(i), q: 1, certeza: 1 }));
  const L = lidos.filter((i) => !unico(i) && !/ \(Level \d+\)$|^Waystone| Tablet$| Wombgift$/.test(i.name)), n = eq.n > 1 ? eq.n * 3 : 1, partes = Array.from({ length: n }, (_, k) => L.filter((_, i) => i % n === k)).filter((x) => x.length);
  (await eq.junto(partes.map((p) => ['conta', p]), fr, icons, env)).forEach((r, k) => r.forEach((x, i) => Object.assign(partes[k][i], x)));
  // mochila, baú comum e Ritual respeitam a pilha máxima do jogo (a aba de moedas não): número acima dela é erro de leitura
  if (rit && pilha) for (const i of lidos) { const p = pilha.get(i.name), a = rit.area, x = i.box.x + i.box.w / 2, y = i.box.y + i.box.h / 2; if (p && i.q > p && x > a.x && x < a.x + a.w && y > a.y && y < a.y + a.h) { if (p === 1) i.q = 1; i.certeza = p === 1 ? 1 : 0; } }
  return lidos;
}
// Cada pedaço do trabalho que pode rodar num ajudante (trabalhador.js). Sem ajudantes, roda aqui mesmo, um depois do outro
const TAREFAS = {
  grosso: (a) => A.grosso(a), colunas: (a) => A.FINO.colunas(a), linhas: (a) => A.FINO.linhas(a),
  sem: ([preto, ganho], fr) => G.semTexto(preto ? escurece(fr, preto, ganho) : fr, true),
  adianta: ({ g, i, n }, fr, icons, { isU }) => SL.adianta(fr, g, icons, isU, i, n),
  grade: (g, fr, icons, { isU, ty }, memo) => SL.gridItems(fr, g, icons, { isUnique: isU, typeOf: (x) => ty.get(x), adiados: true, foto: true, memo }),
  resto: (area, fr, icons, env) => resto(fr, icons, env, area),
  conta: (L, fr) => conta(fr, L),
};
const so = { n: 1, junto: async (T, fr, icons, env) => T.map(([nome, a]) => TAREFAS[nome](a, fr, icons, env)) };
const aquece = (icons, env) => { SL.aquece(icons, env.isU); for (const i of [0, 1, 2]) glifos(i); };
module.exports = { TAREFAS, aquece, ritual, sozinho, marcado, daGrade, janela, ...F, le, quantos };
