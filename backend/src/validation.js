// Validare pe server: datele de la client nu sunt niciodată de încredere.
// Valorile din ETICHETE trebuie să coincidă cu ENUM-ul din schema.sql și cu constants.js.
export const ETICHETE = ["Vanzare", "Schimb", "Donatie"];

const TITLU_MAX = 100;
const PRET_MAX = 50;
const ZONA_MAX = 120;
const MOTIV_MAX = 255;
const IMAGINE_URL_MAX = 500;
const IMAGINE_DATA_URL_MAX = 450000;
const DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

function textPretImplicit(eticheta, pretNumeric) {
  if (eticheta === "Donatie") return "Gratuit";
  if (eticheta === "Schimb") return "Schimb";
  return pretNumeric > 0 ? `${pretNumeric} RON` : "0 RON";
}

// partial = true pentru PATCH (se verifică doar câmpurile trimise)
// Întoarce doar coloanele SQL permise (listă albă); user_id și id sunt ignorate.
export function valideazaProdus(body, { partial = false } = {}) {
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

  let etichetaCurenta = "Vanzare";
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
    if (Number.isNaN(num) || num < 0) {
      erori.push("pretNumeric trebuie să fie un număr pozitiv sau 0");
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
      } else if (/^data:/i.test(rawUrl)) {
        if (!DATA_IMAGE_RE.test(rawUrl) || rawUrl.length > IMAGINE_DATA_URL_MAX) {
          erori.push("imaginea încărcată este invalidă sau prea mare");
        } else {
          date.imagine = rawUrl;
        }
      } else {
        date.imagine = rawUrl.slice(0, IMAGINE_URL_MAX);
      }
    }
  } else if (!partial) {
    date.imagine = null;
  }

  if (input.oferte !== undefined) {
    if (!Array.isArray(input.oferte)) {
      erori.push("oferte trebuie să fie o listă");
    } else {
      date.oferte = JSON.stringify(input.oferte);
    }
  } else if (!partial) {
    date.oferte = "[]";
  }

  if (input.comentarii !== undefined) {
    if (!Array.isArray(input.comentarii)) {
      erori.push("comentarii trebuie să fie o listă");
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
