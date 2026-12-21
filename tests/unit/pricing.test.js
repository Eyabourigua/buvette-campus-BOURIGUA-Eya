const { computeTotal } = require('../../src/domain/pricing');

const sandwich = (quantity = 1) => ({ type: 'plat', priceCents: 400, quantity });
const pizza = (quantity = 1) => ({ type: 'plat', priceCents: 650, quantity });
const cafe = (quantity = 1) => ({ type: 'boisson', priceCents: 150, quantity });

describe('computeTotal (RG-05 formule café, RG-06 code promo)', () => {
  test('sans plat ni promo, le total est la somme des lignes', () => {
    expect(computeTotal({ lines: [cafe(2)], promoApplied: false }).total).toBe(300);
  });

  test('RG-05 : un plat et un café, le café est offert', () => {
    const result = computeTotal({ lines: [sandwich(), cafe()], promoApplied: false });
    expect(result.coffeeDiscount).toBe(150);
    expect(result.total).toBe(400);
  });

  test('RG-05 : avec un plat, seul le premier café est offert, les autres sont payés', () => {
    const result = computeTotal({ lines: [sandwich(), cafe(3)], promoApplied: false });
    expect(result.coffeeDiscount).toBe(150);
    expect(result.total).toBe(400 + 2 * 150);
  });

  test('RG-05 : des cafés sans plat sont tous payés', () => {
    expect(computeTotal({ lines: [cafe(2)], promoApplied: false }).coffeeDiscount).toBe(0);
  });

  test('RG-06 : ETU10 donne 10 % sur le total', () => {
    expect(computeTotal({ lines: [pizza()], promoApplied: true }).total).toBe(585);
  });

  test('RG-06 : la réduction promo s\'applique après la formule café', () => {
    const result = computeTotal({ lines: [pizza(), cafe()], promoApplied: true });
    expect(result.promoDiscount).toBe(65);
    expect(result.total).toBe(585);
  });
});
