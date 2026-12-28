// Quanto custa cada caminho do Craft. Sorteio com semente fixa e parada por precisão, nunca pelo relógio:
// o mesmo item com os mesmos preços dá sempre o mesmo número, em qualquer PC.
// Acertar um item bom é raro (1 em centenas de bases), e contar só os acertos daria um número que pula. Por isso cada
// passo soma a chance exata de terminar ali e o sorteio segue só pelos itens que ainda servem, levando junto o peso
// (a probabilidade) de ter chegado lá. Metade dos sorteios puxa para um mod que falta, com o peso corrigido (amostragem
// por importância): a média continua a mesma, com muito menos ruído. test/craft-test.js confere contra a força bruta.
const PLAN = { orbs: ['transmute', 'augment', 'regal', 'exalt', 'exalt', 'exalt'], alchemy: ['alchemy', 'exalt', 'exalt'], chaos: ['alchemy'] };
const CHAOS_MAX = 150; // Chaos por base antes de desistir e pegar outra
const ALVO = { orbs: 0.015, alchemy: 0.015, chaos: 0.025 }, LOTE = 500, MIN = 1500, MAX = { orbs: 60000, alchemy: 60000, chaos: 12000 }; // erro relativo (1 desvio) para parar e o teto de tentativas
const DESISTE = 2000; // tentativas de Chaos sem nenhum acerto antes de parar
const RASCUNHO = 0.06; // 1ª passada do Chaos: só para largar as versões que não têm chance de ser a mais barata

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const seedOf = (t) => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const bits = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };

class Sim {
  // cancelado: devolve true quando esta conta não interessa mais (chegou outro pedido)
  constructor(pool, targets, price, ORBS, cancelado = () => false) {
    this.cancelado = cancelado; this.slice = Date.now(); this.targets = targets; this.price = price; this.ORBS = ORBS; const ids = new Map(), gid = (g) => { if (!ids.has(g)) ids.set(g, ids.size); return ids.get(g); };
    this.mods = pool.mods.map((m) => { let hit = 0, blk = 0; targets.forEach((t, i) => { if (m.side === t.side && m.fam === t.fam && m.tier <= t.maxTier) hit |= 1 << i; else if (m.groups.some((g) => t.groups.includes(g))) blk |= 1 << i; }); return { m, side: m.side === 'p' ? 0 : 1, g: gid(m.groups[0]), w: m.w, hit, blk, level: m.level, top: !!m.top }; });
    this.all = (1 << targets.length) - 1; this.sideMask = [0, 1].map((s) => targets.reduce((a, t, i) => a | ((t.side === 'p' ? 0 : 1) === s ? 1 << i : 0), 0));
    this.max = Math.max(...pool.mods.map((m) => m.level)); this.tab = new Map(); this.used = new Uint8Array(ids.size); this.fw = new Float64Array(this.mods.length);
  }
  // a conta roda no processo principal: cede a vez a cada 12 ms e para na hora se foi cancelada
  async pausa() {
    if (Date.now() - this.slice > 12) { await new Promise((f) => setImmediate(f)); this.slice = Date.now(); }
    if (this.cancelado()) throw Object.assign(new Error('Conta cancelada.'), { code: 'cancelled' });
  }
  // os mods que uma orb com nível mínimo pode dar
  at(lvl) { if (!this.tab.has(lvl)) this.tab.set(lvl, this.pack(this.mods.filter((m) => m.level >= lvl || m.top))); return this.tab.get(lvl); }
  // em colunas de números: a conta passa por centenas de milhares de mods e isto corta o tempo pela metade
  pack(l) { const col = (T, k) => T.from(l, (m) => m[k]); return { n: l.length, l, w: col(Float64Array, 'w'), side: col(Uint8Array, 'side'), g: col(Uint16Array, 'g'), hit: col(Int32Array, 'hit'), blk: col(Int32Array, 'blk') }; }
  // versão da orb: a melhor que não tira nenhum dos mods que ainda faltam
  variant(kind, miss, mode) {
    const v = this.ORBS[kind]; if (mode === 'normal' || v.length === 1) return v[0];
    let need = 100; this.targets.forEach((t, i) => { if (miss >> i & 1) need = Math.min(need, t.minLevel); });
    let best = v[0]; for (const o of v.slice(0, mode === 'greater' ? 2 : 3)) if (o[1] <= need && this.max >= o[1]) best = o; return best;
  }
  // sorteia um mod qualquer (sem peso por importância), respeitando grupo e limite por lado
  plain(L, n, cap, r) {
    let tot = 0; for (const m of L.l) if (!this.used[m.g] && n[m.side] < cap) tot += m.w; if (!tot) return null;
    let x = r() * tot, last = null; for (const m of L.l) { if (this.used[m.g] || n[m.side] >= cap) continue; last = m; x -= m.w; if (x <= 0) return m; } return last;
  }
  dead(miss, n) { for (const s of [0, 1]) if (n[s] + bits(miss & this.sideMask[s]) > 3) return true; return false; }
  // a Alchemy põe 4 mods de uma vez: as chances do passo saem de um sorteio simples, uma vez só para todos os caminhos
  async alchemy(N = 40000) {
    if (this.alc) return this.alc; const r = rng(seedOf('alchemy')), L = this.at(0), T = this.targets.length, which = new Float64Array(T); let got = 0, good = 0, cont = 0;
    for (let k = 0; k < N; k++) {
      if (k % 200 === 0) await this.pausa();
      const n = [0, 0], it = []; let miss = this.all, blk = 0; for (let i = 0; i < 4; i++) { const m = this.plain(L, n, 3, r); if (!m) break; it.push(m); this.used[m.g] = 1; n[m.side]++; miss &= ~m.hit; blk |= m.blk; }
      for (const m of it) this.used[m.g] = 0; const h = this.all & ~miss, dead = (blk & miss) || this.dead(miss, n); if (h) got++; if (!dead) { if (h) good++; else cont++; } for (let t = 0; t < T; t++) if (h >> t & 1) which[t]++;
    }
    return (this.alc = { got: got / N, good: good / N, cont: cont / N, which: [...which].map((x) => x / N) });
  }
  // alvo: erro relativo em que pode parar (o padrão é o da precisão final)
  async route(kind, mode, alvo = ALVO[kind]) {
    const plan = PLAN[kind], r = rng(seedOf(kind + '|' + mode)), T = this.targets.length, chaos = kind === 'chaos', fw = this.fw, used = this.used;
    const steps = plan.map((k) => ({ kind: k, reach: 0, hit: 0, cont: 0, restart: 0, names: {}, which: new Float64Array(T) })), uses = {}; let N = 0, sp = 0, sc = 0, spp = 0, scc = 0, spc = 0, err = 1;
    // um mod a mais no item; W é o peso do caminho até aqui. Devolve [peso que terminou, mod que segue]
    const add = (it, L, cap, st) => {
      const miss = it.miss, tight = [0, 1].map((s) => !chaos && it.n[s] + 1 + bits(miss & this.sideMask[s]) > 3), full = [it.n[0] >= cap, it.n[1] >= cap], { w: LW, side, g, hit, blk } = L; let tot = 0, fin = 0, A = 0, H = 0, got = 0, open = 0;
      for (let i = 0; i < L.n; i++) {
        fw[i] = 0; if (used[g[i]] || full[side[i]]) continue; const w = LW[i], h = hit[i] & miss; tot += w;
        if (st && h) for (let t = 0; t < T; t++) if (h >> t & 1) st.which[t] += it.W * w; // normalizado abaixo
        if (!chaos && ((blk[i] & miss) || (!h && tight[side[i]]))) continue; // não dá mais para chegar no alvo
        if (h === miss) { fin += w; got += w; continue; } if (h) { got += w; H += w; } else open += w; A += w; fw[i] = h ? -w : w; // sinal negativo: acerta um dos que faltam
      }
      return { tot, fin, A, H, got, open };
    };
    while (N < MAX[kind] && !(N >= (alvo > ALVO[kind] ? LOTE : MIN) && N % LOTE === 0 && err <= alvo)) {
      if (N % 20 === 0) await this.pausa();
      if (chaos && N === DESISTE && !sp) break; // mods raros demais para o Chaos: não gasta segundos para dizer "sem acerto"
      N++; const it = { miss: this.all, n: [0, 0], W: 1 }, mods = []; let P = 0, C = 0, live = true;
      const put = (m) => { mods.push(m); used[m.g] = 1; it.n[m.side]++; it.miss &= ~m.hit; };
      const pay = (k) => { const v = this.variant(k, it.miss, mode); C += it.W * this.price(v[0]); uses[v[0]] = (uses[v[0]] || 0) + it.W; return v; };
      const roll = (L, cap, st, imp) => { // um sorteio: soma o que termina aqui e segue pelo resto
        const W0 = it.W, w0 = st && [...st.which], q = add(it, L, cap, st); if (st) { st.reach += W0; if (q.tot) { for (let t = 0; t < T; t++) st.which[t] = w0[t] + (st.which[t] - w0[t]) / q.tot; st.hit += W0 * q.got / q.tot; st.cont += W0 * q.open / q.tot; st.restart += W0 * (1 - (q.got + q.open) / q.tot); } else st.cont += W0; }
        if (!q.tot) return true; P += W0 * q.fin / q.tot; if (!q.A) return false; const mix = imp && q.H > 0 && q.H < q.A ? 0.5 : 0, onlyH = mix && r() < mix; let x = r() * (onlyH ? q.H : q.A), pick = -1;
        for (let i = 0; i < L.n; i++) { const w = fw[i]; if (!w || (onlyH && w > 0)) continue; pick = i; x -= Math.abs(w); if (x <= 0) break; }
        const m = L.l[pick], dens = mix ? (1 - mix) / q.A + (m.hit & it.miss ? mix / q.H : 0) : 1 / q.A; it.W = W0 / q.tot / dens; put(m); return true;
      };
      for (let i = 0; i < plan.length && live; i++) {
        const k = plan[i], W0 = it.W, v = pay(k), L = this.at(v[1]); steps[i].names[v[0]] = (steps[i].names[v[0]] || 0) + W0;
        if (k === 'alchemy') for (let j = 0; j < 4 && live; j++) live = roll(L, 3, null, !chaos); else live = roll(L, k === 'transmute' || k === 'augment' ? 1 : 3, steps[i], true);
      }
      if (chaos) for (let k = 0; k < CHAOS_MAX && live; k++) {
        const v = pay('chaos'); if (mods.length) { const out = mods.splice(Math.floor(r() * mods.length), 1)[0]; used[out.g] = 0; it.n[out.side]--; it.miss = this.all; for (const m of mods) it.miss &= ~m.hit; } live = roll(this.at(v[1]), 3, null, false);
      }
      for (const m of mods) used[m.g] = 0; sp += P; sc += C; spp += P * P; scc += C * C; spc += P * C;
      if (N % LOTE === 0) { const R = sc / sp, v = scc - 2 * R * spc + R * R * spp; err = sp > 0 ? Math.max(Math.sqrt(Math.max(0, v)) / sc || 0, Math.sqrt(Math.max(0, spp - sp * sp / N)) / sp) : 1; }
    }
    const ok = sp > 0, a = kind === 'orbs' ? null : await this.alchemy(); if (a) { const s = steps[0]; s.reach = 1; s.hit = chaos ? a.got : a.good; s.cont = chaos ? 1 - a.got : a.cont; s.restart = chaos ? 0 : 1 - a.good - a.cont; a.which.forEach((x, t) => { s.which[t] = x; }); }
    return { kind, mode, tries: N, ok, rate: sp / N, err: ok ? err : null, cost: ok ? sc / sp : null, used: ok ? Object.fromEntries(Object.entries(uses).map(([k, v]) => [k, v / sp])) : {},
      steps: steps.filter((s) => s.reach > 0).map((s) => ({ name: Object.entries(s.names).sort((x, y) => y[1] - x[1])[0][0], kind: s.kind, reach: s.reach, hit: s.hit / s.reach, cont: s.cont / s.reach, restart: s.restart / s.reach, which: this.targets.map((t, i) => ({ text: t.text, chance: s.which[i] / s.reach })).filter((w) => w.chance > 0).sort((x, y) => y.chance - x.chance) })) };
  }
}
module.exports = { Sim, RASCUNHO };
