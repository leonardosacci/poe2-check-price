// Roda o reconhecimento fora da página (Web Worker), para a tela não travar enquanto lê
const L = require('./leitor'); let icons = null, tipos = null, unicos = null;
onmessage = ({ data: m }) => {
  try {
    if (m.tipo === 'inicio') {
      const db = new Map(), d = m.atlas.data, W = m.atlas.width; tipos = new Map(); unicos = new Set();
      m.itens.forEach((x, k) => {
        if (x.t) tipos.set(x.n, x.t); if (x.u) unicos.add(x.n); if (k >= m.comIcone) return;
        const c = new Uint8Array(32 * 32 * 3), X = (k % m.colunas) * 32, Y = Math.floor(k / m.colunas) * 32;
        for (let y = 0; y < 32; y++) for (let i = 0; i < 32; i++) { const a = ((Y + y) * W + X + i) * 4, b = (y * 32 + i) * 3; c[b] = d[a]; c[b + 1] = d[a + 1]; c[b + 2] = d[a + 2]; }
        db.set(x.n, { w: x.w, h: x.h, c });
      });
      icons = { db, size: db.size }; return postMessage({ tipo: 'pronto' });
    }
    const img = { data: m.data, width: m.w, height: m.h }, env = { isU: (n) => unicos.has(n) || !tipos.has(n), ty: tipos }; let fr, itens;
    if (m.cantos) { const q = m.oque && m.oque !== 'tv' ? L.daGrade(m.cantos, m.oque) : m.cantos; if (!q) throw new Error('cantos'); fr = L.endireita(img, q, 1920, 1080); L.niveis(fr); }
    else { const s = L.sozinho(img, icons, env); if (!s) return postMessage({ tipo: 'naoachei', id: m.id }); ({ fr, itens } = s); }
    const rgba = new Uint8ClampedArray(fr.data.length); for (let i = 0; i < rgba.length; i += 4) { rgba[i] = fr.data[i + 2]; rgba[i + 1] = fr.data[i + 1]; rgba[i + 2] = fr.data[i]; rgba[i + 3] = 255; }
    postMessage({ tipo: 'tela', id: m.id, rgba, w: 1920, h: 1080 }, [rgba.buffer]);
    postMessage({ tipo: 'itens', id: m.id, itens: itens || L.le(fr, icons, env) });
  } catch (e) { postMessage({ tipo: 'erro', id: m.id, erro: String((e && e.message) || e) }); }
};
