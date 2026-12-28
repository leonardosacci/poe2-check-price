// Números e textos curtos em português, um lugar só para o painel, as etiquetas, as configurações e o main.js.
// Vírgula sempre, zero é "0", nunca "0,000" nem NaN. O ponto só existe no que vai para o trade (parse).
(function (root) {
  const fin = (n) => typeof n === 'number' && isFinite(n);
  const loc = (n, min, max) => n.toLocaleString('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max }).replace(/^-(0(?:,0+)?)$/, '$1').replace(/^-/, '−');
  // casas fixas: dec(12, 1) = "12,0"
  const dec = (n, d = 0) => (fin(n) ? loc(n, d, d) : '—');
  // só as casas que existem: any(1.5) = "1,5", any(2) = "2"
  const any = (n, max = 2) => (fin(n) ? loc(n, 0, max) : '—');
  const int = (n) => any(n, 0);
  // valor de moeda: menos casas quanto maior; um valor pequeno nunca vira zero
  function num(n) {
    if (!fin(n)) return '—'; const a = Math.abs(n); if (!a) return '0';
    if (a < 0.001) return '< 0,001';
    return a >= 99.95 ? loc(n, 0, 0) : a >= 9.995 ? loc(n, 1, 1) : a >= 0.0995 ? loc(n, 2, 2) : loc(n, 2, 3);
  }
  // a partir de 1 div em div, de 1 chaos em chaos, senão em exalted; sem a taxa do chaos (etiquetas) pula direto para ex
  function coin(ex, r) {
    if (!fin(ex)) return null; const d = r?.divine || 0, c = r?.chaos || 0;
    return d && ex >= d ? { n: ex / d, u: 'div' } : c && ex >= c ? { n: ex / c, u: 'chaos' } : { n: ex, u: 'ex' };
  }
  // nível de valor, igual em todo lugar: n4 = 10 div ou mais, n3 = 1 div ou mais, n2 = 1 chaos ou mais, n1 = o resto
  const level = (ex, r) => { const d = r?.divine || 0, c = r?.chaos || 0; return !fin(ex) ? 'n1' : d && ex >= d * 10 ? 'n4' : d && ex >= d ? 'n3' : c && ex >= c ? 'n2' : 'n1'; };
  // conversão de apoio, com 3 algarismos: 5.073 = "5.070", 105435 = "105 mil"
  function approx(n) {
    if (!fin(n)) return '—'; const a = Math.abs(n); if (a < 100) return num(n); const v = Number(n.toPrecision(3)), b = Math.abs(v);
    return b >= 1e6 ? `${any(v / 1e6)} mi` : b >= 1e5 ? `${any(v / 1e3)} mil` : int(v);
  }
  // texto para procurar: sem acento nem maiúscula
  const plain = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const money = (ex, r) => { const c = coin(ex, r); return c ? `${num(c.n)} ${c.u}` : '—'; };
  // fração em %: 0.0014 = "0,14%"
  const pct = (x) => (!fin(x) ? '—' : x > 0 && x < 0.0001 ? '< 0,01%' : x === 0 ? '0%' : (x >= 0.0995 ? loc(x * 100, 0, 0) : x >= 0.00995 ? loc(x * 100, 1, 1) : loc(x * 100, 2, 2)) + '%');
  const sg = (n, d = 0) => (fin(n) ? (Number(n.toFixed(d)) > 0 ? '+' : '') + any(n, d) : '—');
  const pl = (n, one, many) => `${int(n)} ${n === 1 ? one : many}`;
  // campo que se edita: sem separador de milhar. field(38.5) = "38,5"; parse("38,5") = 38.5; vazio ou texto = null
  const field = (n) => (n == null || n === '' ? '' : String(n).replace('.', ','));
  function parse(t) {
    let s = String(t ?? '').trim().replace(/−/g, '-').replace(/\s/g, ''); if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // 1.200 é mil e duzentos
    return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
  }
  const ago = (t) => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${any(m / 60, 1)} h` : `há ${pl(Math.floor(m / 1440), 'dia', 'dias')}`; };
  const F = { dec, any, int, num, coin, level, approx, plain, money, pct, sg, pl, field, parse, ago };
  if (typeof module === 'object' && module.exports) module.exports = F; else root.Fmt = F;
})(typeof window === 'object' ? window : globalThis);
