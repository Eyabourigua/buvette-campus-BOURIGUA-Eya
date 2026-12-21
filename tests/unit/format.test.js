const { formatAmount, receiptText } = require('../../src/domain/format');

describe('formatAmount', () => {
  test('affiche le montant en TND avec 2 décimales', () => {
    expect(formatAmount(585)).toBe('5.85');
    expect(formatAmount(1000)).toBe('10.00');
  });
});

describe('receiptText (RG-08)', () => {
  test('contient le total payé avec 2 décimales et le solde restant', () => {
    const text = receiptText({ totalCents: 585, balanceCents: 1415 });
    expect(text).toContain('Total payé : 5.85 TND');
    expect(text).toContain('14.15');
  });

  test('ajoute « Solde faible » si le solde restant est strictement inférieur à 5 TND', () => {
    expect(receiptText({ totalCents: 400, balanceCents: 499 })).toContain('Solde faible');
  });

  test('pas de « Solde faible » pour un solde de exactement 5 TND', () => {
    expect(receiptText({ totalCents: 400, balanceCents: 500 })).not.toContain('Solde faible');
  });
});
