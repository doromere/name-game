import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { io } from "socket.io-client";
import { startServer } from "../server/index.js";
const emit = (s, e, p = {}) =>
  new Promise((resolve, reject) =>
    s.timeout(4000).emit(e, p, (err, r) => (err ? reject(err) : resolve(r))),
  );
async function connect(url) {
  const s = io(url, { transports: ["websocket"], forceNew: true });
  await new Promise((resolve, reject) => {
    s.once("connect", resolve);
    s.once("connect_error", reject);
  });
  return s;
}
test("сетевая партия: роли, секреты, сохранение, восстановление и экспорт", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "svoya-test-"));
  let server;
  const clients = [];
  try {
    server = await startServer({ port: 0, production: true, dataDir: dir });
    let url = `http://127.0.0.1:${server.port}`;
    const host = await connect(url),
      player = await connect(url),
      other = await connect(url);
    clients.push(host, player, other);
    const created = await emit(host, "create", {
      title: "Тест",
      teams: ["Альфа", "Бета"],
      timer: 0,
    });
    assert.equal(created.ok, true);
    const joined = await emit(player, "join", {
      code: created.code,
      name: "Анна",
      teamId: "team-0",
    });
    assert.equal(joined.ok, true);
    assert.equal((await emit(player, "action", { action: "start" })).ok, false);
    assert.equal(
      (await emit(other, "resume", { code: created.code, token: "invalid" }))
        .ok,
      false,
    );
    assert.equal((await emit(host, "action", { action: "start" })).ok, true);
    assert.equal(
      (
        await emit(host, "action", {
          action: "open",
          payload: { questionId: "code-100" },
        })
      ).ok,
      true,
    );
    assert.equal((await emit(player, "answer", { text: "def" })).ok, true);
    assert.equal((await emit(player, "answer", { text: "def" })).ok, false);
    await emit(host, "action", { action: "review" });
    await emit(host, "action", { action: "finishQuestion" });
    const file = JSON.parse(
      fs.readFileSync(path.join(dir, "games.json"), "utf8"),
    );
    assert.equal(file[created.code].used[0], "code-100");
    let res = await fetch(`${url}/api/results/${created.code}`);
    assert.equal(res.status, 401);
    res = await fetch(`${url}/api/results/${created.code}`, {
      headers: { Authorization: `Bearer ${created.token}` },
    });
    const results = await res.json();
    assert.equal(results.players[0].score, 100);
    assert.ok(!JSON.stringify(results).includes(joined.token));
    const bank = await (await fetch(`${url}/api/catalog`)).json();
    assert.equal(bank[0].questions[0].answer, undefined);
    assert.equal(bank[0].questions[0].accepted, undefined);
    clients.forEach((s) => s.disconnect());
    server.close();
    server = await startServer({ port: 0, production: true, dataDir: dir });
    url = `http://127.0.0.1:${server.port}`;
    const restored = await connect(url);
    clients.push(restored);
    let state;
    restored.on("state", (s) => (state = s));
    assert.equal(
      (
        await emit(restored, "resume", {
          code: created.code,
          token: created.token,
        })
      ).ok,
      true,
    );
    assert.equal(state.players[0].score, 100);
    assert.equal(state.used[0], "code-100");
  } finally {
    clients.forEach((s) => s.disconnect());
    server?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test("истечение таймера на сервере закрывает приём ответов", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "svoya-timer-"));
  let service;
  const clients = [];
  try {
    service = await startServer({ port: 0, production: true, dataDir: dir });
    const url = `http://127.0.0.1:${service.port}`;
    const host = await connect(url),
      p = await connect(url);
    clients.push(host, p);
    const c = await emit(host, "create", { teams: ["А"], timer: 30 });
    await emit(p, "join", { code: c.code, name: "Тест", teamId: "team-0" });
    await emit(host, "action", { action: "start" });
    // The persisted deadline is loaded expired, simulating a server restart after timeout.
    clients.forEach((s) => s.disconnect());
    service.close();
    const file = path.join(dir, "games.json");
    const rooms = JSON.parse(fs.readFileSync(file, "utf8"));
    rooms[c.code].phase = "question";
    rooms[c.code].active = {
      questionId: "code-100",
      submissions: {},
      openedAt: Date.now() - 40000,
      deadline: Date.now() - 10000,
    };
    fs.writeFileSync(file, JSON.stringify(rooms));
    service = await startServer({ port: 0, production: true, dataDir: dir });
    const resumed = await connect(`http://127.0.0.1:${service.port}`);
    clients.push(resumed);
    let state;
    resumed.on("state", (s) => (state = s));
    await emit(resumed, "resume", { code: c.code, token: c.token });
    if (state.phase !== "review")
      await new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(Error("Таймер не сработал")), 2000);
        resumed.on("state", (s) => {
          if (s.phase === "review") {
            clearTimeout(t);
            resolve();
          }
        });
      });
    assert.equal(state.phase, "review");
  } finally {
    clients.forEach((s) => s.disconnect());
    service?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
