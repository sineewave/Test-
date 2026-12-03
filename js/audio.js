'use strict';
// AquaWorld — AudioManager
/* ============================================
   AUDIO MANAGER
   Web Audio API — 程序生成音效 + 背景音乐
   无需任何音频文件，开箱即用
   ============================================ */
const AudioManager = {
  _ctx: null, _master: null, _sfx: null, _music: null,
  enabled: true, musicEnabled: true,
  _scene: 'tank', _musicTimer: null,

  // C大调五声 tank ambient (sparse long notes)
  _TANK: [65.4,98.0,130.8,146.8,164.8,196.0,220.0,261.6,293.7,329.6,392.0,440.0],
  // C小调五声 fishing rhythm (shorter staccato)
  _FISH: [65.4,77.8,87.3,98.0,116.5,130.8,155.6,174.6,196.0,233.1,261.6,311.1],

  init() {
    try {
      const s=JSON.parse(localStorage.getItem('aquaworld_audio')||'{}');
      this.enabled=s.enabled!==false; this.musicEnabled=s.musicEnabled!==false;
    } catch {}
  },

  _gc() {
    if (this._ctx) { if(this._ctx.state==='suspended')this._ctx.resume(); return this._ctx; }
    if (!this.enabled) return null;
    try {
      this._ctx=new(window.AudioContext||window.webkitAudioContext)();
      this._master=this._ctx.createGain(); this._master.gain.value=0.72; this._master.connect(this._ctx.destination);
      this._sfx=this._ctx.createGain();   this._sfx.gain.value=0.82;    this._sfx.connect(this._master);
      this._music=this._ctx.createGain(); this._music.gain.value=0.28;  this._music.connect(this._master);
      return this._ctx;
    } catch { return null; }
  },

  // 单音调发生器（通用）
  _tone(freq, type, vol, atk, hold, rel, dst, delay=0) {
    const c=this._gc(); if(!c) return;
    const o=c.createOscillator(), g=c.createGain();
    o.type=type; o.frequency.value=freq;
    const t=c.currentTime+delay;
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(vol,t+atk);
    g.gain.setValueAtTime(vol,t+atk+hold);
    g.gain.exponentialRampToValueAtTime(0.0001,t+atk+hold+rel);
    o.connect(g); g.connect(dst||this._sfx); o.start(t); o.stop(t+atk+hold+rel+0.05);
  },

  // ── 音效 ──
  sfxLaunch(ratio=0.5) {
    const c=this._gc(); if(!c) return;
    const o=c.createOscillator(), g=c.createGain(); o.type='sine';
    const t=c.currentTime;
    o.frequency.setValueAtTime(350+ratio*120,t); o.frequency.exponentialRampToValueAtTime(160,t+0.2);
    g.gain.setValueAtTime(0.26,t); g.gain.exponentialRampToValueAtTime(0.0001,t+0.22);
    o.connect(g); g.connect(this._sfx); o.start(t); o.stop(t+0.25);
  },
  sfxPop()  { this._tone(820,'sine',0.14,0.004,0.01,0.1); },
  sfxCatch() { [523.25,659.25,783.99].forEach((f,i)=>this._tone(f,'sine',0.28,0.04,0.12,0.3,null,i*0.09)); },
  sfxCoin()  { [1046.5,1318.5].forEach((f,i)=>this._tone(f,'triangle',0.2,0.01,0.05,0.3,null,i*0.07)); },
  sfxBreed() { [392,493.9,587.3,783.99,1046.5].forEach((f,i)=>this._tone(f,'triangle',0.17,0.04,0.14,0.4,null,i*0.1)); },
  sfxAchievement() {
    [523.25,659.25,783.99,1046.5,1318.5].forEach((f,i)=>this._tone(f,'square',0.09,0.02,0.1,0.35,null,i*0.08));
    setTimeout(()=>[1568,1976,2637].forEach((f,i)=>this._tone(f,'sine',0.13,0.01,0.06,0.28,null,i*0.07)),460);
  },
  sfxToTank() {
    const c=this._gc(); if(!c) return;
    const len=Math.floor(c.sampleRate*0.12), buf=c.createBuffer(1,len,c.sampleRate), d=buf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,1.8);
    const src=c.createBufferSource(), filt=c.createBiquadFilter(), g=c.createGain();
    src.buffer=buf; filt.type='bandpass'; filt.frequency.value=560; filt.Q.value=1.2;
    g.gain.value=0.3; src.connect(filt); filt.connect(g); g.connect(this._sfx); src.start();
    this._tone(200,'sine',0.18,0.01,0.04,0.22);
  },
  sfxSell()   { [880,1108.7,1396.9].forEach((f,i)=>this._tone(f,'triangle',0.15,0.01,0.06,0.24,null,i*0.055)); },
  sfxButton() { this._tone(880,'sine',0.1,0.005,0.01,0.08); },

  // ── 背景音乐 ──
  _nextNote() {
    if(!this.musicEnabled||!this.enabled) return;
    const c=this._gc(); if(!c) return;
    const tank=this._scene==='tank', scale=tank?this._TANK:this._FISH;
    const rnd=a=>a[Math.floor(Math.random()*a.length)];
    if(tank) {
      this._tone(rnd(scale),'sine',0.11,1.0,1.5,2.5,this._music);
      if(Math.random()<0.45) this._tone(rnd(scale),'sine',0.07,0.8,1.2,2.0,this._music,0.4);
      this._musicTimer=setTimeout(()=>this._nextNote(), 2800+Math.random()*4200);
    } else {
      const bass=scale[Math.floor(Math.random()*4)], mel=scale[4+Math.floor(Math.random()*(scale.length-4))];
      this._tone(bass,'triangle',0.17,0.04,0.2,0.35,this._music);
      this._tone(mel, 'sine',    0.11,0.04,0.15,0.3, this._music,0.22);
      if(Math.random()<0.55) this._tone(scale[4+Math.floor(Math.random()*(scale.length-4))],'sine',0.09,0.04,0.12,0.28,this._music,0.55);
      this._musicTimer=setTimeout(()=>this._nextNote(), 750+Math.random()*1050);
    }
  },

  switchScene(scene) {
    this._scene=scene;
    if(this._musicTimer){clearTimeout(this._musicTimer);this._musicTimer=null;}
    if(!this.enabled||!this.musicEnabled) return;
    setTimeout(()=>this._nextNote(), 700);
  },

  toggle() {
    this.enabled=!this.enabled;
    if(!this.enabled){if(this._musicTimer)clearTimeout(this._musicTimer);if(this._ctx)this._ctx.suspend();}
    else{if(this._ctx)this._ctx.resume(); this.switchScene(this._scene);}
    this._save(); return this.enabled;
  },

  toggleMusic() {
    this.musicEnabled=!this.musicEnabled;
    if(!this.musicEnabled){if(this._musicTimer)clearTimeout(this._musicTimer);}
    else this.switchScene(this._scene);
    this._save(); return this.musicEnabled;
  },

  _save() { localStorage.setItem('aquaworld_audio',JSON.stringify({enabled:this.enabled,musicEnabled:this.musicEnabled})); },
};
