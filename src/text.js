// 화면에 나오는 말은 모두 여기에 있다. 기획서 TELL-01 '화면에 나오는 말'에 없는 말은 넣지 않는다
(function (root) {
  "use strict";

  const Text = {
    start: ["방울이가 또 굴에 들어갔다.", "굴에는 큰귀가 산다. 앞은 못 보고 소리만 듣는다.", "조용히 가서 데려오자."],
    enter: "들어가기",
    resume: "이어서 하기",
    whistle: "휘파람",
    stone: "돌",
    wait: "가만히",
    undo: "무르기",
    restart: "처음부터",
    menuBack: "이어서",
    copy: "기록 복사",
    copied: "복사했어요",
    copyNote: "둔 수, 걸린 시간, 누른 곳만 담긴다.",
    found: ["찾았다."],
    held: ["들어온 길이 무너졌다. 굴은 고리처럼 이어져 있다.", "이제 걸을 때마다 방울이 운다."],
    end: ["굴 밖이다.", "방울이가 무릎에서 잠들었다.", "딸랑."],
    caughtCount: "잡힌 수 {n}",
    undoCount: "무른 수 {n}",
  };

  if (typeof module === "object" && module.exports) module.exports = Text;
  else root.Text = Text;
})(typeof self === "object" ? self : this);
