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

  const api = { encode, decode, open, apply, replay };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Record = api;
})(typeof self === "object" ? self : this);
