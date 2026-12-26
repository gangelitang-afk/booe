// Upload only the inscription area, avoiding a second full-size 4K canvas.
export function inscription(width, height) {
  const size = Math.round(Math.min(height * .082, width * .104));
  const mark = document.createElement('canvas');
  mark.width = Math.ceil(size * 1.72);
  mark.height = Math.ceil(size * 3.18);
  const ctx = mark.getContext('2d');
  ctx.scale(size, size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#061921cc';
  ctx.shadowBlur = size * .066;
  ctx.shadowOffsetY = size * .017;
  ctx.fillStyle = '#fff4d8';
  function column(text, x, y, step, em, family) {
    ctx.font = em * 100 + 'px ' + family;
    ctx.save();
    ctx.scale(.01, .01);
    for (const [i, glyph] of [...text].entries())
      ctx.fillText(glyph, x * 100, (y + step * i) * 100);
    ctx.restore();
  }
  column('云阙', 1.03, .66, 1.06, 1, '"Ma Shan Zheng", serif');
  column('一川风起', .265, .34, .254, .195, '"Songti SC", serif');
  column('万壑流金', .265, 1.54, .254, .195, '"Songti SC", serif');
  ctx.fillStyle = '#a6301a';
  ctx.fillRect(.876, 2.37, .308, .566);
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = .011;
  ctx.strokeStyle = '#f8ce99';
  ctx.strokeRect(.901, 2.397, .258, .512);
  ctx.fillStyle = '#fff4d8';
  column('止一', 1.03, 2.55, .214, .209, '"Ma Shan Zheng", serif');
  return mark;
}
