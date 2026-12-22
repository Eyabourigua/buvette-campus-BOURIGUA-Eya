const { computeTotal } = require("../../src/domain/pricing");

const sandwich = (quantity = 1) => ({
  type: "plat",
  priceCents: 400,
  quantity,
});
const pizza = (quantity = 1) => ({ type: "plat", priceCents: 650, quantity });
const cafe = (quantity = 1) => ({ type: "boisson", priceCents: 150, quantity });

describe("computeTotal (RG-05 coffee offer, RG-06 promo code)", () => {
  test("without a dish, all coffees are paid", () => {
    expect(computeTotal({ lines: [cafe(2)], promoApplied: false }).total).toBe(
      300,
    );
  });

  test("RG-05: one dish + one coffee, the coffee is free", () => {
    expect(
      computeTotal({ lines: [sandwich(), cafe()], promoApplied: false }).total,
    ).toBe(400);
  });

  test("RG-05: with a dish, only the FIRST coffee is free", () => {
    const result = computeTotal({
      lines: [sandwich(), cafe(3)],
      promoApplied: false,
    });
    expect(result.coffeeDiscount).toBe(150);
    expect(result.total).toBe(700);
  });

  test("RG-06: ETU10 gives 10 % off", () => {
    expect(computeTotal({ lines: [pizza()], promoApplied: true }).total).toBe(
      585,
    );
  });

  test("RG-06: the 10 % is applied AFTER the coffee offer", () => {
    const result = computeTotal({
      lines: [pizza(), cafe()],
      promoApplied: true,
    });
    expect(result.promoDiscount).toBe(65);
    expect(result.total).toBe(585);
  });
});
