// Stocare izolată per cont în interiorul cheilor existente din localStorage
// (fără a redenumi cheile și fără scurgeri de date între utilizatori diferiți).

const MARKER = "__perUserV1";

function readEnvelope(cheie) {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(cheie);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      parsed[MARKER] === true &&
      parsed.users &&
      typeof parsed.users === "object"
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function readUserStorage(cheie, userId, fallback) {
  if (userId === null || userId === undefined || userId === "") {
    return fallback;
  }
  const env = readEnvelope(cheie);
  const key = String(userId);
  if (!env || !Object.prototype.hasOwnProperty.call(env.users, key)) {
    return fallback;
  }
  const val = env.users[key];
  return val === undefined ? fallback : val;
}

export function writeUserStorage(cheie, userId, value) {
  if (typeof window === "undefined") return;
  if (userId === null || userId === undefined || userId === "") return;
  try {
    const existing = readEnvelope(cheie);
    const users = existing ? { ...existing.users } : {};
    users[String(userId)] = value;
    window.localStorage.setItem(
      cheie,
      JSON.stringify({ [MARKER]: true, users })
    );
  } catch {
    // ignoră eroarea de storage (ex: private mode / quota)
  }
}
