const { createCafeService } = require('../../src/cafeteria/cafeService');
const { createFakeRepository } = require('./doubles/fakeRepository');
const { createFakeMailer } = require('./doubles/fakeMailer');

const SARA = 'sara@test.tn';

function setup({ balanceCents = 2000, promoUsed = false, mailerFails = false, withCard = true } = {}) {
  const cards = withCard ? [{ email: SARA, balanceCents, promoUsed }] : [];
  const repository = createFakeRepository({ cards });
  const mailer = createFakeMailer({ fails: mailerFails });
  const service = createCafeService({ repository, mailer });
  return { repository, mailer, service };
}

async function expectRefused(promise, status, message) {
  await expect(promise).rejects.toMatchObject(message ? { status, message } : { status });
}

describe('RG-01 E-mail', () => {
  test('un e-mail sans @ est refusé (400)', async () => {
    const { service } = setup();
    await expectRefused(service.getCard({ email: 'sara.test.tn' }), 400);
  });

  test('l\'e-mail est mis en minuscules : Sara@Test.tn désigne la même carte', async () => {
    const { service } = setup({ balanceCents: 1000 });
    await expect(service.getCard({ email: 'Sara@Test.tn' })).resolves.toEqual({ email: SARA, balance: 10 });
  });

  test('consulter une carte qui n\'existe pas est refusé (404)', async () => {
    const { service } = setup({ withCard: false });
    await expectRefused(service.getCard({ email: SARA }), 404);
  });
});

describe('RG-02 Recharge', () => {
  test('la première recharge crée la carte avec le montant', async () => {
    const { service, repository } = setup({ withCard: false });
    await expect(service.topUp({ email: SARA, amount: 10 })).resolves.toEqual({ email: SARA, balance: 10 });
    expect(repository.state.cards.get(SARA).balanceCents).toBe(1000);
  });

  test('une recharge de 5 TND (minimum) est acceptée', async () => {
    const { service } = setup({ balanceCents: 0 });
    await expect(service.topUp({ email: SARA, amount: 5 })).resolves.toEqual({ email: SARA, balance: 5 });
  });

  test('une recharge de 20 TND (maximum) est acceptée', async () => {
    const { service } = setup({ balanceCents: 0 });
    await expect(service.topUp({ email: SARA, amount: 20 })).resolves.toEqual({ email: SARA, balance: 20 });
  });

  test.each([4, 21, 7.5, '10'])('un montant de %p est refusé (400)', async (amount) => {
    const { service } = setup({ balanceCents: 0 });
    await expectRefused(service.topUp({ email: SARA, amount }), 400);
  });

  test('un solde final de exactement 50 TND est accepté', async () => {
    const { service } = setup({ balanceCents: 3000 });
    await expect(service.topUp({ email: SARA, amount: 20 })).resolves.toEqual({ email: SARA, balance: 50 });
  });

  test('une recharge qui ferait dépasser 50 TND est refusée (409)', async () => {
    const { service, repository } = setup({ balanceCents: 3100 });
    await expectRefused(service.topUp({ email: SARA, amount: 20 }), 409);
    expect(repository.state.cards.get(SARA).balanceCents).toBe(3100);
  });
});

describe('RG-03 Commande', () => {
  test('une commande vide est refusée (400)', async () => {
    const { service } = setup();
    await expectRefused(service.placeOrder({ email: SARA, items: [] }), 400);
  });

  test('une quantité de 0 est refusée (400)', async () => {
    const { service } = setup();
    await expectRefused(service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 0 }] }), 400);
  });

  test('exactement 5 articles est accepté', async () => {
    const { service } = setup({ balanceCents: 5000 });
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 3 }, { dishId: 4, quantity: 2 }] });
    expect(order.status).toBe('preparing');
  });

  test('6 articles au total sont refusés (400)', async () => {
    const { service } = setup({ balanceCents: 5000 });
    await expectRefused(
      service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 3 }, { dishId: 4, quantity: 3 }] }),
      400,
    );
  });

  test('un plat en double est refusé (400)', async () => {
    const { service } = setup();
    await expectRefused(
      service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }, { dishId: 1, quantity: 1 }] }),
      400,
      'Plat en double',
    );
  });

  test('une commande pour une carte inconnue est refusée (404)', async () => {
    const { service } = setup({ withCard: false });
    await expectRefused(service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] }), 404);
  });
});

describe('RG-04 Stock', () => {
  test('un plat inconnu est refusé (404)', async () => {
    const { service } = setup();
    await expectRefused(service.placeOrder({ email: SARA, items: [{ dishId: 99, quantity: 1 }] }), 404);
  });

  test('commander exactement le stock restant est accepté', async () => {
    const { service, repository } = setup({ balanceCents: 5000 });
    repository.state.dishes.find((dish) => dish.id === 3).stock = 2;
    await service.placeOrder({ email: SARA, items: [{ dishId: 3, quantity: 2 }] });
    expect(repository.state.dishes.find((dish) => dish.id === 3).stock).toBe(0);
  });

  test('commander plus que le stock est refusé (409)', async () => {
    const { service, repository } = setup({ balanceCents: 5000 });
    repository.state.dishes.find((dish) => dish.id === 3).stock = 2;
    await expectRefused(service.placeOrder({ email: SARA, items: [{ dishId: 3, quantity: 3 }] }), 409);
  });
});

describe('RG-05 / RG-06 dans une commande', () => {
  test('sandwich + 2 cafés : le premier café est offert, total 5.50', async () => {
    const { service } = setup();
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }, { dishId: 4, quantity: 2 }] });
    expect(order.total).toBe(5.5);
  });

  test('ETU10 : 10 % de réduction et code marqué comme utilisé', async () => {
    const { service, repository } = setup();
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 2, quantity: 1 }], promoCode: 'ETU10' });
    expect(order.total).toBe(5.85);
    expect(repository.state.cards.get(SARA).promoUsed).toBe(true);
  });

  test('un code promo inconnu est refusé (400)', async () => {
    const { service } = setup();
    await expectRefused(service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }], promoCode: 'ETU20' }), 400);
  });

  test('un code déjà utilisé est refusé (400), même après annulation de la commande', async () => {
    const { service } = setup();
    const first = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }], promoCode: 'ETU10' });
    await service.cancelOrder({ id: first.id });
    await expectRefused(service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }], promoCode: 'ETU10' }), 400);
  });
});

describe('RG-07 Paiement', () => {
  test('le total est débité du solde', async () => {
    const { service, repository } = setup({ balanceCents: 1000 });
    await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    expect(repository.state.cards.get(SARA).balanceCents).toBe(600);
  });

  test('un solde exactement égal au total est accepté', async () => {
    const { service, repository } = setup({ balanceCents: 400 });
    await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    expect(repository.state.cards.get(SARA).balanceCents).toBe(0);
  });

  test('un solde insuffisant refuse la commande (409) et rien n\'est débité', async () => {
    const { service, repository } = setup({ balanceCents: 399 });
    await expectRefused(service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] }), 409);
    expect(repository.state.cards.get(SARA).balanceCents).toBe(399);
  });
});

describe('RG-08 Reçu', () => {
  test('un e-mail est envoyé avec le sujet « Commande <id> confirmée » et le total payé', async () => {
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

  test('si l\'envoi échoue, la commande reste valide et emailSent vaut false', async () => {
    const { service, repository } = setup({ mailerFails: true });
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    expect(order.emailSent).toBe(false);
    expect(repository.state.orders).toHaveLength(1);
  });
});

describe('RG-09 Statut', () => {
  test('une commande preparing peut être servie', async () => {
    const { service } = setup();
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    await expect(service.serveOrder({ id: order.id })).resolves.toEqual({ id: order.id, status: 'served' });
  });

  test('une commande servie ne peut plus changer de statut (409)', async () => {
    const { service } = setup();
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    await service.serveOrder({ id: order.id });
    await expectRefused(service.serveOrder({ id: order.id }), 409);
  });

  test('servir une commande inconnue est refusé (404)', async () => {
    const { service } = setup();
    await expectRefused(service.serveOrder({ id: 42 }), 404);
  });
});

describe('RG-10 Annulation', () => {
  test('annuler rend le montant payé et remet le stock', async () => {
    const { service, repository } = setup({ balanceCents: 2000 });
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 2, quantity: 2 }] });
    const result = await service.cancelOrder({ id: order.id });
    expect(result).toEqual({ id: order.id, status: 'cancelled', refund: 13 });
    expect(repository.state.cards.get(SARA).balanceCents).toBe(2000);
    expect(repository.state.dishes.find((dish) => dish.id === 2).stock).toBe(10);
  });

  test('une commande servie ne peut pas être annulée (409)', async () => {
    const { service } = setup();
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    await service.serveOrder({ id: order.id });
    await expectRefused(service.cancelOrder({ id: order.id }), 409);
  });

  test('une commande déjà annulée ne peut pas être annulée à nouveau (409)', async () => {
    const { service } = setup();
    const order = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    await service.cancelOrder({ id: order.id });
    await expectRefused(service.cancelOrder({ id: order.id }), 409);
  });

  test('annuler une commande inconnue est refusé (404)', async () => {
    const { service } = setup();
    await expectRefused(service.cancelOrder({ id: 42 }), 404);
  });
});

describe('RG-11 Historique', () => {
  test('liste les commandes de la carte, la plus récente d\'abord', async () => {
    const { service } = setup({ balanceCents: 3000 });
    const first = await service.placeOrder({ email: SARA, items: [{ dishId: 1, quantity: 1 }] });
    const second = await service.placeOrder({ email: SARA, items: [{ dishId: 4, quantity: 1 }] });
    const orders = await service.listOrders({ email: SARA });
    expect(orders.map((order) => order.id)).toEqual([second.id, first.id]);
  });

  test('l\'historique d\'une carte inconnue est refusé (404)', async () => {
    const { service } = setup({ withCard: false });
    await expectRefused(service.listOrders({ email: SARA }), 404);
  });
});
