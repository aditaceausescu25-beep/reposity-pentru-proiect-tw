-- Schema Târg Local (Etapele 10 & 11)
-- Rulează automat la prima pornire a containerului de MariaDB
-- (montat în /docker-entrypoint-initdb.d prin docker-compose.yml)

-- Fără această linie, diacriticele se pot salva greșit
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS targlocal
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE targlocal;

DROP TABLE IF EXISTS produse;
DROP TABLE IF EXISTS categorii;
DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nume VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  parola_hash VARCHAR(255) NOT NULL,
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
  oferte LONGTEXT NULL,
  comentarii LONGTEXT NULL,
  rezervare LONGTEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_produse_user
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_produse_categorie
    FOREIGN KEY (categorie_id) REFERENCES categorii (id) ON DELETE SET NULL,
  INDEX idx_produse_user (user_id)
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
    'Stare excelentă, potrivită pentru copii de 5-8 ani.',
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
    'Editura Paralela 45, completă.',
    'Am terminat liceul.',
    'Cluj-Napoca',
    'https://images.unsplash.com/photo-1532012197267-da84d127e765?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    1, 2, 'Monitor LCD vechi', TRUE, 'Vanzare',
    '150 RON', 150,
    'Diagonala 19 inch, perfect funcțional.',
    'Upgrade la 27 inch.',
    'București, Sector 6',
    'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=500&q=80',
    '[{"id":1,"tip":"pret","valoare":130,"autor":"Mihai"}]', '[]', NULL
  ),
  (
    1, 3, 'Set de oale inox', FALSE, 'Donatie',
    'Gratuit', 0,
    'Folosite, dar în stare bună.',
    'Eliberăm spațiul.',
    'Brașov',
    'https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    1, 3, 'Aspirator vertical', FALSE, 'Vanzare',
    '250 RON', 250,
    'Putere 600W, ideal pentru spații mici.',
    'Mutare.',
    'Timișoara',
    'https://images.unsplash.com/photo-1558317374-067fb5f30001?auto=format&fit=crop&w=500&q=80',
    '[{"id":1,"tip":"pret","valoare":220,"autor":"Elena"}]', '[]', NULL
  ),
  (
    1, 6, 'Chitară acustică Yamaha', FALSE, 'Vanzare',
    '400 RON', 400,
    'Model entry-level, corzi noi schimbate.',
    'Trec la chitară electrică.',
    'Iași, Copou',
    'https://images.unsplash.com/photo-1510915361894-db8b60106cb1?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    1, 5, 'Pătuț bebe pliant', TRUE, 'Donatie',
    'Gratuit', 0,
    'Include saltea suplimentară și geantă de transport.',
    'Nu mai călătorim cu cel mic.',
    'Constanța, Tomis',
    'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    1, 3, 'Espressor cafea cu capsule', FALSE, 'Vanzare',
    '200 RON', 200,
    'Folosit 6 luni, stare impecabilă de funcționare.',
    'Primit cadou un espressor automat.',
    'Sibiu, Centru',
    'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    2, 1, 'Set 4 anvelope de iarnă', FALSE, 'Vanzare',
    '600 RON', 600,
    'Dimensiune 195/65/R15, rulate un singur sezon.',
    'Am schimbat mașina.',
    'Oradea',
    'https://images.unsplash.com/photo-1578632767115-351597cf2477?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    2, 7, 'Rucsac munte 50L', FALSE, 'Schimb',
    'Schimb', 0,
    'Impermeabil, cu husă de ploaie inclusă.',
    'Prea mare pentru drumețiile mele scurte. Caut ceva de 30L.',
    'Brașov, Noua',
    'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    2, 1, 'Trotinetă electrică', FALSE, 'Vanzare',
    '900 RON', 900,
    'Autonomie 25 km, viteză maximă 25 km/h.',
    'Trecere la bicicletă.',
    'București, Titan',
    'https://images.unsplash.com/photo-1558981806-ec527fa84c39?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    2, 5, 'Lustră modernă sufragerie', FALSE, 'Donatie',
    'Gratuit', 0,
    'Design minimalist cu 3 becuri LED incluse.',
    'Renovare și schimbare design interior.',
    'Craiova',
    'https://images.unsplash.com/photo-1540932239986-30128078f3c5?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    2, 5, 'Bibliotecă lemn masiv', FALSE, 'Schimb',
    'Schimb', 0,
    'Culoare nuc, lungime 2 metri, stare foarte bună.',
    'Reamenajare cameră.',
    'Pitești',
    'https://images.unsplash.com/photo-1594626119520-e2434d284f93?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  ),
  (
    2, 7, 'Skateboard profesional', FALSE, 'Vanzare',
    '120 RON', 120,
    'Placă din arțar canadian, roți poliuretan.',
    'Nu l-am folosit niciodată.',
    'Galați',
    'https://images.unsplash.com/photo-1547447134-cd3f5c716027?auto=format&fit=crop&w=500&q=80',
    '[{"id":1796204378547,"tip":"schimb","autor":"Marian","produsOferit":"Căști studio","valoare":100}]',
    '[]', NULL
  ),
  (
    2, NULL, 'Set 6 pahare de cristal', TRUE, 'Donatie',
    'Gratuit', 0,
    'Primit cadou, nefolosite, în cutia originală.',
    'Nu consumăm băuturi fine.',
    'Arad',
    'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=500&q=80',
    '[]', '[]', NULL
  );
