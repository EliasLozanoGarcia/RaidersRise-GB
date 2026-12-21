"use strict";

(function setupUpgradeCsvControls() {
  const exportButton = document.getElementById("upgrade-csv-export");
  const importInput = document.getElementById("upgrade-csv-import");
  const status = document.getElementById("upgrade-csv-status");
  if (!exportButton || !importInput || !status) return;

  exportButton.addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([serializeUpgradeCsv()], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "upgrades.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = `Exportadas ${UPGRADES.length} mejoras.`;
  });

  importInput.addEventListener("change", async () => {
    const file = importInput.files && importInput.files[0];
    if (!file) return;
    try {
      const upgrades = parseUpgradeCsv(await file.text());
      UPGRADES = upgrades;
      status.textContent = `Importadas ${upgrades.length} mejoras para esta sesión. Descarga el CSV para guardarlas en el proyecto.`;
    } catch (error) {
      status.textContent = `No se importó el CSV: ${error.message}`;
    } finally {
      importInput.value = "";
    }
  });
})();
