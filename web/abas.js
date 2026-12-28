// As outras abas: Preços, Câmbio, Item (trade e craft), Saque e Build. A aba Foto é o app.js.
{
  const $ = (s, r = document) => r.querySelector(s), F = window.Fmt, A = window.App, el = A.el, ABAS = ['foto', 'precos', 'cambio', 'item', 'saque', 'build'];
  const guarda = { le(k, d) { try { return JSON.parse(localStorage.getItem('pcp.' + k)) ?? d; } catch { return d; } }, poe(k, v) { try { localStorage.setItem('pcp.' + k, JSON.stringify(v)); } catch { /* aba anônima */ } } };
  const f = (tag, props = {}, ...filhos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k === 'class') e.className = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); e.append(...filhos.filter((x) => x != null && x !== false)); return e; };
  const D = () => A.dados(), ex = (n) => A.preco(n), div = () => D().divine, chaos = () => ex('Chaos Orb') || 0, dinheiro = (v) => A.dinheiro(v), nivel = (v) => F.level(v, { divine: div(), chaos: chaos() });
  const valor = (v, c = '') => el('span', `vl ${c} ${v == null ? 'n1' : nivel(v)}`, v == null ? 'sem preço' : dinheiro(v));

  // ---------- navegação: o botão Voltar do celular funciona entre as abas ----------
  const desenha = {}; let atual = 'foto';
  function vai() {
    const h = decodeURIComponent(location.hash.slice(1)), t = ABAS.includes(h) ? h : 'foto'; atual = t; A.aba(t === 'foto');
    for (const x of ABAS) { if (x !== 'foto') $('#t-' + x).hidden = x !== t; const b = $(`nav a[href="#${x}"]`); if (x === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    scrollTo(0, 0); A.inicio.then((ok) => { if (t !== 'foto' && atual === t) { if (ok) desenha[t](); else $('#t-' + t).replaceChildren(f('p', { class: 'aviso' }, 'Não deu para carregar os preços. Confira a internet e abra a página de novo.')); } });
  }
  addEventListener('hashchange', vai);

  // ---------- Preços ----------
  const CATS = [['Currency', 'Moedas'], ['Ritual', 'Omens'], ['Fragments', 'Fragmentos'], ['Expedition', 'Expedition'], ['Verisium', 'Verisium'], ['Runes', 'Runas'], ['Essences', 'Essências'], ['SoulCores', 'Soul Cores'], ['Idols', 'Ídolos'], ['Abyss', 'Abyss'], ['Breach', 'Breach'], ['Delirium', 'Delirium'], ['UncutGems', 'Gemas sem lapidar'], ['LineageSupportGems', 'Suportes de linhagem'], ['Forgemarks', 'Forgemarks'], ['Unique', 'Únicos']];
  const doTipo = (c) => D().itens.filter((x) => x.e != null && (c === 'Unique' ? x.u : x.t === c && !x.u)).sort((a, b) => b.e - a.e); let cat = 'Currency', mais = 60;
  function linhaPreco(x, sub) {
    const b = f('button', { class: 'leve mini', type: 'button', 'aria-label': `Somar ${x.n} ao saque` }, '+'); b.onclick = () => { entra(x.n, 1, x.e); avisa(`${x.n} entrou no saque`); };
    return f('li', {}, A.icone(x.n), f('div', { class: 'nm' }, x.n, sub ? f('small', {}, sub) : null), valor(x.e), b);
  }
  desenha.precos = () => {
    const q = F.plain($('#busca').value), cats = CATS.filter(([c]) => doTipo(c).length); $('#cats').replaceChildren(...cats.map(([c, n]) => { const b = f('button', { type: 'button', class: !q && c === cat ? 'on' : '' }, n); b.setAttribute('aria-pressed', !q && c === cat); b.onclick = () => { cat = c; mais = 60; $('#busca').value = ''; desenha.precos(); }; return b; }));
    const nomeCat = new Map(CATS), L = q ? D().itens.filter((x) => x.e != null && (F.plain(x.n).includes(q) || (x.b && F.plain(x.b).includes(q)))).sort((a, b) => b.e - a.e) : doTipo(cat);
    $('#lprecos').replaceChildren(...(L.length ? L.slice(0, mais).map((x) => linhaPreco(x, q ? [x.b, nomeCat.get(x.u ? 'Unique' : x.t)].filter(Boolean).join(' · ') : '')) : [f('li', { class: 'vazia' }, 'Nada com esse nome. Confira como está escrito no jogo.')])); $('#pmais').hidden = L.length <= mais; $('#pmais').textContent = `Mostrar mais (${F.int(L.length - mais)})`;
  };
  $('#busca').oninput = () => { mais = 60; desenha.precos(); }; $('#pmais').onclick = () => { mais += 120; desenha.precos(); };

  // ---------- Câmbio ----------
  const COMPRA = ['Orb of Annulment', 'Fracturing Orb', 'Perfect Chaos Orb', 'Perfect Exalted Orb', "Hinekora's Lock", "Perfect Jeweller's Orb", 'Greater Exalted Orb', 'Greater Chaos Orb', 'Vaal Orb', "Greater Jeweller's Orb", 'Perfect Regal Orb', 'Orb of Chance', "Gemcutter's Prism", 'Regal Orb', "Artificer's Orb", 'Orb of Alchemy'];
  desenha.cambio = () => {
    const d = div(), c = chaos(); $('#taxas').replaceChildren(...[['Divine Orb', '1 divine', d, c ? `= ${F.num(d / c)} chaos` : ''], ['Chaos Orb', '1 chaos', c, `= ${F.num(c / d)} divine`]].map(([n, t, v, s]) => f('div', {}, A.icone(n), f('span', {}, t), f('b', {}, `${F.num(v)} ex`), f('small', {}, s))));
    const v = Math.max(0, F.parse($('#cv').value) || 0), u = $('#cu').value, e = u === 'div' ? v * d : u === 'chaos' ? v * c : v; $('#cvo').replaceChildren(...[['divine', d, 'div'], ['exalted', 1, 'ex'], ['chaos', c, 'chaos']].filter(([, r, k]) => r && k !== u).map(([n, r]) => f('div', {}, f('b', {}, F.num(e / r)), ` ${n}`)));
    const L = COMPRA.map((n) => ({ n, e: ex(n) })).filter((x) => x.e > 0 && Math.floor(e / x.e + 1e-9) >= 1).sort((a, b) => b.e - a.e); $('#compra').hidden = !L.length; $('#compra ul').replaceChildren(...L.map((x) => f('li', {}, A.icone(x.n), f('div', { class: 'nm' }, x.n, f('small', {}, `${dinheiro(x.e)} cada`)), el('span', 'vl', F.int(Math.floor(e / x.e + 1e-9)) + '×'))));
  };
  $('#cv').oninput = $('#cu').onchange = () => desenha.cambio();

  // ---------- Saque ----------
  const vazio = () => ({ start: Date.now(), maps: [{ start: Date.now(), end: 0, items: [] }] }); let S = guarda.le('saque', null); if (!S?.maps?.length) S = vazio();
  const mapa = () => S.maps[S.maps.length - 1], soma = (m) => m.items.reduce((s, x) => s + x.e * x.q, 0), salva = () => guarda.poe('saque', S), dur = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
  function entra(n, q, e) { if (e == null) return; if (!S.maps.some((m) => m.items.length || m.end)) S = vazio(); mapa().items.push({ n, q, e, t: Date.now() }); salva(); }
  desenha.saque = () => {
    const agora = Date.now(), todos = S.maps.flatMap((m) => m.items), total = S.maps.reduce((s, m) => s + soma(m), 0), h = (agora - S.start) / 3600e3, feitos = S.maps.filter((m) => m.end), m = mapa(), melhor = todos.reduce((b, x) => (!b || x.e > b.e ? x : b), null);
    $('#s-vazio').hidden = todos.length > 0; $('#s-tudo').hidden = !todos.length; $('#s-total').textContent = dinheiro(total); $('#s-sub').textContent = `${dur(agora - S.start)} · ${F.pl(todos.length, 'item', 'itens')} · ${F.pl(feitos.length, 'mapa feito', 'mapas feitos')}`;
    const cx = (t, v, s) => f('div', {}, f('small', {}, t), f('b', {}, v), f('small', {}, s || '')); $('#s-num').replaceChildren(cx('Por hora', h < 5 / 60 ? '—' : dinheiro(total / h), h < 5 / 60 ? 'a partir de 5 min' : ''), cx(`Mapa ${S.maps.length}`, dinheiro(soma(m)), dur(agora - m.start)), cx('Média por mapa', feitos.length ? dinheiro(feitos.reduce((s, x) => s + soma(x), 0) / feitos.length) : '—', feitos.length ? '' : 'feche um mapa'), cx('Melhor item', melhor ? dinheiro(melhor.e) : '—', melhor ? melhor.n : ''));
    $('#s-lista').replaceChildren(...m.items.map((x, i) => { const b = f('button', { type: 'button', class: 'leve mini', 'aria-label': `Tirar ${x.n}` }, '×'); b.onclick = () => { m.items.splice(i, 1); salva(); desenha.saque(); }; return f('li', {}, A.icone(x.n), f('div', { class: 'nm' }, x.q > 1 ? `${x.n} ×${F.int(x.q)}` : x.n), valor(x.e * x.q), b); }).reverse()); $('#s-nada').hidden = m.items.length > 0;
  };
  $('#s-novo').onclick = () => { mapa().end = Date.now(); S.maps.push({ start: Date.now(), end: 0, items: [] }); salva(); desenha.saque(); };
  let zera = 0; $('#s-zera').onclick = (e) => { if (Date.now() - zera > 4000) { zera = Date.now(); e.target.textContent = 'Toque de novo para apagar tudo'; setTimeout(() => { e.target.textContent = 'Zerar sessão'; }, 4000); return; } zera = 0; e.target.textContent = 'Zerar sessão'; S = vazio(); salva(); desenha.saque(); };
  $('#s-foto').onsubmit = (e) => { e.preventDefault(); const i = $('#s-nome'), p = A.acha(i.value); i.setCustomValidity(p ? '' : 'Escolha um nome da lista'); if (!p) return i.reportValidity(); entra(p.n, Math.max(1, F.parse($('#s-qtd').value) || 1), p.e); i.value = ''; $('#s-qtd').value = '1'; desenha.saque(); }; $('#s-nome').oninput = (e) => e.target.setCustomValidity('');
  $('#aosaque').onclick = (e) => { const L = A.lidos().filter((x) => x.e != null && x.q > 0); for (const x of L) entra(x.n, x.q, x.e); e.target.disabled = true; avisa(`${F.pl(L.length, 'item entrou', 'itens entraram')} no saque`); };
  let some = 0; function avisa(t) { const a = $('#toast'); a.textContent = t; a.hidden = false; clearTimeout(some); some = setTimeout(() => { a.hidden = true; }, 2600); }

  // ---------- oficina (craft, trade e build) ----------
  let op = null, seq = 0; const espera = new Map();
  function pede(tipo, o) {
    if (!op) { op = new Worker('oficina.js?v=' + document.documentElement.dataset.v); op.onmessage = ({ data: m }) => { const p = espera.get(m.id); espera.delete(m.id); if (!p) return; if (m.erro) p[1](Object.assign(new Error(m.erro), { code: m.codigo })); else p[0](m.r); }; op.onerror = () => { for (const p of espera.values()) p[1](new Error('Não deu para carregar esta parte. Confira a internet e tente de novo.')); espera.clear(); op = null; }; }
    return new Promise((a, b) => { const id = ++seq; espera.set(id, [a, b]); op.postMessage({ id, tipo, ...o }); });
  }

  // ---------- Item ----------
  let IT = guarda.le('item', null) || { base: '', ilvl: 82, mods: [] }, B = null, basesOk = null, vezItem = 0;
  const erroItem = (t) => { $('#i-erro').hidden = !t; $('#i-erro').textContent = t || ''; }, famDe = (m) => B?.fam.find((x) => x.side === m.side && x.fam === m.fam);
  desenha.item = async () => {
    basesOk ??= pede('bases', {}).then((L) => { $('#bases').append(...L.map(([n, c]) => new Option(c, n))); return new Map(L.map((x) => [x[0].toLowerCase(), x[0]])); }); $('#i-base').value ||= IT.base; $('#i-nivel').value = IT.ilvl;
    try { await basesOk; if (IT.base && (!B || B.base !== IT.base)) await trocaBase(IT.base); else pintaItem(); } catch (e) { basesOk = null; erroItem(e.message); }
  };
  async function trocaBase(n) { const v = ++vezItem, r = await pede('base', { base: n, ilvl: IT.ilvl }); if (v !== vezItem) return; B = r; if (!r) return erroItem('Não conheço essa base.'); if (IT.base !== n) IT.mods = []; IT.base = n; IT.mods = IT.mods.filter((m) => { const g = famDe(m); if (!g) return false; m.tier = Math.max(m.tier, g.tiers[0].t); return true; }); erroItem(''); pintaItem(); }
  async function escolheBase() { const M = await basesOk, n = M.get($('#i-base').value.trim().toLowerCase()), i = $('#i-base'); i.setCustomValidity(n ? '' : 'Escolha uma base da lista'); if (!n) return i.value && i.reportValidity(); if (n !== IT.base) await trocaBase(n); }
  $('#i-base').onchange = () => escolheBase().catch((e) => erroItem(e.message)); $('#i-base').oninput = () => { $('#i-base').setCustomValidity(''); const v = $('#i-base').value.trim().toLowerCase(); basesOk?.then((M) => { if (M.has(v) && $('#i-base').value.trim().toLowerCase() === v) escolheBase().catch(() => {}); }); };
  $('#i-nivel').onchange = (e) => { IT.ilvl = Math.max(1, Math.min(100, Math.round(F.parse(e.target.value) || 82))); e.target.value = IT.ilvl; if (IT.base) trocaBase(IT.base).catch((x) => erroItem(x.message)); };
  const limpaRes = () => { $('#i-saida').replaceChildren(); $('#i-saida').dataset.v = ++vezItem; };
  function pintaItem() {
    guarda.poe('item', IT); $('#i-corpo').hidden = !B; if (!B) return; $('#i-classe').textContent = `${B.classe} · item level ${B.ilvl}`; limpaRes(); const lado = (s) => IT.mods.filter((m) => m.side === s).length;
    $('#i-mods').replaceChildren(...IT.mods.map((m, i) => {
      const g = famDe(m), s = f('select', { 'aria-label': `Tier de ${g.nome}` }, ...g.tiers.map((t) => f('option', { value: t.t, selected: t.t === m.tier }, `T${t.t}${t === g.tiers[0] ? '' : ' ou melhor'}: ${t.texto}`))), x = f('button', { type: 'button', class: 'leve mini', 'aria-label': `Tirar ${g.nome}` }, '×');
      s.onchange = () => { m.tier = +s.value; guarda.poe('item', IT); limpaRes(); }; x.onclick = () => { IT.mods.splice(i, 1); pintaItem(); }; return f('li', {}, f('span', { class: 'lado ' + m.side, title: m.side === 'p' ? 'Prefixo' : 'Sufixo' }, m.side === 'p' ? 'Pref.' : 'Suf.'), f('div', { class: 'nm' }, g.nome), x, s);
    })); $('#i-zero').hidden = IT.mods.length > 0; for (const id of ['#i-trade', '#i-craft']) $(id).disabled = !IT.mods.length;
    const q = F.plain($('#i-busca').value), blk = new Set(IT.mods.map((m) => m.side + m.fam)), mx = Math.max(...B.fam.map((x) => x.chance)), bloco = (s, t) => { const L = B.fam.filter((x) => x.side === s && !blk.has(s + x.fam) && (!q || F.plain(x.nome).includes(q))), cheio = lado(s) >= 3; return [f('h3', {}, t, f('small', {}, cheio ? ' já tem 3, o máximo' : ` ${lado(s)} de 3`)), f('ul', { class: 'poss' }, ...(L.length ? L : []).map((x) => { const b = f('button', { type: 'button', disabled: cheio }, f('span', {}, x.nome), f('small', {}, `melhor: T${x.tiers[0].t} ${x.tiers[0].texto}`), f('i', { style: `width:${Math.round((x.chance / mx) * 100)}%` }), f('em', {}, (x.estimado ? '≈ ' : '') + F.pct(x.chance))); b.onclick = () => { IT.mods.push({ side: s, fam: x.fam, tier: (x.tiers[Math.min(2, x.tiers.length - 1)]).t }); $('#i-busca').value = ''; pintaItem(); }; return f('li', {}, b); }), L.length ? null : f('li', { class: 'vazia' }, 'Nenhum mod com esse nome.'))]; };
    $('#i-poss').replaceChildren(...bloco('p', 'Prefixos'), ...bloco('s', 'Sufixos'));
  }
  $('#i-busca').oninput = () => { const v = $('#i-saida'); const filhos = [...v.childNodes]; pintaItem(); v.append(...filhos); };
  const saida = async (texto, faz) => { const v = limpaRes() ?? vezItem, s = $('#i-saida'); s.replaceChildren(f('p', { class: 'aviso calma', role: 'status' }, texto)); try { const r = await faz(); if (v === vezItem) s.replaceChildren(...r); } catch (e) { if (v === vezItem && e.code !== 'cancelled') s.replaceChildren(f('p', { class: 'aviso', role: 'alert' }, e.message)); } s.scrollIntoView({ block: 'nearest' }); };
  $('#i-trade').onclick = () => saida('Montando a busca…', async () => {
    const o = { item: IT, liga: D().liga }, [cat, bs] = await Promise.all([pede('trade', o), pede('trade', { ...o, soBase: true })]), a = (u, t, c) => f('a', { class: 'btn ' + c, href: u, target: '_blank', rel: 'noopener' }, t);
    return [f('h2', {}, 'Busca pronta'), f('p', {}, `Abre o site oficial do trade com ${F.pl(cat.n, 'mod', 'mods')} no mínimo do tier que você escolheu, na liga ${D().liga}.`), f('div', { class: 'acoes' }, a(cat.url, `Qualquer base (${B.classe.toLowerCase()})`, 'forte'), a(bs.url, `Só ${IT.base}`, 'leve')), cat.fora.length ? f('p', { class: 'aviso' }, `Sem equivalente no trade: ${cat.fora.join('; ')}.`) : null, f('p', { class: 'nota' }, 'O site pede a sua conta de Path of Exile e mostra os anúncios do mais barato ao mais caro. O preço aparece lá porque ele não deixa outros sites consultarem.')].filter(Boolean);
  });
  const sorte = (r) => (!r.ok ? `nenhum acerto em ${F.int(r.tries)} tentativas` : r.rate >= 0.5 ? `acerta em ${F.pct(r.rate)}` : `1 em cada ${F.int(Number((1 / r.rate).toPrecision(2)))} bases`), custo = (r) => { if (r.cost == null) return '—'; const m = r.unpriced?.length ? '> ' : '≈ '; return r.err > 0.05 ? `${dinheiro(r.cost * Math.max(0, 1 - 2 * r.err))} a ${dinheiro(r.cost * (1 + 2 * r.err))}` : m + dinheiro(r.cost); };
  $('#i-craft').onclick = () => saida('Testando os caminhos… pode levar alguns segundos.', async () => {
    const precos = Object.fromEntries(D().itens.filter((x) => x.e != null && !x.u).map((x) => [x.n, x.e])), r = await pede('craft', { item: IT, precos }); if (r.error) throw new Error(r.error);
    const ver = (R, i) => f('details', { open: !i }, f('summary', {}, f('span', {}, R.title, f('small', {}, sorte(R))), f('b', { class: 'vl ' + (R.cost == null ? 'n1' : nivel(R.cost)) }, custo(R))),
      f('ol', {}, f('li', {}, f('div', { class: 'nm' }, `${IT.base} branca`, f('small', {}, `normal, item level ${IT.ilvl} ou mais`))), ...R.steps.map((s) => f('li', {}, A.icone(s.name), f('div', { class: 'nm' }, s.name, f('small', {}, `${s.what}. ${s.which.length ? 'Você quer: ' + s.which.map((w) => `${w.text} (${F.pct(w.chance)})`).join('; ') + '.' : ''}${s.restart > 0.001 ? ` Se errar (${F.pct(s.restart)}), recomece com outra base.` : ''}`)), f('span', { class: 'vl' }, F.pct(s.hit), f('small', {}, 'de chance')))), R.kind === 'chaos' ? f('li', {}, A.icone('Chaos Orb'), f('div', { class: 'nm' }, 'Chaos Orb até acertar', f('small', {}, 'cada uma tira 1 mod ao acaso e põe outro'))) : null),
      Object.keys(R.used).length ? f('p', { class: 'nota' }, `Gasto médio: ${Object.entries(R.used).sort((a, b) => b[1] - a[1]).map(([n, k]) => `${F.any(k, k >= 10 ? 0 : 1)}× ${n}`).join(', ')}.`) : null, R.unpriced?.length ? f('p', { class: 'aviso' }, `Sem preço: ${R.unpriced.join(', ')}.`) : null);
    return [f('h2', {}, 'Quanto custa fazer'), ...r.routes.map(ver), f('p', { class: 'nota' }, `Custo médio até acertar, sem contar a base. ${r.pesos === 'comunidade' ? 'As chances são estimativas com os pesos do PoE2DB, não oficiais.' : 'Estimativa fraca: sem peso conhecido para esta base, cada tier conta igual.'}${r.estimados ? ' Um dos mods não tem peso na fonte e usa a mediana dos parecidos.' : ''} Essências e omens não entram.`)];
  });
  async function poeItem(x) { IT = { base: x.base, ilvl: Math.max(1, Math.min(100, x.ilvl || 82)), mods: x.mods.filter((m) => m.fam && m.tier).slice(0, 6).map((m) => ({ side: m.side, fam: m.fam, tier: m.tier })) }; B = null; $('#i-base').value = x.base; $('#i-nivel').value = IT.ilvl; await trocaBase(x.base); }
  $('#i-colar').onsubmit = async (e) => { e.preventDefault(); const s = $('#i-feito'); try { const r = await pede('colado', { texto: $('#i-texto').value }); if (r.erro) throw new Error(r.erro); await poeItem(r); s.replaceChildren(f('h3', {}, 'Como foi feito'), f('ul', {}, ...r.how.map((h) => f('li', {}, f('b', {}, h.title), f('small', {}, h.text))))); } catch (x) { s.replaceChildren(f('p', { class: 'aviso', role: 'alert' }, x.message)); } };

  // ---------- Build ----------
  let BU = null, GU = null; desenha.build = () => { const c = guarda.le('build', ''); if (c && !BU && !$('#b-cod').value) { $('#b-cod').value = c; abreBuild().catch(() => {}); } };
  const erroB = (t) => { $('#b-erro').hidden = !t; $('#b-erro').textContent = t || ''; };
  async function abreBuild() { erroB(''); const c = $('#b-cod').value; try { BU = await pede('build', { codigo: c }); guarda.poe('build', c); } catch (e) { BU = null; erroB(e.message); } pintaBuild(); }
  $('#b-form').onsubmit = (e) => { e.preventDefault(); abreBuild(); }; $('#b-guia').onsubmit = async (e) => { e.preventDefault(); erroB(''); try { GU = await pede('build', { codigo: $('#b-gcod').value }); } catch (x) { GU = null; erroB('Guia: ' + x.message); } pintaBuild(); };
  const COR = { EXCELENTE: 'b5', BOM: 'b4', OK: 'b3', FRACO: 'b2', 'MUITO FRACO': 'b1' };
  function pintaBuild() {
    $('#b-res').hidden = !BU; if (!BU) return; $('#b-nome').textContent = `${BU.classe || 'Personagem'} · nível ${BU.nivel}`; const gs = new Map((GU?.stats || []).map((x) => [x[0], x]));
    $('#b-stats').replaceChildren(...BU.stats.map(([n, v, u]) => f('div', { class: u && v < (n === 'Res. caos' ? 0 : 75) ? 'baixo' : '' }, f('small', {}, n), f('b', {}, (u ? F.int(v) : F.approx(v)) + u), gs.has(n) ? f('small', {}, `guia: ${(u ? F.int : F.approx)(gs.get(n)[1])}${u}`) : null))); $('#b-semstats').hidden = BU.stats.length > 0;
    const pior = BU.slots.filter((s) => s.nota).sort((a, b) => a.pontos - b.pontos)[0]; $('#b-pior').hidden = !pior; if (pior) $('#b-pior').textContent = `Comece por ${pior.nomeSlot}: é o item com os mods mais fracos para o seu nível.`;
    const abertos = new Set([...document.querySelectorAll('#b-itens details[open]')].map((x) => x.dataset.s)); $('#b-itens').replaceChildren(...BU.slots.map((s) => {
      const g = GU?.slots.find((x) => x.slot === s.slot), b = f('button', { type: 'button' }, 'Procurar um melhor'); // os mesmos mods, um tier acima quando o personagem já pode usar
      b.onclick = async () => { location.hash = 'item'; try { await basesOk; await poeItem({ ...s, ilvl: Math.max(s.ilvl, 82), mods: s.mods.map((m) => ({ ...m, tier: m.melhor ? Math.max(m.melhor, m.tier - 1) : m.tier })) }); } catch (e) { erroItem(e.message); } };
      return f('details', { open: abertos.has(s.slot), 'data-s': s.slot }, f('summary', {}, f('span', {}, f('small', {}, s.nomeSlot), s.nome), s.nota ? f('b', { class: 'nota-i ' + COR[s.nota] }, s.nota) : f('b', { class: 'nota-i' }, /UNIQUE|RELIC/.test(s.raridade) ? 'ÚNICO' : '—')),
        f('ul', {}, ...(s.mods.length ? s.mods.map((m) => f('li', {}, f('span', { class: 'lado ' + (m.side || '') }, m.tier ? `T${m.tier}` : '?'), f('div', { class: 'nm' }, m.texto, m.melhor ? f('small', {}, `dá para usar até T${m.melhor} no seu nível`) : null))) : s.linhas.map((t) => f('li', {}, f('div', { class: 'nm' }, t)))), s.livres ? f('li', { class: 'vazia' }, `${s.livres === 1 ? 'Falta' : 'Faltam'} ${F.pl(s.livres, 'mod', 'mods')} para um item cheio do seu nível.`) : null), g ? f('p', { class: 'nota' }, `No guia: ${g.nome}${g.nome !== g.base ? ` (${g.base})` : ''}.`) : null, s.mods.some((m) => m.fam) ? b : null);
    }));
    const minhas = new Set(BU.gemas.flat()), faltam = GU ? [...new Set(GU.gemas.flat())].filter((x) => !minhas.has(x)) : []; $('#b-gemas').replaceChildren(...BU.gemas.map((L) => f('li', {}, f('b', {}, L[0]), L.length > 1 ? f('small', {}, L.slice(1).join(', ')) : null))); $('#b-falta').hidden = !GU; $('#b-falta').textContent = !GU ? '' : faltam.length ? `O guia usa e você não: ${faltam.join(', ')}.` : 'Você já tem todas as gemas do guia.';
  }
  for (const a of document.querySelectorAll('nav a')) a.addEventListener('click', () => { if (a.hash === location.hash || (a.hash === '#foto' && !location.hash)) scrollTo(0, 0); });
  vai();
}
