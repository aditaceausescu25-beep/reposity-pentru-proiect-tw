# Jurnal utilizare AI - Etapa 11 (Autentificare JWT și proprietatea datelor)

**Prompt 1:** Cum implementez înregistrarea și autentificarea în Express cu parole salvate ca hash `bcrypt` și token-uri `JWT`, fără să expun vreodată hash-ul sau informații despre conturile existente?
**Răspuns AI:** Am creat `backend/src/routes/auth.js` cu `POST /auth/register` (validare nume, email, parolă ≥ 8 caractere, hash `bcryptjs` cu cost 10, `409 Conflict` pe `ER_DUP_ENTRY`), `POST /auth/login` (mesaj identic `"Email sau parolă greșită"` cu status `401` atât pentru email inexistent cât și pentru parolă greșită) și `GET /auth/me`, folosind helper-ul `userPublic()` ca `parola_hash` să nu fie trimis niciodată spre client.

**Prompt 2:** Cum mă asigur că serverul nu pornește fără `JWT_SECRET` valid și că niciun utilizator nu poate accesa sau modifica produsele altui utilizator (nici măcar cu `curl`)?
**Răspuns AI:** Am adăugat verificarea de pornire din `backend/src/server.js` (`JWT_SECRET.length >= 32`), middleware-ul `requireAuth` din `backend/src/middleware/auth.js` aplicat pe `app.use("/produse", requireAuth, produseRouter)`, iar în `backend/src/routes/produse.js` toate cele 5 operații (`GET`, `GET /:id`, `POST`, `PATCH`, `DELETE`) filtrează strict după `req.user.id` din token (ignorând orice `user_id` din `req.body`) și întorc `404` pentru produsul altui utilizator.

**Prompt 3:** Cum gestionez în React sesiunea JWT, trimiterea automată a antetului `Authorization: Bearer`, expirarea token-ului (401) și păstrarea sesiunii la refresh?
**Răspuns AI:** În `frontend/src/api.js` am adăugat `getToken`, `setToken`, `setUnauthorizedHandler` și atașarea automată a header-ului `Authorization: Bearer <token>` în `request()`. În `frontend/src/auth/AuthContext.jsx`, `AuthProvider` verifică la montare token-ul existent prin `GET /auth/me`, iar dacă serverul răspunde `401` pe o rută protejată, scoate utilizatorul din cont curat.

**Prompt 4:** Cum protejez rutele private ale aplicației păstrând intact Pavilionul 3D de pe `/` și pagina publică `/despre`?
**Răspuns AI:** Am creat `frontend/src/auth/ProtectedRoute.jsx` care salvează pagina cerută în `state={{ from: location }}` și redirecționează spre `/login`. În `App.jsx`, rutele `/`, `/despre`, `/login` și `/register` rămân publice, iar `/produse`, `/produse/:id`, `/conversatii`, `/cos`, `/checkout` și `/cont` sunt protejate. Am adăugat `LoginPage.jsx` și `RegisterPage.jsx` (cu `data-testid="login-email"`, `login-password`, `login-submit`, `login-error`) și butonul *Ieșire* (`data-testid="logout"`) + numele utilizatorului în `Layout.jsx`.

**Prompt 5:** Cum evit erorile `401` în consolă când un vizitator neautentificat intră pe pagina publică `/despre` sau deschide paleta de comenzi?
**Răspuns AI:** Am verificat starea `user` din `useAuth()` în `DesprePage.jsx` și `CommandPalette.jsx`, apelând `fetchProduse()` doar atunci când există un utilizator autentificat. De asemenea, am adăugat în `database/schema.sql` doi utilizatori demo (`ana@targlocal.local` și `bogdan@targlocal.local`, parolă `parola123`) cu produse distincte pentru demonstrarea imediată a separării datelor.
