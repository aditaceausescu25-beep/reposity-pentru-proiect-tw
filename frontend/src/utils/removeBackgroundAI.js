// Decupare AI a obiectului din fundal, 100% local în browser (lazy-loaded).
// Păstrează canalul alpha PNG transparent și face auto-crop strâns pe obiect
// astfel încât motorul 3D (imageMatcher.js) să extragă silueta exactă 1:1.

const MAX_DATA_URL_LEN = 400000;

function blobToCroppedTransparentPng(blob) {
  return new Promise((resolve, reject) => {
    const objUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error("Nu am putut procesa imaginea decupată."));
    };
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      try {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        if (!iw || !ih) {
          reject(new Error("Imagine invalidă"));
          return;
        }

        // 1. Găsim bounding-box-ul pixelilor vizibili (alpha > 20) pentru auto-crop strâns
        const scanCanvas = document.createElement("canvas");
        scanCanvas.width = iw;
        scanCanvas.height = ih;
        const sCtx = scanCanvas.getContext("2d", { willReadFrequently: true });
        if (!sCtx) {
          reject(new Error("Context 2D indisponibil."));
          return;
        }
        sCtx.drawImage(img, 0, 0, iw, ih);
        const { data } = sCtx.getImageData(0, 0, iw, ih);

        let minX = iw;
        let minY = ih;
        let maxX = 0;
        let maxY = 0;
        let visible = 0;

        for (let y = 0; y < ih; y++) {
          for (let x = 0; x < iw; x++) {
            if (data[(y * iw + x) * 4 + 3] > 24) {
              if (x < minX) minX = x;
              if (y < minY) minY = y;
              if (x > maxX) maxX = x;
              if (y > maxY) maxY = y;
              visible++;
            }
          }
        }

        if (visible < 16 || maxX <= minX || maxY <= minY) {
          reject(new Error("Nu am detectat un obiect clar de decupat în această imagine."));
          return;
        }

        const cropW = maxX - minX + 1;
        const cropH = maxY - minY + 1;
        const squareSide = Math.ceil(Math.max(cropW, cropH) * 1.14);

        // 2. Încadrăm obiectul centrat într-un pătrat transparent, încercând dimensiuni descrescătoare
        // ca PNG-ul transparent final să încapă sigur în baza de date.
        for (const outSize of [420, 340, 260, 200]) {
          const outCanvas = document.createElement("canvas");
          outCanvas.width = outSize;
          outCanvas.height = outSize;
          const oCtx = outCanvas.getContext("2d");
          if (!oCtx) continue;

          oCtx.clearRect(0, 0, outSize, outSize);
          const scale = outSize / squareSide;
          const dw = cropW * scale;
          const dh = cropH * scale;
          const dx = (outSize - dw) * 0.5;
          const dy = (outSize - dh) * 0.5;
          oCtx.drawImage(img, minX, minY, cropW, cropH, dx, dy, dw, dh);

          const pngDataUrl = outCanvas.toDataURL("image/png");
          if (pngDataUrl.length <= MAX_DATA_URL_LEN) {
            resolve(pngDataUrl);
            return;
          }
        }

        reject(new Error("Imaginea decupată depășește limita de stocare."));
      } catch (err) {
        reject(err);
      }
    };
    img.src = objUrl;
  });
}

export async function decupeazaObiectCuAI(imagineUrl, onProgress) {
  const sursa = String(imagineUrl ?? "").trim();
  if (!sursa) {
    throw new Error("Adaugă mai întâi un link sau încarcă o poză.");
  }

  onProgress?.("Se încarcă modelul AI…");
  const { removeBackground } = await import("@imgly/background-removal");

  const blob = await removeBackground(sursa, {
    model: "isnet_quint8",
    output: { format: "image/png" },
    progress: (key, current, total) => {
      if (!onProgress) return;
      if (total > 0) {
        const pct = Math.min(99, Math.round((current / total) * 100));
        onProgress(
          key.includes("fetch")
            ? `Se descarcă AI (${pct}%)…`
            : `Se decupează (${pct}%)…`
        );
      } else {
        onProgress("Se decupează obiectul…");
      }
    },
  });

  onProgress?.("Se finisează conturul…");
  return blobToCroppedTransparentPng(blob);
}
