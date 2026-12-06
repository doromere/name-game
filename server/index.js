import express from "express";
import http from "node:http";
import { Server } from "socket.io";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { categories } from "./questions.js";
import { createRoom, joinRoom, act, submit, view } from "./game.js";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export async function startServer({
  port = Number(process.env.PORT) || 3000,
  production = process.argv.includes("--production"),
  dataDir = process.env.DATA_DIR || path.join(root, ".data"),
} = {}) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, "games.json");
  let rooms = {};
  if (fs.existsSync(file)) {
    try {
      rooms = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (error) {
      throw new Error(
        `Не удалось прочитать сохранения ${file}: ${error.message}`,
      );
    }
  }
  const save = () => {
    fs.writeFileSync(file + ".tmp", JSON.stringify(rooms), { mode: 0o600 });
    fs.renameSync(file + ".tmp", file);
  };
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, { maxHttpBufferSize: 16000 });
  app.disable("x-powered-by");
  app.use(express.json({ limit: "16kb" }));
  const publicBank = categories.map((c) => ({
    ...c,
    questions: c.questions.map(({ answer, accepted, ...q }) => q),
  }));
  app.get("/api/catalog", (_, res) => res.json(publicBank));
  app.get("/api/network", (_, res) =>
    res.json({
      port: server.address()?.port,
      addresses: Object.values(os.networkInterfaces())
        .flat()
        .filter((n) => n?.family === "IPv4" && !n.internal)
        .map((n) => n.address),
    }),
  );
  const attempts = new Map();
  function limit(ip) {
    const now = Date.now();
    const a = (attempts.get(ip) || []).filter((t) => t > now - 60000);
    if (a.length >= 30) throw Error("Слишком много попыток. Подождите минуту.");
    a.push(now);
    attempts.set(ip, a);
  }
  const online = (code) =>
    [...io.sockets.sockets.values()]
      .filter((s) => s.data.code === code && s.data.playerId)
      .map((s) => s.data.playerId);
  function broadcast(code) {
    const room = rooms[code];
    for (const s of io.sockets.sockets.values())
      if (s.data.code === code)
        s.emit("state", view(room, s.data.role, s.data.playerId, online(code)));
  }
  function auth(code, secret) {
    const room = rooms[code];
    if (!room) throw Error("Комната не найдена. Проверьте код.");
    if (secret === room.hostToken) return { room, role: "host" };
    const p = room.players.find((p) => p.token === secret);
    if (p) return { room, role: "player", playerId: p.id };
    throw Error("Сессия недействительна. Подключитесь заново.");
  }
  app.get("/api/results/:code", (req, res) => {
    try {
      const { room } = auth(
        req.params.code,
        req.headers.authorization?.replace(/^Bearer /, ""),
      );
      const state = view(room, "host");
      res.json({
        title: room.title,
        code: room.code,
        createdAt: room.createdAt,
        phase: room.phase,
        teams: state.teams,
        players: state.players.map(({ online, ...p }) => p),
        answered: room.used.length,
      });
    } catch (e) {
      res.status(401).json({ error: e.message });
    }
  });
  io.on("connection", (socket) => {
    function handle(event, fn) {
      socket.on(event, (payload, ack) => {
        if (typeof ack !== "function") return;
        try {
          const result = fn(payload || {});
          ack({ ok: true, ...result });
        } catch (e) {
          ack({ ok: false, error: e.message });
        }
      });
    }
    function attach(code, role, playerId) {
      const old = socket.data.code;
      socket.data = { code, role, playerId };
      if (old && old !== code) broadcast(old);
      broadcast(code);
    }
    handle("create", (payload) => {
      limit(socket.handshake.address);
      let code;
      do {
        code = String(Math.floor(100000 + Math.random() * 900000));
      } while (rooms[code]);
      const room = createRoom(payload, code);
      rooms[code] = room;
      save();
      attach(code, "host");
      return { code, token: room.hostToken, role: "host" };
    });
    handle("lookup", ({ code }) => {
      limit(socket.handshake.address);
      const r = rooms[String(code)];
      if (!r) throw Error("Комната не найдена. Проверьте код.");
      return { title: r.title, teams: r.teams, phase: r.phase };
    });
    handle("join", ({ code, ...payload }) => {
      limit(socket.handshake.address);
      const room = rooms[String(code)];
      if (!room) throw Error("Комната не найдена.");
      const player = joinRoom(room, payload);
      save();
      attach(room.code, "player", player.id);
      return {
        code: room.code,
        token: player.token,
        role: "player",
        playerId: player.id,
      };
    });
    handle("resume", ({ code, token }) => {
      limit(socket.handshake.address);
      const a = auth(String(code), token);
      attach(a.room.code, a.role, a.playerId);
      return { code: a.room.code, token, role: a.role, playerId: a.playerId };
    });
    handle("action", ({ action, payload }) => {
      const r = rooms[socket.data.code];
      if (!r || socket.data.role !== "host")
        throw Error("Управлять игрой может только ведущий.");
      act(r, action, payload);
      save();
      broadcast(r.code);
      return {};
    });
    handle("answer", ({ text }) => {
      const r = rooms[socket.data.code];
      if (!r || socket.data.role !== "player")
        throw Error("Сначала войдите как участник.");
      submit(r, socket.data.playerId, text);
      save();
      broadcast(r.code);
      return {};
    });
    handle("leave", () => {
      const code = socket.data.code;
      socket.data = {};
      if (code) broadcast(code);
      return {};
    });
    socket.on("disconnect", () => {
      if (socket.data.code) broadcast(socket.data.code);
    });
  });
  // Deadlines are server-authoritative and survive a restart.
  const interval = setInterval(() => {
    for (const r of Object.values(rooms))
      if (
        r.phase === "question" &&
        r.active.deadline &&
        r.active.deadline <= Date.now()
      ) {
        act(r, "review");
        save();
        broadcast(r.code);
      }
    const now = Date.now();
    for (const [ip, a] of attempts)
      if (a.every((t) => t < now - 60000)) attempts.delete(ip);
  }, 500);
  interval.unref();
  if (production) {
    app.use(express.static(path.join(root, "dist")));
    app.get("*", (_, res) => res.sendFile(path.join(root, "dist/index.html")));
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      configFile: path.join(root, "vite.config.js"),
      server: { middlewareMode: true, hmr: { server } },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "0.0.0.0", resolve);
  });
  console.log(`Своя игра: http://0.0.0.0:${server.address().port}`);
  return {
    server,
    io,
    port: server.address().port,
    close: () => {
      clearInterval(interval);
      io.close();
      server.close();
    },
  };
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  startServer().catch((e) => {
    console.error(e);
    process.exit(1);
  });
