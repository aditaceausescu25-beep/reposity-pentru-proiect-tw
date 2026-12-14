-- Schema Târg Local (Etapele 10 & 11)
-- Rulează automat la prima pornire a containerului de MariaDB
-- (montat în /docker-entrypoint-initdb.d prin docker-compose.yml)

-- Fără această linie, diacriticele se pot salva greșit
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS targlocal
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE targlocal;

DROP TABLE IF EXISTS notificari;
DROP TABLE IF EXISTS comenzi;
DROP TABLE IF EXISTS favorite;
DROP TABLE IF EXISTS conversatii;
DROP TABLE IF EXISTS produse;
DROP TABLE IF EXISTS categorii;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nume VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  parola_hash VARCHAR(255) NOT NULL,
  telefon VARCHAR(30) NULL,
  oras VARCHAR(80) NULL,
  adresa VARCHAR(200) NULL,
  bio VARCHAR(280) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE categorii (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nume VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE produse (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  categorie_id INT UNSIGNED NULL,
  titlu VARCHAR(100) NOT NULL,
  gata BOOLEAN NOT NULL DEFAULT FALSE,
  eticheta ENUM('Vanzare', 'Schimb', 'Donatie') NOT NULL DEFAULT 'Vanzare',
  pret VARCHAR(50) NOT NULL DEFAULT '0 RON',
  pret_numeric DECIMAL(10, 2) NOT NULL DEFAULT 0,
  descriere TEXT NULL,
  motiv_vanzare VARCHAR(255) NULL,
  zona VARCHAR(120) NOT NULL DEFAULT 'București',
  imagine LONGTEXT NULL,
  imagini LONGTEXT NULL,
  oferte LONGTEXT NULL,
  comentarii LONGTEXT NULL,
  rezervare LONGTEXT NULL,
  pret_dinamic LONGTEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_produse_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_produse_categorie
    FOREIGN KEY (categorie_id) REFERENCES categorii (id) ON DELETE SET NULL,
  INDEX idx_produse_user (user_id)
);

CREATE TABLE conversatii (
  id VARCHAR(100) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  peer_user_id INT UNSIGNED NULL,
  produs_id INT UNSIGNED NULL,
  produs_titlu VARCHAR(150) NOT NULL,
  produs_pret VARCHAR(60) NOT NULL DEFAULT 'Disponibil',
  produs_zona VARCHAR(120) NOT NULL DEFAULT 'Comunitate locală',
  vanzator VARCHAR(120) NOT NULL DEFAULT 'Client Târg Local',
  necitite INT UNSIGNED NOT NULL DEFAULT 0,
  barter_chain LONGTEXT NULL,
  mesaje LONGTEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, id),
  CONSTRAINT fk_conversatii_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  INDEX idx_conversatii_user_updated (user_id, updated_at),
  INDEX idx_conversatii_peer (user_id, peer_user_id)
);

CREATE TABLE favorite (
  user_id INT UNSIGNED NOT NULL,
  produs_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, produs_id),
  CONSTRAINT fk_favorite_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_favorite_produs
    FOREIGN KEY (produs_id) REFERENCES produse (id) ON DELETE CASCADE
);

CREATE TABLE comenzi (
  id VARCHAR(80) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  data_afisata VARCHAR(60) NOT NULL,
  total DECIMAL(10, 2) NOT NULL DEFAULT 0,
  co2_economisit INT UNSIGNED NOT NULL DEFAULT 0,
  metoda_plata VARCHAR(80) NOT NULL,
  adresa VARCHAR(255) NOT NULL,
  telefon VARCHAR(40) NOT NULL,
  produse LONGTEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, id),
  CONSTRAINT fk_comenzi_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  INDEX idx_comenzi_user_created (user_id, created_at)
);

CREATE TABLE notificari (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  tip VARCHAR(40) NOT NULL,
  titlu VARCHAR(160) NOT NULL,
  mesaj VARCHAR(400) NOT NULL,
  link VARCHAR(200) NULL,
  citita BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notificari_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  INDEX idx_notificari_user (user_id, citita, created_at)
);

-- Categorii inițiale
INSERT INTO categorii (id, nume) VALUES
  (1, 'Mobilitate'),
  (2, 'Electronice'),
  (3, 'Casă & Bucătărie'),
  (4, 'Educație & Lectură'),
  (5, 'Mobilier'),
  (6, 'Muzică & Hobby'),
  (7, 'Sport & Timp liber');

-- Utilizatori demo, parola pentru amândoi: parola123 (hash bcrypt, cost 10, salt diferit)
INSERT INTO users (id, nume, email, parola_hash) VALUES
  (1, 'Ana Demo', 'ana@targlocal.local',
   '$2b$10$2/QBQq//crjdd8zBA0lnhO7g//5yJTPW3c2lTe4yLonctB/1FgOQq'),
  (2, 'Bogdan Demo', 'bogdan@targlocal.local',
   '$2b$10$qNbelxpV8Wibs81MFj6l1.4Mwau8NDN5Uf0XRsvkZ1q01cuLQzEDK');

-- Produse inițiale separate pe cei doi utilizatori demo
INSERT INTO produse (
  user_id, categorie_id, titlu, gata, eticheta,
  pret, pret_numeric, descriere, motiv_vanzare, zona, imagine,
  oferte, comentarii, rezervare
) VALUES
  (
    1, 1, 'Bicicletă pentru copii', FALSE, 'Donatie',
    'Gratuit', 0,
    'Bicicletă ușoară cu roți de 16 inch și cadru solid din aluminiu, potrivită pentru copii cu vârsta între 5 și 8 ani (înălțime 105–125 cm). A fost folosită două veri doar prin parc și păstrată mereu în interior, fără rugină sau lovituri pe cadru. Vine echipată cu apărătoare de lanț completă, sonerie, cric lateral, frâne V-brake reglate recent și roți ajutătoare detașabile incluse. Se poate vedea și testa împreună cu copilul în zona Dristor, la o oră convenabilă.',
    'Copilul a crescut.',
    'Sector 3, Dristor',
    'https://images.unsplash.com/photo-1576435728678-68d0fbf94e91?auto=format&fit=crop&w=500&q=80',
    '[]',
    '[{"id":"def-1-1","autor":"Mihai Popa","data":"acum 5 ore","rating":5,"text":"Arată mult mai bine decât mă așteptam pentru un produs din comunitate. Se vede că a fost păstrat cu grijă.","util":5},{"id":"def-1-2","autor":"Andreea S.","data":"ieri","rating":5,"text":"Am verificat zona (Sector 3, Dristor), e foarte ușor de ajuns. Sper să mai fie disponibil până diseară!","util":2}]',
    NULL
  ),
  (
    1, 4, 'Culegere mate clasa a X-a', FALSE, 'Schimb',
    'Schimb', 0,
    'Culegere de matematică pentru clasa a X-a (M1 și M2), ediția Editura Paralela 45, cu toate capitolele de algebră și geometrie analitică complete. Coperțile sunt curate, paginile nu sunt rupte sau îndoite, iar în interior există doar câteva sublinieri discrete cu creionul la exercițiile de recapitulare. Conține teste recapitulative, probleme progresive pentru olimpiadă și secțiunea de indicații și răspunsuri la final. Se poate răsfoi fără grabă la predarea personală în Cluj-Napoca.',
    'Am terminat liceul.',
    'Cluj-Napoca',
    'https://images.unsplash.com/photo-1532012197267-da84d127e765?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    1, 2, 'Monitor LCD vechi', TRUE, 'Vanzare',
    '150 RON', 150,
    'Monitor LCD de 19 inch (raport 5:4, rezoluție 1280×1024), perfect funcțional, fără pixeli morți, pete sau linii pe ecran. Carcasa prezintă urme fine de utilizare normală, însă panoul afișează culori clare și uniforme, fiind ideal ca ecran secundar pentru birou sau studiu. Se predă împreună cu cablul de alimentare, cablu VGA/DVI și suportul original reglabil pe înclinare. Se poate conecta și verifica pe loc la predare în Sector 6.',
    'Upgrade la 27 inch.',
    'București, Sector 6',
    'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=500&q=80',
    '[{"id":1,"tip":"pret","valoare":130,"autor":"Mihai"}]', '[]', NULL
  ),
  (
    1, 3, 'Set de oale inox', FALSE, 'Donatie',
    'Gratuit', 0,
    'Set format din 4 oale din oțel inoxidabil 18/10 cu capacitate între 1,5 L și 5 L, compatibile atât cu plita pe gaz, cât și cu inducție. Au fund capsulat gros pentru distribuție uniformă a căldurii și au fost folosite cu grijă, având doar mici urme normale de utilizare pe exterior. Fiecare oală vine cu capacul ei original din sticlă termorezistentă cu orificiu de abur și mânere bine fixate. Pot fi inspectate în detaliu la ridicarea din Brașov.',
    'Eliberăm spațiul.',
    'Brașov',
    'https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    1, 3, 'Aspirator vertical', FALSE, 'Vanzare',
    '250 RON', 250,
    'Aspirator vertical cu fir, putere 600W și greutate redusă (circa 2 kg), foarte manevrabil în garsoniere și apartamente cu suprafețe mixte. A fost folosit puțin peste un an, cu filtrul HEPA și recipientul ciclonic de 0,8 L curățate regulat după fiecare utilizare. Include peria principală pentru parchet și covoare, duza îngustă pentru colțuri, peria mică pentru tapițerie și cablu de alimentare de 5 metri. Se poate porni și proba pe loc la predarea din Timișoara.',
    'Mutare.',
    'Timișoara',
    'https://images.unsplash.com/photo-1558317374-067fb5f30001?auto=format&fit=crop&w=500&q=80',
    '[{"id":1,"tip":"pret","valoare":220,"autor":"Elena"}]', '[]', NULL
  ),
  (
    1, 6, 'Chitară acustică Yamaha', FALSE, 'Vanzare',
    '400 RON', 400,
    'Chitară acustică full-size (4/4) Yamaha, model ideal pentru începători și nivel intermediar, cu top din molid și grif confortabil cu acțiune joasă. Nu are fisuri sau lovituri majore pe cutia de rezonanță, cheițele de acordaj țin foarte bine acordajul, iar corzile din bronz (calibru 011) au fost schimbate recent. Se oferă împreună cu husă textilă căptușită, două pene și un acordor clip-on funcțional. Se poate cânta și proba în liniște la predare în zona Copou, Iași.',
    'Trec la chitară electrică.',
    'Iași, Copou',
    'https://images.unsplash.com/photo-1510915361894-db8b60106cb1?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    1, 5, 'Pătuț bebe pliant', TRUE, 'Donatie',
    'Gratuit', 0,
    'Pătuț pliant pentru bebeluși și copii mici (0–3 ani, dimensiuni standard 120×60 cm), cu pereți laterali din plasă respirabilă și sistem rapid de pliere tip umbrelă. Materialul textil este curat și igienizat, fără pete sau rupturi, fiind folosit doar în câteva vacanțe de weekend și păstrat în casă. Include salteaua pliabilă de bază, o saltea suplimentară mai fermă cu husă detașabilă lavabilă, plasă anti-țânțari și geanta originală cu mâner. Putem desface și plia pătuțul împreună la predare în Constanța.',
    'Nu mai călătorim cu cel mic.',
    'Constanța, Tomis',
    'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    1, 3, 'Espressor cafea cu capsule', FALSE, 'Vanzare',
    '200 RON', 200,
    'Espressor compact cu capsule, presiune 19 bar și timp de încălzire sub 30 de secunde, folosit aproximativ 6 luni doar cu apă filtrată. A fost decalcifiat periodic, nu are scurgeri sau zgârieturi vizibile și prepară atât espresso scurt (40 ml), cât și lungo (110 ml) cu cremă bogată. Vine cu rezervorul detașabil de 0,7 L, tăvița reglabilă pentru căni înalte, manualul de utilizare și un set de 10 capsule compatibile cadou. Se poate testa cu o cafea proaspătă la ridicarea din centrul Sibiului.',
    'Primit cadou un espressor automat.',
    'Sibiu, Centru',
    'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    2, 1, 'Set 4 anvelope de iarnă', FALSE, 'Vanzare',
    '600 RON', 600,
    'Set complet de 4 anvelope de iarnă dimensiune 195/65 R15 (indice 91T, marcaj M+S și 3PMSF), rulate un singur sezon aproximativ 4.500 km în regim urban. Profilul rămas este uniform, de circa 7–7,5 mm pe toate cele patru bucăți, fără galme, tăieturi, petice sau uzură neuniformă. Au fost depozitate corect în garaj uscat și ferit de soare, în saci individuali de protecție. Se pot verifica vizual și măsura profilul pe loc la predarea din Oradea.',
    'Am schimbat mașina.',
    'Oradea',
    'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    2, 7, 'Rucsac munte 50L', FALSE, 'Schimb',
    'Schimb', 0,
    'Rucsac de drumeție cu volum de 50L, cadru intern ergonomic din aluminiu și sistem de spate ventilat reglabil pe înălțime, potrivit pentru ture de 2–4 zile. Materialul rezistent la abraziune nu are rupturi, iar toate fermoarele, cataramele și chingile de compresie funcționează impecabil. Dispune de compartiment separat pentru sacul de dormit, buzunare laterale elastice pentru bidon, prindere pentru bețe de trekking și husă de ploaie dedicată integrată la bază. Se poate proba încărcat și ajusta la întâlnirea din Brașov.',
    'Prea mare pentru drumețiile mele scurte. Caut ceva de 30L.',
    'Brașov, Noua',
    'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    2, 1, 'Trotinetă electrică', FALSE, 'Vanzare',
    '900 RON', 900,
    'Trotinetă electrică pliabilă cu motor de 350W, viteză maximă 25 km/h și autonomie reală de 22–25 km pe mod standard, ideală pentru naveta zilnică prin oraș. A fost ținută exclusiv în apartament și încărcată corect, având frână pe disc pe spate plus frână regenerativă, far LED și stop funcționale. Vine împreună cu încărcătorul original, un cauciuc de rezervă de 8,5 inch și cheia imbus pentru reglaje rapide. Se poate testa pe alee sau în parcul IOR la predarea din București, Titan.',
    'Trecere la bicicletă.',
    'București, Titan',
    'https://images.unsplash.com/photo-1558981806-ec527fa84c39?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    2, 5, 'Lustră modernă sufragerie', FALSE, 'Donatie',
    'Gratuit', 0,
    'Lustră modernă pentru living sau dining, cu structură metalică negru mat și trei abajururi geometrice deschise, lungime aproximativ 65 cm și înălțime reglabilă. A fost montată într-o sufragerie fără fum și arată ca nouă, fără zgârieturi pe finisaj sau defecte la dulii (soclu standard E27). Se oferă completă cu suportul de prindere pe tavan, clemele de conectare și cele 3 becuri LED cu lumină caldă (3000K) incluse. Poate fi verificată și preluată ușor din Craiova.',
    'Renovare și schimbare design interior.',
    'Craiova',
    'https://images.unsplash.com/photo-1540932239986-30128078f3c5?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    2, 5, 'Bibliotecă lemn masiv', FALSE, 'Schimb',
    'Schimb', 0,
    'Bibliotecă solidă din lemn masiv finisaj nuc cald, dimensiuni generoase 200 cm lungime × 185 cm înălțime × 34 cm adâncime, cu polițe rezistente pentru cărți grele. Suprafața lăcuită mat este foarte bine întreținută, fără umflături sau piese slăbite, având doar două-trei urme discrete aproape invizibile la baza unui picior. Include 5 niveluri de rafturi și două dulăpioare inferioare cu uși și feronerie metalică funcțională; se poate demonta parțial pentru transport. Se poate viziona înainte de schimb în Pitești.',
    'Reamenajare cameră.',
    'Pitești',
    'https://images.unsplash.com/photo-1594626119520-e2434d284f93?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    2, 7, 'Skateboard profesional', FALSE, 'Vanzare',
    '120 RON', 120,
    'Skateboard complet tip street (lățime 8.0 inch), cu placă din 7 straturi de arțar canadian presat la rece și griptape aderent în stare impecabilă. Este practic nefolosit, fără ciobituri la nose sau tail, echipat cu axe din aluminiu rezistent, rulmenți ABEC-7 rapizi și roți din poliuretan 52 mm / 99A. Nu necesită nicio investiție suplimentară și este pregătit atât pentru începători, cât și pentru trick-uri în skatepark. Se poate inspecta și încerca pe loc la predarea din Galați.',
    'Nu l-am folosit niciodată.',
    'Galați',
    'https://images.unsplash.com/photo-1547447134-cd3f5c716027?auto=format&fit=crop&w=500&q=80',
    '[{"id":1796204378547,"tip":"schimb","autor":"Marian","produsOferit":"Căști studio","valoare":100}]',
    '[]', NULL
  ),
  (
    2, NULL, 'Set 6 pahare de cristal', TRUE, 'Donatie',
    'Gratuit', 0,
    'Set elegant de 6 pahare din cristal transparent cu tăietură fină fațetată (capacitate 300 ml fiecare), potrivite pentru apă, sucuri sau băuturi fine la mesele festive. Au fost primite cadou și nu au fost folosite niciodată, neavând nicio ciobitură, zgârietură sau urmă de calcar. Se predau ambalate individual cu separatoare de protecție, direct în cutia originală rigidă, ușor de transportat în siguranță. Pot fi verificate bucată cu bucată la ridicarea din Arad.',
    'Nu consumăm băuturi fine.',
    'Arad',
    'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  );

-- Conversații inițiale separate pe fiecare cont demo (fiecare utilizator își vede exclusiv propriile discuții)
INSERT INTO conversatii (
  id, user_id, produs_id, produs_titlu, produs_pret, produs_zona, vanzator, necitite, barter_chain, mesaje
) VALUES
  (
    'conv-1', 1, 1, 'Bicicletă pentru copii', 'Gratuit', 'Sector 3, Dristor', 'Andreea M.', 1, NULL,
    '[{"id":"m-101","expeditor":"vanzator","text":"Bună, Ana! Mai este disponibilă bicicleta pentru copii? O pot ridica azi după 17:30 la metrou Dristor.","ora":"10:14"},{"id":"m-102","expeditor":"eu","text":"Bună, Andreea! Da, este încă disponibilă și în stare excelentă.","ora":"10:18"},{"id":"m-103","expeditor":"vanzator","text":"Super, atunci ne vedem diseară la 18:00 la ieșirea principală?","ora":"10:21"}]'
  ),
  (
    'conv-6', 1, 6, 'Chitară acustică Yamaha', '400 RON', 'Iași, Copou', 'Vlad Popescu', 0, NULL,
    '[{"id":"m-201","expeditor":"vanzator","text":"Salut! Se poate proba chitara înainte de predare? Vine și cu husă?","ora":"Ieri, 18:40"},{"id":"m-202","expeditor":"eu","text":"Sigur că se poate proba! Corzile sunt schimbate săptămâna trecută și ofer și husa cadou.","ora":"Ieri, 18:52"}]'
  ),
  (
    'conv-8', 1, 8, 'Espressor cafea cu capsule', '200 RON', 'Sibiu, Centru', 'Ioana D.', 0, NULL,
    '[{"id":"m-301","expeditor":"vanzator","text":"Bună! Accepți și 180 RON cu ridicare personală mâine din centru?","ora":"Ieri, 14:10"},{"id":"m-302","expeditor":"eu","text":"Da, e în regulă 180 RON dacă îl ridici mâine. Îl păstrez pentru tine!","ora":"Ieri, 14:25"}]'
  ),
  (
    'conv-11', 2, 11, 'Trotinetă electrică', '900 RON', 'București, Titan', 'Alexandru R.', 1, NULL,
    '[{"id":"m-401","expeditor":"vanzator","text":"Salut, Bogdan! Cât mai ține bateria la trotineta electrică? Aș vrea să o testez azi în parcul IOR.","ora":"09:42"},{"id":"m-402","expeditor":"eu","text":"Salut! Scoate lejer 22–25 km reali pe mod standard. Ne putem vedea după 18:00 în Titan.","ora":"09:50"},{"id":"m-403","expeditor":"vanzator","text":"Perfect! Îți scriu la 17:30 când pornesc spre parc.","ora":"09:54"}]'
  ),
  (
    'conv-14', 2, 14, 'Skateboard profesional', '120 RON', 'Galați', 'Marian T.', 0, NULL,
    '[{"id":"m-501","expeditor":"vanzator","text":"Salut! Am trimis o ofertă de schimb cu niște căști de studio pentru skateboard. Te-ar interesa?","ora":"Ieri, 16:15"},{"id":"m-502","expeditor":"eu","text":"Sună interesant! Îmi poți spune modelul exact al căștilor și când ne putem vedea în Galați?","ora":"Ieri, 16:28"}]'
  ),
  (
    'conv-10', 2, 10, 'Rucsac munte 50L', 'Schimb', 'Brașov, Noua', 'Cristina P.', 0, NULL,
    '[{"id":"m-601","expeditor":"vanzator","text":"Bună! Am văzut că vrei un rucsac mai mic de 30L. Am unul Quechua 30L aproape nou, facem schimb?","ora":"Ieri, 11:20"},{"id":"m-602","expeditor":"eu","text":"Da, exact așa ceva caut! Ne putem întâlni în weekend în Brașov să le vedem pe amândouă.","ora":"Ieri, 11:37"}]'
  );
