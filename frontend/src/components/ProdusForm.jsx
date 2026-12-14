import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  EASE_EXPO,
  ETICHETE,
  ETICHETE_LABEL,
  calculeazaImpactEco,
} from "../constants.js";
import { IconLeaf, IconMapPin, IconSparkles } from "./Icons.jsx";
import { decupeazaObiectCuAI } from "../utils/removeBackgroundAI.js";
import styles from "./ProdusForm.module.css";

const TITLU_MAX = 100;
const MAX_UPLOAD_DIM = 1100;
const MAX_IMAGINI = 4;
const MAX_DATA_URL_LEN = 435000;

function creeazaCanvasScalat(srcCanvas, maxDim, fillBg = null) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const scale = Math.min(1, maxDim / Math.max(w, h, 1));
  const dw = Math.max(1, Math.round(w * scale));
  const dh = Math.max(1, Math.round(h * scale));
  const out = document.createElement("canvas");
  out.width = dw;
  out.height = dh;
  const octx = out.getContext("2d");
  if (!octx) return srcCanvas;
  if (fillBg) {
    octx.fillStyle = fillBg;
    octx.fillRect(0, 0, dw, dh);
  }
  octx.drawImage(srcCanvas, 0, 0, dw, dh);
  return out;
}

function comprimaJpegInLimita(canvas, hadAlpha) {
  const bg = hadAlpha ? "#ffffff" : null;
  const baseCanvas = hadAlpha
    ? creeazaCanvasScalat(canvas, Math.max(canvas.width, canvas.height), bg)
    : canvas;
  const etape = [
    { maxDim: Math.max(baseCanvas.width, baseCanvas.height), qualities: [0.82, 0.68, 0.54] },
    { maxDim: 820, qualities: [0.76, 0.62, 0.5] },
    { maxDim: 640, qualities: [0.7, 0.56, 0.44] },
    { maxDim: 480, qualities: [0.52, 0.4] },
  ];

  let dataUrl = "";
  for (const etapa of etape) {
    const targetCanvas =
      Math.max(baseCanvas.width, baseCanvas.height) > etapa.maxDim
        ? creeazaCanvasScalat(baseCanvas, etapa.maxDim, bg)
        : baseCanvas;
    for (const quality of etapa.qualities) {
      dataUrl = targetCanvas.toDataURL("image/jpeg", quality);
      if (dataUrl.length <= MAX_DATA_URL_LEN) {
        return dataUrl;
      }
    }
  }
  return dataUrl;
}

function areTransparentaCanvas(ctx, w, h) {
  try {
    const data = ctx.getImageData(0, 0, w, h).data;
    const step = Math.max(4, Math.floor((w * h) / 2500)) * 4;
    for (let i = 3; i < data.length; i += step) {
      if (data[i] < 250) return true;
    }
  } catch {
    return false;
  }
  return false;
}

function comprimaImagineFisier(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Te rugăm să alegi un fișier imagine (PNG, JPG sau WebP)."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Imaginea nu a putut fi citită."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Fișierul ales nu este o imagine validă."));
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const scale = Math.min(1, MAX_UPLOAD_DIM / Math.max(w, h, 1));
        const dw = Math.max(1, Math.round(w * scale));
        const dh = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement("canvas");
        canvas.width = dw;
        canvas.height = dh;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Nu am putut procesa imaginea."));
          return;
        }
        ctx.drawImage(img, 0, 0, dw, dh);
        const poateFiTransparent =
          file.type === "image/png" || file.type === "image/webp";
        const areAlpha = poateFiTransparent && areTransparentaCanvas(ctx, dw, dh);

        let dataUrl;
        if (areAlpha) {
          dataUrl = canvas.toDataURL("image/png");
          if (dataUrl.length > MAX_DATA_URL_LEN) {
            const pngSteps = [680, 520];
            for (const maxDim of pngSteps) {
              if (Math.max(dw, dh) > maxDim) {
                const sc = creeazaCanvasScalat(canvas, maxDim);
                dataUrl = sc.toDataURL("image/png");
                if (dataUrl.length <= MAX_DATA_URL_LEN) break;
              }
            }
          }
          if (dataUrl.length > MAX_DATA_URL_LEN) {
            dataUrl = comprimaJpegInLimita(canvas, true);
          }
        } else {
          dataUrl = comprimaJpegInLimita(canvas, false);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function initImagini(initial) {
  const lista = [];
  const principala =
    typeof initial?.imagine === "string" ? initial.imagine.trim() : "";
  if (principala) lista.push(principala);
  if (Array.isArray(initial?.imagini)) {
    for (const raw of initial.imagini) {
      const curat = typeof raw === "string" ? raw.trim() : "";
      if (curat && !lista.includes(curat) && lista.length < MAX_IMAGINI) {
        lista.push(curat);
      }
    }
  }
  return lista;
}

const GOL = {
  titlu: "",
  eticheta: "Vanzare",
  categorie_id: null,
  gata: false,
  pretNumeric: "",
  zona: "",
  descriere: "",
  motivVanzare: "",
  imagine: "",
  imagini: [],
};

// Folosit atât la adăugare (catalog), cât și la editare (pagina de detaliu).
export default function ProdusForm({
  categorii = [],
  initial = GOL,
  onSubmit,
  onAdd,
  submitLabel = "Publică",
  resetDupaSalvare = true,
  arataStatus = false,
}) {
  const [titlu, setTitlu] = useState(initial.titlu ?? "");
  const [eticheta, setEticheta] = useState(initial.eticheta ?? "Vanzare");
  const [categorieId, setCategorieId] = useState(initial.categorie_id ?? null);
  const [gata, setGata] = useState(Boolean(initial.gata));
  const [pretInput, setPretInput] = useState(
    initial.pretNumeric !== undefined && initial.pretNumeric !== ""
      ? String(initial.pretNumeric)
      : ""
  );
  const [arataExtra, setArataExtra] = useState(false);
  const [zona, setZona] = useState(initial.zona ?? "");
  const [descriere, setDescriere] = useState(initial.descriere ?? "");
  const [motivVanzare, setMotivVanzare] = useState(initial.motivVanzare ?? "");
  const [imagini, setImagini] = useState(() => initImagini(initial));
  const imaginePrincipala = imagini[0] ?? "";
  const [antiRisipaActiv, setAntiRisipaActiv] = useState(
    Boolean(initial?.pretDinamic?.activ)
  );
  const [intervalZile, setIntervalZile] = useState(
    Number(initial?.pretDinamic?.intervalZile) || 7
  );
  const [procentScadere, setProcentScadere] = useState(
    Number(initial?.pretDinamic?.procentScadere) || 10
  );
  const [devineDonatie, setDevineDonatie] = useState(
    Boolean(initial?.pretDinamic?.devineDonatie)
  );
  const [eroare, setEroare] = useState("");
  const [trimite, setTrimite] = useState(false);
  const [publicatRecent, setPublicatRecent] = useState(false);
  const [decupeazaAI, setDecupeazaAI] = useState(false);
  const [statusAI, setStatusAI] = useState("");
  const [decupatRecent, setDecupatRecent] = useState(false);
  const publicatTimerRef = useRef(null);
  const aiRunRef = useRef(0);

  useEffect(() => {
    return () => {
      aiRunRef.current += 1;
      if (publicatTimerRef.current) {
        clearTimeout(publicatTimerRef.current);
        publicatTimerRef.current = null;
      }
    };
  }, []);

  async function handleFileUpload(e) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    const existente = imagini.filter((u) => typeof u === "string" && u.trim());
    const locuriLibere = MAX_IMAGINI - existente.length;
    if (locuriLibere <= 0) {
      setEroare(`Poți adăuga cel mult ${MAX_IMAGINI} fotografii per anunț.`);
      return;
    }

    const deProcesat = files.slice(0, locuriLibere);
    try {
      const procesate = await Promise.all(
        deProcesat.map((file) => comprimaImagineFisier(file))
      );
      setImagini((prev) => {
        const baza = prev.filter((u) => typeof u === "string" && u.trim());
        const next = [...baza];
        for (const url of procesate) {
          if (url && !next.includes(url) && next.length < MAX_IMAGINI) {
            next.push(url);
          }
        }
        return next;
      });
      setDecupatRecent(false);
      setEroare(
        files.length > locuriLibere
          ? `Au fost adăugate primele ${locuriLibere} fotografii (maximum ${MAX_IMAGINI}).`
          : ""
      );
    } catch (err) {
      setEroare(err.message);
    }
  }

  function handleImagineUrlChange(val) {
    if (decupeazaAI) return;
    setDecupatRecent(false);
    const trimmed = val.trim();
    setImagini((prev) => {
      if (prev.length === 0) {
        return val ? [val] : [];
      }
      if (!prev[0].startsWith("data:")) {
        if (!val) return prev.slice(1);
        const rest = prev.slice(1).filter((u) => u.trim() !== trimmed);
        return [val, ...rest];
      }
      if (!val) return prev;
      if (prev.length >= MAX_IMAGINI) return prev;
      if (trimmed && prev.some((u) => u.trim() === trimmed)) return prev;
      return [val, ...prev];
    });
  }

  function handleSetMainImage(idx) {
    if (decupeazaAI || idx <= 0) return;
    setImagini((prev) => {
      if (idx >= prev.length) return prev;
      return [prev[idx], ...prev.filter((_, i) => i !== idx)];
    });
    setDecupatRecent(false);
  }

  function handleRemoveImage(idx) {
    if (decupeazaAI) return;
    setImagini((prev) => prev.filter((_, i) => i !== idx));
    if (idx === 0) setDecupatRecent(false);
  }

  async function handleRemoveBgAI() {
    const sursa = imaginePrincipala;
    if (!sursa.trim() || decupeazaAI) return;
    const runId = aiRunRef.current + 1;
    aiRunRef.current = runId;
    setEroare("");
    setDecupeazaAI(true);
    setDecupatRecent(false);
    setStatusAI("Se pornește AI…");
    try {
      const pngDecupat = await decupeazaObiectCuAI(sursa, (msg) => {
        if (aiRunRef.current === runId) {
          setStatusAI(msg);
        }
      });
      if (aiRunRef.current !== runId) return;
      setImagini((prev) => {
        const idx = prev.indexOf(sursa);
        if (idx === -1) return prev;
        const next = [...prev];
        next[idx] = pngDecupat;
        return next;
      });
      setDecupatRecent(true);
    } catch (err) {
      if (aiRunRef.current !== runId) return;
      setEroare(
        err?.message ||
          "Decuparea AI a eșuat. Încearcă să încarci poza din calculator."
      );
    } finally {
      if (aiRunRef.current === runId) {
        setDecupeazaAI(false);
        setStatusAI("");
      }
    }
  }

  const submitHandler = onSubmit ?? onAdd;

  function valideaza() {
    const t = titlu.trim();
    if (t === "") return "Titlul este obligatoriu.";
    if (t.length > TITLU_MAX) return `Titlul are maximum ${TITLU_MAX} de caractere.`;
    if (eticheta === "Vanzare" && pretInput.trim() !== "") {
      const pretVal = Number(pretInput);
      if (Number.isNaN(pretVal) || pretVal < 0) {
        return "Prețul trebuie să fie un număr pozitiv (cel puțin 0 RON).";
      }
    }
    if (
      eticheta === "Vanzare" &&
      antiRisipaActiv &&
      (!pretInput.trim() || Number(pretInput) <= 0)
    ) {
      return "Pentru Preț Dinamic Anti-Risipă, introdu un preț mai mare de 0 RON.";
    }
    return "";
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const mesaj = valideaza();

    if (mesaj) {
      setEroare(mesaj);
      return;
    }

    setEroare("");
    setTrimite(true);

    const numarPret =
      eticheta === "Vanzare" && pretInput.trim() !== ""
        ? Math.max(0, Number(pretInput) || 0)
        : 0;

    const textPret =
      eticheta === "Donatie"
        ? "Gratuit"
        : eticheta === "Schimb"
          ? "Schimb"
          : numarPret > 0
            ? `${numarPret} RON`
            : "0 RON";

    const imaginiList = Array.from(
      new Set(
        imagini
          .map((u) => (typeof u === "string" ? u.trim() : ""))
          .filter(Boolean)
      )
    ).slice(0, MAX_IMAGINI);

    const pastreazaStartLa =
      Boolean(initial?.pretDinamic?.activ) &&
      Boolean(initial?.pretDinamic?.startLa) &&
      Number(initial?.pretDinamic?.pretInitial) === numarPret;

    const payload = {
      titlu: titlu.trim(),
      eticheta,
      categorie_id: categorieId,
      gata,
      pret: textPret,
      pretNumeric: numarPret,
      descriere:
        descriere.trim() ||
        "Anunț publicat recent de un membru al comunității.",
      motivVanzare: motivVanzare.trim() || "-",
      zona: zona.trim() || "București",
      imagine: imaginiList[0] || null,
      imagini: imaginiList,
      pretDinamic:
        antiRisipaActiv && eticheta === "Vanzare"
          ? {
              activ: true,
              intervalZile: Number(intervalZile) || 7,
              procentScadere: Number(procentScadere) || 10,
              devineDonatie: Boolean(devineDonatie),
              pretInitial: numarPret,
              startLa: pastreazaStartLa
                ? initial.pretDinamic.startLa
                : new Date().toISOString(),
            }
          : null,
      ...(resetDupaSalvare ? { oferte: [] } : {}),
    };

    try {
      await submitHandler(payload);
      if (resetDupaSalvare) {
        aiRunRef.current += 1;
        setDecupeazaAI(false);
        setStatusAI("");
        setTitlu(GOL.titlu);
        setEticheta(GOL.eticheta);
        setCategorieId(GOL.categorie_id);
        setGata(GOL.gata);
        setPretInput("");
        setZona("");
        setDescriere("");
        setMotivVanzare("");
        setImagini([]);
        setAntiRisipaActiv(false);
        setIntervalZile(7);
        setProcentScadere(10);
        setDevineDonatie(false);
        setDecupatRecent(false);
        setArataExtra(false);
        setPublicatRecent(true);
        if (publicatTimerRef.current) clearTimeout(publicatTimerRef.current);
        publicatTimerRef.current = setTimeout(() => {
          setPublicatRecent(false);
          publicatTimerRef.current = null;
        }, 2200);
      }
    } catch (err) {
      setEroare(err.message);
    } finally {
      setTrimite(false);
    }
  }

  const categorieSelectataNume =
    categorii.find((c) => Number(c.id) === Number(categorieId))?.nume ?? "";

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate data-testid="form">
      <div className={styles.fields}>
        <input
          type="text"
          className={styles.input}
          value={titlu}
          onChange={(e) => setTitlu(e.target.value)}
          placeholder="Scrie titlul produsului pe care vrei să îl publici..."
          aria-label="Titlu"
          maxLength={TITLU_MAX}
          aria-invalid={Boolean(eroare)}
          data-testid="form-title"
        />

        <select
          className={styles.select}
          value={eticheta}
          onChange={(e) => setEticheta(e.target.value)}
          aria-label="Etichetă"
          data-testid="form-eticheta"
        >
          {ETICHETE.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>

        <select
          className={styles.select}
          value={categorieId ?? ""}
          onChange={(e) =>
            setCategorieId(e.target.value === "" ? null : Number(e.target.value))
          }
          aria-label="Categorie"
          data-testid="form-categorie_id"
        >
          <option value="">Fără categorie</option>
          {categorii.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nume}
            </option>
          ))}
        </select>

        {eticheta === "Vanzare" && (
          <input
            type="number"
            min="0"
            className={styles.priceInput}
            value={pretInput}
            onChange={(e) => setPretInput(e.target.value)}
            placeholder="Preț (RON)"
            aria-label="Preț în RON"
          />
        )}

        <button
          type="button"
          className={styles.extraToggle}
          onClick={() => setArataExtra((prev) => !prev)}
          aria-expanded={arataExtra}
        >
          {arataExtra ? "− Ascunde detalii" : "+ Detalii"}
        </button>

        <button
          type="submit"
          className={`btn ${styles.submitBtn} ${trimite ? styles.submitLoading : ""} ${
            publicatRecent ? styles.submitSuccess : ""
          }`}
          disabled={trimite}
          data-testid="form-submit"
        >
          {trimite
            ? "Se salvează..."
            : publicatRecent
              ? "✓ Publicat!"
              : submitLabel}
        </button>
      </div>

      {arataStatus && (
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={gata}
            onChange={(e) => setGata(e.target.checked)}
            data-testid="form-gata"
          />
          <span>Finalizat (indisponibil)</span>
        </label>
      )}

      {eticheta === "Vanzare" && (
        <div className={styles.antiWasteBox}>
          <label className={styles.antiWasteToggle}>
            <input
              type="checkbox"
              checked={antiRisipaActiv}
              onChange={(e) => setAntiRisipaActiv(e.target.checked)}
              className={styles.antiWasteCheck}
            />
            <span className={styles.antiWasteText}>
              <strong>Preț Dinamic Anti-Risipă</strong>
              <span>
                Scade treptat prețul dacă nu se vinde, ca să nu ajungă la gunoi
              </span>
            </span>
          </label>

          <AnimatePresence initial={false}>
            {antiRisipaActiv && (
              <motion.div
                className={styles.antiWastePanel}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: EASE_EXPO }}
              >
                <div className={styles.antiWasteControls}>
                  <label className={styles.antiWasteField}>
                    <span>Interval scădere</span>
                    <select
                      className={styles.antiWasteSelect}
                      value={intervalZile}
                      onChange={(e) => setIntervalZile(Number(e.target.value))}
                      aria-label="Interval scădere preț dinamic"
                    >
                      <option value={3}>La fiecare 3 zile</option>
                      <option value={7}>La fiecare 7 zile</option>
                      <option value={14}>La fiecare 14 zile</option>
                    </select>
                  </label>

                  <label className={styles.antiWasteField}>
                    <span>Procent scădere</span>
                    <select
                      className={styles.antiWasteSelect}
                      value={procentScadere}
                      onChange={(e) => setProcentScadere(Number(e.target.value))}
                      aria-label="Procent scădere preț dinamic"
                    >
                      <option value={10}>−10%</option>
                      <option value={15}>−15%</option>
                      <option value={20}>−20%</option>
                      <option value={25}>−25%</option>
                    </select>
                  </label>

                  <label className={styles.antiWasteDonate}>
                    <input
                      type="checkbox"
                      checked={devineDonatie}
                      onChange={(e) => setDevineDonatie(e.target.checked)}
                    />
                    <span>Trece automat în Donație (Gratuit) după 3 scăderi</span>
                  </label>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      <AnimatePresence initial={false}>
        {arataExtra && (
          <motion.div
            className={styles.extraPanel}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.28, ease: EASE_EXPO }}
          >
            <div className={styles.extraLayout}>
              <div className={styles.extraGrid}>
                <input
                  type="text"
                  className={styles.extraInput}
                  value={zona}
                  onChange={(e) => setZona(e.target.value)}
                  placeholder="Zonă / Oraș (ex: Cluj-Napoca)"
                  aria-label="Zonă"
                />
                <input
                  type="text"
                  className={styles.extraInput}
                  value={motivVanzare}
                  onChange={(e) => setMotivVanzare(e.target.value)}
                  placeholder="Motiv (ex: Nu îl mai folosesc)"
                  aria-label="Motiv vânzare"
                />
                <div className={styles.imageFieldWrap}>
                  <div className={styles.imageInputGroup}>
                    <input
                      type="text"
                      className={styles.extraInput}
                      value={
                        imaginePrincipala.startsWith("data:")
                          ? ""
                          : imaginePrincipala
                      }
                      onChange={(e) => handleImagineUrlChange(e.target.value)}
                      disabled={
                        decupeazaAI ||
                        (imaginePrincipala.startsWith("data:") &&
                          imagini.length >= MAX_IMAGINI)
                      }
                      placeholder={
                        imaginePrincipala.startsWith("data:")
                          ? imagini.length >= MAX_IMAGINI
                            ? `${MAX_IMAGINI}/${MAX_IMAGINI} poze încărcate din calculator ✓`
                            : imagini.length > 1
                              ? `${imagini.length} poze încărcate din calculator ✓`
                              : "Poză încărcată din calculator ✓"
                          : "Link imagine sau încarcă din PC (max. 4)..."
                      }
                      aria-label="URL imagine"
                    />
                    <label
                      className={
                        imagini.length >= MAX_IMAGINI || decupeazaAI
                          ? `${styles.uploadBtn} ${styles.uploadBtnDisabled}`
                          : styles.uploadBtn
                      }
                    >
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={imagini.length >= MAX_IMAGINI || decupeazaAI}
                        onChange={handleFileUpload}
                        className={styles.hiddenFileInput}
                      />
                      <span>
                        {imagini.length >= MAX_IMAGINI
                          ? `${MAX_IMAGINI}/${MAX_IMAGINI} poze`
                          : imagini.length > 0
                            ? "+ Poze"
                            : "Încarcă poze"}
                      </span>
                    </label>
                    {imaginePrincipala.trim() && (
                      <button
                        type="button"
                        className={
                          decupatRecent
                            ? `${styles.aiCutoutBtn} ${styles.aiCutoutDone}`
                            : styles.aiCutoutBtn
                        }
                        onClick={handleRemoveBgAI}
                        disabled={decupeazaAI}
                        title="Elimină fundalul cu AI pentru formă 3D exactă"
                      >
                        <IconSparkles size={13} />
                        <span>
                          {decupeazaAI
                            ? statusAI || "Se decupează…"
                            : decupatRecent
                              ? "Decupat AI ✓"
                              : "Decupează AI"}
                        </span>
                      </button>
                    )}
                    {imagini.length === 1 && (
                      <button
                        type="button"
                        className={styles.clearImgBtn}
                        onClick={() => handleRemoveImage(0)}
                        disabled={decupeazaAI}
                        title="Elimină poza"
                        aria-label="Elimină poza"
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {imagini.length >= 2 && (
                    <div className={styles.thumbStripRow}>
                      <div
                        className={styles.thumbList}
                        role="list"
                        aria-label="Fotografii încărcate"
                      >
                        {imagini.map((url, idx) => (
                          <div
                            key={`${idx}-${url.slice(0, 32)}`}
                            role="listitem"
                            className={
                              idx === 0
                                ? `${styles.thumbItem} ${styles.thumbItemMain}`
                                : styles.thumbItem
                            }
                          >
                            <button
                              type="button"
                              className={styles.thumbSelectBtn}
                              onClick={() => handleSetMainImage(idx)}
                              disabled={decupeazaAI}
                              title={
                                idx === 0
                                  ? "Fotografie principală"
                                  : "Setează ca fotografie principală"
                              }
                              aria-label={
                                idx === 0
                                  ? "Fotografie principală"
                                  : `Setează fotografia ${idx + 1} ca principală`
                              }
                            >
                              <img
                                src={url}
                                alt=""
                                className={styles.thumbImg}
                              />
                            </button>
                            <button
                              type="button"
                              className={styles.thumbRemoveBtn}
                              onClick={() => handleRemoveImage(idx)}
                              disabled={decupeazaAI}
                              title="Elimină fotografia"
                              aria-label={`Elimină fotografia ${idx + 1}`}
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                      <span className={styles.photoCounter}>
                        {imagini.length}/{MAX_IMAGINI} poze
                      </span>
                    </div>
                  )}
                </div>
                <input
                  type="text"
                  className={`${styles.extraInput} ${styles.fullWidthInput}`}
                  value={descriere}
                  onChange={(e) => setDescriere(e.target.value)}
                  placeholder="Scurtă descriere a produsului..."
                  aria-label="Descriere"
                />
              </div>

              <div className={styles.livePreview} aria-label="Previzualizare live anunț">
                <div className={styles.previewImgWrap}>
                  {imaginePrincipala.trim() ? (
                    <img
                      src={imaginePrincipala.trim()}
                      alt=""
                      className={styles.previewImg}
                    />
                  ) : (
                    <div className={styles.previewImgEmpty}>
                      <span>Fără poză</span>
                    </div>
                  )}
                  <span
                    className={`badge badge-${eticheta.toLowerCase()} ${styles.previewBadge}`}
                  >
                    {ETICHETE_LABEL[eticheta] ?? eticheta}
                  </span>
                </div>
                <div className={styles.previewBody}>
                  <span className={styles.previewEyebrow}>
                    {categorieSelectataNume
                      ? `Previzualizare • ${categorieSelectataNume}`
                      : "Previzualizare live"}
                  </span>
                  <strong className={styles.previewTitle}>
                    {titlu.trim() || "Titlul anunțului tău"}
                  </strong>
                  <div className={styles.previewMeta}>
                    <span className={styles.previewPrice}>
                      {eticheta === "Donatie"
                        ? "Gratuit"
                        : eticheta === "Schimb"
                          ? "Schimb"
                          : pretInput.trim()
                            ? `${Math.max(0, Number(pretInput) || 0)} RON`
                            : "0 RON"}
                    </span>
                    <span className={styles.previewChip}>
                      <IconMapPin size={12} />
                      <span>{zona.trim() || "București"}</span>
                    </span>
                    <span className={styles.previewEco}>
                      <IconLeaf size={12} />
                      <span>
                        −{calculeazaImpactEco({ titlu, descriere }).co2Kg} kg CO₂
                      </span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {eroare && (
        <p className="error" data-testid="form-error">
          {eroare}
        </p>
      )}
    </form>
  );
}
