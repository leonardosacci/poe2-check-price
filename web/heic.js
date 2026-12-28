// Foto HEIC/HEIF (padrão no iPhone e opção nos Samsung): o Chrome não abre sozinho. A libheif, sem mudança e em arquivo
// separado (LGPL-3.0, github.com/strukturag/libheif, empacotada por catdad-experiments/libheif-js), decodifica aqui no aparelho.
const V = self.location.search; importScripts('libheif.js' + V);
const pronta = fetch('libheif.wasm' + V).then((r) => { if (!r.ok) throw new Error('rede'); return r.arrayBuffer(); }).then((wasmBinary) => new Promise((ok, no) => { const m = self.libheif({ wasmBinary, onAbort: () => no(new Error('memória')) }); if (m && m.then) m.then(ok, no); else if (m.calledRun || m.HeifDecoder) ok(m); else m.onRuntimeInitialized = () => ok(m); }));
onmessage = async ({ data: { buf, max } }) => {
  try {
    const L = await pronta.catch(() => { throw new Error('rede'); }), T = new L.HeifDecoder().decode(new Uint8Array(buf)); if (!T || !T.length) throw new Error('arquivo');
    const im = T.find((x) => x.is_primary && x.is_primary()) || T[0], w = im.get_width(), h = im.get_height(); if (w * h > 60e6) throw new Error('grande');
    const d = await new Promise((ok, no) => im.display({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }, (r) => (r ? ok(r) : no(new Error('arquivo'))))); for (const x of T) if (x.free) x.free();
    // reduz aqui, se for maior que o que a leitura usa
    const k = Math.min(1, max / Math.max(w, h)), b = await createImageBitmap(new ImageData(d.data, w, h), k < 1 ? { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'high' } : undefined); postMessage({ b }, [b]);
  } catch (e) { postMessage({ erro: e.message }); }
};
