const { test, expect } = require('@playwright/test');

// Each test uses its own e-mail, so tests never share a card.
function newEmail() {
  return `etudiant${Date.now()}${Math.floor(Math.random() * 1000)}@test.tn`;
}

async function topUp(page, email, amount) {
  await page.getByLabel('Votre e-mail').fill(email);
  await page.getByLabel('Montant de la recharge').fill(String(amount));
  await page.getByRole('button', { name: 'Recharger' }).click();
  await expect(page.getByTestId('balance')).not.toHaveText('Solde : inconnu');
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel('Quantité Café')).toBeVisible();
});

test('a student tops up the card and sees the new balance', async ({ page }) => {
  await topUp(page, newEmail(), 10);
  await expect(page.getByRole('status')).toHaveText('Recharge effectuée : 10.00 TND');
  await expect(page.getByTestId('balance')).toHaveText('Solde : 10.00 TND');
});

test('a student orders a sandwich and a coffee: coffee offered, balance updated', async ({ page }) => {
  await topUp(page, newEmail(), 10);
  await page.getByLabel('Quantité Sandwich thon').fill('1');
  await page.getByLabel('Quantité Café').fill('1');
  await page.getByRole('button', { name: 'Commander' }).click();

  await expect(page.getByRole('status')).toContainText('confirmée, total 4.00 TND');
  await expect(page.getByTestId('balance')).toHaveText('Solde : 6.00 TND');
});

test('a student uses the promo code ETU10 and gets 10 % off', async ({ page }) => {
  await topUp(page, newEmail(), 20);
  await page.getByLabel('Quantité Pizza').fill('1');
  await page.getByLabel('Code promo').fill('ETU10');
  await page.getByRole('button', { name: 'Commander' }).click();

  await expect(page.getByRole('status')).toContainText('confirmée, total 5.85 TND');
});

test('the page shows the error message sent by the API', async ({ page }) => {
  await topUp(page, newEmail(), 10);
  await page.getByLabel('Quantité Pizza').fill('2');
  await page.getByRole('button', { name: 'Commander' }).click();

  await expect(page.getByRole('status')).toHaveText('Solde insuffisant');
});
