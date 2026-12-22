const request = require("supertest");
const { createApp } = require("../../src/app");
const { startDatabase, resetDatabase } = require("./helpers/database");

jest.setTimeout(120000);

let database;
let app;

beforeAll(async () => {
  database = await startDatabase();
  app = createApp({ pool: database.pool });
});

beforeEach(async () => {
  await resetDatabase(database.pool);
});

afterAll(async () => {
  await database.stop();
});

describe("Card API (integration)", () => {
  test("GET /menu returns the 4 dishes with price and stock", async () => {
    const response = await request(app).get("/menu");
    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(4);
    expect(response.body[1]).toEqual({
      id: 2,
      name: "Pizza",
      type: "plat",
      price: 6.5,
      stock: 10,
    });
  });

  test("RG-01/RG-02: a top-up creates the card in lower case and saves the balance", async () => {
    const topup = await request(app)
      .post("/cards/Sara@Test.tn/topups")
      .send({ amount: 10 });
    expect(topup.status).toBe(200);
    expect(topup.body).toEqual({ email: "sara@test.tn", balance: 10 });

    const card = await request(app).get("/cards/sara@test.tn");
    expect(card.status).toBe(200);
    expect(card.body).toEqual({ email: "sara@test.tn", balance: 10 });
  });

  test("RG-01: GET /cards/:email for an unknown card returns 404 with an error", async () => {
    const response = await request(app).get("/cards/unknown@test.tn");
    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty("error");
  });

  test("RG-02: the balance can reach exactly 50 TND, but not more (409)", async () => {
    await request(app).post("/cards/sara@test.tn/topups").send({ amount: 20 });
    await request(app).post("/cards/sara@test.tn/topups").send({ amount: 20 });

    const exactly50 = await request(app)
      .post("/cards/sara@test.tn/topups")
      .send({ amount: 10 });
    expect(exactly50.status).toBe(200);
    expect(exactly50.body.balance).toBe(50);

    const above50 = await request(app)
      .post("/cards/sara@test.tn/topups")
      .send({ amount: 5 });
    expect(above50.status).toBe(409);
  });
});
