# Jurnal utilizare AI - Etapa 10 (Persistență MariaDB în Docker și CRUD complet)

**Prompt 1:** Cum configurez MariaDB 11.4 în Docker Compose cu persistență pe volum, inițializare automată din `database/schema.sql` și `healthcheck`, fără să urc parolele pe GitHub?
**Răspuns AI:** Mi-a generat `docker-compose.yml` cu serviciul `db` (`mariadb:11.4`), volumul numit `db_data:/var/lib/mysql`, montarea `./database/schema.sql:/docker-entrypoint-initdb.d/01-schema.sql:ro` și `healthcheck.sh`, iar parolele au fost separate în `.env` (exclus prin `.gitignore`) cu valori de referință sincronizate în `.env.example` și `backend/.env.example`.

**Prompt 2:** Cum proiectez schema relațională din `database/schema.sql` cu 3 tabele (`users`, `categorii`, `produse`), chei străine, `ENUM`, `BOOLEAN` și suport complet pentru diacritice românești?
**Răspuns AI:** Mi-a arătat că prima linie executabilă trebuie să fie `SET NAMES utf8mb4;` împreună cu `CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`, iar tabela `produse` leagă `user_id` cu `ON DELETE CASCADE`, `categorie_id` cu `ON DELETE SET NULL`, `eticheta ENUM('Vanzare', 'Schimb', 'Donatie')` și `gata BOOLEAN NOT NULL DEFAULT FALSE`.

**Prompt 3:** Cum rescriu rutele din `backend/src/routes/produse.js` pe `mysql2/promise` astfel încât să previn complet SQL injection, să aduc numele categoriei prin `LEFT JOIN` și să transform eroarea de cheie străină în `400 Bad Request`?
**Răspuns AI:** Am creat pool-ul în `backend/src/db.js`, am folosit exclusiv interogări parametrizate cu `?`, am definit interogarea `SELECT_PRODUS` cu `LEFT JOIN categorii c ON c.id = p.categorie_id`, am mapat `gata: Boolean(row.gata)` și am tratat `err.code === "ER_NO_REFERENCED_ROW_2"` în middleware-ul de erori din `backend/src/app.js` cu status `400` și mesajul `"Categoria nu există"`.

**Prompt 4:** Cum refolosesc componenta `ProdusForm.jsx` din Târg Local atât pentru adăugare în catalog, cât și pentru editare în pagina de detaliu `/produse/:id`, păstrând designul și previzualizarea live?
**Răspuns AI:** Am extins `ProdusForm.jsx` cu props-urile `categorii`, `initial`, `onSubmit` (cu fallback la `onAdd`), `submitLabel`, `resetDupaSalvare` și `arataStatus`, am adăugat selectul `data-testid="form-categorie_id"` (convertind `""` în `null` și restul în `Number`) și bifa `data-testid="form-gata"` vizibilă la editare.

**Prompt 5:** Cum integrez editarea, ștergerea și afișarea categoriilor în `ProdusePage.jsx`, `MarketStalls3D.jsx` și `ProdusDetaliuPage.jsx` fără să stric scena 3D?
**Răspuns AI:** Am încărcat produsele și categoriile în paralel cu `Promise.all([fetchProduse(), fetchCategorii()])`, am afișat `categorie_nume` pe carduri, în panoul lateral al tarabelor 3D și în detaliu, și am adăugat acțiunile complete de bifare, ștergere și editare (inclusiv `data-testid="detail-edit"`, `detail-delete`, `item`, `item-link`, `item-toggle`, `item-delete`).
