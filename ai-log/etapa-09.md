# Jurnal utilizare AI - Etapa 9 (Backend propriu cu Node.js și Express)

**Prompt 1:** Cum organizez serverul propriu Express în folderul `backend/` separat de `frontend/`, astfel încât să pot înlocui `json-server` fără să rescriu componentele React?
**Răspuns AI:** Mi-a recomandat structura modulară `backend/src/server.js` (pornirea pe port), `backend/src/app.js` (middleware-uri CORS, `express.json()`, `/health`, rute, 404 și tratarea centralizată a erorilor), `backend/src/validation.js` (validarea pe server cu listă albă de câmpuri) și `backend/src/routes/produse.js` (cele 5 rute REST: `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id`).

**Prompt 2:** De ce browserul blochează cererile dintre `http://localhost:5173` și `http://localhost:3001` cu eroare CORS, deși în `curl` serverul răspunde cu 200?
**Răspuns AI:** Mi-a explicat că porturile diferite reprezintă origini diferite, iar politica CORS este aplicată de browser, nu de `curl`. Rezolvarea este pe server prin middleware-ul `cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" })` plasat înaintea rutelor în `backend/src/app.js`.

**Prompt 3:** Cum validez datele pe server pentru entitatea „Produs” din Târg Local astfel încât să accept atât payload-ul complet din interfață (`pret`, `zona`, `descriere`, `imagine`, `oferte`), cât și cel minimal din testele automate (`titlu`, `eticheta`, `gata`), respingând câmpuri periculoase ca `id` sau `user_id`?
**Răspuns AI:** Mi-a arătat cum să construiesc funcția `valideazaProdus(body, { partial })` în `backend/src/validation.js` cu listă albă de câmpuri și constantele `ETICHETE = ["Vanzare", "Schimb", "Donatie"]` sincronizate identic cu `frontend/src/constants.js` și `tw.json`, plus `parseId()` pentru a accepta doar numere întregi pozitive.

**Prompt 4:** Cum afișez în frontend mesajul exact `{ error: "..." }` trimis de serverul Express (de exemplu `400 Bad Request` sau `404 Produsul nu există`) în loc de mesajul generic `Eroare server: 404`?
**Răspuns AI:** Mi-a indicat să citesc corpul JSON în `request()` din `frontend/src/api.js` cu `const body = await res.json().catch(() => ({}))` și să arunc `new Error(body.error || \`Eroare server: ${res.status}\`)`.

**Prompt 5:** Ce trebuie eliminat după trecerea la Express ca să nu rămână urme de `json-server` în proiect și să nu eșueze `npm ci`?
**Răspuns AI:** Am șters `frontend/db.json`, am eliminat scriptul `"api"` și dependența `"json-server"` din `frontend/package.json` (plus fișierele vechi din rădăcină) și am rulat `npm install` în `frontend/` pentru a sincroniza `frontend/package-lock.json`.
