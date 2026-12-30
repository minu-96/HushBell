"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const Data = require("../src/data.js");
const Rules = require("../src/rules.js");
const Record = require("../src/record.js");
const Sim = require("../docs/balance/sim/bellsim.js");

const plan = fs.readFileSync(path.join(__dirname, "../docs/plan.md"), "utf8");

// 기획서의 '방 그림' 코드 블록을 읽는다. 한 방이 10칸 너비로 나란히 놓여 있다
function drawings() {
  const part = plan.split("### 방 그림")[1].split("- 도는귀의 길")[0];
  const out = {};
  for (const block of part.match(/```\n[\s\S]*?\n```/g)) {
    const lines = block.split("\n").slice(1, -1);
    let names = [];
    for (const line of lines) {
      if (/\d번|고양이 방/.test(line)) {
        names = line.match(/\d번|고양이 방/g).map((n) => (n === "고양이 방" ? "cat" : parseInt(n, 10)));
        names.forEach((n) => (out[n] = []));
        continue;
      }
      names.forEach((n, i) => { const row = line.slice(i * 10, i * 10 + 7).trim(); if (row) out[n].push(row); });
    }
  }
  return out;
}

test("방 그림이 기획서, 받은 코드와 같다", () => {
  const drawn = drawings();
  assert.strictEqual(Object.keys(drawn).length, 9);
  for (let no = 1; no <= 8; no++) {
    const room = Data.ROOMS[no], sim = Sim.ROOMS[no - 1];
    assert.deepStrictEqual(room.map, drawn[no], `${no}번 그림`);
    assert.deepStrictEqual(room.map, sim.map, `${no}번 받은 코드`);
    assert.deepStrictEqual(room.routes, sim.routes, `${no}번 도는 길`);
    assert.strictEqual(room.stones || 0, sim.stones || 0, `${no}번 돌`);
    assert.strictEqual(room.whistle !== false, sim.whistle !== false, `${no}번 휘파람`);
  }
  assert.deepStrictEqual(Data.CAT, drawn.cat);
  assert.deepStrictEqual(Data.SIZE, Sim.SIZE);
});

test("기획서의 검산 예가 그대로 나온다", () => {
  const L = Rules.level("3");
  const at = (c) => `(${c % L.W}, ${Math.floor(c / L.W)})`;
  const rows = plan.split("**검산 예**")[1].split("같은 방을 방울을 달고")[0]
    .split("\n").filter((l) => l.startsWith("|")).slice(2)
    .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
  assert.ok(rows.length >= 5);
  const walk = { 위: 0, 오른쪽: 1, 아래: 2, 왼쪽: 3 };
  let s = Rules.start(L);
  rows.forEach(([what, me, ear, heard, door], n) => {
    const word = what.split(" ")[0];
    if (word !== "시작") {
      const a = word === "휘파람" ? ["h"] : ["m", L.nb[s.p][walk[word]]];
      s = Rules.step(L, s, a).s;
    }
    assert.strictEqual(at(s.p), me, `${n}번째 줄 나`);
    assert.strictEqual(at(s.e[0].p), ear, `${n}번째 줄 큰귀`);
    if (heard.startsWith("(")) assert.strictEqual(at(s.e[0].t), heard, `${n}번째 줄 들은 자리`);
    else assert.strictEqual(s.e[0].t, -1, `${n}번째 줄 들은 자리`);
    assert.strictEqual(s.open & 1 ? "열림" : "닫힘", door, `${n}번째 줄 문`);
  });
});

// 시험용 작은 방
const room = (map, extra = {}, opt = {}) => Rules.parse({ map, ...extra }, opt);
const cell = (L, x, y) => y * L.W + x;

test("잡힘: 내가 큰귀 칸으로 들어간다", () => {
  const L = room(["#####", "#SK.#", "#####"]);
  const r = Rules.step(L, Rules.start(L), ["m", cell(L, 2, 1)]);
  assert.strictEqual(r.end, "caught");
  assert.strictEqual(r.cause.how, "walked");
});

test("잡힘: 큰귀가 내 칸으로 온다. 까닭이 된 소리를 돌려준다", () => {
  const L = room(["######", "#S.K.#", "######"]);
  let s = Rules.step(L, Rules.start(L), ["h"]).s;
  const r = Rules.step(L, s, ["w"]);
  assert.strictEqual(r.end, "caught");
  assert.deepStrictEqual([r.cause.how, r.cause.kind, r.cause.cell], ["heard", "whistle", cell(L, 1, 1)]);
});

test("잡힘: 도는귀에 부딪힌다", () => {
  const L = room(["#####", "#S..#", "#####"], { routes: [[[3, 1], [2, 1]]] });
  let s = Rules.step(L, Rules.start(L), ["w"]).s;
  const r = Rules.step(L, s, ["w"]);
  assert.strictEqual(s.e[0].p, cell(L, 2, 1));
  assert.strictEqual(r.end, null);
  assert.strictEqual(Rules.step(L, Rules.start(L), ["m", cell(L, 2, 1)]).end, "caught");
  const M = room(["####", "#S.#", "####"], { routes: [[[2, 1], [1, 1]]] });
  const q = Rules.step(M, Rules.start(M), ["w"]);
  assert.strictEqual(q.end, "caught");
  assert.strictEqual(q.cause.how, "patrol");
});

test("문 칸에 내가 서 있으면 닫히지 않는다", () => {
  const L = room(["######", "#aSA.#", "#K####", "######"]);
  const s = { ...Rules.start(L), p: cell(L, 3, 1), open: 1 };
  assert.strictEqual(Rules.step(L, s, ["w"]).s.open, 1);
  assert.strictEqual(Rules.step(L, { ...s, p: cell(L, 4, 1) }, ["w"]).s.open, 0);
});

test("큰귀끼리 막히면 쉬고 들은 자리는 그대로", () => {
  const L = room(["#######", "#S..KK#", "#######"]);
  const s = Rules.start(L);
  s.e[0].t = s.e[0].p; // 앞 큰귀는 제자리에서 잊고 안 움직인다
  s.e[1].t = cell(L, 2, 1);
  const r = Rules.step(L, s, ["w"]);
  assert.strictEqual(r.s.e[1].p, cell(L, 5, 1));
  assert.strictEqual(r.s.e[1].t, cell(L, 2, 1));
  assert.deepStrictEqual(r.blocked, [1]);
});

// 기획서 문장과 달리 읽힐 수 있어 사용자에게 물어 둔 것. 지금은 받은 코드와 같다
test("들은 자리가 닫힌 문 칸이 되면 잊지 않고 문 앞에서 기다린다", () => {
  const L = room(["#######", "#SbAK.#", "#######"]);
  const door = cell(L, 3, 1);
  const s = Rules.start(L);
  s.e[0].t = door;
  const r = Rules.step(L, s, ["w"]);
  assert.strictEqual(r.s.e[0].p, cell(L, 4, 1));
  assert.strictEqual(r.s.e[0].t, door);
});

test("돌은 큰귀 위로 넘어가고 벽 앞까지만 간다", () => {
  const L = room(["########", "#SK....#", "########"], { stones: 1 });
  const s = Rules.start(L);
  assert.deepStrictEqual(Rules.throwCells(L, s), [2, 3, 4, 5, 6].map((x) => cell(L, x, 1)));
  const r = Rules.step(L, s, ["s", cell(L, 4, 1)]);
  assert.strictEqual(r.s.n, 0);
  assert.strictEqual(r.s.e[0].t, cell(L, 4, 1));
});

test("새 소리를 들으면 전에 들은 자리를 잊는다", () => {
  const L = room(["########", "#S...K.#", "########"], { stones: 1 });
  let s = Rules.step(L, Rules.start(L), ["h"]).s;
  s = Rules.step(L, s, ["s", cell(L, 6, 1)]).s;
  assert.strictEqual(s.e[0].t, cell(L, 6, 1)); // 휘파람 자리를 잊고 돌 자리로
  assert.strictEqual(s.e[0].p, cell(L, 5, 1));
});

test("한 차례는 앞 상태를 바꾸지 않는다", () => {
  const L = Rules.level("3");
  const s = Rules.start(L), before = JSON.stringify(s);
  for (const a of Rules.actions(L, s)) Rules.step(L, s, a);
  assert.strictEqual(JSON.stringify(s), before);
});

test("되짚기: 무르기와 처음부터까지 같은 상태가 나온다", () => {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (const id of Data.ORDER.filter((x) => x !== "cat")) {
    const L = Rules.level(id);
    const run = Record.open(L);
    for (let i = 0; i < 80 && !run.won; i++) {
      const list = Rules.actions(L, run.s);
      const pick = rnd(10);
      Record.apply(L, run, pick === 0 ? "Z" : pick === 1 ? "X" : Record.encode(L, run.s, list[rnd(list.length)]));
    }
    const again = Record.replay(L, JSON.parse(JSON.stringify(run.acts)));
    assert.deepStrictEqual(again, run, id);
  }
});

test("저장된 목록에 둘 수 없는 것이 있으면 거기서 멈춘다", () => {
  const L = Rules.level("1");
  const run = Record.replay(L, ["W", "H", "W"]);
  assert.deepStrictEqual(run.acts, ["W"]);
});

test("고양이 방: 안기 전에는 나가는 곳이 막히고 걷기가 조용하다", () => {
  const L = Rules.level("cat");
  const s = Rules.start(L);
  assert.strictEqual(s.held, false);
  const beside = { ...s, p: L.nb[L.E][0] };
  assert.ok(!Rules.walkable(L, beside, L.E));
  assert.ok(Rules.actions(L, beside).every((a) => a[1] !== L.E));
  assert.strictEqual(Rules.soundOf(L, beside, ["m", L.C]), null);
  assert.ok(Rules.actions(L, s).some((a) => a[0] === "h"));
});

test("고양이 방: 방울이 칸에 올라서면 안고, 그때부터 이끼 밖의 걸음이 울린다", () => {
  const L = Rules.level("cat");
  const r = Rules.step(L, { ...Rules.start(L), p: L.nb[L.C][1] }, ["m", L.C]);
  assert.strictEqual(r.s.held, true);
  assert.strictEqual(r.sound, null);
  assert.ok(Rules.walkable(L, r.s, L.E));
  assert.ok(Rules.actions(L, r.s).every((a) => a[0] !== "h"));
  for (const c of L.nb[L.C]) {
    const sound = Rules.soundOf(L, r.s, ["m", c]);
    assert.strictEqual(sound && sound.kind, L.tile[c] === "," ? null : "bell");
  }
});
