import {
  calculeazaImpactEco,
  detecteazaJudet,
  extragePret,
} from "../constants.js";

const VALOARE_CATEGORIE = {
  "Educație & Lectură": 85,
  "Casă & Bucătărie": 145,
  "Modă circulară": 175,
  "Outdoor & Sport": 210,
  "Muzică & Hobby": 310,
  Electrocasnice: 240,
  Mobilier: 320,
  Electronice: 290,
  Mobilitate: 380,
  "Obiect reutilizat": 170,
};

const PRENUME_COMUNITATE = [
  "Andrei",
  "Maria",
  "Radu",
  "Elena",
  "Vlad",
  "Ioana",
  "Mihai",
  "Daria",
  "Ștefan",
  "Ana",
];

const REGIUNI_APROPIATE = {
  bucuresti: "sud",
  ilfov: "sud",
  prahova: "sud",
  dambovita: "sud",
  arges: "sud",
  giurgiu: "sud",
  calarasi: "sud",
  brasov: "centru",
  sibiu: "centru",
  mures: "centru",
  alba: "centru",
  covasna: "centru",
  harghita: "centru",
  cluj: "nordvest",
  bihor: "nordvest",
  salaj: "nordvest",
  maramures: "nordvest",
  bistritanasaud: "nordvest",
  satumare: "nordvest",
  timis: "vest",
  arad: "vest",
  hunedoara: "vest",
  carasseverin: "vest",
  iasi: "est",
  bacau: "est",
  neamt: "est",
  suceava: "est",
  vaslui: "est",
  botosani: "est",
  galati: "sudest",
  braila: "sudest",
  constanta: "sudest",
  tulcea: "sudest",
  vrancea: "sudest",
  buzau: "sudest",
  dolj: "sudvest",
  gorj: "sudvest",
  olt: "sudvest",
  valcea: "sudvest",
  mehedinti: "sudvest",
};

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function estimeazaCategorieSchimb(produs) {
  const text = normalizeText(`${produs?.titlu ?? ""} ${produs?.descriere ?? ""}`);
  if (/chitar|pian|vioar|instrument|boxa|casti|vinil/.test(text)) {
    return "Muzică & Hobby";
  }
  if (/rucsac|munte|cort|skate|role|schi|camping|drumet/.test(text)) {
    return "Outdoor & Sport";
  }
  if (/bibliotec|dulap|raft|scaun|masa|birou|canapea|pat|lustr|lampa/.test(text)) {
    return "Mobilier";
  }
  if (/espressor|expresor|cafea|aspirator|cuptor|frigider|electrocasnic/.test(text)) {
    return "Electrocasnice";
  }
  return calculeazaImpactEco(produs).categorie;
}

function estimeazaValoareRon(produs, categorie) {
  const pret = extragePret(produs);
  if (pret > 0) return pret;
  return VALOARE_CATEGORIE[categorie] ?? 170;
}

function scurteazaTitlu(titlu, maxLen = 28) {
  const curat = String(titlu ?? "Obiect").trim();
  if (curat.length <= maxLen) return curat;
  return `${curat.slice(0, maxLen - 1).trim()}…`;
}

function hashDeterministic(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function extrageOras(zona) {
  const brut = String(zona ?? "").split(",")[0].trim();
  return brut || "Local";
}

function esteNumePlaceholder(nume) {
  const norm = normalizeText(nume).trim();
  if (!norm) return true;
  return (
    norm.startsWith("membru ") ||
    norm.startsWith("participant ") ||
    norm === "membru" ||
    norm === "vecin"
  );
}

function alegePrenumeDeterministic(cheieSeed, numeExcluse = []) {
  const excluseNorm = new Set(
    numeExcluse.map((n) => normalizeText(n).trim()).filter(Boolean)
  );
  const startIdx =
    hashDeterministic(String(cheieSeed || "targ-local")) %
    PRENUME_COMUNITATE.length;

  for (let offset = 0; offset < PRENUME_COMUNITATE.length; offset += 1) {
    const candidat =
      PRENUME_COMUNITATE[(startIdx + offset) % PRENUME_COMUNITATE.length];
    if (!excluseNorm.has(normalizeText(candidat))) {
      return candidat;
    }
  }
  return PRENUME_COMUNITATE[startIdx];
}

function rezolvaNumePersoana(nod, numeExcluse = []) {
  const autorCurat = String(nod?.autor ?? "").trim();
  const excluseNorm = new Set(
    numeExcluse.map((n) => normalizeText(n).trim()).filter(Boolean)
  );

  if (
    autorCurat &&
    !esteNumePlaceholder(autorCurat) &&
    normalizeText(autorCurat) !== "tu" &&
    !excluseNorm.has(normalizeText(autorCurat))
  ) {
    return autorCurat;
  }

  return alegePrenumeDeterministic(
    `${nod?.id ?? ""}|${nod?.titlu ?? ""}`,
    numeExcluse
  );
}

/**
 * Curăță numele unui participant salvat în `localStorage` (inclusiv conversații vechi cu „Membru B”).
 */
export function curataNumeParticipant(participant, idx = 0, numeExcluse = []) {
  if (idx === 0 || participant?.rol === "A") {
    const raw = String(participant?.nume ?? "").trim();
    if (!raw || esteNumePlaceholder(raw)) return "Tu";
    return raw;
  }

  const raw = String(participant?.nume ?? "").trim();
  const excluseNorm = new Set(
    numeExcluse.map((n) => normalizeText(n).trim()).filter(Boolean)
  );

  if (
    raw &&
    !esteNumePlaceholder(raw) &&
    normalizeText(raw) !== "tu" &&
    !excluseNorm.has(normalizeText(raw))
  ) {
    return raw;
  }

  return alegePrenumeDeterministic(
    `${participant?.produsId ?? idx}|${participant?.titlu ?? ""}|${participant?.rol ?? idx}`,
    numeExcluse
  );
}

function construiesteNod(produs, flexibil) {
  const eco = calculeazaImpactEco(produs);
  const categorie = produs?.categorie ?? estimeazaCategorieSchimb(produs);
  const valoareEstimata =
    typeof produs?.valoareEstimata === "number" && produs.valoareEstimata > 0
      ? produs.valoareEstimata
      : estimeazaValoareRon(produs, categorie);
  const judet = produs?.judet ?? detecteazaJudet(produs?.zona);
  const esteOfertaPrimita = Boolean(produs?.esteOfertaPrimita);
  const esteFlexibil =
    typeof flexibil === "boolean"
      ? flexibil
      : Boolean(
          produs?.flexibil ??
            (produs?.eticheta &&
              produs.eticheta !== "Schimb" &&
              !esteOfertaPrimita)
        );
  const zona = produs.zona ?? "Local";

  return {
    id: produs.id,
    titlu: produs.titlu ?? "Produs comunitate",
    zona,
    oras: extrageOras(zona),
    imagine: produs.imagine ?? "",
    eticheta: produs.eticheta ?? "Schimb",
    pret: produs.pret ?? "Schimb",
    pretNumeric: produs.pretNumeric ?? 0,
    gata: Boolean(produs.gata),
    autor: produs.autor ?? "",
    esteOfertaPrimita,
    categorie,
    co2Kg: eco.co2Kg,
    valoareEstimata,
    judet,
    flexibil: esteFlexibil,
  };
}

function evalueazaTriplet(a, b, c) {
  const categorii = new Set([a.categorie, b.categorie, c.categorie]);
  const scorCategorii =
    categorii.size === 3 ? 30 : categorii.size === 2 ? 18 : 4;

  const judete = new Set([a.judet, b.judet, c.judet]);
  const regiuni = new Set([
    REGIUNI_APROPIATE[a.judet] ?? a.judet,
    REGIUNI_APROPIATE[b.judet] ?? b.judet,
    REGIUNI_APROPIATE[c.judet] ?? c.judet,
  ]);

  let scorLocal = 6;
  let localMatch = "Schimb național";
  if (judete.size === 1) {
    scorLocal = 28;
    localMatch = "Același județ";
  } else if (judete.size === 2) {
    scorLocal = 17;
    localMatch = "2 din 3 în același județ";
  } else if (regiuni.size === 1) {
    scorLocal = 14;
    localMatch = "Aceeași regiune";
  } else if (regiuni.size === 2) {
    scorLocal = 10;
    localMatch = "Zonă apropiată";
  }

  const valori = [a.valoareEstimata, b.valoareEstimata, c.valoareEstimata];
  const minVal = Math.min(...valori);
  const maxVal = Math.max(...valori, 1);
  const echilibru = minVal / maxVal;
  const scorValoare = Math.round(echilibru * 24);

  const noduriPure = [a, b, c].filter((n) => !n.flexibil).length;
  const scorPuritate = noduriPure * 6; // max 18

  const scorBrut = scorCategorii + scorLocal + scorValoare + scorPuritate; // max 100
  const normalizat = Math.min(1, Math.max(0, (scorBrut - 26) / 70));
  const compatibilitate = Math.min(
    96,
    Math.max(74, Math.round(74 + normalizat * 22))
  );

  const economieCo2 = a.co2Kg + b.co2Kg + c.co2Kg;

  const nume1 = rezolvaNumePersoana(b, ["Tu"]);
  const nume2 = rezolvaNumePersoana(c, ["Tu", nume1]);

  // Direcție logică 0 → 1 → 2 → 0:
  // Pas 1: Tu predai nod[0] → nume1 (nod[1])
  // Pas 2: nume1 predă nod[1] → nume2 (nod[2])
  // Pas 3: nume2 îți predă nod[2] → Tu (nod[0])
  const noduri = [
    {
      ...a,
      rol: "A",
      numePersoana: "Tu",
      oras: a.oras || extrageOras(a.zona),
      primesteTitlu: c.titlu,
      primesteScurt: scurteazaTitlu(c.titlu, 24),
      predaCatre: nume1,
      primesteDeLa: nume2,
    },
    {
      ...b,
      rol: "B",
      numePersoana: nume1,
      oras: b.oras || extrageOras(b.zona),
      primesteTitlu: a.titlu,
      primesteScurt: scurteazaTitlu(a.titlu, 24),
      predaCatre: nume2,
      primesteDeLa: "Tu",
    },
    {
      ...c,
      rol: "C",
      numePersoana: nume2,
      oras: c.oras || extrageOras(c.zona),
      primesteTitlu: b.titlu,
      primesteScurt: scurteazaTitlu(b.titlu, 24),
      predaCatre: "Tu",
      primesteDeLa: nume1,
    },
  ];

  const descriereFlux = `Tu predai ${scurteazaTitlu(a.titlu, 22)} → ${nume1} • ${nume1} predă ${scurteazaTitlu(b.titlu, 22)} → ${nume2} • ${nume2} îți predă ${scurteazaTitlu(c.titlu, 22)}`;

  return {
    id: `chain-${a.id}-${b.id}-${c.id}`,
    noduri,
    compatibilitate,
    economieCo2,
    localMatch,
    descriereFlux,
    hasFlexible: noduriPure < 3,
    _scorSortare:
      scorBrut * 100 + (hashDeterministic(`${a.id}-${b.id}-${c.id}`) % 50),
  };
}

/**
 * Detectează determinist cele mai bune schimburi în 3 persoane (0 → 1 → 2 → 0).
 * Prioritar folosește anunțurile active cu eticheta "Schimb"; dacă în catalog sunt
 * sub 3 anunțuri active de tip Schimb, completează cu anunțuri compatibile marcate `flexibil: true`.
 */
export function detecteazaLanturiSchimb(
  produse = [],
  focusProdusId = null,
  maxResults = 6
) {
  if (!Array.isArray(produse) || produse.length < 3) return [];

  const focusStr =
    focusProdusId !== null && focusProdusId !== undefined
      ? String(focusProdusId)
      : null;

  const focusProdus = focusStr
    ? produse.find((p) => String(p.id) === focusStr) ?? null
    : null;

  const schimbActive = produse.filter(
    (p) => p && p.eticheta === "Schimb" && !p.gata
  );

  const candidatiMap = new Map();

  for (const p of schimbActive) {
    candidatiMap.set(String(p.id), construiesteNod(p, false));
  }

  if (focusProdus && !candidatiMap.has(String(focusProdus.id))) {
    candidatiMap.set(
      String(focusProdus.id),
      construiesteNod(focusProdus, focusProdus.eticheta !== "Schimb")
    );
  }

  // Dacă avem mai puțin de 5 produse active de tip Schimb, completăm cu opțiuni compatibile
  // astfel încât comunitatea să vadă variante reale și variate.
  if (candidatiMap.size < 5) {
    const compatibileActive = produse
      .filter((p) => p && !p.gata && !candidatiMap.has(String(p.id)))
      .sort((a, b) => {
        const pretA = extragePret(a);
        const pretB = extragePret(b);
        const scoreA =
          (a.eticheta === "Vanzare" && pretA > 0 && pretA <= 450 ? 3 : 1) +
          (a.eticheta === "Donatie" ? 1 : 0);
        const scoreB =
          (b.eticheta === "Vanzare" && pretB > 0 && pretB <= 450 ? 3 : 1) +
          (b.eticheta === "Donatie" ? 1 : 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return pretA - pretB;
      });

    for (const p of compatibileActive) {
      if (candidatiMap.size >= 10) break;
      candidatiMap.set(String(p.id), construiesteNod(p, true));
    }
  }

  // Fallback suplimentar dacă în catalog aproape toate produsele sunt marcate gata
  if (candidatiMap.size < 3) {
    for (const p of produse) {
      if (!p || candidatiMap.has(String(p.id))) continue;
      candidatiMap.set(
        String(p.id),
        construiesteNod(p, p.eticheta !== "Schimb")
      );
      if (candidatiMap.size >= 6) break;
    }
  }

  const candidati = Array.from(candidatiMap.values()).slice(0, 12);
  if (candidati.length < 3) return [];

  const rezultate = [];
  const seenKeys = new Set();

  if (focusStr && candidatiMap.has(focusStr)) {
    const nodA = candidatiMap.get(focusStr);
    const rest = candidati.filter((n) => String(n.id) !== focusStr);

    for (let i = 0; i < rest.length; i += 1) {
      for (let j = i + 1; j < rest.length; j += 1) {
        const b = rest[i];
        const c = rest[j];
        const key = [String(nodA.id), String(b.id), String(c.id)]
          .sort()
          .join("|");
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        // Alege orientarea (0->1->2 vs 0->2->1) determinist
        const orientare =
          hashDeterministic(`${nodA.id}-${b.id}-${c.id}`) % 2 === 0
            ? [nodA, b, c]
            : [nodA, c, b];
        rezultate.push(
          evalueazaTriplet(orientare[0], orientare[1], orientare[2])
        );
      }
    }
  } else {
    for (let i = 0; i < candidati.length; i += 1) {
      for (let j = i + 1; j < candidati.length; j += 1) {
        for (let k = j + 1; k < candidati.length; k += 1) {
          const triplet = [candidati[i], candidati[j], candidati[k]];
          // Pune produsul de tip Schimb pe poziția 0 pentru claritate
          triplet.sort((x, y) => {
            if (x.flexibil !== y.flexibil) return x.flexibil ? 1 : -1;
            return String(x.id).localeCompare(String(y.id));
          });
          const key = triplet.map((n) => String(n.id)).sort().join("|");
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          rezultate.push(evalueazaTriplet(triplet[0], triplet[1], triplet[2]));
        }
      }
    }
  }

  rezultate.sort((x, y) => {
    if (y._scorSortare !== x._scorSortare) {
      return y._scorSortare - x._scorSortare;
    }
    return x.id.localeCompare(y.id);
  });

  // Selecție cu diversitate după obiectul primit (nod[2]) ca selectorul „Alege ce vrei să primești”
  // să ofere variante distincte și clare din prima privire.
  const selectate = [];
  const primiteFolosite = new Set();

  for (const lant of rezultate) {
    if (selectate.length >= maxResults) break;
    const primitId = String(lant.noduri[2]?.id ?? "");
    if (primiteFolosite.has(primitId)) continue;
    primiteFolosite.add(primitId);
    const { _scorSortare, ...clean } = lant;
    void _scorSortare;
    selectate.push(clean);
  }

  // Completează dacă filtrul de diversitate a lăsat mai puține decât maxResults
  if (selectate.length < maxResults) {
    const chosenIds = new Set(selectate.map((l) => l.id));
    for (const lant of rezultate) {
      if (selectate.length >= maxResults) break;
      if (chosenIds.has(lant.id)) continue;
      const { _scorSortare, ...clean } = lant;
      void _scorSortare;
      selectate.push(clean);
    }
  }

  return selectate;
}

/**
 * Construiește un obiect `lant` complet din oricare 3 produse sau oferte (inclusiv sintetice).
 */
export function construiesteLantDinNoduri(produsA, produsB, produsC) {
  if (!produsA || !produsB || !produsC) return null;

  const nodA = construiesteNod(produsA);
  const nodB = construiesteNod(produsB);
  const nodC = construiesteNod(produsC);

  const evaluat = evalueazaTriplet(nodA, nodB, nodC);
  const { _scorSortare, ...clean } = evaluat;
  void _scorSortare;
  return clean;
}

/**
 * Generează cele mai bune variante de schimb în 3 pornind de la o ofertă primită:
 * - nod[0]: produsCurent (ce predai tu către autorul ofertei)
 * - nod[1]: ofertaPrimita (autorul ofertei predă obiectul lui către a 3-a persoană)
 * - nod[2]: produsul compatibil din catalog pe care îl primești tu
 */
export function detecteazaLanturiCuOfertaPrimita(
  produse = [],
  produsCurent,
  ofertaPrimita,
  maxResults = 5
) {
  if (!produsCurent || !ofertaPrimita) return [];

  const listaProduse = Array.isArray(produse) ? produse : [];
  const titluOferta = String(ofertaPrimita.produsOferit ?? "").trim();
  const titluOfertaNorm = normalizeText(titluOferta);
  const idCurentStr = String(produsCurent.id ?? "");

  const matchCatalog =
    titluOfertaNorm.length >= 3
      ? listaProduse.find((p) => {
          if (!p || String(p.id) === idCurentStr) return false;
          const tNorm = normalizeText(p.titlu);
          return (
            tNorm === titluOfertaNorm ||
            (titluOfertaNorm.length >= 5 &&
              (tNorm.includes(titluOfertaNorm) ||
                titluOfertaNorm.includes(tNorm)))
          );
        }) ?? null
      : null;

  const nodA = construiesteNod(produsCurent, produsCurent.eticheta !== "Schimb");

  const sursaB = matchCatalog
    ? {
        ...matchCatalog,
        autor: ofertaPrimita.autor || matchCatalog.autor || "",
        esteOfertaPrimita: true,
        pret:
          Number(ofertaPrimita.valoare) > 0
            ? `Schimb (+${ofertaPrimita.valoare} RON)`
            : matchCatalog.pret || "Schimb",
      }
    : {
        id: `oferta-${ofertaPrimita.id ?? Date.now()}`,
        titlu: titluOferta || "Obiect oferit la schimb",
        zona: produsCurent.zona || "Comunitate locală",
        imagine: "",
        eticheta: "Schimb",
        pret:
          Number(ofertaPrimita.valoare) > 0
            ? `Schimb (+${ofertaPrimita.valoare} RON)`
            : "Schimb",
        pretNumeric: Number(ofertaPrimita.valoare) || 0,
        autor: ofertaPrimita.autor || "",
        esteOfertaPrimita: true,
      };

  const nodB = construiesteNod(sursaB, false);
  const idBStr = String(nodB.id);

  const candidatiCActive = [];
  const candidatiCRest = [];

  for (const p of listaProduse) {
    if (!p) continue;
    const pId = String(p.id);
    if (pId === idCurentStr || pId === idBStr) continue;
    if (titluOfertaNorm && normalizeText(p.titlu) === titluOfertaNorm) continue;

    if (!p.gata) {
      candidatiCActive.push(p);
    } else {
      candidatiCRest.push(p);
    }
  }

  const poolC =
    candidatiCActive.length >= maxResults
      ? candidatiCActive
      : [...candidatiCActive, ...candidatiCRest];

  if (poolC.length === 0) return [];

  const evaluate = poolC.map((prodC) => {
    const nodC = construiesteNod(prodC, prodC.eticheta !== "Schimb");
    return evalueazaTriplet(nodA, nodB, nodC);
  });

  evaluate.sort((x, y) => {
    if (y._scorSortare !== x._scorSortare) {
      return y._scorSortare - x._scorSortare;
    }
    return x.id.localeCompare(y.id);
  });

  return evaluate.slice(0, maxResults).map((lant) => {
    const { _scorSortare, ...clean } = lant;
    void _scorSortare;
    return clean;
  });
}

/**
 * Creează obiectul serializabil `barterChain` salvat pe conversația de grup în 3.
 * Păstrează `rol: "A" | "B" | "C"` exclusiv ca cheie internă de compatibilitate.
 */
export function creeazaStareTriunghi(lant, numePropunator = "", notaExtra = "") {
  if (!lant || !Array.isArray(lant.noduri) || lant.noduri.length < 3) {
    return null;
  }
  const [nodA, nodB, nodC] = lant.noduri;
  const numeA = String(numePropunator ?? "").trim() || "Tu";
  const numeB = nodB.numePersoana || rezolvaNumePersoana(nodB, ["Tu", numeA]);
  const numeC =
    nodC.numePersoana || rezolvaNumePersoana(nodC, ["Tu", numeA, numeB]);
  const notaCurata = String(notaExtra ?? "").trim();

  return {
    id: lant.id,
    compatibilitate: lant.compatibilitate,
    economieCo2: lant.economieCo2,
    notaExtra: notaCurata,
    participanti: [
      {
        rol: "A",
        nume: numeA,
        titlu: nodA.titlu,
        produsId: nodA.id,
        zona: nodA.zona,
        oras: nodA.oras || extrageOras(nodA.zona),
        status: "confirmat",
      },
      {
        rol: "B",
        nume: numeB,
        titlu: nodB.titlu,
        produsId: nodB.id,
        zona: nodB.zona,
        oras: nodB.oras || extrageOras(nodB.zona),
        status: "asteptare",
      },
      {
        rol: "C",
        nume: numeC,
        titlu: nodC.titlu,
        produsId: nodC.id,
        zona: nodC.zona,
        oras: nodC.oras || extrageOras(nodC.zona),
        status: "asteptare",
      },
    ],
    finalizat: false,
  };
}

export function construiesteMesajLant(
  lant,
  numePropunator = "",
  notaExtra = ""
) {
  if (!lant || !Array.isArray(lant.noduri) || lant.noduri.length < 3) {
    return "";
  }
  const [a, b, c] = lant.noduri;
  const nume1 = b.numePersoana || rezolvaNumePersoana(b, ["Tu"]);
  const nume2 = c.numePersoana || rezolvaNumePersoana(c, ["Tu", nume1]);
  const numeCurat = String(numePropunator ?? "").trim();
  const introducere = numeCurat
    ? `Sunt ${numeCurat} și propun`
    : "Propun";
  const notaCurata = String(notaExtra ?? "").trim();
  const areDiferentaNota = /(\d+\s*(ron|lei))/i.test(notaCurata);
  const rezumatCost = areDiferentaNota ? notaCurata : "0 RON diferență";
  const parteNota =
    notaCurata && !areDiferentaNota ? ` Notă: ${notaCurata}.` : "";

  return `Salut, ${nume1} și ${nume2}! ${introducere} un schimb în 3 persoane (${rezumatCost}, −${lant.economieCo2} kg CO₂): eu predau „${a.titlu}” către ${nume1}, ${nume1} predă „${b.titlu}” către ${nume2}, iar ${nume2} îmi predă „${c.titlu}”.${parteNota} Vă convine să stabilim predarea?`;
}

/**
 * Fallback curat pentru paginile care nu primesc `onTrimiteMesajConversatie` prin props.
 * Folosește exact aceeași structură `marketplace_conversatii` din App.jsx.
 */
export function salveazaPropunereLantInStorage(
  lant,
  numePropunator = "",
  notaExtra = ""
) {
  if (!lant || !Array.isArray(lant.noduri) || lant.noduri.length < 3) {
    return null;
  }
  const produsPrincipal = lant.noduri[0];
  const nume1 = lant.noduri[1]?.numePersoana || "Andrei";
  const nume2 = lant.noduri[2]?.numePersoana || "Maria";
  const text = construiesteMesajLant(lant, numePropunator, notaExtra);
  const barterChain = creeazaStareTriunghi(lant, numePropunator, notaExtra);
  const targetId = `conv-triunghi-${lant.id}`;
  const ora = new Date().toLocaleTimeString("ro-RO", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const mesajNou = {
    id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    expeditor: "eu",
    text,
    ora,
  };

  try {
    const raw = localStorage.getItem("marketplace_conversatii");
    const existente = raw ? JSON.parse(raw) : [];
    const lista = Array.isArray(existente) ? existente : [];
    const gasita = lista.find((c) => c.id === targetId);

    let actualizate;
    if (gasita) {
      const updated = {
        ...gasita,
        necitite: 0,
        barterChain: barterChain ?? gasita.barterChain,
        mesaje: [...(Array.isArray(gasita.mesaje) ? gasita.mesaje : []), mesajNou],
      };
      actualizate = [updated, ...lista.filter((c) => c.id !== gasita.id)];
    } else {
      const noua = {
        id: targetId,
        produsId: produsPrincipal.id ?? null,
        produsTitlu: produsPrincipal.titlu || "Schimb în 3 persoane",
        produsPret: produsPrincipal.pret || "Schimb",
        produsZona: produsPrincipal.zona || "Comunitate locală",
        vanzator: `${nume1} și ${nume2}`,
        necitite: 0,
        barterChain,
        mesaje: [mesajNou],
      };
      actualizate = [noua, ...lista];
    }

    localStorage.setItem("marketplace_conversatii", JSON.stringify(actualizate));
  } catch {
    // ignoră erorile de storage
  }

  return targetId;
}
