// 규칙. 화면을 모른다. 기획서 PLAY-02 '규칙 전부'
// 한 차례: 내가 하나를 한다 → 소리가 퍼진다 → 큰귀가 하나씩 움직인다 → 문이 바뀐다
// 둘 것: ["m", 칸] 걷기, ["w"] 가만히, ["h"] 휘파람, ["s", 칸] 돌
(function (root) {
  "use strict";

  const Data = typeof require === "function" ? require("./data.js") : root.Data;

  // 위, 오른쪽, 아래, 왼쪽. 짧은 길이 여럿이면 이 차례
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  function parse(def, opt = {}) {
    const rows = def.map, H = rows.length, W = rows[0].length;
    const tile = [], enemies = [];
    let S = -1, E = -1, C = -1;
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      const i = y * W + x;
      let t = ch;
      if (ch === "S") { S = i; t = "."; }
      if (ch === "E") { E = i; t = "."; }
      if (ch === "C") { C = i; t = "."; }
      if (ch === "K") { enemies.push({ kind: "K", start: i }); t = "."; }
      tile[i] = t;
    }));
    // 도는귀는 맨 뒤에 움직인다
    for (const r of def.routes || []) {
      const route = r.map(([x, y]) => y * W + x);
      enemies.push({ kind: "R", start: route[0], route });
    }
    const nb = tile.map((_, i) => {
      const x = i % W, y = Math.floor(i / W);
      return DIRS.map(([dx, dy]) => {
        const X = x + dx, Y = y + dy;
        return X < 0 || Y < 0 || X >= W || Y >= H || tile[Y * W + X] === "#" ? -1 : Y * W + X;
      });
    });
    const plates = {}, doors = [];
    tile.forEach((t, i) => {
      if (/[a-c]/.test(t)) (plates[t] || (plates[t] = [])).push(i);
      if (/[A-C]/.test(t)) doors.push(i);
    });
    const bell = !!opt.bell;
    return { W, H, tile, nb, S, E, C, enemies, plates, doors, stones: def.stones || 0, bell, whistle: def.whistle !== false && !bell, memo: new Map() };
  }

  // "cat"은 고양이 방: 방울이 칸(C)에 올라서면 안는다. 안기 전에는 나가는 곳에 못 들어가고,
  // 안은 뒤(s.held)부터 걷기에 방울 소리가 난다
  function level(id) {
    if (id === "cat") return parse({ map: Data.CAT });
    const bell = id.endsWith("b");
    return parse(Data.ROOMS[parseInt(id, 10)], { bell });
  }

  const isDoor = (t) => t >= "A" && t <= "C";

  // 그 칸으로 지나갈 수 있는가. 벽과 닫힌 문은 막고 큰귀는 막지 않는다
  function free(L, open, c) {
    if (c < 0) return false;
    if (isDoor(L.tile[c])) return !!((open >> L.doors.indexOf(c)) & 1);
    return true;
  }

  // 내가 그 칸으로 걸어 들어갈 수 있는가
  const walkable = (L, s, c) => free(L, s.open, c) && !(L.C >= 0 && !s.held && c === L.E);

  // from에서 걸어서 몇 칸인지. 못 가면 -1
  function dist(L, open, from) {
    const k = open * 1000 + from;
    let d = L.memo.get(k);
    if (d) return d;
    d = new Array(L.tile.length).fill(-1);
    d[from] = 0;
    const q = [from];
    for (let i = 0; i < q.length; i++) {
      for (const n of L.nb[q[i]]) {
        if (n >= 0 && d[n] < 0 && free(L, open, n)) { d[n] = d[q[i]] + 1; q.push(n); }
      }
    }
    L.memo.set(k, d);
    return d;
  }

  // from에서 to 쪽으로 가장 짧은 길의 다음 칸
  function nextCell(L, open, from, to) {
    const d = dist(L, open, to);
    if (d[from] < 0) return -1;
    const n = L.nb[from].find((c) => c >= 0 && free(L, open, c) && d[c] === d[from] - 1);
    return n === undefined ? -1 : n;
  }

  // from에서 to까지의 길 (두 끝 포함). 못 가면 빈 목록
  function path(L, open, from, to) {
    if (dist(L, open, to)[from] < 0) return [];
    const out = [from];
    for (let c = from; c !== to;) { c = nextCell(L, open, c, to); if (c < 0) break; out.push(c); }
    return out;
  }

  // 소리가 닿는 칸
  function reach(L, open, from, size) {
    const d = dist(L, open, from);
    const out = [];
    d.forEach((v, i) => { if (v >= 0 && v <= size) out.push(i); });
    return out;
  }

  function doorsOf(L, s) {
    let open = 0;
    L.doors.forEach((d, k) => {
      const plates = L.plates[L.tile[d].toLowerCase()] || [];
      const pressed = plates.length > 0 && plates.every((p) => s.e.some((e) => e.p === p));
      if (pressed || s.p === d || s.e.some((e) => e.p === d)) open |= 1 << k;
    });
    return open;
  }

  // p 내 칸, e 큰귀들(p 칸, t 들은 자리, d 도는 방향, why 들은 소리의 종류), n 남은 돌, open 열린 문
  function start(L) {
    const s = { p: L.S, e: L.enemies.map((e) => ({ p: e.start, t: -1, d: 1, why: "" })), n: L.stones, open: 0 };
    s.open = doorsOf(L, s);
    if (L.C >= 0) s.held = false;
    return s;
  }

  function throwCells(L, s) {
    const out = [];
    for (let k = 0; k < 4; k++) {
      let c = s.p;
      for (let i = 0; i < Data.THROW; i++) {
        c = L.nb[c][k];
        if (c < 0 || !free(L, s.open, c)) break;
        out.push(c);
      }
    }
    return out;
  }

  function actions(L, s) {
    const out = [];
    for (let k = 0; k < 4; k++) {
      const c = L.nb[s.p][k];
      if (c >= 0 && walkable(L, s, c)) out.push(["m", c]);
    }
    out.push(["w"]);
    if (L.whistle && !s.held) out.push(["h"]);
    if (s.n > 0) for (const c of throwCells(L, s)) out.push(["s", c]);
    return out;
  }

  // 이 수가 내는 소리. 없으면 null
  function soundOf(L, s, a) {
    if (a[0] === "h") return { cell: s.p, size: Data.SIZE.whistle, kind: "whistle" };
    if (a[0] === "s") return { cell: a[1], size: Data.SIZE.stone, kind: "stone" };
    if (a[0] === "m") {
      const t = L.tile[a[1]];
      if (t === "~") return { cell: a[1], size: Data.SIZE.gravel, kind: "gravel" };
      if ((L.bell || s.held) && t !== ",") return { cell: a[1], size: Data.SIZE.bell, kind: "bell" };
    }
    return null;
  }

  // 도는귀가 이번에 가려는 칸 (들은 것이 없을 때)
  function patrol(L, open, x, route) {
    const at = route.indexOf(x.p);
    if (at >= 0) {
      if (route[at + x.d] === undefined) x.d = -x.d;
      const to = route[at + x.d];
      return to !== undefined && free(L, open, to) ? to : -1;
    }
    // 길에서 벗어나 있으면 가장 가까운 길의 칸으로. 같으면 길의 앞쪽
    const d = dist(L, open, x.p);
    let best = -1;
    route.forEach((c) => { if (d[c] >= 0 && (best < 0 || d[c] < d[best])) best = c; });
    return best < 0 ? -1 : nextCell(L, open, x.p, best);
  }

  // 한 차례. s는 바꾸지 않는다
  // 돌려주는 것: end가 "win", "caught", null. 이어지면 s가 다음 상태
  function step(L, s, a) {
    const e = s.e.map((x) => ({ ...x }));
    let p = s.p, n = s.n;
    if (a[0] === "m") {
      p = a[1];
      const at = e.findIndex((x) => x.p === p);
      if (at >= 0) return { end: "caught", by: at, p, e, sound: null, cause: { how: "walked" } };
      if (p === L.E) return { end: "win", p, e };
    }
    if (a[0] === "s") n--;

    const sound = soundOf(L, s, a);
    const heard = [];
    if (sound) {
      const d = dist(L, s.open, sound.cell);
      e.forEach((x, i) => {
        if (d[x.p] >= 0 && d[x.p] <= sound.size) { x.t = sound.cell; x.why = sound.kind; heard.push(i); }
      });
    }

    const moves = [], arrived = [], blocked = [];
    for (let i = 0; i < e.length; i++) {
      const x = e[i], route = L.enemies[i].route, from = x.p;
      let to = -1, target = -1;
      if (x.t === x.p) { x.t = -1; arrived.push(i); }
      if (x.t >= 0) {
        target = x.t;
        // 길이 아예 없어졌으면 잊고 쉰다. 들은 자리가 닫힌 문 칸이면 문 앞까지 가서 기다린다 (받은 코드와 같음)
        if (dist(L, s.open, x.t)[x.p] < 0) x.t = -1;
        else to = nextCell(L, s.open, x.p, x.t);
      } else if (route) {
        to = patrol(L, s.open, x, route);
      }
      if (to >= 0) {
        if (e.some((y, j) => j !== i && y.p === to)) blocked.push(i);
        else {
          x.p = to;
          moves.push({ i, from, to });
          if (to === p) {
            const cause = target >= 0
              ? { how: "heard", cell: target, kind: x.why, path: path(L, s.open, from, target) }
              : { how: "patrol", route };
            return { end: "caught", by: i, p, e, sound, heard, moves, cause };
          }
        }
      }
      if (x.t === x.p) { x.t = -1; arrived.push(i); }
    }

    const z = { p, e, n, open: s.open };
    z.open = doorsOf(L, z);
    if (L.C >= 0) z.held = s.held || p === L.C;
    return { end: null, s: z, sound, heard, moves, arrived, blocked };
  }

  // 지금 가만히 있으면 큰귀가 어디로 가는지. 발자국과 내 칸의 떨림에 쓴다
  function preview(L, s) {
    const r = step(L, s, ["w"]);
    return { caught: r.end === "caught", moves: r.moves || [] };
  }

  // 같은 상태인지 가르는 값
  const key = (s) => `${s.p},${s.n},${s.open},${s.e.map((x) => `${x.p}:${x.t}:${x.d}`).join(",")}${s.held ? "+" : ""}`;

  const api = { parse, level, start, actions, step, preview, soundOf, throwCells, reach, dist, path, free, walkable, doorsOf, key };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Rules = api;
})(typeof self === "object" ? self : this);
