import { useEffect, useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EASE_EXPO, urlProdus } from "../constants.js";
import { useAuth } from "../auth/AuthContext.jsx";
import { readUserStorage } from "../utils/userStorage.js";
import { construiesteLantDinNoduri } from "../utils/barterChains.js";
import {
  IconArrowRight,
  IconCheck,
  IconClose,
  IconLeaf,
  IconRecycle,
} from "./Icons.jsx";
import styles from "./BarterTriangleModal.module.css";

function citesteNumeProfil(user) {
  const parsed = readUserStorage("marketplace_profil", user?.id, {});
  const nume = typeof parsed?.nume === "string" ? parsed.nume.trim() : "";
  if (nume && nume !== "Membru Târg Local") return nume;
  const numeCont = typeof user?.nume === "string" ? user.nume.trim() : "";
  if (numeCont && numeCont !== "Membru Târg Local") return numeCont;
  return "";
}

function areLinkCatalog(id) {
  if (id === null || id === undefined) return false;
  const s = String(id);
  return !s.startsWith("oferta-") && !s.startsWith("custom-");
}

function IconSwapArrows() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 9h16m0 0-4-4m4 4-4 4" />
      <path d="M20 15H4m0 0 4-4m-4 4 4 4" />
    </svg>
  );
}

function InlineSlotPicker({
  labelAria,
  optiuniCatalog,
  onSelectProdus,
  onSelectCustom,
  onCancel,
}) {
  const [selectVal, setSelectVal] = useState("");
  const [customTitlu, setCustomTitlu] = useState("");

  function handleSelectChange(e) {
    const val = e.target.value;
    setSelectVal(val);
    if (!val || val === "__custom__") return;
    const gasit = optiuniCatalog.find((p) => String(p.id) === val);
    if (gasit) {
      onSelectProdus(gasit);
    }
  }

  function handleApplyCustom(e) {
    e.preventDefault();
    const curat = customTitlu.trim();
    if (!curat) return;
    onSelectCustom(curat);
  }

  return (
    <div className={styles.pickerPanel}>
      <div className={styles.pickerRow}>
        <select
          className={styles.pickerSelect}
          value={selectVal}
          onChange={handleSelectChange}
          aria-label={labelAria}
        >
          <option value="">Alege alt anunț din comunitate…</option>
          {optiuniCatalog.map((p) => (
            <option key={p.id} value={String(p.id)}>
              {p.titlu} ({p.zona?.split(",")[0]?.trim() || "Local"})
            </option>
          ))}
          <option value="__custom__">Alt obiect (scrie manual)…</option>
        </select>

        <button
          type="button"
          className={styles.pickerCancelBtn}
          onClick={onCancel}
        >
          Anulează
        </button>
      </div>

      {selectVal === "__custom__" && (
        <form className={styles.pickerCustomRow} onSubmit={handleApplyCustom}>
          <input
            type="text"
            className={styles.pickerInput}
            value={customTitlu}
            onChange={(e) => setCustomTitlu(e.target.value)}
            placeholder="Ex: Rucsac de drumeție sau căști wireless"
            aria-label="Scrie numele obiectului propus"
            autoFocus
          />
          <button
            type="submit"
            className={styles.pickerApplyBtn}
            disabled={!customTitlu.trim()}
          >
            Aplică
          </button>
        </form>
      )}
    </div>
  );
}

function BarterModalBody({
  lanturi,
  toateProdusele,
  ofertaInitiala,
  onInchide,
  onPropuneLant,
}) {
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();
  const titleId = useId();
  const nameInputId = useId();
  const noteInputId = useId();

  const [indexActiv, setIndexActiv] = useState(0);
  const [noduriPersonalizate, setNoduriPersonalizate] = useState(null);
  const [editTarget, setEditTarget] = useState(null); // { slot: 0|1|2, sursa: "hero"|"step" } | null
  const [arataNota, setArataNota] = useState(false);
  const [numePropunator, setNumePropunator] = useState(() =>
    citesteNumeProfil(user)
  );
  const [notaExtra, setNotaExtra] = useState(() =>
    ofertaInitiala && Number(ofertaInitiala.valoare) > 0
      ? `+${ofertaInitiala.valoare} RON`
      : ""
  );
  const [propusState, setPropusState] = useState(null);

  const indexSigur = indexActiv < lanturi.length ? indexActiv : 0;
  const lantBaza = lanturi[indexSigur] ?? null;

  const lantActiv = useMemo(() => {
    if (noduriPersonalizate && noduriPersonalizate.length === 3) {
      return (
        construiesteLantDinNoduri(
          noduriPersonalizate[0],
          noduriPersonalizate[1],
          noduriPersonalizate[2]
        ) ?? lantBaza
      );
    }
    return lantBaza;
  }, [noduriPersonalizate, lantBaza]);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape") onInchide();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onInchide]);

  function handleSelectLant(idx) {
    setIndexActiv(idx);
    setNoduriPersonalizate(null);
    setEditTarget(null);
    setPropusState(null);
  }

  function handleToggleEdit(slot, sursa) {
    setEditTarget((prev) =>
      prev && prev.slot === slot && prev.sursa === sursa
        ? null
        : { slot, sursa }
    );
  }

  function handleInlocuiesteNod(slotIndex, obiectNou) {
    if (!lantActiv || !obiectNou) return;
    const curente = noduriPersonalizate ?? lantActiv.noduri;
    const actualizate = [...curente];
    actualizate[slotIndex] = {
      ...obiectNou,
      esteOfertaPrimita: false,
    };
    setNoduriPersonalizate(actualizate);
    setEditTarget(null);
    setPropusState(null);
  }

  function handleInlocuiesteCustom(slotIndex, titluCustom) {
    if (!lantActiv) return;
    const nodCurent = lantActiv.noduri[slotIndex];
    const obiectCustom = {
      id: `custom-${slotIndex}-${Date.now()}`,
      titlu: titluCustom,
      zona: nodCurent?.zona || "Comunitate locală",
      imagine: "",
      eticheta: "Schimb",
      pret: "Schimb",
      pretNumeric: 0,
      autor:
        slotIndex === 0
          ? ""
          : nodCurent?.autor || nodCurent?.numePersoana || "",
      flexibil: false,
    };
    handleInlocuiesteNod(slotIndex, obiectCustom);
  }

  function obtineOptiuniPentruSlot(slotIndex) {
    if (!lantActiv || !Array.isArray(toateProdusele)) return [];
    const alteIduri = new Set(
      lantActiv.noduri
        .filter((_, idx) => idx !== slotIndex)
        .map((n) => String(n.id))
    );
    return toateProdusele.filter(
      (p) => p && !p.gata && !alteIduri.has(String(p.id))
    );
  }

  function handleSubmitPropunere(e) {
    e.preventDefault();
    if (!lantActiv) return;
    const convId =
      onPropuneLant?.(lantActiv, numePropunator.trim(), notaExtra.trim()) ?? null;
    setPropusState({
      lantId: lantActiv.id,
      convId,
    });
  }

  const nod0 = lantActiv?.noduri?.[0] ?? null;
  const nod1 = lantActiv?.noduri?.[1] ?? null;
  const nod2 = lantActiv?.noduri?.[2] ?? null;

  const estePropusCurent =
    Boolean(propusState) && lantActiv && propusState.lantId === lantActiv.id;
  const notaCurata = notaExtra.trim();
  const areDiferentaNota = /(\d+\s*(ron|lei))/i.test(notaCurata);

  const pasi =
    nod0 && nod1 && nod2
      ? [
          {
            numar: 1,
            slot: 0,
            nod: nod0,
            actor: "Tu",
            verb: "predai",
            destinatar: nod1.numePersoana,
            destinatarOras: nod1.oras,
            etichetaAria: "Schimbă obiectul pe care îl predai tu",
          },
          {
            numar: 2,
            slot: 1,
            nod: nod1,
            actor: nod1.numePersoana,
            verb: "predă",
            destinatar: nod2.numePersoana,
            destinatarOras: nod2.oras,
            etichetaAria: `Schimbă obiectul pe care îl predă ${nod1.numePersoana}`,
          },
          {
            numar: 3,
            slot: 2,
            nod: nod2,
            actor: nod2.numePersoana,
            verb: "îți predă",
            destinatar: "Tu",
            destinatarOras: "",
            etichetaAria: "Schimbă obiectul pe care îl primești tu",
          },
        ]
      : [];

  return (
    <motion.div
      className={styles.backdrop}
      onClick={onInchide}
      initial={prefersReduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <motion.div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-lenis-prevent
        onClick={(e) => e.stopPropagation()}
        initial={prefersReduced ? false : { opacity: 0, scale: 0.97, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 8 }}
        transition={{ duration: 0.24, ease: EASE_EXPO }}
      >
        {/* Header curat, minimalist */}
        <header className={styles.header}>
          <div className={styles.headerCopy}>
            <h2 id={titleId} className={styles.title}>
              Schimb în 3 persoane
            </h2>
            <p className={styles.subtitle}>
              {ofertaInitiala ? (
                <>
                  Folosești oferta primită de la{" "}
                  <strong>{ofertaInitiala.autor || "un vecin"}</strong> ca punte
                  către un obiect pe care îl vrei.
                </>
              ) : (
                "Nu trebuie să vreți același lucru — 3 persoane fac schimbul fără bani."
              )}
            </p>
          </div>

          <button
            type="button"
            className={styles.closeBtn}
            onClick={onInchide}
            aria-label="Închide fereastra de schimb în 3 persoane"
          >
            <IconClose size={16} />
          </button>
        </header>

        {!lantActiv || !nod0 || !nod1 || !nod2 ? (
          <div className={styles.emptyState}>
            <p>
              Sunt necesare cel puțin 3 anunțuri disponibile pentru a construi un
              schimb în 3 persoane.
            </p>
          </div>
        ) : (
          <div className={styles.body}>
            {/* Secțiunea 1 — Hero „Rezultatul tău” */}
            <section className={styles.heroCard} aria-label="Rezultatul tău">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`hero-${nod0.id}-${nod2.id}`}
                  className={styles.heroGrid}
                  initial={prefersReduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: EASE_EXPO }}
                >
                  {/* Stânga: TU DAI */}
                  <div className={styles.heroSide}>
                    <span className={styles.heroEyebrow}>Tu dai</span>
                    <div className={styles.heroItemRow}>
                      {nod0.imagine ? (
                        <img
                          src={nod0.imagine}
                          alt={nod0.titlu}
                          className={styles.heroThumb}
                          loading="lazy"
                        />
                      ) : (
                        <span
                          className={styles.heroThumbFallback}
                          aria-hidden="true"
                        >
                          <IconRecycle size={20} />
                        </span>
                      )}

                      <div className={styles.heroInfo}>
                        <h3 className={styles.heroItemTitle}>{nod0.titlu}</h3>
                        <div className={styles.heroMetaRow}>
                          <span className={styles.heroMetaText}>
                            {nod0.oras}
                          </span>
                          <span className={styles.metaDot} aria-hidden="true">
                            ·
                          </span>
                          <button
                            type="button"
                            className={styles.textActionBtn}
                            onClick={() => handleToggleEdit(0, "hero")}
                            aria-expanded={
                              editTarget?.slot === 0 &&
                              editTarget?.sursa === "hero"
                            }
                          >
                            {editTarget?.slot === 0 &&
                            editTarget?.sursa === "hero"
                              ? "Anulează"
                              : "Schimbă"}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Centru: ⇄ și 0 RON */}
                  <div className={styles.heroCenter} aria-hidden="true">
                    <span className={styles.swapCircle}>
                      <IconSwapArrows />
                    </span>
                    <span className={styles.zeroPill}>
                      {areDiferentaNota ? notaCurata : "0 RON"}
                    </span>
                  </div>

                  {/* Dreapta: TU PRIMEȘTI */}
                  <div className={styles.heroSide}>
                    <span
                      className={`${styles.heroEyebrow} ${styles.heroEyebrowReceive}`}
                    >
                      Tu primești
                    </span>
                    <div className={styles.heroItemRow}>
                      {nod2.imagine ? (
                        <img
                          src={nod2.imagine}
                          alt={nod2.titlu}
                          className={styles.heroThumb}
                          loading="lazy"
                        />
                      ) : (
                        <span
                          className={styles.heroThumbFallback}
                          aria-hidden="true"
                        >
                          <IconRecycle size={20} />
                        </span>
                      )}

                      <div className={styles.heroInfo}>
                        <h3 className={styles.heroItemTitle}>{nod2.titlu}</h3>
                        <div className={styles.heroMetaRow}>
                          <span className={styles.heroMetaText}>
                            de la {nod2.numePersoana} · {nod2.oras}
                          </span>
                          {areLinkCatalog(nod2.id) && (
                            <>
                              <span
                                className={styles.metaDot}
                                aria-hidden="true"
                              >
                                ·
                              </span>
                              <Link
                                to={urlProdus(nod2, {
                                  fortaComunitate:
                                    nod2?.esteAlMeu === false ||
                                    !Array.isArray(toateProdusele) ||
                                    toateProdusele.find(
                                      (p) => String(p.id) === String(nod2.id)
                                    )?.esteAlMeu !== true,
                                })}
                                className={styles.textActionLink}
                                onClick={onInchide}
                              >
                                Vezi anunțul
                              </Link>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>

              {editTarget?.slot === 0 && editTarget?.sursa === "hero" && (
                <div className={styles.heroPickerWrap}>
                  <InlineSlotPicker
                    labelAria="Alege alt obiect pe care îl predai tu"
                    optiuniCatalog={obtineOptiuniPentruSlot(0)}
                    onSelectProdus={(p) => handleInlocuiesteNod(0, p)}
                    onSelectCustom={(t) => handleInlocuiesteCustom(0, t)}
                    onCancel={() => setEditTarget(null)}
                  />
                </div>
              )}
            </section>

            {/* Selector direct „Alege ce vrei să primești” */}
            {(lanturi.length > 1 || Boolean(noduriPersonalizate)) && (
              <section
                className={styles.receivePickerSection}
                aria-label="Alege ce vrei să primești"
              >
                <div className={styles.sectionTopRow}>
                  <span className={styles.sectionEyebrow}>
                    Alege ce vrei să primești
                  </span>
                  {noduriPersonalizate && (
                    <button
                      type="button"
                      className={styles.resetLink}
                      onClick={() => {
                        setNoduriPersonalizate(null);
                        setEditTarget(null);
                        setPropusState(null);
                      }}
                    >
                      Revino la sugestii
                    </button>
                  )}
                </div>

                <div
                  className={styles.receiveStrip}
                  role="tablist"
                  aria-label="Obiecte pe care le poți primi"
                >
                  {lanturi.map((lant, idx) => {
                    const tinta = lant.noduri[2];
                    const isActive = idx === indexSigur && !noduriPersonalizate;
                    return (
                      <button
                        key={lant.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        className={
                          isActive
                            ? `${styles.receiveChip} ${styles.receiveChipActive}`
                            : styles.receiveChip
                        }
                        onClick={() => handleSelectLant(idx)}
                      >
                        {tinta.imagine ? (
                          <img
                            src={tinta.imagine}
                            alt=""
                            className={styles.receiveChipThumb}
                            loading="lazy"
                          />
                        ) : (
                          <span
                            className={styles.receiveChipThumbFallback}
                            aria-hidden="true"
                          >
                            <IconRecycle size={13} />
                          </span>
                        )}
                        <span className={styles.receiveChipLabel}>
                          {tinta.titlu}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Secțiunea 2 — „Cum se face schimbul” (3 rânduri curate) */}
            <section
              className={styles.stepsSection}
              aria-label="Cum se face schimbul"
            >
              <div className={styles.sectionTopRow}>
                <span className={styles.sectionEyebrow}>
                  Cum se face schimbul
                </span>
                <span className={styles.ecoPill}>
                  <IconLeaf size={13} />
                  <span>−{lantActiv.economieCo2} kg CO₂ economisiți</span>
                </span>
              </div>

              <ol className={styles.stepsList}>
                {pasi.map((pas) => {
                  const esteEditat =
                    editTarget?.slot === pas.slot &&
                    editTarget?.sursa === "step";
                  return (
                    <li
                      key={pas.numar}
                      className={
                        esteEditat
                          ? `${styles.stepItem} ${styles.stepItemEditing}`
                          : styles.stepItem
                      }
                    >
                      <div className={styles.stepMainRow}>
                        <span className={styles.stepNumber} aria-hidden="true">
                          {pas.numar}
                        </span>

                        {pas.nod.imagine ? (
                          <img
                            src={pas.nod.imagine}
                            alt=""
                            className={styles.stepThumb}
                            loading="lazy"
                          />
                        ) : (
                          <span
                            className={styles.stepThumbFallback}
                            aria-hidden="true"
                          >
                            <IconRecycle size={15} />
                          </span>
                        )}

                        <p className={styles.stepSentence}>
                          <strong>{pas.actor}</strong> {pas.verb}{" "}
                          <strong className={styles.stepObject}>
                            {pas.nod.titlu}
                          </strong>
                          {pas.nod.esteOfertaPrimita && (
                            <span className={styles.offerBadge}>Ofertă</span>
                          )}{" "}
                          <span className={styles.stepArrow} aria-hidden="true">
                            →
                          </span>{" "}
                          <strong>{pas.destinatar}</strong>
                          {pas.destinatarOras && (
                            <span className={styles.stepCity}>
                              {" "}
                              ({pas.destinatarOras})
                            </span>
                          )}
                        </p>

                        <button
                          type="button"
                          className={styles.stepChangeBtn}
                          onClick={() => handleToggleEdit(pas.slot, "step")}
                          aria-expanded={esteEditat}
                        >
                          {esteEditat ? "Anulează" : "Schimbă"}
                        </button>
                      </div>

                      {esteEditat && (
                        <div className={styles.stepPickerWrap}>
                          <InlineSlotPicker
                            labelAria={pas.etichetaAria}
                            optiuniCatalog={obtineOptiuniPentruSlot(pas.slot)}
                            onSelectProdus={(p) =>
                              handleInlocuiesteNod(pas.slot, p)
                            }
                            onSelectCustom={(t) =>
                              handleInlocuiesteCustom(pas.slot, t)
                            }
                            onCancel={() => setEditTarget(null)}
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>

            {/* Secțiunea 3 — Footer curat, un singur CTA clar */}
            <footer className={styles.footer}>
              {estePropusCurent ? (
                <div
                  className={styles.successBar}
                  role="status"
                  aria-live="polite"
                >
                  <div className={styles.successCopy}>
                    <span className={styles.successIcon} aria-hidden="true">
                      <IconCheck size={15} />
                    </span>
                    <div>
                      <strong>
                        Propunerea a fost trimisă către {nod1.numePersoana} și{" "}
                        {nod2.numePersoana}
                      </strong>
                      <p>
                        Poți urmări confirmările și stabili predarea în
                        conversația de grup.
                      </p>
                    </div>
                  </div>

                  <Link
                    to="/conversatii"
                    state={
                      propusState.convId
                        ? { convId: propusState.convId }
                        : undefined
                    }
                    className={`btn ${styles.convBtn}`}
                    onClick={onInchide}
                  >
                    <span>Deschide conversația de grup</span>
                    <IconArrowRight size={14} />
                  </Link>
                </div>
              ) : (
                <form
                  className={styles.footerForm}
                  onSubmit={handleSubmitPropunere}
                >
                  <div className={styles.noteToggleRow}>
                    <button
                      type="button"
                      className={styles.noteToggleBtn}
                      onClick={() => setArataNota((prev) => !prev)}
                      aria-expanded={arataNota}
                    >
                      {arataNota
                        ? "− Ascunde nota opțională"
                        : notaCurata
                          ? `Notă inclusă (${notaCurata}) · Modifică`
                          : "+ Adaugă notă sau diferență RON"}
                    </button>
                  </div>

                  <AnimatePresence initial={false}>
                    {arataNota && (
                      <motion.div
                        key="optional-note-fields"
                        className={styles.optionalFields}
                        initial={
                          prefersReduced
                            ? false
                            : { opacity: 0, height: 0 }
                        }
                        animate={{ opacity: 1, height: "auto" }}
                        exit={
                          prefersReduced
                            ? { opacity: 0 }
                            : { opacity: 0, height: 0 }
                        }
                        transition={{ duration: 0.2, ease: EASE_EXPO }}
                      >
                        <div className={styles.optionalFieldsInner}>
                          <div className={styles.fieldCol}>
                            <label
                              htmlFor={nameInputId}
                              className={styles.fieldLabel}
                            >
                              Numele tău
                            </label>
                            <input
                              id={nameInputId}
                              type="text"
                              className={styles.textInput}
                              value={numePropunator}
                              onChange={(e) =>
                                setNumePropunator(e.target.value)
                              }
                              placeholder="Opțional (ex: Alex)"
                            />
                          </div>

                          <div className={styles.fieldColWide}>
                            <label
                              htmlFor={noteInputId}
                              className={styles.fieldLabel}
                            >
                              Notă sau diferență
                            </label>
                            <input
                              id={noteInputId}
                              type="text"
                              className={styles.textInput}
                              value={notaExtra}
                              onChange={(e) => setNotaExtra(e.target.value)}
                              placeholder="Ex: +50 RON sau predare în weekend"
                            />
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <button type="submit" className={`btn ${styles.primaryCta}`}>
                    <span>Trimite propunerea celor 2 persoane</span>
                    <span className={styles.ctaNames}>
                      ({nod1.numePersoana} și {nod2.numePersoana})
                    </span>
                  </button>
                </form>
              )}
            </footer>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

export default function BarterTriangleModal({
  deschis,
  lanturi = [],
  toateProdusele = [],
  ofertaInitiala = null,
  onInchide,
  onPropuneLant,
}) {
  const { user } = useAuth();
  const [sessionId, setSessionId] = useState(0);
  const [wasOpen, setWasOpen] = useState(deschis);

  if (deschis !== wasOpen) {
    setWasOpen(deschis);
    if (deschis) {
      setSessionId((prev) => prev + 1);
    }
  }

  return (
    <AnimatePresence>
      {deschis && (
        <BarterModalBody
          key={`${user?.id ?? "guest"}-${sessionId}-${lanturi[0]?.id ?? "empty"}-${ofertaInitiala?.id ?? "base"}`}
          lanturi={lanturi}
          toateProdusele={toateProdusele}
          ofertaInitiala={ofertaInitiala}
          onInchide={onInchide}
          onPropuneLant={onPropuneLant}
        />
      )}
    </AnimatePresence>
  );
}
