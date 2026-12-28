// Lê nomes de itens escritos na foto (lista de runas da Expedition, em português ou em inglês) e casa com a lista de preços.
// Só a parte que não depende do navegador: quem reconhece as letras (Tesseract) entra por fora, em "leitores".
(() => {
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’`´]/g, '').replace(/[^a-z]+/g, ' ').trim();
  const nivel = (s) => { const m = String(s).match(/\(?\s*(?:level|n[ií]vel|lv)\D{0,2}(\d{1,2})/i); return m ? m[1] : ''; };
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1; let p = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) { const c = [i]; let m = i; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (c[j] < m) m = c[j]; } if (m > max) return max + 1; p = c; } return p[b.length];
  }
  // itens: [{n, b: nome em português}]. Os que só mudam no nível ficam juntos; quem decide é o número lido
  function indice(itens) {
    const nomes = new Map(), porTam = new Map();
    for (const x of itens) for (const s of new Set([x.n, x.b].filter(Boolean))) {
      const k = norm(s); if (k.length < 5) continue; const base = k.replace(/ (level|nivel)$/, ''); let e = nomes.get(base);
      if (!e) { nomes.set(base, (e = { k: base, niveis: null, n: null })); if (!porTam.has(base.length)) porTam.set(base.length, []); porTam.get(base.length).push(e); }
      const v = nivel(s); if (v) (e.niveis = e.niveis || new Map()).set(v, x.n); else e.n = x.n;
    }
    return { nomes, porTam };
  }
  function perto(I, t, folga) { // nome mais parecido; empate entre dois nomes não vale
    const h = I.nomes.get(t); if (h) return { e: h, d: 0 }; const max = Math.floor(t.length * folga); let m = null, d = max + 1, empate = false;
    for (let L = t.length - max; L <= t.length + max; L++) for (const e of I.porTam.get(L) || []) { const v = lev(t, e.k, Math.min(max, d)); if (v < d) { d = v; m = e; empate = false; } else if (v === d && v <= max) empate = true; }
    return m && !empate ? { e: m, d } : null;
  }
  const LETRA = { l: 1, i: 1, t: 1, '|': 1, '!': 1, z: 2, s: 5, g: 6, b: 6 };
  function quantos(ant) { // o que vem antes do nome: "3x", "1" (em português não tem x), "lx"
    const p = ant.trim().split(/\s+/).pop() || '', m = p.match(/(\d{1,3})\s?[xX×%*]?$/); if (m && +m[1] > 0) return { q: +m[1], certo: true };
    const g = p.toLowerCase().match(/^\W*([litzsgb|!])[x×%*]?$/); return { q: g ? LETRA[g[1]] : 1, certo: false };
  }
  // procura o nome dentro da linha: as runas desenhadas antes e a borda depois viram letras soltas
  function casa(I, linha, folga = 0.17) {
    linha = String(linha).replace(/(\d|\b[lI])[0O]r(?=b)/g, '$1 Or').replace(/(\d[xX×])(?=[A-Za-z]{3})/g, '$1 ').replace(/(\d)(?=[A-WYZ]|[a-wyzÀ-ú][a-zà-ú]{2})/g, '$1 '); // "10rbe" é "1 Orbe"
    const P = [...String(linha).matchAll(/[^\s]+/g)].map((m) => ({ t: m[0], a: m.index, k: norm(m[0]) })), total = P.reduce((s, p) => s + (p.k.length > 2 ? p.k.length : 0), 0); let r = null;
    for (let i = 0; i < P.length; i++) { if (!P[i].k) continue; for (let j = i; j < Math.min(P.length, i + 10); j++) {
      const t = P.slice(i, j + 1).map((p) => p.k).filter(Boolean).join(' ').replace(/ (level|nivel)\b.*$/, ''); if (t.length < 5) continue; const c = perto(I, t, folga); if (!c || (c.e.k.length < 9 && c.d > (c.e.k.length > 6 ? 1 : 0)) || c.e.k.replace(/ /g, '').length < total * 0.55) continue;
      const s = c.e.k.length - 3 * c.d; if (!r || s > r.s) r = { s, d: c.d, e: c.e, ant: linha.slice(0, P[i].a), dep: linha.slice(P[i].a) };
    } }
    if (!r) return null; const { q, certo } = quantos(r.ant), v = nivel(r.dep); let nome = r.e.n, semTabela = false;
    if (r.e.niveis) { nome = r.e.niveis.get(v); if (!nome && !v && r.e.n) nome = r.e.n; if (!nome) { const um = [...r.e.niveis.values()][0]; nome = um.replace(/\d+\)?$/, v ? v + ')' : '?)'); semTabela = true; } }
    return { nome, q, certo, d: r.d, k: r.e.k, semTabela };
  }

  // ---------- imagem: {data: RGBA, width, height} ----------
  function cinza(f) { const n = f.width * f.height, v = new Float32Array(n), d = f.data; for (let i = 0, p = 0; i < n; i++, p += 4) v[i] = 0.3 * d[p] + 0.59 * d[p + 1] + 0.11 * d[p + 2]; return { v, w: f.width, h: f.height }; }
  function muda(g, k) { // média da área ao reduzir (tira o moiré da TV), bilinear ao ampliar
    const w = Math.max(1, Math.round(g.w * k)), h = Math.max(1, Math.round(g.h * k)), o = new Float32Array(w * h); if (k === 1) return g;
    if (k < 1) { const A = new Float32Array(w * g.h), z = 1 / k; for (let y = 0; y < g.h; y++) for (let x = 0; x < w; x++) { const a = Math.floor(x * z), b = Math.max(a + 1, Math.min(g.w, Math.ceil((x + 1) * z))); let s = 0; for (let i = a; i < b; i++) s += g.v[y * g.w + i]; A[y * w + x] = s / (b - a); } for (let y = 0; y < h; y++) { const a = Math.floor(y * z), b = Math.max(a + 1, Math.min(g.h, Math.ceil((y + 1) * z))); for (let x = 0; x < w; x++) { let s = 0; for (let i = a; i < b; i++) s += A[i * w + x]; o[y * w + x] = s / (b - a); } } return { v: o, w, h }; }
    const at = (x, y) => g.v[Math.max(0, Math.min(g.h - 1, y)) * g.w + Math.max(0, Math.min(g.w - 1, x))]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const sx = (x + 0.5) / k - 0.5, sy = (y + 0.5) / k - 0.5, X = Math.floor(sx), Y = Math.floor(sy), a = sx - X, b = sy - Y; o[y * w + x] = (at(X, Y) * (1 - a) + at(X + 1, Y) * a) * (1 - b) + (at(X, Y + 1) * (1 - a) + at(X + 1, Y + 1) * a) * b; } return { v: o, w, h };
  }
  function corta(g, x, y, w, h, inc = 0, ax = 0) { // inc = inclinação da linha, que gira em torno de ax
    if (inc) { x = Math.max(0, Math.round(x)); w = Math.min(g.w - x, Math.round(w)); h = Math.round(h); if (w < 8 || h < 6) return null; const v = new Float32Array(w * h); for (let i = 0; i < w; i++) { const q = y + inc * (x + i - ax); for (let r = 0; r < h; r++) { const z = Math.max(0, Math.min(g.h - 1.001, q + r)), Y = z | 0, f = z - Y; v[r * w + i] = g.v[Y * g.w + x + i] * (1 - f) + g.v[(Y + 1) * g.w + x + i] * f; } } return { v, w, h, x, y }; }
    x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y)); w = Math.min(g.w - x, Math.round(w)); h = Math.min(g.h - y, Math.round(h)); if (w < 8 || h < 6) return null; const v = new Float32Array(w * h); for (let r = 0; r < h; r++) v.set(g.v.subarray((y + r) * g.w + x, (y + r) * g.w + x + w), r * w); return { v, w, h, x, y }; }
  function realce(g) { const s = Float32Array.from(g.v).sort(), at = (f) => s[Math.min(s.length - 1, Math.floor(s.length * f))], lo = at(0.01), hi = at(0.99), esc = at(0.5) < (lo + hi) / 2, k = 255 / Math.max(20, hi - lo); return { ...g, v: g.v.map((c) => { const z = Math.max(0, Math.min(255, (c - lo) * k)); return esc ? 255 - z : z; }) }; } // letra sempre escura no claro
  function local(g, raio) { // compara cada ponto com a vizinhança: não depende da cor do fundo nem do brilho desigual da foto
    const { v, w, h } = g, I = new Float64Array((w + 1) * (h + 1)), o = new Float32Array(w * h); for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += v[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + s; } }
    for (let y = 0; y < h; y++) { const a = Math.max(0, y - raio), b = Math.min(h, y + raio + 1); for (let x = 0; x < w; x++) { const c = Math.max(0, x - raio), e = Math.min(w, x + raio + 1), m = (I[b * (w + 1) + e] - I[a * (w + 1) + e] - I[b * (w + 1) + c] + I[a * (w + 1) + c]) / ((b - a) * (e - c)), d = (v[y * w + x] - m) * (m < 95 ? -1 : 1); o[y * w + x] = Math.max(0, Math.min(255, 235 + d * 3)); } } return { v: o, w, h };
  }
  function bmp(g) { // 8 bits em tons de cinza
    const L = (g.w + 3) & ~3, n = 1078 + L * g.h, b = new Uint8Array(n), D = new DataView(b.buffer); b[0] = 66; b[1] = 77; D.setUint32(2, n, true); D.setUint32(10, 1078, true); D.setUint32(14, 40, true); D.setInt32(18, g.w, true); D.setInt32(22, g.h, true); D.setUint16(26, 1, true); D.setUint16(28, 8, true); D.setUint32(34, L * g.h, true); D.setUint32(46, 256, true);
    for (let i = 0; i < 256; i++) b[54 + i * 4] = b[55 + i * 4] = b[56 + i * 4] = i; for (let y = 0; y < g.h; y++) for (let x = 0, o = 1078 + (g.h - 1 - y) * L; x < g.w; x++) b[o + x] = g.v[y * g.w + x]; return b;
  }
  const mediana = (L) => [...L].sort((a, b) => a - b)[L.length >> 1];

  // leitores: [{esparso(bmp), linha(bmp)}], cada um devolve [{texto, conf, x0, y0, x1, y1}]
  async function le(foto, itens, leitores) {
    const I = itens.nomes ? itens : indice(itens), g = cinza(foto), maior = Math.max(g.w, g.h), k = maior > 2200 ? 2200 / maior : maior < 1300 ? Math.min(2, 1300 / maior) : 1, p = muda(g, k);
    const N = leitores.length, duas = await Promise.all([realce(p), local(p, 14)].map((im, i) => (async () => { if (N < 2 && i) await null; return leitores[i % N].esparso(bmp(im)); })()));
    let L = duas.flat().filter((l) => norm(l.texto).length > 2 && l.y1 - l.y0 > 6).map((l) => ({ t: l.texto, c: l.conf, x0: l.x0 / k, y0: l.y0 / k, x1: l.x1 / k, y1: l.y1 / k, inc: l.inc }));
    const alt = L.filter((l) => l.c > 60).map((l) => l.y1 - l.y0); if (!alt.length) return { itens: [], avisos: [] }; const th = mediana(alt);
    const comp = L.filter((l) => l.c > 60 && l.x1 - l.x0 > th * 5 && Math.abs(l.inc) < 0.12), inc = comp.length > 1 ? mediana(comp.map((l) => l.inc)) : 0; for (const l of L) { const m = (l.x1 + l.x0) / 2, h = l.y1 - l.y0; l.cy = (l.y0 + l.y1) / 2 - inc * m; l.h = Math.min(Math.max(h - Math.abs(inc) * (l.x1 - l.x0), th * 0.6), th * 1.6); } // cy: altura da linha já sem a inclinação da foto
    // pedaços da mesma linha viram uma só ("3x Greater Cha" + "os Orb")
    const J = []; for (const l of L.sort((a, b) => a.x0 - b.x0)) { const { h, cy } = l, j = J.find((q) => Math.abs(q.cy - cy) < th * 0.6 && l.x0 - q.x1 < th * 3); if (j) { j.x1 = Math.max(j.x1, l.x1); j.x0 = Math.min(j.x0, l.x0); j.t.push(l.t); j.c = Math.max(j.c, l.c); } else J.push({ x0: l.x0, x1: l.x1, cy, h, t: [l.t], c: l.c }); }
    const vale = J.map((j) => ({ ...j, m: Math.max(...j.t.map((t) => { const c = casa(I, t, 0.4); return c ? 2 : 0; })) })).filter((j) => j.m || j.c > 45).sort((a, b) => b.m - a.m || b.c - a.c).slice(0, 48);
    const achados = [], avisos = []; let prox = 0;
    // cada linha é lida até duas leituras darem o mesmo nome, quantidade e nível; sem acordo, vale a maioria e fica em dúvida
    const forca = (n) => n.k.length - 3 * n.d, rele = async (R, j) => { const lidos = [...j.t], V = j.t.map((t) => casa(I, t)).filter(Boolean); let vazias = 0;
      for (const px of [36, 48, 28, 42]) { const c = corta(g, j.x0 - th * 5, j.cy - th * 0.95, j.x1 - j.x0 + th * 7, th * 1.9, inc || 1e-9); if (!c) break; const l = await R.linha(bmp(realce(muda(c, Math.max(0.3, Math.min(5, px / th)))))), t = l.map((x) => x.texto).join(' ').trim(); lidos.push(t); const n = casa(I, t); if (n) V.push(n); else if (++vazias > 1 && !V.length) break; if (escolhe(V)?.certo) break; }
      return { m: escolhe(V), lidos }; };
    const escolhe = (V) => { if (!V.length) return null; const top = V.reduce((a, b) => (forca(b) > forca(a) ? b : a)), D = V.filter((n) => n.k === top.k), conta = (F, f) => { const c = new Map(); for (const n of F) c.set(f(n), (c.get(f(n)) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0] || [null, 0]; };
      const [q, nq] = conta(D.filter((n) => n.certo), (n) => n.q), comNivel = D.filter((n) => !/\?/.test(n.nome)), [nome, nn] = conta(comNivel.length ? comNivel : D, (n) => n.nome), x = D.find((n) => n.nome === nome); return { ...x, d: top.d, q: q || x.q, certo: nq > 1 && (nn > 1 || !/\d/.test(nome)) }; };
    const poe = (j, { m, lidos }) => { const box = { x: j.x0, y: j.cy + inc * (j.x0 + j.x1) / 2 - th * 0.7, w: j.x1 - j.x0, h: th * 1.4 }, cy = j.cy;
      if (m) { const i = achados.findIndex((a) => Math.abs(a.cy - cy) < th * (a.k === m.k ? 1.6 : 0.8) && a.box.x < j.x1 + th && box.x < a.box.x + a.box.w + th); const v = { ...m, box, cy }; if (i < 0) achados.push(v); else if (forca(m) > forca(achados[i]) || (m.k === achados[i].k && m.certo && !achados[i].certo)) achados[i] = v; }
      else if (lidos.some((t) => /tem unico|unico (muito )?raro|unique item/.test(norm(t))) && !avisos.some((a) => Math.abs(a.y - box.y) < th)) avisos.push({ ...box, muito: lidos.some((t) => /muito raro|very rare/.test(norm(t))) }); if (le.ve) le.ve(m, lidos); };
    const fila = async (T) => { prox = 0; await Promise.all(leitores.map(async (R) => { while (prox < T.length) { const j = T[prox++]; poe(j, await rele(R, j)); } })); };
    await fila(vale);
    // as linhas da lista terminam na mesma borda: relê as que ficaram no meio e a primeira leitura pulou
    const dir = (a) => a.box.x + a.box.w, col = achados.map((a) => achados.filter((b) => Math.abs(dir(a) - dir(b)) < th * 1.5)).sort((a, b) => b.length - a.length)[0] || [];
    if (col.length > 1) { const R = mediana(col.map(dir)), ys = col.map((a) => a.cy), larg = Math.max(...col.map((a) => a.box.w)), y0 = Math.max(0, Math.min(...ys) - th * 14), y1 = Math.min(g.h, Math.max(...ys) + th * 14), f = corta(g, R - th * 4.5, y0, th * 4.5, y1 - y0, inc || 1e-9), nova = [];
      if (f) { const z = local(f, Math.round(th * 0.8)); let s = -1; for (let y = 0; y <= z.h; y++) { let t = 0; if (y < z.h) for (let x = 0; x < z.w; x++) if (z.v[y * z.w + x] < 150) t++; const on = t > z.w * 0.05 && t < z.w * 0.75; if (on && s < 0) s = y; else if (!on && s >= 0) { const h = y - s, cy = f.y + (s + y) / 2; if (h > th * 0.4 && h < th * 2 && !achados.some((b) => Math.abs(b.cy - cy) < th)) nova.push({ x0: R - larg * 1.1, x1: R, cy, t: [], m: 0 }); s = -1; } } }
      await fila(nova.slice(0, 24)); }
    achados.sort((a, b) => a.box.y - b.box.y);
    return { itens: achados.map((a) => ({ name: a.nome, q: a.q, certo: a.certo, d: a.d, semTabela: a.semTabela, box: a.box })), avisos };
  }
  const T = { le, indice, casa, norm }; if (typeof module !== 'undefined') module.exports = T; else window.Texto = T;
})();
