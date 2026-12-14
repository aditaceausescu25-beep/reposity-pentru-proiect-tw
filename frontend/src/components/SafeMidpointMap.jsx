import { useCallback, useEffect, useId, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { geocodeazaAdresa } from "../api.js";
import { IconCheck, IconMapPin, IconSearch } from "./Icons.jsx";
import styles from "./SafeMidpointMap.module.css";

const TILE_LIGHT =
  "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
const TILE_DARK =
  "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

const DEFAULT_CENTER = [44.4268, 26.1025];
const DEFAULT_ZOOM = 11;

function esteTemaDark() {
  return (
    typeof document !== "undefined" &&
    document.documentElement.getAttribute("data-theme") === "dark"
  );
}

function preferaMiscareRedusa() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function creeazaTileLayer(dark) {
  return L.tileLayer(dark ? TILE_DARK : TILE_LIGHT, {
    subdomains: "abcd",
    minZoom: 5,
    maxZoom: 19,
  });
}

function obtineCuloareLinie(dark) {
  return dark ? "#d4ae6a" : "#8c6228";
}

function calculeazaDistantaHaversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function formateazaCoordonate(lat, lon) {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "V";
  return `${Math.abs(lat).toFixed(4)}° ${ns}, ${Math.abs(lon).toFixed(4)}° ${ew}`;
}

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function creeazaPinStandard(classNameTip) {
  return L.divIcon({
    className: `${styles.pinWrapper} ${classNameTip}`,
    iconSize: [30, 36],
    iconAnchor: [15, 34],
    tooltipAnchor: [0, -32],
    html: `
      <svg width="30" height="36" viewBox="0 0 30 36" fill="none" class="${styles.pinSvg}" aria-hidden="true">
        <path
          d="M15 34.5C15 34.5 27 23.4 27 13.8C27 7 21.6 1.5 15 1.5C8.4 1.5 3 7 3 13.8C3 23.4 15 34.5 15 34.5Z"
          fill="currentColor"
          stroke="#ffffff"
          stroke-width="2.2"
        />
        <circle cx="15" cy="13.5" r="4.5" fill="#ffffff" />
      </svg>
    `,
  });
}

function creeazaPinMidpoint() {
  return L.divIcon({
    className: styles.pinMidpointWrap,
    iconSize: [38, 46],
    iconAnchor: [19, 44],
    tooltipAnchor: [0, -42],
    html: `
      <span class="${styles.pinMidpointPulse}" aria-hidden="true"></span>
      <svg width="38" height="46" viewBox="0 0 38 46" fill="none" class="${styles.pinMidpointSvg}" aria-hidden="true">
        <path
          d="M19 44C19 44 34 29.8 34 17.5C34 9 27.3 2 19 2C10.7 2 4 9 4 17.5C4 29.8 19 44 19 44Z"
          fill="currentColor"
          stroke="#ffffff"
          stroke-width="2.4"
        />
        <circle cx="19" cy="17.2" r="6.5" fill="#ffffff" />
        <circle cx="19" cy="17.2" r="2.8" fill="currentColor" />
      </svg>
    `,
  });
}

export default function SafeMidpointMap({
  zonaAnunt = "",
  zonaInitialaUtilizator = "",
  onSelectMidpoint,
  compact = false,
}) {
  const [zonaTa, setZonaTa] = useState("");
  const [zonaEditata, setZonaEditata] = useState(false);
  const [seCalculeaza, setSeCalculeaza] = useState(false);
  const [eroare, setEroare] = useState("");
  const [rezultat, setRezultat] = useState(null);
  const [selectat, setSelectat] = useState(false);

  const valoareZonaTa = zonaEditata
    ? zonaTa
    : zonaInitialaUtilizator || zonaTa;

  const inputId = useId();
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const layersGroupRef = useRef(null);
  const polylineRef = useRef(null);
  const abortRef = useRef(null);
  const initAbortRef = useRef(null);
  const mountedRef = useRef(true);
  const selectTimerRef = useRef(null);

  const deseneazaPeHarta = useCallback((punctAnunt, punctUser, midpoint) => {
    const map = mapRef.current;
    const group = layersGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    polylineRef.current = null;

    const boundsPoints = [];

    if (punctAnunt) {
      const m1 = L.marker([punctAnunt.lat, punctAnunt.lon], {
        icon: creeazaPinStandard(styles.pinAnunt),
      }).bindTooltip(`Zona anunțului: ${escapeHtml(punctAnunt.eticheta)}`, {
        direction: "top",
      });
      m1.addTo(group);
      boundsPoints.push([punctAnunt.lat, punctAnunt.lon]);
    }

    if (punctUser) {
      const m2 = L.marker([punctUser.lat, punctUser.lon], {
        icon: creeazaPinStandard(styles.pinUtilizator),
      }).bindTooltip(`Zona ta: ${escapeHtml(punctUser.eticheta)}`, {
        direction: "top",
      });
      m2.addTo(group);
      boundsPoints.push([punctUser.lat, punctUser.lon]);
    }

    if (punctAnunt && punctUser && midpoint) {
      const line = L.polyline(
        [
          [punctAnunt.lat, punctAnunt.lon],
          [midpoint.lat, midpoint.lon],
          [punctUser.lat, punctUser.lon],
        ],
        {
          color: obtineCuloareLinie(esteTemaDark()),
          weight: 2.5,
          opacity: 0.85,
          dashArray: "6 7",
        }
      );
      line.addTo(group);
      polylineRef.current = line;

      const mMid = L.marker([midpoint.lat, midpoint.lon], {
        icon: creeazaPinMidpoint(),
        zIndexOffset: 300,
      }).bindTooltip(
        `Punct echitabil de întâlnire (${midpoint.distantaKm} km total)`,
        { direction: "top" }
      );
      mMid.addTo(group);
      boundsPoints.push([midpoint.lat, midpoint.lon]);
    }

    const reduceMotion = preferaMiscareRedusa();
    if (boundsPoints.length >= 2) {
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds, {
        padding: compact ? [32, 32] : [48, 48],
        maxZoom: 15,
        animate: !reduceMotion,
      });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 13, { animate: !reduceMotion });
    }
  }, [compact]);

  // Inițializare hartă Leaflet + sincronizare temă light/dark + cleanup complet
  useEffect(() => {
    mountedRef.current = true;
    const container = mapContainerRef.current;
    if (!container) return undefined;

    const map = L.map(container, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      minZoom: 5,
      maxZoom: 19,
      zoomControl: false,
      attributionControl: false,
    });
    mapRef.current = map;

    let temaDarkCurenta = esteTemaDark();
    tileLayerRef.current = creeazaTileLayer(temaDarkCurenta).addTo(map);
    layersGroupRef.current = L.layerGroup().addTo(map);

    const themeObserver = new MutationObserver(() => {
      const darkNou = esteTemaDark();
      if (darkNou === temaDarkCurenta || !mapRef.current) return;
      temaDarkCurenta = darkNou;

      if (tileLayerRef.current) {
        tileLayerRef.current.remove();
      }
      tileLayerRef.current = creeazaTileLayer(darkNou).addTo(mapRef.current);

      if (polylineRef.current) {
        polylineRef.current.setStyle({ color: obtineCuloareLinie(darkNou) });
      }
    });

    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    const invalidateTimer = setTimeout(() => {
      if (mapRef.current) {
        mapRef.current.invalidateSize({ animate: false });
      }
    }, 240);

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
      if (selectTimerRef.current) {
        clearTimeout(selectTimerRef.current);
        selectTimerRef.current = null;
      }
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      if (initAbortRef.current) {
        initAbortRef.current.abort();
        initAbortRef.current = null;
      }
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      themeObserver.disconnect();
      map.off();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      layersGroupRef.current = null;
      polylineRef.current = null;
    };
  }, []);

  const ruleazaCalculMidpoint = useCallback(
    async (zonaUserRaw) => {
      const zonaAnuntCurata = String(zonaAnunt ?? "").trim();
      const zonaUserCurata = String(zonaUserRaw ?? "").trim();

      if (!zonaAnuntCurata) {
        setEroare("Zona anunțului nu este specificată.");
        return;
      }
      if (zonaUserCurata.length < 2) {
        setEroare("Introdu zona sau cartierul tău (minim 2 caractere).");
        return;
      }

      if (initAbortRef.current) {
        initAbortRef.current.abort();
        initAbortRef.current = null;
      }
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setEroare("");
      setSelectat(false);
      setSeCalculeaza(true);

      try {
        const [geoAnunt, geoUser] = await Promise.all([
          geocodeazaAdresa("", zonaAnuntCurata, controller.signal),
          geocodeazaAdresa("", zonaUserCurata, controller.signal),
        ]);

        if (!mountedRef.current || controller.signal.aborted) return;

        const latMid = Number(((geoAnunt.lat + geoUser.lat) / 2).toFixed(5));
        const lonMid = Number(((geoAnunt.lon + geoUser.lon) / 2).toFixed(5));
        const distantaKm = calculeazaDistantaHaversineKm(
          geoAnunt.lat,
          geoAnunt.lon,
          geoUser.lat,
          geoUser.lon
        );

        const label = `Punct echitabil între ${zonaAnuntCurata} și ${zonaUserCurata}`;
        const midpoint = {
          label,
          lat: latMid,
          lon: lonMid,
          distantaKm,
          zonaAnunt: zonaAnuntCurata,
          zonaUser: zonaUserCurata,
        };

        setRezultat(midpoint);
        deseneazaPeHarta(
          { lat: geoAnunt.lat, lon: geoAnunt.lon, eticheta: zonaAnuntCurata },
          { lat: geoUser.lat, lon: geoUser.lon, eticheta: zonaUserCurata },
          midpoint
        );
      } catch (err) {
        if (err?.name === "AbortError") return;
        if (mountedRef.current) {
          setEroare("Nu am putut calcula punctul de întâlnire acum. Încearcă din nou.");
        }
      } finally {
        if (mountedRef.current && abortRef.current === controller) {
          setSeCalculeaza(false);
        }
      }
    },
    [zonaAnunt, deseneazaPeHarta]
  );

  // Poziționare inițială pe zona anunțului (sau calcul direct dacă zonaInitialaUtilizator există)
  useEffect(() => {
    const zonaAnuntCurata = String(zonaAnunt ?? "").trim();
    const zonaInitCurata = String(zonaInitialaUtilizator ?? "").trim();
    if (!zonaAnuntCurata) return undefined;

    const controller = new AbortController();
    initAbortRef.current = controller;

    async function localizeazaInitial() {
      try {
        if (zonaInitCurata.length >= 2) {
          const [geoAnunt, geoUser] = await Promise.all([
            geocodeazaAdresa("", zonaAnuntCurata, controller.signal),
            geocodeazaAdresa("", zonaInitCurata, controller.signal),
          ]);
          if (!mountedRef.current || controller.signal.aborted) return;

          const latMid = Number(((geoAnunt.lat + geoUser.lat) / 2).toFixed(5));
          const lonMid = Number(((geoAnunt.lon + geoUser.lon) / 2).toFixed(5));
          const distantaKm = calculeazaDistantaHaversineKm(
            geoAnunt.lat,
            geoAnunt.lon,
            geoUser.lat,
            geoUser.lon
          );
          const midpoint = {
            label: `Punct echitabil între ${zonaAnuntCurata} și ${zonaInitCurata}`,
            lat: latMid,
            lon: lonMid,
            distantaKm,
            zonaAnunt: zonaAnuntCurata,
            zonaUser: zonaInitCurata,
          };
          setRezultat(midpoint);
          deseneazaPeHarta(
            { lat: geoAnunt.lat, lon: geoAnunt.lon, eticheta: zonaAnuntCurata },
            { lat: geoUser.lat, lon: geoUser.lon, eticheta: zonaInitCurata },
            midpoint
          );
          return;
        }

        const geoAnunt = await geocodeazaAdresa("", zonaAnuntCurata, controller.signal);
        if (!mountedRef.current || controller.signal.aborted) return;
        deseneazaPeHarta(
          { lat: geoAnunt.lat, lon: geoAnunt.lon, eticheta: zonaAnuntCurata },
          null,
          null
        );
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }

    localizeazaInitial();
    return () => {
      controller.abort();
      if (initAbortRef.current === controller) {
        initAbortRef.current = null;
      }
    };
  }, [zonaAnunt, zonaInitialaUtilizator, deseneazaPeHarta]);

  function handleSubmit(e) {
    e.preventDefault();
    ruleazaCalculMidpoint(valoareZonaTa);
  }

  function handleUseMidpoint() {
    if (!rezultat || !onSelectMidpoint) return;
    onSelectMidpoint({
      label: rezultat.label,
      lat: rezultat.lat,
      lon: rezultat.lon,
      distantaKm: rezultat.distantaKm,
    });
    setSelectat(true);
    if (selectTimerRef.current) clearTimeout(selectTimerRef.current);
    selectTimerRef.current = setTimeout(() => setSelectat(false), 2400);
  }

  const distantaFiecare = rezultat
    ? Math.round((rezultat.distantaKm / 2) * 10) / 10
    : 0;

  return (
    <section
      className={`${styles.wrapper} ${compact ? styles.wrapperCompact : ""}`}
      aria-label="Calculator punct de întâlnire echitabil pe hartă"
    >
      <header className={styles.header}>
        <div className={styles.headerText}>
          <span className={styles.eyebrow}>
            <IconMapPin size={13} />
            Întâlnire echitabilă
          </span>
          <h3 className={styles.title}>Punct de întâlnire la jumătatea distanței</h3>
          {!compact && (
            <p className={styles.subtitle}>
              Introdu zona ta pentru a găsi un punct de predare sigur între tine și{" "}
              <strong>{zonaAnunt || "zona anunțului"}</strong>.
            </p>
          )}
        </div>
      </header>

      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.field}>
          <label className={styles.fieldLabel} htmlFor={inputId}>
            Zona / cartierul tău
          </label>
          <input
            id={inputId}
            type="text"
            className={styles.input}
            value={valoareZonaTa}
            onChange={(e) => {
              setZonaEditata(true);
              setZonaTa(e.target.value);
              if (eroare) setEroare("");
            }}
            placeholder="Ex: Drumul Taberei, București sau Mănăștur, Cluj"
            autoComplete="off"
          />
        </div>

        <button
          type="submit"
          className={styles.calcBtn}
          disabled={seCalculeaza}
        >
          <IconSearch size={15} />
          <span>{seCalculeaza ? "Se calculează..." : "Calculează mijlocul"}</span>
        </button>
      </form>

      {eroare && (
        <p className={styles.errorMsg} role="alert">
          {eroare}
        </p>
      )}

      <div
        className={styles.mapFrame}
        data-lenis-prevent
        role="region"
        aria-label="Hartă interactivă cu zona anunțului, zona ta și punctul echitabil de întâlnire"
      >
        <div
          ref={mapContainerRef}
          className={styles.leafletHost}
          data-lenis-prevent
        />

        <div className={styles.mapLegend} aria-hidden="true">
          <span className={styles.legendPill}>
            <span className={styles.dotAnunt} />
            Anunț
          </span>
          {rezultat && (
            <>
              <span className={styles.legendPill}>
                <span className={styles.dotUtilizator} />
                Zona ta
              </span>
              <span className={styles.legendPill}>
                <span className={styles.dotMidpoint} />
                Punct echitabil
              </span>
            </>
          )}
        </div>

        <span className={styles.attribution}>© OpenStreetMap · CARTO</span>
      </div>

      {rezultat && (
        <div className={styles.resultBar} aria-live="polite">
          <div className={styles.resultInfo}>
            <span className={styles.resultTitle}>
              <IconMapPin size={15} className={styles.resultIcon} />
              <span>{rezultat.label}</span>
            </span>
            <div className={styles.resultMeta}>
              <span className={styles.distanceBadge}>
                {rezultat.distantaKm} km total · ~{distantaFiecare} km / persoană
              </span>
              <span>{formateazaCoordonate(rezultat.lat, rezultat.lon)}</span>
            </div>
          </div>

          {onSelectMidpoint && (
            <button
              type="button"
              className={`${styles.selectBtn} ${selectat ? styles.selectBtnSelected : ""}`}
              onClick={handleUseMidpoint}
            >
              {selectat ? <IconCheck size={14} /> : <IconMapPin size={14} />}
              <span>{selectat ? "Punct selectat" : "Folosește acest punct"}</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
