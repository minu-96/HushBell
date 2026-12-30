// 쉿, 방울아: 규칙, 방, 푸는 코드. 만드는 쪽의 규칙과 견주는 데 쓴다. 화면을 모른다.
//   node bellsim.js                 docs/balance/풀이.md에 넣을 표를 낸다
//   node bellsim.js 7 방울           7번 방(방울을 달고)의 가장 짧은 답을 한 수씩 그린다
//   node bellsim.js --판 200         견줄 판을 낸다: 방마다 아무렇게나 둔 것과 그 결과를 한 줄에 하나씩 JSON으로
"use strict";

// ---- 방. # 벽, . 바닥, ~ 자갈, "," 이끼, a b 발판, A B 문, S 들어온 곳, E 나가는 곳, K 큰귀, C 고양이
// routes: 도는귀가 오가는 칸 [가로, 세로]. 첫 칸에서 시작해 뒤 칸 쪽으로 돈다. bell: 방울을 달고 다시 지나는 방
const ROOMS = [
  { no: 1, idea: "자갈을 밟으면 온다", whistle: false, map: ["#######", "#S~..E#", "#.#.#.#", "#.#K#.#", "#.###.#", "#.....#", "#######"] },
  { no: 2, idea: "불러 놓고 돌아서 지나간다", map: ["#######", "##.S.##", "##.#.##", "##...##", "###K###", "###.E##", "#######"] },
  { no: 3, idea: "발판에 세우면 문이 열린다", bell: "방울이 휘파람을 대신한다", map: ["#######", "##.S.##", "#.a####", "#K.A.##", "##.#.##", "####.##", "#E...##", "#######"] },
  { no: 4, idea: "내가 없는 곳에 소리를 낸다", stones: 1, map: ["#######", "###S.##", "####K##", "#a...##", "##...##", "####A##", "###E.##", "#######"] },
  { no: 5, idea: "도는귀를 길에서 벗어나게 한다", bell: "이끼 위에서 따돌린다", map: ["#######", "###..S#", "#,..###", "#..####", "##~####", "##...##", "#E.####", "#######"], routes: [[[2, 5], [3, 5], [4, 5]]] },
  { no: 6, idea: "둘을 차례로 쓴다", bell: "", map: ["#######", "#...#S#", "#..B.b#", "#Ka#K.#", "#.#####", "#.A.###", "#.#.E##", "#######"] },
  { no: 7, idea: "열린 문으로는 소리도 지나간다", stones: 1, bell: "쫓아오는 발이 문을 여는 때에 던진다", map: ["#######", "#.##,S#", "#..a,##", "#.##A##", "####K##", "###..##", "###.###", "###..E#", "#######"], routes: [[[1, 1], [1, 2], [1, 3]]] },
  { no: 8, idea: "둘을 함께 세운다", stones: 1, bell: "달고 가기 전에 하나를 떼어 놓는다", map: ["#######", "#S.K###", "#.#.###", "#.K.a##", "#a#.,,#", "#####A#", "#E....#", "#######"] },
];
// 9번 고양이 방에는 큰귀가 없다. 규칙이 아니라 화면이 다룬다
const CAT = ["#######", "###S###", "#..,..#", "#.,C,.#", "#..,..#", "###E###", "#######"];
const ORDER = ["1", "2", "3", "4", "5", "6", "7", "8", "고양이", "3 방울", "5 방울", "6 방울", "8 방울", "7 방울"];

// ---- 규칙
const SIZE = { whistle: 5, stone: 5, gravel: 3, bell: 2 }, THROW = 5;
const DIRS=[["위",0,-1],["오른쪽",1,0],["아래",0,1],["왼쪽",-1,0]];
function parse(def,opt={}){ const rows=def.map,H=rows.length,W=rows[0].length; const tile=[],en=[]; let S=-1,E=-1;
  rows.forEach((r,y)=>[...r].forEach((c,x)=>{ const i=y*W+x; let t=c; if(c==="S"){S=i;t=".";} if(c==="E"){E=i;t=".";} if(c==="K"){en.push({k:"K",p:i});t=(def.under||{})[`${x},${y}`]||".";} tile[i]=t; }));
  for(const r of def.routes||[]){ const route=r.map(([x,y])=>y*W+x); en.push({k:"R",p:route[0],route}); }
  const nb=tile.map((t,i)=>{ const x=i%W,y=(i/W)|0; return DIRS.map(([,dx,dy])=>{ const X=x+dx,Y=y+dy; return X<0||Y<0||X>=W||Y>=H||tile[Y*W+X]==="#"?-1:Y*W+X; }); });
  const plates={},doors=[]; tile.forEach((t,i)=>{ if(/[a-c]/.test(t))(plates[t]||(plates[t]=[])).push(i); if(/[A-C]/.test(t))doors.push(i); });
  return {W,H,tile,nb,S,E,en,plates,doors,stones:opt.up?(def.upStones??def.stones??0):def.stones||0,bell:!!opt.up,whistle:def.whistle!==false&&!opt.up,memo:new Map(),name:def.name}; }
function start(L){ const s={p:L.S,e:L.en.map(e=>({p:e.p,t:-1,d:1})),n:L.stones,open:0}; s.open=doorsOf(L,s); return s; }
function doorsOf(L,s){ let o=0; L.doors.forEach((d,k)=>{ const ps=L.plates[L.tile[d].toLowerCase()]; const on=ps.every(p=>s.e.some(e=>e.p===p)); if(on||s.p===d||s.e.some(e=>e.p===d)) o|=1<<k; }); return o; }
const free=(L,o,c)=>{ if(c<0) return false; const t=L.tile[c]; if(t>="A"&&t<="C") return !!(o>>L.doors.indexOf(c)&1); return true; };
function dist(L,o,from,max=99){ if(max===99){ const k=o*1000+from; let m=L.memo.get(k); if(!m){ m=dist0(L,o,from,98); L.memo.set(k,m);} return m; } const m=dist(L,o,from); return m; }
function dist0(L,o,from,max){ const d=new Int8Array(L.tile.length).fill(-1); d[from]=0; const q=[from]; for(let i=0;i<q.length;i++){ const c=q[i]; if(d[c]>=max) continue; for(const n of L.nb[c]) if(n>=0&&d[n]<0&&free(L,o,n)){ d[n]=d[c]+1; q.push(n);} } return d; }
function throwCells(L,s){ const out=[]; for(let k=0;k<4;k++){ let c=s.p; for(let i=0;i<THROW;i++){ c=L.nb[c][k]; if(c<0||!free(L,s.open,c)) break; out.push(c);} } return out; }
function actions(L,s){ const a=[]; for(let k=0;k<4;k++){ const c=L.nb[s.p][k]; if(c>=0&&free(L,s.open,c)) a.push(["m",c]); } a.push(["w"]); if(L.whistle) a.push(["h"]); if(s.n>0) for(const c of throwCells(L,s)) a.push(["s",c]); return a; }
// 한 차례: 나 → 소리 → 큰귀들 → 문
function step(L,s,a){ const e=s.e.map(x=>({...x})); let p=s.p,n=s.n,snd=-1,size=0;
  if(a[0]==="m"){ p=a[1]; if(e.some(x=>x.p===p)) return {end:"caught",by:e.findIndex(x=>x.p===p)}; if(p===L.E) return {end:"win"}; const t=L.tile[p]; size=t==="~"?SIZE.gravel:L.bell&&t!==","?SIZE.bell:0; if(size) snd=p; }
  else if(a[0]==="h"){ snd=p; size=SIZE.whistle; } else if(a[0]==="s"){ snd=a[1]; size=SIZE.stone; n--; }
  if(snd>=0){ const d=dist(L,s.open,snd,size); e.forEach(x=>{ if(d[x.p]>=0&&d[x.p]<=size) x.t=snd; }); }
  let end=null;
  e.forEach((x,i)=>{ if(end) return; let to=-1; const r=L.en[i].route;
    if(x.t===x.p) x.t=-1;
    if(x.t>=0){ const d=dist(L,s.open,x.t); if(d[x.p]<0) x.t=-1; else to=L.nb[x.p].find(c=>c>=0&&free(L,s.open,c)&&d[c]===d[x.p]-1); }
    else if(r){ const at=r.indexOf(x.p); if(at>=0){ if(!r[at+x.d]) x.d=-x.d; to=r[at+x.d]; if(!free(L,s.open,to)) to=-1; } else { const d=dist(L,s.open,x.p); let best=-1; r.forEach(c=>{ if(d[c]>=0&&(best<0||d[c]<d[best])) best=c; }); if(best>=0){ const b=dist(L,s.open,best); to=L.nb[x.p].find(c=>c>=0&&free(L,s.open,c)&&b[c]===b[x.p]-1); } } }
    if(to>=0&&to!==undefined&&!e.some((y,j)=>j!==i&&y.p===to)){ x.p=to; if(to===p) end={end:"caught",by:i}; }
    if(x.t===x.p) x.t=-1; });
  if(end) return end; const z={p,e,n,open:s.open}; z.open=doorsOf(L,z); return {s:z,snd,size}; }
const key=s=>{ let k=(s.p*4+s.n)*16+s.open; for(const x of s.e) k=k*16384+((x.p*127+x.t+1)*2+(x.d>0?1:0)); return k; };

// ---- 푸는 코드: 갈 수 있는 모든 상태를 펼친다
function explore(L,{cap=600000,ban=()=>false}={}){ const s0=start(L),id=new Map([[key(s0),0]]),st=[s0],depth=[0],par=[-1],act=[null],pre=[[]],win=[]; let min=-1,caught=0,moves=0,ways=[1];
  for(let i=0;i<st.length;i++){ if(st.length>cap) return {over:true}; for(const a of actions(L,st[i])){ if(ban(a,st[i])) continue; moves++; const r=step(L,st[i],a); if(r.end==="caught"){caught++;continue;} if(r.end==="win"){ win.push([i,a]); if(min<0) min=depth[i]+1; continue; } const k=key(r.s); let j=id.get(k); if(j===undefined){ j=st.length; id.set(k,j); st.push(r.s); depth.push(depth[i]+1); par.push(i); act.push(a); pre.push([]); ways.push(0);} if(depth[j]===depth[i]+1) ways[j]+=ways[i]; pre[j].push(i); } }
  if(min<0) return {min:-1,states:st.length};
  const ok=new Uint8Array(st.length),q=[...new Set(win.map(w=>w[0]))]; q.forEach(i=>ok[i]=1); for(let h=0;h<q.length;h++) for(const j of pre[q[h]]) if(!ok[j]){ok[j]=1;q.push(j);}
  let dead=0; for(let i=0;i<st.length;i++) if(!ok[i]) dead++;
  const best=win.filter(w=>depth[w[0]]+1===min); const count=best.reduce((n,w)=>n+ways[w[0]],0); const path=[best[0][1]]; for(let i=best[0][0];i>0;i=par[i]) path.unshift(act[i]);
  return {min,states:st.length,dead:dead/st.length,ways:count,path,caught:caught/moves}; }
const show=(L,p)=>p.map(a=>a[0]==="m"?null:a).length&&p.reduce((o,a,i)=>{ if(a[0]==="m"){ const prev=o.at; const k=L.nb[prev].indexOf(a[1]); o.s+="↑→↓←"[k]; o.at=a[1]; } else if(a[0]==="w") o.s+="·"; else if(a[0]==="h") o.s+="♪"; else o.s+=`(돌 ${a[1]%L.W},${(a[1]/L.W)|0})`; return o; },{s:"",at:L.S}).s;

// ---- 사람 흉내와 재기
function rng(seed){ let a=seed>>>0; return ()=>{ a=(a+0x6D2B79F5)|0; let t=a; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; }; }
// 아무렇게나: 할 수 있는 것 가운데 무작위. 잡히면 한 수 물러 다시. 최소 수의 5배 안에 끝나는가
function luck(L,min,n=2000){ let w=0; for(let g=0;g<n;g++){ const r=rng(g*7+1); let s=start(L); for(let i=0;i<min*5;i++){ const a=actions(L,s),x=step(L,s,a[Math.floor(r()*a.length)]); if(x.end==="win"){w++;break;} if(x.end) continue; s=x.s; } } return w/n*100; }
// 앞만 봄: 나가는 곳에 가장 가까워지는 칸으로. 잡히는 칸은 피함. 길이 막히면 기다림. 생각 없이 되는 방을 찾음
function ahead(L,min){ let s=start(L); for(let i=0;i<min*5;i++){ const d=dist(L,(1<<L.doors.length)-1,L.E); const a=actions(L,s).filter(x=>x[0]==="m"||x[0]==="w").map(x=>({x,r:step(L,s,x)})).filter(o=>o.r.end!=="caught"); if(a.some(o=>o.r.end==="win")) return true; if(!a.length) return false; a.sort((p,q)=>d[p.r.s.p]-d[q.r.s.p]); s=a[0].r.s; } return false; }
// 그 무늬의 문이 끝까지 안 열린다고 치고
function shut(L,c){ return {...L,memo:new Map(),plates:{...L.plates,[c.toLowerCase()]:[-9]}}; }
function measure(def,opt,must=[]){ const L=parse(def,opt),a=explore(L); if(a.min<0) return {min:null}; const ban={돌아가기:x=>x[0]==="m"&&((x[1]/L.W)|0)===5,휘파람:x=>x[0]==="h",돌:x=>x[0]==="s",기다리기:x=>x[0]==="w"};
  const alt={이끼:()=>({...L,memo:new Map(),tile:L.tile.map(t=>t===","?".":t)}),방울:()=>({...L,bell:false}),자갈:()=>({...L,memo:new Map(),tile:L.tile.map(t=>t==="~"?".":t)}),문가:()=>shut(L,"A"),문나:()=>shut(L,"B")};
  const without=must.map(m=>{ const r=ban[m]?explore(L,{ban:ban[m]}):explore(alt[m]()); return r.min<0?"없음":r.min; }); const c=k=>a.path.filter(x=>x[0]===k).length;
  return {min:a.min,odd:c("h")+c("s"),wait:c("w"),dead:Math.round(a.dead*100),ways:a.ways,states:a.states,caught:Math.round(a.caught*100),must,without,luck:+luck(L,a.min).toFixed(1),ahead:ahead(L,a.min),path:show(L,a.path)}; }

const needs = (r, up) => { const s = r.map.join(""), m = []; if (up) m.push("방울"); else if (r.no > 1) m.push("휘파람"); if (r.stones) m.push("돌"); if (s.includes("A")) m.push("문가"); if (s.includes("B")) m.push("문나"); if (r.no === 1) m.push("돌아가기"); if (up && s.includes(",")) m.push("이끼"); return m; };
const NAME = { 문가: "문 A", 문나: "문 B" };
function table() {
  const out = ["| 판 | 최소 수 | 특별한 행동 | 기다림 | 막다른 | 꼭 써야 할 것 | 그것 없이 | 아무렇게나 | 새 생각 |", "|---|---|---|---|---|---|---|---|---|"];
  for (const name of ORDER) { if (name === "고양이") continue; const up = name.endsWith("방울"), r = ROOMS[parseInt(name) - 1], q = measure(r, { up }, needs(r, up));
    out.push(`| ${name} | ${q.min} | ${q.odd} | ${q.wait} | ${q.dead}% | ${q.must.map((x) => NAME[x] || x).join(", ")} | ${q.without.join(", ")} | ${q.luck}% | ${up ? r.bell : r.idea} |`); }
  return out.join("\n"); }
function draw(L, s) { const g = L.tile.map((t, i) => (t >= "A" && t <= "C" && (s.open >> L.doors.indexOf(i)) & 1 ? "_" : t)); g[L.E] = "E"; s.e.forEach((e, i) => (g[e.p] = L.en[i].route ? "R" : "K")); g[s.p] = "@"; const o = []; for (let y = 0; y < L.H; y++) o.push(g.slice(y * L.W, (y + 1) * L.W).join("")); return o.join("\n"); }
function walk(no, up) { const L = parse(ROOMS[no - 1], { up }), a = explore(L); let s = start(L); console.log(`${no}번 방${up ? " (방울)" : ""}: ${a.min}수, 상태 ${a.states}개\n${draw(L, s)}`);
  for (const x of a.path) { const r = step(L, s, x), n = { m: "걷기", w: "가만히", h: "휘파람", s: "돌" }[x[0]] + (x[0] === "s" ? ` (${x[1] % L.W}, ${(x[1] / L.W) | 0})` : ""); if (r.end) return console.log(`\n${n}: 나감`); s = r.s; console.log(`\n${n}${r.size ? `, 소리 ${r.size}` : ""}\n${draw(L, s)}`); } }
// 아무렇게나 둔 판과 차례마다의 결과. 다른 규칙과 한 차례씩 견준다
function samples(n) { for (const r of ROOMS) for (const up of r.bell !== undefined ? [false, true] : [false]) { const L = parse(r, { up }); for (let g = 0; g < n; g++) { const rnd = rng(r.no * 100000 + g * 2 + up); let s = start(L); const acts = [], seen = []; for (let i = 0; i < 60; i++) { const a = actions(L, s), x = a[Math.floor(rnd() * a.length)]; acts.push(x); const q = step(L, s, x); if (q.end) { seen.push(q.end); break; } s = q.s; seen.push([s.p, s.n, s.open, ...s.e.flatMap((e) => [e.p, e.t])]); } console.log(JSON.stringify({ no: r.no, up, acts, seen })); } } }
if (require.main === module) { const [a, b] = process.argv.slice(2); if (a === "--판") samples(+b || 50); else if (a) walk(+a, b === "방울"); else console.log(table()); }
module.exports = { ROOMS, CAT, ORDER, SIZE, parse, start, step, actions, explore, measure, key };
