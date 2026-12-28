// Foto da TV -> tela reta de 1920×1080, no mesmo formato (BGRA) que o app de Windows lê.
// Sem dependências: roda no navegador (dentro do worker) e no Node (testes).

// Homografia que leva os 4 cantos do retângulo W×H aos 4 cantos marcados na foto (ordem: cima-esq, cima-dir, baixo-dir, baixo-esq)
function homografia(W, H, q) {
  const s = [[0, 0], [W, 0], [W, H], [0, H]], A = [];
  for (let i = 0; i < 4; i++) { const [x, y] = s[i], [u, v] = q[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); }
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null; [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; if (f) for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((r, i) => r[8] / r[i]);
}
// img: {data RGBA, width, height}. Foto maior que a tela é lida por média (2×2) para o granulado não virar detalhe
function endireita(img, q, W = 1920, H = 1080) {
  const h = homografia(W, H, q); if (!h) return null;
  const w = img.width, ht = img.height, d = img.data, out = new Uint8ClampedArray(W * H * 4), S = [0.25, 0.75];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let R = 0, G = 0, B = 0, dentro = 0;
    for (const b of S) for (const a of S) {
      const X = x + a, Y = y + b, z = h[6] * X + h[7] * Y + 1, u = (h[0] * X + h[1] * Y + h[2]) / z - 0.5, v = (h[3] * X + h[4] * Y + h[5]) / z - 0.5;
      const x0 = Math.floor(u), y0 = Math.floor(v); if (x0 < 0 || y0 < 0 || x0 + 1 >= w || y0 + 1 >= ht) continue; dentro = 255;
      const fx = u - x0, fy = v - y0, i = (y0 * w + x0) * 4, j = i + w * 4, p = (1 - fx) * (1 - fy), r = fx * (1 - fy), s = (1 - fx) * fy, t = fx * fy;
      R += d[i] * p + d[i + 4] * r + d[j] * s + d[j + 4] * t; G += d[i + 1] * p + d[i + 5] * r + d[j + 1] * s + d[j + 5] * t; B += d[i + 2] * p + d[i + 6] * r + d[j + 2] * s + d[j + 6] * t;
    }
    const o = (y * W + x) * 4; out[o] = B / 4; out[o + 1] = G / 4; out[o + 2] = R / 4; out[o + 3] = dentro; // 0 = fora da foto
  }
  return { data: out, width: W, height: H };
}
// Preto da foto (a TV acesa num quarto nunca sai preta) e branco por canal: tira o véu cinza e a cor da luz
function niveis(fr) {
  const d = fr.data, N = fr.width * fr.height * 4, H = [0, 1, 2].map(() => new Uint32Array(256)); let n = 0; // o preto de fora da foto não conta
  for (let i = 0; i < N; i += 4) { if (!d[i + 3]) continue; n++; H[0][d[i]]++; H[1][d[i + 1]]++; H[2][d[i + 2]]++; }
  const pct = (h, f) => { let s = 0; for (let v = 0; v < 256; v++) { s += h[v]; if (s >= n * f) return v; } return 255; };
  const lo = H.map((h) => pct(h, 0.02)), hi = H.map((h) => Math.max(120, pct(h, 0.997)));
  const L = [0, 1, 2].map((c) => Uint8ClampedArray.from({ length: 256 }, (_, v) => ((v - lo[c]) * 250) / Math.max(60, hi[c] - lo[c])));
  for (let i = 0; i < N; i += 4) { if (!d[i + 3]) { d[i + 3] = 255; continue; } d[i] = L[0][d[i]]; d[i + 1] = L[1][d[i + 1]]; d[i + 2] = L[2][d[i + 2]]; }
  return { lo, hi };
}
// média 5×5 (duas passadas): só para achar as casas, sem o granulado
function suave(fr, r = 2) {
  const W = fr.width, H = fr.height, a = fr.data, t = new Float32Array(W * H * 3), out = new Uint8ClampedArray(W * H * 4), n = 2 * r + 1;
  for (let y = 0; y < H; y++) for (let c = 0; c < 3; c++) { let s = 0; const at = (x) => a[(y * W + Math.max(0, Math.min(W - 1, x))) * 4 + c]; for (let x = -r; x <= r; x++) s += at(x); for (let x = 0; x < W; x++) { t[(y * W + x) * 3 + c] = s / n; s += at(x + r + 1) - at(x - r); } }
  for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let s = 0; const at = (y) => t[(Math.max(0, Math.min(H - 1, y)) * W + x) * 3 + c]; for (let y = -r; y <= r; y++) s += at(y); for (let y = 0; y < H; y++) { out[(y * W + x) * 4 + c] = s / n; s += at(y + r + 1) - at(y - r); } }
  return { data: out, width: W, height: H };
}
// fundo de casa na foto: azul (ou vermelho) bem mais forte que as outras cores, e escuro. Pela proporção, porque a
// luz da sala empurra tudo para o cinza e o balanço de branco empurra o cinza para o azul
const fundoFoto = (B, G, R) => (B >= 16 && B < 125 && B > 1.7 * R + 4 && B > 1.55 * G + 4) || (R >= 24 && R < 110 && R > 2 * G + 6 && R > 2 * B + 6);

if (typeof module !== 'undefined') module.exports = { homografia, endireita, niveis, suave, fundoFoto };
