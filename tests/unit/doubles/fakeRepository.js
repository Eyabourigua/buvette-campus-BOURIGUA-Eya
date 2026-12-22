// Fake repository: same functions as src/cafeteria/pgCafeRepository.js, but in memory.
// Amounts are in cents, like the real one.
const MENU = [
  { id: 1, name: "Sandwich thon", type: "plat", priceCents: 400, stock: 20 },
  { id: 2, name: "Pizza", type: "plat", priceCents: 650, stock: 10 },
  { id: 3, name: "Salade", type: "plat", priceCents: 500, stock: 8 },
  { id: 4, name: "Café", type: "boisson", priceCents: 150, stock: 50 },
];

function createFakeRepository({ cards = [] } = {}) {
  const state = {
    dishes: MENU.map((dish) => ({ ...dish })),
    cards: new Map(
      cards.map((card) => [card.email, { promoUsed: false, ...card }]),
    ),
    orders: [],
  };
  const dish = (id) => state.dishes.find((d) => d.id === id);
  const order = (id) => state.orders.find((o) => o.id === id);

  return {
    state,
    async listDishes() {
      return state.dishes.map((d) => ({ ...d }));
    },
    async findDish(id) {
      return dish(id) ? { ...dish(id) } : null;
    },
    async findCard(email) {
      return state.cards.has(email) ? { ...state.cards.get(email) } : null;
    },
    async saveCard({ email, balanceCents, promoUsed }) {
      state.cards.set(email, { email, balanceCents, promoUsed });
    },
    async placeOrder({ email, lines, totalCents, promoUsed }) {
      const card = state.cards.get(email);
      card.balanceCents -= totalCents;
      card.promoUsed = card.promoUsed || promoUsed;
      lines.forEach((line) => {
        dish(line.dishId).stock -= line.quantity;
      });
      const id = state.orders.length + 1;
      state.orders.push({ id, email, lines, totalCents, status: "preparing" });
      return { id };
    },
    async findOrder(id) {
      const o = order(id);
      return o
        ? {
            id: o.id,
            email: o.email,
            totalCents: o.totalCents,
            status: o.status,
          }
        : null;
    },
    async setStatus(id, status) {
      order(id).status = status;
    },
    async cancelOrder(id) {
      const o = order(id);
      state.cards.get(o.email).balanceCents += o.totalCents;
      o.lines.forEach((line) => {
        dish(line.dishId).stock += line.quantity;
      });
      o.status = "cancelled";
    },
    async listOrdersByCard(email) {
      return state.orders
        .filter((o) => o.email === email)
        .sort((a, b) => b.id - a.id)
        .map((o) => ({ id: o.id, totalCents: o.totalCents, status: o.status }));
    },
  };
}

module.exports = { createFakeRepository };
