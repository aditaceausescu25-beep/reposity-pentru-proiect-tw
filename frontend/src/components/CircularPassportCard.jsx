import { useEffect, useMemo, useRef, useState } from "react";
import {
  calculeazaImpactEco,
  formatTimpRamas,
  urlProdus,
} from "../constants.js";
import { generateQrSvgPath } from "../utils/qrSvg.js";
import {
  IconCheck,
  IconClock,
  IconLeaf,
  IconMapPin,
  IconRecycle,
  IconShield,
} from "./Icons.jsx";
import styles from "./CircularPassportCard.module.css";

function IconCopy({ size = 14 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function IconDownload({ size = 14 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3v12m0 0-4-4m4 4 4-4" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  );
}

function formateazaDataRo(dataInput) {
  if (!dataInput) return "Listat recent";
  const date = new Date(dataInput);
  if (Number.isNaN(date.getTime())) return "Listat recent";
  return new Intl.DateTimeFormat("ro-RO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function obtineStatutProdus(produs) {
  if (produs?.gata) {
    return {
      label: "Finalizat",
      className: styles.statusFinalizat,
    };
  }
  const areRezervare = Boolean(formatTimpRamas(produs?.rezervare?.expiraLa));
  if (areRezervare) {
    return {
      label: "Rezervat 24h",
      className: styles.statusRezervat,
    };
  }
  return {
    label: "Disponibil",
    className: styles.statusDisponibil,
  };
}

export default function CircularPassportCard({
  produs,
  eco,
  url = typeof window !== "undefined" ? window.location.href : "",
}) {
  const [copiat, setCopiat] = useState(false);
  const [descarcat, setDescarcat] = useState(false);
  const copyTimerRef = useRef(null);
  const downloadTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (downloadTimerRef.current) clearTimeout(downloadTimerRef.current);
    };
  }, []);

  const passportId = `TL-${String(produs?.id ?? 0).padStart(4, "0")}`;

  const ecoData = useMemo(() => {
    if (eco && typeof eco.co2Kg === "number") {
      return {
        co2Kg: eco.co2Kg,
        categorie: eco.categorie || "Obiect reutilizat",
      };
    }
    return calculeazaImpactEco(produs);
  }, [eco, produs]);

  const shareUrl = useMemo(() => {
    const clean = String(url ?? "").trim();
    if (clean) return clean;
    const caleProdus =
      produs?.id !== undefined && produs?.id !== null
        ? urlProdus(produs, { fortaComunitate: true })
        : "/produse/";
    if (typeof window !== "undefined" && window.location?.origin) {
      return `${window.location.origin}${caleProdus}`;
    }
    return `https://targlocal.ro${caleProdus}`;
  }, [url, produs]);

  const qrData = useMemo(() => generateQrSvgPath(shareUrl), [shareUrl]);

  const statut = obtineStatutProdus(produs);
  const cicluViata =
    produs?.gata ||
    produs?.eticheta === "Donatie" ||
    (Array.isArray(produs?.oferte) && produs.oferte.length > 0)
      ? "Reutilizat în comunitate"
      : "A 2-a viață";
  const dataListarii = formateazaDataRo(produs?.created_at);
  const zonaPredare = produs?.zona?.trim() || "Predare locală";

  async function handleCopyLink() {
    let success = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        success = true;
      }
    } catch {
      success = false;
    }

    if (!success && typeof document !== "undefined") {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = shareUrl;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
        success = true;
      } catch {
        success = false;
      }
    }

    if (success) {
      setCopiat(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiat(false), 2200);
    }
  }

  function handleDownloadQr() {
    const svgContent = [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${qrData.size} ${qrData.size}" width="512" height="512" shape-rendering="crispEdges">`,
      `<title>Pașaport Circular ${passportId}</title>`,
      `<rect width="100%" height="100%" fill="#ffffff" />`,
      `<path d="${qrData.path}" fill="#181615" />`,
      `</svg>`,
    ].join("");

    const blob = new Blob([svgContent], {
      type: "image/svg+xml;charset=utf-8",
    });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `pasaport-${passportId}.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

    setDescarcat(true);
    if (downloadTimerRef.current) clearTimeout(downloadTimerRef.current);
    downloadTimerRef.current = setTimeout(() => setDescarcat(false), 2200);
  }

  if (!produs) return null;

  return (
    <section
      className={styles.card}
      aria-label={`Pașaport Circular pentru obiectul ${passportId}`}
    >
      <header className={styles.header}>
        <div className={styles.headerTitleBlock}>
          <span className={styles.eyebrow}>
            <IconShield size={13} />
            Pașaport Circular Digital
          </span>
          <div className={styles.headingRow}>
            <h3 className={styles.title}>Fișă de trasabilitate</h3>
            <span className={styles.passportId} aria-label={`Cod pașaport ${passportId}`}>
              {passportId}
            </span>
          </div>
        </div>

        <span className={`${styles.statusPill} ${statut.className}`}>
          <span className={styles.statusDot} aria-hidden="true" />
          {statut.label}
        </span>
      </header>

      <div className={styles.body}>
        <div className={styles.detailsCol}>
          <div className={styles.co2Banner}>
            <span className={styles.co2Primary}>
              <IconLeaf size={17} />
              −{ecoData.co2Kg} kg CO₂
            </span>
            <span className={styles.co2Label}>Impact evitat prin reutilizare</span>
          </div>

          <dl className={styles.metaGrid}>
            <div className={styles.metaItem}>
              <dt className={styles.metaTerm}>
                <IconRecycle size={12} />
                Ciclu de viață
              </dt>
              <dd className={styles.metaValue} title={cicluViata}>
                {cicluViata}
              </dd>
            </div>

            <div className={styles.metaItem}>
              <dt className={styles.metaTerm}>
                <IconLeaf size={12} />
                Categorie eco
              </dt>
              <dd className={styles.metaValue} title={ecoData.categorie}>
                {ecoData.categorie}
              </dd>
            </div>

            <div className={styles.metaItem}>
              <dt className={styles.metaTerm}>
                <IconMapPin size={12} />
                Zonă predare
              </dt>
              <dd className={styles.metaValue} title={zonaPredare}>
                {zonaPredare}
              </dd>
            </div>

            <div className={styles.metaItem}>
              <dt className={styles.metaTerm}>
                <IconClock size={12} />
                Data listării
              </dt>
              <dd className={styles.metaValue} title={dataListarii}>
                {dataListarii}
              </dd>
            </div>
          </dl>
        </div>

        <div className={styles.qrCol}>
          <div className={styles.qrSurface}>
            <svg
              viewBox={`0 0 ${qrData.size} ${qrData.size}`}
              className={styles.qrSvg}
              role="img"
              aria-label={`Cod QR scanabil pentru pașaportul ${passportId}`}
            >
              <rect width={qrData.size} height={qrData.size} fill="#ffffff" />
              <path d={qrData.path} fill="#181615" />
            </svg>
          </div>
          <span className={styles.qrCaption}>
            Scanează cu telefonul pentru fișa obiectului
          </span>
        </div>
      </div>

      <footer className={styles.actions}>
        <span className={styles.shareUrlHint} title={shareUrl}>
          {shareUrl}
        </span>
        <div className={styles.actionButtons}>
          <button
            type="button"
            className={`${styles.actionBtn} ${copiat ? styles.actionBtnDone : ""}`}
            onClick={handleCopyLink}
            aria-label="Copiază linkul anunțului"
          >
            {copiat ? <IconCheck size={14} /> : <IconCopy size={14} />}
            <span>{copiat ? "Link copiat" : "Copiază link"}</span>
          </button>

          <button
            type="button"
            className={`${styles.actionBtn} ${descarcat ? styles.actionBtnDone : ""}`}
            onClick={handleDownloadQr}
            aria-label={`Descarcă codul QR SVG pentru ${passportId}`}
          >
            {descarcat ? <IconCheck size={14} /> : <IconDownload size={14} />}
            <span>{descarcat ? "QR descărcat" : "Descarcă QR (SVG)"}</span>
          </button>
        </div>
      </footer>
    </section>
  );
}
