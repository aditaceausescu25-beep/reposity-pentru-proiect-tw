import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { updateProdus } from "../api.js";
import { EASE_EXPO, calculeazaImpactEco, extragePret } from "../constants.js";
import {
  IconArrowLeft,
  IconArrowRight,
  IconCard,
  IconCheck,
  IconLeaf,
  IconMapPin,
  IconPackage,
} from "../components/Icons.jsx";
import Phone3DInput from "../components/Phone3DInput.jsx";
import AddressMapPicker from "../components/AddressMapPicker.jsx";
import DirectCard3DPayment from "../components/DirectCard3DPayment.jsx";
import styles from "./CheckoutPage.module.css";

function citesteProfilSalvat() {
  try {
    const raw = localStorage.getItem("marketplace_profil");
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export default function CheckoutPage({ cos, onGolesteCos, onSalveazaComanda }) {
  const [pas, setPas] = useState(1);
  const [directie, setDirectie] = useState(1);

  const [nume, setNume] = useState(() => citesteProfilSalvat().nume || "");
  const [telefon, setTelefon] = useState(() => citesteProfilSalvat().telefon || "");
  const [oras, setOras] = useState(() => citesteProfilSalvat().oras || "");
  const [adresa, setAdresa] = useState(() => citesteProfilSalvat().adresa || "");

  const [titularCard, setTitularCard] = useState("");
  const [numarCard, setNumarCard] = useState("");
  const [expirare, setExpirare] = useState("");
  const [cvv, setCvv] = useState("");

  const [eroare, setEroare] = useState("");
  const [starePlata, setStarePlata] = useState("editare");
  const [confirmare, setConfirmare] = useState(null);

  const prefersReduced = useReducedMotion();
  const spinTimerRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (spinTimerRef.current) {
        clearTimeout(spinTimerRef.current);
        spinTimerRef.current = null;
      }
    };
  }, []);

  const totalPret = cos.reduce(
    (sum, item) => sum + extragePret(item) * item.cantitate,
    0
  );
  const totalCo2 = cos.reduce(
    (sum, item) => sum + calculeazaImpactEco(item).co2Kg * item.cantitate,
    0
  );
  const necesitaCard = totalPret > 1;

  function valideazaPas1() {
    if (!nume.trim()) return "Te rugăm să introduci numele complet.";
    if (!telefon.trim() || telefon.replace(/\D/g, "").length < 9) {
      return "Introdu un număr de telefon valid (minim 9 cifre).";
    }
    return "";
  }

  function valideazaPas2() {
    if (!oras.trim()) return "Te rugăm să introduci orașul.";
    if (!adresa.trim()) return "Te rugăm să introduci adresa completă de livrare.";
    return "";
  }

  function valideazaPas3() {
    const err1 = valideazaPas1();
    if (err1) return err1;
    const err2 = valideazaPas2();
    if (err2) return err2;

    if (necesitaCard) {
      if (!titularCard.trim()) return "Introdu numele titularului cardului.";
      if (numarCard.replace(/\s/g, "").length !== 16) {
        return "Numărul cardului trebuie să conțină exact 16 cifre.";
      }
      if (!/^\d{2}\/\d{2}$/.test(expirare.trim())) {
        return "Data expirării trebuie să fie în format LL/AA (ex: 09/28).";
      }
      if (!/^\d{3}$/.test(cvv.trim())) {
        return "Codul CVV trebuie să aibă 3 cifre. Întoarce cardul pentru a-l completa.";
      }
    }
    return "";
  }

  function mergiLaPas(pasNou) {
    if (starePlata !== "editare") return;
    setEroare("");
    setDirectie(pasNou >= pas ? 1 : -1);
    setPas(pasNou);
  }

  function handleContinuaPas1() {
    const mesaj = valideazaPas1();
    if (mesaj) {
      setEroare(mesaj);
      return;
    }
    mergiLaPas(2);
  }

  function handleContinuaPas2() {
    const mesaj = valideazaPas2();
    if (mesaj) {
      setEroare(mesaj);
      return;
    }
    mergiLaPas(3);
  }

  async function handlePlateste() {
    if (starePlata !== "editare") return;

    const mesaj = valideazaPas3();
    if (mesaj) {
      setEroare(mesaj);
      return;
    }

    setEroare("");
    setStarePlata("procesare");

    const produseSnapshot = cos.map((item) => ({
      id: item.id,
      titlu: item.titlu,
      cantitate: item.cantitate,
      pret: item.pret ?? "Gratuit",
    }));
    const totalSnapshot = totalPret;
    const co2Snapshot = totalCo2;
    const necesitaCardSnapshot = necesitaCard;
    const numeSnapshot = nume.trim();
    const telefonSnapshot = telefon.trim();
    const adresaSnapshot = `${adresa.trim()}, ${oras.trim()}`;

    const spinMs = prefersReduced ? 320 : 2600;
    const apiPromise = Promise.allSettled(
      cos.map((item) => updateProdus(item.id, { gata: true, rezervare: null }))
    );
    const spinPromise = new Promise((resolve) => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
      spinTimerRef.current = setTimeout(() => {
        spinTimerRef.current = null;
        resolve();
      }, spinMs);
    });

    await Promise.all([apiPromise, spinPromise]);

    if (!mountedRef.current) return;

    const comandaNoua = {
      numar: Math.floor(100000 + Math.random() * 900000),
      data: new Date().toLocaleDateString("ro-RO"),
      nume: numeSnapshot,
      telefon: telefonSnapshot,
      adresaCompleta: adresaSnapshot,
      total: totalSnapshot,
      co2Economisit: co2Snapshot,
      platitCuCard: necesitaCardSnapshot,
      produse: produseSnapshot,
    };

    if (onSalveazaComanda) onSalveazaComanda(comandaNoua);
    setConfirmare(comandaNoua);
    setStarePlata("succes");
    onGolesteCos();
  }

  if (cos.length === 0 && !confirmare && starePlata === "editare") {
    return (
      <section className={`panel ${styles.emptyBox}`}>
        <img
          src="/illustrations/empty-cart.jpg"
          alt="Coș gol"
          className={styles.emptyIllustration}
        />
        <h2>Nu ai produse în coș</h2>
        <p className="info">
          Adaugă cel puțin un produs înainte de a trimite comanda.
        </p>
        <Link to="/produse" className={`btn ${styles.ctaLink}`}>
          <span>Explorează anunțurile</span>
          <IconArrowRight size={15} />
        </Link>
      </section>
    );
  }

  const estePasCard = pas === 3;
  const esteSucces = starePlata === "succes" && Boolean(confirmare);
  const necesCardEfectiv = confirmare ? confirmare.platitCuCard : necesitaCard;
  const totalEfectiv = confirmare ? confirmare.total : totalPret;
  const co2Efectiv = confirmare ? confirmare.co2Economisit : totalCo2;

  const slideVariants = {
    enter: (dir) =>
      prefersReduced
        ? { opacity: 0 }
        : { opacity: 0, x: dir > 0 ? 28 : -28 },
    center: { opacity: 1, x: 0 },
    exit: (dir) =>
      prefersReduced
        ? { opacity: 0 }
        : { opacity: 0, x: dir > 0 ? -24 : 24 },
  };

  return (
    <div className={styles.page}>
      <div className={styles.topBar}>
        <div>
          <h1>Finalizare comandă</h1>
          <nav className={styles.stepper} aria-label="Pași finalizare comandă">
            <button
              type="button"
              className={`${styles.step} ${
                pas === 1 ? styles.stepActive : ""
              } ${pas > 1 ? styles.stepDone : ""}`}
              onClick={() => pas > 1 && mergiLaPas(1)}
              disabled={starePlata !== "editare" || pas === 1}
              aria-current={pas === 1 ? "step" : undefined}
            >
              {pas > 1 ? <IconCheck size={13} /> : <IconPackage size={14} />}
              <span>1. Contact & Telefon 3D</span>
            </button>

            <span
              className={`${styles.stepLine} ${
                pas >= 2 ? styles.stepLineFilled : ""
              }`}
              aria-hidden="true"
            />

            <button
              type="button"
              className={`${styles.step} ${
                pas === 2 ? styles.stepActive : ""
              } ${pas > 2 ? styles.stepDone : ""}`}
              onClick={() => pas > 2 && mergiLaPas(2)}
              disabled={starePlata !== "editare" || pas <= 2}
              aria-current={pas === 2 ? "step" : undefined}
            >
              {pas > 2 ? <IconCheck size={13} /> : <IconMapPin size={14} />}
              <span>2. Livrare & Hartă</span>
            </button>

            <span
              className={`${styles.stepLine} ${
                pas >= 3 ? styles.stepLineFilled : ""
              }`}
              aria-hidden="true"
            />

            <span
              className={`${styles.step} ${
                pas === 3 && !esteSucces ? styles.stepActive : ""
              } ${esteSucces ? styles.stepDone : ""}`}
              aria-current={pas === 3 ? "step" : undefined}
            >
              {esteSucces ? <IconCheck size={13} /> : <IconCard size={14} />}
              <span>
                3. {necesCardEfectiv ? "Plată Card 3D" : "Confirmare Eco"}
              </span>
            </span>
          </nav>
        </div>

        {starePlata === "editare" && (
          <Link to="/cos" className={styles.backLink}>
            <IconArrowLeft size={15} />
            <span>Înapoi la coș</span>
          </Link>
        )}
      </div>

      <div className={estePasCard ? styles.stageLayout : styles.grid}>
        <section className={`panel ${estePasCard ? styles.cardStagePanel : styles.stepPanel}`}>
          <AnimatePresence mode="wait" custom={directie} initial={false}>
            {pas === 1 && (
              <motion.div
                key="pas-1"
                custom={directie}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: prefersReduced ? 0.01 : 0.3, ease: EASE_EXPO }}
                className={styles.stepContent}
              >
                <Phone3DInput
                  telefon={telefon}
                  onChangeTelefon={(val) => {
                    setTelefon(val);
                    if (eroare) setEroare("");
                  }}
                  nume={nume}
                  onChangeNume={(val) => {
                    setNume(val);
                    if (eroare) setEroare("");
                  }}
                />

                {eroare && (
                  <p className="error" role="alert">
                    {eroare}
                  </p>
                )}

                <div className={styles.navActionsEnd}>
                  <button
                    type="button"
                    className={`btn ${styles.nextBtn}`}
                    onClick={handleContinuaPas1}
                  >
                    <span>Continuă la adresă</span>
                    <IconArrowRight size={15} />
                  </button>
                </div>
              </motion.div>
            )}

            {pas === 2 && (
              <motion.div
                key="pas-2"
                custom={directie}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: prefersReduced ? 0.01 : 0.3, ease: EASE_EXPO }}
                className={styles.stepContent}
              >
                <AddressMapPicker
                  oras={oras}
                  onChangeOras={(val) => {
                    setOras(val);
                    if (eroare) setEroare("");
                  }}
                  adresa={adresa}
                  onChangeAdresa={(val) => {
                    setAdresa(val);
                    if (eroare) setEroare("");
                  }}
                />

                {eroare && (
                  <p className="error" role="alert">
                    {eroare}
                  </p>
                )}

                <div className={styles.navActions}>
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    onClick={() => mergiLaPas(1)}
                  >
                    <IconArrowLeft size={15} />
                    <span>Înapoi</span>
                  </button>

                  <button
                    type="button"
                    className={`btn ${styles.nextBtn}`}
                    onClick={handleContinuaPas2}
                  >
                    <span>
                      {necesitaCard ? "Continuă la plată" : "Continuă la confirmare"}
                    </span>
                    <IconArrowRight size={15} />
                  </button>
                </div>
              </motion.div>
            )}

            {pas === 3 && (
              <motion.div
                key="pas-3"
                custom={directie}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: prefersReduced ? 0.01 : 0.32, ease: EASE_EXPO }}
                className={styles.stepContent}
              >
                {starePlata === "editare" && (
                  <div className={styles.step3TopBar}>
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => mergiLaPas(2)}
                    >
                      <IconArrowLeft size={15} />
                      <span>Înapoi la adresă</span>
                    </button>

                    <span className={styles.deliveryTag}>
                      <IconMapPin size={13} />
                      <span>
                        {adresa.trim()}, {oras.trim()}
                      </span>
                    </span>
                  </div>
                )}

                <DirectCard3DPayment
                  necesitaCard={necesCardEfectiv}
                  totalPret={totalEfectiv}
                  totalCo2={co2Efectiv}
                  titular={titularCard}
                  onChangeTitular={(val) => {
                    setTitularCard(val);
                    if (eroare) setEroare("");
                  }}
                  numarCard={numarCard}
                  onChangeNumarCard={(val) => {
                    setNumarCard(val);
                    if (eroare) setEroare("");
                  }}
                  expirare={expirare}
                  onChangeExpirare={(val) => {
                    setExpirare(val);
                    if (eroare) setEroare("");
                  }}
                  cvv={cvv}
                  onChangeCvv={(val) => {
                    setCvv(val);
                    if (eroare) setEroare("");
                  }}
                  onPlateste={handlePlateste}
                  eroare={eroare}
                  starePlata={starePlata}
                  comanda={confirmare}
                />

                {esteSucces && confirmare && (
                  <motion.div
                    className={styles.successFooter}
                    initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: prefersReduced ? 0.01 : 0.4, delay: prefersReduced ? 0 : 0.15, ease: EASE_EXPO }}
                  >
                    <p className={styles.deliverySummary}>
                      Mulțumim, <strong>{confirmare.nume}</strong>. Produsele au fost rezervate și vor fi pregătite pentru livrare la adresa:{" "}
                      <strong>{confirmare.adresaCompleta}</strong>
                      {confirmare.telefon ? ` (tel. ${confirmare.telefon})` : ""}.
                    </p>

                    <div className={styles.confirmActions}>
                      <Link to="/cont" className={`btn ${styles.ctaLink}`}>
                        <span>Vezi istoricul comenzilor</span>
                        <IconArrowRight size={15} />
                      </Link>
                      <Link to="/produse" className={styles.backLink}>
                        <IconArrowLeft size={15} />
                        <span>Înapoi la anunțuri</span>
                      </Link>
                    </div>
                  </motion.div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Sumar compact al coșului (pe lateral în pașii 1–2, sub card în pasul 3 înainte de succes) */}
        {!esteSucces && cos.length > 0 && (
          <aside
            className={`panel ${
              estePasCard ? styles.compactSummary : styles.summary
            }`}
          >
            <div className={styles.summaryHead}>
              <h2>Produsele tale</h2>
              <span className={styles.summaryCount}>
                {cos.reduce((s, it) => s + it.cantitate, 0)} buc.
              </span>
            </div>

            <ul className={styles.summaryList}>
              {cos.map((item) => (
                <li key={item.id} className={styles.summaryItem}>
                  <span className={styles.summaryItemName}>
                    {item.titlu} × {item.cantitate}
                  </span>
                  <strong>{extragePret(item) * item.cantitate} RON</strong>
                </li>
              ))}
            </ul>

            <div className={styles.totalRow}>
              <span>Total de plată</span>
              <strong>{totalPret} RON</strong>
            </div>

            <p className={styles.ecoNote}>
              <IconLeaf size={15} />
              <span>Această comandă economisește ~{totalCo2} kg CO₂</span>
            </p>
          </aside>
        )}
      </div>
    </div>
  );
}
