// Monta a versão web em web/dist (fora do git): node web/monta.js [pasta dos ícones] [liga]
// Os ícones (Nome__LxA.png) são arte do jogo: ficam fora do repositório e viram uma folha de 32×32 na montagem.
// O poe.ninja não deixa o navegador buscar os preços direto, então eles são gravados aqui, com a data à vista na página.
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const O = path.join(__dirname, '..', 'overlay'), D = path.join(__dirname, 'dist'), { PNG } = require('pngjs');
const { Prices } = require(path.join(O, 'prices')), { iconRGB } = require(path.join(O, 'stash'));
const OFICINA = { mods: { oficina: 'web/oficina.js', craft: 'overlay/craft.js', 'craft-sim': 'overlay/craft-sim.js', item: 'overlay/item.js' }, carga: { craft: 'overlay/data/craft.json', 'craft-weights': 'overlay/data/craft-weights.json', trade: 'web/dados/trade.json' } };
const CARGA = { digitos: 'data/digitos.json', romanos: 'data/romanos.json', selo: 'data/selo.json' };

function pacote() { // junta os arquivos do reconhecimento num só, sem ferramenta externa
  const mods = { leitor: path.join(__dirname, 'leitor.js'), foto: path.join(__dirname, 'foto.js'), acha: path.join(__dirname, 'acha.js'), stash: path.join(O, 'stash.js'), digitos: path.join(O, 'digitos.js'), grade: path.join(O, 'grade.js'), trabalhador: path.join(__dirname, 'trabalhador.js') };
  return junta(mods, Object.fromEntries(Object.entries(CARGA).map(([n, f]) => [n, path.join(O, f)])), 'trabalhador');
}
function junta(mods, carga, entrada) {
  let s = '// Gerado por web/monta.js. Fonte: web/ e overlay/ do projeto.\nconst M = {}, C = {}; const Buffer = { from: (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0)) }; const dado = (n) => C[n].exports;\n';
  s += "const FILA = [], CANAL = new MessageChannel(); CANAL.port1.onmessage = () => FILA.shift()(); const setImmediate = (f) => { FILA.push(f); CANAL.port2.postMessage(0); };\n";
  s += "const require = (p) => { const n = p.split('/').pop().replace(/\\.js(on)?$/, ''); if (!C[n]) { C[n] = { exports: {} }; M[n](C[n], C[n].exports, require); } return C[n].exports; };\n";
  for (const [n, f] of Object.entries(carga)) s += `C['${n}.json'] = { exports: ${fs.readFileSync(f, 'utf8').trim()} };\n`;
  for (const [n, f] of Object.entries(mods)) s += `M['${n}'] = (module, exports, require) => {\n${fs.readFileSync(f, 'utf8').replace(/require\('([^']*\/)?([\w-]+)\.json'\)/g, "dado('$2.json')")}\n};\n`;
  return s + `require('./${entrada}');\n`;
}
async function liga() { const r = await fetch('https://poe.ninja/poe2/api/data/index-state', { headers: { Accept: 'application/json' } }); const j = await r.json(); return (j.economyLeagues.find((l) => l.indexed) || j.economyLeagues[0]).name; }

async function listaPrecos(l) {
  const pr = new Prices(fs.mkdtempSync(path.join(os.tmpdir(), 'precos-')), fetch), r = await pr.refresh({ league: l || await liga() });
  if (r.n < 500 || !pr.divine) throw new Error(`preços de menos (${r.n}): ` + pr.errors.join('; ')); // melhor manter o site de antes do que publicar pela metade
  return { pr, r, lista: pr.list };
}
// Aparecem muito na mochila e o poe.ninja não dá preço: o site reconhece e diz o que é, em vez de ignorar
const SEM_PRECO = [...Array.from({ length: 16 }, (_, i) => `Waystone (Tier ${i + 1})`), ...['Breach', 'Expedition', 'Delirium', 'Ritual', 'Irradiated', 'Overseer', 'Abyss', 'Temple'].map((n) => n + ' Tablet'), ...['Lavish', 'Ornate', 'Banded', 'Signet', 'Revelatory'].map((n) => n + ' Wombgift')];
module.exports = { listaPrecos, SEM_PRECO };
const hash = (b) => crypto.createHash('sha1').update(b).digest('hex').slice(0, 10);

if (require.main === module) (async () => {
  const pasta = process.argv[2] || path.join(__dirname, 'icones'), { pr, r } = await listaPrecos(process.argv[3]);
  const preco = new Map(pr.list.map((x) => [x.name, x])), itens = [], cores = [];
  for (const f of fs.readdirSync(pasta).sort()) {
    const m = f.match(/^(.+)__(\d+)x(\d+)\.png$/); if (!m) continue; const p = PNG.sync.read(fs.readFileSync(path.join(pasta, f))), d = p.data; for (let i = 0; i < d.length; i += 4) { const a = d[i]; d[i] = d[i + 2]; d[i + 2] = a; }
    const x = preco.get(m[1]); preco.delete(m[1]); itens.push({ n: m[1], w: +m[2], h: +m[3], ...(x ? { e: +x.ex.toPrecision(5), t: x.type } : SEM_PRECO.includes(m[1]) ? { t: 'SemPreco' } : {}), ...(x && x.kind === 'unique' ? { u: 1 } : {}) }); cores.push(iconRGB(p, 32));
  }
  const pilha = new Map(Object.entries(JSON.parse(fs.readFileSync(path.join(__dirname, 'dados', 'pilha.json')))).flatMap(([n, L]) => L.map((x) => [x, +n]))); for (const x of itens) if (pilha.has(x.n)) x.p = pilha.get(x.n);
  const comIcone = itens.length, colunas = 32, W = colunas * 32, H = Math.ceil(comIcone / colunas) * 32, folha = new PNG({ width: W, height: H, colorType: 2 }); folha.data.fill(255);
  cores.forEach((c, k) => { for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const a = ((Math.floor(k / colunas) * 32 + y) * W + (k % colunas) * 32 + x) * 4, b = (y * 32 + x) * 3; folha.data[a] = c[b]; folha.data[a + 1] = c[b + 1]; folha.data[a + 2] = c[b + 2]; } });
  const PT = JSON.parse(fs.readFileSync(path.join(__dirname, 'dados', 'nomes-pt.json'), 'utf8'));
  for (const x of preco.values()) itens.push({ n: x.name, w: 1, h: 1, e: +x.ex.toPrecision(5), t: x.type, ...(x.kind === 'unique' ? { u: 1 } : {}) }); // sem ícone: só para acrescentar à mão
  for (const n of ['Aldur', 'Medved', 'Olroth', 'Uhtred', 'Vorana'].map((n) => n + "'s Saga")) if (!itens.some((x) => x.n === n)) itens.push({ n, w: 1, h: 1, t: 'SemPreco' }); // prêmios da Expedition sem preço no poe.ninja
  const fora = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, 'dados', 'unicos-fora.json'), 'utf8'))); for (const x of itens) if (x.u && (fora.has(x.n) || x.t === 'UniqueSanctumRelics')) x.f = 1; // só de chefe, do Sekhemas ou fora do jogo
  for (const x of itens) if (PT[x.n]) x.b = PT[x.n]; // nome em português
  fs.mkdirSync(path.join(D, 'fontes'), { recursive: true });
  const png = PNG.sync.write(folha, { colorType: 2 }), arq = `icones-${hash(png)}.png`; for (const f of fs.readdirSync(D)) if (/^icones.*\.png$/.test(f)) fs.unlinkSync(path.join(D, f));
  fs.writeFileSync(path.join(D, arq), png); // nome muda com o conteúdo: preços novos com folha velha trocariam os itens
  fs.writeFileSync(path.join(D, 'dados.json'), JSON.stringify({ liga: r.league, quando: pr.t, divine: pr.divine, comIcone, colunas, folha: arq, itens }));
  fs.writeFileSync(path.join(D, 'leitor.js'), pacote()); const abs = (o) => Object.fromEntries(Object.entries(o).map(([n, f]) => [n, path.join(__dirname, '..', f)])); fs.writeFileSync(path.join(D, 'oficina.js'), junta(abs(OFICINA.mods), abs(OFICINA.carga), 'oficina'));
  for (const f of ['estilo.css', 'app.js', 'abas.js', 'heic.js', 'texto.js', 'site.webmanifest', 'icone.svg']) fs.copyFileSync(path.join(__dirname, f), path.join(D, f));
  const HF = path.join(__dirname, 'node_modules', 'libheif-js', 'libheif-wasm'); for (const f of ['libheif.js', 'libheif.wasm']) fs.copyFileSync(path.join(HF, f), path.join(D, f)); fs.copyFileSync(path.join(HF, 'LICENSE'), path.join(D, 'libheif-LICENSE.txt'));
  // leitor de letras (Tesseract), só baixado quando a foto tem texto. A pasta leva a versão no nome
  const NM = path.join(__dirname, 'node_modules'), TD = path.join(D, 'letras'), TV = JSON.parse(fs.readFileSync(path.join(NM, 'tesseract.js', 'package.json'))).version; fs.mkdirSync(TD, { recursive: true });
  for (const f of ['tesseract.min.js', 'worker.min.js']) fs.copyFileSync(path.join(NM, 'tesseract.js', 'dist', f), path.join(TD, f));
  for (const f of ['', '-simd', '-relaxedsimd']) fs.copyFileSync(path.join(NM, 'tesseract.js-core', `tesseract-core${f}-lstm.wasm.js`), path.join(TD, `tesseract-core${f}-lstm.wasm.js`));
  fs.copyFileSync(path.join(NM, '@tesseract.js-data', 'por', '4.0.0_best_int', 'por.traineddata.gz'), path.join(TD, 'por.traineddata.gz')); fs.copyFileSync(path.join(NM, 'tesseract.js', 'LICENSE.md'), path.join(TD, 'LICENSE.txt'));
  fs.copyFileSync(path.join(O, 'icon.png'), path.join(D, 'icone.png'));
  for (const f of fs.readdirSync(path.join(O, 'ui', 'fontes'))) if (/texturina.*700|barlow.*(500|700)|OFL/i.test(f)) fs.copyFileSync(path.join(O, 'ui', 'fontes', f), path.join(D, 'fontes', f));
  fs.copyFileSync(path.join(O, 'ui', 'arte', 'pedra.png'), path.join(D, 'pedra.png')); fs.copyFileSync(path.join(O, 'ui', 'fmt.js'), path.join(D, 'fmt.js'));
  // versão no endereço: o navegador nunca mistura arquivos de duas montagens
  const v = hash(['app.js', 'abas.js', 'leitor.js', 'oficina.js', 'heic.js', 'libheif.js', 'texto.js', 'estilo.css', 'fmt.js'].map((f) => fs.readFileSync(path.join(D, f))).join()); fs.writeFileSync(path.join(D, 'index.html'), fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace(/(href|src)="(estilo\.css|app\.js|abas\.js|fmt\.js)"/g, `$1="$2?v=${v}"`).replace('data-v=""', `data-v="${v}"`));
  console.log(`${r.league}: ${itens.length} itens, ${comIcone} com ícone, ${itens.slice(0, comIcone).filter((x) => x.e == null).length} deles sem preço; divine = ${pr.divine.toFixed(1)} ex${pr.errors.length ? '; avisos: ' + pr.errors.join('; ') : ''}`);
})().catch((e) => { console.error(e.message); process.exit(1); });
