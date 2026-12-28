// Baixa os ícones dos itens que têm preço para web/icones (fora do git): node web/icones.js
// A arte vem do RePoE (github.com/repoe-fork/poe2), a mesma fonte do app de Windows. O que não estiver lá usa
// o ícone que o poe.ninja manda com o preço. Só baixa o que falta.
const fs = require('fs'), path = require('path'), sharp = require('sharp'), { listaPrecos, SEM_PRECO } = require('./monta'), { repoeUrl } = require('../overlay/art'), { cellsOf } = require('../overlay/icons');
const D = path.join(__dirname, 'icones');
(async () => {
  fs.mkdirSync(D, { recursive: true }); const { lista: precos } = await listaPrecos(), lista = [...precos, ...SEM_PRECO.map((name) => ({ name }))], tem = new Set(fs.readdirSync(D).map((f) => f.split('__')[0]));
  const falta = lista.filter((x) => !tem.has(x.name) && !/[\\/]/.test(x.name)); let i = 0, ok = 0; const erros = [];
  const baixa = async (url) => { for (let t = 0; ; t++) try { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return Buffer.from(await r.arrayBuffer()); } catch (e) { if (t >= 2 || /40[34]/.test(e.message)) throw e; await new Promise((o) => setTimeout(o, 800 * (t + 1))); } };
  const um = async (x) => {
        let e; for (const u of [repoeUrl(x.name), x.icon]) if (u) try { const img = sharp(await baixa(u)).ensureAlpha().png(), m = await img.metadata(), c = cellsOf(m.width, m.height); // o tamanho desenhado, não o da base
      await img.toFile(path.join(D, `${x.name}__${c.w}x${c.h}.png`)); ok++; return; } catch (z) { e = z; }
    erros.push(`${x.name}: ${e ? e.message : 'sem ícone'}`);
  };
  await Promise.all(Array.from({ length: 10 }, async () => { while (i < falta.length) await um(falta[i++]); }));
  const total = tem.size + ok; console.log(`${ok} ícones baixados, ${total} no total, ${erros.length} falharam${erros.length ? ': ' + erros.slice(0, 5).join('; ') : ''}`); if (total < 800) throw new Error('ícones de menos: o site leria errado');
})().catch((e) => { console.error(e.message); process.exit(1); });
