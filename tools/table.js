// 방 열셋을 풀어 docs/balance/풀이.md를 쓴다. 방을 고치면 다시 돌린다: node tools/table.js
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const Data = require("../src/data.js");
const Solve = require("../src/solve.js");

const root = path.join(__dirname, "..");
const plan = fs.readFileSync(path.join(root, "docs/plan.md"), "utf8");

// '새 생각'은 옮겨 적지 않고 기획서의 표에서 가져온다
const ideas = {};
for (const line of plan.split("### 자동으로 푼 값")[1].split("\n")) {
  if (!/^\| \d/.test(line)) continue;
  const cells = line.split("|").slice(1, -1).map((c) => c.trim());
  ideas[cells[0].replace(" 방울", "b")] = cells[8];
}

const name = (id) => id.replace("b", " 방울");
const rows = Data.ORDER.filter((id) => id !== "cat").map((id) => {
  const q = Solve.measure(id);
  return `| ${name(id)} | ${q.min} | ${q.odd} | ${q.wait} | ${q.dead}% | ${q.must.join(", ")} | ${q.without.join(", ")} | ${q.luck}% | ${ideas[id]} |`;
});

const out = [
  "# 풀이 계산: 쉿, 방울아",
  "",
  "**이 표의 '새 생각'에는 방의 답이 들어 있다.** `node tools/table.js`가 쓴다. 손으로 고치지 않는다.",
  "",
  "종류: 풀이",
  "기다림: 20%까지",
  "막다른 상태: 60%까지",
  "아무렇게나: 5%까지",
  "",
  "한도는 도구의 기본값이다. 넘는 방은 기획서 SPACE-03이 알고 두기로 한 것이다.",
  "",
  "## 판",
  "",
  "| 판 | 최소 수 | 특별한 행동 | 기다림 | 막다른 | 꼭 써야 할 것 | 그것 없이 | 아무렇게나 | 새 생각 |",
  "|---|---|---|---|---|---|---|---|---|",
  ...rows,
  "",
].join("\n");

fs.mkdirSync(path.join(root, "docs/balance"), { recursive: true });
fs.writeFileSync(path.join(root, "docs/balance/풀이.md"), out);
console.log(`docs/balance/풀이.md: ${rows.length}판`);
