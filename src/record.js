// 둔 것의 목록과 되짚기, 저장, 기록. 규칙만 부르고 화면을 모른다.
// 둔 것 하나는 글자 하나: U R D L 걷기, W 가만히, H 휘파람, S<칸> 돌, Z 무르기, X 처음부터
(function (root) {
  "use strict";

  const Rules = typeof require === "function" ? require("./rules.js") : root.Rules;
  const WALK = "URDL";

  function encode(L, s, a) {
    if (a[0] === "m") return WALK[L.nb[s.p].indexOf(a[1])];
    if (a[0] === "w") return "W";
    if (a[0] === "h") return "H";
    return `S${a[1]}`;
  }

  // 지금 둘 수 없는 것이면 null
  function decode(L, s, code) {
    let a = null;
    if (code.length === 1 && WALK.includes(code)) a = ["m", L.nb[s.p][WALK.indexOf(code)]];
    else if (code === "W") a = ["w"];
    else if (code === "H") a = ["h"];
    else if (/^S\d+$/.test(code)) a = ["s", Number(code.slice(1))];
    if (!a) return null;
    return Rules.actions(L, s).some((b) => b[0] === a[0] && b[1] === a[1]) ? a : null;
  }

  // 한 판을 처음 상태에서 연다
  function open(L) {
    return { s: Rules.start(L), depth: 0, stack: [], acts: [], won: false, caught: [], undos: 0, restarts: 0, sounds: 0 };
  }

  // 코드 하나를 둔다. 돌려주는 것은 화면이 보여 줄 거리. 둘 수 없으면 null
  function apply(L, run, code) {
    if (run.won) return null;
    if (code === "Z") {
      if (!run.stack.length) return null;
      const prev = run.stack.pop();
      run.s = prev.s; run.depth = prev.depth; run.undos++; run.acts.push(code);
      return { end: null, undo: true };
    }
    if (code === "X") {
      if (!run.depth) return null;
      run.stack.push({ s: run.s, depth: run.depth });
      run.s = Rules.start(L); run.depth = 0; run.restarts++; run.acts.push(code);
      return { end: null, restart: true };
    }
    const a = decode(L, run.s, code);
    if (!a) return null;
    const r = Rules.step(L, run.s, a);
    run.acts.push(code);
    if (r.sound) run.sounds++;
    if (r.end === "caught") {
      // 한 수 앞으로 돌아간다: 상태는 그대로
      run.caught.push({ turn: run.acts.length, by: r.by, how: r.cause.how, kind: r.cause.kind || "" });
    } else {
      run.stack.push({ s: run.s, depth: run.depth });
      run.depth++;
      if (r.end === "win") run.won = true;
      else run.s = r.s;
    }
    return r;
  }

  // 목록을 처음부터 다시 둔다. 둘 수 없는 것이 나오면 거기서 멈춘다
  function replay(L, acts) {
    const run = open(L);
    for (const code of acts) if (!apply(L, run, code)) break;
    return run;
  }

  // ---- 저장. 판마다 둔 것의 목록만 남기고, 상태는 다시 풀어 얻는다
  const KEY = "hushbell";
  // 3: 고양이 방과 방울 방이 차례에 들어옴 (DEV-005)
  const VERSION = 3;
  const fresh = () => ({ v: VERSION, screen: "start", at: 0, game: 1, logs: [] });
  const newLog = (room, game) => ({ game, room, acts: [], ms: 0, hidden: 0, first: "", firstMs: 0, taps: {}, done: false });

  // 저장이 막혔거나 판 번호가 다르면 처음부터
  function load(storage) {
    try {
      const d = JSON.parse(storage.getItem(KEY));
      return d && d.v === VERSION && Array.isArray(d.logs) ? d : fresh();
    } catch (e) {
      return fresh();
    }
  }

  function save(storage, data) {
    try {
      storage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  }

  const summary = (log) => replay(Rules.level(log.room), log.acts);

  // 이번 판의 셈
  function totals(data) {
    const out = { caught: 0, undos: 0 };
    for (const log of data.logs.filter((l) => l.game === data.game)) {
      const run = summary(log);
      out.caught += run.caught.length;
      out.undos += run.undos;
    }
    return out;
  }

  // ---- 기록 복사에 담는 것: 되짚기 한 줄과 표. 이름과 위치는 없다
  const SOUND = { whistle: "휘파람", stone: "돌", gravel: "자갈", bell: "방울" };
  const HOW = { walked: "걸어 들어감", patrol: "도는 길" };
  const sec = (ms) => Math.round(ms / 1000);
  const roomName = (id) => (id === "cat" ? "고양이 방" : `${parseInt(id, 10)}번${id.endsWith("b") ? " 방울" : ""}`);

  function report(data) {
    const json = JSON.stringify({ game: "hushbell", v: VERSION, rooms: data.logs.map((l) => ({
      game: l.game, room: l.room, acts: l.acts.join(" "), ms: Math.round(l.ms), hidden: Math.round(l.hidden),
      first: l.first, firstMs: Math.round(l.firstMs), done: l.done, taps: l.taps,
    })) });
    const rooms = ["| 판 | 방 | 걸린 초 | 가려진 초 | 잡힌 수 | 잡은 큰귀와 까닭 | 무른 수 | 처음부터 | 힌트 | 헛누른 곳 |", "|---|---|---|---|---|---|---|---|---|---|"];
    const firsts = ["| 사람 | 배울 것 | 처음 만남 | 처음 해냄 | 틀린 수 | 도움 | 다시 혼자 |", "|---|---|---|---|---|---|---|"];
    let game = 0, clock = 0;
    for (const log of data.logs) {
      if (log.game !== game) { game = log.game; clock = 0; }
      const run = summary(log);
      const why = {};
      for (const c of run.caught) {
        const k = `${c.by + 1}번째: ${c.how === "heard" ? SOUND[c.kind] : HOW[c.how]}`;
        why[k] = (why[k] || 0) + 1;
      }
      const list = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(", ");
      rooms.push(`| ${game} | ${roomName(log.room)} | ${sec(log.ms)} | ${sec(log.hidden)} | ${run.caught.length} | ${list(why)} | ${run.undos} | ${run.restarts} | 0 | ${list(log.taps)} |`);
      const met = sec(clock);
      clock += log.ms;
      firsts.push(`| ${game > 1 ? `A ${game}판` : "A"} | ${roomName(log.room)} | ${met} | ${log.done ? sec(clock) : ""} | ${run.caught.length + run.restarts} | 0 |  |`);
    }
    return [json, "", ...rooms, "", ...firsts, ""].join("\n");
  }

  // 아무 일도 없던 누름의 이름. 기록에만 담긴다
  const TAP = {
    wall: "벽", ear: "큰귀", me: "내 칸", exit: "나가는 곳", gravel: "먼 자갈", moss: "먼 이끼", plate: "먼 발판", door: "문", floor: "먼 바닥", outside: "판 바깥",
    swipe: "막힌 쪽으로 밀기", arrow: "막힌 쪽 방향키", stone: "돌을 들고", cat: "방울이", undo: "무르기", restart: "처음부터", number: "방 번호", ring: "고리",
  };

  const api = { encode, decode, open, apply, replay, fresh, newLog, load, save, totals, report, TAP };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Record = api;
})(typeof self === "object" ? self : this);
