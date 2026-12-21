/**
 * fakeRepository.js : faux dépôt de données en mémoire (double de test).
 * Il a la même interface que pgCafeRepository.js, sans base de données.
 * Les montants sont en centimes, comme dans le vrai dépôt.
 */

const DEFAULT_DISHES = [
  { id: 1, name: 'Sandwich thon', type: 'plat', priceCents: 400, stock: 20 },
  { id: 2, name: 'Pizza', type: 'plat', priceCents: 650, stock: 10 },
  { id: 3, name: 'Salade', type: 'plat', priceCents: 500, stock: 8 },
  { id: 4, name: 'Café', type: 'boisson', priceCents: 150, stock: 50 },
];

function createFakeRepository({ dishes = DEFAULT_DISHES, cards = [] } = {}) {
  const state = {
    dishes: dishes.map((dish) => ({ ...dish })),
    cards: new Map(cards.map((card) => [card.email, { promoUsed: false, ...card }])),
    orders: [],
  };

  return {
    state,
    async listDishes() {
      return state.dishes.map((dish) => ({ ...dish }));
    },
    async findDish(id) {
      const dish = state.dishes.find((candidate) => candidate.id === id);
      return dish ? { ...dish } : null;
    },
    async findCard(email) {
      const card = state.cards.get(email);
      return card ? { ...card } : null;
    },
    async saveCard({ email, balanceCents, promoUsed }) {
      state.cards.set(email, { email, balanceCents, promoUsed });
    },
    async placeOrder({ email, lines, totalCents, promoUsed }) {
      const card = state.cards.get(email);
      card.balanceCents -= totalCents;
      card.promoUsed = card.promoUsed || promoUsed;
      for (const line of lines) {
        state.dishes.find((dish) => dish.id === line.dishId).stock -= line.quantity;
      }
      const order = { id: state.orders.length + 1, email, lines, totalCents, status: 'preparing' };
      state.orders.push(order);
      return { id: order.id };
    },
    async findOrder(id) {
      const order = state.orders.find((candidate) => candidate.id === id);
      return order ? { id: order.id, email: order.email, totalCents: order.totalCents, status: order.status } : null;
    },
    async setStatus(id, status) {
      state.orders.find((order) => order.id === id).status = status;
    },
    async cancelOrder(id) {
      const order = state.orders.find((candidate) => candidate.id === id);
      state.cards.get(order.email).balanceCents += order.totalCents;
      for (const line of order.lines) {
        state.dishes.find((dish) => dish.id === line.dishId).stock += line.quantity;
      }
      order.status = 'cancelled';
    },
    async listOrdersByCard(email) {
      return state.orders
        .filter((order) => order.email === email)
        .sort((a, b) => b.id - a.id)
        .map((order) => ({ id: order.id, totalCents: order.totalCents, status: order.status }));
    },
  };
}

module.exports = { createFakeRepository };
