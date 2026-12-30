// 푸는 코드. 우리 규칙(rules.js)으로 갈 수 있는 상태를 모두 펼친다. 화면을 모른다
(function (root) {
  "use strict";

  const Data = typeof require === "function" ? require("./data.js") : root.Data;
  const Rules = typeof require === "function" ? require("./rules.js") : root.Rules;

  const CAP = 600000;
  const LUCK_GAMES = 2000;

  // 가장 짧은 답, 상태 수, 막다른 비율. ban(a, L)이 참인 수는 두지 않는다
  function explore(L, { ban, cap = CAP, from } = {}) {
    const s0 = from || Rules.start(L);
    const id = new Map([[Rules.key(s0), 0]]);
    const states = [s0], depth = [0], parent = [-1], act = [null], prev = [[]], wins = [];
    let min = -1;
    for (let i = 0; i < states.length; i++) {
      if (states.length > cap) return { over: true };
      for (const a of Rules.actions(L, states[i])) {
        if (ban && ban(a, L)) continue;
        const r = Rules.step(L, states[i], a);
        if (r.end === "caught") continue;
        if (r.end === "win") {
          wins.push([i, a]);
          if (min < 0) min = depth[i] + 1;
          continue;
        }
        const k = Rules.key(r.s);
        let j = id.get(k);
        if (j === undefined) {
          j = states.length;
          id.set(k, j);
          states.push(r.s); depth.push(depth[i] + 1); parent.push(i); act.push(a); prev.push([]);
        }
        prev[j].push(i);
      }
    }
    if (min < 0) return { min: -1, states: states.length };

    // 나가는 곳에서 거꾸로 닿지 않는 상태가 막다른 상태
    const alive = new Array(states.length).fill(false);
    const queue = [...new Set(wins.map((w) => w[0]))];
    queue.forEach((i) => (alive[i] = true));
    for (let h = 0; h < queue.length; h++) {
      for (const j of prev[queue[h]]) if (!alive[j]) { alive[j] = true; queue.push(j); }
    }
    const dead = alive.filter((v) => !v).length / states.length;

    const first = wins.find((w) => depth[w[0]] + 1 === min);
    const path = [first[1]];
    for (let i = first[0]; i > 0; i = parent[i]) path.unshift(act[i]);
    return { min, states: states.length, dead, path };
  }

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 아무렇게나 두는 사람. 잡히면 한 수 물러 다시. 최소 수의 5배 안에 끝난 비율(%)
  function luck(L, min, games = LUCK_GAMES) {
    let won = 0;
    for (let g = 0; g < games; g++) {
      const r = rng(g * 7 + 1);
      let s = Rules.start(L);
      for (let i = 0; i < min * 5; i++) {
        const list = Rules.actions(L, s);
        const out = Rules.step(L, s, list[Math.floor(r() * list.length)]);
        if (out.end === "win") { won++; break; }
        if (out.end) continue;
        s = out.s;
      }
    }
    return (won / games) * 100;
  }

  // 그것을 못 쓰게 하는 법
  const kill = (L, change) => ({ ...L, memo: new Map(), ...change });
  const shut = (L, letter) => kill(L, { plates: { ...L.plates, [letter]: [-9] } });
  const WITHOUT = {
    휘파람: (L) => ({ L, ban: (a) => a[0] === "h" }),
    돌: (L) => ({ L, ban: (a) => a[0] === "s" }),
    // 1번 방의 돌아가는 길(맨 아랫줄)
    돌아가기: (L) => ({ L, ban: (a) => a[0] === "m" && Math.floor(a[1] / L.W) === 5 }),
    방울: (L) => ({ L: kill(L, { bell: false }) }),
    이끼: (L) => ({ L: kill(L, { tile: L.tile.map((t) => (t === "," ? "." : t)) }) }),
    "문 A": (L) => ({ L: shut(L, "a") }),
    "문 B": (L) => ({ L: shut(L, "b") }),
  };

  // 이 판에서 꼭 써야 할 것
  function needs(id) {
    const room = Data.ROOMS[parseInt(id, 10)], map = room.map.join(""), bell = id.endsWith("b");
    const out = [];
    if (bell) out.push("방울");
    else if (room.no > 1) out.push("휘파람");
    if (room.stones) out.push("돌");
    if (map.includes("A")) out.push("문 A");
    if (map.includes("B")) out.push("문 B");
    if (room.no === 1) out.push("돌아가기");
    if (bell && map.includes(",")) out.push("이끼");
    return out;
  }

  // 판 하나를 잰다
  function measure(id) {
    const L = Rules.level(id);
    const a = explore(L);
    if (a.min < 0) return { id, min: null };
    const must = needs(id);
    const without = must.map((m) => {
      const w = WITHOUT[m](L);
      const r = explore(w.L, { ban: w.ban });
      return r.min < 0 ? "없음" : r.min;
    });
    const count = (...kinds) => a.path.filter((x) => kinds.includes(x[0])).length;
    return {
      id, min: a.min, odd: count("h", "s"), wait: count("w"), dead: Math.round(a.dead * 100),
      must, without, luck: Number(luck(L, a.min).toFixed(1)), states: a.states,
    };
  }

  const api = { explore, luck, needs, measure };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Solve = api;
})(typeof self === "object" ? self : this);
