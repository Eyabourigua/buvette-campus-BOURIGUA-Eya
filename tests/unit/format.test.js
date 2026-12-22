const { formatAmount, receiptText } = require("../../src/domain/format");

describe("formatAmount", () => {
  test("shows the amount in TND with 2 decimals", () => {
    expect(formatAmount(585)).toBe("5.85");
    expect(formatAmount(1000)).toBe("10.00");
  });
});

describe("receiptText (RG-08)", () => {
  test('adds "Solde faible" when the balance is below 5 TND', () => {
    expect(receiptText({ totalCents: 400, balanceCents: 499 })).toContain(
      "Solde faible",
    );
  });

  test('no "Solde faible" when the balance is exactly 5 TND', () => {
    expect(receiptText({ totalCents: 400, balanceCents: 500 })).not.toContain(
      "Solde faible",
    );
  });
});
