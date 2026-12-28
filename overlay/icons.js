function cellsOf(W, H) {
  const fit = (b) => [W / b, H / b].reduce((e, v) => e + Math.abs(v - Math.max(1, Math.round(v))), 0);
  const b = fit(78) <= fit(105) ? 78 : 105;
  return { w: Math.max(1, Math.round(W / b)), h: Math.max(1, Math.round(H / b)) };
}
module.exports = { cellsOf };
