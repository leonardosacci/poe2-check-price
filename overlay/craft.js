// Craft: como um item foi feito, que mods podem sair nele e o jeito mais barato de fazer um igual.
// Os mods, os tiers e as tags de cada base vêm do RePoE (github.com/repoe-fork/poe2): data/craft.json.
// O PoE2 não publica os pesos dos mods (o RePoE só tem 0 ou 1). As chances são estimativas com os pesos do PoE2DB
// (data/craft-weights.json, CC BY-NC-SA 3.0, uso não comercial: ver craft-weights.LICENSE.md). Sem esse arquivo,
// cada tier que pode sair conta igual. O custo usa o preço das orbs no poe.ninja.
const DATA = require('./data/craft.json'); const { Sim, RASCUNHO } = require('./craft-sim');
let WEIGHTS = null; try { WEIGHTS = require('./data/craft-weights.json'); } catch { /* sem o arquivo: peso igual */ }

// orbs e o nível mínimo do mod que cada versão dá (Greater/Perfect só rolam mods a partir desse
// nível, mas o melhor tier de cada mod que cabe no item level nunca é excluído)
const ORBS = {
  transmute: [['Orb of Transmutation', 0], ['Greater Orb of Transmutation', 44], ['Perfect Orb of Transmutation', 70]],
  augment: [['Orb of Augmentation', 0], ['Greater Orb of Augmentation', 44], ['Perfect Orb of Augmentation', 70]],
  regal: [['Regal Orb', 0], ['Greater Regal Orb', 35], ['Perfect Regal Orb', 50]],
  exalt: [['Exalted Orb', 0], ['Greater Exalted Orb', 35], ['Perfect Exalted Orb', 50]],
  chaos: [['Chaos Orb', 0], ['Greater Chaos Orb', 35], ['Perfect Chaos Orb', 50]],
  alchemy: [['Orb of Alchemy', 0]],
};
const ORB_PT = { transmute: 'vira mágico com 1 mod', augment: 'põe o 2º mod no mágico', regal: 'vira raro com +1 mod', exalt: 'põe +1 mod no raro', chaos: 'tira 1 mod ao acaso e põe outro', alchemy: 'vira raro com 4 mods' };

// a família do mod é o texto sem os números: "Bleeding", "Poison" e "Ignite" dividem o grupo (não saem juntos), mas cada um tem seus tiers
const famOf = (t) => t.replace(/\(-?[\d.]+--?[\d.]+\)|\d+(?:\.\d+)?/g, '#').replace(/[+-](?=#)/g, '');
const MODS = DATA.mods.map(([id, side, name, groups, level, text, sw, domain]) => ({ id, side, name, groups, fam: famOf(text), level, text, sw, domain, re: null }));
const BASES = DATA.bases; // nome -> [classe, nível da base, tags]

// "+(80-89) to maximum Mana" -> regex que lê os números e as faixas de cada um
function compile(m) {
  if (m.re) return m;
  const ranges = []; let src = '';
  const parts = m.text.replace(/[−–]/g, '-').split(/(\((?:-?[\d.]+)-(?:-?[\d.]+)\)|-?\d+(?:\.\d+)?)/);
  for (const p of parts) {
    if (!p) continue;
    let r;
    if ((r = /^\((-?[\d.]+)-(-?[\d.]+)\)$/.exec(p))) { ranges.push([+r[1], +r[2]]); src += '(-?\\d+(?:\\.\\d+)?)'; }
    else if (/^-?\d+(?:\.\d+)?$/.test(p)) { ranges.push([+p, +p]); src += '(-?\\d+(?:\\.\\d+)?)'; }
    else src += p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  }
  m.re = new RegExp('^' + src + '$', 'i'); m.ranges = ranges; m.lines = m.text.split('\n').length;
  return m;
}
const tpl = (t) => t.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, '#').replace(/\n/g, ' / ');
const weightOf = (m, tags) => { for (const [t, w] of m.sw) if (tags.includes(t)) return w; return 0; };

// o peso muda com a classe e com o tipo de armadura: "Boots|dex_int_armour"
const keyOf = (b) => b[0] + '|' + (b[2].find((t) => /^(?:str|dex|int)(?:_(?:str|dex|int))*_armour$/.test(t)) || '');
function estimate(W, id, key) { const k = W.keys.indexOf(key), v = W.mods[id]; if (k < 0 || v == null) return 0; if (!Array.isArray(v)) return v; for (const w in v[1]) if (v[1][w].includes(k)) return +w; return v[0]; }
const median = (l) => { const s = [...l].sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
// põe o peso estimado em cada mod do pool. Peso 0 na fonte é "desconhecido", não "não sai": vale a mediana dos outros
// tiers do mesmo mod nessa base; se nenhum tier tem dado, a mediana do lado (prefixo/sufixo). Os dois ficam com noData.
function weigh(all, byGroup, key, W) {
  if (!W) return 'iguais';
  const est = new Map(all.map((m) => [m, estimate(W, m.id, key)])), known = (l) => l.map((m) => est.get(m)).filter((w) => w > 0);
  if (!known(all).length) return 'iguais'; // frascos: a fonte não tem peso nenhum
  const side = {}; for (const s of ['p', 's']) { const k = known(all.filter((m) => m.side === s)); side[s] = median(k.length ? k : known(all)); }
  for (const list of byGroup.values()) { const k = known(list); for (const m of list) { m.w = est.get(m) || (k.length ? median(k) : side[m.side]); m.noData = !est.get(m); } }
  return 'comunidade';
}

// os mods que podem sair numa base com esse item level, com o tier de cada um (T1 = o melhor)
function poolOf(base, ilvl, W = WEIGHTS) {
  const b = BASES[base]; if (!b) return null;
  const tags = b[2];
  const all = MODS.filter((m) => m.domain === (b[3] || 'item') && weightOf(m, tags) > 0).map((m) => ({ ...compile(m), w: weightOf(m, tags) }));
  const byGroup = new Map();
  for (const m of all) { const k = m.side + '|' + m.fam; if (!byGroup.has(k)) byGroup.set(k, []); byGroup.get(k).push(m); }
  for (const list of byGroup.values()) { list.sort((a, b) => b.level - a.level); list.forEach((m, i) => { m.tier = i + 1; m.tiers = list.length; }); }
  const weights = weigh(all, byGroup, keyOf(b), W);
  const ok = all.filter((m) => m.level <= (ilvl || 100));
  const top = new Map(); for (const m of ok) { const k = m.side + '|' + m.fam; if (!top.has(k) || m.level > top.get(k).level) top.set(k, m); }
  for (const m of top.values()) m.top = true;
  return { cls: b[0], tags, all, mods: ok, byGroup, weights };
}

// a base do item: raros têm a linha própria; mágicos trazem os nomes dos mods em volta ("Crackling Temple Maul of the Brute")
const NAMES = Object.keys(BASES).sort((a, b) => b.length - a.length);
function findBase(it) { const n = (it.base || '').replace(/^Superior /, ''); return BASES[n] ? n : NAMES.find((b) => (' ' + n + ' ').includes(' ' + b + ' ')) || null; }

// tira as faixas do Ctrl+Alt+C: "+94(87-100) to ..." -> "+94 to ..."
const stripRanges = (l) => l.replace(/(-?\d+(?:\.\d+)?)\((-?[\d.]+)-(-?[\d.]+)\)/g, '$1');

// lê o texto do item (Ctrl+C ou Ctrl+Alt+C) em blocos de mods, com lado e tier quando o jogo diz
function itemMods(raw) {
  const lines = raw.replace(/\r/g, '').split('\n').map((l) => l.trim());
  const out = []; let cur = null; let afterIlvl = false;
  for (const l of lines) {
    if (/^Item Level:/.test(l)) { afterIlvl = true; continue; }
    if (!afterIlvl) continue;
    if (/^-{6,}$/.test(l)) { cur = null; continue; }
    let h;
    if ((h = /^\{\s*(.*?)\s*\}$/.exec(l))) {
      const t = h[1];
      const side = /Prefix/i.test(t) ? 'p' : /Suffix/i.test(t) ? 's' : /Implicit/i.test(t) ? 'i' : /Unique/i.test(t) ? 'u' : null;
      const tier = /Tier:\s*(\d+)/i.exec(t), name = /"([^"]*)"/.exec(t);
      cur = { lines: [], side, tier: tier ? +tier[1] : null, name: name ? name[1] : '', desecrated: /Desecrated/i.test(t), fractured: /Fractured/i.test(t), header: true };
      out.push(cur); continue;
    }
    if (!l || /^(Corrupted|Mirrored|Sanctified|Unmodifiable|Split|(Fractured|Synthesised|Desecrated) Item)$/.test(l) || /^Unidentified/.test(l) || /^(Sockets|Requires|Quality|Note|Grants Skill):/.test(l) || /^".*"$/.test(l)) continue;
    let text = stripRanges(l).replace(/\s+—\s+Unscalable Value/i, ''); const tag = /\s*\((implicit|rune|enchant|desecrated|fractured|crafted|augmented|unmet)\)$/i.exec(text);
    let kind = 'explicit';
    if (tag) { kind = tag[1].toLowerCase(); text = text.slice(0, tag.index); if (kind === 'augmented' || kind === 'unmet') kind = 'explicit'; }
    if (!/\d|[a-z]/i.test(text)) continue;
    if (cur && cur.header) { cur.lines.push(text); if (kind === 'fractured') cur.fractured = true; if (kind === 'desecrated') cur.desecrated = true; if (kind !== 'explicit' && kind !== 'fractured' && kind !== 'desecrated') cur.kind = kind; continue; }
    out.push({ lines: [text], side: null, tier: null, kind, fractured: kind === 'fractured', desecrated: kind === 'desecrated' });
  }
  return out.map((b) => ({ ...b, kind: b.kind || (b.side === 'i' ? 'implicit' : 'explicit') }));
}

// acha o mod do pool que bate com as linhas (e cujo valor cai na faixa do tier)
function matchIn(list, lines, side, name) {
  const texts = [lines.join('\n')]; if (lines.length > 1) texts.push([...lines].reverse().join('\n')); // o jogo nem sempre usa a ordem dos dados
  let best = null, bestD = Infinity;
  for (const m of list) {
    if (side && side !== m.side) continue;
    compile(m); if (m.lines !== lines.length) continue;
    const r = m.re.exec(texts[0]) || (texts[1] && m.re.exec(texts[1])); if (!r) continue;
    let d = 0; r.slice(1).forEach((v, i) => { const [a, b] = m.ranges[i] || [0, 0]; const x = +v; const lo = Math.min(a, b), hi = Math.max(a, b); if (x < lo) d += lo - x; else if (x > hi) d += x - hi; });
    if (d < bestD || (d === bestD && name && m.name === name && best.name !== name)) { bestD = d; best = m; }
  }
  return best ? { mod: best, exact: bestD === 0 } : null;
}
// primeiro nos mods que as orbs dão nessa base; depois nos outros (Desecrated, essência...), marcados como fora das orbs
function matchLines(pool, lines, side, name) {
  const a = matchIn(pool.all, lines, side, name); if (a) return a;
  const b = matchIn(MODS.filter((m) => m.domain !== 'flask'), lines, side, name); if (!b) return null;
  return { ...b, mod: { ...b.mod, tier: null, tiers: 0, special: b.mod.domain === 'desecrated' ? 'desecrated' : /Essence/.test(b.mod.name + b.mod.id) ? 'essence' : 'other' } };
}

// junta linhas soltas (Ctrl+C sem Alt) em mods: tenta pares para os mods de duas linhas
function analyzeMods(pool, blocks) {
  const res = [];
  for (const b of blocks) {
    if (b.kind === 'implicit' || b.kind === 'rune' || b.kind === 'enchant' || b.side === 'i' || b.side === 'u') { res.push({ ...b, text: b.lines.join(' / ') }); continue; }
    if (b.header) { const m = b.lines.length ? matchLines(pool, b.lines, b.side, b.name) : null; res.push({ ...b, text: b.lines.join(' / '), mod: m?.mod || null, side: b.side || m?.mod.side, tier: b.tier || m?.mod.tier || null }); continue; }
    res.push({ ...b, text: b.lines[0] });
  }
  // linhas sem cabeçalho: junta pares quando formam um mod de 2 linhas
  for (let i = 0; i < res.length; i++) {
    const a = res[i]; if (a.header || a.mod || a.kind !== 'explicit' && !a.fractured && !a.desecrated) continue;
    const b = res[i + 1];
    if (b && !b.header && !b.mod && b.kind === a.kind) { const m2 = matchIn(pool.all, [a.lines[0], b.lines[0]]); if (m2 && m2.exact) { res.splice(i, 2, { ...a, lines: [a.lines[0], b.lines[0]], text: a.lines[0] + ' / ' + b.lines[0], mod: m2.mod, side: m2.mod.side, tier: m2.mod.tier }); continue; } }
    const m = matchLines(pool, a.lines); if (m) Object.assign(a, { mod: m.mod, side: m.mod.side, tier: m.mod.tier });
  }
  return res;
}

const QUALITY = (cls) => /Flask|Charm/.test(cls) ? "Glassblower's Bauble" : /Wand|Staff|Sceptre|Focus/.test(cls) && !/Warstaff/.test(cls) ? "Arcanist's Etcher" : /Armour|Helmet|Gloves|Boots|Shield|Buckler/.test(cls) ? "Armourer's Scrap" : /Ring|Amulet|Belt|Jewel/.test(cls) ? null : "Blacksmith's Whetstone";
const BONE = (cls) => /Ring|Amulet|Belt|Jewel/.test(cls) ? 'Collarbone' : /Armour|Helmet|Gloves|Boots|Shield|Buckler|Focus/.test(cls) ? 'Rib' : 'Jawbone';

// passos que explicam o item
function howMade(it, mods, pool) {
  const steps = [];
  const fr = mods.filter((m) => m.fractured), de = mods.filter((m) => m.desecrated);
  const ex = mods.filter((m) => (m.side === 'p' || m.side === 's') && m.kind !== 'rune');
  if (fr.length) steps.push({ icon: 'Fracturing Orb', title: fr.length > 1 ? `${fr.length} mods travados` : 'Um mod travado', text: `É Fractured: feito com uma Fracturing Orb (trava 1 mod ao acaso num raro com 4 ou mais mods).` });
  if (de.length) steps.push({ icon: `Ancient ${BONE(pool?.cls || it.cls)}`, title: 'Osso do Abismo usado', text: `${de.length > 1 ? de.length + ' mods são' : 'Um mod é'} Desecrated: osso do Abismo no item e depois revelar o mod (escolhe 1 de 3).` });
  const es = mods.filter((m) => m.mod?.special === 'essence' || /of the Essence/.test(m.name || ''));
  if (es.length) steps.push({ icon: 'Orb of Alchemy', title: 'Essência usada', text: `${es.map((m) => m.text).join('; ')}: esse mod vem de uma essência, não sai com as orbs comuns.` });
  if (it.quality > 0) { const q = QUALITY(pool?.cls || it.cls); steps.push({ icon: q || 'Orb of Augmentation', title: `Qualidade em ${it.quality}%`, text: q ? `Deixa os atributos da base mais fortes: ${q}.` : 'Deixa os atributos da base mais fortes.' }); }
  const socks = (/^Sockets:\s*(.+)$/m.exec(it.raw || '') || [])[1]; const nSock = socks ? (socks.match(/S/g) || []).length : 0;
  const runes = mods.filter((m) => m.kind === 'rune').length;
  if (nSock) steps.push({ icon: "Artificer's Orb", title: `${nSock} ${nSock === 1 ? 'soquete' : 'soquetes'}${runes ? ' com runas' : ''}`, text: `Soquetes vêm do Artificer's Orb${runes ? '; as runas são colocadas neles' : ''}.` });
  if (it.rarity === 'Rare') steps.push({ icon: 'Exalted Orb', title: `Raro com ${ex.length} mods`, text: 'Orbs: Transmutation, Augmentation, Regal e Exalted, ou Alchemy e depois Exalted/Chaos.' });
  else if (it.rarity === 'Magic') steps.push({ icon: 'Orb of Augmentation', title: `Mágico com ${ex.length} ${ex.length === 1 ? 'mod' : 'mods'}`, text: 'Transmutation e Augmentation.' });
  if (it.corrupted) steps.push({ icon: 'Vaal Orb', title: 'Corrompido', text: 'Vaal Orb: não dá mais para mudar os mods.' });
  return steps;
}

// mods possíveis, por grupo, com o melhor tier que sai nesse item level e a chance de sair num Exalted
function possible(pool) {
  const tot = pool.mods.reduce((s, m) => s + m.w, 0) || 1;
  const groups = new Map();
  for (const m of pool.mods) { const k = m.side + '|' + m.fam; const g = groups.get(k) || { side: m.side, group: m.fam, best: m, w: 0, n: 0, noData: 0 }; g.w += m.w; g.n++; if (m.noData) g.noData++; if (m.tier < g.best.tier) g.best = m; groups.set(k, g); }
  return [...groups.values()].map((g) => ({ side: g.side, group: g.group, text: tpl(g.best.text), range: g.best.text.replace(/\n/g, ' / '), tier: g.best.tier, tiers: g.best.tiers, level: g.best.level, chance: g.w / tot, n: g.n, noData: g.noData }))
    .sort((a, b) => (a.side === b.side ? b.chance - a.chance : a.side === 'p' ? -1 : 1));
}

const MODES = ['normal', 'greater', 'auto'];
const MODE_PT = { normal: 'orbs normais', greater: 'com Greater', auto: 'com Greater/Perfect' };
const ROUTE_PT = { orbs: 'Orbs um a um', alchemy: 'Alchemy + Exalted', chaos: 'Alchemy + Chaos' };

// tudo junto para o painel. price(nome) -> custo em exalted (null = sem preço)
async function analyze(it, price, choice = null, W = WEIGHTS, cancelado) {
  if (!it || !it.base) return { error: 'Sem item.' };
  const base = findBase(it);
  const pool = base && poolOf(base, it.ilvl || 82, W);
  if (!pool) return { error: `Não conheço a base "${it.base}" (o craft só funciona em equipamentos e frascos).` };
  const mods = analyzeMods(pool, itemMods(it.raw || ''));
  const how = howMade(it, mods, pool);
  const explicit = mods.filter((m) => m.mod && !m.mod.special && (m.side === 'p' || m.side === 's'));
  // mods do item que não entram nos caminhos: aparecem no painel com o motivo, em vez de sumir
  const outside = mods.filter((m) => (m.mod?.special && !m.desecrated) || (!m.mod && (m.header ? m.side === 'p' || m.side === 's' : m.kind === 'explicit' && /\d/.test(m.text)))).map((m) => ({ text: m.text, why: m.mod?.special === 'essence' || /of the Essence/.test(m.name || '') ? 'vem de essência' : m.mod ? 'não sai com orbs nessa base' : 'não reconhecido' }));
  // alvos: os mods que você marcou, com "esse tier ou melhor"; por padrão os de tier bom (metade de cima)
  const list = explicit.map((m, i) => {
    const c = choice?.[i]; const tier = m.mod.tier; // pelo valor, na numeração dos dados atuais (item antigo pode mostrar outro tier)
   
    const on = c ? !!c.on : !m.desecrated && tier <= Math.max(2, Math.ceil(m.mod.tiers / 3));
    const maxTier = c?.maxTier ? Math.max(1, Math.min(m.mod.tiers, +c.maxTier)) : tier;
    const tierList = pool.byGroup.get(m.mod.side + '|' + m.mod.fam), lvl = tierList.find((x) => x.tier === maxTier)?.level ?? m.mod.level;
    const noData = tierList.some((x) => x.noData && x.tier <= maxTier && x.level <= (it.ilvl || 82)); // algum tier aceito tem peso chutado
    return { i, text: m.text, side: m.mod.side, fam: m.mod.fam, groups: m.mod.groups, tier, tiers: m.mod.tiers, maxTier, on, fractured: !!m.fractured, desecrated: !!m.desecrated, name: m.name || m.mod.name, minLevel: lvl, range: tpl(m.mod.text), noData };
  });
  const targets = list.filter((t) => t.on && !t.desecrated);
  const missingPrice = new Set();
  const cost = (n) => { if (n === '__base') return 0; const p = price(n); if (p == null) { missingPrice.add(n); return 0; } return p; };
  let routes = [];
  if (targets.length) {
    const sim = new Sim(pool, targets, cost, ORBS, cancelado);
    for (const k of ['orbs', 'alchemy']) for (const mode of MODES) routes.push(await sim.route(k, mode));
    // o Chaos é longo: um rascunho de cada versão, e a conta fina só nas que ainda podem ser a mais barata
    const D = []; for (const mode of MODES) D.push(await sim.route('chaos', mode, RASCUNHO)); const semPreco = (r) => Object.keys(r.used).some((n) => price(n) == null), teto = Math.min(...D.filter((r) => r.ok && !semPreco(r)).map((r) => r.cost * (1 + 3 * r.err)));
    for (const r of D) routes.push(r.ok && !semPreco(r) && r.cost * (1 - 3 * r.err) > teto ? r : await sim.route('chaos', r.mode));
    for (const r of routes) { r.modeText = MODE_PT[r.mode]; for (const s of r.steps) s.what = ORB_PT[s.kind]; }
    // por caminho fica a versão mais barata (orbs normais ou Greater/Perfect)
    // orbs sem preço no poe.ninja: o caminho que usa alguma fica no fim, com aviso
    for (const r of routes) r.unpriced = Object.keys(r.used).filter((n) => price(n) == null);
    const rank = (r) => (r.cost == null ? 2e15 : r.unpriced.length ? 1e15 + r.cost : r.cost);
    const best = {}; for (const r of routes) if (r.ok && (!best[r.kind] || rank(r) < rank(best[r.kind]))) best[r.kind] = r;
    routes = ['orbs', 'alchemy', 'chaos'].map((k) => best[k] || routes.find((r) => r.kind === k)).filter(Boolean).map((r) => ({ ...r, title: ROUTE_PT[r.kind] })).sort((a, b) => rank(a) - rank(b));
  }
  // mods Desecrated: osso no final, 1 de 3 escolhas
  // a chance do osso não é mostrada: não há dado público de como as 3 opções são sorteadas
  const bones = mods.filter((m) => m.desecrated).map((m) => { const bone = `${(m.mod?.level || 0) >= 60 ? 'Ancient' : 'Preserved'} ${BONE(pool.cls)}`; return { text: m.text, bone, each: price(bone) }; });
  // weights: 'comunidade' (pesos do PoE2DB) ou 'iguais' (sem dado para essa base). noData: mods possíveis com tiers sem peso
  // na fonte ({ side, text, n: tiers sem dado, tiers: tiers que podem sair })
  const poss = possible(pool), noData = poss.filter((g) => g.noData).map((g) => ({ side: g.side, text: g.text, n: g.noData, tiers: g.n }));
  return { base, weights: pool.weights, noData, cls: pool.cls, ilvl: it.ilvl || null, how, mods: mods.map((m) => ({ text: m.text, side: m.side, tier: m.tier, tiers: m.mod?.tiers, kind: m.kind, fractured: !!m.fractured, desecrated: !!m.desecrated, name: m.name || m.mod?.name || '', range: m.mod ? m.mod.text.replace(/\n/g, ' / ') : '' })), targets: list, outside, possible: poss, routes, bones, missingPrice: [...missingPrice] };
}

module.exports = { WEIGHTS, keyOf, analyze, findBase, poolOf, itemMods, analyzeMods, matchLines, possible, Sim, ORBS, ROUTE_PT, BASES, stripRanges };
