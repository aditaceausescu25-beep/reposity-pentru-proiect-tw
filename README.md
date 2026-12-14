# Târg Local — Marketplace Local pentru Economie Circulară

Aplicație web full-stack (React + Vite + Three.js, Express 5, MariaDB în Docker și autentificare JWT) dedicată schimbului, donațiilor și vânzărilor locale între vecini.

---

## Stadiu (Status)

- [x] Etapa 1: machetă statică (HTML5 & CSS3)
- [x] Etapa 2: logica pe date în JavaScript
- [x] Etapa 3: proiect Vite și React
- [x] Etapa 4: componente randate din date
- [x] Etapa 5: state local, evenimente și interactivitate avansată
- [x] Etapa 6: date de la un mock API
- [x] Etapa 7: formular controlat și validare
- [x] Etapa 8: navigare (React Router) și stilizare pe componente (CSS Modules)
- [x] Etapa 9: backend propriu cu Node.js și Express (`backend/`)
- [x] Etapa 10: persistență MariaDB în Docker și CRUD complet
- [x] Etapa 11: autentificare cu JWT, parole bcrypt și separarea datelor pe utilizator
- [x] Etapa 12: containerizare completă cu Docker Compose
- [ ] Etapa 13: prezentare finală

---

## Cum rulezi aplicația (How to run)

### Varianta recomandată — Docker Compose (Etapa 12, o singură comandă)
```bash
cp .env.example .env
docker compose up --build
```
- **Aplicație (Nginx):** `http://localhost:8080`
- **API (Express 5):** `http://localhost:3001` (verificare: `http://localhost:3001/health`)
- *(Oprire păstrând datele: `docker compose down` · Resetare completă la `database/schema.sql`: `docker compose down -v && docker compose up --build`.)*

### Dezvoltare locală (hot-reload pe Vite `5173`)
1. **Baza de date MariaDB:** necesită portul `3306` publicat (decomentează `ports` la `db` în `docker-compose.yml`), apoi:
```bash
cp .env.example .env
docker compose up -d db
```
2. **Backend (Express 5 — port `3001`):**
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```
3. **Frontend (React + Vite — port `5173`):**
```bash
cd frontend
npm install
npm run dev
```

### Conturi demo (Etapa 11)
- **Ana Demo:** `ana@targlocal.local` / `parola123` (produsele 1–8)
- **Bogdan Demo:** `bogdan@targlocal.local` / `parola123` (produsele 9–15, inclusiv un produs fără categorie pentru demonstrarea `LEFT JOIN`)

---

## Etapa 1–5: Fundația frontend & interactivitate

### Tabel de Verificare — Etapa 1 (Mockup HTML & CSS)

| ID | Cerință | Unde |
|---|---|---|
| S1-R1 | Structura semantică HTML5 (`header`, `nav`, `main`, `section`, `footer`) | [detalii.html](detalii.html) |
| S1-R2 | Variabile CSS în `:root` și suport pentru temă întunecată | [mockup/style.css](mockup/style.css) |
| S1-R3 | Modelul cutiei resetat corect (`box-sizing: border-box`) | [mockup/style.css](mockup/style.css) |
| S1-R4 | Layout principal realizat cu CSS Grid | [mockup/style.css](mockup/style.css) |
| S1-R5 | Aranjarea cardurilor din catalog folosind Flexbox | [mockup/style.css](mockup/style.css) |
| S1-R6 | Design responsive pentru ecrane înguste cu `@media (max-width)` | [mockup/style.css](mockup/style.css) |
| S1-R7 | Cele 3 elemente de test prezente, unul marcat `done` (rezervat) | [detalii.html](detalii.html) |
| S1-R8 | Jurnalul AI completat în `ai-log/etapa-01.md` | [ai-log/etapa-01.md](ai-log/etapa-01.md) |

### Tabel de Verificare — Etapa 2 (Logică pe date în JavaScript)

| ID | Cerință | Unde |
|---|---|---|
| S2-R1 | Definirea structurii de date pentru produse în JavaScript | [mockup/app.js](mockup/app.js) |
| S2-R2 | Funcționalitate de căutare și filtrare a anunțurilor | [mockup/app.js](mockup/app.js) |
| S2-R3 | Gestionarea stării de disponibilitate a produselor | [mockup/app.js](mockup/app.js) |
| S2-R4 | Jurnalul AI completat în `ai-log/etapa-02.md` | [ai-log/etapa-02.md](ai-log/etapa-02.md) |

### Tabel de Verificare — Etapa 3 (Proiect Vite și React)

| ID | Cerință | Unde |
|---|---|---|
| S3-R1 | Inițializarea aplicației folosind Vite și React | [mockup/](mockup/) |
| S3-R2 | Configurarea mediului de lucru pentru dezvoltare frontend | [frontend/package.json](frontend/package.json) |
| S3-R3 | Structurarea directoarelor pentru componente | [frontend/src/](frontend/src/) |
| S3-R4 | Jurnalul AI completat în `ai-log/etapa-03.md` | [ai-log/etapa-03.md](ai-log/etapa-03.md) |

### Tabel de Verificare — Etapa 4 (Componente randate din date)

| ID | Cerință | Unde |
|---|---|---|
| S4-R1 | Modularizarea aplicației în componente React (`ProdusList`, `ProdusCard`) | [frontend/src/components/](frontend/src/components/) |
| S4-R2 | Transmiterea datelor prin props de la părinte la copii | [frontend/src/App.jsx](frontend/src/App.jsx) |
| S4-R3 | Randarea dinamică a listei de produse pe baza unui array de date | [frontend/src/components/ProdusList.jsx](frontend/src/components/ProdusList.jsx) |
| S4-R4 | Jurnalul AI completat în `ai-log/etapa-04.md` | [ai-log/etapa-04.md](ai-log/etapa-04.md) |

### Tabel de Verificare — Etapa 5 (State local, evenimente și interactivitate)

| ID | Cerință | Unde |
|---|---|---|
| S5-R1 | Utilizarea stării locale (`useState`) pentru gestionarea listei și a coșului | [frontend/src/App.jsx](frontend/src/App.jsx) |
| S5-R2 | Gestionarea evenimentelor de ștergere și marcare ca indisponibil (checkbox) | [frontend/src/components/ProdusCard.jsx](frontend/src/components/ProdusCard.jsx) |
| S5-R3 | Sistem de căutare în timp real și filtrare după titlu sau zonă | [frontend/src/pages/ProdusePage.jsx](frontend/src/pages/ProdusePage.jsx) |
| S5-R4 | Funcționalitate de favorite și coș de cumpărături cu calcularea totalului | [frontend/src/pages/CosPage.jsx](frontend/src/pages/CosPage.jsx) |
| S5-R5 | Sistem de oferte și propuneri de schimb pentru produse | [frontend/src/pages/ProdusDetaliuPage.jsx](frontend/src/pages/ProdusDetaliuPage.jsx) |
| S5-R6 | Comutarea dinamică a temei (Light/Dark Mode) | [frontend/src/index.css](frontend/src/index.css) |
| S5-R7 | Jurnalul AI completat în `ai-log/etapa-05.md` | [ai-log/etapa-05.md](ai-log/etapa-05.md) |

---

## Etapa 6: Date de la un mock API
Lista a fost servită inițial prin `json-server` din `db.json` (înlocuit din Etapa 9 cu backend propriu Express), cu stări de încărcare (`loading`), eroare (`error`) și centralizarea tuturor cererilor HTTP în `frontend/src/api.js`.

### Tabel de verificare — Etapa 6

| ID | Cerință | Unde | Cum se verifică |
|---|---|---|---|
| S6-R1 | API-ul pornește și ruta afișează JSON | `backend/package.json`, `backend/src/routes/produse.js` | `GET /produse` |
| S6-R2 | Datele nu sunt hardcodate în codul React | `frontend/src/pages/ProdusePage.jsx` (`useState([])`) | citire cod |
| S6-R3 | Mesaj de încărcare pe durata așteptării | `frontend/src/pages/ProdusePage.jsx` (`data-testid="loading"`) | încărcare pagină |
| S6-R4 | Mesaj de eroare când API-ul este oprit | `frontend/src/pages/ProdusePage.jsx` (`data-testid="error"`) | oprește backend, refresh |
| S6-R5 | `fetch` folosit doar în `api.js`, URL din variabila de mediu | `frontend/src/api.js`, `frontend/.env.example` | căutare `fetch` |
| S6-R6 | Secțiunea Etapa 6 în README + jurnalul AI | `README.md`, [ai-log/etapa-06.md](ai-log/etapa-06.md) | citire fișiere |
| S6-R7 | Commit-ul „Stage 6” publicat | istoric git | `git log` |

---

## Etapa 7: Formular controlat și validare
Produsele pot fi adăugate din interfață printr-un formular controlat (`ProdusForm.jsx`), validat client-side și server-side, iar fiecare modificare (adăugare, bifare, ștergere) trece prin API înainte de actualizarea listei.

### Tabel de verificare — Etapa 7

| ID | Cerință | Unde | Cum se verifică |
|---|---|---|---|
| S7-R1 | Formular controlat: `value` + `onChange` pe fiecare câmp | [ProdusForm.jsx](frontend/src/components/ProdusForm.jsx) | citire cod |
| S7-R2 | Titlul gol arată o eroare și nu trimite cerere | [ProdusForm.jsx](frontend/src/components/ProdusForm.jsx) (`valideaza`) | trimite gol, verifică Network |
| S7-R3 | Elementul adăugat apare în listă și rezistă la refresh | [ProdusePage.jsx](frontend/src/pages/ProdusePage.jsx), [api.js](frontend/src/api.js) | adaugă, refresh |
| S7-R4 | Bifarea și ștergerea rezistă la refresh | [ProdusePage.jsx](frontend/src/pages/ProdusePage.jsx), [MarketStalls3D.jsx](frontend/src/components/MarketStalls3D.jsx) | bifează/șterge, refresh |
| S7-R5 | Buton dezactivat în timpul trimiterii, formular golit doar la succes | [ProdusForm.jsx](frontend/src/components/ProdusForm.jsx) | oprește API și trimite |
| S7-R6 | `tw.json` și atributele `data-testid` obligatorii | [tw.json](tw.json), [ProdusCard.jsx](frontend/src/components/ProdusCard.jsx), [MarketStalls3D.jsx](frontend/src/components/MarketStalls3D.jsx) | `querySelectorAll` |
| S7-R7 | Secțiunea Etapa 7 în README + jurnalul AI | `README.md`, [ai-log/etapa-07.md](ai-log/etapa-07.md) | citire fișiere |
| S7-R8 | Commit-ul „Stage 7” publicat | istoric git | `git log` |

---

## Etapa 8: Navigare și stilizare pe componente
Aplicația este împărțită în pagini cu React Router: pagina de pornire 3D (`/`), catalogul cu tarabe 3D (`/produse`), pagina de detaliu (`/produse/:id`), conversații (`/conversatii`), coș (`/cos`), checkout (`/checkout`), cont (`/cont`), prezentare (`/despre`) și pagina 404 (`*`). Stilurile stau exclusiv în CSS Modules (`*.module.css`), iar `index.css` păstrează doar variabilele și clasele comune.

### Tabel de verificare — Etapa 8

| ID | Cerință | Unde | Cum se verifică |
|---|---|---|---|
| S8-R1 | Navigarea din antet schimbă pagina fără reîncărcare | [App.jsx](frontend/src/App.jsx), [Layout.jsx](frontend/src/components/Layout.jsx) | click linkuri, verifică Network |
| S8-R2 | Click pe un produs deschide pagina lui de detaliu | [MarketStalls3D.jsx](frontend/src/components/MarketStalls3D.jsx), [ProdusDetaliuPage.jsx](frontend/src/pages/ProdusDetaliuPage.jsx) | click pe titlul produsului |
| S8-R3 | Refresh pe URL-ul de detaliu funcționează; ID inexistent afișează eroare | [ProdusDetaliuPage.jsx](frontend/src/pages/ProdusDetaliuPage.jsx) | refresh `/produse/1`, deschide `/produse/999` |
| S8-R4 | Adresă necunoscută afișează pagina 404 a aplicației | [App.jsx](frontend/src/App.jsx) (`path="*"`), [NotFoundPage.jsx](frontend/src/pages/NotFoundPage.jsx) | deschide `/ceva` |
| S8-R5 | Fiecare componentă are `.module.css`; `index.css` are doar stiluri comune | `frontend/src/components`, `frontend/src/pages`, [index.css](frontend/src/index.css) | citire cod |
| S8-R6 | Atributele `data-testid` obligatorii și ruta `/produse/:id` | `Layout.jsx`, `MarketStalls3D.jsx`, `ProdusDetaliuPage.jsx`, `NotFoundPage.jsx` | `querySelector` în consolă |
| S8-R7 | Secțiunea Etapa 8 în README + jurnalul AI | `README.md`, [ai-log/etapa-08.md](ai-log/etapa-08.md) | citire fișiere |
| S8-R8 | Commit-ul „Stage 8” publicat | istoric git | `git log` |

---

## Stage 9: Own Backend with Express (Etapa 9)
`json-server` și `frontend/db.json` au fost eliminate complet din proiect. API-ul este un server propriu Node.js + **Express 5** în `backend/`, cu `app.js` separat de `server.js`, rute REST complete (`GET /produse`, `GET /produse/:id`, `POST /produse`, `PATCH /produse/:id`, `DELETE /produse/:id`), ruta `/health`, middleware `cors()` configurabil prin `CORS_ORIGIN`, validare server-side cu listă albă de câmpuri în `validation.js` și tratare centralizată a erorilor în format uniform `{ error: "..." }`. Frontend-ul citește și afișează direct `body.error` în `frontend/src/api.js`.

### Testare API cu `curl`
```bash
curl -s -w ' -> %{http_code}\n' http://localhost:3001/health
curl -s -w ' -> %{http_code}\n' -H "Authorization: Bearer $TOKEN" http://localhost:3001/produse
curl -s -w ' -> %{http_code}\n' -X POST http://localhost:3001/produse \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d '{"titlu":"Din curl","eticheta":"Vanzare","categorie_id":1}'
curl -s -w ' -> %{http_code}\n' -X POST http://localhost:3001/produse \
  -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d '{"titlu":""}'
curl -s -w ' -> %{http_code}\n' -H "Authorization: Bearer $TOKEN" http://localhost:3001/produse/999
```

### Tabel de verificare — Etapa 9

| ID | Cerință (Requirement) | Unde (Permalink) | Cum se verifică |
|---|---|---|---|
| S9-R1 | `npm run dev` / `npm start` în `backend/` pornește API-ul pe portul 3001 | [backend/package.json](backend/package.json), [backend/src/server.js](backend/src/server.js) | pornește serverul, deschide `/health` |
| S9-R2 | Toate cele cinci rute REST răspund cu codurile corecte (`200`, `201`, `204`, `400`, `404`) | [backend/src/routes/produse.js](backend/src/routes/produse.js) | comenzi `curl` de mai sus |
| S9-R3 | Datele invalide returnează `400` și `{ error: "..." }` | [backend/src/validation.js](backend/src/validation.js) | `POST /produse` cu titlu gol / obiect gol |
| S9-R4 | Aplicația React funcționează cu `json-server` și `db.json` eliminate | [frontend/package.json](frontend/package.json), [frontend/src/api.js](frontend/src/api.js) | verifică lipsa `json-server`, script `api` și `db.json` |
| S9-R5 | Zero erori CORS în consola browserului | [backend/src/app.js](backend/src/app.js) (`cors`) | deschide DevTools Console pe `http://localhost:5173` |
| S9-R6 | Secțiunea Etapa 9 în README + jurnalul AI | `README.md`, [ai-log/etapa-09.md](ai-log/etapa-09.md) | citire fișiere |
| S9-R7 | Commit-ul „Stage 9” publicat | istoric git | `git log` |

---

## Stage 10: MariaDB and Full CRUD (Etapa 10)
Datele sunt persistate într-o bază de date relațională **MariaDB 11.4** rulată în Docker (`docker-compose.yml` cu volum `db_data` și `healthcheck`). Schema (`database/schema.sql`, `SET NAMES utf8mb4`) definește 3 tabele (`users`, `categorii`, `produse`) cu chei primare, chei străine (`ON DELETE CASCADE`, `ON DELETE SET NULL`), `ENUM('Vanzare', 'Schimb', 'Donatie')` și `BOOLEAN`. Backend-ul folosește pool `mysql2/promise`, interogări strict parametrizate (`?`) și `LEFT JOIN categorii` (plus ruta `GET /categorii` și maparea `ER_NO_REFERENCED_ROW_2` → `400`). În frontend, `ProdusForm.jsx` este refolosit pentru adăugare și editare, categoriile apar pe carduri/listă/detaliu, iar pagina `/produse/:id` include **Editează** (`data-testid="detail-edit"`) și **Șterge** (`data-testid="detail-delete"`).

### Verificare rapidă bază de date & protecție SQL Injection
```bash
docker compose up -d
docker compose exec db mariadb -u targlocal -ptarglocal_parola_dev targlocal -t \
  -e "SELECT p.id, p.titlu, p.gata, p.eticheta, c.nume AS categorie_nume FROM produse p LEFT JOIN categorii c ON c.id = p.categorie_id"
```

### Tabel de verificare — Etapa 10

| ID | Cerință (Requirement) | Unde (Permalink) | Cum se verifică |
|---|---|---|---|
| S10-R1 | Trei tabele cu chei primare și chei străine (`users`, `categorii`, `produse`) | [database/schema.sql](database/schema.sql) | `SHOW TABLES`, `information_schema` |
| S10-R2 | Datele rezistă la repornirea serverului Node și a containerului Docker | [docker-compose.yml](docker-compose.yml) (`db_data`) | adaugă produs, restart, refresh |
| S10-R3 | Lista afișează numele categoriei adus prin `LEFT JOIN` (`GET /categorii`) | [backend/src/routes/produse.js](backend/src/routes/produse.js), [backend/src/routes/categorii.js](backend/src/routes/categorii.js), [tw.json](tw.json) | deschide `/produse` |
| S10-R4 | Adăugarea, modificarea, bifarea și ștergerea funcționează din UI | [ProdusForm.jsx](frontend/src/components/ProdusForm.jsx), [ProdusePage.jsx](frontend/src/pages/ProdusePage.jsx), [ProdusDetaliuPage.jsx](frontend/src/pages/ProdusDetaliuPage.jsx) | testează fiecare acțiune + `detail-edit`, `detail-delete` |
| S10-R5 | Nicio interogare nu construiește SQL din valori de la client (toate folosesc `?`) | [backend/src/routes/produse.js](backend/src/routes/produse.js) | test `DROP TABLE` în titlu și `GET /produse/1 OR 1=1` → `400` |
| S10-R6 | `.env` nu este pe GitHub, aplicația folosește utilizator dedicat (nu `root`) | [.gitignore](.gitignore), [.env.example](.env.example), [backend/.env.example](backend/.env.example) | verifică lista fișierelor din repo |
| S10-R7 | `docker compose up -d` pornește DB, `docker compose down -v` o resetează la `schema.sql` | [docker-compose.yml](docker-compose.yml) | rulează ambele comenzi |
| S10-R8 | Secțiunea Etapa 10 în README + jurnalul AI | `README.md`, [ai-log/etapa-10.md](ai-log/etapa-10.md) | citire fișiere |
| S10-R9 | Commit-ul „Stage 10” publicat | istoric git | `git log` |

---

## Stage 11: Authentication with JWT (Etapa 11)
Înregistrare (`POST /auth/register`), autentificare (`POST /auth/login`) și verificare sesiune (`GET /auth/me`) cu parole stocate exclusiv ca hash `bcryptjs` (cost 10) și token-uri **JWT** semnate cu `JWT_SECRET` (serverul refuză să pornească dacă `JWT_SECRET` lipsește sau are sub 32 de caractere). Rutele `/produse` sunt protejate cu middleware-ul `requireAuth`, iar **regula de proprietate** este aplicată pe server în toate cele 5 operații (`user_id` provine exclusiv din `req.user.id`, niciodată din `req.body`; accesul la produsul altui utilizator întoarce `404`). În React, `AuthContext` gestionează sesiunea și auto-logout-ul la `401`, `ProtectedRoute` protejează rutele private păstrând destinația cerută, iar `LoginPage`, `RegisterPage` și `Layout` expun fluxul complet cu atributele `data-testid` obligatorii.

### Testare proprietate și JWT cu `curl`
```bash
TOKEN=$(curl -s -X POST http://localhost:3001/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ana@targlocal.local","parola":"parola123"}' \
  | node -pe "JSON.parse(require('fs').readFileSync(0)).token")

curl -s -w ' -> %{http_code}\n' http://localhost:3001/produse                                          # 401
curl -s -w ' -> %{http_code}\n' -H "Authorization: Bearer $TOKEN" http://localhost:3001/produse        # 200 (doar produsele Anei)
curl -s -w ' -> %{http_code}\n' -H "Authorization: Bearer $TOKEN" http://localhost:3001/produse/9      # 404 (produsul lui Bogdan)
curl -s -w ' -> %{http_code}\n' -X DELETE -H "Authorization: Bearer $TOKEN" http://localhost:3001/produse/9 # 404
```

### Tabel de verificare — Etapa 11

| ID | Cerință (Requirement) | Unde (Permalink) | Cum se verifică |
|---|---|---|---|
| S11-R1 | `POST /auth/register` creează cont; parola salvată doar ca hash bcrypt `$2b$` | [backend/src/routes/auth.js](backend/src/routes/auth.js), [database/schema.sql](database/schema.sql) | `SELECT id, email, parola_hash FROM users` |
| S11-R2 | Login greșit întoarce `401` cu același mesaj pentru email inexistent și parolă greșită | [backend/src/routes/auth.js](backend/src/routes/auth.js) | testează parolă greșită și email inexistent |
| S11-R3 | Ruta protejată `/produse` întoarce `401` fără token sau cu token invalid | [backend/src/app.js](backend/src/app.js), [backend/src/middleware/auth.js](backend/src/middleware/auth.js) | `curl http://localhost:3001/produse` |
| S11-R4 | Doi utilizatori văd liste complet separate | [backend/src/routes/produse.js](backend/src/routes/produse.js) (`req.user.id`) | autentificare ca Ana, apoi ca Bogdan |
| S11-R5 | Produsul altui utilizator întoarce `404` la citire, modificare și ștergere | [backend/src/routes/produse.js](backend/src/routes/produse.js) (`loadProdusPropriu`) | `curl` cu token-ul Anei pe produsul `9` al lui Bogdan |
| S11-R6 | `user_id` provine exclusiv din `req.user.id` | [backend/src/routes/produse.js](backend/src/routes/produse.js), [backend/src/validation.js](backend/src/validation.js) | verificare lipsă `DEMO_USER_ID` și `req.body.user_id` |
| S11-R7 | Refresh păstrează sesiunea (`/auth/me`), iar butonul `Ieșire` (`logout`) o închide | [AuthContext.jsx](frontend/src/auth/AuthContext.jsx), [LoginPage.jsx](frontend/src/pages/LoginPage.jsx), [Layout.jsx](frontend/src/components/Layout.jsx) | login pe `/login`, refresh, apoi click *Ieșire* |
| S11-R8 | Secțiunea Etapa 11 în README + jurnalul AI | `README.md`, [ai-log/etapa-11.md](ai-log/etapa-11.md) | citire fișiere |
| S11-R9 | Commit-ul „Stage 11” publicat | istoric git | `git log` |

---

## Stage 12: Docker Compose (Etapa 12)
Întreaga aplicație rulează printr-o singură comandă cu Docker Compose (`db` **MariaDB 11.4**, `backend` **Express 5**, `frontend` **Nginx** care servește build-ul static React/Vite):

```bash
cp .env.example .env
docker compose up --build      # construiește imaginile și pornește toate cele 3 servicii
docker compose up -d           # pornire în fundal, fără rebuild
docker compose down            # oprește containerele păstrând datele din volumul db_data
docker compose down -v         # resetare completă a bazei de date la database/schema.sql
```

**App:** `http://localhost:8080` · **API:** `http://localhost:3001`

### Detalii tehnice Etapa 12
- **Backend pregătit pentru container (`backend/src/server.js`, `backend/Dockerfile`):** verifică `JWT_SECRET` (≥ 32 caractere), reîncearcă conectarea la MariaDB prin `asteaptaDb(10, 3000)` și aplică migrările idempotente (`ensureSchemaUpToDate()`), rulând sub utilizatorul non-root `node` pe `node:22-alpine`.
- **Frontend multi-stage (`frontend/Dockerfile`, `frontend/nginx.conf`):** construiește bundle-ul cu `node:22-alpine` primind `VITE_API_URL=http://localhost:3001` ca `ARG` de build (adresa văzută de browser), apoi servește fișierele statice din `nginx:1.27-alpine` cu regula `try_files $uri $uri/ /index.html` (refresh fără `404` pe orice rută React Router) și cache `immutable` pe `/assets/`.
- **Orchestrare (`docker-compose.yml`, `.env.example`):** `backend` pornește după ce `db` devine `healthy` (`condition: service_healthy`), folosește `DB_HOST=db` în rețeaua internă și `CORS_ORIGIN=http://localhost:8080`, iar secretele (`DB_ROOT_PASSWORD`, `DB_PASSWORD`, `JWT_SECRET`) folosesc `${VAR:?...}` pentru a refuza pornirea cu configurații incomplete.
- **Funcționalități circulare incluse în aplicație:** conversații izolate per cont & chat P2P (`backend/src/routes/conversatii.js`), profil/favorite/comenzi/notificări în MariaDB (`cont.js`, `notificari.js`), catalog comunitar (`GET /produse/comunitate`, `GET /produse/comunitate/:id`) păstrând `GET/PATCH/DELETE /produse/:id` strict pe proprietar (`404` pentru alt utilizator), negociere oferte, *Safe Midpoint* (`Leaflet`), *Preț Dinamic Anti-Risipă*, *Pașaport Circular + QR SVG* și *Scară 1:1* pe modelul 3D.

### Tabel de verificare — Etapa 12

| ID | Cerință (Requirement) | Unde (Permalink) | Cum se verifică |
|---|---|---|---|
| S12-R1 | Pe o clonă curată, `docker compose up --build` pornește toate cele trei servicii | [docker-compose.yml](docker-compose.yml), [backend/Dockerfile](backend/Dockerfile), [frontend/Dockerfile](frontend/Dockerfile) | clone, `cp .env.example .env`, `docker compose up --build` |
| S12-R2 | Aplicația se deschide pe portul `8080`, iar autentificarea funcționează | [docker-compose.yml](docker-compose.yml#L41-L65) (`CORS_ORIGIN`, `VITE_API_URL`) | deschide `http://localhost:8080` și autentifică-te pe `/login` |
| S12-R3 | Reîncărcarea unei pagini de detaliu nu dă `404` | [frontend/nginx.conf](frontend/nginx.conf#L33-L35) (`try_files`) | refresh pe `http://localhost:8080/produse/1` |
| S12-R4 | Datele rămân după `docker compose down` urmat de `up` | [docker-compose.yml](docker-compose.yml#L18-L22) (`db_data`) | adaugă element, `down`, `up -d`, verifică persistența |
| S12-R5 | În repository există `.env.example`, dar nu și `.env` | [.env.example](.env.example), [.gitignore](.gitignore) | verifică lista fișierelor din repository |
| S12-R6 | `package-lock.json` este publicat pe GitHub pentru ambele proiecte | [backend/package-lock.json](backend/package-lock.json), [frontend/package-lock.json](frontend/package-lock.json) | verifică lista fișierelor din repository |
| S12-R7 | Secțiunea Etapa 12 în README + jurnalul AI completat | [README.md](README.md), [ai-log/etapa-12.md](ai-log/etapa-12.md) | citire fișiere |
| S12-R8 | Commit-ul „Stage 12” publicat pe GitHub | [fb1b52f](https://github.com/aditaceausescu25-beep/reposity-pentru-proiect-tw/commit/fb1b52f) | `git log` |
