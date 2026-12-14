// Validare pe server: datele de la client nu sunt niciodată de încredere.
// Valorile din ETICHETE trebuie să coincidă cu ENUM-ul din schema.sql și cu constants.js.
export const ETICHETE = ["Vanzare", "Schimb", "Donatie"];

const TITLU_MAX = 100;
const PRET_MAX = 50;
const PRET_NUMERIC_MAX = 99999999.99;
const DESCRIERE_MAX = 10000;
const ZONA_MAX = 120;
const MOTIV_MAX = 255;
const IMAGINE_URL_MAX = 500;
const IMAGINE_DATA_URL_MAX = 450000;
const IMAGINI_MAX = 4;
const LISTA_MAX = 200;
const DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_IMAGE_URL_RE = /^(https?:\/\/|\/)/i;

function valideazaSursaImagine(rawUrl) {
  if (/^data:/i.test(rawUrl)) {
    if (!DATA_IMAGE_RE.test(rawUrl) || rawUrl.length > IMAGINE_DATA_URL_MAX) {
      return {
        ok: false,
        error: "imaginea încărcată este invalidă sau prea mare",
      };
    }
    return { ok: true, value: rawUrl };
  }
  if (!SAFE_IMAGE_URL_RE.test(rawUrl)) {
    return {
      ok: false,
      error:
        "imagine trebuie să fie un URL http(s), o cale relativă (/) sau o imagine încărcată",
    };
  }
  return { ok: true, value: rawUrl.slice(0, IMAGINE_URL_MAX) };
}

function textPretImplicit(eticheta, pretNumeric) {
  if (eticheta === "Donatie") return "Gratuit";
  if (eticheta === "Schimb") return "Schimb";
  return pretNumeric > 0 ? `${pretNumeric} RON` : "0 RON";
}

// partial = true pentru PATCH (se verifică doar câmpurile trimise)
// Întoarce doar coloanele SQL permise (listă albă); user_id și id sunt ignorate.
export function valideazaProdus(
  body,
  { partial = false, etichetaExistenta } = {}
) {
  const erori = [];
  const date = {};
  const input = body && typeof body === "object" ? body : {};

  if (!partial || input.titlu !== undefined) {
    if (typeof input.titlu !== "string" || input.titlu.trim() === "") {
      erori.push("titlu este obligatoriu");
    } else if (input.titlu.trim().length > TITLU_MAX) {
      erori.push(`titlu are maximum ${TITLU_MAX} de caractere`);
    } else {
      date.titlu = input.titlu.trim();
    }
  }

  let etichetaCurenta = ETICHETE.includes(etichetaExistenta)
    ? etichetaExistenta
    : "Vanzare";
  if (!partial || input.eticheta !== undefined) {
    const et = input.eticheta ?? "Vanzare";
    if (!ETICHETE.includes(et)) {
      erori.push(`eticheta trebuie să fie una din: ${ETICHETE.join(", ")}`);
    } else {
      date.eticheta = et;
      etichetaCurenta = et;
    }
  }

  if (input.gata !== undefined) {
    if (typeof input.gata !== "boolean") {
      erori.push("gata trebuie să fie true sau false");
    } else {
      date.gata = input.gata;
    }
  } else if (!partial) {
    date.gata = false;
  }

  // null sau lipsă înseamnă fără categorie
  if (!partial || input.categorie_id !== undefined) {
    const rawCat = input.categorie_id === "" ? null : (input.categorie_id ?? null);
    if (rawCat !== null && (!Number.isInteger(rawCat) || rawCat <= 0)) {
      erori.push("categorie_id trebuie să fie un id valid sau null");
    } else {
      date.categorie_id = rawCat;
    }
  }

  // Câmpuri opționale ale entității Produs din Târg Local
  let pretNumericVal = 0;
  if (input.pretNumeric !== undefined) {
    const num = Number(input.pretNumeric);
    if (!Number.isFinite(num) || num < 0 || num > PRET_NUMERIC_MAX) {
      erori.push(
        `pretNumeric trebuie să fie un număr între 0 și ${PRET_NUMERIC_MAX}`
      );
    } else {
      pretNumericVal = Math.round(num * 100) / 100;
      date.pret_numeric = pretNumericVal;
    }
  } else if (!partial) {
    date.pret_numeric = 0;
  }

  if (input.pret !== undefined) {
    if (typeof input.pret !== "string" || input.pret.trim().length > PRET_MAX) {
      erori.push(`pret trebuie să fie un text de maximum ${PRET_MAX} caractere`);
    } else {
      date.pret = input.pret.trim() || textPretImplicit(etichetaCurenta, pretNumericVal);
    }
  } else if (!partial) {
    date.pret = textPretImplicit(etichetaCurenta, pretNumericVal);
  }

  if (input.descriere !== undefined) {
    if (input.descriere !== null && typeof input.descriere !== "string") {
      erori.push("descriere trebuie să fie text");
    } else if (
      input.descriere &&
      input.descriere.trim().length > DESCRIERE_MAX
    ) {
      erori.push(`descriere are maximum ${DESCRIERE_MAX} de caractere`);
    } else {
      date.descriere = input.descriere ? input.descriere.trim() : null;
    }
  } else if (!partial) {
    date.descriere = "Anunț publicat recent de un membru al comunității.";
  }

  if (input.motivVanzare !== undefined) {
    if (input.motivVanzare !== null && typeof input.motivVanzare !== "string") {
      erori.push("motivVanzare trebuie să fie text");
    } else {
      date.motiv_vanzare = input.motivVanzare
        ? input.motivVanzare.trim().slice(0, MOTIV_MAX)
        : null;
    }
  } else if (!partial) {
    date.motiv_vanzare = "-";
  }

  if (input.zona !== undefined) {
    if (typeof input.zona !== "string" || input.zona.trim().length > ZONA_MAX) {
      erori.push(`zona trebuie să fie un text de maximum ${ZONA_MAX} caractere`);
    } else {
      date.zona = input.zona.trim() || "București";
    }
  } else if (!partial) {
    date.zona = "București";
  }

  if (input.imagine !== undefined) {
    if (input.imagine !== null && typeof input.imagine !== "string") {
      erori.push("imagine trebuie să fie un URL text sau null");
    } else {
      const rawUrl = input.imagine ? input.imagine.trim() : "";
      if (!rawUrl) {
        date.imagine = null;
      } else {
        const resImg = valideazaSursaImagine(rawUrl);
        if (!resImg.ok) {
          erori.push(resImg.error);
        } else {
          date.imagine = resImg.value;
        }
      }
    }
  } else if (!partial) {
    date.imagine = null;
  }

  if (input.imagini !== undefined) {
    if (input.imagini === null) {
      date.imagini = null;
    } else if (!Array.isArray(input.imagini)) {
      erori.push("imagini trebuie să fie o listă de imagini sau null");
    } else if (input.imagini.length > IMAGINI_MAX) {
      erori.push(`imagini poate conține maximum ${IMAGINI_MAX} imagini`);
    } else {
      const listaImagini = [];
      let imaginiValide = true;
      for (const item of input.imagini) {
        if (typeof item !== "string" || item.trim() === "") {
          erori.push(
            "fiecare element din imagini trebuie să fie un URL valid ne-gol"
          );
          imaginiValide = false;
          break;
        }
        const resImg = valideazaSursaImagine(item.trim());
        if (!resImg.ok) {
          erori.push(resImg.error);
          imaginiValide = false;
          break;
        }
        listaImagini.push(resImg.value);
      }

      if (imaginiValide) {
        date.imagini =
          listaImagini.length > 0 ? JSON.stringify(listaImagini) : null;
        const imagineGoala =
          input.imagine === undefined ||
          input.imagine === null ||
          (typeof input.imagine === "string" && input.imagine.trim() === "");
        if (!partial && listaImagini.length > 0 && imagineGoala) {
          date.imagine = listaImagini[0];
        }
      }
    }
  } else if (!partial) {
    date.imagini = null;
  }

  if (input.oferte !== undefined) {
    if (!Array.isArray(input.oferte)) {
      erori.push("oferte trebuie să fie o listă");
    } else if (input.oferte.length > LISTA_MAX) {
      erori.push(`oferte poate conține maximum ${LISTA_MAX} de elemente`);
    } else if (
      !input.oferte.every(
        (item) => item && typeof item === "object" && !Array.isArray(item)
      )
    ) {
      erori.push("fiecare element din oferte trebuie să fie un obiect valid");
    } else {
      date.oferte = JSON.stringify(input.oferte);
    }
  } else if (!partial) {
    date.oferte = "[]";
  }

  if (input.comentarii !== undefined) {
    if (!Array.isArray(input.comentarii)) {
      erori.push("comentarii trebuie să fie o listă");
    } else if (input.comentarii.length > LISTA_MAX) {
      erori.push(`comentarii poate conține maximum ${LISTA_MAX} de elemente`);
    } else if (
      !input.comentarii.every(
        (item) => item && typeof item === "object" && !Array.isArray(item)
      )
    ) {
      erori.push(
        "fiecare element din comentarii trebuie să fie un obiect valid"
      );
    } else {
      date.comentarii = JSON.stringify(input.comentarii);
    }
  } else if (!partial) {
    date.comentarii = "[]";
  }

  if (input.rezervare !== undefined) {
    if (
      input.rezervare !== null &&
      (typeof input.rezervare !== "object" || Array.isArray(input.rezervare))
    ) {
      erori.push("rezervare trebuie să fie un obiect sau null");
    } else {
      date.rezervare = input.rezervare ? JSON.stringify(input.rezervare) : null;
    }
  } else if (!partial) {
    date.rezervare = null;
  }

  const hasPretDinamic =
    input.pretDinamic !== undefined || input.pret_dinamic !== undefined;
  if (hasPretDinamic) {
    const rawDyn =
      input.pretDinamic !== undefined ? input.pretDinamic : input.pret_dinamic;
    if (rawDyn === null) {
      date.pret_dinamic = null;
    } else if (typeof rawDyn !== "object" || Array.isArray(rawDyn)) {
      erori.push("pretDinamic trebuie să fie un obiect valid sau null");
    } else {
      const activ = rawDyn.activ;
      const intervalZile = Number(rawDyn.intervalZile);
      const procentScadere = Number(rawDyn.procentScadere);
      const devineDonatie = rawDyn.devineDonatie;
      const pretInitial =
        rawDyn.pretInitial !== undefined
          ? Number(rawDyn.pretInitial)
          : pretNumericVal;
      const startLaRaw =
        rawDyn.startLa !== undefined ? rawDyn.startLa : new Date().toISOString();

      if (typeof activ !== "boolean") {
        erori.push("pretDinamic.activ trebuie să fie true sau false");
      }
      if (
        !Number.isInteger(intervalZile) ||
        intervalZile < 3 ||
        intervalZile > 30
      ) {
        erori.push(
          "pretDinamic.intervalZile trebuie să fie un număr întreg între 3 și 30"
        );
      }
      if (
        !Number.isFinite(procentScadere) ||
        procentScadere < 5 ||
        procentScadere > 50
      ) {
        erori.push(
          "pretDinamic.procentScadere trebuie să fie un număr între 5 și 50"
        );
      }
      if (typeof devineDonatie !== "boolean") {
        erori.push("pretDinamic.devineDonatie trebuie să fie true sau false");
      }
      if (
        !Number.isFinite(pretInitial) ||
        pretInitial < 0 ||
        pretInitial > PRET_NUMERIC_MAX
      ) {
        erori.push(
          `pretDinamic.pretInitial trebuie să fie un număr între 0 și ${PRET_NUMERIC_MAX}`
        );
      }
      if (
        typeof startLaRaw !== "string" ||
        startLaRaw.trim() === "" ||
        Number.isNaN(Date.parse(startLaRaw))
      ) {
        erori.push("pretDinamic.startLa trebuie să fie o dată validă");
      }

      if (erori.length === 0) {
        date.pret_dinamic = JSON.stringify({
          activ,
          intervalZile,
          procentScadere: Math.round(procentScadere * 100) / 100,
          devineDonatie,
          pretInitial: Math.round(pretInitial * 100) / 100,
          startLa: startLaRaw.trim(),
        });
      }
    }
  } else if (!partial) {
    date.pret_dinamic = null;
  }

  return { erori, date };
}

// Id-urile din adresă vin ca text; se acceptă doar numere întregi pozitive
export function parseId(value) {
  if (typeof value === "string" && !/^\d+$/.test(value.trim())) {
    return null;
  }
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}
