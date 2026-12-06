import test from "node:test";
import assert from "node:assert/strict";
import {
  createRoom,
  joinRoom,
  act,
  submit,
  scores,
  view,
} from "../server/game.js";
import { categories } from "../server/questions.js";
function fixture(options = {}) {
  const room = createRoom(
    { teams: ["Первая", "Вторая"], timer: 60, ...options },
    "123456",
  );
  const p = joinRoom(room, { name: "Анна", teamId: "team-0" }),
    p2 = joinRoom(room, { name: "Борис", teamId: "team-1" });
  act(room, "start");
  return { room, p, p2 };
}
test("банк содержит 6 категорий и 30 уникальных вопросов", () => {
  assert.equal(categories.length, 6);
  const qs = categories.flatMap((c) => c.questions);
  assert.equal(qs.length, 30);
  assert.equal(new Set(qs.map((q) => q.id)).size, 30);
  for (const q of qs)
    assert.ok(q.text && q.answer && (q.manual || q.accepted.length));
});
test("пустые и одинаковые команды недопустимы", () => {
  for (const teams of [[], [""], ["A", "A"]])
    assert.throws(() => createRoom({ teams }, "123456"));
});
test("игра не начинается без участников", () =>
  assert.throws(() => act(createRoom({ teams: ["А"] }, "123456"), "start")));
test("одновременные ответы, автооценка, ручная оценка и командный зачёт", () => {
  const { room, p, p2 } = fixture();
  act(room, "open", { questionId: "code-100" }, 1000);
  submit(room, p.id, "  DEF  ", 1001);
  submit(room, p2.id, "function", 1002);
  assert.deepEqual(Object.values(scores(room)), [0, 0]);
  act(room, "review");
  assert.equal(room.active.submissions[p.id].grade, "correct");
  assert.equal(room.active.submissions[p2.id].grade, null);
  assert.throws(() => act(room, "finishQuestion"));
  act(room, "grade", { playerId: p2.id, grade: "wrong" });
  act(room, "finishQuestion");
  assert.equal(room.phase, "board");
  assert.equal(scores(room)[p.id], 100);
  assert.equal(view(room, "host").teams[0].score, 100);
  assert.equal(scores(room)[p2.id], 0);
});
test("нельзя отправить второй, пустой, чужой или просроченный ответ", () => {
  const { room, p } = fixture();
  act(room, "open", { questionId: "code-100" }, 1000);
  assert.throws(() => submit(room, p.id, "  ", 1001));
  assert.throws(() => submit(room, "unknown", "def", 1001));
  submit(room, p.id, "def", 1001);
  assert.throws(() => submit(room, p.id, "другой", 1002));
  assert.throws(() => submit(room, p.id, "def", 61000));
  act(room, "review");
  assert.throws(() => submit(room, p.id, "def", 1003));
});
test("штрафы и повторная оценка не дублируют баллы", () => {
  const { room, p } = fixture({ penalty: true });
  act(room, "open", { questionId: "code-200" });
  submit(room, p.id, "ответ");
  act(room, "review");
  act(room, "grade", { playerId: p.id, grade: "wrong" });
  act(room, "grade", { playerId: p.id, grade: "wrong" });
  assert.equal(scores(room)[p.id], -200);
  act(room, "grade", { playerId: p.id, grade: "correct" });
  assert.equal(scores(room)[p.id], 200);
});
test("сыгранная ячейка заблокирована, отмена убирает её баллы", () => {
  const { room, p } = fixture();
  act(room, "open", { questionId: "code-100" });
  submit(room, p.id, "def");
  act(room, "review");
  act(room, "finishQuestion");
  assert.throws(() => act(room, "open", { questionId: "code-100" }));
  assert.equal(room.used.length, 1);
  act(room, "undo");
  assert.equal(scores(room)[p.id], 0);
  assert.equal(room.used.length, 0);
  act(room, "open", { questionId: "code-100" });
  assert.equal(Object.keys(room.active.submissions).length, 0);
});
test("участник не получает секреты, ответы соперников и эталон до проверки", () => {
  const { room, p, p2 } = fixture();
  act(room, "open", { questionId: "code-100" });
  submit(room, p.id, "def");
  submit(room, p2.id, "SECRET OTHER ANSWER");
  const state = view(room, "player", p.id);
  const serialized = JSON.stringify(state);
  assert.ok(!serialized.includes(room.hostToken));
  assert.ok(!serialized.includes(p2.token));
  assert.ok(!serialized.includes("SECRET OTHER ANSWER"));
  assert.equal(state.active.question.answer, undefined);
  assert.equal(state.active.question.accepted, undefined);
  assert.equal(state.active.submissionCount, 2);
  assert.equal(view(room, "host").active.question.answer, "def");
  act(room, "review");
  assert.equal(view(room, "player", p.id).active.question.answer, "def");
});
test("история партии не раскрывает тексты ответов соперников", () => {
  const { room, p, p2 } = fixture();
  act(room, "open", { questionId: "code-100" });
  submit(room, p2.id, "SECRET");
  act(room, "review");
  act(room, "grade", { playerId: p2.id, grade: "wrong" });
  act(room, "finishQuestion");
  assert.ok(!JSON.stringify(view(room, "player", p.id)).includes("SECRET"));
});
test("развёрнутые ответы всегда требуют проверки ведущего", () => {
  const { room, p } = fixture();
  act(room, "open", { questionId: "code-500" });
  submit(room, p.id, "BFS очередь DFS стек");
  act(room, "review");
  assert.equal(room.active.submissions[p.id].grade, null);
});
test("нельзя завершить партию посреди вопроса, финиш блокирует новых игроков", () => {
  const { room } = fixture();
  act(room, "open", { questionId: "code-100" });
  assert.throws(() => act(room, "finish"));
  act(room, "review");
  act(room, "finishQuestion");
  act(room, "finish");
  assert.equal(room.phase, "finished");
  assert.throws(() => joinRoom(room, { name: "Новый", teamId: "team-0" }));
});
test("баллы каждого участника одной команды суммируются", () => {
  const { room, p } = fixture();
  const p3 = joinRoom(room, { name: "Вера", teamId: "team-0" });
  act(room, "open", { questionId: "code-100" });
  submit(room, p.id, "def");
  submit(room, p3.id, "def");
  act(room, "review");
  act(room, "finishQuestion");
  assert.equal(view(room, "host").teams[0].score, 200);
});
