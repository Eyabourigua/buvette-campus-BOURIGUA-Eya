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
