/**
 * app.js : API REST de BuvetteCampus. Les règles de gestion sont dans SPECIFICATION.md.
 *
 * createApp({ pool, mailer })
 *   pool   : connexion PostgreSQL (pg)
 *   mailer : { send({ to, subject, text }) }, par défaut n'envoie rien
 *
 * GET /menu                      200 + [{ id, name, type, price, stock }]
 * GET /cards/:email              200 + { email, balance }, ou 400 / 404
 * POST /cards/:email/topups      200 + { email, balance }, ou 400 / 409
 *   Corps : { amount }
 * POST /orders                   201 + { id, email, total, status, emailSent }, ou 400 / 404 / 409
 *   Corps : { email, items: [{ dishId, quantity }], promoCode }
 * PATCH /orders/:id/serve        200 + { id, status }, ou 404 / 409
 * DELETE /orders/:id             200 + { id, status, refund }, ou 404 / 409
 * GET /cards/:email/orders       200 + [{ id, total, status }], ou 400 / 404
 */

const path = require('path');
const express = require('express');
const { createCafeService } = require('./cafeteria/cafeService');
const { createPgCafeRepository } = require('./cafeteria/pgCafeRepository');
const { CafeError } = require('./cafeteria/cafeError');

const defaultMailer = { send: async () => {} };

function createApp({ pool, mailer = defaultMailer }) {
  const app = express();
  app.use(express.json());
  app.use(express.static(path.join(__dirname, '..', 'public')));

  const repository = createPgCafeRepository(pool);
  const service = createCafeService({ repository, mailer });

  app.get('/menu', async (req, res) => {
    const dishes = await repository.listDishes();
    res.json(dishes.map((dish) => ({
      id: dish.id,
      name: dish.name,
      type: dish.type,
      price: dish.priceCents / 100,
      stock: dish.stock,
    })));
  });

  app.get('/cards/:email', async (req, res) => {
    res.json(await service.getCard({ email: req.params.email }));
  });

  app.post('/cards/:email/topups', async (req, res) => {
    const { amount } = req.body || {};
    res.json(await service.topUp({ email: req.params.email, amount }));
  });

  app.post('/orders', async (req, res) => {
    const { email, items, promoCode } = req.body || {};
    res.status(201).json(await service.placeOrder({ email, items, promoCode }));
  });

  app.patch('/orders/:id/serve', async (req, res) => {
    res.json(await service.serveOrder({ id: Number(req.params.id) }));
  });

  app.delete('/orders/:id', async (req, res) => {
    res.json(await service.cancelOrder({ id: Number(req.params.id) }));
  });

  app.get('/cards/:email/orders', async (req, res) => {
    res.json(await service.listOrders({ email: req.params.email }));
  });

  app.use((error, req, res, next) => {
    if (error instanceof CafeError) {
      return res.status(error.status).json({ error: error.message });
    }
    next(error);
  });

  return app;
}

module.exports = { createApp };
