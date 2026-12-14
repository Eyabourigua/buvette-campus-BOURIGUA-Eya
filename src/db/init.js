/**
 * init.js : crée les tables de BuvetteCampus et insère le menu de départ.
 *
 * initDb(pool) supprime puis recrée les tables : après l'appel, la base est
 * toujours dans le même état (4 plats, aucune carte, aucune commande).
 */

const SCHEMA = `
  DROP TABLE IF EXISTS order_items;
  DROP TABLE IF EXISTS orders;
  DROP TABLE IF EXISTS cards;
  DROP TABLE IF EXISTS dishes;

  CREATE TABLE dishes (
    id    SERIAL PRIMARY KEY,
    name  TEXT NOT NULL,
    type  TEXT NOT NULL,
    price NUMERIC(8, 2) NOT NULL,
    stock INTEGER NOT NULL
  );

  CREATE TABLE cards (
    email      TEXT PRIMARY KEY,
    balance    NUMERIC(8, 2) NOT NULL DEFAULT 0,
    promo_used BOOLEAN NOT NULL DEFAULT FALSE
  );

  CREATE TABLE orders (
    id         SERIAL PRIMARY KEY,
    card_email TEXT NOT NULL REFERENCES cards(email),
    total      NUMERIC(8, 2) NOT NULL,
    status     TEXT NOT NULL DEFAULT 'preparing'
  );

  CREATE TABLE order_items (
    order_id   INTEGER NOT NULL REFERENCES orders(id),
    dish_id    INTEGER NOT NULL REFERENCES dishes(id),
    quantity   INTEGER NOT NULL,
    unit_price NUMERIC(8, 2) NOT NULL
  );

  INSERT INTO dishes (name, type, price, stock) VALUES
    ('Sandwich thon', 'plat', 4.00, 20),
    ('Pizza', 'plat', 6.50, 10),
    ('Salade', 'plat', 5.00, 8),
    ('Café', 'boisson', 1.50, 50);
`;

async function initDb(pool) {
  await pool.query(SCHEMA);
}

module.exports = { initDb };
