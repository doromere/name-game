import { randomBytes } from "node:crypto";
import { categories, findQuestion } from "./questions.js";
export const token = () => randomBytes(24).toString("hex");
export const clean = (s, n = 80) =>
  typeof s === "string" ? s.trim().slice(0, n) : "";
export const normalize = (s) =>
  s
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\s/g, "")
    .replace(/[.!?]+$/, "");
export function createRoom(
  { title, teams, penalty = false, timer = 60 },
  code,
) {
  const names = (Array.isArray(teams) ? teams : [])
    .map((s) => clean(s, 32))
    .filter(Boolean);
  if (
    names.length < 1 ||
    names.length > 8 ||
    new Set(names).size !== names.length
  )
    throw Error("Добавьте от 1 до 8 команд с разными названиями.");
  return {
    code,
    hostToken: token(),
    title: clean(title, 80) || "Большая IT-викторина",
    teams: names.map((name, i) => ({ id: `team-${i}`, name })),
    penalty: !!penalty,
    timer: [0, 30, 60, 90, 120].includes(timer) ? timer : 60,
    players: [],
    used: [],
    history: [],
    active: null,
    phase: "lobby",
    createdAt: new Date().toISOString(),
  };
}
export function joinRoom(room, { name, teamId }) {
  if (room.phase === "finished") throw Error("Эта игра уже завершена.");
  name = clean(name, 32);
  if (!name) throw Error("Введите имя участника.");
  if (!room.teams.some((t) => t.id === teamId))
    throw Error("Выберите команду.");
  if (room.players.length >= 100) throw Error("В комнате уже 100 участников.");
  if (room.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
    throw Error("Это имя уже занято. Добавьте фамилию или номер.");
  const player = {
    id: randomBytes(8).toString("hex"),
    token: token(),
    name,
    teamId,
  };
  room.players.push(player);
  return player;
}
export function scores(room) {
  const result = Object.fromEntries(room.players.map((p) => [p.id, 0]));
  const rounds = [...room.history, ...(room.active ? [room.active] : [])];
  for (const round of rounds)
    for (const [id, submission] of Object.entries(round.submissions)) {
      if (submission.grade === "correct")
        result[id] = (result[id] || 0) + findQuestion(round.questionId).value;
      if (submission.grade === "wrong" && room.penalty)
        result[id] = (result[id] || 0) - findQuestion(round.questionId).value;
    }
  return result;
}
export function act(room, action, payload = {}, now = Date.now()) {
  switch (action) {
    case "start":
      if (room.phase !== "lobby") throw Error("Игра уже началась.");
      if (!room.players.length)
        throw Error("Дождитесь хотя бы одного участника.");
      room.phase = "board";
      break;
    case "open": {
      if (room.phase !== "board")
        throw Error("Сначала завершите текущий вопрос.");
      if (
        !findQuestion(payload.questionId) ||
        room.used.includes(payload.questionId)
      )
        throw Error("Вопрос недоступен.");
      room.active = {
        questionId: payload.questionId,
        submissions: {},
        openedAt: now,
        deadline: room.timer ? now + room.timer * 1000 : null,
      };
      room.phase = "question";
      break;
    }
    case "review":
      if (room.phase !== "question")
        throw Error("Сейчас нет открытого вопроса.");
      room.phase = "review";
      for (const s of Object.values(room.active.submissions)) {
        const q = findQuestion(room.active.questionId);
        // An unmatched free-text answer is never automatically rejected.
        if (
          !q.manual &&
          q.accepted.some((a) => normalize(a) === normalize(s.text))
        )
          s.grade = "correct";
      }
      break;
    case "grade": {
      if (room.phase !== "review")
        throw Error("Сначала закройте приём ответов.");
      const submission = room.active.submissions[payload.playerId];
      if (!submission || !["correct", "wrong"].includes(payload.grade))
        throw Error("Ответ не найден.");
      submission.grade = payload.grade;
      break;
    }
    case "finishQuestion":
      if (room.phase !== "review") throw Error("Сначала проверьте ответы.");
      if (Object.values(room.active.submissions).some((s) => !s.grade))
        throw Error("Оцените все отправленные ответы.");
      room.used.push(room.active.questionId);
      room.history.push(room.active);
      room.active = null;
      room.phase =
        room.used.length ===
        categories.reduce((n, c) => n + c.questions.length, 0)
          ? "finished"
          : "board";
      break;
    case "finish":
      if (!["board", "lobby"].includes(room.phase))
        throw Error("Сначала завершите текущий вопрос.");
      room.phase = "finished";
      break;
    case "undo": {
      if (!["board", "finished"].includes(room.phase) || !room.history.length)
        throw Error("Нет вопроса для отмены.");
      const prev = room.history.pop();
      room.used = room.used.filter((id) => id !== prev.questionId);
      room.phase = "board";
      break;
    }
    default:
      throw Error("Неизвестное действие.");
  }
}
export function submit(room, playerId, text, now = Date.now()) {
  if (room.phase !== "question") throw Error("Приём ответов закрыт.");
  if (room.active.deadline && now >= room.active.deadline)
    throw Error("Время на ответ истекло.");
  if (!room.players.some((p) => p.id === playerId))
    throw Error("Участник не найден.");
  if (room.active.submissions[playerId]) throw Error("Вы уже отправили ответ.");
  text = clean(text, 3000);
  if (!text) throw Error("Введите ответ.");
  room.active.submissions[playerId] = { text, submittedAt: now, grade: null };
}
export function view(room, role, playerId, onlineIds = []) {
  const points = scores(room),
    host = role === "host";
  const { hostToken, history, ...safe } = room;
  safe.players = room.players.map(({ token, ...p }) => ({
    ...p,
    score: points[p.id],
    online: onlineIds.includes(p.id),
  }));
  safe.teams = room.teams.map((t) => ({
    ...t,
    score: room.players
      .filter((p) => p.teamId === t.id)
      .reduce((n, p) => n + points[p.id], 0),
  }));
  if (room.active) {
    const q = findQuestion(room.active.questionId);
    const { accepted, answer, ...publicQuestion } = q;
    safe.active = {
      ...room.active,
      question: {
        ...publicQuestion,
        ...(host || room.phase === "review" ? { answer } : {}),
      },
      submissions: Object.fromEntries(
        Object.entries(room.active.submissions)
          .filter(([id]) => host || id === playerId)
          .map(([id, s]) => [
            id,
            {
              ...s,
              ...(!host && room.phase === "question" ? { grade: null } : {}),
            },
          ]),
      ),
      submissionCount: Object.keys(room.active.submissions).length,
    };
  }
  return { ...safe, historyCount: history.length, serverNow: Date.now() };
}
