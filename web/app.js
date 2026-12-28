{
  const $ = (s) => document.querySelector(s), telas = ['inicio', 'camera', 'ajuste', 'lendo', 'resultado'], F = window.PnmFmt || window.fmt || window.Fmt;
  let tela = 'inicio', naFoto = true; // a aba Foto guarda em que tela parou
  const mostra = (id) => { tela = id; for (const t of telas) $('#' + t).hidden = !naFoto || t !== id; $('#abas').hidden = /camera|ajuste|lendo/.test(id) && naFoto; if (naFoto) scrollTo(0, 0); };
  const erro = (t) => { $('#erro').hidden = !t; $('#erro').textContent = t || ''; };

  // desenho da capa: casas do baú (as mesmas na TV e no celular)
  const casa = (x, y, s, c) => `<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="#07082a" stroke="#5a6476" stroke-width=".7"/><circle cx="${x + s * 0.54}" cy="${y + s * 0.56}" r="${s * 0.3}" fill="${c}"/><path d="M${x + s * 0.34} ${y + s * 0.5}a${s * 0.22} ${s * 0.22} 0 0 1 ${s * 0.26}-${s * 0.18}" fill="none" stroke="#fff9" stroke-width="${s * 0.06}"/>`;
  const cores = ['#5fa0e6', '#d8b36a', '#c0392b', '#d9d4c8', '#8f7a5a', '#7fc7b0', '#e08a4a'], grade = (x, y, s, c, r, k) => Array.from({ length: c * r }, (_, i) => casa(x + (i % c) * (s + 2), y + Math.floor(i / c) * (s + 2), s, cores[(i * 5 + (i >> 2)) % 7])).slice(0, k).join('');
  $('#casas').innerHTML = grade(48, 36, 19, 5, 5, 25) + grade(222, 36, 15, 4, 2, 8); $('#casas2').innerHTML = grade(204, 118, 12, 7, 4, 23);

  // ---------- preços e ícones ----------
  let dados = null, porNome = new Map(), folha = null; const op = new Worker('leitor.js?v=' + document.documentElement.dataset.v); let pronto = false, esperando = null;
  const taxa = () => ({ divine: dados.divine, chaos: porNome.get('Chaos Orb')?.e || 0 });
  const dinheiro = (ex) => { const c = F.coin(ex, taxa()); return c ? `${F.num(c.n)} ${c.u}` : 'sem preço'; };
  const inicio = (async () => {
    const d = await fetch('dados.json', { cache: 'no-cache' }).then((r) => r.json()), im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('ícones')); i.src = d.folha; });
    dados = d; d.itens.forEach((x, i) => { x.i = i; porNome.set(x.n, x); }); folha = im;
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    const quando = new Date(d.quando).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    $('#precos').textContent = `Preços de ${quando}`; $('#fonte').textContent = `Preços do poe.ninja, liga ${d.liga}, de ${quando}. 1 div = ${F.num(d.divine)} ex. São uma referência: o valor de venda pode mudar.`;
    $('#nomes').append(...d.itens.filter((x) => x.e != null).flatMap((x) => [new Option('', x.n), ...(x.b ? [new Option(x.n, x.b)] : [])]));
    op.postMessage({ tipo: 'inicio', atlas: g.getImageData(0, 0, c.width, c.height), itens: d.itens, comIcone: d.comIcone, colunas: d.colunas }); return true;
  })().catch(() => { $('#precos').textContent = 'Sem preços'; erro('Não deu para carregar os preços. Confira a internet e abra a página de novo.'); });

  // ---------- câmera ----------
  let fluxo = null; const video = $('#video');
  const fecha = () => { if (fluxo) for (const t of fluxo.getTracks()) t.stop(); fluxo = null; video.srcObject = null; };
  // moldura 16:9 dentro da imagem do vídeo; guarda onde ela cai, para já sugerir os cantos
  let mold = null;
  const mira = () => { const W = innerWidth, H = innerHeight, vw = video.videoWidth || 16, vh = video.videoHeight || 9, k = Math.min(W / vw, H / vh), iw = vw * k, ih = vh * k, w = Math.min(iw * 0.9, ih * 0.9 * 16 / 9), h = w * 9 / 16; Object.assign($('#mira i').style, { width: w + 'px', height: h + 'px' }); mold = { x: (1 - w / iw) / 2, y: (1 - h / ih) / 2 }; $('#dica').textContent = 'Mostre a janela inteira'; };
  addEventListener('resize', () => { if (!$('#camera').hidden) mira(); if (!$('#ajuste').hidden) encaixa(); }); video.addEventListener('loadedmetadata', mira);
  $('#abrir').onclick = async () => {
    erro(''); if (!navigator.mediaDevices?.getUserMedia) return erro('Este navegador não abre a câmera aqui. Use “Tirar ou escolher foto”.');
    try { fluxo = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } }); video.srcObject = fluxo; mostra('camera'); mira(); await video.play(); }
    catch (e) { fecha(); mostra('inicio'); erro(e.name === 'NotAllowedError' ? 'A câmera está bloqueada para esta página. Libere nas permissões do navegador ou use “Tirar ou escolher foto”.' : e.name === 'NotFoundError' ? 'Não achei câmera neste aparelho. Use “Escolher da galeria”.' : 'A câmera não abriu. Use “Tirar ou escolher foto”.'); }
  };
  $('#sair').onclick = () => { fecha(); mostra('inicio'); };
  $('#disparar').onclick = () => { if (!video.videoWidth) return; const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0); fecha(); abre(c, mold); };
  // HEIC/HEIF pelo conteúdo, não pelo nome: "ftyp" e uma das marcas do formato
  const ehHeic = async (f) => { const t = String.fromCharCode(...new Uint8Array(await f.slice(0, 64).arrayBuffer())); return t.slice(4, 8) === 'ftyp' && /hei[cxms]|hev[cxms]|mif1|msf1|heif/.test(t.slice(8)); };
  const deHeic = async (f) => { const buf = await f.arrayBuffer(); return new Promise((ok, no) => { const w = new Worker('heic.js?v=' + document.documentElement.dataset.v), fim = (g, v) => { w.terminate(); g(v); }; w.onmessage = ({ data: m }) => (m.erro ? fim(no, new Error(m.erro)) : fim(ok, m.b)); w.onerror = () => fim(no, new Error('rede')); w.postMessage({ buf, max: 4032 }, [buf]); }); };
  for (const id of ['#arquivo', '#galeria']) $(id).onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; erro(''); let heic = false;
    try {
      let b; try { b = await createImageBitmap(f); } catch (x) { heic = await ehHeic(f); if (!heic) throw x; $('#fase').textContent = 'Abrindo a foto HEIC…'; mostra('lendo'); b = await deHeic(f); }
      const k = Math.min(1, 4032 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close(); abre(c);
    } catch (x) { mostra('inicio'); erro(!heic ? 'Não consegui abrir esse arquivo. Use uma foto em HEIC, JPG ou PNG.' : x.message === 'rede' ? 'Não deu para baixar o leitor de HEIC. Confira a internet e tente de novo.' : x.message === 'grande' ? 'Esta foto é grande demais para o navegador. Tire em 12 MP e tente de novo.' : 'Não consegui abrir essa foto HEIC. Tente outra ou use “Abrir a câmera”.'); }
  };

  // ---------- cantos ----------
  const AJUDA = $('.topo p').textContent; let foto = null, q = [], k = 1, ox = 0, oy = 0; const alcas = [...document.querySelectorAll('.canto')], lupa = $('#lupa');
  // tenta sozinho; os cantos só aparecem se a grade não for achada
  function abre(c, m) { sugere(c, m); le(null); }
  function sugere(c, m) {
    foto = c; const w = c.width, h = c.height, x = m ? m.x * w : Math.max(w * 0.06, (w - h * 0.88 * 16 / 9) / 2), y = m ? m.y * h : (h - (w - 2 * x) * 9 / 16) / 2;
    q = [[x, y], [w - x, y], [w - x, h - y], [x, h - y]]; $('.topo p').textContent = AJUDA;
  }
  const marca = (t) => { if (t) $('.topo p').textContent = t; mostra('ajuste'); encaixa(); };
  function encaixa() {
    const p = $('#palco').getBoundingClientRect(), m = 14; k = Math.min((p.width - 2 * m) / foto.width, (p.height - 2 * m) / foto.height); const w = foto.width * k, h = foto.height * k, c = $('#foto'), d = Math.min(2, devicePixelRatio || 1); ox = (p.width - w) / 2; oy = (p.height - h) / 2;
    c.width = Math.round(w * d); c.height = Math.round(h * d); Object.assign(c.style, { left: ox + 'px', top: oy + 'px', width: w + 'px', height: h + 'px' }); c.getContext('2d').drawImage(foto, 0, 0, c.width, c.height); poe();
  }
  const poe = () => { q.forEach(([x, y], i) => Object.assign(alcas[i].style, { left: ox + x * k + 'px', top: oy + y * k + 'px' })); $('#linhas polygon').setAttribute('points', q.map(([x, y]) => `${ox + x * k},${oy + y * k}`).join(' ')); };
  function amplia(i) { // lupa do lado oposto ao dedo
    const g = lupa.getContext('2d'), [x, y] = q[i], r = Math.max(foto.width, foto.height) / 34; lupa.hidden = false; const dir = ox + x * k < $('#palco').clientWidth / 2; lupa.style.left = dir ? 'auto' : '8px'; lupa.style.right = dir ? '8px' : 'auto';
    g.fillStyle = '#000'; g.fillRect(0, 0, 260, 260); g.drawImage(foto, x - r, y - r, 2 * r, 2 * r, 0, 0, 260, 260); g.strokeStyle = '#ff7a45'; g.lineWidth = 2; g.beginPath(); g.moveTo(130, 0); g.lineTo(130, 260); g.moveTo(0, 130); g.lineTo(260, 130); g.stroke();
  }
  const move = (i, x, y) => { q[i] = [Math.max(0, Math.min(foto.width, x)), Math.max(0, Math.min(foto.height, y))]; poe(); amplia(i); };
  alcas.forEach((a, i) => {
    let de = null;
    a.onpointerdown = (e) => { a.setPointerCapture(e.pointerId); de = [e.clientX, e.clientY, ...q[i]]; amplia(i); };
    a.onpointermove = (e) => { if (de) move(i, de[2] + (e.clientX - de[0]) / k, de[3] + (e.clientY - de[1]) / k); };
    a.onpointerup = a.onpointercancel = () => { de = null; lupa.hidden = true; };
    a.onkeydown = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); const s = e.shiftKey ? 20 : 3; move(i, q[i][0] + d[0] * s, q[i][1] + d[1] * s); };
    a.onblur = () => { lupa.hidden = true; };
  });
  $('#girar').onclick = () => { const c = document.createElement('canvas'); c.width = foto.height; c.height = foto.width; const g = c.getContext('2d'); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(foto, 0, 0); sugere(c); marca(); };
  $('#refazer').onclick = $('#nova').onclick = () => mostra('inicio');

  // ---------- leitura ----------
  let itens = [], outros = [], vez = 0, escrito = false, unico = null, verU = 10;
  const convexo = () => { let s = 0; for (let i = 0; i < 4; i++) { const [a, b, c] = [q[i], q[(i + 1) % 4], q[(i + 2) % 4]], z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (z <= 0) return false; s += z; } return s > foto.width * foto.height * 0.1; };
  $('#ler').onclick = async () => {
    if (!convexo()) { $('.topo p').textContent = 'Os pontos estão cruzados. Deixe cada um no seu canto.'; return; }
    le(q);
  };
  async function le(cantos) {
    $('#fase').textContent = cantos ? 'Preparando a foto…' : 'Procurando a janela na foto…'; mostra('lendo'); await inicio; if (!dados) { mostra('inicio'); return; }
    const d = foto.getContext('2d').getImageData(0, 0, foto.width, foto.height), m = { tipo: 'le', id: ++vez, data: d.data, w: foto.width, h: foto.height, cantos }, vai = () => op.postMessage(m, [d.data.buffer]); if (pronto) vai(); else esperando = vai;
  }
  $('#cantos').onclick = () => marca(AJUDA);
  // ---------- foto de texto (lista de runas da Expedition) ----------
  let letras = null; const V = () => document.documentElement.dataset.v, script = (u) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('rede')); }; document.head.append(s); });
  const leitores = () => (letras ||= (async () => {
    await Promise.all([script('texto.js?v=' + V()), script('letras/tesseract.min.js')]); const R = Tesseract, base = new URL('letras', document.baseURI).href;
    const um = async () => { const w = await R.createWorker('por', R.OEM.LSTM_ONLY, { workerPath: base + '/worker.min.js', corePath: base, langPath: base, gzip: true, cacheMethod: 'none', workerBlobURL: false }); let modo;
      const f = async (b, m) => { if (modo !== m) { await w.setParameters({ tessedit_pageseg_mode: m, preserve_interword_spaces: '1', user_defined_dpi: '120' }); modo = m; } const { data } = await w.recognize(new Blob([b], { type: 'image/bmp' }), {}, { blocks: true, text: false }); return (data.blocks || []).flatMap((x) => x.paragraphs.flatMap((p) => p.lines)).map(({ text, confidence, bbox: q, baseline: l }) => ({ texto: text.trim(), conf: confidence, x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1, inc: l && l.x1 > l.x0 ? (l.y1 - l.y0) / (l.x1 - l.x0) : 0 })); };
      return { esparso: (b) => f(b, R.PSM.SPARSE_TEXT), linha: (b) => f(b, R.PSM.SINGLE_LINE) }; };
    return Promise.all(Array.from({ length: (navigator.hardwareConcurrency || 2) > 3 ? 3 : 2 }, um));
  })().catch((e) => { letras = null; throw e; }));
  // devolve true se achou nomes escritos; aí o resultado mostra a própria foto
  async function leTexto(id) {
    $('#fase').textContent = 'Procurando nomes escritos…'; const L = await leitores(); if (id !== vez) return true;
    const d = foto.getContext('2d').getImageData(0, 0, foto.width, foto.height), r = await Texto.le(d, dados.itens.map((x) => ({ n: x.n, b: x.b })), L); if (id !== vez) return true; if (!r.itens.length && !r.avisos.length) return false;
    const k = Math.min(1920 / foto.width, 1080 / foto.height), ox = (1920 - foto.width * k) / 2, oy = (1080 - foto.height * k) / 2, g = $('#lida').getContext('2d'), cx = (b) => ({ x: ox + b.x * k, y: oy + b.y * k, w: b.w * k, h: b.h * k }); g.fillStyle = '#0b0d12'; g.fillRect(0, 0, 1920, 1080); g.imageSmoothingQuality = 'high'; g.drawImage(foto, ox, oy, foto.width * k, foto.height * k);
    outros = r.avisos.map(cx); escrito = true; unico = r.avisos.length ? { muito: r.avisos.some((a) => a.muito) } : null; verU = 10; itens = r.itens.map((x, i) => ({ id: i, nome: x.name, q: x.q, box: cx(x.box), nota: x.semTabela || porNome.get(x.name)?.e == null ? 'O poe.ninja não tem preço deste item' : '', duvida: !x.certo })); lista(); $('#aosaque').disabled = false; mostra('resultado'); return true;
  }
  const tentaTexto = (id, senao) => leTexto(id).catch(() => false).then((ok) => { if (!ok && id === vez) senao(); });
  op.onerror = () => { mostra('inicio'); erro('A leitura parou. Feche outras abas e tente de novo.'); };
  op.onmessage = ({ data: m }) => {
    if (m.tipo === 'pronto') { pronto = true; if (esperando) esperando(); esperando = null; return; } if (m.id !== vez) { if (m.tipo === 'erro' && m.id == null) erro('O leitor não iniciou neste navegador.'); return; }
    if (m.tipo === 'erro') { mostra('inicio'); erro('Não consegui ler esta foto. Tente outra, mais de frente.'); return; }
    if (m.tipo === 'naoachei') return tentaTexto(m.id, () => marca('Não achei a janela sozinho. Marque os cantos da grade de casas ou da TV inteira.'));
    if (m.tipo === 'tela') { $('#lida').getContext('2d').putImageData(new ImageData(m.rgba, m.w, m.h), 0, 0); $('#fase').textContent = 'Procurando itens…'; return; }
    const daGrade = () => { escrito = false; unico = null; outros = m.outros; itens = m.itens.map((x, id) => ({ id, talvez: x.talvez, nome: x.name, q: x.q, box: x.box, w: x.w, h: x.h, nota: x.adiado ? (x.min ? 'Adiado. O selo tapa o nível: Greater ou Perfect valem mais' : 'Adiado') : porNome.get(x.name)?.t === 'SemPreco' ? 'O poe.ninja não tem preço deste item' : '', duvida: !x.unico && x.certeza < 0.78 })); lista(); $('#aosaque').disabled = false; mostra('resultado'); };
    if (m.itens.some((x) => !x.talvez)) daGrade(); else tentaTexto(m.id, daGrade); // nenhuma casa lida: pode ser uma lista escrita
  };

  // ---------- resultado ----------
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const ex = (x) => porNome.get(x.nome)?.e ?? null;
  const arte = (b, nome) => { const p = porNome.get(nome); if (p && p.i < dados.comIcone) { b.style.backgroundImage = `url(${dados.folha})`; b.style.backgroundSize = dados.colunas * 44 + 'px auto'; b.style.backgroundPosition = `-${(p.i % dados.colunas) * 44}px -${Math.floor(p.i / dados.colunas) * 44}px`; } return b; };
  const icone = (x) => { const b = arte(el('button', 'ic'), x.nome); b.setAttribute('aria-label', 'Mostrar na foto'); return b; };
  function destaca(x) { const b = document.querySelector(`#marcas [data-id="${x.id}"]`), on = b && !b.classList.contains('on'); document.querySelectorAll('#marcas .on').forEach((y) => y.classList.remove('on')); if (on) { b.classList.add('on'); $('#tela').scrollIntoView({ block: 'center' }); } }
  function soma() {
    const L = itens.filter((x) => !x.talvez), t = L.reduce((s, x) => s + (ex(x) || 0) * x.q, 0), c = F.coin(t, taxa()), n = L.length, d = L.filter((x) => x.duvida).length;
    $('#cont').textContent = n ? `${n} ${n === 1 ? 'item lido' : 'itens lidos'}` : 'Nenhum item lido'; $('#total').textContent = c ? `${F.num(c.n)} ${c.u}` : '0 ex'; $('#total2').textContent = c && c.u !== 'ex' ? `${F.approx(t)} ex` : '';
    const o = $('#outros'); o.hidden = !outros.length; o.textContent = escrito ? 'O item único não entra na soma: o jogo só diz qual é depois que ele cai. Veja as possibilidades abaixo.' : `${outros.length === 1 ? '1 casa tem item' : outros.length + ' casas têm itens'} que não reconheci, em cinza na foto. Raros e mágicos não têm preço de tabela.`;
    const a = $('#conferir'); a.hidden = n ? !d : outros.length > 0 || itens.length > 0; a.textContent = !n ? 'Não reconheci nada. Tire outra foto com a janela inteira aparecendo, de frente e sem reflexo.' : `${d === 1 ? '1 quantidade ficou' : `${d} quantidades ficaram`} em dúvida, em laranja. Confira com a TV e corrija o número.`;
  }
  const nome = (x) => { const d = el('div', 'nm', x.nome), b = escrito && porNome.get(x.nome)?.b; if (b) d.append(el('small', '', b)); if (x.nota) d.append(el('small', '', x.nota)); return d; };
  function lista() {
    itens.sort((a, b) => (ex(b) || 0) * b.q - (ex(a) || 0) * a.q);
    $('#marcas').replaceChildren(...itens.filter((x) => x.box).map((x) => { const b = el('b', x.duvida || x.talvez ? 'd' : ''); b.dataset.id = x.id; Object.assign(b.style, { left: x.box.x / 19.2 + '%', top: x.box.y / 10.8 + '%', width: x.box.w / 19.2 + '%', height: x.box.h / 10.8 + '%' }); return b; }), ...outros.map((x) => { const b = el('i'); Object.assign(b.style, { left: x.x / 19.2 + '%', top: x.y / 10.8 + '%', width: x.w / 19.2 + '%', height: x.h / 10.8 + '%' }); return b; }));
    if (outros.length || itens.some((x) => x.box)) { // amplia a foto só na parte que tem itens
      const B = [...itens.filter((x) => x.box).map((x) => x.box), ...outros], x0 = Math.max(0, Math.min(...B.map((b) => b.x)) - 40), y0 = Math.max(0, Math.min(...B.map((b) => b.y)) - 40), w = Math.min(1920, Math.max(...B.map((b) => b.x + b.w)) + 40) - x0, h = Math.min(1080, Math.max(...B.map((b) => b.y + b.h)) + 40) - y0;
      $('#tela').style.aspectRatio = `${w} / ${h}`; Object.assign($('#quadro').style, { width: 192000 / w + '%', left: (-x0 / w) * 100 + '%', top: (-y0 / h) * 100 + '%' });
    }
    const T = itens.filter((x) => x.talvez); $('#talvez').hidden = !T.length;
    $('#talvez ul').replaceChildren(...T.map((x) => { const li = el('li'), ic = icone(x), nm = nome(x), sim = el('button', '', 'É isto'), nao = el('button', 'leve', 'Não é'); ic.onclick = () => destaca(x); sim.onclick = () => { x.talvez = false; x.duvida = true; lista(); }; nao.onclick = () => { itens = itens.filter((y) => y !== x); lista(); }; li.append(ic, nm, sim, nao); return li; }));
    $('#lista').replaceChildren(...itens.filter((x) => !x.talvez).map((x) => {
      const li = el('li'), ic = icone(x), nm = nome(x), vl = el('div', 'vl'), qt = el('div', 'qt' + (x.duvida ? ' d' : '')), menos = el('button', '', '−'), mais = el('button', '', '+'), n = el('input'), un = el('div', 'un');
      n.inputMode = 'numeric'; n.id = 'q' + x.id; n.value = x.q; n.setAttribute('aria-label', 'Quantidade de ' + x.nome); menos.setAttribute('aria-label', 'Menos um'); mais.setAttribute('aria-label', 'Mais um');
      const pinta = () => { const e = ex(x); vl.textContent = e == null ? 'sem preço' : dinheiro(e * x.q); vl.className = 'vl ' + F.level(e == null ? 0 : e * x.q, taxa()); un.textContent = e == null ? '' : `${dinheiro(e)} cada`; };
      const muda = (v) => { x.q = Math.max(0, Math.min(99999, v || 0)); x.duvida = false; qt.className = 'qt'; document.querySelector(`#marcas [data-id="${x.id}"]`)?.classList.remove('d'); pinta(); soma(); };
      menos.onclick = () => { muda(x.q - 1); n.value = x.q; if (!x.q) { itens = itens.filter((y) => y !== x); lista(); } }; mais.onclick = () => { muda(x.q + 1); n.value = x.q; }; n.onfocus = () => n.select(); n.oninput = () => muda(parseInt(n.value.replace(/\D/g, ''), 10)); n.onchange = () => { n.value = x.q; if (!x.q) { itens = itens.filter((y) => y !== x); lista(); } };
      ic.onclick = () => destaca(x);
      qt.append(menos, n, mais); li.append(ic, nm, vl, qt, un); pinta(); return li;
    })); possiveis(); soma();
  }
  // "Item Único (Muito) Raro": a lista de prêmios não é pública, então mostra os mais valiosos que não são só de chefe
  function possiveis() {
    const s = $('#unicos'); s.hidden = !unico; if (!unico) return; const U = dados.itens.filter((x) => x.u && !x.f && x.e != null).sort((a, b) => b.e - a.e);
    s.querySelector('h2').textContent = unico.muito ? 'Item Único Muito Raro: o que pode vir' : 'Item Único Raro: o que pode vir'; s.querySelector('p').textContent = 'O jogo não divulga a lista desse prêmio. Estes são os únicos mais valiosos da liga, sem os que sabemos ser só de chefe. É uma possibilidade, não uma garantia: pode vir um barato. Quando cair, toque no + do que veio.';
    s.querySelector('ul').replaceChildren(...U.slice(0, verU).map((x) => { const li = el('li'), nm = el('div', 'nm', x.n), b = el('button', 'leve mini', '+'); b.type = 'button'; if (x.b) nm.append(el('small', '', x.b)); b.setAttribute('aria-label', `Veio ${x.n}: somar`); b.onclick = () => { itens.push({ id: Date.now(), nome: x.n, q: 1, duvida: false }); lista(); $('#total').scrollIntoView({ block: 'center' }); }; li.append(arte(el('span', 'ic'), x.n), nm, el('div', 'vl ' + F.level(x.e, taxa()), dinheiro(x.e)), b); return li; }));
    const m = s.querySelector('button.largo'); m.hidden = U.length <= verU; m.onclick = () => { verU += 30; possiveis(); };
  }
  $('#marcas').onclick = (e) => { const id = e.target.dataset.id; if (id) { document.querySelectorAll('#marcas .on').forEach((y) => y.classList.remove('on')); e.target.classList.add('on'); $('#q' + id)?.closest('li').scrollIntoView({ block: 'center' }); } else document.querySelectorAll('#marcas .on').forEach((y) => y.classList.remove('on')); };
  const ehNome = (x, v) => x.n.toLowerCase() === v || (x.b && x.b.toLowerCase() === v);
  $('#somar').onsubmit = (e) => { e.preventDefault(); const v = $('#nome').value.trim().toLowerCase(), p = v && dados.itens.find((x) => ehNome(x, v)); $('#nome').setCustomValidity(p ? '' : 'Escolha um nome da lista'); if (!p) return $('#nome').reportValidity(); itens.push({ id: Date.now(), nome: p.n, q: 1, duvida: false }); $('#nome').value = ''; lista(); }; $('#nome').oninput = () => $('#nome').setCustomValidity('');
  const achaNome = (t) => { const v = String(t).trim().toLowerCase(); return v ? dados.itens.find((x) => ehNome(x, v) && x.e != null) : null; };
  window.App = { el, inicio, dados: () => dados, preco: (n) => porNome.get(n)?.e ?? null, dinheiro, acha: achaNome, icone: (n) => arte(el('span', 'ic'), n), lidos: () => itens.filter((x) => !x.talvez).map((x) => ({ n: x.nome, q: x.q, e: ex(x) })), aba: (on) => { if (!on && tela === 'camera') { fecha(); tela = 'inicio'; } naFoto = on; mostra(tela); } };
}
