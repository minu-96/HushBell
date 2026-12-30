// 받은 코드(bellsim.js)와 같은 수를 둬 차례마다 견준다
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const Data = require("../src/data.js");
const Rules = require("../src/rules.js");
const Sim = require("../docs/balance/sim/bellsim.js");

const IDS = Data.ORDER.filter((x) => x !== "cat");
const view = (s) => [s.p, s.n, s.open, ...s.e.flatMap((e) => [e.p, e.t, e.d])];
const simLevel = (id) => Sim.parse(Sim.ROOMS[parseInt(id, 10) - 1], { up: id.endsWith("b") });

test("닿을 수 있는 모든 상태에서 모든 수의 결과가 같다", (t) => {
  let states = 0, moves = 0;
  for (const id of IDS) {
    const A = simLevel(id), B = Rules.level(id);
    const a0 = Sim.start(A), b0 = Rules.start(B);
    assert.deepStrictEqual(view(b0), view(a0), `${id} 처음`);
    const seen = new Set([Rules.key(a0)]);
    const queue = [[a0, b0]];
    for (let i = 0; i < queue.length; i++) {
      const [a, b] = queue[i];
      const list = Sim.actions(A, a);
      assert.deepStrictEqual(Rules.actions(B, b), list, `${id} 둘 수 있는 것`);
      for (const act of list) {
        const x = Sim.step(A, a, act), y = Rules.step(B, b, act);
        moves++;
        if (x.end) {
          assert.strictEqual(y.end, x.end, `${id} 끝`);
          if (x.end === "caught") assert.strictEqual(y.by, x.by, `${id} 잡은 큰귀`);
          continue;
        }
        assert.strictEqual(y.end, null, `${id} 끝이 아님`);
        assert.deepStrictEqual(view(y.s), view(x.s), `${id} 다음 상태`);
        assert.strictEqual(y.sound ? y.sound.size : 0, x.size, `${id} 소리 크기`);
        assert.strictEqual(y.sound ? y.sound.cell : -1, x.snd, `${id} 소리 자리`);
        const k = Rules.key(x.s);
        if (!seen.has(k)) { seen.add(k); queue.push([x.s, y.s]); }
      }
    }
    states += queue.length;
  }
  t.diagnostic(`상태 ${states}개, 견준 수 ${moves}개, 다른 것 0`);
});

test("아무렇게나 둔 판: 받은 코드가 낸 결과와 차례마다 같고 오류가 없다", (t) => {
  const file = path.join(__dirname, "../docs/balance/sim/bellsim.js");
  const lines = execFileSync(process.execPath, [file, "--판", "200"], { maxBuffer: 1 << 28 }).toString().trim().split("\n");
  assert.ok(lines.length >= 2000, `판 수 ${lines.length}`);
  let turns = 0;
  for (const line of lines) {
    const game = JSON.parse(line);
    const L = Rules.level(`${game.no}${game.up ? "b" : ""}`);
    let s = Rules.start(L);
    game.acts.forEach((act, i) => {
      const r = Rules.step(L, s, act);
      turns++;
      if (r.end) return assert.strictEqual(r.end, game.seen[i], `${game.no}번 ${i}`);
      s = r.s;
      assert.deepStrictEqual([s.p, s.n, s.open, ...s.e.flatMap((e) => [e.p, e.t])], game.seen[i], `${game.no}번 ${i}`);
    });
  }
  t.diagnostic(`${lines.length}판, ${turns}차례`);
});
