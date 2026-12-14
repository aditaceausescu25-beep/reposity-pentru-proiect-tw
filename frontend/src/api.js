// Toate cererile HTTP stau aici; componentele nu apelează fetch direct.
export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

const TOKEN_KEY = "targlocal_token";

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignoră eroarea de storage
  }
}

// AuthProvider înregistrează aici o funcție de ieșire din cont, pentru 401
let onUnauthorized = () => {};
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

async function request(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (!res.ok) {
    // API-ul propriu răspunde cu { error: "..." }
    const body = await res.json().catch(() => ({}));
    // Token expirat sau invalid pe o rută protejată: ieșire din cont
    if (res.status === 401 && token && !path.startsWith("/auth/")) {
      onUnauthorized();
    }
    const err = new Error(body.error || `Eroare server: ${res.status}`);
    err.status = res.status;
    throw err;
  }

  return res.status === 204 ? null : res.json();
}

// Autentificare
export function login(email, parola) {
  return request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, parola }),
  });
}

export function register(nume, email, parola) {
  return request("/auth/register", {
    method: "POST",
    body: JSON.stringify({ nume, email, parola }),
  });
}

export function fetchMe() {
  return request("/auth/me");
}

export function schimbaParola(parolaVeche, parolaNoua) {
  return request("/auth/parola", {
    method: "PATCH",
    body: JSON.stringify({ parolaVeche, parolaNoua }),
  });
}

// Produse & categorii
export function fetchProduse() {
  return request("/produse");
}

export function fetchProdus(id) {
  return request(`/produse/${id}`);
}

export function fetchProdusComunitate(id) {
  return request(`/produse/comunitate/${id}`);
}

export function createProdus(produs) {
  return request("/produse", { method: "POST", body: JSON.stringify(produs) });
}

export function updateProdus(id, changes) {
  return request(`/produse/${id}`, {
    method: "PATCH",
    body: JSON.stringify(changes),
  });
}

export function deleteProdus(id) {
  return request(`/produse/${id}`, { method: "DELETE" });
}

export function fetchCategorii() {
  return request("/categorii");
}

// Comunitate & interacțiuni pe produse (oferte, rezervări, comentarii, cumpărare)
export function fetchProduseComunitate() {
  return request("/produse/comunitate");
}

export function trimiteOfertaProdus(produsId, payload) {
  return request(`/produse/${produsId}/oferte`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function raspundeOfertaProdus(produsId, ofertaId, payload) {
  return request(
    `/produse/${produsId}/oferte/${encodeURIComponent(ofertaId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    }
  );
}

export function rezervaProdus(produsId, payload) {
  return request(`/produse/${produsId}/rezervare`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function anuleazaRezervareProdus(produsId) {
  return request(`/produse/${produsId}/rezervare`, {
    method: "DELETE",
  });
}

export function adaugaComentariuProdus(produsId, payload) {
  return request(`/produse/${produsId}/comentarii`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function cumparaProdus(produsId) {
  return request(`/produse/${produsId}/cumpara`, {
    method: "POST",
  });
}

// Cont: profil, favorite și comenzi persistate în MariaDB
export function fetchProfil() {
  return request("/cont/profil");
}

export function updateProfil(data) {
  return request("/cont/profil", {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function fetchFavorite() {
  return request("/cont/favorite");
}

export function addFavorite(produsId) {
  return request("/cont/favorite", {
    method: "POST",
    body: JSON.stringify({ produsId }),
  });
}

export function removeFavorite(produsId) {
  return request(`/cont/favorite/${produsId}`, {
    method: "DELETE",
  });
}

export function fetchComenzi() {
  return request("/cont/comenzi");
}

export function createComanda(comanda) {
  return request("/cont/comenzi", {
    method: "POST",
    body: JSON.stringify(comanda),
  });
}

// Notificări în timp real din baza de date
export function fetchNotificari() {
  return request("/notificari");
}

export function markNotificareCitita(id) {
  return request(`/notificari/${id}/citita`, {
    method: "PATCH",
  });
}

export function markToateNotificarileCitite() {
  return request("/notificari/citeste-toate", {
    method: "PATCH",
  });
}

export function deleteNotificare(id) {
  return request(`/notificari/${id}`, {
    method: "DELETE",
  });
}

// Conversații izolate per cont autentificat
export function fetchConversatii() {
  return request("/conversatii");
}

export function sendMesajConversatie(payload) {
  return request("/conversatii/mesaje", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function markConversatieCitita(convId) {
  return request(`/conversatii/${encodeURIComponent(convId)}/citita`, {
    method: "PATCH",
  });
}

export function updateTriunghiConversatie(convId, barterChain) {
  return request(`/conversatii/${encodeURIComponent(convId)}/triunghi`, {
    method: "PATCH",
    body: JSON.stringify({ barterChain }),
  });
}

const COORDONATE_ORASE_RO = {
  bucuresti: { lat: 44.4268, lon: 26.1025, nume: "București, România" },
  cluj: { lat: 46.7712, lon: 23.6236, nume: "Cluj-Napoca, România" },
  timisoara: { lat: 45.7489, lon: 21.2087, nume: "Timișoara, România" },
  iasi: { lat: 47.1585, lon: 27.6014, nume: "Iași, România" },
  brasov: { lat: 45.6579, lon: 25.6012, nume: "Brașov, România" },
  constanta: { lat: 44.1598, lon: 28.6348, nume: "Constanța, România" },
  sibiu: { lat: 45.7983, lon: 24.1256, nume: "Sibiu, România" },
  oradea: { lat: 47.0465, lon: 21.9189, nume: "Oradea, România" },
  craiova: { lat: 44.3302, lon: 23.7949, nume: "Craiova, România" },
  pitesti: { lat: 44.8565, lon: 24.8692, nume: "Pitești, România" },
  galati: { lat: 45.4353, lon: 28.008, nume: "Galați, România" },
  arad: { lat: 46.1866, lon: 21.3123, nume: "Arad, România" },
  ploiesti: { lat: 44.9462, lon: 26.0254, nume: "Ploiești, România" },
  bacau: { lat: 46.567, lon: 26.9146, nume: "Bacău, România" },
  suceava: { lat: 47.6635, lon: 26.2732, nume: "Suceava, România" },
  baia: { lat: 47.6567, lon: 23.585, nume: "Baia Mare, România" },
  targumures: { lat: 46.5425, lon: 24.5575, nume: "Târgu Mureș, România" },
};

function fallbackCoordonateRomania(oras = "", adresa = "") {
  const curat = `${oras} ${adresa}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  let baza = COORDONATE_ORASE_RO.bucuresti;
  for (const [cheie, val] of Object.entries(COORDONATE_ORASE_RO)) {
    if (curat.includes(cheie)) {
      baza = val;
      break;
    }
  }

  // Offset determinist mic derivat din adresa introdusă pentru feedback precis chiar și offline
  let hash = 0;
  for (let i = 0; i < curat.length; i++) {
    hash = (hash * 31 + curat.charCodeAt(i)) % 10000;
  }
  const deltaLat = adresa.trim() ? ((hash % 100) - 50) * 0.00028 : 0;
  const deltaLon = adresa.trim() ? ((Math.floor(hash / 100) % 100) - 50) * 0.00036 : 0;

  return {
    lat: Number((baza.lat + deltaLat).toFixed(5)),
    lon: Number((baza.lon + deltaLon).toFixed(5)),
    displayName: [adresa.trim(), oras.trim() || baza.nume].filter(Boolean).join(", "),
    precizie: adresa.trim() ? "estimat-local" : "oras",
  };
}

function curataAdresaPentruGeocodare(adresa = "") {
  return adresa
    .replace(/\b(bl\.?|bloc|sc\.?|scara|et\.?|etaj|ap\.?|apartament)\s*[a-z0-9-]+/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/,\s*,/g, ",")
    .trim();
}

function formateazaEtichetaPhoton(props = {}) {
  const parti = [
    props.street ? [props.street, props.housenumber].filter(Boolean).join(" ") : props.name,
    props.district || props.suburb,
    props.city || props.town || props.village || props.county,
    props.country,
  ].filter(Boolean);
  return [...new Set(parti)].join(", ");
}

export async function cautaSugestiiAdresa(oras = "", adresa = "", signal) {
  const adresaCurata = curataAdresaPentruGeocodare(adresa);
  const query = [adresaCurata, oras.trim()].filter(Boolean).join(", ");
  if (query.length < 3) return [];

  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(`${query}, Romania`)}&limit=5&bbox=20.2,43.6,29.8,48.3`;
    const res = await fetch(url, {
      signal,
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = await res.json();
      const features = Array.isArray(data?.features) ? data.features : [];
      if (features.length > 0) {
        return features.map((f, idx) => ({
          id: `${f.geometry.coordinates[1]}-${f.geometry.coordinates[0]}-${idx}`,
          lat: Number(f.geometry.coordinates[1]),
          lon: Number(f.geometry.coordinates[0]),
          displayName: formateazaEtichetaPhoton(f.properties) || query,
          orasDetectat:
            f.properties?.city || f.properties?.town || f.properties?.village || oras.trim(),
          adresaDetectata: f.properties?.street
            ? [f.properties.street, f.properties.housenumber].filter(Boolean).join(" ")
            : f.properties?.name || adresa.trim(),
          precizie: "exact",
        }));
      }
    }
  } catch (err) {
    if (err?.name === "AbortError") throw err;
  }

  return [];
}

export async function geocodeazaAdresa(oras = "", adresa = "", signal) {
  const adresaCurata = curataAdresaPentruGeocodare(adresa);
  const query = [adresaCurata, oras.trim(), "Romania"].filter(Boolean).join(", ");
  if (!oras.trim() && !adresa.trim()) {
    return {
      lat: 45.9432,
      lon: 24.9668,
      displayName: "România",
      precizie: "tara",
    };
  }

  // 1. Încearcă Photon (rapid, prietenos cu browserul și adresele românești)
  try {
    const sugestii = await cautaSugestiiAdresa(oras, adresa, signal);
    if (sugestii.length > 0) {
      return sugestii[0];
    }
  } catch (err) {
    if (err?.name === "AbortError") throw err;
  }

  // 2. Fallback Nominatim pe adresa curățată (fără bl./sc./ap.)
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ro&addressdetails=1&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      signal,
      headers: { Accept: "application/json" },
    });

    if (res.ok) {
      const lista = await res.json();
      if (Array.isArray(lista) && lista.length > 0) {
        const hit = lista[0];
        return {
          lat: parseFloat(hit.lat),
          lon: parseFloat(hit.lon),
          displayName: hit.display_name || query,
          precizie: "exact",
        };
      }
    }
  } catch (err) {
    if (err?.name === "AbortError") throw err;
  }

  return fallbackCoordonateRomania(oras, adresa);
}