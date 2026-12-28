// Preços: poe.ninja (economia de PoE2). Guarda em disco para abrir já com preço.
const fs = require('fs');
const path = require('path');
const UA = 'PoE2CheckPrice/1.0 (ferramenta pessoal)';
const NINJA = 'https://poe.ninja/poe2/api/economy/exchange/current/overview?league={league}&type={type}';
const NINJA_STASH = 'https://poe.ninja/poe2/api/economy/stash/current/item/overview?league={league}&type={type}';
const UNIQUE_TYPES = ['UniqueWeapons', 'UniqueArmours', 'UniqueAccessories', 'UniqueFlasks', 'UniqueJewels', 'UniqueCharms', 'UniqueSanctumRelics', 'UniqueTablets'];
const TYPES = ['Currency', 'Fragments', 'Runes', 'Essences', 'SoulCores', 'Idols', 'Ritual', 'Expedition', 'Verisium', 'Delirium', 'Breach', 'Abyss', 'UncutGems', 'LineageSupportGems', 'Forgemarks'];

// Nome a partir do código da linha ("omen-of-light" -> "Omen of Light"): a maioria das linhas do câmbio
// só traz o código, e o nome escrito fica só em alguns itens.
const SMALL = new Set(['of', 'the', 'to', 'and']);
const POSS = { jewellers: "Jeweller's", medveds: "Medved's", olroths: "Olroth's", uhtreds: "Uhtred's", voranas: "Vorana's", runefathers: "Runefather's", runebinders: "Runebinder's", artificers: "Artificer's", arcanists: "Arcanist's", glassblowers: "Glassblower's", gemcutters: "Gemcutter's", blacksmiths: "Blacksmith's", armourers: "Armourer's" };
function slugName(slug) {
  const m = /^uncut-(skill|spirit|support)-gem-(\d+)$/.exec(slug || '');
  if (m) return `Uncut ${m[1][0].toUpperCase() + m[1].slice(1)} Gem (Level ${m[2]})`;
  return String(slug || '').split('-').filter(Boolean).map((w, i) => POSS[w] || (i && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ');
}
// Tamanho em casas pelo endereço do ícone (o poecdn guarda um JSON em base64 com w e h)
function footprint(url) {
  for (const seg of String(url || '').split('/')) {
    if (seg.length < 8) continue;
    try { const d = JSON.parse(Buffer.from(seg.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); if (Array.isArray(d)) for (const p of d) if (p && typeof p === 'object' && p.w && p.h) return { w: +p.w, h: +p.h }; } catch {}
  }
  return {}; // sem tamanho no endereço: o app calcula pelas dimensões da imagem
}
// Câmbio (moedas, omens, runas...): primaryValue vem na moeda principal (divine); converte para exalted
function parseNinja(j, type) {
  const out = []; if (!j || !Array.isArray(j.lines)) return out;
  const core = j.core || {}, names = {}, imgs = {};
  for (const it of [...(j.items || []), ...(core.items || [])]) { if (it.name) names[it.id] = it.name; if (it.image) imgs[it.id] = it.image; }
  const prim = core.primary || 'divine';
  let pr = Number(core.rates?.exalted) || 0; if (pr && pr < 1 && prim === 'divine') pr = 1 / pr;
  const primEx = prim === 'exalted' ? 1 : pr;
  if (primEx && prim !== 'exalted') out.push({ name: names[prim] || 'Divine Orb', ex: primEx, type, icon: imgs[prim] });
  if (!out.some((x) => x.name === 'Exalted Orb')) out.push({ name: 'Exalted Orb', ex: 1, type, icon: imgs.exalted });
  for (const l of j.lines) {
    const name = names[l.id] || l.name || l.currencyTypeName || slugName(l.id); if (!name) continue;
    if (l.primaryValue != null && primEx && !out.some((x) => x.name === name)) out.push({ name, ex: Number(l.primaryValue) * primEx, type, icon: imgs[l.id] || l.icon || l.image });
  }
  return out;
}
// Únicos (todos de uma vez): primaryValue em divine; variantes com o mesmo nome ficam com a mais barata
function parseNinjaStash(j, type, divEx) {
  const by = new Map(); if (!j || !Array.isArray(j.lines) || !divEx) return [];
  for (const l of j.lines) {
    if (!l.name || l.primaryValue == null) continue; const ex = Number(l.primaryValue) * divEx;
    const prev = by.get(l.name); if (!prev || ex < prev.ex) by.set(l.name, { name: l.name, ex, type, kind: 'unique', base: l.baseType || '', icon: l.icon, ...footprint(l.icon) });
  }
  return [...by.values()];
}

class Prices {
  constructor(dir, fetcher) { this.file = path.join(dir, 'precos.json'); this.fetch = fetcher; this.list = []; this.t = 0; this.league = ''; this.errors = []; try { Object.assign(this, JSON.parse(fs.readFileSync(this.file, 'utf8'))); } catch {} }
  get divine() { const d = this.list.find((x) => x.name === 'Divine Orb'); return d ? d.ex : 0; }
  async get(url) { const r = await this.fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }
  // liga atual: a primeira liga de temporada da lista oficial do trade
  async currentLeague() {
    const j = await this.get('https://www.pathofexile.com/api/trade2/data/leagues');
    const L = (j.result || []).map((x) => x.id || x.text).filter(Boolean);
    if (L.length) this.leagues = L;
    return L.find((x) => !/standard|hardcore|^hc|ssf|solo/i.test(x)) || L[0] || 'Standard';
  }
  async refresh(opts = {}) {
    this.errors = [];
    let league = opts.league;
    let auto = null; try { auto = await this.currentLeague(); } catch (e) { if (!league) this.errors.push('liga: ' + e.message); }
    this.auto = auto || this.auto || '';
    if (!league) { try { league = auto || await this.currentLeague(); } catch (e) { this.errors.push('liga: ' + e.message); league = this.league || 'Standard'; } }
    const all = [], url = (u, type) => u.replace('{league}', encodeURIComponent(league)).replace('{type}', type);
    const got = await Promise.all((opts.types || TYPES).map((type) => this.get(url(NINJA, type)).then((j) => parseNinja(j, type)).catch((e) => { this.errors.push(`${type}: ${e.message}`); return []; })));
    for (const g of got) for (const x of g) if (!all.some((y) => y.name === x.name)) all.push(x);
    const div = all.find((x) => x.name === 'Divine Orb')?.ex;
    if (div && !opts.types) {
      const un = await Promise.all(UNIQUE_TYPES.map((type) => this.get(url(NINJA_STASH, type)).then((j) => parseNinjaStash(j, type, div)).catch((e) => { this.errors.push(`${type}: ${e.message}`); return []; })));
      for (const g of un) for (const x of g) if (!all.some((y) => y.name === x.name)) all.push(x);
    }
    if (all.length) {
      if (league !== this.league) { this.uniq = new Map(); this.uniqQ = new Map(); } // preço de único é por liga
      this.list = all; this.t = Date.now(); this.league = league;
      try { fs.writeFileSync(this.file, JSON.stringify({ list: all, t: this.t, league, leagues: this.leagues || [], auto: this.auto })); } catch {}
    }
    return { n: all.length, league, errors: this.errors };
  }
}

module.exports = { Prices };
