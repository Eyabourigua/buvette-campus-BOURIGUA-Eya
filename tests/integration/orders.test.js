const request = require('supertest');
const { createApp } = require('../../src/app');
const { startDatabase, resetDatabase } = require('./helpers/database');

jest.setTimeout(120000);

let database;
let app;

beforeAll(async () => {
  database = await startDatabase();
  app = createApp({ pool: database.pool });
});

beforeEach(async () => {
  await resetDatabase(database.pool);
  await request(app).post('/cards/sara@test.tn/topups').send({ amount: 20 });
});

afterAll(async () => {
  await database.stop();
});

function order(items, promoCode) {
  return request(app).post('/orders').send({ email: 'sara@test.tn', items, promoCode });
}

async function balance() {
  return (await request(app).get('/cards/sara@test.tn')).body.balance;
}

async function stock(dishId) {
  return (await request(app).get('/menu')).body.find((dish) => dish.id === dishId).stock;
}

describe('Order API (integration)', () => {
  test('POST /orders with ETU10: 201, total 5.85, balance and stock updated in the database', async () => {
    const response = await order([{ dishId: 2, quantity: 1 }], 'ETU10');
    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ email: 'sara@test.tn', total: 5.85, status: 'preparing', emailSent: true });
    expect(await balance()).toBe(14.15);
    expect(await stock(2)).toBe(9);
  });

  test('RG-07: balance too low gives 409 and nothing is taken', async () => {
    const response = await order([{ dishId: 2, quantity: 4 }]);
    expect(response.status).toBe(409);
    expect(response.body).toHaveProperty('error');
    expect(await balance()).toBe(20);
    expect(await stock(2)).toBe(10);
  });

  test('RG-09: PATCH /orders/:id/serve serves the order, a second time gives 409', async () => {
    const created = await order([{ dishId: 1, quantity: 1 }]);
    const served = await request(app).patch(`/orders/${created.body.id}/serve`);
    expect(served.status).toBe(200);
    expect(served.body).toEqual({ id: created.body.id, status: 'served' });

    const again = await request(app).patch(`/orders/${created.body.id}/serve`);
    expect(again.status).toBe(409);
  });

  test('RG-10: DELETE /orders/:id refunds the amount and puts the stock back', async () => {
    const created = await order([{ dishId: 2, quantity: 2 }]);
    expect(await balance()).toBe(7);

    const cancelled = await request(app).delete(`/orders/${created.body.id}`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body).toEqual({ id: created.body.id, status: 'cancelled', refund: 13 });
    expect(await balance()).toBe(20);
    expect(await stock(2)).toBe(10);
  });

  test('RG-11: GET /cards/:email/orders lists only this card, newest first', async () => {
    await request(app).post('/cards/ali@test.tn/topups').send({ amount: 10 });
    const first = await order([{ dishId: 1, quantity: 1 }]);
    await request(app).post('/orders').send({ email: 'ali@test.tn', items: [{ dishId: 4, quantity: 1 }] });
    const second = await order([{ dishId: 4, quantity: 1 }]);

    const response = await request(app).get('/cards/sara@test.tn/orders');
    expect(response.status).toBe(200);
    expect(response.body.map((o) => o.id)).toEqual([second.body.id, first.body.id]);
  });
});
