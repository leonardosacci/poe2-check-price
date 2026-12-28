// Roda o reconhecimento fora da página (Web Worker), para a tela não travar enquanto lê
const L = require('./leitor'); let icons = null, tipos = null, unicos = null, pilhas = null;
onmessage = ({ data: m }) => {
  try {
    if (m.tipo === 'inicio') {
      const db = new Map(), d = m.atlas.data, W = m.atlas.width; tipos = new Map(); unicos = new Set(); pilhas = new Map();
      m.itens.forEach((x, k) => {
        if (x.t) tipos.set(x.n, x.t); if (x.u) unicos.add(x.n); if (x.p) pilhas.set(x.n, x.p); if (k >= m.comIcone) return;
        const c = new Uint8Array(32 * 32 * 3), X = (k % m.colunas) * 32, Y = Math.floor(k / m.colunas) * 32;
        for (let y = 0; y < 32; y++) for (let i = 0; i < 32; i++) { const a = ((Y + y) * W + X + i) * 4, b = (y * 32 + i) * 3; c[b] = d[a]; c[b + 1] = d[a + 1]; c[b + 2] = d[a + 2]; }
        db.set(x.n, { w: x.w, h: x.h, c });
      });
      icons = { db, size: db.size }; return postMessage({ tipo: 'pronto' });
    }
    const img = { data: m.data, width: m.w, height: m.h }, env = { isU: (n) => unicos.has(n) || !tipos.has(n), ty: tipos, pilha: pilhas }; let fr, itens, outros;
    const s = m.cantos ? L.marcado(img, m.cantos, icons, env) : L.sozinho(img, icons, env); if (!s) return postMessage({ tipo: 'naoachei', id: m.id }); ({ fr, itens, outros } = s);
    const rgba = new Uint8ClampedArray(fr.data.length); for (let i = 0; i < rgba.length; i += 4) { rgba[i] = fr.data[i + 2]; rgba[i + 1] = fr.data[i + 1]; rgba[i + 2] = fr.data[i]; rgba[i + 3] = 255; }
    postMessage({ tipo: 'tela', id: m.id, rgba, w: 1920, h: 1080 }, [rgba.buffer]);
    postMessage({ tipo: 'itens', id: m.id, itens, outros: outros || [] });
  } catch (e) { postMessage({ tipo: 'erro', id: m.id, erro: String((e && e.message) || e) }); }
};
