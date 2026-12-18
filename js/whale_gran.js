'use strict';
// AquaWorld — V4-BUB 鲸婆婆：开放海洋里的老座头鲸、被鬼网缠住的小鲸、泡泡网教学小剧场
/* ==========================================================================
   鲸婆婆 (whale grandma) — an old humpback with barnacles, knobbly tubercles and round reading glasses.
   - NPCS.whalegran + Portraits.svg('whalegran') so StoryTalk / Story.say can show her.
   - WhaleArt.draw(ctx, x, y, o): the procedural humpback (also the calf, o.calf).
   - DiveScene mixins (ocean dives only): she hovers over the shelf near the boat. Quest beats
     (BubbleSkill stages, js/bubble_skill.js):
       none   → her grandchild is tangled in a ghost net near the floor: swim close, 剪网 ×5 (互动 / E / tap the net)
       photos → she asks for 5 reef-fish photos (step 2 counts them from GameBus 'dive:photo')
       show   → swim to her: a short letterboxed cutscene (she blows a bubble curtain round a little school and
                sends you a fish in a bubble) → StoryTalk lesson → 泡泡网 Lv1
       spiral → after BUB.lv3At bubble catches: same scene, she teaches 泡泡螺旋 → Lv3
   ========================================================================== */
const WG_CUTS = 5;              // snips to free the calf
const WG_L = 380, WG_CALF_L = 150;
const WG_TALK_R = 330;          // swim this close to her to talk

/* ---------- NPC + portrait ---------- */
if (typeof NPCS !== 'undefined' && !NPCS.whalegran) {
  NPCS.whalegran = {
    id: 'whalegran', name: '鲸婆婆', role: '开放海洋 · 老座头鲸', scene: null, place: '开放海洋',
    loves: [], likes: [],
    lines: {
      first: ['呜——'], tod: { morning: ['呜——'], noon: ['呜——'], evening: ['呜——'], night: ['夜里的海，唱歌最好听。'] },
      wx: {}, season: {}, friend: [['呜——'], ['呜——'], ['呜——'], ['呜——'], ['呜——'], ['呜——']], chat: ['呜——'],
      gift: { love: ['谢谢你，孩子。'], like: ['呜～'], ok: ['呜。'], done: ['够啦。'] }, catReply: ['……'], levelUp: '呜——',
    },
  };
}
// V7-W dialogue: what she says when you swim up to her after her lessons (one line per ocean dive, _wgUpdate below)
if (typeof NPCS !== 'undefined' && NPCS.whalegran && typeof v7wLines === 'function') v7wLines(NPCS.whalegran.lines, {
  tod: {
    morning: ['早上好，孩子。阳光照到这么深，你看见了吗？', '清早的海最清，我年轻时每天这个时候唱第一首歌。', '早啊。小孙子还在睡，嘘——'],
    noon: ['中午的海面暖洋洋的，我上去换口气就回来。', '正午的光一条一条落下来，像竖琴的弦。', '中午了，你的氧气还够吗？别贪玩。'],
    evening: ['傍晚的海变成了金色，这是我最喜欢的颜色。', '天要黑了，早点回船上去，孩子。', '傍晚鱼群往浅处游，我就在下面跟着唱。'],
    night: ['夜里的海暗暗的，可有好多小东西在发光。', '晚上下水要小心，看不清的地方别游太远。', '睡不着的时候，我就唱歌给小孙子听。'],
  },
  wx: {
    rainy: ['下雨了吗？在水下听，雨点像一万只小鱼在敲屋顶。', '雨天的海面灰灰的，水下倒是一样亮。'],
    storm: ['上面起风浪了，回船的时候慢慢游，别慌。', '暴风雨来的时候，我们鲸就潜深一点，等它过去。'],
    fog: ['起雾了？水下看不出来，可我闻得到。', '雾天渔船都开得很慢，我喜欢。'],
    sunny: ['今天的阳光真好，一直照到我背上。', '大晴天，你的影子在海底跟着你游，像一条小鱼。'],
    cloudy: ['云遮住太阳的时候，海里一下就安静了。', '阴天的海是绿灰色的，很温柔。'],
  },
  season: {
    spring: ['春天小鲸们都出生了，海里到处是奶声奶气的歌。', '春天的海水还凉，我的藤壶都缩起来了。', '春天的鱼群最多，我一口能吸进一整个春天……开玩笑的。'],
    summer: ['夏天的太阳把水面晒得亮晶晶，从下面看像碎镜子。', '夏天别在太阳底下待太久，你们猫不比鲸，皮薄。', '夏天的海暖和，小孙子天天缠着我去北边玩。'],
    autumn: ['秋天我们该往南游了，可我舍不得这片海。', '秋天的浪好高，在水下听着，像有人在敲门。', '秋天的鱼长得肥，我的小孙子也是。'],
    winter: ['冬天的海冷，你要穿暖和点再下水。', '冬天唱歌，歌声能传得特别远。', '冬天我游得慢了。老啦，可心还年轻。'],
  },
  friend: [['孩子，你又来看我啦。', '慢慢游，不着急，海哪儿也不去。', '你一来，我的小孙子就绕着你转。', '谢谢你常来看我这个老婆婆。']],
  chat: ['要贴着海底吹泡泡，泡泡往上走，鱼才不会被吓跑。', '泡泡是你头盔里的空气，吹得越大，氧气花得越多。', '那些娇贵的小鱼，用网会碰伤，用泡泡请它们回家吧。',
    '我的小孙子现在天天在礁石边转圈，说要学吹泡泡网。', '海里有一种没人收的网，一直在抓东西。看见了，就剪开它。', '我老了，游不进浅浅的珊瑚礁。你拍的照片我还留着。',
    '藤壶在我下巴上住了三十年，房租一次都没交过。', '我的眼镜是从一艘沉船上捡的，戴上以后小鱼都看得清了。', '你们那条蓝色的小船，我好像在哪儿见过……很多年前。',
    '很多年前，有只老猫常在船边给我唱歌。唱得真难听，我很喜欢。', '北边很远很远的地方，有一首歌，比我还老。', '鲸鲨那个大个子脾气最好，春天夏天常在暖水里晃。',
    '海龟和蝠鲼都肯驮你游一段，记得跟它们说谢谢。', '潜水时看看宝箱吧，有时里面有沉船上的铜片。'],
});
(() => {
  if (typeof Portraits === 'undefined') return;
  Portraits.BG.whalegran = '#d9ebf4';
  let uid = 0;
  /** Head-and-shoulders: her big rounded head facing right, glasses on the kind eye, barnacles on the chin. */
  function gran(p, mood) {
    const happy = mood === 'happy', talk = mood === 'talk';
    const eye = happy
      ? `<path d="M54 53.5 Q60 47 66 53.5" fill="none" stroke="#17222e" stroke-width="2.6" stroke-linecap="round"/>`
      : `<g class="pt-blink" style="transform-origin:60px 52px"><ellipse cx="60" cy="52.5" rx="4.6" ry="4.3" fill="#17222e"/><circle cx="58.4" cy="50.8" r="1.7" fill="#fff"/><circle cx="62" cy="54.6" r=".8" fill="#fff" opacity=".8"/>
         <path d="M54.6 48.6 Q60 45.2 66 48.8" fill="none" stroke="#2a3c50" stroke-width="1.8" stroke-linecap="round"/></g>`;
    const mouth = talk
      ? `<path d="M117 63 C104 70 84 75 66 74.5 Q58 74 56 68.5 Q62 80 80 80.5 C96 81 108 74 117 66 Z" fill="#26323f"/><path d="M80 79 q6 1.5 12 -.5" fill="none" stroke="#e98fa2" stroke-width="2.4" stroke-linecap="round"/>`
      : `<path d="M117 63 C104 70 84 75 66 74.5 Q58 74 56 68.5" fill="none" stroke="#1d2935" stroke-width="2.3" stroke-linecap="round"/>`;
    let pleats = '';
    for (let i = 0; i < 6; i++) pleats += `M${113 - i * 2.4} ${75 + i * 3.4} C${90 - i * 2} ${86 + i * 3} ${50 - i * 3} ${96 + i * 2.2} ${18 - i * 4} ${101 + i * 1.6}`;
    const knob = (x, y, r = 2) => `<circle cx="${x + 0.4}" cy="${y + 0.6}" r="${r}" fill="rgba(24,40,58,.35)"/><circle cx="${x - 0.2}" cy="${y - 0.3}" r="${r * 0.72}" fill="rgba(150,178,204,.6)"/>`;
    const barn = (x, y, r = 2.4) => { let d = ''; for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, rr = r * (0.82 + 0.18 * Math.sin(k * 2.3 + x)); d += `${k ? 'L' : 'M'}${(x + Math.cos(a) * rr).toFixed(1)} ${(y + Math.sin(a) * rr * 0.85).toFixed(1)}`; }
      return `<path d="${d}Z" fill="#dcd6c6" stroke="#7a7666" stroke-width=".7"/><ellipse cx="${x}" cy="${y}" rx="${r * 0.34}" ry="${r * 0.24}" fill="#77725f"/>`; };
    return `<defs>
        <linearGradient id="${p}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f5878"/><stop offset=".5" stop-color="#5a7795"/><stop offset=".7" stop-color="#c3d1dc"/><stop offset="1" stop-color="#eef3f6"/></linearGradient>
        <linearGradient id="${p}f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6f9fb"/><stop offset="1" stop-color="#c0ceda"/></linearGradient>
        <radialGradient id="${p}gl" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="rgba(255,255,255,.4)"/><stop offset="1" stop-color="rgba(200,230,255,.08)"/></radialGradient>
      </defs>
      <circle cx="104" cy="15" r="3.4" fill="rgba(255,255,255,.25)" stroke="rgba(255,255,255,.75)" stroke-width="1"/><circle cx="111" cy="25" r="2" fill="none" stroke="rgba(255,255,255,.7)" stroke-width=".9"/>
      <path d="M-6 30 C24 14 74 16 104 38 C116 47 121 58 117 68 C111 86 78 100 40 104 C16 106 -6 104 -6 100 Z" fill="url(#${p}b)" stroke="#263648" stroke-width="2" stroke-linejoin="round"/>
      <path d="${pleats}" fill="none" stroke="rgba(60,84,108,.42)" stroke-width="1.3" stroke-linecap="round"/>
      <path d="M6 30 C30 20 70 21 98 38" fill="none" stroke="rgba(210,230,246,.45)" stroke-width="2.8" stroke-linecap="round"/>
      <path d="M22 36 q9 -3 16 0 M14 44 q6 -3 12 -1.5" fill="none" stroke="rgba(235,244,250,.45)" stroke-width="1.2" stroke-linecap="round"/>
      ${knob(104, 42)}${knob(97, 35.5, 2.2)}${knob(89, 30.5)}${knob(80, 27, 1.8)}${knob(110, 50, 1.7)}${knob(92, 38.5, 1.5)}
      <path d="M68 21.5 q3 -1.6 6.5 0" fill="none" stroke="#1d2b3a" stroke-width="1.7" stroke-linecap="round"/>
      ${mouth}
      <path d="M46 49 q-3.5 2.5 -3 6.5 M47 58.5 q-2.6 2 -1.2 4.8" fill="none" stroke="rgba(36,54,74,.55)" stroke-width="1.3" stroke-linecap="round"/>
      ${eye}
      <ellipse cx="74" cy="62" rx="6" ry="3.4" fill="rgba(255,140,165,.38)"/>
      <circle cx="60" cy="52" r="10.6" fill="url(#${p}gl)" stroke="#c99a36" stroke-width="2.5"/>
      <path d="M53.5 45.6 q3.6 -2.4 7.4 -1.6" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M49.5 49.6 Q44 46.4 38 47" fill="none" stroke="#c99a36" stroke-width="2.1" stroke-linecap="round"/>
      ${barn(101, 86)}${barn(106.5, 81.5, 2)}${barn(95.5, 89.5, 1.9)}${barn(105, 88.5, 1.4)}
      <path d="M34 97 C26 104 16 112 5 124 L27 124 C33 114 40 106 46 100 Z" fill="url(#${p}f)" stroke="#6b8094" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M45.5 100.5 q-2 3 -4.6 3.4 q-.2 3 -3.6 4 q-.4 3.2 -3.8 4.2" fill="none" stroke="#7d91a4" stroke-width="1.1" stroke-linecap="round"/>`;
  }
  const orig = Portraits.svg;
  Portraits.svg = function (id, opts = {}) {
    if (id !== 'whalegran') return orig.call(this, id, opts);
    const p = `ptwg${++uid}_`, size = opts.size || 120;
    return `<svg class="portrait pt-whalegran${opts.cls ? ' ' + opts.cls : ''}" viewBox="0 0 120 120" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><g class="pt-body">${gran(p, opts.mood || 'neutral')}</g></svg>`;
  };
})();

/* ---------- the humpback, drawn in a 100-unit frame (nose at +50) ---------- */
const WhaleArt = {
  body(ctx) {
    ctx.beginPath();
    ctx.moveTo(50, 1.5);
    ctx.bezierCurveTo(49, -4, 44, -9.5, 35, -11.5);
    ctx.bezierCurveTo(24, -14, 12, -15.5, 0, -15);
    ctx.bezierCurveTo(-6, -15, -9.5, -15.6, -11.6, -17.4);   // the hump…
    ctx.quadraticCurveTo(-13, -18.6, -14.4, -17);             // …and its stubby little dorsal fin
    ctx.quadraticCurveTo(-15.6, -15.2, -18, -14);
    ctx.bezierCurveTo(-26, -11, -36, -5, -45, -2.2);
    ctx.lineTo(-47, -1.2); ctx.lineTo(-47, 1.2);
    ctx.bezierCurveTo(-38, 3.5, -26, 8.5, -12, 12.5);
    ctx.bezierCurveTo(0, 16.5, 18, 20, 32, 14.5);              // a deep pleated throat
    ctx.bezierCurveTo(42, 11.5, 48, 7, 50, 1.5);
    ctx.closePath();
  },
  /** The long humpback flipper: slim, gently curved, knobbly leading edge (front-bottom), white underside. */
  fin(ctx, flap, calf, back) {
    ctx.save(); ctx.translate(back ? 20 : 23, back ? 6 : 9.5); ctx.rotate(Math.PI - 0.5 + flap);
    const L = calf ? 25 : 33, Wd = calf ? 4 : 3.8;
    // the leading edge (−y here, which faces forward / down) carries a row of soft scallops; the trailing edge is smooth
    ctx.beginPath(); ctx.moveTo(0, -Wd);
    const n = 6;
    for (let i = 1; i <= n; i++) { const x0 = ((i - 1) / n) * L, x1 = (i / n) * L, y0 = -Wd * (1 - Math.pow((i - 1) / n, 1.3)), y1 = -Wd * (1 - Math.pow(i / n, 1.3)) - (i === n ? 0 : 0.2); ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - 1.1, x1, y1); }
    ctx.bezierCurveTo(L * 0.8, Wd * 0.35, L * 0.35, Wd * 0.75, 0, Wd * 0.85);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -Wd, 0, Wd * 1.3);
    if (back) { g.addColorStop(0, '#2f4560'); g.addColorStop(1, '#4b6582'); } else { g.addColorStop(0, '#9fb3c4'); g.addColorStop(0.35, '#e9eff3'); g.addColorStop(1, '#f7fafb'); }
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = back ? 'rgba(15,28,42,.6)' : 'rgba(80,100,120,.8)'; ctx.lineWidth = 0.45; ctx.stroke();
    if (!back) { // a dusky patch near the root, a soft crease
      ctx.fillStyle = 'rgba(60,84,108,.4)'; ctx.beginPath(); ctx.ellipse(5, -0.8, 6, 1.5, 0.05, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(120,140,160,.45)'; ctx.lineWidth = 0.3; ctx.beginPath(); ctx.moveTo(3, 0.8); ctx.quadraticCurveTo(L * 0.5, 0.6, L * 0.92, 0.4); ctx.stroke();
      if (!calf) WhaleArt.barnacles(ctx, [[L - 6, 1.6, 0.7], [L - 7.4, 1.1, 0.5], [L - 4.8, 1.2, 0.45]]);
    }
    ctx.restore();
  },
  /** Horizontal flukes seen almost edge-on: the near lobe tilts toward us, the far one peeks above; pumps up and down. */
  fluke(ctx, beat, calf) {
    ctx.save(); ctx.translate(-46, 0); ctx.rotate(beat * 0.42);
    if (calf) ctx.scale(0.9, 0.9);
    const lobe = (tipX, tipY, back) => {
      ctx.beginPath(); ctx.moveTo(1.5, back ? -1.2 : -0.4);
      ctx.bezierCurveTo(-4, back ? -1.6 : -0.6, -10, tipY * 0.55 - 0.6, tipX, tipY);        // leading edge sweeps back
      ctx.quadraticCurveTo(tipX + 2.4, tipY * 0.6, tipX + 1.6, tipY * 0.38);                 // scalloped trailing edge
      ctx.quadraticCurveTo(tipX + 3.6, tipY * 0.24, tipX + 3.2, tipY * 0.1);
      ctx.quadraticCurveTo(tipX + 4.8, tipY * 0.02, -9.5, 0);                                 // the notch
      ctx.quadraticCurveTo(-4, back ? -0.6 : 0.9, 1.5, back ? 0.2 : 1.4); ctx.closePath();
      const g = ctx.createLinearGradient(0, Math.min(0, tipY), 0, Math.max(0, tipY));
      if (back) { g.addColorStop(0, calf ? '#4f6c88' : '#33495f'); g.addColorStop(1, calf ? '#5d7c98' : '#3e5672'); }
      else { g.addColorStop(0, calf ? '#6a88a4' : '#4d6784'); g.addColorStop(1, '#dfe8ee'); }
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(20,34,48,.7)'; ctx.lineWidth = 0.5; ctx.stroke();
    };
    lobe(-17, -4.2, true);
    lobe(-18.5, 5.4, false);
    if (!calf) { ctx.fillStyle = 'rgba(25,38,52,.55)'; for (const [x, y, r] of [[-14, 3.6, 0.8], [-11.5, 2, 0.6], [-16, 4.6, 0.5]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); } } // her fluke "ID" spots
    ctx.restore();
  },
  /** Barnacle clusters: little craggy volcano cones, greyish-cream, never perfectly round. */
  barnacles(ctx, list) {
    for (const [x, y, r] of list) {
      ctx.fillStyle = '#d9d3c2'; ctx.strokeStyle = 'rgba(96,92,80,.85)'; ctx.lineWidth = 0.22;
      ctx.beginPath();
      for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, rr = r * (0.82 + 0.18 * Math.sin(k * 2.3 + x)); ctx[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7d7868'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.08, r * 0.32, r * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,250,.55)'; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.18, 0, Math.PI * 2); ctx.fill();
    }
  },
  /** o: { L, dir (-1..1, squashes through 0 when turning), t, ph, calf, mood: 'kind'|'happy'|'worried'|'sad', mouth (0..1), wiggle } */
  draw(ctx, x, y, o = {}) {
    const L = o.L || WG_L, calf = !!o.calf, ph = o.ph || 0, t = o.t || 0;
    let d = o.dir == null ? 1 : o.dir; if (Math.abs(d) < 0.14) d = 0.14 * (d < 0 ? -1 : 1);
    const beat = Math.sin(ph * (calf ? 2.4 : 1.5)) + (o.wiggle || 0) * Math.sin(t * 14) * 0.8, flap = Math.sin(ph * 0.9) * 0.14 + (o.wiggle || 0) * Math.sin(t * 11) * 0.2;
    ctx.save(); ctx.translate(x, y); ctx.rotate((o.tilt || 0) + Math.sin(ph * 0.5) * 0.02); ctx.scale(d * L / 100, L / 100 * (calf ? 1.12 : 1));
    this.fin(ctx, -flap * 0.7, calf, true);
    this.fluke(ctx, beat, calf);
    // body
    this.body(ctx);
    const g = ctx.createLinearGradient(0, -18, 0, 18);
    if (calf) { g.addColorStop(0, '#5a7a97'); g.addColorStop(0.5, '#7795b0'); g.addColorStop(0.72, '#cfdce6'); g.addColorStop(1, '#eef3f6'); }
    else { g.addColorStop(0, '#3a5270'); g.addColorStop(0.48, '#57728f'); g.addColorStop(0.7, '#b9c9d6'); g.addColorStop(1, '#e3eaef'); }
    ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip();
    // ventral pleats
    ctx.strokeStyle = 'rgba(64,86,108,.38)'; ctx.lineWidth = 0.42;
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(47.5 - i * 0.9, 3.4 + i * 1.55); ctx.quadraticCurveTo(30, 9.5 + i * 1.5, 4 - i, 12.5 + i * 0.85); ctx.stroke(); }
    // soft rim light along the back, old scars
    ctx.strokeStyle = 'rgba(205,228,244,.38)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(44, -7.6); ctx.bezierCurveTo(30, -12.5, 10, -14.2, -10, -13.4); ctx.stroke();
    if (!calf) {
      ctx.strokeStyle = 'rgba(232,240,246,.42)'; ctx.lineWidth = 0.35;
      for (const [a, b, c2, e] of [[-4, -11.5, 5, -12.6], [-2, -10, 6, -11.2], [-30, -6.5, -22, -8.4], [14, -11.8, 20, -12.4]]) { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c2, e); ctx.stroke(); }
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(18,30,44,.72)'; ctx.lineWidth = 0.6; this.body(ctx); ctx.stroke();
    // tubercles (the knobbly bumps on the rostrum and chin): body-coloured, lit from above
    for (const [kx, ky, r] of [[47.6, -2.6, 0.75], [45.9, -5.2, 0.85], [43.4, -7.4, 0.8], [40.4, -9.1, 0.85], [37.2, -10.3, 0.7], [44.2, -4.4, 0.55], [41.2, -6.4, 0.6], [47.2, 4.8, 0.7], [44.4, 6.8, 0.75], [41.2, 8.4, 0.6]]) {
      ctx.fillStyle = ky < 0 ? (calf ? 'rgba(40,64,90,.35)' : 'rgba(24,40,58,.4)') : 'rgba(90,110,130,.35)'; ctx.beginPath(); ctx.arc(kx + 0.15, ky + 0.25, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ky < 0 ? (calf ? 'rgba(160,190,214,.55)' : 'rgba(140,168,194,.55)') : 'rgba(240,246,250,.6)'; ctx.beginPath(); ctx.arc(kx - 0.1, ky - 0.15, r * 0.7, 0, Math.PI * 2); ctx.fill();
    }
    // blowhole
    ctx.strokeStyle = '#1c2a38'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(29, -12.6); ctx.quadraticCurveTo(30.5, -13.2, 32, -12.7); ctx.stroke();
    // mouth: the long jaw line ending in a smile under the eye
    const mo = o.mouth || 0;
    if (mo > 0.05) { ctx.fillStyle = '#25323f'; ctx.beginPath(); ctx.moveTo(49.5, 2.2); ctx.quadraticCurveTo(38, 3.5 + mo * 3, 27, 6.2); ctx.quadraticCurveTo(38, 4, 49.5, 2.2); ctx.fill(); }
    ctx.strokeStyle = '#1d2a37'; ctx.lineWidth = 0.75; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(49.5, 2.2); ctx.bezierCurveTo(42, 2.2, 33, 4.4, 27.5, 6.3); ctx.quadraticCurveTo(25.4, 6.8, 24.4, 5.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(235,244,250,.35)'; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.moveTo(48, 3.4); ctx.bezierCurveTo(41, 3.6, 33, 5.6, 28, 7.4); ctx.stroke(); // lower lip catches the light
    // eye (kind; happy squint; worried brow)
    const ex = calf ? 26 : 25, ey = calf ? 1.2 : 1.4, mood = o.mood || 'kind', blink = Math.sin(t * 0.7 + ph) > 0.985;
    if (mood === 'happy' || blink) { ctx.strokeStyle = '#162230'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(ex, ey + 0.7, 1.5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else {
      ctx.fillStyle = '#162230'; ctx.beginPath(); ctx.ellipse(ex, ey, calf ? 1.8 : 1.45, calf ? 1.9 : 1.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + 0.5, ey - 0.45, calf ? 0.7 : 0.45, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(22,34,48,.75)'; ctx.lineWidth = 0.4; ctx.beginPath(); ctx.arc(ex, ey + 0.3, calf ? 2.3 : 1.9, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); // lid
      if (mood === 'worried' || mood === 'sad') { ctx.beginPath(); ctx.moveTo(ex - 2.2, ey - 2.2); ctx.lineTo(ex + 1.6, ey - 3.3); ctx.stroke(); }
    }
    if (!calf) { // crow's feet + blush + round reading glasses
      ctx.strokeStyle = 'rgba(30,46,64,.5)'; ctx.lineWidth = 0.32;
      for (const k of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.moveTo(ex - 3.4, ey + k * 1.6); ctx.lineTo(ex - 4.8, ey + k * 2.6); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,150,170,.32)'; ctx.beginPath(); ctx.ellipse(ex + 2.6, ey + 3.4, 2.4, 1.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(210,235,255,.18)'; ctx.strokeStyle = '#c89a3a'; ctx.lineWidth = 0.55;
      ctx.beginPath(); ctx.arc(ex + 0.2, ey, 2.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ex - 2.6, ey - 1); ctx.quadraticCurveTo(ex - 4.5, ey - 2.2, ex - 6, ey - 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.arc(ex + 0.2, ey, 2.3, Math.PI * 1.15, Math.PI * 1.45); ctx.stroke();
    } else { ctx.fillStyle = 'rgba(255,150,170,.36)'; ctx.beginPath(); ctx.ellipse(ex + 2.4, ey + 3.4, 2.2, 1.1, 0, 0, Math.PI * 2); ctx.fill(); }
    // barnacles on the chin and the back
    if (!calf) this.barnacles(ctx, [[44.2, 8.7, 1], [45.7, 7.6, 0.75], [42.7, 9.6, 0.85], [41.3, 9.1, 0.55], [43.4, 7.9, 0.5], [-10.2, -14.8, 0.7], [-8.9, -14.9, 0.5], [-33, -6.2, 0.6]]);
    this.fin(ctx, flap, calf, false);
    ctx.restore();
  },
  /** The ghost net, draped over the calf (world coords); `cut` strands are gone. */
  net(ctx, cx, cy, ax, ay, cut, t) {
    ctx.save();
    // rope to the anchor rock
    ctx.strokeStyle = '#6b7a5e'; ctx.lineWidth = 2.2; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(cx - 30, cy + 20); ctx.quadraticCurveTo((cx + ax) / 2 - 10, (cy + ay) / 2 + 20, ax, ay); ctx.stroke(); ctx.setLineDash([]);
    // anchor: an old tyre-ish lump of rock with weed
    ctx.fillStyle = '#4a4f48'; ctx.strokeStyle = '#2a2e2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(ax, ay - 6, 30, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(120,150,90,.6)'; ctx.beginPath(); ctx.ellipse(ax - 8, ay - 16, 12, 4, -0.2, 0, Math.PI * 2); ctx.fill();
    // the mesh: 5 bands across the calf, each removed by a cut
    const bands = WG_CUTS, w0 = 150, h0 = 74, x0 = cx - w0 / 2, y0 = cy - h0 / 2;
    for (let i = cut; i < bands; i++) {
      const bx = x0 + i * w0 / bands, bw = w0 / bands, sag = Math.sin(t * 2 + i) * 2;
      ctx.strokeStyle = 'rgba(150,170,140,.85)'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let k = 0; k <= 4; k++) { const yy = y0 + k * h0 / 4 + Math.sin(i * 1.7 + k) * 3 + sag; ctx.moveTo(bx, yy); ctx.quadraticCurveTo(bx + bw / 2, yy + 5, bx + bw + 1, yy + Math.sin(i + k) * 3); }
      for (let k = 0; k <= 2; k++) { const xx = bx + k * bw / 2; ctx.moveTo(xx, y0 + sag); ctx.quadraticCurveTo(xx + 4, cy + sag, xx - 2, y0 + h0 + sag); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(200,210,180,.9)';
      for (let k = 0; k <= 4; k++) { ctx.beginPath(); ctx.arc(bx + bw / 2, y0 + k * h0 / 4 + 4 + sag, 1.6, 0, Math.PI * 2); ctx.fill(); }
      if (i % 2 === 0) { // orange floats
        ctx.fillStyle = '#ff8a4c'; ctx.strokeStyle = '#8a3c18'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(bx + bw / 2, y0 - 6 + sag, 7, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(bx + bw / 2 - 2.5, y0 - 8 + sag, 1.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  },
};

/* ---------- rescue / lesson lines ---------- */
const WG_LINES = {
  rescue: [
    { who: 'whalegran', text: '呜——（一声长长的鲸歌）……小家伙，是你剪开了那张旧网吗？', mood: 'talk' },
    { who: 'cat', text: '它被缠得好紧……现在没事啦！', mood: 'happy' },
    { who: 'whalegran', text: '那是人类丢下的「鬼网」。没人收它，它就在海里一直抓东西。我的小孙子差点就……谢谢你，{name}。', mood: 'neutral' },
    { who: 'whalegran', text: '我老啦，游不进浅浅的珊瑚礁了。年轻的时候，我最爱在那儿看五颜六色的小鱼。', mood: 'talk' },
    { who: 'whalegran', text: '听说陆地上的猫会「拍照」？给我看看 5 种近海、珊瑚礁的小鱼吧。作为回礼，我教你一招座头鲸的老本事。', mood: 'happy' },
    { who: 'cat', text: '一言为定！', mood: 'happy' },
  ],
  photosAgain: '照片拍好了吗？近海和珊瑚礁的小鱼，{n}/5 种啦。',
  teach: [
    { who: 'whalegran', text: '你的照片真好看……那条小丑鱼，和我小时候见过的一模一样。', mood: 'happy' },
    { who: 'whalegran', text: '刚才那个就是「泡泡网」。我们座头鲸在鱼群底下转圈吐泡泡，泡泡像一道帘子，把小鱼轻轻围在中间。', mood: 'talk' },
    { who: 'whalegran', text: '你个子小，转不出大圈。可你能把泡泡吹得圆圆的，把一条鱼整个包起来——一点也不会伤着它。', mood: 'neutral' },
    { who: 'whalegran', text: '记住两件事：要贴着海底吹，泡泡从下往上走，鱼才不会被吓跑；还有，泡泡是你头盔里的空气，吹得越大，氧气花得越多。', mood: 'talk' },
    { who: 'cat', text: '贴着海底，按住蓄力，松开吹……我记住了！', mood: 'happy' },
    { who: 'whalegran', text: '被泡泡请回家的鱼没受一点惊吓，到了你家会特别安心。那些娇贵、会被网子弄伤的小家伙，也只能这样请回家。', mood: 'happy' },
  ],
  spiral: [
    { who: 'whalegran', text: '{name}，听说你已经用泡泡请回家好多条鱼啦？是时候教你真正的鲸鱼本事了。', mood: 'happy' },
    { who: 'whalegran', text: '这叫「泡泡螺旋」：一边转圈一边吐泡泡，泡泡帘子会把一小群鱼都圈在里面。', mood: 'talk' },
    { who: 'whalegran', text: '按住蓄力，泡泡吹满以后再憋一会儿，等光圈变成金色，再松开。很费氧气，别贪心哦。', mood: 'neutral' },
    { who: 'cat', text: '泡泡螺旋！我要试试！', mood: 'happy' },
  ],
};

/* ==========================================================================
   DiveScene mixins (open ocean only)
   ========================================================================== */
if (typeof DiveScene !== 'undefined') {
  const P = DiveScene.prototype;
  const wrap = (name, fn) => { const o = P[name]; P[name] = function (...a) { return fn.call(this, o, a); }; };

  // 剪网 as the 互动 target near the tangled calf
  wrap('_interactTarget', function (o, a) { if (this._wgCanCut()) return { kind: 'cut' }; return o.apply(this, a); });
  wrap('interact', function (o, a) {
    if (this._isLive() && !this.black && !this._paused() && this._wgCanCut()) return this._wgCut();
    return o.apply(this, a);
  });
  wrap('tapAt', function (o, a) {
    const g = this.wg, [sx, sy] = a;
    if (g && g.calf.tangled && this.charged && !this.black && !this.photo.on) {
      const cam = this.cam, z = cam.z, wx = (sx - this.W / 2) / z + cam.x, wy = (sy - this.H / 2) / z + cam.y;
      if (Math.hypot(wx - g.calf.x, wy - g.calf.y) < 95) {
        if (this._wgCanCut()) return this._wgCut();
        this._floater('游近一点再剪网', this.cat.x, this.cat.y - 60, '#a8e0e3', 14, 1.4); return false;
      }
    }
    return o.apply(this, a);
  });
  wrap('_hudPals', function (o, a) {
    const r = o.apply(this, a), [el, C] = a;
    const cut = this._ctxTg && this._ctxTg.kind === 'cut';
    if (C.wgCut !== cut || (cut && C.wgN !== this.wg?.calf.cuts)) {
      C.wgCut = cut; C.wgN = this.wg?.calf.cuts;
      const b = el.querySelector('.dv-btn-act');
      if (b && cut) { b.querySelector('.ico')?.remove(); b.insertAdjacentHTML('afterbegin', icon('scissors', 24)); b.querySelector('span').textContent = `剪网 ${this.wg.calf.cuts}/${WG_CUTS}`; b.dataset.kind = 'cut'; b.setAttribute('aria-label', '剪开鬼网（E）'); }
      if (b && !cut && b.dataset.kind === 'cut') { C.act = '__'; } // let dive_pals relabel it next frame
    }
    return r;
  });
  wrap('_drawOverlays', function (o, a) { const r = o.apply(this, a); this._wgOverlay(a[0]); return r; });

  Object.assign(P, {
    _wgEnter() {
      this.wg = null; this.hudEl?.classList.remove('bub-cut');
      if (this.world.zone !== 'ocean') return;
      const w = this.world, b = BubbleSkill.st(this.gs);
      // a shelf spot the basic suit reaches: floor close to 1150 px (≈ 29 m)
      let bx = 900, bd = 1e9;
      for (let x = 700; x <= 1600; x += 20) { const d = Math.abs(w.floorAt(x) - 1150) + Math.abs(x - 1000) * 0.15; if (d < bd) { bd = d; bx = x; } }
      const fl = w.floorAt(bx), cy = Math.min(fl - 72, 1180);
      const tangled = b.stage === 'none';
      this.wg = {
        x: bx + 240, y: Math.max(380, cy - 250), by: 0, dir: -1, turn: -1, ph: Math.random() * 6, mouth: 0,
        calf: { x: bx, y: cy, vx: 0, vy: 0, dir: 1, turn: 1, ph: 0, tangled, cuts: 0, freeT: 0, wig: 0 },
        anchor: { x: bx - 110, y: w.floorAt(bx - 110) },
        fx: [], announced: false, said: false, met: false, songT: 4, demo: null,
      };
      this.wg.by = this.wg.y;
      if (!tangled) { this.wg.calf.x = this.wg.x - 150; this.wg.calf.y = this.wg.y + 90; }
    },
    _wgCanCut() {
      const g = this.wg; if (!g || !g.calf.tangled || !this.charged || this.black || this.ride) return false;
      return Math.hypot(this.cat.x - g.calf.x, this.cat.y - g.calf.y) < 140;
    },
    _wgCut() {
      const g = this.wg, c = this.cat, k = g.calf;
      if (!k.tangled) return false;
      k.cuts++; k.wig = 1;
      c.facing = k.x >= c.x ? 1 : -1; c.vx *= 0.3; c.vy *= 0.3;
      c.act = { k: 'reach', t: 0, dur: 0.5 }; c.expr = { k: 'pet', t: 0.8 };
      BubbleSfx.snip(); this._btnPulse?.('act');
      const bx = k.x - 75 + (k.cuts - 0.5) * 30;
      for (let i = 0; i < 6; i++) g.fx.push({ k: 'fiber', x: bx + (Math.random() - 0.5) * 20, y: k.y + (Math.random() - 0.5) * 60, vx: (Math.random() - 0.5) * 30, vy: 10 + Math.random() * 30, a: Math.random() * 6, va: (Math.random() - 0.5) * 4, t: 0, life: 2.2 });
      this._floater(`咔嚓！${k.cuts}/${WG_CUTS}`, bx, k.y - 58 - (k.cuts % 2) * 22, '#ffe3a3', 16, 1.2, true);
      if (k.cuts >= WG_CUTS) this._wgFree();
      return true;
    },
    _wgFree() {
      const g = this.wg, k = g.calf, b = BubbleSkill.st(this.gs);
      k.tangled = false; k.freeT = 0.001; k.vx = 120; k.vy = -160;
      if (b.stage === 'none') b.stage = 'photos';
      b.rescued = true;
      g.fx.push({ k: 'ring', x: k.x, y: k.y, r: 40, t: 0, life: 0.8 });
      this._hearts?.(k.x, k.y - 30, 8); this._sparkle(k.x, k.y, 18, '#bff4ff');
      this._floater('小鲸自由啦！', k.x, k.y - 80, '#ffe08a', 19, 2, true);
      BubbleSfx.song(1.2); DiveSfx.newSpecies?.();
      this.cat.expr = { k: 'proud', t: 3 };
      Game._requestAutosave?.();
      GameBus.emit('bubble:rescue');
      setTimeout(() => {
        if (!this._isLive() || typeof StoryTalk === 'undefined') return;
        StoryTalk.play(WG_LINES.rescue, { kicker: '潜水技能 · 鲸婆婆的泡泡网 1/3', left: 'whalegran', ok: `${icon('camera', 18)}去拍小鱼`,
          onDone: () => { Game.notify(`任务更新：拍 ${BUB.photosNeed} 种近海、珊瑚礁的小鱼给鲸婆婆看（任务日志）`, 'info'); try { V3HAch.check(); } catch (e) { /* */ } } });
      }, 1700);
    },

    /* ---------- per frame ---------- */
    _wgUpdate(dt) {
      const g = this.wg; if (!g) return;
      const c = this.cat, b = BubbleSkill.st(this.gs), t = this.t, k = g.calf, w = this.world;
      g.ph += dt;
      // a story beat waiting? announce once you're under
      if (this.charged && !g.announced) {
        g.announced = true;
        if (b.stage === 'none') { this._warn('远处传来低沉的鲸歌……好像有谁被困住了（往右下方游）', 5); BubbleSfx.song(0.8); }
        else if (b.stage === 'show') this._warn('鲸婆婆在等你的照片——游过去找她吧', 4);
        else if (b.stage === 'spiral') this._warn('鲸婆婆在唱歌叫你——她有新本事要教', 4);
      }
      // her song now and then (louder when close)
      const dist = Math.hypot(c.x - g.x, c.y - g.y);
      if (this.charged && (g.songT -= dt) <= 0) {
        g.songT = 13 + Math.random() * 8;
        if (dist < 1500) { BubbleSfx.song(Math.max(0.25, 1 - dist / 1500)); for (let i = 0; i < 3; i++) g.fx.push({ k: 'note', x: g.x + g.dir * this._wgL() * 0.25, y: g.y - 40, vx: (Math.random() - 0.5) * 20, vy: -30, t: -i * 0.5, life: 2.6, ch: i % 2 ? '♫' : '♪' }); }
      }
      // her: hover, or the demo orbit during the lesson
      const D = this.bub && this.bub.cut;
      if (D && D.wg) {
        D.t += dt;
        const u = D.t, cx = D.cx, cy = D.cy;
        const a = u * 1.6, tx = D.gx + Math.cos(a) * 34, ty = D.gy + Math.sin(a) * 12; // a slow loop under the school, still facing the cat
        g.dir = c.x < g.x ? -1 : 1; g.turn += (g.dir - g.turn) * Math.min(1, dt * 3);
        g.x += (tx - g.x) * Math.min(1, dt * 1.5); g.y += (ty - g.y) * Math.min(1, dt * 1.5);
        this._wgDemo(dt, D);
      } else {
        const want = c.x < g.x ? -1 : 1; // she turns to watch the cat (slowly)
        if (dist < 900) g.dir = want;
        g.turn += (g.dir - g.turn) * Math.min(1, dt * 2.6);
        g.y = g.by + Math.sin(g.ph * 0.4) * 12;
      }
      g.mouth = Math.max(0, g.mouth - dt * 1.5);
      // the calf: struggling in the net, or playing around grandma
      k.ph += dt; k.wig = Math.max(0, k.wig - dt * 1.5);
      if (k.tangled) {
        if (Math.sin(t * 0.9) > 0.92) k.wig = Math.max(k.wig, 0.6);
        if (Math.random() < dt * 1.5) this.particles.push({ k: 'bub', x: k.x + WG_CALF_L * 0.25, y: k.y - 18, vx: 0, vy: -30, r: 1.4 + Math.random() * 2, life: 3, max: 3, ph: Math.random() * 6, d: 0 });
      } else {
        const a = k.ph * 0.55, tx = g.x + Math.cos(a) * this._wgL() * 0.62, ty = g.y + 80 + Math.sin(a * 1.3) * 50;
        const ax = (tx - k.x) * 1.6, ay = (ty - k.y) * 1.6;
        k.vx += (ax - k.vx) * Math.min(1, dt * 1.2); k.vy += (ay - k.vy) * Math.min(1, dt * 1.2);
        k.x += k.vx * dt; k.y += k.vy * dt;
        k.y = Math.min(k.y, w.floorAt(k.x) - 60);
        if (Math.abs(k.vx) > 12) k.dir = k.vx > 0 ? 1 : -1;
        k.turn += (k.dir - k.turn) * Math.min(1, dt * 3);
        if (k.freeT > 0) { k.freeT += dt; if (k.freeT < 3 && Math.random() < dt * 8) this._hearts?.(k.x, k.y - 20, 1); }
      }
      // fx
      for (const f of g.fx) {
        f.t += dt; if (f.t < 0) continue;
        if (f.k === 'fiber') { f.x += f.vx * dt; f.y += f.vy * dt; f.a += f.va * dt; f.vx *= Math.exp(-dt); }
        else if (f.k === 'note') { f.x += (f.vx + Math.sin(f.t * 3) * 14) * dt; f.y += f.vy * dt; }
      }
      g.fx = g.fx.filter(f => f.t < f.life);
      // story beats by proximity
      if (!this.charged || this.black || D || (typeof StoryTalk !== 'undefined' && StoryTalk.open())) return;
      if (dist < WG_TALK_R) {
        if (b.stage === 'photos' && !g.said) {
          g.said = true; g.mouth = 1;
          Story.say?.({ who: 'whalegran', text: _p9fmt(WG_LINES.photosAgain.replace('{n}', b.photos.length)), ms: 4600 });
          BubbleSfx.song(0.6);
        } else if ((b.stage === 'show' || b.stage === 'spiral') && !g.met) { g.met = true; this._wgLesson(b.stage === 'spiral' ? 'spiral' : 'teach'); }
        else if ((b.stage === 'done' || b.stage === 'master') && !g.said && !g.met && typeof NPC !== 'undefined') { // V7-W: after her lessons, a word for you once per dive (NPCS.whalegran.lines)
          g.said = true; g.mouth = 1;
          Story.say?.({ who: 'whalegran', text: NPC.line('whalegran', 'talk'), ms: 4600 });
          BubbleSfx.song(0.5);
        }
      }
    },
    /** V4-Q: her drawn length — the full WG_L, scaled down so she fits a narrow (phone) view (~62% of its width). */
    _wgL() { const vw = this.W / ((this.cam && this.cam.z) || 1); return Math.min(WG_L, Math.max(200, vw * 0.62)); },
    /** The lesson: a letterboxed little scene, then StoryTalk, then the skill. */
    _wgLesson(kind) {
      const g = this.wg, c = this.cat;
      if (this.photo.on) this.toggleCamera(false);
      if (this.bub) this.bub.charging = false;
      g.dir = c.x < g.x ? -1 : 1;
      const cx = g.x + g.dir * this._wgL() * 0.08, cy = g.y - 190; // the little school gathers above her head
      const demo = { wg: true, kind, t: 0, dur: 6.6, cx, cy, gx: g.x, gy: g.y, fish: [], curtain: [], gift: null, emit: 0, cap: 0 };
      for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, r = 60 + Math.random() * 90; demo.fish.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.5, vx: 0, vy: 0, ph: Math.random() * 6, s: 1.1 + Math.random() * 0.5 }); }
      this.bub.cut = demo;
      this.hudEl?.classList.add('bub-cut'); this._coarse = false; // a clean frame: no action buttons / joystick ring
      c.expr = { k: 'curious', t: 3 };
      BubbleSfx.song(1);
      GameBus.emit('bubble:lesson', kind);
    },
    _wgDemo(dt, D) {
      const g = this.wg, c = this.cat, u = D.t;
      // fish: loose → swirling ball as the curtain closes
      const tight = Math.min(1, Math.max(0, (u - 1) / 2.6));
      for (const m of D.fish) {
        m.ph += dt;
        const a = m.ph * (0.8 + tight * 2.4), r = (1 - tight) * 110 + 28;
        const tx = D.cx + Math.cos(a + m.s * 4) * r * (0.6 + 0.4 * Math.sin(m.s * 7)), ty = D.cy + Math.sin(a * 1.3 + m.s * 3) * r * 0.4;
        m.vx += ((tx - m.x) * 3 - m.vx) * Math.min(1, dt * 3); m.vy += ((ty - m.y) * 3 - m.vy) * Math.min(1, dt * 3);
        m.x += m.vx * dt; m.y += m.vy * dt;
      }
      // the curtain: rising bubbles from her blowhole, on a ring around the school
      if (u > 0.8 && u < 4.4 && (D.emit -= dt) <= 0) {
        D.emit = 0.03;
        const a = u * 2.2;
        for (const da of [0, Math.PI]) D.curtain.push({ a: a + da, R: 140 + Math.random() * 24, y: D.cy + 120, vy: -60 - Math.random() * 30, r: 4 + Math.random() * 8, t: 0, ph: Math.random() * 6, life: 3.2 });
        if (Math.random() < 0.3) DiveSfx.pop?.();
        g.mouth = 0.3;
      }
      for (const q of D.curtain) { q.t += dt; q.a += dt * 0.3; q.R *= Math.exp(-dt * 0.2); q.y += q.vy * dt; }
      D.curtain = D.curtain.filter(q => q.t < q.life);
      // a gift: one little fish wrapped in a big bubble floats over to the cat
      if (u > 4.3 && !D.gift) { const m = D.fish.pop(); D.gift = { x: m.x, y: m.y, r: 26, m, t: 0 }; BubbleSfx.wrap(); g.mouth = 1; }
      if (D.gift && !D.gift.done) {
        const G = D.gift; G.t += dt;
        const mx = this._mouth().x, my = c.y - 50;
        G.x += (mx - G.x) * Math.min(1, dt * 1.8); G.y += (my - G.y) * Math.min(1, dt * 1.8) + Math.sin(G.t * 3) * 0.4;
        if (G.t > 1.6) { G.done = true; this._hearts?.(G.x, G.y, 7); this.bub.fx.push({ k: 'ring', x: G.x, y: G.y, r: G.r, t: 0, life: 0.5 }); BubbleSfx.pop(); c.expr = { k: 'happy', t: 2.4 }; }
      }
      if (u >= D.dur) this._wgLessonEnd(D);
    },
    _wgLessonEnd(D) {
      this.bub.cut = null;
      this.hudEl?.classList.remove('bub-cut'); delete this._coarse;
      const kind = D.kind;
      const lines = kind === 'spiral' ? WG_LINES.spiral : WG_LINES.teach;
      const finish = () => {
        const b = BubbleSkill.st(this.gs);
        if (kind === 'spiral') { b.lv = 3; b.stage = 'master'; Game.notify('🫧 学会了「泡泡螺旋」！泡泡网 Lv3：蓄满后多憋一会儿，等光圈变金色再松开', 'achievement'); }
        else { b.unlocked = true; b.lv = Math.max(1, b.lv || 1); b.stage = 'done'; Game.notify('🫧 学会了「泡泡网」！靠近海底按住「泡泡」（B）蓄力，松开吹出', 'achievement'); }
        DiveSfx.diary?.();
        if (this.bub) this.bub.bandT = 4; // show where bubbles can be blown
        this._bubHudSync?.(true);
        try { V3HAch.check(); } catch (e) { /* */ }
        Game._requestAutosave?.();
        GameBus.emit('bubble:learned', b.lv);
      };
      if (typeof StoryTalk === 'undefined') { finish(); return; }
      StoryTalk.play(lines, { kicker: kind === 'spiral' ? '潜水技能 · 泡泡螺旋' : '潜水技能 · 鲸婆婆的泡泡网 3/3', left: 'whalegran', ok: `${icon('bubble', 18)}${kind === 'spiral' ? '学会泡泡螺旋' : '学会泡泡网'}`, onDone: finish });
    },
    /** Camera focus during the lesson. */
    _wgFocus() { const D = this.bub && this.bub.cut; return D && D.wg ? { x: (D.cx * 2 + this.cat.x) / 3, y: D.cy + 150 } : null; },

    /* ---------- drawing ---------- */
    _drawWhales(ctx, x0, x1) {
      const g = this.wg; if (!g) return;
      const t = this.t, k = g.calf, b = BubbleSkill.st(this.gs);
      const vis = (x, r) => x + r > x0 && x - r < x1;
      // calf behind grandma when free; the net calf on its own
      const drawCalf = () => {
        if (!vis(k.x, WG_CALF_L)) return;
        WhaleArt.draw(ctx, k.x, k.y, { L: WG_CALF_L, dir: k.turn, t, ph: k.ph * (k.tangled ? 0.4 : 1), calf: true, mood: k.tangled ? 'sad' : 'happy', wiggle: k.wig, tilt: k.tangled ? 0.12 : Math.max(-0.3, Math.min(0.3, k.vy / 400)) * k.dir });
        if (k.tangled) WhaleArt.net(ctx, k.x, k.y, g.anchor.x, g.anchor.y, k.cuts, t);
      };
      if (!k.tangled) drawCalf();
      const GL = this._wgL(); // V4-Q: fits phone screens
      if (vis(g.x, GL)) {
        const mood = k.tangled ? 'worried' : (this.bub && this.bub.cut) || g.mouth > 0.5 ? 'happy' : 'kind';
        WhaleArt.draw(ctx, g.x, g.y, { L: GL, dir: g.turn, t, ph: g.ph, mood, mouth: g.mouth * 0.6 });
        // a little sparkle of attention when she has something to say
        if (['show', 'spiral'].includes(b.stage) && !g.met) {
          const sx = g.x + g.turn * GL * 0.1, sy = g.y - GL * 0.2 - 10 + Math.sin(t * 3) * 4;
          ctx.save(); ctx.font = `900 26px ${_DV_FONT}`; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(7,22,36,.7)'; ctx.fillStyle = '#ffe08a';
          ctx.strokeText('♪', sx, sy); ctx.fillText('♪', sx, sy); ctx.restore();
        }
      }
      if (k.tangled) drawCalf();
      // demo: curtain + little school + gift
      const D = this.bub && this.bub.cut;
      if (D && D.wg) {
        const lite = Quality.level === '低';
        for (const pass of [0, 1]) for (const q of D.curtain) { const front = Math.sin(q.a) > 0; if (front !== !!pass) continue; BubbleArt.draw(ctx, D.cx + Math.cos(q.a) * q.R, q.y + Math.sin(q.a) * q.R * 0.3, q.r * (front ? 1 : 0.75), t, q.ph, Math.min(1, (1 - q.t / q.life) * 2) * (front ? 0.95 : 0.5), lite); }
        const body = '#ffd45a', fin = '#3f7fd8';
        for (const m of D.fish) this._wgMini(ctx, m.x, m.y, m.vx >= 0 ? 1 : -1, m.s, m.ph, body, fin);
        const G = D.gift; if (G && !G.done) { this._wgMini(ctx, G.x, G.y, 1, 1.5, t, body, fin); BubbleArt.draw(ctx, G.x, G.y, G.r, t, 0, 1, lite); }
      }
      // fibres, notes
      for (const f of g.fx) {
        if (f.t < 0) continue;
        const a = Math.max(0, 1 - f.t / f.life);
        if (f.k === 'fiber') { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a); ctx.strokeStyle = `rgba(170,190,150,${a.toFixed(3)})`; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-7, 0); ctx.quadraticCurveTo(0, 4, 7, 0); ctx.stroke(); ctx.restore(); }
        else if (f.k === 'note') { ctx.save(); ctx.globalAlpha = Math.min(1, a * 1.6); ctx.font = `800 22px ${_DV_FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#cfefff'; ctx.fillText(f.ch, f.x, f.y); ctx.restore(); }
        else if (f.k === 'ring') { ctx.strokeStyle = `rgba(200,245,255,${a.toFixed(3)})`; ctx.lineWidth = 3 * a; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 + (1 - a) * 2), 0, Math.PI * 2); ctx.stroke(); }
      }
    },
    _wgMini(ctx, x, y, d, k, ph, body, fin) {
      const wag = Math.sin(this.t * 12 + ph) * 0.35;
      ctx.save(); ctx.translate(x, y); ctx.scale(d * k, k);
      ctx.fillStyle = fin; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-12, -4 + wag * 3); ctx.lineTo(-12, 4 + wag * 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, 0, 8, 3.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = fin; ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.ellipse(0, -1.6, 6, 1.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#17203a'; ctx.beginPath(); ctx.arc(4.6, -0.6, 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    },
    /** Screen space: letterbox + caption during the lesson; an edge arrow toward her when a story beat waits. */
    _wgOverlay(ctx) {
      const g = this.wg; if (!g) return;
      const W = this.W, H = this.H, t = this.t, D = this.bub && this.bub.cut;
      if (D && D.wg) {
        const k = Math.min(1, D.t / 0.6, Math.max(0, (D.dur - D.t) / 0.5)), bh = Math.round(Math.min(90, H * 0.11) * k);
        ctx.fillStyle = 'rgba(3,10,18,0.92)'; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh);
        if (k > 0.6) {
          const cap = D.t < 1.6 ? '鲸婆婆：「看好了，孩子——」' : D.t < 4.3 ? '她在鱼群底下转圈吐泡泡，泡泡帘子把小鱼圈在中间' : '「来，这个泡泡送给你。」';
          ctx.save(); ctx.globalAlpha = (k - 0.6) / 0.4; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const fs = W < 500 ? 14 : 17;
          ctx.font = `800 ${fs - 4}px ${_DV_FONT}`; ctx.fillStyle = '#ffe08a'; ctx.fillText(`🫧 ${D.kind === 'spiral' ? '泡泡螺旋' : '鲸婆婆的泡泡网'}`, W / 2, H - bh * 0.7);
          ctx.font = `700 ${fs}px ${_DV_FONT}`; ctx.fillStyle = '#e8f6fa'; ctx.fillText(cap, W / 2, H - bh * 0.34, W - 24);
          ctx.restore();
        }
        return;
      }
      const b = BubbleSkill.st(this.gs);
      const need = this.charged && !this.black && ((b.stage === 'none' && g.calf.tangled) || (['show', 'spiral'].includes(b.stage) && !g.met));
      if (!need) return;
      const tx = b.stage === 'none' ? g.calf.x : g.x, ty = b.stage === 'none' ? g.calf.y : g.y;
      const cam = this.cam, z = cam.z, sx = (tx - cam.x) * z + W / 2, sy = (ty - cam.y) * z + H / 2, m = 46;
      if (sx > m && sx < W - m && sy > m && sy < H - m) return;
      const cx = W / 2, cy = H / 2, ang = Math.atan2(sy - cy, sx - cx);
      const s = Math.min((W / 2 - m) / Math.abs(Math.cos(ang) || 1e-3), (H / 2 - m) / Math.abs(Math.sin(ang) || 1e-3));
      const ax = cx + Math.cos(ang) * s, ay = cy + Math.sin(ang) * s, a = 0.65 + 0.35 * Math.sin(t * 4);
      ctx.save(); ctx.translate(ax, ay);
      ctx.fillStyle = `rgba(10,30,50,${(0.55 * a).toFixed(3)})`; ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
      ctx.font = `900 20px ${_DV_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = `rgba(200,240,255,${a.toFixed(3)})`; ctx.fillText('♪', 0, 1);
      ctx.rotate(ang); ctx.fillStyle = `rgba(255,224,138,${a.toFixed(3)})`; ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(24, -8); ctx.lineTo(24, 8); ctx.closePath(); ctx.fill();
      ctx.restore();
    },
  });
}
