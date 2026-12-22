const { createCafeService } = require("../../src/cafeteria/cafeService");
const { createFakeRepository } = require("./doubles/fakeRepository");
const { createFakeMailer } = require("./doubles/fakeMailer");

const SARA = "sara@test.tn";

// Builds a service with fakes. By default Sara has a card with 20 TND (2000 cents).
function setup({
  balanceCents = 2000,
  withCard = true,
  mailerFails = false,
} = {}) {
  const cards = withCard ? [{ email: SARA, balanceCents }] : [];
  const repository = createFakeRepository({ cards });
  const mailer = createFakeMailer({ fails: mailerFails });
  const service = createCafeService({ repository, mailer });
  return { repository, mailer, service };
}

describe("RG-01 E-mail", () => {
  test("an e-mail without @ is refused (400)", async () => {
    const { service } = setup();
    await expect(
      service.getCard({ email: "sara.test.tn" }),
    ).rejects.toMatchObject({ status: 400 });
  });

  test("the e-mail is put in lower case: Sara@Test.tn is the same card", async () => {
    const { service } = setup({ balanceCents: 1000 });
    await expect(service.getCard({ email: "Sara@Test.tn" })).resolves.toEqual({
      email: SARA,
      balance: 10,
    });
  });

  test("reading a card that does not exist is refused (404)", async () => {
    const { service } = setup({ withCard: false });
    await expect(service.getCard({ email: SARA })).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("RG-02 Top-up", () => {
  test("the first top-up creates the card", async () => {
    const { service, repository } = setup({ withCard: false });
    await expect(service.topUp({ email: SARA, amount: 10 })).resolves.toEqual({
      email: SARA,
      balance: 10,
    });
    expect(repository.state.cards.get(SARA).balanceCents).toBe(1000);
  });

  test("a top-up of 5 TND (minimum) is accepted", async () => {
    const { service } = setup({ balanceCents: 0 });
    await expect(service.topUp({ email: SARA, amount: 5 })).resolves.toEqual({
      email: SARA,
      balance: 5,
    });
  });

  test("a top-up of 20 TND (maximum) is accepted", async () => {
    const { service } = setup({ balanceCents: 0 });
    await expect(service.topUp({ email: SARA, amount: 20 })).resolves.toEqual({
      email: SARA,
      balance: 20,
    });
  });

  test.each([4, 21, 7.5, "10"])(
    "an amount of %p is refused (400)",
    async (amount) => {
      const { service } = setup({ balanceCents: 0 });
      await expect(
        service.topUp({ email: SARA, amount }),
      ).rejects.toMatchObject({ status: 400 });
    },
  );

  test("a final balance of exactly 50 TND is accepted", async () => {
    const { service } = setup({ balanceCents: 3000 });
    await expect(service.topUp({ email: SARA, amount: 20 })).resolves.toEqual({
      email: SARA,
      balance: 50,
    });
  });

  test("a top-up above 50 TND is refused (409) and the balance does not change", async () => {
    const { service, repository } = setup({ balanceCents: 3100 });
    await expect(
      service.topUp({ email: SARA, amount: 20 }),
    ).rejects.toMatchObject({ status: 409 });
    expect(repository.state.cards.get(SARA).balanceCents).toBe(3100);
  });
});

describe("RG-03 Order", () => {
  test("an empty order is refused (400)", async () => {
    const { service } = setup();
    await expect(
      service.placeOrder({ email: SARA, items: [] }),
    ).rejects.toMatchObject({ status: 400 });
  });

  test("a quantity of 0 is refused (400)", async () => {
    const { service } = setup();
    const items = [{ dishId: 1, quantity: 0 }];
    await expect(
      service.placeOrder({ email: SARA, items }),
    ).rejects.toMatchObject({ status: 400 });
  });

  test("exactly 5 articles is accepted", async () => {
    const { service } = setup({ balanceCents: 5000 });
    const items = [
      { dishId: 1, quantity: 3 },
      { dishId: 4, quantity: 2 },
    ];
    const order = await service.placeOrder({ email: SARA, items });
    expect(order.status).toBe("preparing");
  });

  test("6 articles in total are refused (400)", async () => {
    const { service } = setup({ balanceCents: 5000 });
    const items = [
      { dishId: 1, quantity: 3 },
      { dishId: 4, quantity: 3 },
    ];
    await expect(
      service.placeOrder({ email: SARA, items }),
    ).rejects.toMatchObject({ status: 400 });
  });

  test("the same dish twice is refused (400)", async () => {
    const { service } = setup();
    const items = [
      { dishId: 1, quantity: 1 },
      { dishId: 1, quantity: 1 },
    ];
    await expect(
      service.placeOrder({ email: SARA, items }),
    ).rejects.toMatchObject({ status: 400, message: "Plat en double" });
  });

  test("an order for an unknown card is refused (404)", async () => {
    const { service } = setup({ withCard: false });
    const items = [{ dishId: 1, quantity: 1 }];
    await expect(
      service.placeOrder({ email: SARA, items }),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("RG-04 Stock", () => {
  test("an unknown dish is refused (404)", async () => {
    const { service } = setup();
    const items = [{ dishId: 99, quantity: 1 }];
    await expect(
      service.placeOrder({ email: SARA, items }),
    ).rejects.toMatchObject({ status: 404 });
  });

  test("ordering exactly the remaining stock is accepted", async () => {
    const { service, repository } = setup({ balanceCents: 5000 });
    repository.state.dishes.find((dish) => dish.id === 3).stock = 2;
    await service.placeOrder({
      email: SARA,
      items: [{ dishId: 3, quantity: 2 }],
    });
    expect(repository.state.dishes.find((dish) => dish.id === 3).stock).toBe(0);
  });

  test("ordering more than the stock is refused (409)", async () => {
    const { service, repository } = setup({ balanceCents: 5000 });
    repository.state.dishes.find((dish) => dish.id === 3).stock = 2;
    const items = [{ dishId: 3, quantity: 3 }];
    await expect(
      service.placeOrder({ email: SARA, items }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
