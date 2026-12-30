// 화면에 나오는 말은 기획서 TELL-01 '화면에 나오는 말' 표에 있는 것뿐이어야 한다
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const Text = require("../src/text.js");

const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const plan = read("docs/plan.md");
const tell = plan.split("## TELL-01 UI/UX")[1].split("\n## ")[0];
const table = tell.split("### 화면에 나오는 말")[1].split("이 표에 없는 말")[0];
// 표에 따옴표로 적힌 말과, 늘 보일 정보의 '메뉴:' 목록
const allowed = [
  ...[...table.matchAll(/"([^"]+)"/g)].map((m) => m[1]),
  ...tell.match(/메뉴: ([^|]+) \|/)[1].split(",").map((s) => s.trim()),
];

test("text.js의 말은 모두 표에 있다", () => {
  for (const value of Object.values(Text).flat()) assert.ok(allowed.includes(value), value);
});

test("화면 코드와 문서에는 말을 직접 쓰지 않는다", () => {
  const code = read("src/view.js").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepStrictEqual(code.match(/[가-힣]+/g), null);
  // 탭 이름만 게임 이름
  assert.deepStrictEqual(read("index.html").match(/[가-힣]+/g), ["쉿", "방울아"]);
});

test("index.html은 두 번 눌러 열 수 있게 모듈과 fetch를 쓰지 않는다", () => {
  assert.ok(!/type="module"/.test(read("index.html")));
  for (const f of ["src/view.js", "src/rules.js", "src/record.js", "src/data.js", "src/text.js"]) assert.ok(!/\bfetch\(|^\s*import /m.test(read(f)), f);
});
