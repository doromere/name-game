import { test, expect } from "@playwright/test";

test("ведущий и два участника: ответы, ручная проверка, счёт и восстановление", async ({
  page,
  browser,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Создать игру", exact: true }).click();
  await page.getByLabel("Название игры").fill("Тестовая IT-игра");
  await page.getByLabel("Название команды 2").fill("Команда тестов");
  await expect(page.getByLabel("Название команды 2")).toHaveValue(
    "Команда тестов",
  );
  await page
    .getByRole("button", { name: "Создать комнату", exact: true })
    .click();
  await page.getByRole("button", { name: /Пригласить/ }).click();
  const code = (await page.locator(".room-code").innerText()).trim();
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
  const contexts = [];
  try {
    const players = [];
    for (const name of ["Анна", "Борис"]) {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 844 },
      });
      contexts.push(ctx);
      const p = await ctx.newPage();
      players.push(p);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(`http://127.0.0.1:3100/?join=${code}`);
      await p.getByRole("button", { name: "Найти комнату" }).click();
      await p.getByLabel("Ваше имя").fill(name);
      await p
        .getByRole("button", { name: "Войти в игру", exact: true })
        .click();
      await expect(p.getByText("Вы в игре. Скоро начинаем!")).toBeVisible();
    }
    await page
      .getByRole("button", { name: "Начать игру", exact: true })
      .click();
    await page
      .getByRole("button", {
        name: "Программирование, 100 баллов",
        exact: true,
      })
      .click();
    for (const [i, p] of players.entries()) {
      await p.getByLabel("Ваш ответ").fill(i === 0 ? "def" : "function");
      await p.getByRole("button", { name: "Отправить", exact: true }).click();
      await expect(
        p.getByText("Ответ отправлен", { exact: true }),
      ).toBeVisible();
    }
    await expect(players[0].locator(".live-question")).not.toContainText(
      "function",
    );
    await page
      .getByRole("button", { name: "Закрыть приём и проверить" })
      .click();
    await expect(
      page.getByRole("button", { name: "Завершить вопрос", exact: true }),
    ).toBeDisabled();
    await page
      .locator(".submission")
      .filter({ hasText: "Борис" })
      .getByRole("button", { name: "Неверно", exact: true })
      .click();
    await expect(
      players[0].getByText("Отлично! +100 баллов", { exact: true }),
    ).toBeVisible();
    await expect(
      players[1].getByText("В этот раз не получилось", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Завершить вопрос", exact: true })
      .click();
    const used = page.getByRole("button", {
      name: "Программирование, 100 баллов, сыгран",
      exact: true,
    });
    await expect(used).toBeDisabled();
    await page.reload();
    await expect(used).toBeDisabled();
    await expect(
      page.locator(".rank-row").filter({ hasText: "Код будущего" }),
    ).toContainText("100");
    await page.getByRole("button", { name: "Завершить", exact: true }).click();
    await page
      .getByRole("button", { name: "Подтвердить", exact: true })
      .click();
    await expect(
      page.getByText("КОМАНДА-ПОБЕДИТЕЛЬ", { exact: true }),
    ).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Сохранить JSON" }).click();
    expect((await download).suggestedFilename()).toBe(
      `svoya-igra-${code}.json`,
    );
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
  }
});

test("мобильная версия, поиск вопросов и просмотр правил", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Знания решают." }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page
    .getByRole("button", { name: "Банк вопросов", exact: true })
    .click();
  await page.getByPlaceholder("Поиск по вопросам…").fill("Python");
  await expect(page.locator(".library-question")).toHaveCount(1);
  await page.locator(".library-question").click();
  await expect(page.getByRole("dialog")).toContainText(
    "предварительный просмотр",
  );
  await page.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "Как играть", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Командный счёт — сумма личных",
  );
  await page.getByRole("button", { name: "Всё понятно" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
