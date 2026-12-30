// 그리기와 입력. 규칙은 rules.js, 기록은 record.js에 있다
(function () {
  "use strict";

  const { Data, Rules, Record, Text } = window;
  const { TAP } = Record;
  const T = Data.TIME;
  const NS = "http://www.w3.org/2000/svg";
  const WALK = "URDL";
  const $ = (s) => document.querySelector(s);

  // 시험 메뉴(?dev)에서 한 것은 저장과 기록에 섞지 않는다
  const DEV = /[?&]dev\b/.test(window.location.search);
  let forced = null; // 시험 메뉴에서 고른 판
  let storage = null;
  try { storage = DEV ? null : window.localStorage; } catch (e) { storage = null; }
  let data = Record.load(storage);

  let L = null, run = null, log = null, roomId = "";
  let busy = false, queued = null, aim = false, preview = null, generation = 0, skip = null;
  let scene = false, pressedAt = 0, outside = 0; // 장면 중인가, 굴 밖에서 어디까지 왔나
  let cell = 54, last = performance.now(), idleTimer = 0;
  const view = { me: null, kin: [], layers: {}, doors: [], plates: [], exit: null, sitting: null, rubble: null };
  const current = () => forced || Data.ORDER[data.at];
  const ringing = (s) => L.bell || !!s.held;

  // ---- 작은 도구
  function el(tag, attrs = {}, parent) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (parent) parent.appendChild(node);
    return node;
  }
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  // 누르면 바로 넘어가는 기다림. 눌러서 넘겼으면 true
  const skippable = (ms) => new Promise((done) => {
    const t = setTimeout(() => end(false), ms);
    function end(pressed) { clearTimeout(t); skip = null; done(pressed); }
    skip = () => end(true);
  });
  const X = (c) => (c % L.W) * 100;
  const Y = (c) => Math.floor(c / L.W) * 100;
  const center = (c) => [X(c) + 50, Y(c) + 50];
  const persist = () => { tick(); Record.save(storage, data); };

  // 걸린 시간. 화면이 가려진 시간은 따로 센다
  function tick(hiddenSpan) {
    const now = performance.now();
    if (log && !log.done && data.screen === "room") log[hiddenSpan ? "hidden" : "ms"] += now - last;
    last = now;
  }

  // ---- 그림
  const icons = {
    whistle: '<path d="M6 17a9 9 0 1 0 9-9H4v7h3"/><circle cx="15" cy="17" r="3"/>',
    stone: '<path d="M6 22 4 16l5-8 9-2 6 7-3 9z"/>',
    wait: '<path d="M10 6v16M18 6v16"/>',
    undo: '<path d="M11 7 5 13l6 6"/><path d="M5 13h11a7 7 0 0 1 0 14h-3"/>',
    restart: '<path d="M22 14a8 8 0 1 1-3-6"/><path d="M19 3v6h-6"/>',
    menu: '<path d="M5 8h18M5 14h18M5 20h18"/>',
    hint: '<path d="M10 19c-3-2-4-5-4-7a8 8 0 0 1 16 0c0 2-1 5-4 7v3h-8z"/><path d="M11 26h6"/>',
    bell: '<path d="M7 20h14l-2-3v-5a5 5 0 0 0-10 0v5z"/><path d="M12 23a2 2 0 0 0 4 0"/>',
  };
  const icon = (name, size = 28) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  const catFace = (size = 44) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 44 44" aria-hidden="true"><path d="M8 20 9 6l9 7h8l9-7 1 14c2 10-5 17-14 17S6 30 8 20z" fill="#e8b36a"/><g class="eyes" fill="#2b2520"><circle cx="17" cy="22" r="2.6"/><circle cx="27" cy="22" r="2.6"/></g><circle cx="22" cy="37" r="5" fill="#ffd34d" stroke="#2b2520"/></svg>`;
  const art = {
    start: '<svg width="220" height="140" viewBox="0 0 220 140" aria-hidden="true"><path d="M20 130C20 40 70 12 112 12s90 30 90 118z" fill="#060504" stroke="#5a4e42" stroke-width="4"/><path d="M128 130c0-20 10-32 26-32s26 12 26 32z" fill="#e8b36a"/><path d="M140 108c-16-10-14-34-2-44s10-18 4-22" fill="none" stroke="#e8b36a" stroke-width="10" stroke-linecap="round"/><g fill="#8d7fb3" opacity="0.7"><ellipse cx="62" cy="114" rx="17" ry="13"/><circle cx="44" cy="96" r="6"/><circle cx="57" cy="90" r="6"/><circle cx="72" cy="91" r="6"/><circle cx="83" cy="100" r="6"/></g></svg>',
  };

  function hatch(g, c, kind, color) {
    const x = X(c), y = Y(c);
    if (kind === "a") for (let i = -40; i <= 40; i += 20) el("path", { d: `M${x + 50 + i - 22} ${y + 72}l44-44`, stroke: color, "stroke-width": 7, "clip-path": `url(#clip${c})` }, g);
    else for (const dx of [32, 50, 68]) for (const dy of [32, 50, 68]) el("circle", { cx: x + dx, cy: y + dy, r: 6, fill: color }, g);
  }

  function drawTiles(g) {
    const defs = el("defs", {}, g);
    L.tile.forEach((t, c) => {
      const x = X(c), y = Y(c);
      if (t === "#") {
        el("rect", { x, y, width: 100, height: 100, fill: "#0b0908" }, g);
        el("path", { d: `M${x + 18} ${y + 30}l22-8 14 10M${x + 52} ${y + 74}l20-6 12 8`, stroke: "#221d19", "stroke-width": 4, fill: "none" }, g);
        return;
      }
      el("rect", { x: x + 2, y: y + 2, width: 96, height: 96, rx: 8, fill: t === "," ? "#2f3d2b" : "#3d362f" }, g);
      if (t === "~") {
        [[24, 28, 9], [58, 20, 7], [76, 46, 10], [40, 52, 8], [22, 70, 7], [56, 76, 11], [82, 78, 6]].forEach(([dx, dy, r]) =>
          el("ellipse", { cx: x + dx, cy: y + dy, rx: r, ry: r * 0.75, fill: "#a89c8c" }, g));
      }
      if (t === ",") {
        [[24, 36], [62, 28], [44, 64], [76, 70], [22, 78]].forEach(([dx, dy]) =>
          el("path", { d: `M${x + dx - 10} ${y + dy - 10}l10 14 2-18 4 18 9-13`, stroke: "#7fae66", "stroke-width": 4, fill: "none", "stroke-linecap": "round" }, g));
      }
      if (/[a-c]/.test(t)) {
        const p = el("g", { class: "plate" }, g);
        const top = el("g", { class: "top" }, p);
        el("rect", { class: "rim", x: x + 12, y: y + 12, width: 76, height: 76, rx: 14, fill: "#554a3f", stroke: "#b9a684", "stroke-width": 5 }, top);
        const clip = el("clipPath", { id: `clip${c}` }, defs);
        el("rect", { x: x + 20, y: y + 20, width: 60, height: 60, rx: 8 }, clip);
        hatch(top, c, t, "#d9c59a");
        view.plates.push({ c, node: p });
      }
      if (/[A-C]/.test(t)) {
        const d = el("g", { class: "door" }, g);
        const shut = el("g", { class: "closed" }, d);
        el("rect", { x: x + 4, y: y + 4, width: 92, height: 92, rx: 6, fill: "#7a5f3c", stroke: "#f0d9a8", "stroke-width": 7 }, shut);
        const clip = el("clipPath", { id: `clip${c}` }, defs);
        el("rect", { x: x + 10, y: y + 10, width: 80, height: 80 }, clip);
        hatch(shut, c, t.toLowerCase(), "#f0d9a8");
        el("path", { d: `M${x + 50} ${y + 4}v92`, stroke: "#14110f", "stroke-width": 9 }, shut);
        const opened = el("g", { class: "opened", stroke: "#f0d9a8", "stroke-width": 7, fill: "none" }, d);
        el("path", { d: `M${x + 22} ${y + 8}h-14v84h14M${x + 78} ${y + 8}h14v84h-14` }, opened);
        view.doors.push({ c, node: d });
      }
      if (c === L.E) {
        view.exit = el("g", { class: "exit" }, g);
        el("path", { d: `M${x + 16} ${y + 94}V${y + 46}a34 34 0 0 1 68 0v48z`, fill: "#f6c96a" }, view.exit);
        el("path", { d: `M${x + 30} ${y + 94}V${y + 50}a20 20 0 0 1 40 0v44z`, fill: "#fff1c4" }, view.exit);
      }
      if (c === L.S) el("path", { d: `M${x + 24} ${y + 92}V${y + 52}a26 26 0 0 1 52 0v40`, fill: "none", stroke: "#6d6154", "stroke-width": 6, "stroke-dasharray": "10 10" }, g);
    });
  }

  function drawMe(g) {
    const node = el("g", { class: "piece me" }, g);
    const body = el("g", { class: "body" }, node);
    el("circle", { cx: 50, cy: 50, r: 38, fill: "#fff3cf", opacity: 0.18 }, body);
    el("path", { d: "M26 82c0-30 12-34 24-34s24 4 24 34z", fill: "#fff6dc" }, body);
    el("circle", { cx: 50, cy: 34, r: 18, fill: "#fff6dc", stroke: "#3d362f", "stroke-width": 3 }, body);
    // 안고 있는 방울이. holding일 때만 보인다
    const cat = el("g", { class: "carried" }, body);
    el("path", { d: "M58 66l2-22 10 9h6l9-8 1 20c1 12-6 18-14 18s-15-6-14-17z", fill: "#e8b36a", stroke: "#3d362f", "stroke-width": 3 }, cat);
    const eyes = el("g", { class: "eyes", fill: "#2b2520" }, cat);
    for (const cx of [67, 78]) el("circle", { cx, cy: 64, r: 2.8 }, eyes);
    el("circle", { cx: 72, cy: 84, r: 9, fill: "#ffd34d", stroke: "#3d362f", "stroke-width": 3 }, cat);
    return node;
  }

  function drawKin(g, kind) {
    const node = el("g", { class: "piece kin", "data-ear": "down" }, g);
    const body = el("g", { class: "body" }, node);
    const ear = (parent, cx, cy, rx, ry, turn) => {
      el("ellipse", { cx, cy, rx, ry, transform: `rotate(${turn} ${cx} ${cy})`, fill: "#0b0a12", stroke: "#a996d8", "stroke-width": 4 }, parent);
      el("ellipse", { cx, cy, rx: rx * 0.45, ry: ry * 0.6, transform: `rotate(${turn} ${cx} ${cy})`, fill: "#6f5f99" }, parent);
    };
    const down = el("g", { class: "ears down" }, body);
    ear(down, 17, 46, 23, 10, 22); ear(down, 83, 46, 23, 10, -22);
    for (const cls of ["up", "look"]) {
      const e = el("g", { class: `ears ${cls}` }, body);
      ear(e, 29, 24, 13, 24, -16); ear(e, 71, 24, 13, 24, 16);
    }
    if (kind === "R") {
      // 도는귀: 마르고, 뾰족한 앞과 코가 가는 쪽으로 기운다. 그림은 위를 볼 때의 것
      const lean = el("g", { class: "lean" }, body);
      el("path", { d: "M50 18C58 32 72 50 71 65C70 84 30 84 29 65C28 50 42 32 50 18z", fill: "#0b0a12", stroke: "#a996d8", "stroke-width": 4, "stroke-linejoin": "round" }, lean);
      el("path", { d: "M38 56q12 7 24 0M36 67q14 8 28 0", fill: "none", stroke: "#6f5f99", "stroke-width": 3, "stroke-linecap": "round" }, lean);
      el("ellipse", { cx: 50, cy: 33, rx: 5, ry: 4, fill: "#a996d8" }, lean);
    } else {
      el("ellipse", { cx: 50, cy: 66, rx: 40, ry: 30, fill: "#0b0a12", stroke: "#a996d8", "stroke-width": 4 }, body);
      el("ellipse", { cx: 50, cy: 70, rx: 6, ry: 4, fill: "#a996d8" }, body);
    }
    return node;
  }

  const toward = (from, to) => (Y(to) < Y(from) ? 0 : X(to) > X(from) ? 90 : Y(to) > Y(from) ? 180 : 270);

  function lean(node, deg) {
    const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][deg / 90];
    node.querySelector(".lean").setAttribute("transform", `translate(${dx * 6} ${dy * 6}) rotate(${deg} 50 58)`);
  }

  // 도는 길: 바닥에 옅은 실선, 끝에 마디. 들은 자리의 점선과 다른 모양
  function drawRoutes(g) {
    for (const e of L.enemies) {
      if (!e.route) continue;
      const path = el("g", { class: "route" }, g);
      el("polyline", { points: e.route.map((c) => center(c).join(",")).join(" ") }, path);
      for (const c of [e.route[0], e.route[e.route.length - 1]]) el("circle", { cx: X(c) + 50, cy: Y(c) + 50, r: 14 }, path);
    }
  }

  // 고양이 방: 앉아 있는 방울이와, 안으면 들어온 곳에 쌓이는 돌
  function drawCatRoom(g) {
    view.sitting = el("g", {}, g);
    view.sitting.innerHTML = catFace(72);
    view.sitting.firstChild.setAttribute("x", X(L.C) + 14);
    view.sitting.firstChild.setAttribute("y", Y(L.C) + 14);
    view.rubble = el("g", { class: "rubble" }, g);
    const x = X(L.S), y = Y(L.S);
    [[14, 14, 18], [50, 20, 22], [86, 14, 17], [28, -16, 20], [68, -18, 21], [48, -46, 16]].forEach(([dx, dy, r], i) => {
      const points = [0, 1, 2, 3, 4, 5].map((k) => {
        const a = (k * Math.PI) / 3 + i, far = r * (k % 2 ? 0.8 : 1.1);
        return `${x + dx + far * Math.cos(a)},${y + dy + far * Math.sin(a)}`;
      });
      const stone = el("polygon", { points: points.join(" ") }, view.rubble);
      stone.style.animationDelay = `${T.found + i * ((T.stones - 300) / 5)}ms`;
    });
  }

  // 풀 한 포기: 휜 잎 셋
  function tuft(g, x, y, i) {
    const blade = el("path", { class: "breeze", d: `M${x} ${y}q-2-16-13-24M${x} ${y}q-1-22 4-36M${x} ${y}q3-14 14-22` }, g);
    blade.style.animationDelay = `${-i * 170}ms`;
  }

  // 바깥이 가까워지는 기척: 6번 방울부터 가장자리의 풀, 8번 방울부터 문틈의 달빛
  function drawNearOutside(g, id) {
    if (id === "8b" || id === "7b") {
      const [x, y] = center(L.E);
      el("path", { class: "moonlight", d: `M${x - 16} ${y + 92}L${x - 60} ${y - 90}h120L${x + 16} ${y + 92}z` }, g);
    }
    if (id === "6b" || id === "7b") {
      for (let i = 0; i < L.W * 2; i++) {
        tuft(g, i * 50 + 25, L.H * 100 - 4, i);
      }
    }
  }

  function buildBoard() {
    const board = $("#board");
    board.textContent = "";
    board.setAttribute("viewBox", `0 0 ${L.W * 100} ${L.H * 100}`);
    view.doors = []; view.plates = [];
    drawTiles(el("g", {}, board));
    drawRoutes(el("g", {}, board));
    drawNearOutside(el("g", {}, board), current());
    if (L.C >= 0) drawCatRoom(el("g", {}, board));
    for (const name of ["faint", "lit", "marks", "fx"]) view.layers[name] = el("g", {}, board);
    const pieces = el("g", {}, board);
    view.kin = L.enemies.map((e) => drawKin(pieces, e.kind));
    L.enemies.forEach((e, i) => { if (e.route) lean(view.kin[i], toward(e.route[0], e.route[1])); });
    view.me = drawMe(pieces);
    view.layers.top = el("g", {}, board);
    resize();
  }

  function resize() {
    const width = Math.min(window.innerWidth, 480);
    cell = Math.min(window.innerHeight >= 750 ? 54 : 44, Math.floor((width - 8) / 7));
    if (!L) return;
    $("#board").setAttribute("width", L.W * cell);
    $("#board").setAttribute("height", L.H * cell);
  }

  function place(node, c, ms) {
    node.style.transitionDuration = `${ms}ms`;
    node.style.transform = `translate(${X(c)}px, ${Y(c)}px)`;
  }

  const clear = (...names) => names.forEach((n) => (view.layers[n].textContent = ""));

  // ---- 소리의 모양 네 가지: 휘파람 둥근, 돌 뾰족한, 자갈 잔물결, 방울 작은 동그라미 둘
  function wave(layer, c, kind, moving) {
    const [x, y] = center(c);
    const g = el("g", {}, layer);
    const cls = moving ? "ripple go" : "ripple";
    if (kind === "whistle") for (const r of [46, 70]) el("circle", { class: cls, cx: x, cy: y, r }, g);
    if (kind === "stone") {
      const points = [];
      for (let i = 0; i < 20; i++) {
        const a = (i * Math.PI) / 10, r = i % 2 ? 44 : 74;
        points.push(`${x + r * Math.cos(a)},${y + r * Math.sin(a)}`);
      }
      el("polygon", { class: cls, points: points.join(" ") }, g);
    }
    // 끊어진 잔물결. 돌의 뾰족한 것과 헷갈리지 않게
    if (kind === "gravel") for (const r of [40, 60, 78]) el("circle", { class: cls, cx: x, cy: y, r, "stroke-dasharray": "9 17" }, g);
    if (kind === "bell") for (const dx of [-28, 28]) el("circle", { class: cls, cx: x + dx, cy: y - 22, r: 22 }, g);
    return g;
  }

  function light(cells, layer = "lit", shape = "tile") {
    for (const c of cells) {
      if (shape === "tile") el("rect", { class: layer === "lit" ? "lit" : "faint", x: X(c) + 4, y: Y(c) + 4, width: 92, height: 92, rx: 8 }, view.layers[layer]);
      else el("circle", { class: "faint", cx: X(c) + 18, cy: Y(c) + 18, r: 10 }, view.layers[layer]);
    }
  }

  const line = (layer, cells, cls) => el("polyline", { class: cls, points: cells.map((c) => center(c).join(",")).join(" ") }, view.layers[layer]);

  // 멈춘 상태를 그린다: 말, 문, 발판, 들은 자리, 점선, 발자국, 떨림
  function drawState(s, { ms = T.walk, arrived = [] } = {}) {
    place(view.me, s.p, ms);
    view.me.classList.toggle("holding", ringing(s));
    if (L.C >= 0) {
      view.sitting.style.display = s.held ? "none" : "";
      view.rubble.style.display = s.held ? "" : "none";
      view.exit.classList.toggle("off", !s.held);
    }
    s.e.forEach((e, i) => {
      place(view.kin[i], e.p, ms);
      view.kin[i].setAttribute("data-ear", e.t >= 0 ? "up" : arrived.includes(i) ? "look" : "down");
    });
    for (const d of view.doors) d.node.classList.toggle("open", !!((s.open >> L.doors.indexOf(d.c)) & 1));
    for (const p of view.plates) p.node.classList.toggle("pressed", s.e.some((e) => e.p === p.c));

    clear("faint", "lit", "marks", "fx", "top");
    s.e.forEach((e) => {
      if (e.t < 0) return;
      const [x, y] = center(e.t);
      for (const r of [16, 30]) el("circle", { class: "mark", cx: x, cy: y, r }, view.layers.marks);
      line("marks", Rules.path(L, s.open, e.p, e.t), "trail");
    });

    const next = Rules.preview(L, s);
    for (const m of next.moves) {
      if (L.enemies[m.i].route) lean(view.kin[m.i], toward(m.from, m.to));
      const [x, y] = center(m.to);
      // 발자국 둘. 발바닥 하나에 발가락 셋
      for (const [dx, dy] of [[-18, 30], [18, 12]]) {
        el("ellipse", { class: "step", cx: x + dx, cy: y + dy, rx: 10, ry: 8 }, view.layers.marks);
        for (const [tx, ty] of [[-9, -11], [0, -15], [9, -11]]) el("circle", { class: "step", cx: x + dx + tx, cy: y + dy + ty, r: 4 }, view.layers.marks);
      }
    }
    view.me.classList.toggle("tremble", next.caught);

    let heard = false;
    if (ringing(s)) {
      const cells = new Set();
      for (const a of Rules.actions(L, s)) {
        const snd = a[0] === "m" && Rules.soundOf(L, s, a);
        if (snd) Rules.reach(L, s.open, snd.cell, snd.size).forEach((c) => cells.add(c));
      }
      light(cells, "faint", "dot");
      // 서 있는 곳에서 낼 방울 소리 안에 큰귀가 있으면 방울이 흔들린다. 이끼 위에서는 멈춘다
      if (L.tile[s.p] !== ",") {
        const d = Rules.dist(L, s.open, s.p);
        heard = s.e.some((e) => d[e.p] >= 0 && d[e.p] <= Data.SIZE.bell);
      }
    }
    const bell = $("#number svg");
    if (bell) bell.classList.toggle("shake", heard);

    if (aim) for (const c of Rules.throwCells(L, s)) el("circle", { class: "aim", cx: X(c) + 50, cy: Y(c) + 50, r: 9 }, view.layers.top);
    buttons(s);
  }

  // ---- 위쪽 띠와 단추
  function drawRing(done, fresh, ring = $("#ring")) {
    ring.textContent = "";
    el("ellipse", { cx: 48, cy: 24, rx: 40, ry: 20, fill: "none", stroke: "#4a4037", "stroke-width": 2 }, ring);
    // 첫 점은 굴에 들어선 순간 채운다
    const filled = Math.min(14, 1 + done);
    const oval = [];
    for (let i = 0, length = 0, px = 48, py = 44; i <= 360; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 180;
      const x = 48 + 40 * Math.cos(a), y = 24 + 20 * Math.sin(a);
      length += Math.hypot(x - px, y - py);
      px = x; py = y;
      oval.push([x, y, length]);
    }
    for (let i = 0; i < 14; i++) {
      const [x, y] = oval.find((p) => p[2] >= (oval[360][2] * i) / 14);
      el("circle", { cx: x, cy: y, r: 3.6, fill: i < filled ? "#ffe4a3" : "#14110f", stroke: "#b9a684", "stroke-width": 1.5, class: fresh && i === filled - 1 ? "newdot" : "" }, ring);
    }
  }

  // 고리의 점: 고양이 방은 방으로 세지 않는다 (마지막 방에서 점 하나가 비어 있게)
  const doneRooms = () => data.logs.filter((l) => l.game === data.game && l.done && l.room !== "cat").length;

  function label(button, iconName, text) {
    button.innerHTML = `${icon(iconName)}<span></span>`;
    button.querySelector("span").textContent = text;
  }

  function buttons(s) {
    const whistle = $("#b-whistle"), stone = $("#b-stone");
    const mode = ringing(s) ? "cat" : L.whistle ? "whistle" : "none";
    if (whistle.dataset.mode !== mode) {
      whistle.dataset.mode = mode;
      if (mode === "cat") whistle.innerHTML = catFace();
      if (mode === "whistle") label(whistle, "whistle", Text.whistle);
    }
    whistle.hidden = mode === "none";
    stone.hidden = !(L.stones && s.n > 0);
    if (!stone.hidden) label(stone, "stone", `${Text.stone} ${s.n}`);
    else aim = false;
    stone.classList.toggle("on", aim);
    $("#b-undo").classList.toggle("dim", !run.stack.length);
    $("#b-restart").classList.toggle("dim", !run.depth);
  }

  // 처음 생긴 단추는 한 번 숨 쉰다
  function breatheNew() {
    for (const [id, name] of [["#b-whistle", "whistle"], ["#b-stone", "stone"]]) {
      const b = $(id);
      if (b.hidden || b.dataset.mode === "cat") continue;
      const before = data.logs.some((l) => {
        const def = Data.ROOMS[parseInt(l.room, 10)];
        return l !== log && l.game === data.game && def && (name === "stone" ? def.stones : def.whistle !== false);
      });
      if (before) continue;
      b.classList.remove("breathe");
      void b.offsetWidth;
      b.classList.add("breathe");
    }
  }

  // ---- 화면 바꾸기
  function show(name) {
    for (const s of ["start", "room", "out", "end"]) $(`#${s}`).hidden = s !== name;
    $("#menu").hidden = true;
  }

  function button(parent, text, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.addEventListener("click", onClick);
    parent.appendChild(b);
    return b;
  }

  function paragraphs(parent, lines) {
    for (const line of lines) {
      const p = document.createElement("p");
      for (const sentence of line.match(/[^.]+\./g) || [line]) {
        const span = document.createElement("span");
        span.textContent = sentence.trim();
        p.appendChild(span);
      }
      parent.appendChild(p);
    }
  }

  function startScreen() {
    show("start");
    $("#start-art").innerHTML = art.start;
    $("#start-lines").textContent = "";
    paragraphs($("#start-lines"), Text.start);
    const box = $("#start-buttons");
    box.textContent = "";
    if (data.screen === "start") button(box, Text.enter, () => { data.screen = "room"; data.at = 0; enter(); });
    else {
      button(box, Text.resume, enter);
      button(box, Text.restart, newGame);
    }
  }

  function newGame() {
    generation++;
    busy = false; queued = null; aim = false; log = null; L = null; scene = false;
    data.game += 1;
    data.screen = "start";
    data.at = 0;
    Record.save(storage, data);
    startScreen();
  }

  function enter() {
    if (data.screen === "outside") return outScreen();
    if (data.screen === "end") return endScreen();
    openRoom(true);
  }

  function openRoom(breathe) {
    generation++;
    busy = false; queued = null; aim = false; preview = null; scene = false;
    say(null);
    data.screen = "room";
    roomId = current();
    log = data.logs.find((l) => l.game === data.game && l.room === roomId && !l.done);
    if (!log) { log = Record.newLog(roomId, data.game); data.logs.push(log); }
    L = Rules.level(roomId);
    run = Record.replay(L, log.acts);
    log.acts = run.acts.slice();
    show("room");
    const number = $("#number");
    // 고양이 방은 번호가 없다
    number.textContent = L.C >= 0 ? "" : String(parseInt(roomId, 10));
    if (L.bell) number.insertAdjacentHTML("beforeend", icon("bell", 26));
    drawRing(doneRooms());
    buildBoard();
    drawState(run.s, { ms: 0 });
    catCalls(run.s);
    if (breathe) breatheNew();
    last = performance.now();
    persist();
    idle();
  }

  // ---- 고양이 방: 다가갈수록 방울 물결이 커진다
  function catCalls(s) {
    if (L.C < 0 || s.held) return;
    const g = wave(view.layers.fx, L.C, "bell", true);
    const near = Rules.dist(L, s.open, L.C)[s.p] <= 1;
    if (near) g.querySelectorAll("circle").forEach((n) => n.setAttribute("r", 34));
    g.setAttribute("transform", `translate(0 ${near ? -46 : -36})`);
  }

  function say(lines) {
    const box = $("#scene-lines");
    box.textContent = "";
    $("#scene").hidden = !lines;
    if (lines) paragraphs(box, lines);
  }

  // 안는 장면. 누르면 끝까지 넘어간다. 두 문장은 다음 걸음까지 남는다
  async function foundScene(gen) {
    scene = true;
    queued = null; // 안기 전에 미리 눌러 둔 수는 버림
    const [x, y] = center(L.C);
    el("circle", { class: "lamp", cx: x, cy: y, r: 90 }, view.layers.top);
    el("circle", { class: "bigwave", cx: x, cy: y, r: 60 }, view.layers.top);
    el("circle", { class: "bigwave late", cx: x, cy: y, r: 40 }, view.layers.top);
    view.me.classList.add("blink");
    view.rubble.classList.add("falling");
    say(Text.found);
    let cut = await skippable(T.found);
    if (!cut && gen === generation) cut = await skippable(T.stones);
    if (gen !== generation) return;
    view.rubble.classList.remove("falling");
    say(Text.held);
    if (!cut) await skippable(T.held);
    view.me.classList.remove("blink");
    scene = false;
  }

  // ---- 굴 밖: 한 칸을 더 걷고, 세 문장. 누를 때까지 그대로
  const bellAt = (parent, x, y, r) => {
    for (const dx of [-r, r]) el("circle", { class: "ripple go", cx: x + dx, cy: y, r }, parent);
  };

  function drawMeadow(g) {
    el("rect", { x: -200, y: -200, width: 800, height: 880, fill: "#101a38" }, g);
    [[60, 60], [120, 140], [210, 40], [350, 190], [40, 230], [250, 130]].forEach(([cx, cy]) => el("circle", { cx, cy, r: 2.5, fill: "#cdd8ff" }, g));
    el("circle", { cx: 300, cy: 90, r: 34, fill: "#f2efd8" }, g);
    el("path", { d: "M-200 320Q100 270 250 310T600 290V680H-200z", fill: "#1f3a2c" }, g);
    el("path", { d: "M-40 400C-40 250 30 190 100 190s90 70 90 210z", fill: "#060504", stroke: "#4a4a58", "stroke-width": 8 }, g);
    for (let i = 0; i < 26; i++) {
      tuft(g, -30 + i * 19, 420 + ((i * 37) % 50), i);
    }
  }

  // 무릎에서 잠든 방울이
  function drawSleep(g) {
    el("path", { d: "M222 396c0-40 12-62 28-62s28 22 28 62z", fill: "#fff6dc" }, g);
    el("circle", { cx: 250, cy: 320, r: 18, fill: "#fff6dc", stroke: "#3d362f", "stroke-width": 3 }, g);
    el("ellipse", { cx: 254, cy: 392, rx: 34, ry: 18, fill: "#e8b36a", stroke: "#3d362f", "stroke-width": 3 }, g);
    el("path", { d: "M222 384l2-18 12 8 12-7-1 16c-3 10-21 11-25 1z", fill: "#e8b36a", stroke: "#3d362f", "stroke-width": 3 }, g);
    el("path", { d: "M228 383q3 3 6 0M238 383q3 3 6 0", fill: "none", stroke: "#2b2520", "stroke-width": 2 }, g);
    el("circle", { cx: 238, cy: 396, r: 6, fill: "#ffd34d", stroke: "#2b2520", "stroke-width": 2 }, g);
  }

  function outScreen() {
    generation++;
    busy = false; queued = null; aim = false; scene = false;
    outside = 0;
    show("out");
    const g = $("#meadow");
    g.textContent = "";
    $("#out-lines").textContent = "";
    drawMeadow(g);
    el("rect", { id: "next-cell", class: "breathing", x: 204, y: 304, width: 92, height: 92, rx: 8 }, g);
    const me = drawMe(el("g", { id: "walker" }, g));
    me.classList.add("holding");
    me.style.transform = "translate(100px, 300px)";
  }

  async function walkOut() {
    if (outside !== 0) return;
    outside = 1;
    const gen = generation;
    const g = $("#meadow"), me = $("#walker .piece");
    $("#next-cell").remove();
    me.style.transitionDuration = "300ms";
    me.style.transform = "translate(200px, 300px)";
    await wait(300);
    if (gen !== generation) return;
    // 방울이 크게 울리고, 아무것도 오지 않는다
    bellAt(g, 250, 330, 30);
    el("circle", { class: "bigwave", cx: 250, cy: 350, r: 60 }, g);
    let cut = await skippable(T.after);
    for (let i = 0; i < Text.end.length; i++) {
      if (gen !== generation) return;
      paragraphs($("#out-lines"), [Text.end[i]]);
      if (i === 1) { $("#walker").textContent = ""; drawSleep($("#walker")); }
      if (i === 2) bellAt(g, 254, 370, 14);
      if (!cut && i < Text.end.length - 1) cut = await skippable(T.sentence);
    }
    outside = 2;
  }

  function leaveOutside() {
    data.screen = "end";
    Record.save(storage, data);
    endScreen();
  }

  function bindOutside() {
    const box = $("#out");
    let down = null;
    box.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
    box.addEventListener("pointerup", (e) => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      down = null;
      if (outside === 2) return leaveOutside();
      const next = $("#next-cell");
      if (outside === 0 && next && ((dx >= Data.SWIPE && dx > Math.abs(dy)) || inside(next, e))) walkOut();
    });
    window.addEventListener("keydown", (e) => {
      if ($("#out").hidden || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (outside === 0 && e.code === "ArrowRight") walkOut();
      else if (outside === 1 && skip) skip();
      else if (outside === 2 && (e.code === "Space" || e.code === "Enter")) leaveOutside();
      else return;
      e.preventDefault();
    });
  }

  function copyBlock(box) {
    const done = document.createElement("p");
    done.className = "done";
    const b = button(box, Text.copy, async () => {
      persist();
      const text = Record.report(data);
      if (await copy(text)) done.textContent = Text.copied;
      else {
        // 복사가 막힌 곳: 글을 골라 둔 상자를 보여 줌
        let area = box.querySelector("textarea");
        if (!area) { area = document.createElement("textarea"); area.readOnly = true; box.appendChild(area); }
        area.value = text;
        area.select();
      }
    });
    const note = document.createElement("p");
    note.className = "note";
    note.textContent = Text.copyNote;
    box.append(note, done);
    return b;
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      area.remove();
      return ok;
    }
  }

  function endScreen() {
    generation++;
    show("end");
    drawRing(doneRooms(), false, $("#end-ring"));
    $("#end-art").innerHTML = catFace(96);
    const counts = Record.totals(data);
    const box = $("#end-counts");
    box.textContent = "";
    paragraphs(box, [Text.caughtCount.replace("{n}", counts.caught), Text.undoCount.replace("{n}", counts.undos)]);
    const buttonsBox = $("#end-buttons");
    buttonsBox.textContent = "";
    copyBlock(buttonsBox);
    button(buttonsBox, Text.restart, newGame);
  }

  function openMenu() {
    if (busy) return;
    stopPreview();
    persist();
    const box = $("#menu-buttons");
    box.textContent = "";
    button(box, Text.menuBack, () => { $("#menu").hidden = true; });
    button(box, Text.restart, newGame);
    copyBlock(box);
    $("#menu").hidden = false;
  }

  // ---- 한 수
  // speed: 눌러 둔 채라 미리 받아 둔 수는 1.5배 빠르게
  async function act(code, speed = 1) {
    if (data.screen !== "room" || !$("#menu").hidden) return;
    idle();
    // 장면 중의 누름은 넘기기만 한다
    if (scene) { if (skip) skip(); return; }
    if (busy) { queued = code; if (skip) skip(); return; }
    busy = true;
    const gen = generation;
    await turn(code, speed);
    if (gen !== generation) return;
    busy = false;
    const next = queued;
    queued = null;
    if (next) act(next, T.hold);
  }

  async function turn(code, speed) {
    const before = run.s, gen = generation;
    const r = Record.apply(L, run, code);
    if (!r) return;
    aim = false;
    preview = null;
    say(null);
    if (!log.first) { tick(); log.first = code; log.firstMs = log.ms; }
    log.acts = run.acts.slice();
    if (r.end === "win") finishRoom();
    persist();

    if (r.undo || r.restart) {
      drawState(run.s, { ms: T.walk });
      catCalls(run.s);
      await wait(T.walk);
      return;
    }

    // 걷기 → 소리 → 큰귀 → 문
    clear("faint", "lit", "marks", "fx", "top");
    view.me.classList.remove("tremble");
    const me = r.end === "win" || r.end === "caught" ? r.p : r.s.p;
    if (me !== before.p) {
      place(view.me, me, T.walk / speed);
      el("rect", { class: "press", x: X(me) + 2, y: Y(me) + 2, width: 96, height: 96, rx: 8 }, view.layers.fx);
      await wait(T.walk / speed);
      // 나는 가벼워서 발판이 눌리다 도로 올라온다
      for (const p of view.plates) {
        if (p.c !== me || before.e.some((e) => e.p === me)) continue;
        p.node.classList.remove("dip");
        void p.node.getBoundingClientRect();
        p.node.classList.add("dip");
      }
    }
    if (gen !== generation) return;
    if (r.end === "win") return leaveRoom(gen);
    if (r.sound) {
      light(Rules.reach(L, before.open, r.sound.cell, r.sound.size));
      wave(view.layers.fx, r.sound.cell, r.sound.kind, true);
      for (const i of r.heard) view.kin[i].setAttribute("data-ear", "up");
      await wait(T.wave / speed);
    }
    if (gen !== generation) return;
    if (r.moves && r.moves.length) {
      // 움직이기 전에 가는 쪽으로 기운다
      for (const m of r.moves) view.kin[m.i].firstChild.style.transform = `translate(${Math.sign(X(m.to) - X(m.from)) * 8}px, ${Math.sign(Y(m.to) - Y(m.from)) * 8}px)`;
      await wait(T.lean / speed);
      if (gen !== generation) return;
      for (const m of r.moves) {
        view.kin[m.i].firstChild.style.transform = "";
        place(view.kin[m.i], m.to, T.ears / speed);
        el("rect", { class: "press", x: X(m.to) + 2, y: Y(m.to) + 2, width: 96, height: 96, rx: 8 }, view.layers.fx);
      }
      await wait(T.ears / speed);
    }
    // 다른 큰귀에 막히면 제자리걸음
    for (const i of r.blocked || []) {
      view.kin[i].classList.remove("stomp");
      void view.kin[i].getBoundingClientRect();
      view.kin[i].classList.add("stomp");
    }
    if (gen !== generation) return;
    if (r.end === "caught") return caught(before, r, gen);

    const sound = r.sound;
    drawState(r.s, { ms: T.ears / speed, arrived: r.arrived });
    // 물결과 닿은 칸은 잠깐 남는다
    if (sound) {
      light(Rules.reach(L, before.open, sound.cell, sound.size));
      const g = wave(view.layers.fx, sound.cell, sound.kind, true);
      setTimeout(() => { if (gen === generation && g.parentNode && run.s === r.s && !preview) { clear("lit"); g.remove(); } }, T.waveStay);
    }
    if (L.C >= 0 && gen === generation) {
      if (!before.held && r.s.held) await foundScene(gen);
      else catCalls(r.s);
    }
    await wait(T.door / speed);
  }

  // 잡힘: 멈춤 → 까닭이 된 소리의 물결과 온 길 → 한 수 앞으로
  async function caught(before, r, gen) {
    clear("lit", "fx");
    const kin = view.kin[r.by];
    kin.parentNode.appendChild(kin);
    kin.classList.add("flash");
    const cause = r.cause;
    if (cause.how === "heard") {
      light(Rules.reach(L, before.open, cause.cell, Data.SIZE[cause.kind]));
      wave(view.layers.fx, cause.cell, cause.kind, true);
      wave(view.layers.fx, cause.cell, cause.kind, false);
      line("fx", cause.path, "came");
    }
    if (cause.how === "patrol") line("fx", cause.route, "came");
    await skippable(T.caught);
    kin.classList.remove("flash");
    view.me.parentNode.appendChild(view.me);
    if (gen !== generation) return;
    drawState(before, { ms: T.walk });
    if (cause.how === "heard") {
      const g = wave(view.layers.fx, cause.cell, cause.kind, false);
      setTimeout(() => g.remove(), T.waveStay);
    }
    await wait(T.walk);
  }

  // 방을 나간 셈은 보여 주기 전에 저장한다
  function finishRoom() {
    tick();
    log.done = true;
    const at = data.at;
    if (forced) return;
    if (at + 1 >= Data.ORDER.length) data.screen = "outside";
    else data.at = at + 1;
  }

  // 방을 나갈 때 지나가듯 보이는 방울이의 자취. 조작을 막지 않는다
  const clues = {
    // 멀리서 들리는 방울
    3: () => wave(view.layers.top, L.W - 1, "bell", true),
    // 바닥의 털
    5: () => {
      const [c] = trail(1);
      const g = el("g", { class: "clue hair" }, view.layers.top);
      for (const [dx, dy, turn] of [[30, 34, -20], [62, 26, 35], [46, 58, 8], [72, 66, -40], [28, 74, 55], [56, 80, -8]])
        el("path", { d: "M-16 7Q-2-12 18-8", transform: `translate(${X(c) + dx} ${Y(c) + dy}) rotate(${turn})` }, g);
    },
    // 셋으로 겹쳐 오는 방울 소리
    7: () => [0, 180, 360].forEach((delay) =>
      wave(view.layers.top, L.W - 1, "bell", true).querySelectorAll(".ripple").forEach((n) => (n.style.animationDelay = `${delay}ms`))),
    // 고양이 발자국. 발가락이 넷이라 큰귀의 것과 다르다
    8: () => {
      const cells = trail(4);
      cells.forEach((c, i) => {
        const g = el("g", { class: "clue paw", transform: `translate(${X(c) + 50} ${Y(c) + 50}) rotate(${toward(c, i ? cells[i - 1] : L.E)})` }, view.layers.top);
        for (const [dx, dy] of [[-16, 18], [16, -18]]) {
          el("ellipse", { cx: dx, cy: dy + 5, rx: 9, ry: 7 }, g);
          for (const [tx, ty] of [[-11, -5], [-4, -10], [4, -10], [11, -5]]) el("circle", { cx: dx + tx, cy: dy + ty, r: 3.5 }, g);
        }
      });
    },
  };

  // 나가는 곳에서 한 칸씩 멀어지는 칸들 (문은 모두 열린 것으로 봄)
  function trail(length) {
    const d = Rules.dist(L, (1 << L.doors.length) - 1, L.E);
    const out = [];
    for (let c = L.E, n = 1; n <= length; n++) {
      c = L.nb[c].find((x) => x >= 0 && d[x] === n);
      if (c === undefined) break;
      out.push(c);
    }
    return out;
  }

  async function leaveRoom(gen) {
    const from = roomId;
    const [x, y] = center(L.E);
    el("circle", { class: "glow", cx: x, cy: y, r: 60 }, view.layers.top);
    const clue = clues[from];
    if (clue) clue();
    await wait(clue ? T.clear + T.clue : T.clear);
    if (gen !== generation) return;
    drawRing(doneRooms(), from !== "cat");
    await wait(T.dot);
    if (gen !== generation) return;
    if (data.screen === "outside") return outScreen();
    // 다음 방이 먼저 어둡게 보인다
    $("#board").classList.add("peek");
    L = Rules.level(current());
    run = Record.open(L);
    buildBoard();
    drawState(run.s, { ms: 0 });
    await wait(T.peek);
    if (gen !== generation) return;
    $("#board").classList.remove("peek");
    openRoom(true);
  }

  // ---- 미리 보기: 소리가 닿을 칸과 들을 큰귀
  function startPreview(a) {
    stopPreview();
    if (busy) return;
    const snd = Rules.soundOf(L, run.s, a);
    const cells = Rules.reach(L, run.s.open, snd.cell, snd.size);
    preview = a;
    light(cells);
    wave(view.layers.lit, snd.cell, snd.kind, false);
    run.s.e.forEach((e, i) => { if (cells.includes(e.p)) view.kin[i].setAttribute("data-ear", "up"); });
  }

  function stopPreview() {
    if (!preview || !run) return;
    preview = null;
    clear("lit");
    run.s.e.forEach((e, i) => view.kin[i].setAttribute("data-ear", e.t >= 0 ? "up" : "down"));
  }

  // ---- 헛누름
  function noop(what) {
    if (!log || log.done) return;
    log.taps[what] = (log.taps[what] || 0) + 1;
    persist();
  }

  function cellAt(event) {
    const box = $("#board").getBoundingClientRect();
    const x = Math.floor((event.clientX - box.left) / cell), y = Math.floor((event.clientY - box.top) / cell);
    return x < 0 || y < 0 || x >= L.W || y >= L.H ? -1 : y * L.W + x;
  }

  function nameOf(c) {
    if (c < 0) return TAP.outside;
    if (run.s.e.some((e) => e.p === c)) return TAP.ear;
    if (c === run.s.p) return TAP.me;
    if (c === L.C && !run.s.held) return TAP.cat;
    if (c === L.E) return TAP.exit;
    const t = L.tile[c];
    return { "#": TAP.wall, "~": TAP.gravel, ",": TAP.moss }[t] || (/[a-c]/.test(t) ? TAP.plate : /[A-C]/.test(t) ? TAP.door : TAP.floor);
  }

  function walk(dir, what) {
    const c = L.nb[run.s.p][dir];
    if (c >= 0 && Rules.walkable(L, run.s, c)) act(WALK[dir]);
    else noop(what);
  }

  function tap(c) {
    const dir = L.nb[run.s.p].indexOf(c);
    if (c >= 0 && dir >= 0) walk(dir, nameOf(c));
    else noop(nameOf(c));
  }

  const inside = (node, e) => {
    const r = node.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  };

  const throwable = (c) => c >= 0 && Rules.throwCells(L, run.s).includes(c);

  function bindBoard() {
    const play = $("#play");
    let down = null;
    play.addEventListener("pointerdown", (e) => {
      down = { x: e.clientX, y: e.clientY };
      play.setPointerCapture(e.pointerId);
      idle();
      if (aim && throwable(cellAt(e))) startPreview(["s", cellAt(e)]);
    });
    play.addEventListener("pointermove", (e) => {
      if (!aim) return;
      // 마우스는 올려 두기만 해도 미리 보여 준다
      if (!down && e.pointerType !== "mouse") return;
      const c = cellAt(e);
      if (!throwable(c)) stopPreview();
      else if (!preview || preview[1] !== c) startPreview(["s", c]);
    });
    play.addEventListener("pointerup", (e) => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      down = null;
      if (aim) {
        const c = cellAt(e);
        stopPreview();
        // 밖으로 끌면 그만둠
        if (throwable(c)) act(`S${c}`);
        else noop(`${TAP.stone} ${nameOf(c)}`);
        return;
      }
      if (Math.max(Math.abs(dx), Math.abs(dy)) >= Data.SWIPE) {
        walk(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0, TAP.swipe);
      } else tap(cellAt(e));
    });
    play.addEventListener("pointercancel", () => { down = null; stopPreview(); });
  }

  function bindButtons() {
    const whistle = $("#b-whistle");
    let holding = false;
    whistle.addEventListener("pointerdown", (e) => {
      idle();
      if (whistle.dataset.mode === "cat") {
        whistle.classList.remove("blink");
        void whistle.offsetWidth;
        whistle.classList.add("blink");
        noop(TAP.cat);
        return;
      }
      holding = true;
      whistle.setPointerCapture(e.pointerId);
      startPreview(["h"]);
    });
    whistle.addEventListener("pointermove", (e) => {
      if (!holding) return;
      if (!inside(whistle, e)) stopPreview();
      else if (!preview) startPreview(["h"]);
    });
    whistle.addEventListener("pointerup", (e) => {
      if (!holding) return;
      holding = false;
      stopPreview();
      if (inside(whistle, e)) act("H");
    });
    whistle.addEventListener("pointercancel", () => { holding = false; stopPreview(); });

    $("#b-stone").addEventListener("click", () => {
      if (busy) return;
      aim = !aim;
      stopPreview();
      drawState(run.s);
    });
    $("#b-wait").addEventListener("click", () => act("W"));
    $("#b-restart").addEventListener("click", () => (run.depth ? act("X") : noop(TAP.restart)));

    // 길게 누르면 하나씩 계속 무른다
    const undo = $("#b-undo");
    let timer = 0;
    const release = () => { clearTimeout(timer); clearInterval(timer); undo.classList.remove("held"); };
    undo.addEventListener("pointerdown", (e) => {
      release();
      undo.setPointerCapture(e.pointerId);
      undo.classList.add("held");
      if (!run.stack.length) return noop(TAP.undo);
      act("Z");
      timer = setTimeout(() => { timer = setInterval(() => { if (!busy) act("Z"); }, 100); }, 450);
    });
    undo.addEventListener("pointerup", release);
    undo.addEventListener("pointercancel", release);

    $("#menu-button").addEventListener("click", openMenu);
    $("#number").addEventListener("click", () => noop(TAP.number));
    $("#ring").addEventListener("click", () => noop(TAP.ring));
  }

  function bindKeys() {
    const arrows = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
    window.addEventListener("keydown", (e) => {
      if (data.screen !== "room" || $("#room").hidden || !$("#menu").hidden) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (skip) skip();
      if (e.code in arrows) walk(arrows[e.code], TAP.arrow);
      else if (e.code === "Space") act("W");
      else if (e.code === "KeyZ") act("Z");
      else if (e.code === "KeyR" && !e.repeat) act("X");
      else if (e.code === "KeyW" && L.whistle && !run.s.held && !e.repeat) startPreview(["h"]);
      else if (e.code === "Escape") { aim = false; stopPreview(); drawState(run.s); }
      else return;
      e.preventDefault();
    });
    window.addEventListener("keyup", (e) => {
      if (e.code === "KeyW" && preview && preview[0] === "h") { stopPreview(); act("H"); }
    });
  }

  // 첫 방에서 가만히 있으면 갈 수 있는 칸이 옅게 숨 쉰다
  function idle() {
    clearTimeout(idleTimer);
    if (view.layers.top) view.layers.top.querySelectorAll(".breathing").forEach((n) => n.remove());
    if (roomId !== "1" || data.screen !== "room") return;
    idleTimer = setTimeout(() => {
      if (busy || data.screen !== "room" || roomId !== "1") return;
      for (const a of Rules.actions(L, run.s)) {
        if (a[0] === "m") el("rect", { class: "breathing", x: X(a[1]) + 4, y: Y(a[1]) + 4, width: 92, height: 92, rx: 8 }, view.layers.top);
      }
    }, T.idleHint);
  }

  // ---- 시험 메뉴: 주소에 ?dev. 글 없이 번호와 그림만
  function devMenu() {
    const solver = document.createElement("script");
    solver.src = "src/solve.js";
    document.head.appendChild(solver);
    const bar = document.createElement("div");
    bar.id = "dev";
    $("#app").appendChild(bar);
    let bell = false, no = 1;
    const go = (id = `${no}${bell ? "b" : ""}`) => { forced = id; log = null; data.logs = []; openRoom(false); };
    for (const n of Object.keys(Data.ROOMS)) button(bar, n, () => { no = n; go(); });
    button(bar, "", () => go("cat")).innerHTML = catFace(22);
    const toggle = button(bar, "", () => { bell = !bell; toggle.classList.toggle("on", bell); go(); });
    toggle.innerHTML = icon("bell", 20);
    button(bar, "", devHint).innerHTML = icon("hint", 20);
  }

  // 지금 상태에서 가장 짧은 길의 다음 한 수를 그림으로
  function devHint() {
    if (busy || data.screen !== "room" || !window.Solve) return;
    const best = window.Solve.explore(L, { from: run.s }).path;
    clear("top");
    if (!best) return;
    const [kind, c] = best[0];
    const g = el("g", { class: "hint" }, view.layers.top);
    const [px, py] = center(run.s.p);
    if (kind === "w") for (const dx of [-14, 14]) el("path", { d: `M${px + dx} ${py - 24}v48` }, g);
    if (kind === "h") for (const r of [46, 62]) el("circle", { cx: px, cy: py, r }, g);
    if (kind === "m" || kind === "s") {
      const [x, y] = center(c);
      el("path", { d: `M${px} ${py}L${x} ${y}` }, g);
      if (kind === "m") el("path", { d: "M-20 16L0-6l20 22", transform: `translate(${x} ${y}) rotate(${toward(run.s.p, c)})` }, g);
      else el("path", { d: "M-22 18-28-4-10-22 18-24 30 0 16 20z", transform: `translate(${x} ${y})` }, g);
    }
  }

  // ---- 켜기
  label($("#b-wait"), "wait", Text.wait);
  label($("#b-undo"), "undo", Text.undo);
  label($("#b-restart"), "restart", Text.restart);
  $("#menu-button").innerHTML = icon("menu");
  bindBoard();
  bindButtons();
  bindKeys();
  bindOutside();
  // 잡힘과 장면을 보여 주는 동안의 누름은 넘기기만 한다. 뒤따르는 click도 먹는다
  window.addEventListener("pointerdown", (e) => { if (skip) { skip(); pressedAt = performance.now(); e.stopPropagation(); } }, true);
  window.addEventListener("click", (e) => { if (performance.now() - pressedAt < 500) { pressedAt = 0; e.stopPropagation(); } }, true);
  window.addEventListener("resize", resize);
  window.addEventListener("contextmenu", (e) => e.preventDefault());
  document.addEventListener("visibilitychange", () => {
    tick(!document.hidden);
    Record.save(storage, data);
  });
  window.addEventListener("pagehide", () => persist());

  if (data.screen === "end") endScreen();
  else startScreen();
  if (DEV) devMenu();
})();
