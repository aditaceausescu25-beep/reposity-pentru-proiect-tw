import { useCallback, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { cautaSugestiiAdresa, geocodeazaAdresa } from "../api.js";
import { EASE_EXPO } from "../constants.js";
import { IconMapPin, IconSearch } from "./Icons.jsx";
import styles from "./AddressMapPicker.module.css";

const TILE_LIGHT =
  "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
const TILE_DARK =
  "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

const MIN_ZOOM = 6;
const MAX_ZOOM = 19;
const DEFAULT_ZOOM = 12;

const COORDS_IMPLICITE = {
  lat: 44.4268,
  lon: 26.1025,
  displayName: "București, România — introdu orașul și strada ta",
  precizie: "initial",
};

function esteTemaDark() {
  return (
    typeof document !== "undefined" &&
    document.documentElement.getAttribute("data-theme") === "dark"
  );
}

function creeazaTileLayer(dark) {
  return L.tileLayer(dark ? TILE_DARK : TILE_LIGHT, {
    subdomains: "abcd",
    minZoom: MIN_ZOOM,
    maxZoom: 20,
  });
}

function creeazaPinIcon() {
  return L.divIcon({
    className: styles.leafletPinContainer,
    iconSize: [44, 54],
    iconAnchor: [22, 52],
    html: `
      <span class="${styles.radarRing}" aria-hidden="true"></span>
      <span class="${styles.radarRing} ${styles.radarRingDelay}" aria-hidden="true"></span>
      <span class="${styles.pinGroundShadow}" aria-hidden="true"></span>
      <div class="${styles.pin3D}" data-pin-body="true">
        <svg width="44" height="54" viewBox="0 0 44 54" fill="none" class="${styles.pinSvg}" aria-hidden="true">
          <defs>
            <linearGradient id="targLocalPinGrad" x1="8" y1="4" x2="36" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#f28466" />
              <stop offset="48%" stop-color="#c04624" />
              <stop offset="100%" stop-color="#852a11" />
            </linearGradient>
          </defs>
          <path
            d="M22 52C22 52 40 34.8 40 20.5C40 10.3 31.9 2 22 2C12.1 2 4 10.3 4 20.5C4 34.8 22 52 22 52Z"
            fill="url(#targLocalPinGrad)"
            stroke="#ffffff"
            stroke-width="2.5"
          />
          <circle cx="22" cy="20" r="7.5" fill="#ffffff" />
          <circle cx="22" cy="20" r="3.4" fill="#c04624" />
        </svg>
      </div>
    `,
  });
}

function formateazaCoordonate(lat, lon) {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "V";
  return `${Math.abs(lat).toFixed(4)}° ${ns}, ${Math.abs(lon).toFixed(4)}° ${ew}`;
}

export default function AddressMapPicker({
  oras = "",
  onChangeOras,
  adresa = "",
  onChangeAdresa,
}) {
  const [coords, setCoords] = useState(COORDS_IMPLICITE);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [seCauta, setSeCauta] = useState(false);
  const [sugestii, setSugestii] = useState([]);
  const [dropdownDeschis, setDropdownDeschis] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const listboxId = useId();
  const prefersReduced = useReducedMotion();

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markerRef = useRef(null);
  const addressWrapRef = useRef(null);

  const prefersReducedRef = useRef(Boolean(prefersReduced));
  const orasRef = useRef(oras);
  const adresaRef = useRef(adresa);
  const adresaFocusRef = useRef(false);
  const skipNextFetchRef = useRef(false);

  const debounceRef = useRef(null);
  const abortRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    prefersReducedRef.current = Boolean(prefersReduced);
  }, [prefersReduced]);

  useEffect(() => {
    orasRef.current = oras;
    adresaRef.current = adresa;
  }, [oras, adresa]);

  const declanseazaAnimatiePin = useCallback(() => {
    if (prefersReducedRef.current || !markerRef.current) return;
    const markerEl = markerRef.current.getElement();
    const pinBody = markerEl?.querySelector("[data-pin-body='true']");
    if (!pinBody) return;
    pinBody.classList.remove(styles.pinDropping);
    void pinBody.offsetWidth;
    pinBody.classList.add(styles.pinDropping);
  }, []);

  const deplaseazaHartaSiPin = useCallback(
    (lat, lon, targetZoom, animeazaPin = true) => {
      const map = mapRef.current;
      const marker = markerRef.current;
      if (!map || !marker) return;

      const zoomClamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetZoom));
      marker.setLatLng([lat, lon]);
      if (animeazaPin) {
        declanseazaAnimatiePin();
      }

      if (prefersReducedRef.current) {
        map.setView([lat, lon], zoomClamped, { animate: false });
      } else {
        map.flyTo([lat, lon], zoomClamped, {
          duration: 0.9,
          easeLinearity: 0.25,
        });
      }
      setZoom(zoomClamped);
    },
    [declanseazaAnimatiePin]
  );

  // Inițializare Leaflet + sincronizare temă + drag/click pe hartă
  useEffect(() => {
    mountedRef.current = true;
    const container = mapContainerRef.current;
    if (!container) return undefined;

    const map = L.map(container, {
      center: [COORDS_IMPLICITE.lat, COORDS_IMPLICITE.lon],
      zoom: DEFAULT_ZOOM,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      zoomControl: false,
      attributionControl: false,
    });
    mapRef.current = map;

    let temaDarkCurenta = esteTemaDark();
    const tileLayer = creeazaTileLayer(temaDarkCurenta).addTo(map);
    tileLayerRef.current = tileLayer;

    const marker = L.marker([COORDS_IMPLICITE.lat, COORDS_IMPLICITE.lon], {
      icon: creeazaPinIcon(),
      draggable: true,
      autoPan: true,
      title: "Trage pin-ul pentru a ajusta poziția exactă",
    }).addTo(map);
    markerRef.current = marker;

    function aplicaPozitieManuala(latlng) {
      if (!mountedRef.current) return;
      const lat = Number(latlng.lat.toFixed(5));
      const lon = Number(latlng.lng.toFixed(5));
      marker.setLatLng([lat, lon]);
      declanseazaAnimatiePin();

      const adresaCurenta = [adresaRef.current.trim(), orasRef.current.trim()]
        .filter(Boolean)
        .join(", ");

      setCoords({
        lat,
        lon,
        displayName: adresaCurenta || "Poziție ajustată manual pe hartă",
        precizie: "manual",
      });
    }

    map.on("click", (e) => {
      aplicaPozitieManuala(e.latlng);
    });

    marker.on("dragend", (e) => {
      aplicaPozitieManuala(e.target.getLatLng());
    });

    map.on("zoomend", () => {
      if (mountedRef.current) {
        setZoom(map.getZoom());
      }
    });

    const themeObserver = new MutationObserver(() => {
      const darkNou = esteTemaDark();
      if (darkNou === temaDarkCurenta || !mapRef.current) return;
      temaDarkCurenta = darkNou;

      if (tileLayerRef.current) {
        tileLayerRef.current.remove();
      }
      tileLayerRef.current = creeazaTileLayer(darkNou).addTo(mapRef.current);
    });

    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    const invalidateTimer = setTimeout(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize({ animate: false });
      }
    }, 320);

    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        if (mapRef.current) {
          mapRef.current.invalidateSize({ animate: false });
        }
      });
      resizeObserver.observe(container);
    }

    return () => {
      mountedRef.current = false;
      clearTimeout(invalidateTimer);
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      themeObserver.disconnect();
      map.off();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markerRef.current = null;
    };
  }, [declanseazaAnimatiePin]);

  // Închidere dropdown la click în afară
  useEffect(() => {
    function handleOutsideClick(e) {
      if (
        addressWrapRef.current &&
        !addressWrapRef.current.contains(e.target)
      ) {
        setDropdownDeschis(false);
        setActiveIndex(-1);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  // Autocomplete live cu debounce 450ms + AbortController
  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return undefined;
    }

    const orasCurat = oras.trim();
    const adresaCurata = adresa.trim();
    if (orasCurat.length < 2 && adresaCurata.length < 2) {
      return undefined;
    }

    debounceRef.current = setTimeout(async () => {
      debounceRef.current = null;

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setSeCauta(true);

      try {
        const lista = await cautaSugestiiAdresa(
          orasCurat,
          adresaCurata,
          controller.signal
        );
        if (!mountedRef.current || controller.signal.aborted) return;

        if (lista.length > 0) {
          setSugestii(lista);
          setActiveIndex(-1);
          if (adresaFocusRef.current && adresaCurata.length >= 2) {
            setDropdownDeschis(true);
          }

          const prima = lista[0];
          setCoords(prima);
          deplaseazaHartaSiPin(
            prima.lat,
            prima.lon,
            adresaCurata ? 16 : 12,
            true
          );
          return;
        }

        setSugestii([]);
        setDropdownDeschis(false);

        const rezultat = await geocodeazaAdresa(
          orasCurat,
          adresaCurata,
          controller.signal
        );
        if (!mountedRef.current || controller.signal.aborted) return;

        setCoords(rezultat);
        const areAdresaExacta =
          Boolean(adresaCurata) &&
          rezultat.precizie !== "tara" &&
          rezultat.precizie !== "oras";
        deplaseazaHartaSiPin(
          rezultat.lat,
          rezultat.lon,
          areAdresaExacta ? 16 : 12,
          true
        );
      } catch (err) {
        if (err?.name === "AbortError") return;
      } finally {
        if (mountedRef.current && abortRef.current === controller) {
          setSeCauta(false);
        }
      }
    }, 450);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, [oras, adresa, deplaseazaHartaSiPin]);

  async function handleCautaAcum() {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
    }

    setDropdownDeschis(false);
    setActiveIndex(-1);

    const controller = new AbortController();
    abortRef.current = controller;
    setSeCauta(true);

    try {
      const rezultat = await geocodeazaAdresa(oras, adresa, controller.signal);
      if (!mountedRef.current || controller.signal.aborted) return;

      setCoords(rezultat);
      const areAdresaExacta =
        Boolean(adresa.trim()) &&
        rezultat.precizie !== "tara" &&
        rezultat.precizie !== "oras";
      deplaseazaHartaSiPin(
        rezultat.lat,
        rezultat.lon,
        areAdresaExacta ? 17 : 12,
        true
      );
    } catch (err) {
      if (err?.name === "AbortError") return;
    } finally {
      if (mountedRef.current && abortRef.current === controller) {
        setSeCauta(false);
      }
    }
  }

  function handleSelecteazaSugestie(sugestie) {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    const schimbaOras =
      Boolean(sugestie.orasDetectat) && sugestie.orasDetectat !== oras;
    const schimbaAdresa =
      Boolean(sugestie.adresaDetectata) && sugestie.adresaDetectata !== adresa;

    if (schimbaOras || schimbaAdresa) {
      skipNextFetchRef.current = true;
    }
    if (schimbaOras && onChangeOras) {
      onChangeOras(sugestie.orasDetectat);
    }
    if (schimbaAdresa && onChangeAdresa) {
      onChangeAdresa(sugestie.adresaDetectata);
    }

    setSugestii([]);
    setDropdownDeschis(false);
    setActiveIndex(-1);
    setSeCauta(false);

    setCoords({
      lat: sugestie.lat,
      lon: sugestie.lon,
      displayName: sugestie.displayName,
      precizie: "exact",
    });
    deplaseazaHartaSiPin(sugestie.lat, sugestie.lon, 17, true);
  }

  function handleOrasChange(val) {
    if (onChangeOras) onChangeOras(val);
    if (!val.trim() && !adresa.trim()) {
      setSugestii([]);
      setDropdownDeschis(false);
    }
  }

  function handleAdresaChange(val) {
    if (onChangeAdresa) onChangeAdresa(val);
    if (val.trim().length < 2) {
      setSugestii([]);
      setDropdownDeschis(false);
      setActiveIndex(-1);
    }
  }

  function handleAdresaKeyDown(e) {
    if (e.key === "ArrowDown") {
      if (arataDropdown) {
        e.preventDefault();
        setActiveIndex((idx) => (idx + 1) % sugestii.length);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      if (arataDropdown) {
        e.preventDefault();
        setActiveIndex((idx) => (idx <= 0 ? sugestii.length - 1 : idx - 1));
      }
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (arataDropdown && activeIndex >= 0 && sugestii[activeIndex]) {
        handleSelecteazaSugestie(sugestii[activeIndex]);
      } else {
        handleCautaAcum();
      }
      return;
    }
    if (e.key === "Escape") {
      setDropdownDeschis(false);
      setActiveIndex(-1);
    }
  }

  function handleZoomIn() {
    if (!mapRef.current) return;
    mapRef.current.zoomIn();
  }

  function handleZoomOut() {
    if (!mapRef.current) return;
    mapRef.current.zoomOut();
  }

  const arataDropdown =
    dropdownDeschis && sugestii.length > 0 && adresa.trim().length >= 2;

  const etichetaPrecizie =
    coords.precizie === "manual"
      ? "Poziție ajustată manual pe hartă"
      : coords.precizie === "exact"
        ? "Adresă localizată"
        : coords.precizie === "estimat-local"
          ? "Zonă estimată"
          : coords.precizie === "oras"
            ? "Centru oraș"
            : "Previzualizare hartă";

  const adresaAfisata =
    coords.precizie === "initial" && (oras.trim() || adresa.trim())
      ? [adresa.trim(), oras.trim()].filter(Boolean).join(", ")
      : coords.displayName;

  return (
    <div className={styles.wrapper}>
      <div className={styles.headerBlock}>
        <span className={styles.eyebrow}>Pasul 2 din 3 • Livrare</span>
        <h2>Unde livrăm sau unde ne întâlnim?</h2>
        <p className={styles.subtitle}>
          Introdu orașul și adresa completă, alege o sugestie din listă sau mută
          pin-ul 3D direct pe hartă.
        </p>
      </div>

      <div className={styles.fieldsGrid}>
        <label className={styles.fieldLabel}>
          <span>Oraș / Localitate</span>
          <input
            type="text"
            className={styles.textInput}
            value={oras}
            onChange={(e) => handleOrasChange(e.target.value)}
            placeholder="Ex: București, Cluj-Napoca, Brașov"
            autoComplete="address-level2"
          />
        </label>

        <div className={styles.addressFieldWrap} ref={addressWrapRef}>
          <label className={styles.fieldLabel} htmlFor={`${listboxId}-input`}>
            <span>Adresă completă (stradă, număr)</span>
          </label>

          <div className={styles.addressRow}>
            <div className={styles.inputAnchor}>
              <input
                id={`${listboxId}-input`}
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={arataDropdown}
                aria-controls={listboxId}
                aria-activedescendant={
                  arataDropdown && activeIndex >= 0
                    ? `${listboxId}-opt-${activeIndex}`
                    : undefined
                }
                className={styles.textInput}
                value={adresa}
                onChange={(e) => handleAdresaChange(e.target.value)}
                onFocus={() => {
                  adresaFocusRef.current = true;
                  if (sugestii.length > 0 && adresa.trim().length >= 2) {
                    setDropdownDeschis(true);
                  }
                }}
                onBlur={() => {
                  adresaFocusRef.current = false;
                }}
                onKeyDown={handleAdresaKeyDown}
                placeholder="Ex: Calea Victoriei 120, Bl. A, Ap. 12"
                autoComplete="street-address"
              />

              <AnimatePresence>
                {arataDropdown && (
                  <motion.ul
                    id={listboxId}
                    role="listbox"
                    aria-label="Sugestii de adrese din România"
                    className={styles.suggestionsMenu}
                    initial={
                      prefersReduced
                        ? { opacity: 1 }
                        : { opacity: 0, y: -6, scale: 0.99 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      prefersReduced
                        ? { opacity: 0 }
                        : { opacity: 0, y: -4, scale: 0.99 }
                    }
                    transition={{
                      duration: prefersReduced ? 0.01 : 0.18,
                      ease: EASE_EXPO,
                    }}
                  >
                    {sugestii.map((sug, idx) => {
                      const esteActiv = idx === activeIndex;
                      const titluPrincipal =
                        sug.adresaDetectata || sug.displayName;
                      return (
                        <li
                          key={sug.id}
                          id={`${listboxId}-opt-${idx}`}
                          role="option"
                          aria-selected={esteActiv}
                          className={`${styles.suggestionItem} ${
                            esteActiv ? styles.suggestionItemActive : ""
                          }`}
                          onMouseDown={(e) => e.preventDefault()}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handleSelecteazaSugestie(sug)}
                        >
                          <span
                            className={styles.suggestionIcon}
                            aria-hidden="true"
                          >
                            <IconMapPin size={14} />
                          </span>
                          <span className={styles.suggestionBody}>
                            <strong className={styles.suggestionPrimary}>
                              {titluPrincipal}
                            </strong>
                            <span className={styles.suggestionSecondary}>
                              {sug.displayName}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              className={styles.locateBtn}
              onClick={handleCautaAcum}
              disabled={seCauta}
            >
              <IconSearch size={15} />
              <span>Caută pe hartă</span>
            </button>
          </div>
        </div>
      </div>

      {/* Hartă interactivă Leaflet + CartoDB + Pin 3D mobil */}
      <div
        className={styles.mapFrame}
        data-lenis-prevent
        role="region"
        aria-label="Hartă interactivă cu pin mobil pe adresa de livrare"
      >
        <div
          ref={mapContainerRef}
          className={styles.leafletHost}
          data-lenis-prevent
        />

        <div className={styles.mapVignette} aria-hidden="true" />

        {/* Status top-left */}
        <div className={styles.topLeftOverlay} aria-live="polite">
          {seCauta ? (
            <span
              className={`${styles.statusPill} ${styles.statusPillLoading}`}
            >
              <span className={styles.spinnerDot} aria-hidden="true" />
              <span>Se localizează adresa...</span>
            </span>
          ) : (
            <span
              className={`${styles.statusPill} ${
                coords.precizie === "manual" ? styles.statusPillManual : ""
              }`}
            >
              <IconMapPin size={13} />
              <span>{etichetaPrecizie}</span>
            </span>
          )}
        </div>

        {/* Controale Zoom discrete + / − */}
        <div
          className={styles.zoomControls}
          role="group"
          aria-label="Control zoom hartă"
        >
          <button
            type="button"
            className={styles.zoomBtn}
            onClick={handleZoomIn}
            disabled={zoom >= MAX_ZOOM}
            aria-label="Mărește harta"
            title="Mărește harta"
          >
            +
          </button>
          <span className={styles.zoomLevel} aria-hidden="true">
            {zoom}×
          </span>
          <button
            type="button"
            className={styles.zoomBtn}
            onClick={handleZoomOut}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Micșorează harta"
            title="Micșorează harta"
          >
            −
          </button>
        </div>

        {/* Etichetă flotantă cu adresa găsită și coordonatele GPS */}
        <div className={styles.floatingCard}>
          <div className={styles.floatingPinBadge} aria-hidden="true">
            <IconMapPin size={15} />
          </div>
          <div className={styles.floatingText}>
            <strong className={styles.floatingAddress} title={adresaAfisata}>
              {adresaAfisata}
            </strong>
            <div className={styles.floatingMeta}>
              <span className={styles.coordsText}>
                {formateazaCoordonate(coords.lat, coords.lon)}
              </span>
              <span className={styles.attribution}>
                <span className={styles.attributionHint}>
                  Click sau trage pin-ul ·{" "}
                </span>
                © OpenStreetMap · CARTO
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
