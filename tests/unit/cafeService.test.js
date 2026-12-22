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

describe('RG-05 / RG-06 inside an order', () => {
  test('sandwich + 2 coffees: only the first coffee is free, total 5.50', async () => {
    const { service } = setup();
    const items = [{ dishId: 1, quantity: 1 }, { dishId: 4, quantity: 2 }];
    const order = await service.placeOrder({ email: SARA, items });
    expect(order.total).toBe(5.5);
  });

  test('ETU10: 10 % off and the code is marked as used', async () => {
    const { service, repository } = setup();
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 2, quantity: 1 }], promoCode: 'ETU10' });
    expect(order.total).toBe(5.85);
    expect(repository.state.cards.get(SARA).promoUsed).toBe(true);
  });

  test('an unknown promo code is refused (400)', async () => {
    const { service } = setup();
    const items = [{ dishId: 1, quantity: 1 }];
    await expect(service.placeOrder({ email: SARA, items, promoCode: 'ETU20' })).rejects.toMatchObject({ status: 400 });
  });

  test('a used code is refused (400), even if the first order was cancelled', async () => {
    const { service } = setup();
    const items = [{ dishId: 1, quantity: 1 }];
    const first = await service.placeOrder({ email: SARA, items, promoCode: 'ETU10' });
    await service.cancelOrder({ id: first.id });
    await expect(service.placeOrder({ email: SARA, items, promoCode: 'ETU10' })).rejects.toMatchObject({ status: 400 });
  });
});

describe('RG-07 Payment', () => {
  test('the total is taken from the balance', async () => {
    const { service, repository } = setup({ balanceCents: 1000 });
    await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    expect(repository.state.cards.get(SARA).balanceCents).toBe(600);
  });

  test('a balance exactly equal to the total is accepted', async () => {
    const { service, repository } = setup({ balanceCents: 400 });
    await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    expect(repository.state.cards.get(SARA).balanceCents).toBe(0);
  });

  test('a balance too low is refused (409) and nothing is taken', async () => {
    const { service, repository } = setup({ balanceCents: 399 });
    const items = [{ dishId: 1, quantity: 1 }];
    await expect(service.placeOrder({ email: SARA, items })).rejects.toMatchObject({ status: 409 });
    expect(repository.state.cards.get(SARA).balanceCents).toBe(399);
  });
});

describe('RG-08 Receipt', () => {
  test('an e-mail is sent with subject "Commande <id> confirmée" and the total paid', async () => {
    const { service, mailer } = setup({ balanceCents: 2000 });
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 2, quantity: 1 }], promoCode: 'ETU10' });
    expect(order.emailSent).toBe(true);
    expect(mailer.send).toHaveBeenCalledTimes(1);
    const mail = mailer.send.mock.calls[0][0];
    expect(mail.to).toBe(SARA);
    expect(mail.subject).toBe(`Commande ${order.id} confirmée`);
    expect(mail.text).toContain('Total payé : 5.85 TND');
    expect(mail.text).toContain('14.15');
  });

  test('if sending fails, the order stays valid and emailSent is false', async () => {
    const { service, repository } = setup({ mailerFails: true });
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    expect(order.emailSent).toBe(false);
    expect(repository.state.orders).toHaveLength(1);
  });
});

describe('RG-09 Status', () => {
  test('an order in preparation can be served', async () => {
    const { service } = setup();
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    await expect(service.serveOrder({ id: order.id })).resolves.toEqual({ id: order.id, status: 'served' });
  });

  test('a served order cannot change status again (409)', async () => {
    const { service } = setup();
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    await service.serveOrder({ id: order.id });
    await expect(service.serveOrder({ id: order.id })).rejects.toMatchObject({ status: 409 });
  });

  test('serving an unknown order is refused (404)', async () => {
    const { service } = setup();
    await expect(service.serveOrder({ id: 42 })).rejects.toMatchObject({ status: 404 });
  });
});

describe('RG-10 Cancel', () => {
  test('cancelling gives the money back and puts the stock back', async () => {
    const { service, repository } = setup({ balanceCents: 2000 });
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 2, quantity: 2 }] });
    const result = await service.cancelOrder({ id: order.id });
    expect(result).toEqual({ id: order.id, status: 'cancelled', refund: 13 });
    expect(repository.state.cards.get(SARA).balanceCents).toBe(2000);
    expect(repository.state.dishes.find((dish) => dish.id === 2).stock).toBe(10);
  });

  test('a served order cannot be cancelled (409)', async () => {
    const { service } = setup();
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    await service.serveOrder({ id: order.id });
    await expect(service.cancelOrder({ id: order.id })).rejects.toMatchObject({ status: 409 });
  });

  test('an order already cancelled cannot be cancelled again (409)', async () => {
    const { service } = setup();
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    await service.cancelOrder({ id: order.id });
    await expect(service.cancelOrder({ id: order.id })).rejects.toMatchObject({ status: 409 });
  });

  test('cancelling an unknown order is refused (404)', async () => {
    const { service } = setup();
    await expect(service.cancelOrder({ id: 42 })).rejects.toMatchObject({ status: 404 });
  });
});

describe('RG-11 History', () => {
  test('lists the orders of the card, newest first', async () => {
    const { service } = setup({ balanceCents: 3000 });
    const first = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    const second = await service.placeOrder({ email: SARA, items: [{ dishId: 4, quantity: 1 }] });
    const orders = await service.listOrders({ email: SARA });
    expect(orders.map((order) => order.id)).toEqual([second.id, first.id]);
  });

  test('the history of an unknown card is refused (404)', async () => {
    const { service } = setup({ withCard: false });
    await expect(service.listOrders({ email: SARA })).rejects.toMatchObject({ status: 404 });
  });
});
