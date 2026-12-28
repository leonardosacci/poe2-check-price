// Roda o reconhecimento fora da página (Web Worker), para a tela não travar enquanto lê. Este arquivo é o coordenador e
// também cada ajudante: o coordenador abre até 3 cópias dele e divide o trabalho entre os núcleos do aparelho
const L = require('./leitor'); let icons = null, env = null, quadro = null, eq;
function prepara(m) {
  const db = new Map(), d = m.atlas.data, W = m.atlas.width, tipos = new Map(), unicos = new Set(), pilha = new Map();
  m.itens.forEach((x, k) => {
    if (x.t) tipos.set(x.n, x.t); if (x.u) unicos.add(x.n); if (x.p) pilha.set(x.n, x.p); if (k >= m.comIcone) return;
    const c = new Uint8Array(32 * 32 * 3), X = (k % m.colunas) * 32, Y = Math.floor(k / m.colunas) * 32;
    for (let y = 0; y < 32; y++) for (let i = 0; i < 32; i++) { const a = ((Y + y) * W + X + i) * 4, b = (y * 32 + i) * 3; c[b] = d[a]; c[b + 1] = d[a + 1]; c[b + 2] = d[a + 2]; }
    db.set(x.n, { w: x.w, h: x.h, c });
  });
  icons = { db, size: db.size }; env = { isU: (n) => unicos.has(n) || !tipos.has(n), ty: tipos, pilha };
}
function equipe(m) {
  const quantos = Math.max(0, Math.min(3, (navigator.hardwareConcurrency || 2) - 1)), A = []; const fila = [];
  const aqui = (t) => { try { t.ok(L.TAREFAS[t.nome](t.arg, t.fr, icons, env)); } catch (e) { t.no(e); } };
  const anda = () => { for (const a of A) if (a.pronto && !a.t && fila.length) { const t = (a.t = fila.shift()); if (t.fr && a.fr !== t.fr) { a.fr = t.fr; a.w.postMessage({ tipo: 'quadro', data: t.fr.data, width: t.fr.width, height: t.fr.height }); } a.w.postMessage({ tipo: 'faz', nome: t.nome, arg: t.arg }); } };
  const cai = (a) => { const i = A.indexOf(a); if (i < 0) return; A.splice(i, 1); a.w.terminate(); if (a.t) fila.unshift(a.t); if (!A.some((x) => x.pronto)) while (fila.length) aqui(fila.shift()); else anda(); }; // ajudante que falhou: outro faz o trabalho dele
  try { for (let i = 0; i < quantos; i++) { const a = { w: new Worker(self.location.href), pronto: false, t: null, fr: null }; a.w.onmessage = ({ data: r }) => { if (r.tipo === 'pronto') a.pronto = true; else if (r.tipo === 'feito') { const t = a.t; a.t = null; t.ok(r.r); } else return cai(a); anda(); }; a.w.onerror = (e) => { e.preventDefault(); cai(a); }; a.w.postMessage({ ...m, ajudante: true }); A.push(a); } } catch (e) { /* navegador sem worker dentro de worker: faz tudo aqui */ }
  const lanca = (T, fr) => { if (A.filter((a) => a.pronto).length < 2) return Promise.resolve(T.map(([nome, arg]) => L.TAREFAS[nome](arg, fr, icons, env))); return Promise.all(T.map(([nome, arg]) => new Promise((ok, no) => { fila.push({ nome, arg, fr, ok, no }); anda(); }))); };
  return { get n() { const p = A.filter((a) => a.pronto).length; return p < 2 ? 1 : p; }, junto: lanca, roda: (nome, args, fr) => lanca(args.map((a) => [nome, a]), fr) };
}
onmessage = async ({ data: m }) => {
  try {
    if (m.tipo === 'inicio') { prepara(m); if (!m.ajudante) eq = equipe(m); postMessage({ tipo: 'pronto' }); return void setTimeout(() => L.aquece(icons, env), 0); }
    if (m.tipo === 'quadro') { quadro = { data: m.data, width: m.width, height: m.height }; return; }
    if (m.tipo === 'faz') return postMessage({ tipo: 'feito', r: L.TAREFAS[m.nome](m.arg, quadro, icons, env) });
    const img = { data: m.data, width: m.w, height: m.h }, s = m.cantos ? await L.marcado(img, m.cantos, icons, env, eq) : await L.sozinho(img, icons, env, eq); if (!s) return postMessage({ tipo: 'naoachei', id: m.id });
    const { fr, itens, outros } = s, rgba = new Uint8ClampedArray(fr.data.length); for (let i = 0; i < rgba.length; i += 4) { rgba[i] = fr.data[i + 2]; rgba[i + 1] = fr.data[i + 1]; rgba[i + 2] = fr.data[i]; rgba[i + 3] = 255; }
    postMessage({ tipo: 'tela', id: m.id, rgba, w: 1920, h: 1080 }, [rgba.buffer]);
    postMessage({ tipo: 'itens', id: m.id, itens, outros: outros || [] });
  } catch (e) { postMessage({ tipo: 'erro', id: m.id, erro: String((e && e.message) || e) }); }
};
