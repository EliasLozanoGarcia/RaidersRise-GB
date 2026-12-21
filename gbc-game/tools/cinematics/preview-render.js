"use strict";

const PREVIEW_FONT_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,ñ";
const PREVIEW_EXTRA_FONT_CHARS = "/©";
const PREVIEW_EXTRA_GLYPHS = [
  ["0000010", "0000100", "0000100", "0001000", "0010000", "0010000", "0100000"],
  ["0111110", "1000001", "1011101", "1010001", "1011101", "1000001", "0111110"],
];
const PREVIEW_TEXT_TILES = 94;
const PREVIEW_SPACE_WIDTH = 3;
const PREVIEW_BUTTON_TILES = { a: 169, b: 175 };
const PREVIEW_BUTTON_DIMS = { a: [2, 3], b: [2, 3] };
const previewGlyphs = new Map();
let previewFont = null;
let previewTextBuffer = null;
let previewTextBufferCtx = null;

function initCinematicPreviewFont(fontImage) {
  const source = document.createElement("canvas");
  source.width = fontImage.width;
  source.height = fontImage.height + 8;
  const sourceCtx = source.getContext("2d");
  sourceCtx.drawImage(fontImage, 0, 0);
  sourceCtx.fillStyle = "#fff";
  PREVIEW_EXTRA_GLYPHS.forEach((glyph, index) => glyph.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === "1") sourceCtx.fillRect(index * 8 + x, fontImage.height + y, 1, 1);
    }
  }));
  const pixels = sourceCtx.getImageData(0, 0, source.width, source.height).data;
  const tinted = document.createElement("canvas");
  tinted.width = source.width;
  tinted.height = source.height;
  const tintedCtx = tinted.getContext("2d");
  tintedCtx.drawImage(source, 0, 0);
  tintedCtx.globalCompositeOperation = "source-in";
  tintedCtx.fillStyle = "#7a953a";
  tintedCtx.fillRect(0, 0, tinted.width, tinted.height);

  previewGlyphs.clear();
  const characters = PREVIEW_FONT_CHARS + PREVIEW_EXTRA_FONT_CHARS;
  for (let index = 0; index < characters.length; index++) {
    const extraIndex = index - PREVIEW_FONT_CHARS.length;
    const x = index < PREVIEW_FONT_CHARS.length ? (index % 8) * 8 : extraIndex * 8;
    const y = index < PREVIEW_FONT_CHARS.length ? (index >> 3) * 8 : fontImage.height;
    let left = 8, right = -1;
    for (let glyphX = 0; glyphX < 8; glyphX++) for (let glyphY = 0; glyphY < 8; glyphY++) {
      if (pixels[((y + glyphY) * source.width + x + glyphX) * 4 + 3]) {
        left = Math.min(left, glyphX);
        right = Math.max(right, glyphX);
      }
    }
    previewGlyphs.set(characters[index], right < 0
      ? { x, y, width: 0 }
      : { x: x + left, y, width: right - left + 1 });
  }

  previewFont = tinted;
  previewTextBuffer = document.createElement("canvas");
  previewTextBuffer.width = PREVIEW_TEXT_TILES * 8;
  previewTextBuffer.height = 8;
  previewTextBufferCtx = previewTextBuffer.getContext("2d");
}

function textNorm(text) {
  return String(text).normalize("NFD").replace(/n\u0303/gi, "ñ").replace(/[\u0300-\u036f]/g, "");
}

function textWidth(text) {
  let width = 0;
  for (const character of textNorm(text)) {
    const glyph = previewGlyphs.get(character);
    width += glyph ? glyph.width + 1 : PREVIEW_SPACE_WIDTH + 1;
  }
  return Math.max(0, width - 1);
}

function wrapText(text, maxWidth) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && textWidth(candidate) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawText(ctx, text, x, y) {
  if (!previewFont || !previewTextBufferCtx) return;
  const source = textNorm(text);
  const width = textWidth(source);
  if (!width) return;
  previewTextBufferCtx.clearRect(0, 0, previewTextBuffer.width, 8);
  let pen = 0;
  for (const character of source) {
    const glyph = previewGlyphs.get(character);
    if (glyph && glyph.width) {
      previewTextBufferCtx.drawImage(previewFont, glyph.x, glyph.y, glyph.width, 8, pen, 0, glyph.width, 8);
    }
    pen += glyph ? glyph.width + 1 : PREVIEW_SPACE_WIDTH + 1;
    if (pen >= previewTextBuffer.width) break;
  }
  const tileCount = Math.min(PREVIEW_TEXT_TILES, Math.ceil(width / 8));
  for (let tile = 0; tile < tileCount; tile++) {
    ctx.drawImage(previewTextBuffer, tile * 8, 0, 8, 8, x + tile * 8, y, 8, 8);
  }
}

function drawShopFont8(ctx, text, x, y, color = "#7a953a") {
  if (!previewFont || !previewTextBufferCtx) return;
  const source = textNorm(text);
  const width = textWidth(source);
  if (!width) return;
  const tileCount = Math.ceil(width / 8);
  previewTextBufferCtx.clearRect(0, 0, tileCount * 8, 8);
  let pen = 0;
  for (const character of source) {
    const glyph = previewGlyphs.get(character);
    if (glyph && glyph.width) {
      previewTextBufferCtx.drawImage(previewFont, glyph.x, glyph.y, glyph.width, 8, pen, 0, glyph.width, 8);
    }
    pen += glyph ? glyph.width + 1 : PREVIEW_SPACE_WIDTH + 1;
  }
  previewTextBufferCtx.globalCompositeOperation = "source-in";
  previewTextBufferCtx.fillStyle = color;
  previewTextBufferCtx.fillRect(0, 0, tileCount * 8, 8);
  previewTextBufferCtx.globalCompositeOperation = "source-over";
  ctx.drawImage(previewTextBuffer, 0, 0, tileCount * 8, 8, x, y, tileCount * 8, 8);
}

function drawShopButtonIcon(ctx, button, x, y) {
  const base = PREVIEW_BUTTON_TILES[button];
  const dimensions = PREVIEW_BUTTON_DIMS[button];
  if (base === undefined || !assets.shopTileset) return;
  const [columns, rows] = dimensions;
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const tile = base + row * columns + column;
    ctx.drawImage(
      assets.shopTileset,
      (tile % 32) * 8, (tile >> 5) * 8, 8, 8,
      x + column * 8, y + row * 8, 8, 8,
    );
  }
}
