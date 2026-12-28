// Lê o texto que o PoE2 copia com Ctrl+C sobre um item (Item Class, Rarity, nome, mods...).
const SEP = /^-{6,}$/;
const TAGS = { implicit: 'implicit', rune: 'rune', enchant: 'enchant', desecrated: 'desecrated', fractured: 'fractured', crafted: 'crafted', augmented: null };

function parseItem(text) {
  if (!text || !/^Item Class:/m.test(text)) return null;
  const lines = text.replace(/\r/g, '').split('\n').map((l) => l.trim());
  const secs = [[]]; for (const l of lines) { if (SEP.test(l)) secs.push([]); else if (l) secs[secs.length - 1].push(l); }
  const head = secs[0] || [];
  const it = { cls: '', rarity: '', name: '', base: '', mods: [], stack: 1, ilvl: 0, quality: 0, corrupted: false, unidentified: false, raw: text };
  const names = [];
  for (const l of head) {
    let m;
    if ((m = /^Item Class:\s*(.+)$/.exec(l))) it.cls = m[1];
    else if ((m = /^Rarity:\s*(.+)$/.exec(l))) it.rarity = m[1];
    else names.push(l);
  }
  if (names.length >= 2) { it.name = names[0]; it.base = names[1]; } else { it.name = names[0] || ''; it.base = names[0] || ''; }
  for (const s of secs.slice(1)) {
    for (const l of s) {
      let m;
      if ((m = /^Stack Size:\s*([\d.,\s]+)\//.exec(l))) { it.stack = Number(m[1].replace(/[^\d]/g, '')) || 1; continue; }
      if ((m = /^Item Level:\s*(\d+)/.exec(l))) { it.ilvl = +m[1]; continue; }
      if ((m = /^Quality:\s*\+?(\d+)%/.exec(l))) { it.quality = +m[1]; continue; }
      if (l === 'Corrupted') { it.corrupted = true; continue; }
      if (l === 'Unidentified') { it.unidentified = true; continue; }
    }
  }
  // seções de mods: as linhas que não são "Chave: valor" nem texto de ajuda; pula as que vêm antes do Item Level
  const ilIdx = secs.findIndex((s) => s.some((l) => /^Item Level:/.test(l)));
  for (let i = Math.max(1, ilIdx + 1); i < secs.length; i++) {
    const s = secs[i];
    if (s.some((l) => /^(Requires|Requirements|Item Level|Stack Size|Note|Sockets|Level|Quality):?/.test(l))) continue;
    if (s.length === 1 && /^(Corrupted|Unidentified|Mirrored|Split|Unmodifiable)$/.test(s[0])) continue;
    if (s.every((l) => /^".*"$|^[A-Z].*\.$/.test(l) && !/\d/.test(l))) continue; // texto de sabor
    for (let l of s) {
      if (/^\{.*\}$/.test(l)) continue; // linhas extras do Ctrl+Alt+C
      if (/^(Corrupted|Unidentified|Mirrored|Sanctified|(Fractured|Desecrated) Item)$/.test(l)) continue;
      if (/^(Place into|Right click|Can be|Shift click|Travel to)/i.test(l)) continue;
      let type = 'explicit'; const t = /\s*\((implicit|rune|enchant|desecrated|fractured|crafted)\)$/i.exec(l);
      if (t) { type = TAGS[t[1].toLowerCase()] || 'explicit'; l = l.slice(0, t.index); }
      l = l.replace(/\s*\((augmented|unmet)\)$/i, '').replace(/(-?\d+(?:\.\d+)?)\((-?[\d.]+)-(-?[\d.]+)\)/g, '$1'); // faixas do Ctrl+Alt+C
      if (!/\d|[a-z]/i.test(l)) continue;
      it.mods.push({ text: l, type });
    }
  }
  // sem identificar ou de nível alto: os mods de baixo são o que importa; implícitos ficam antes no texto
  it.isCurrency = /Stackable Currency|Currency|Omen|Essence|Rune|Soul Core|Catalyst|Fragment|Splinter|Distilled|Liquid|Delirium|Socketable|Expedition|Abyss|Breach|Ritual|Talisman|Idol/i.test(it.cls) && !/Rare|Magic|Unique/.test(it.rarity);
  if (it.isCurrency) it.mods = []; // o texto da moeda é a descrição do efeito, não mods
  return it;
}
// "+35 to maximum Life" -> { key: "+# to maximum Life", values: [35] }
function modKey(text) {
  const values = []; const key = text.replace(/[−–]/g, '-').replace(/([+-]?)(\d+(?:\.\d+)?)/g, (m, s, n) => { values.push(Number((s === '-' ? '-' : '') + n)); return (s === '+' ? '+' : '') + '#'; });
  return { key: key.replace(/\s+/g, ' ').trim(), values };
}
module.exports = { parseItem, modKey };
