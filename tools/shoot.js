// 화면 없는 Chrome으로 index.html을 열어 확인하고 기준 화면을 찍는다: node tools/shoot.js
// 두 화면 크기에서 콘솔 오류와 스크롤을 보고, 모든 판을 손가락·밀기·자판으로 끝까지 둔다
// 둔 수는 찍지도 출력하지도 않는다 (방의 답이 보이지 않게)
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const Data = require("../src/data.js");
const Rules = require("../src/rules.js");
const Record = require("../src/record.js");
const Solve = require("../src/solve.js");

const root = path.join(__dirname, "..");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PAGE = `file://${path.join(root, "index.html")}`;
const LOOK = path.join(root, "docs/look");
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const problems = [];
const check = (ok, what) => { if (!ok) problems.push(what); };

async function launch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hushbell-"));
  const proc = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${dir}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
  const file = path.join(dir, "DevToolsActivePort");
  for (let i = 0; i < 100 && !fs.existsSync(file); i++) await sleep(100);
  await sleep(300);
  const port = fs.readFileSync(file, "utf8").split("\n")[0];
  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const ws = new WebSocket(pages.find((p) => p.type === "page").webSocketDebuggerUrl);
  await new Promise((done) => (ws.onopen = done));
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id) { waiting.get(msg.id)(msg); waiting.delete(msg.id); return; }
    if (msg.method === "Runtime.exceptionThrown") problems.push(`오류: ${msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text}`);
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") problems.push(`콘솔 오류: ${msg.params.args.map((a) => a.value || a.description).join(" ")}`);
    if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") problems.push(`콘솔 오류: ${msg.params.entry.text}`);
  };
  const send = (method, params = {}) => new Promise((done, fail) => {
    const n = ++id;
    waiting.set(n, (msg) => (msg.error ? fail(new Error(`${method}: ${msg.error.message}`)) : done(msg.result)));
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  const close = async () => { ws.close(); proc.kill(); await sleep(300); fs.rmSync(dir, { recursive: true, force: true }); };
  return { send, close };
}

function helpers({ send }) {
  const js = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const size = async (width, height) => {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: true });
    await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  };
  const open = async (query = "") => { await send("Page.navigate", { url: PAGE + query }); await sleep(500); };
  const restore = async (data) => {
    await open();
    await js(`localStorage.setItem("hushbell", ${JSON.stringify(JSON.stringify(data))})`);
    // pagehide가 덮어쓰지 않게, 읽기 전에 다시 넣는다
    await send("Page.addScriptToEvaluateOnNewDocument", { source: `if (!window.__once && sessionStorage.getItem("seed")) { localStorage.setItem("hushbell", sessionStorage.getItem("seed")); sessionStorage.removeItem("seed"); }` });
    await js(`sessionStorage.setItem("seed", ${JSON.stringify(JSON.stringify(data))})`);
    await open();
  };
  const touch = (type, x, y) => send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const at = (selector) => js(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.x, r.y, r.width, r.height]; })()`);
  const tapAt = async (x, y) => { await touch("touchStart", x, y); await sleep(30); await touch("touchEnd", x, y); };
  const tap = async (selector) => { const [x, y] = await at(selector); await tapAt(x, y); };
  const tapText = async (scope, text) => {
    const p = await js(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(scope + " button")})].find((n) => n.textContent === ${JSON.stringify(text)}); if (!b) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    check(!!p, `단추가 없음: ${scope} ${text}`);
    if (p) await tapAt(p[0], p[1]);
  };
  const cellPoint = async (c, W) => {
    const [, , x, y, width] = await at("#board");
    const s = width / W;
    return [x + ((c % W) + 0.5) * s, y + (Math.floor(c / W) + 0.5) * s];
  };
  const swipe = async (dir) => {
    const [x, y] = await at("#board");
    const [dx, dy] = [[0, -60], [60, 0], [0, 60], [-60, 0]][dir];
    await touch("touchStart", x, y);
    await touch("touchMove", x + dx / 2, y + dy / 2);
    await touch("touchMove", x + dx, y + dy);
    await touch("touchEnd", x + dx, y + dy);
  };
  const key = async (code, k) => {
    await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k });
    await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k });
  };
  const shot = async (file) => {
    const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 82 });
    fs.writeFileSync(file, Buffer.from(r.data, "base64"));
  };
  const saved = () => js(`JSON.parse(localStorage.getItem("hushbell"))`);
  return { js, size, open, restore, touch, at, tap, tapAt, tapText, cellPoint, swipe, key, shot, saved };
}

const fits = `(() => {
  const h = innerHeight, w = innerWidth, out = [];
  if (document.documentElement.scrollHeight > h || document.documentElement.scrollWidth > w) out.push("스크롤");
  for (const n of document.querySelectorAll("button, #board, header, .story")) {
    if (!n.getClientRects().length) continue;
    const r = n.getBoundingClientRect();
    if (r.bottom > h + 0.5 || r.right > w + 0.5 || r.top < -0.5 || r.left < -0.5) out.push("넘침 " + (n.id || n.className.baseVal || n.className || n.tagName));
  }
  const play = document.querySelector("#play"), board = document.querySelector("#board");
  if (play.getClientRects().length && board.getBoundingClientRect().height > play.getBoundingClientRect().height + 0.5) out.push("판이 자리를 넘음");
  return out.join(", ");
})()`;

const STAGE = "DEV-005";
// 흑백 확인용 그림은 저장소 밖에 둔다
const GRAY = process.env.GRAY;
const V = Record.fresh().v;
const fresh = Record.fresh();
const roomSave = (index) => ({ v: V, screen: "room", at: index, game: 1, logs: [] });

async function main() {
  fs.mkdirSync(LOOK, { recursive: true });
  const browser = await launch();
  const h = helpers(browser);
  const picture = async (name) => {
    const after = path.join(LOOK, `${name}_${STAGE}_after.jpg`), ref = path.join(LOOK, `${name}_ref.jpg`);
    await h.shot(after);
    if (!fs.existsSync(ref)) fs.copyFileSync(after, ref);
  };

  // 1. 두 크기에서 모든 화면: 스크롤과 넘침
  for (const [width, height] of [[390, 844], [375, 667]]) {
    await h.size(width, height);
    await h.restore(fresh);
    const where = `${width}×${height}`;
    check(!(await h.js(fits)), `${where} 시작: ${await h.js(fits)}`);
    if (height === 844) await picture("S3");
    for (let i = 0; i < Data.ORDER.length; i++) {
      await h.restore(roomSave(i));
      await h.tapText("#start", "이어서 하기");
      await sleep(300);
      const bad = await h.js(fits);
      check(!bad, `${where} ${Data.ORDER[i]}: ${bad}`);
      if (height === 844 && Data.ORDER[i] === "3") await picture("S1");
      if (height === 844 && GRAY && ["cat", "6b", "7b", "8b"].includes(Data.ORDER[i])) {
        await h.shot(path.join(GRAY, `room${Data.ORDER[i]}.jpg`));
        await h.js(`document.documentElement.style.filter = "grayscale(1)"`);
        await sleep(100);
        await h.shot(path.join(GRAY, `room${Data.ORDER[i]}_gray.jpg`));
        await h.js(`document.documentElement.style.filter = ""`);
      }
      if (height === 844 && Data.ORDER[i] === "4") {
        const [x, y] = await h.at("#b-whistle");
        await h.touch("touchStart", x, y);
        await sleep(400);
        await picture("S2");
        await h.touch("touchMove", x, y - 200);
        await h.touch("touchEnd", x, y - 200);
        await sleep(200);
        check((await h.saved()).logs[0].acts.length === 0, "밖으로 끌면 그만두어야 함");
      }
      await h.tap("#menu-button");
      await sleep(150);
      const menu = await h.js(fits);
      check(!menu, `${where} 메뉴: ${menu}`);
    }
    await h.restore({ ...fresh, screen: "outside", at: Data.ORDER.length - 1 });
    await h.tapText("#start", "이어서 하기");
    await sleep(300);
    check(!(await h.js(fits)), `${where} 굴 밖: ${await h.js(fits)}`);
    if (GRAY && height === 844) await h.shot(path.join(GRAY, "out0.jpg"));
    await h.tap("#next-cell");
    await sleep(1600);
    if (GRAY && height === 844) await h.shot(path.join(GRAY, "out1.jpg"));
    await sleep(3800);
    check(!(await h.js(fits)), `${where} 끝 문장: ${await h.js(fits)}`);
    check((await h.js(`document.querySelectorAll("#out-lines p").length`)) === 3, `${where} 끝 문장 셋이 아님`);
    check((await h.saved()).screen === "outside", "누르기 전에 끝 화면으로 넘어감");
    if (GRAY) await h.shot(path.join(GRAY, `out2_${height}.jpg`));
    await h.tap("#out");
    await sleep(300);
    check((await h.saved()).screen === "end", "눌러도 끝 화면이 안 뜸");
    await h.restore({ v: V, screen: "end", at: Data.ORDER.length - 1, game: 1, logs: [] });
    await sleep(200);
    check(!(await h.js(fits)), `${where} 기록: ${await h.js(fits)}`);
    if (height === 667) await picture("S4");
  }

  // 2. 가장 짧은 답으로 모든 판을 끝까지: 1번은 자판, 2번은 밀기, 나머지는 누르기. 판마다 가운데에서 껐다 켠다
  await h.size(390, 844);
  await h.restore(fresh);
  await h.tapText("#start", "들어가기");
  await sleep(300);
  // 헛누름이 남는지: 판의 왼쪽 위 벽
  {
    const L = Rules.level("1");
    const [x, y] = await h.cellPoint(0, L.W);
    await h.tapAt(x, y);
    await sleep(100);
    check((await h.saved()).logs[0].taps["벽"] === 1, "헛누름이 남지 않음");
  }
  const KEYS = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"];
  for (let i = 0; i < Data.ORDER.length; i++) {
    const id = Data.ORDER[i], L = Rules.level(id);
    const answer = Solve.explore(L).path;
    const run = Record.open(L);
    let held = false;
    for (let n = 0; n < answer.length; n++) {
      const a = answer[n], code = Record.encode(L, run.s, a);
      const dir = "URDL".indexOf(code);
      if (code.length === 1 && dir >= 0) {
        if (i === 0) await h.key(KEYS[dir], KEYS[dir]);
        else if (i === 1) await h.swipe(dir);
        else { const [x, y] = await h.cellPoint(a[1], L.W); await h.tapAt(x, y); }
      } else if (code === "W") await h.tap("#b-wait");
      else if (code === "H") await h.tap("#b-whistle");
      else {
        await h.tap("#b-stone");
        const [x, y] = await h.cellPoint(a[1], L.W);
        await h.tapAt(x, y);
      }
      Record.apply(L, run, code);
      await sleep(n === answer.length - 1 ? 420 : 750);
      // 방울이를 안는 장면: 끝날 때까지 기다림
      if (id === "cat" && run.s.held && !held) {
        held = true;
        check(await h.js(`!document.querySelector("#scene").hidden`), "안는 장면의 말이 없음");
        await sleep(3800);
      }
      if (n === Math.floor(answer.length / 2)) {
        const look = `[...document.querySelectorAll("#board .piece")].map((p) => p.style.transform).join("|")`;
        const before = await h.js(look);
        await h.open();
        await h.tapText("#start", "이어서 하기");
        await sleep(300);
        check((await h.js(look)) === before, `${id} 판: 껐다 켠 뒤의 자리가 다름`);
      }
    }
    if (GRAY) await h.shot(path.join(GRAY, `leave${id}.jpg`));
    await sleep(1600);
    const data = await h.saved();
    const log = data.logs.find((l) => l.room === id);
    check(log && log.done, `${id} 판이 끝나지 않음`);
    check(log && log.acts.length === answer.length, `${id} 판의 둔 수가 다름 (${log && log.acts.length} / ${answer.length})`);
    console.log(`${id} 판 끝: ${log && log.done ? "됨" : "안 됨"}`);
  }
  check((await h.saved()).screen === "outside", "굴 밖 화면이 안 뜸");
  await h.key("ArrowRight", "ArrowRight");
  await sleep(5600);
  await h.key("Space", " ");
  await sleep(300);
  const data = await h.saved();
  check(data.screen === "end", "기록 화면이 안 뜸");
  check((await h.js(`[...document.querySelectorAll("#end-ring circle")].filter((c) => c.getAttribute("fill") === "#ffe4a3").length`)) === 14, "고리의 점 열넷이 다 차지 않음");
  if (GRAY) await h.shot(path.join(GRAY, "end.jpg"));
  await h.tapText("#end", "기록 복사");
  await sleep(500);
  const after = await h.js(`document.querySelector("#end .done").textContent + "|" + (document.querySelector("#end textarea") ? "상자" : "")`);
  check(after.startsWith("복사했어요") || after.endsWith("상자"), "복사 뒤에 아무것도 안 뜸");
  const report = Record.report(data);
  check(JSON.parse(report.split("\n")[0]).rooms.length === Data.ORDER.length, "기록의 판 수가 다름");
  console.log(`복사: ${after.startsWith("복사했어요") ? "클립보드" : "상자"}`);

  // 안는 장면: 눌러서 넘기면 그 누름은 수가 되지 않고, 도중에 껐다 켜면 안은 뒤에서 이어진다
  {
    const L = Rules.level("cat"), before = Record.open(L);
    let pickup = null;
    for (const a of Solve.explore(L).path) {
      const code = Record.encode(L, before.s, a);
      const probe = Record.replay(L, [...before.acts, code]);
      if (probe.s.held) { pickup = { a, code }; break; }
      Record.apply(L, before, code);
    }
    const seed = () => ({ ...fresh, screen: "room", at: Data.ORDER.indexOf("cat"), logs: [{ ...Record.newLog("cat", 1), acts: [...before.acts] }] });
    const n = before.acts.length + 1;
    const pick = async (wait) => {
      await h.restore(seed());
      await h.tapText("#start", "이어서 하기");
      await sleep(400);
      const [x, y] = await h.cellPoint(pickup.a[1], L.W);
      await h.tapAt(x, y);
      await sleep(wait);
    };
    const count = async () => (await h.saved()).logs[0].acts.length;
    const held = `document.querySelector("#board .me").classList.contains("holding")`;
    for (const [width, height] of [[390, 844], [375, 667]]) {
      await h.size(width, height);
      await pick(350);
      if (height === 844) await picture("S5");
      await sleep(1200);
      check(!(await h.js(fits)), `${height} 안는 장면: ${await h.js(fits)}`);
      if (GRAY) await h.shot(path.join(GRAY, `scene_${height}.jpg`));
      await sleep(2800);
      if (GRAY) await h.shot(path.join(GRAY, `scene_after_${height}.jpg`));
    }
    await h.size(390, 844);
    for (const where of ["#b-wait", "#board"]) {
      await pick(500);
      await h.tap(where);
      await sleep(700);
      check((await count()) === n, `장면을 넘기는 누름이 수가 됨 (${where})`);
      check((await h.js(`document.querySelectorAll("#scene-lines p").length`)) === 2, `넘긴 뒤 두 문장이 없음 (${where})`);
    }
    await h.tap("#b-wait");
    await sleep(700);
    check((await count()) === n + 1, "장면 뒤에 단추가 안 먹음");
    await h.tap("#b-undo"); await sleep(400);
    await h.tap("#b-undo"); await sleep(400);
    check(!(await h.js(held)), "무르기로 안기 전에 못 감");
    check((await h.js(`document.querySelector("#b-whistle").dataset.mode`)) === "whistle", "무른 뒤 휘파람이 안 돌아옴");
    await pick(500);
    await h.open();
    await h.tapText("#start", "이어서 하기");
    await sleep(400);
    check(await h.js(held), "장면 도중에 껐다 켜면 안은 상태가 아님");
    check(await h.js(`document.querySelector("#scene").hidden`), "껐다 켠 뒤 장면이 다시 나옴");
  }

  // 시험 메뉴: ?dev 없이는 안 보이고, 있으면 방을 고를 수 있고 저장에 섞이지 않는다
  await h.restore(fresh);
  check(!(await h.js(`!!document.querySelector("#dev")`)), "?dev 없이 시험 메뉴가 보임");
  const kept = await h.js(`localStorage.getItem("hushbell")`);
  await h.open("?dev");
  await sleep(300);
  check(await h.js(`document.querySelectorAll("#dev button").length === ${Object.keys(Data.ROOMS).length + 3}`), "시험 메뉴의 단추 수");
  for (const no of Object.keys(Data.ROOMS)) {
    await h.tapText("#dev", no);
    await sleep(200);
    check(!(await h.js(fits)), `?dev ${no}: ${await h.js(fits)}`);
    await h.tap("#dev button:last-child");
    await sleep(1500);
    check(await h.js(`document.querySelectorAll("#board .hint > *").length > 0`), `?dev ${no}: 다음 한 수가 안 보임`);
    if (GRAY && no === "6") await h.shot(path.join(GRAY, "dev.jpg"));
  }
  await h.tap("#dev button:nth-last-child(3)");
  await sleep(300);
  check(!(await h.js(fits)), `?dev 고양이 방: ${await h.js(fits)}`);
  await h.tapText("#dev", "1");
  await h.tap("#dev button:nth-last-child(2)");
  await sleep(300);
  check(await h.js(`!!document.querySelector("#number svg")`), "방울이 켜지지 않음");
  check((await h.js(`localStorage.getItem("hushbell")`)) === kept, "시험 메뉴가 저장을 건드림");

  // 3. 1번 방에서 잡힘, 무르기, 처음부터, 자판, 8초 뒤 숨 쉬는 칸
  await h.restore(roomSave(0));
  await h.tapText("#start", "이어서 하기");
  await sleep(300);
  {
    const look = `[...document.querySelectorAll("#board .piece")].map((p) => p.style.transform).sort().join("|")`;
    const press = async (code, k) => { await h.key(code, k); await sleep(1200); };
    const start = await h.js(look);
    await press("ArrowRight", "ArrowRight");
    const one = await h.js(look);
    await press("Space", " ");
    const two = await h.js(look);
    await press("Space", " ");
    let data = await h.saved();
    const L = Rules.level("1");
    check(Record.replay(L, data.logs[0].acts).caught.length === 1, "잡힘이 세어지지 않음");
    check((await h.js(look)) === two, "잡힌 뒤 한 수 앞으로 돌아가지 않음");
    await h.tap("#b-undo"); await sleep(500);
    check((await h.js(look)) === one, "무르기 뒤의 자리가 다름");
    await h.tap("#b-restart"); await sleep(500);
    check((await h.js(look)) === start, "처음부터 뒤의 자리가 다름");
    await press("KeyZ", "z");
    check((await h.js(look)) === one, "처음부터를 무르지 못함");
    // 길게 누르면 계속 무른다
    const [x, y] = await h.at("#b-undo");
    await h.touch("touchStart", x, y); await sleep(900); await h.touch("touchEnd", x, y); await sleep(300);
    check((await h.js(look)) === start, "길게 눌러 무르기가 안 됨");
    await sleep(8500);
    check((await h.js(`document.querySelectorAll("#board .breathing").length`)) > 0, "첫 방에서 갈 칸이 숨 쉬지 않음");
  }

  await browser.close();
  console.log(problems.length ? `문제 ${problems.length}개\n${problems.join("\n")}` : "문제 0개");
  process.exit(problems.length ? 1 : 0);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(2); });
module.exports = { launch, helpers, sleep, problems, roomSave, fresh };
