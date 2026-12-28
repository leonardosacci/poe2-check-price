// Oficina: craft, busca no trade e leitura do build, tudo no aparelho. Roda num Web Worker, carregado só quando a aba abre.
const C = require('../overlay/craft'), { parseItem, modKey } = require('../overlay/item'), IDS = require('./dados/trade.json');
const LADO = { p: 'Prefix', s: 'Suffix' };
// classe da base (craft.json) -> [categoria do trade, nome em português]
const CLASSE = {
  Ring: ['accessory.ring', 'Anel'], Amulet: ['accessory.amulet', 'Amuleto'], Belt: ['accessory.belt', 'Cinto'], Helmet: ['armour.helmet', 'Elmo'], 'Body Armour': ['armour.chest', 'Peitoral'], Gloves: ['armour.gloves', 'Luvas'], Boots: ['armour.boots', 'Botas'],
  TowerShield: ['armour.shield', 'Escudo'], CrestShield: ['armour.shield', 'Escudo'], Buckler: ['armour.buckler', 'Broquel'], Focus: ['armour.focus', 'Foco'], Quiver: ['armour.quiver', 'Aljava'], Bow: ['weapon.bow', 'Arco'], Crossbow: ['weapon.crossbow', 'Besta'],
  Wand: ['weapon.wand', 'Varinha'], Staff: ['weapon.staff', 'Cajado'], Warstaff: ['weapon.warstaff', 'Bastão'], Sceptre: ['weapon.sceptre', 'Cetro'], Spear: ['weapon.spear', 'Lança'], Flail: ['weapon.flail', 'Mangual'], Talisman: ['weapon.talisman', 'Talismã'], Dagger: ['weapon.dagger', 'Adaga'], Claw: ['weapon.claw', 'Garra'],
  'One Hand Mace': ['weapon.onemace', 'Maça de uma mão'], 'Two Hand Mace': ['weapon.twomace', 'Maça de duas mãos'], 'One Hand Sword': ['weapon.onesword', 'Espada de uma mão'], 'Two Hand Sword': ['weapon.twosword', 'Espada de duas mãos'], 'One Hand Axe': ['weapon.oneaxe', 'Machado de uma mão'], 'Two Hand Axe': ['weapon.twoaxe', 'Machado de duas mãos'],
  LifeFlask: ['flask', 'Frasco de vida'], ManaFlask: ['flask', 'Frasco de mana'],
};
const linha1 = (t) => t.replace(/\n/g, ' / '), semSinal = (t) => t.replace(/\+(?=#)/g, '').replace(/\s+/g, ' ').trim(), faixas = (t) => t.replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, '$1');

// ---------- item montado à mão ----------
function base(nome, ilvl) {
  const pool = C.poolOf(nome, ilvl); if (!pool) return null; const chance = new Map(C.possible(pool).map((x) => [x.side + '|' + x.group, x])), fam = [];
  for (const [k, L] of pool.byGroup) {
    const vale = L.filter((m) => m.level <= ilvl); if (!vale.length) continue; const c = chance.get(k);
    fam.push({ side: L[0].side, fam: L[0].fam, nome: linha1(L[0].fam), chance: c ? c.chance : 0, estimado: !!(c && c.noData), tiers: vale.map((m) => ({ t: m.tier, nivel: m.level, texto: linha1(m.text) })) });
  }
  return { base: nome, ilvl, classe: (CLASSE[pool.cls] || [])[1] || pool.cls, pesos: pool.weights, fam: fam.sort((a, b) => b.chance - a.chance) };
}
const achaMod = (pool, m) => { const L = pool.byGroup.get(m.side + '|' + m.fam); return L && (L.find((x) => x.tier === m.tier) || L[L.length - 1]); };
// texto como o do jogo, para o mesmo cálculo do app de Windows
function texto(it) {
  const pool = C.poolOf(it.base, it.ilvl), L = it.mods.map((m) => { const x = achaMod(pool, m); return x && `{ ${LADO[m.side]} Modifier "${x.name}" (Tier: ${x.tier}) }\n${faixas(x.text)}`; }).filter(Boolean);
  return `Item Class: ${pool.cls}\nRarity: Rare\nItem\n${it.base}\n--------\nItem Level: ${it.ilvl}\n--------\n${L.join('\n')}`;
}
async function craft(it, precos, cancelado) {
  const r = await C.analyze(parseItem(texto(it)), (n) => precos[n] ?? null, it.mods.map((m) => ({ on: true, maxTier: m.tier })), undefined, cancelado);
  return { error: r.error, pesos: r.weights, routes: r.routes, missingPrice: r.missingPrice, estimados: (r.targets || []).filter((t) => t.noData).length };
}

// ---------- busca no trade ----------
const ARMA = /Bow|Wand|staff|Sceptre|Spear|Flail|Talisman|Dagger|Claw|Mace|Sword|Axe/i, ROUPA = /Armour|Helmet|Gloves|Boots|Shield|Buckler|Focus/, DEFESA = /Armour|Evasion|Energy Shield|Block/;
// o id do mod e o valor pedido: a média dos números na linha, como o trade faz com "Adds # to #"
function filtro(linha, cls, folga = 1) {
  const { key, values } = modKey(faixas(linha)); let id = IDS[semSinal(key)]; if (!id) return null;
  if (Array.isArray(id)) id = (DEFESA.test(key) ? ROUPA.test(cls) : ARMA.test(cls)) ? id[0] : id[1]; // local = o número do próprio item
  const neg = id.endsWith('-') ? -1 : 1, v = values.length ? (values.reduce((a, b) => a + b, 0) / values.length) * neg * folga : null, n = v == null ? null : (v < 0 ? Math.ceil : Math.floor)(v * 100) / 100;
  return { id: 'explicit.' + id.replace(/-$/, ''), ...(n == null ? {} : { value: n < 0 ? { max: n } : { min: n } }) };
}
async function trade(it, liga, soBase) {
  const pool = C.poolOf(it.base, it.ilvl), F = [], fora = [];
  for (const m of it.mods) { const x = achaMod(pool, m); if (x) for (const l of x.text.split('\n')) { const f = filtro(l, pool.cls); if (!f) fora.push(l); else if (!F.some((y) => y.id === f.id)) F.push(f); } }
  const cat = (CLASSE[pool.cls] || [])[0], q = { status: { option: 'online' }, stats: [{ type: 'and', filters: F }], filters: { type_filters: { filters: { rarity: { option: 'nonunique' }, ...(!soBase && cat ? { category: { option: cat } } : {}) } } }, ...(soBase ? { type: it.base } : {}) };
  return { url: await endereco(q, liga), n: F.length, fora, query: q };
}
// a consulta vai dentro do endereço: JSON -> gzip -> base64url, como nos links do próprio site e do PoB2
async function endereco(q, liga) {
  const b = new Uint8Array(await new Response(new Blob([JSON.stringify(q)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); let s = ''; for (const c of b) s += String.fromCharCode(c);
  return `https://pathofexile2.com/trade/search/poe2/${encodeURIComponent(liga || 'Standard')}/${btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

// ---------- mods de um item de verdade (texto do jogo ou do PoB) ----------
function lidos(raw, nomeBase, ilvl) {
  const pool = C.poolOf(nomeBase, ilvl); if (!pool) return null;
  return C.analyzeMods(pool, C.itemMods(raw)).filter((m) => m.kind !== 'implicit' && m.kind !== 'rune' && m.kind !== 'enchant').map((m) => ({ texto: m.text, side: m.side, fam: m.mod && !m.mod.special ? m.mod.fam : null, tier: m.mod && !m.mod.special ? m.mod.tier : null, tiers: m.mod?.tiers || 0 }));
}
async function colado(t) {
  const it = parseItem(t); if (!it) return { erro: 'Isto não parece o texto de um item do jogo.' }; const b = C.findBase(it); if (!b) return { erro: `Não conheço a base "${it.base}".` };
  const ilvl = it.ilvl || 82, r = await C.analyze(it, () => null, C.itemMods(t).map(() => ({ on: false }))); return { base: b, ilvl, nome: it.name, how: r.how, mods: lidos(t, b, ilvl) };
}

// ---------- build ----------
const DESC = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&amp;': '&' }, limpa = (s) => String(s || '').replace(/&(?:lt|gt|quot|apos|amp);/g, (x) => DESC[x]);
const attr = (s, k) => limpa((new RegExp(`\\b${k}="([^"]*)"`).exec(s) || [])[1]);
async function abreCodigo(t) {
  let s = String(t || '').trim(); if (!s) throw new Error('Cole o código do build.'); if (s.startsWith('<')) return s;
  const m = /^(?:https?:\/\/)?pobb\.in\/(?:raw\/)?([\w-]+)\/?$/i.exec(s);
  if (m) { try { const r = await fetch(`https://pobb.in/${m[1]}/raw`); if (!r.ok) throw 0; s = (await r.text()).trim(); } catch { throw new Error('O navegador não conseguiu abrir o link. No pobb.in, copie o código do build e cole aqui.'); } }
  else if (/^https?:/i.test(s)) throw new Error('Cole o código do build, não o link desta página.');
  let xml; try { const b = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').replace(/\s+/g, '')), (c) => c.charCodeAt(0)); const r = new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))); xml = await r.text(); } catch { throw new Error('Código inválido. Copie de novo, inteiro, no Path of Building 2.'); }
  if (!xml.includes('<PathOfBuilding')) throw new Error('Isto não parece um build do Path of Building 2.'); return xml;
}
const SLOTS = { 'Weapon 1': 'Arma', 'Weapon 2': 'Mão secundária', Helmet: 'Elmo', 'Body Armour': 'Peitoral', Gloves: 'Luvas', Boots: 'Botas', Amulet: 'Amuleto', Belt: 'Cinto', 'Ring 1': 'Anel 1', 'Ring 2': 'Anel 2', 'Ring 3': 'Anel 3' };
const NOTAS = [[0.7, 'EXCELENTE'], [0.5, 'BOM'], [0.33, 'OK'], [0.17, 'FRACO'], [0, 'MUITO FRACO']];
const STATS = [['TotalEHP', 'Vida efetiva'], ['Life', 'Vida'], ['EnergyShield', 'Escudo de energia'], ['Mana', 'Mana'], ['Spirit', 'Spirit'], ['Armour', 'Armadura'], ['Evasion', 'Evasão'], ['FireResist', 'Res. fogo', '%'], ['ColdResist', 'Res. gelo', '%'], ['LightningResist', 'Res. raio', '%'], ['ChaosResist', 'Res. caos', '%']];
// "{crafted}{range:0.5}+(10-20) to..." -> "+15 to..."
const valorPob = (l) => { const r = /\{range:([\d.]+)\}/.exec(l), f = r ? +r[1] : 0.5; return l.replace(/\{[^}]*\}/g, '').replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, (_, a, b) => { const v = +a + (b - a) * f; return String(/\./.test(a + b) ? Math.round(v * 100) / 100 : Math.round(v)); }).trim(); };
function itemPob(t, nivel) {
  const L = limpa(t).split('\n').map((x) => x.trim()).filter(Boolean), rar = (/^Rarity:\s*(\w+)/i.exec(L[0] || '') || [])[1] || '', nomes = /RARE|UNIQUE|RELIC/i.test(rar) ? L.slice(1, 3) : [L[1], L[1]];
  const ilvl = +(L.map((x) => /^Item Level:\s*(\d+)/.exec(x)).find(Boolean) || [])[1] || 82, k = L.findIndex((x) => /^Implicits:\s*\d+/.test(x)), nImp = k < 0 ? 0 : +/\d+/.exec(L[k])[0];
  const it = { nome: nomes[0] || '', base: nomes[1] || '', raridade: rar.toUpperCase(), ilvl, mods: [] }; it.linhas = k < 0 ? [] : L.slice(k + 1 + nImp).filter((x) => !/^(Corrupted|Mirrored|Sanctified|Split)$/i.test(x)).map(valorPob);
  const b = C.findBase({ base: it.base }); if (!b) return it; it.base = b; if (!/RARE|MAGIC/i.test(rar)) return it;
  it.mods = lidos(`Item Level: ${ilvl}\n--------\n${it.linhas.join('\n')}`, b, ilvl) || [];
  // nota: cada mod vale pelo tier, comparado com o melhor que o personagem já pode usar (o PoB2 pede 80% do nível do mod)
  const pool = C.poolOf(b, 100), cabe = nivel < 40 ? 4 : nivel < 80 ? 4 + (nivel - 40) / 20 : 6; let s = 0;
  for (const m of it.mods) { if (!m.fam) { m.q = 0.5; s += 0.5; continue; } const G = pool.byGroup.get(m.side + '|' + m.fam), pode = G.filter((x) => Math.floor(x.level * 0.8) <= nivel), i = pode.findIndex((x) => x.tier === m.tier), melhor = pode[0]; m.q = i < 0 ? 1 : 1 - i / Math.max(1, pode.length); m.melhor = melhor && melhor.tier < m.tier ? melhor.tier : null; s += m.q; }
  it.pontos = Math.min(1, s / cabe); it.nota = NOTAS.find(([v]) => it.pontos >= v)[1]; it.livres = Math.max(0, Math.round(cabe) - it.mods.length); return it;
}
function build(xml) {
  const B = (/<Build\b([^>]*)>/.exec(xml) || [])[1] || '', nivel = +attr(B, 'level') || 1, asc = attr(B, 'ascendClassName'), st = {};
  for (const m of xml.matchAll(/<PlayerStat\b([^>]*)\/?>/g)) { const v = +attr(m[1], 'value'); if (isFinite(v)) st[attr(m[1], 'stat')] = v; }
  const itens = new Map([...xml.matchAll(/<Item\b([^>]*)>([\s\S]*?)<\/Item>/g)].map((m) => [attr(m[1], 'id'), m[2].replace(/<[^>]*>/g, '')])), usa = attr((/<Items\b([^>]*)>/.exec(xml) || [])[1], 'activeItemSet');
  const conj = [...xml.matchAll(/<ItemSet\b([^>]*)>([\s\S]*?)<\/ItemSet>/g)], set = conj.find((m) => attr(m[1], 'id') === usa) || conj[0], slots = [];
  for (const m of (set ? set[2] : '').matchAll(/<Slot\b([^>]*)\/?>/g)) { const n = attr(m[1], 'name'), t = itens.get(attr(m[1], 'itemId')); if (SLOTS[n] && t) slots.push({ slot: n, nomeSlot: SLOTS[n], ...itemPob(t, nivel) }); }
  const ord = Object.keys(SLOTS); slots.sort((a, b) => ord.indexOf(a.slot) - ord.indexOf(b.slot));
  const usaG = attr((/<Skills\b([^>]*)>/.exec(xml) || [])[1], 'activeSkillSet'), cg = [...xml.matchAll(/<SkillSet\b([^>]*)>([\s\S]*?)<\/SkillSet>/g)], gs = (cg.find((m) => attr(m[1], 'id') === usaG) || cg[0] || [])[2] || xml, gemas = [];
  for (const g of gs.matchAll(/<Skill\b([^>]*)>([\s\S]*?)<\/Skill>/g)) { if (attr(g[1], 'enabled') === 'false') continue; const L = [...g[2].matchAll(/<Gem\b([^>]*)\/?>/g)].map((x) => attr(x[1], 'nameSpec') || attr(x[1], 'skillId').replace(/^Support|Player$/g, '').replace(/([a-z])([A-Z])/g, '$1 $2')).filter(Boolean); if (L.length) gemas.push(L); }
  const dps = st.FullDPS || st.CombinedDPS || st.TotalDPS || 0;
  return { nivel, classe: asc && asc !== 'None' ? asc : attr(B, 'className'), stats: [...(dps ? [['DPS', dps, '']] : []), ...STATS.filter(([k]) => st[k]).map(([k, n, u]) => [n, st[k], u || ''])], slots, gemas };
}

const FAZ = { bases: () => Object.entries(C.BASES).map(([n, b]) => [n, (CLASSE[b[0]] || [])[1] || b[0], b[1]]), base: (m) => base(m.base, m.ilvl), craft: (m, c) => craft(m.item, m.precos, c), trade: (m) => trade(m.item, m.liga, m.soBase), colado: (m) => colado(m.texto), build: async (m) => build(await abreCodigo(m.codigo)) };
module.exports = { FAZ, filtro, CLASSE, texto, valorPob, IDS };
let contas = 0;
if (typeof postMessage === 'function' && typeof window === 'undefined') onmessage = async ({ data: m }) => { try { const n = m.tipo === 'craft' ? ++contas : 0; postMessage({ id: m.id, r: await FAZ[m.tipo](m, () => n !== contas) }); } catch (e) { postMessage({ id: m.id, erro: e.message, codigo: e.code }); } };
