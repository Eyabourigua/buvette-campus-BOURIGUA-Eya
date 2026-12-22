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
