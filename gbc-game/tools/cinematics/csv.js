"use strict";

function parseCinematicCsv(source) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const input = source.replace(/^\uFEFF/, "");

  for (let index = 0; index < input.length; index++) {
    const character = input[index];
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') {
        field += '"';
        index++;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field === "") {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\r" || character === "\n") {
      if (character === "\r" && input[index + 1] === "\n") index++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error("El CSV termina dentro de un campo entre comillas.");
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }

  const header = rows.shift();
  if (!header || normalizeCsvLabel(header[0]) !== "nivel" ||
      normalizeCsvLabel(header[1]) !== "descripcion fila") {
    throw new Error('El CSV debe empezar con las columnas "Nivel" y "Descripcion fila".');
  }
  const pageColumns = header.slice(2).map((value, index) => ({
    index: index + 2,
    name: value.trim(),
  })).filter((column) => column.name);
  if (!pageColumns.length) throw new Error("El CSV no contiene columnas de páginas.");

  const levels = [];
  const levelsByNumber = new Map();
  let currentLevel = "";
  let unsupportedEffects = 0;
  for (const cells of rows) {
    const levelCell = (cells[0] || "").trim();
    if (levelCell) currentLevel = levelCell;
    const label = normalizeCsvLabel(cells[1] || "");
    if (!label || !cells.some((cell) => cell.trim())) continue;
    if (!currentLevel) throw new Error(`La fila "${label}" no tiene un nivel asociado.`);

    let level = levelsByNumber.get(currentLevel);
    if (!level) {
      const numericLevel = Number(currentLevel);
      const paddedLevel = Number.isInteger(numericLevel)
        ? String(numericLevel).padStart(2, "0")
        : currentLevel;
      const ending = numericLevel === 3 ? "outro" : "intro";
      level = {
        number: currentLevel,
        id: `kathy-${paddedLevel}-${ending}`,
        pages: pageColumns.map(() => ({ image: "", text: { es: "", en: "" } })),
      };
      levelsByNumber.set(currentLevel, level);
      levels.push(level);
    }

    if (label === "efecto") {
      pageColumns.forEach((column, index) => {
        const value = (cells[column.index] || "").trim();
        if (value) {
          const effect = cinematicCsvEffect(value);
          if (effect) level.pages[index].effect = effect;
          else unsupportedEffects++;
        }
      });
      continue;
    }
    if (label !== "imagen" && label !== "texto") continue;
    const values = pageColumns.map((column) => (cells[column.index] || "").trim());
    if (label === "imagen" && values.every((value) => !value)) continue;
    values.forEach((value, index) => {
      if (!value) return;
      if (label === "imagen" && /^fade\s+(in|out)$/i.test(value)) {
        level.pages[index].effect = cinematicCsvEffect(value);
      }
      else if (label === "imagen") level.pages[index].image = value;
      else level.pages[index].text = { es: value, en: value };
    });
  }

  levels.forEach((level) => {
    while (level.pages.length &&
        !level.pages[level.pages.length - 1].image &&
        !level.pages[level.pages.length - 1].text.es) level.pages.pop();
  });
  return { levels, unsupportedEffects };
}

function normalizeCsvLabel(value) {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function cinematicCsvEffect(value) {
  const effect = normalizeCsvLabel(value);
  if (effect === "fade in") return "fade-in";
  if (effect === "fade out") return "fade-out";
  return "";
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { parseCinematicCsv };
}
