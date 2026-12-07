import { useState } from "react";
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
const MAX_UPLOAD_DIM = 480;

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
        const estePng = file.type === "image/png" || file.type === "image/webp";
        let dataUrl = estePng
          ? canvas.toDataURL("image/png")
          : canvas.toDataURL("image/jpeg", 0.82);
        // Dacă PNG-ul e prea mare pentru baza de date, convertim curat la JPEG
        if (dataUrl.length > 380000) {
          dataUrl = canvas.toDataURL("image/jpeg", 0.8);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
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
  const [imagine, setImagine] = useState(initial.imagine ?? "");
  const [eroare, setEroare] = useState("");
  const [trimite, setTrimite] = useState(false);
  const [publicatRecent, setPublicatRecent] = useState(false);
  const [decupeazaAI, setDecupeazaAI] = useState(false);
  const [statusAI, setStatusAI] = useState("");
  const [decupatRecent, setDecupatRecent] = useState(false);

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await comprimaImagineFisier(file);
      setImagine(dataUrl);
      setDecupatRecent(false);
      setEroare("");
    } catch (err) {
      setEroare(err.message);
    }
  }

  async function handleRemoveBgAI() {
    if (!imagine.trim() || decupeazaAI) return;
    setEroare("");
    setDecupeazaAI(true);
    setDecupatRecent(false);
    setStatusAI("Se pornește AI…");
    try {
      const pngDecupat = await decupeazaObiectCuAI(imagine, setStatusAI);
      setImagine(pngDecupat);
      setDecupatRecent(true);
    } catch (err) {
      setEroare(
        err?.message ||
          "Decuparea AI a eșuat. Încearcă să încarci poza din calculator."
      );
    } finally {
      setDecupeazaAI(false);
      setStatusAI("");
    }
  }

  const submitHandler = onSubmit ?? onAdd;

  function valideaza() {
    const t = titlu.trim();
    if (t === "") return "Titlul este obligatoriu.";
    if (t.length > TITLU_MAX) return `Titlul are maximum ${TITLU_MAX} de caractere.`;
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
      imagine: imagine.trim() || null,
      ...(resetDupaSalvare ? { oferte: [] } : {}),
    };

    try {
      await submitHandler(payload);
      if (resetDupaSalvare) {
        setTitlu(GOL.titlu);
        setEticheta(GOL.eticheta);
        setCategorieId(GOL.categorie_id);
        setGata(GOL.gata);
        setPretInput("");
        setZona("");
        setDescriere("");
        setMotivVanzare("");
        setImagine("");
        setArataExtra(false);
        setPublicatRecent(true);
        setTimeout(() => setPublicatRecent(false), 2200);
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
                <div className={styles.imageInputGroup}>
                  <input
                    type="text"
                    className={styles.extraInput}
                    value={imagine.startsWith("data:") ? "" : imagine}
                    onChange={(e) => setImagine(e.target.value)}
                    placeholder={
                      imagine.startsWith("data:")
                        ? "Poză încărcată din calculator ✓"
                        : "Link imagine sau încarcă din PC..."
                    }
                    aria-label="URL imagine"
                  />
                  <label className={styles.uploadBtn}>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className={styles.hiddenFileInput}
                    />
                    <span>{imagine.startsWith("data:") ? "Schimbă" : "Încarcă poză"}</span>
                  </label>
                  {imagine.trim() && (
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
                  {imagine && (
                    <button
                      type="button"
                      className={styles.clearImgBtn}
                      onClick={() => {
                        setImagine("");
                        setDecupatRecent(false);
                      }}
                      title="Elimină poza"
                      aria-label="Elimină poza"
                    >
                      ×
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  className={styles.extraInput}
                  value={descriere}
                  onChange={(e) => setDescriere(e.target.value)}
                  placeholder="Scurtă descriere a produsului..."
                  aria-label="Descriere"
                />
              </div>

              <div className={styles.livePreview} aria-label="Previzualizare live anunț">
                <div className={styles.previewImgWrap}>
                  {imagine.trim() ? (
                    <img
                      src={imagine.trim()}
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
