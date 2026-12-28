// Imagens de itens, gemas, moedas e únicos para o painel. A arte vem do RePoE (github.com/repoe-fork/poe2),
// que publica a arte do jogo: data/art.json liga cada nome (base, moeda, gema ou único) ao arquivo da arte.
// O que não estiver lá usa o ícone do poe.ninja que o app já baixa para os preços. Baixa uma vez e guarda no PC.

const REPOE = 'https://raw.githubusercontent.com/repoe-fork/poe2/master/data/Art/2DItems/';
const ART = require('./data/art.json'); // { b: nome da base -> [arte, largura, altura], u: nome do único -> [...] }
const BASES = ART.b, UNIQUES = ART.u;
const repoeUrl = (name) => { const x = UNIQUES[name] || BASES[name]; return x ? REPOE + x[0] + '.webp' : null; };

module.exports = { repoeUrl };
