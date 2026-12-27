const brush = '"Ma Shan Zheng", serif';
const ivory = '#fff4d8';
const cinnabar = '#a62b1a';

// The two-character die is vertical. Larger seals read down the right column first.
export function seal(canvas, text, red, size) {
  const glyphs = [...text];
  const width = glyphs.length === 2 ? Math.round(size * .59) : size;
  canvas.width = width;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const unit = size / 100;
  ctx.fillStyle = red ? '#f9e3b7' : cinnabar;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, size, 5 * unit);
  ctx.fill();
  ctx.strokeStyle = red ? cinnabar : '#f8ce99';
  ctx.lineWidth = (red ? 4 : 2) * unit;
  ctx.strokeRect(5 * unit, 5 * unit, width - 10 * unit, size - 10 * unit);
  ctx.fillStyle = red ? cinnabar : ivory;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const n = glyphs.length;
  glyphs.forEach((glyph, i) => {
    const tall = n === 3 && i === 0;
    const x = n < 3 ? .5 : i < n - 2 ? .70 : .30;
    const y = tall || n === 1 ? .5 : (i + n) % 2 ? .695 : .305;
    ctx.save();
    ctx.translate(width * x, size * y);
    if (tall) ctx.scale(1, 1.75);
    ctx.font = (n === 1 ? .79 : .397) * size + 'px ' + brush;
    ctx.fillText(glyph, 0, 0);
    ctx.restore();
  });
}

// Upload only the inscription area, avoiding a second full-size 4K canvas.
export function inscription(width, height, text, red) {
  const size = Math.round(Math.min(height * .082, width * .104));
  const mark = document.createElement('canvas');
  mark.width = Math.ceil(size * 1.72);
  mark.height = Math.ceil(size * 3.18);
  const ctx = mark.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = '#061921dd';
  ctx.shadowBlur = size * .055;
  ctx.shadowOffsetY = size * .014;
  ctx.fillStyle = ivory;
  ctx.font = size + 'px ' + brush;
  ctx.fillText('云', 1.03 * size, .66 * size);
  ctx.fillText('阙', 1.03 * size, 1.72 * size);
  ctx.font = .195 * size + 'px "Songti SC", "SimSun", serif';
  // Draw upper-right punctuation explicitly, independent of vertical font alternates.
  for (const [i, glyph] of [...'一川风起，万壑流金。'].entries()) {
    const y = .34 + .248 * i;
    if (glyph === '，' || glyph === '。') {
      ctx.save();
      ctx.translate(.319 * size, (y - .055) * size);
      ctx.scale(size, size);
      ctx.beginPath();
      if (glyph === '，') {
        ctx.moveTo(-.012, .038);
        ctx.bezierCurveTo(.029, .015, .023, -.026, -.002, -.021);
        ctx.bezierCurveTo(-.026, -.017, -.023, .009, .001, .011);
        ctx.quadraticCurveTo(.001, .022, -.016, .033);
        ctx.fill();
      } else {
        ctx.arc(0, 0, .023, 0, Math.PI * 2);
        ctx.lineWidth = .011;
        ctx.strokeStyle = ivory;
        ctx.stroke();
      }
      ctx.restore();
    } else ctx.fillText(glyph, .265 * size, y * size);
  }
  const die = document.createElement('canvas');
  seal(die, text, red, Math.round(.58 * size));
  ctx.drawImage(die, Math.round(size * 1.03 - die.width / 2), Math.round(2.37 * size));
  return mark;
}
