"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const Data = require("../src/data.js");
const Rules = require("../src/rules.js");
const Record = require("../src/record.js");
const Solve = require("../src/solve.js");

const plan = fs.readFileSync(path.join(__dirname, "../docs/plan.md"), "utf8");
const expected = {};
for (const line of plan.split("### 자동으로 푼 값")[1].split("\n## ")[0].split("\n")) {
  if (!/^\| \d/.test(line)) continue;
  const c = line.split("|").slice(1, -1).map((x) => x.trim());
  expected[c[0].replace(" 방울", "b")] = {
    min: Number(c[1]), odd: Number(c[2]), wait: Number(c[3]), dead: parseInt(c[4], 10),
    must: c[5].split(", "), without: c[6].split(", "), luck: parseFloat(c[7]),
  };
}

const IDS = Data.ORDER.filter((x) => x !== "cat");
const measured = Object.fromEntries(IDS.map((id) => [id, Solve.measure(id)]));

test("기획서의 표에 방 열셋이 있다", () => {
  assert.deepStrictEqual(Object.keys(expected).sort(), [...IDS].sort());
});

test("방 열셋의 최소 수가 기획서와 같다", () => {
  for (const id of IDS) assert.strictEqual(measured[id].min, expected[id].min, id);
});

test("꼭 써야 할 것을 빼면 어느 방도 안 풀린다", () => {
  for (const id of IDS) {
    assert.deepStrictEqual(measured[id].must, expected[id].must, id);
    assert.deepStrictEqual(measured[id].without.map(String), expected[id].without, id);
    assert.ok(measured[id].without.every((v) => v === "없음"), id);
  }
});

test("표의 다른 값(특별한 행동, 기다림, 막다른, 아무렇게나)도 같다", () => {
  for (const id of IDS) {
    for (const k of ["odd", "wait", "dead", "luck"]) assert.strictEqual(measured[id][k], expected[id][k], `${id} ${k}`);
  }
});

test("가장 짧은 답을 둔 것의 목록으로 옮겨 두면 나간다", () => {
  for (const id of IDS) {
    const L = Rules.level(id);
    const run = Record.open(L);
    for (const a of Solve.explore(L).path) Record.apply(L, run, Record.encode(L, run.s, a));
    assert.ok(run.won, id);
    assert.strictEqual(run.depth, expected[id].min, id);
    assert.strictEqual(run.caught.length, 0, id);
  }
});

test("고양이 방의 최소 수가 기획의 표와 같다", () => {
  assert.strictEqual(Solve.explore(Rules.level("cat")).min, 4);
});
