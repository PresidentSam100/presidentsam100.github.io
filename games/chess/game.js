
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  // (the pawn with ︎: a phone may otherwise draw it, alone of the set, as an emoji)
  const FILLED = { k:"♚",q:"♛",r:"♜",b:"♝",n:"♞",p:"♟︎" };
  const VAL = { p:1,n:3,b:3,r:5,q:9,k:0 };
  const idx = (G,r,c) => r*G.dim+c;
  const rc  = (G,i) => [ (i/G.dim)|0, i%G.dim ];

  // ============================================================ sound
  let actx=null;
  function ac(){ if(!actx){ try{ actx=new (window.AudioContext||window.webkitAudioContext)(); }catch(e){} } if(actx&&actx.state==="suspended")actx.resume(); return actx; }
  function blip(f,dur,type,vol){ const a=ac(); if(!a)return; const t=a.currentTime,o=a.createOscillator(),g=a.createGain();
    o.type=type||"sine"; o.frequency.value=f; g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(vol||.18,t+.008);
    g.gain.exponentialRampToValueAtTime(.0001,t+dur); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+dur+.03); }
  function noise(dur,vol){ const a=ac(); if(!a)return; const n=Math.max(1,(a.sampleRate*dur)|0),buf=a.createBuffer(1,n,a.sampleRate),d=buf.getChannelData(0);
    for(let i=0;i<n;i++) d[i]=(Math.random()*2-1)*(1-i/n); const s=a.createBufferSource(); s.buffer=buf;
    const bp=a.createBiquadFilter(); bp.type="lowpass"; bp.frequency.value=900; const g=a.createGain(); g.gain.value=vol||.25;
    s.connect(bp).connect(g).connect(a.destination); s.start(); }
  const SFX={ move:()=>blip(300,.06,"sine",.16), capture:()=>{noise(.12,.3);blip(180,.09,"square",.12);},
    castle:()=>{blip(320,.07,"sine",.14);setTimeout(()=>blip(420,.07,"sine",.14),70);},
    check:()=>{blip(660,.12,"triangle",.2);setTimeout(()=>blip(880,.12,"triangle",.18),90);},
    promote:()=>[523,659,784,1047].forEach((f,i)=>setTimeout(()=>blip(f,.14,"triangle",.18),i*80)),
    out:()=>[392,294,233].forEach((f,i)=>setTimeout(()=>blip(f,.18,"sawtooth",.18),i*120)),
    win:()=>[523,659,784,1047].forEach((f,i)=>setTimeout(()=>blip(f,.18,"triangle",.2),i*120)),
    draw:()=>{blip(440,.2,"sine",.16);setTimeout(()=>blip(440,.3,"sine",.14),180);} };

  // ============================================================ engine (pure)
  function pawnCaps(G,r,c,o){ const [dr,dc]=G.pawnDir[o]; return [[r+dr+dc,c+dc-dr],[r+dr-dc,c+dc+dr]]; }

  // A live king is never captured (it's mated instead); a frozen one, left
  // on the board by a checkmated army (the "frozen pieces" rule), is just a
  // blocker like the rest of that army, so it can be taken.
  const takeable=(tp,col)=> tp.o!==col && (tp.t!=="k" || tp.dead);
  function genPseudo(G,b,i){
    const p=b[i]; if(!p||p.dead) return [];
    const col=p.o,type=p.t,[r,c]=rc(G,i),out=[];
    const push=(r2,c2,extra)=>{ if(!G.valid(r2,c2)) return false; const t=idx(G,r2,c2),tp=b[t];
      if(tp){ if(takeable(tp,col)) out.push(Object.assign({from:i,to:t,cap:true},extra)); return false; }
      out.push(Object.assign({from:i,to:t},extra)); return true; };
    const slide=(dirs)=>{ for(const [dr,dc] of dirs){ let nr=r+dr,nc=c+dc; while(push(nr,nc)){ nr+=dr; nc+=dc; } } };
    const DIAG=[[-1,-1],[-1,1],[1,-1],[1,1]], ORTH=[[-1,0],[1,0],[0,-1],[0,1]];
    if(type==="p"){
      const [dr,dc]=G.pawnDir[col], fr=r+dr, fc=c+dc;
      if(G.valid(fr,fc) && !b[idx(G,fr,fc)]){
        addPawn(out,i,idx(G,fr,fc), G.pawnPromo(col,fr,fc));
        const sr=r+2*dr, sc=c+2*dc;
        if(G.pawnStart(col,r,c) && G.valid(sr,sc) && !b[idx(G,sr,sc)]) out.push({from:i,to:idx(G,sr,sc),dbl:true});
      }
      for(const [nr,nc] of pawnCaps(G,r,c,col)){
        if(!G.valid(nr,nc)) continue; const t=idx(G,nr,nc), tp=b[t];
        if(tp && takeable(tp,col)) addPawn(out,i,t, G.pawnPromo(col,nr,nc), true);
        else if(G.ep && t===G.ep.sq && b[G.ep.victim] && b[G.ep.victim].o!==col) out.push({from:i,to:t,ep:true,cap:true});
      }
    } else if(type==="n"){ for(const [dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) push(r+dr,c+dc); }
    else if(type==="b"){ slide(DIAG); }
    else if(type==="r"){ slide(ORTH); }
    else if(type==="q"){ slide(DIAG); slide(ORTH); }
    else if(type==="k"){
      for(const [dr,dc] of DIAG.concat(ORTH)) push(r+dr,c+dc);
      if(G.hasCastle && G.castle){
        const home = col==="w"?7:0;
        if(r===home && c===4 && !attacked(G,b,i,col)){
          if(G.castle[col+"k"] && !b[idx(G,home,5)] && !b[idx(G,home,6)] && cell(G,b,home,7,col,"r")
             && !attacked(G,b,idx(G,home,5),col) && !attacked(G,b,idx(G,home,6),col)) out.push({from:i,to:idx(G,home,6),castle:"k"});
          if(G.castle[col+"q"] && !b[idx(G,home,3)] && !b[idx(G,home,2)] && !b[idx(G,home,1)] && cell(G,b,home,0,col,"r")
             && !attacked(G,b,idx(G,home,3),col) && !attacked(G,b,idx(G,home,2),col)) out.push({from:i,to:idx(G,home,2),castle:"q"});
        }
      }
    }
    return out;
  }
  function cell(G,b,r,c,o,t){ const p=b[idx(G,r,c)]; return p && p.o===o && p.t===t && !p.dead; }
  function addPawn(out,from,to,promo,cap){ if(promo) out.push({from,to,promo:true,cap:!!cap}); else out.push({from,to,cap:!!cap}); }

  // is square t attacked by any live enemy of defCol?  (att optional: only that owner)
  function attacked(G,b,t,defCol,att){
    const [r,c]=rc(G,t);
    const foe=(p,types)=>p&&!p.dead&&p.o!==defCol&&(!att||p.o===att)&&types.indexOf(p.t)>=0;
    // pawns: check the 4 diagonal neighbours; an enemy pawn there attacks t if t is one of its capture squares
    for(const [dr,dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]){
      if(!G.valid(r+dr,c+dc)) continue; const p=b[idx(G,r+dr,c+dc)];
      if(p&&!p.dead&&p.t==="p"&&p.o!==defCol&&(!att||p.o===att)){
        for(const [ar,acc] of pawnCaps(G,r+dr,c+dc,p.o)) if(ar===r&&acc===c) return true;
      }
    }
    for(const [dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]])
      if(G.valid(r+dr,c+dc) && foe(b[idx(G,r+dr,c+dc)],["n"])) return true;
    for(const [dr,dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]])
      if(G.valid(r+dr,c+dc) && foe(b[idx(G,r+dr,c+dc)],["k"])) return true;
    const ray=(dirs,types)=>{ for(const [dr,dc] of dirs){ let nr=r+dr,nc=c+dc;
      while(G.valid(nr,nc)){ const p=b[idx(G,nr,nc)]; if(p){ if(foe(p,types)) return true; break; } nr+=dr; nc+=dc; } } return false; };
    if(ray([[-1,0],[1,0],[0,-1],[0,1]],["r","q"])) return true;
    if(ray([[-1,-1],[-1,1],[1,-1],[1,1]],["b","q"])) return true;
    return false;
  }
  function kingSq(G,b,col){ for(let i=0;i<b.length;i++){ const p=b[i]; if(p&&p.o===col&&p.t==="k"&&!p.dead) return i; } return -1; }
  function inCheck(G,b,col){ const k=kingSq(G,b,col); return k>=0 && attacked(G,b,k,col); }

  function applyTo(G,b,m,promoType){
    const nb=b.slice(); const p=nb[m.from], col=p.o;
    nb[m.to]= m.promo ? {o:col,t:(promoType||"q"),dead:false} : p;
    nb[m.from]=null;
    if(m.ep) nb[G.ep.victim]=null;
    if(m.castle){ const [hr]=rc(G,m.from); if(m.castle==="k"){ nb[idx(G,hr,5)]=nb[idx(G,hr,7)]; nb[idx(G,hr,7)]=null; }
                  else { nb[idx(G,hr,3)]=nb[idx(G,hr,0)]; nb[idx(G,hr,0)]=null; } }
    return nb;
  }
  function legalFor(G,i){ const p=G.board[i]; if(!p||p.dead||p.o!==G.turn) return [];
    return genPseudo(G,G.board,i).filter(m => !inCheck(G, applyTo(G,G.board,m,"q"), p.o)); }
  function anyLegal(G,col){ for(let i=0;i<G.board.length;i++){ const p=G.board[i];
      if(p&&!p.dead&&p.o===col){ const ms=genPseudo(G,G.board,i); for(const m of ms) if(!inCheck(G,applyTo(G,G.board,m,"q"),col)) return true; } } return false; }
  function aliveOwners(G){ return G.order.filter(o=>G.players[o].alive); }

  // ============================================================ setup
  function make2P(){
    const dim=8, board=new Array(64).fill(null), back=["r","n","b","q","k","b","n","r"];
    for(let c=0;c<8;c++){ board[c]={o:"b",t:back[c],dead:false}; board[8+c]={o:"b",t:"p",dead:false};
      board[48+c]={o:"w",t:"p",dead:false}; board[56+c]={o:"w",t:back[c],dead:false}; }
    return { mode:2, dim, valid:(r,c)=>r>=0&&r<8&&c>=0&&c<8, board,
      players:{ w:{name:"White",color:"#fbf2e2",alive:true}, b:{name:"Black",color:"#2a211a",alive:true} },
      order:["w","b"], turn:"w", pawnDir:{ w:[-1,0], b:[1,0] },
      pawnStart:(o,r)=> o==="w"?r===6:r===1, pawnPromo:(o,r)=> o==="w"?r===0:r===7,
      hasCastle:true, castle:{wk:true,wq:true,bk:true,bq:true}, ep:null, last:null, over:false, winner:null,
      ending:1, sel:-1, legal:[], history:[], capList:[],
      halfmove:0, positions:[],   // (the draw rules: half-moves since a capture or pawn move, and every position so far)
      sans:[], result:null,       // (the move log: each move as { col, san }, and "1-0" / "0-1" / "½-½" once it's over)
      opening:null };             // (and the named opening its moves have reached: buildOpenings())
  }
  function make4P(ending){
    const dim=14, board=new Array(dim*dim).fill(null), back=["r","n","b","q","k","b","n","r"];
    const valid=(r,c)=> r>=0&&r<dim&&c>=0&&c<dim && !((r<3||r>10)&&(c<3||c>10));
    const set=(r,c,o,t)=> board[r*dim+c]={o,t,dead:false};
    for(let k=0;k<8;k++){ set(13,3+k,"r",back[k]); set(12,3+k,"r","p");      // Red bottom
                          set(0,3+k,"y",back[k]); set(1,3+k,"y","p");        // Yellow top
                          set(3+k,0,"b",back[k]); set(3+k,1,"b","p");        // Blue left
                          set(3+k,13,"g",back[k]); set(3+k,12,"g","p"); }    // Green right
    return { mode:4, dim, valid, board,
      players:{ r:{name:"Red",color:"#e2574e",alive:true}, b:{name:"Blue",color:"#5a82e6",alive:true},
                y:{name:"Yellow",color:"#e6c63f",alive:true}, g:{name:"Green",color:"#54b96a",alive:true} },
      order:["r","b","y","g"], turn:"r",
      pawnDir:{ r:[-1,0], y:[1,0], b:[0,1], g:[0,-1] },
      pawnStart:(o,r,c)=> o==="r"?r===12 : o==="y"?r===1 : o==="b"?c===1 : c===12,
      pawnPromo:(o,r,c)=> o==="r"?r===0 : o==="y"?r===13 : o==="b"?c===13 : c===0,
      hasCastle:false, castle:null, ep:null, last:null, over:false, winner:null,
      ending:ending, sel:-1, legal:[], history:[], capList:[],
      sans:[], result:null };     // (the move log, as on the 2-player board: { col, san }, and the result in words)
  }

  // ============================================================ controller
  let G=null, flipped=false, pendingPromo=null, endCardTimer=null;
  let setup2 = { opponent:"local", difficulty:"medium", side:"w", base:0, inc:0 }; // last-used 2P setup
  let cpuThinking=false, cpuRequestId=0, worker=null, workerFailed=false;
  let paused=false, pausedClock=null;   // (see the pause, by the wiring)
  const boardEl=$("board"), statusEl=$("status");

  function cap(s){ return s ? s.charAt(0).toUpperCase()+s.slice(1) : s; }
  function modeLabel2P(){
    let s = "2 Players · ";
    s += G.vsCPU ? ("vs CPU ("+cap(G.difficulty)+") · you play "+(G.cpuColor==="w"?"Black":"White")) : "local";
    if(G.clock && G.clock.enabled) s += " · " + Math.round(G.clock.w/60000) + "+" + Math.round(G.clock.inc/1000);
    return s;
  }

  function start(mode, ending, setup){
    paused=false; pausedClock=null;
    cancelCpuThink();
    closePromo();
    clearTimeout(endCardTimer);   // the last game's end card, if it hadn't shown yet
    stopMotion();
    G = mode===4 ? make4P(ending) : make2P();
    if(mode===2){
      const s = setup || setup2; setup2 = s;
      G.vsCPU = s.opponent==="cpu";
      G.difficulty = s.difficulty;
      // s.side is the HUMAN's chosen color: the CPU plays the opposite side.
      const humanSide = s.side==="random" ? (Math.random()<0.5?"w":"b") : s.side;
      G.cpuColor = G.vsCPU ? (humanSide==="w"?"b":"w") : null;
      const baseMs = (s.base|0)*60000;
      G.clock = baseMs>0
        ? { enabled:true, w:baseMs, b:baseMs, inc:(s.inc|0)*1000, running:null, lastTick:Date.now() }
        : { enabled:false, w:0, b:0, inc:0, running:null, lastTick:Date.now() };
      flipped = G.vsCPU && G.cpuColor==="w";
    } else {
      G.vsCPU=false; G.cpuColor=null; G.difficulty=null; G.clock=null;
      flipped=false;
    }
    // (a square by the window's width, and no taller than fitBoard() finds room for)
    boardEl.style.setProperty("--sq", (mode===4 ? "min(6.2vw,40px" : "min(11vw,62px") + ",var(--sqh,999px))");
    boardEl.classList.toggle("four", mode===4);   // (its edge labels: styles.css)
    boardEl.style.gridTemplateColumns = "repeat("+G.dim+", var(--sq))";
    boardEl.style.gridTemplateRows = "repeat("+G.dim+", var(--sq))";
    $("side4").style.display = mode===4 ? "flex" : "none";
    $("flipBtn").style.display = mode===4 ? "none" : "block";
    $("modeLabel").textContent = mode===4
      ? ("4 Players · " + ({1:"first checkmate wins",2:"takeover",3:"frozen pieces"}[ending]))
      : modeLabel2P();
    if(mode===2) G.positions=[posKey()];
    render(); setStatus();
    if(mode===2 && G.clock.enabled) setClockRunning("w");
    if(mode===2 && G.vsCPU && G.turn===G.cpuColor) requestCpuMove();
  }

  // Always use the solid (filled) glyphs and tint them; an outline class added in
  // render() keeps every piece readable on both light and dark squares.
  function glyphOf(p){ return FILLED[p.t]; }
  function lum(hex){ const h=hex.replace("#",""); const s=h.length===3?h.split("").map(x=>x+x).join(""):h;
    const r=parseInt(s.slice(0,2),16), g=parseInt(s.slice(2,4),16), b=parseInt(s.slice(4,6),16);
    return (0.2126*r + 0.7152*g + 0.0722*b) / 255; }

  // ---- A move slides its piece across from the square it left, with Visual
  // FX on or off (where a piece goes is play), castling's rook with it. FX on
  // (RM_ON() is true when it's off) is the lively way: the piece leaves a
  // short trail of fading copies behind it (trails), a capture arcs up to its
  // tray (or, with four players, spins away where it fell), and a king in
  // check pulses (styles.css). FX off is the calm way, at the same pace: the
  // piece glides in a straight line, softly in and out, with no trail, and a
  // capture doesn't fly: it shows in its tray as the move lands (with four
  // players it's simply gone). Undo plays its moves back the same ways
  // (playBack).
  function fxOn(){ return !(window.RM_ON && window.RM_ON()); }
  const SLIDE_MS = 200, FLY_MS = 420, FALL_MS = 320, SLIDE_EASE = "cubic-bezier(.25,.8,.35,1)";
  // the latest motion, while it plays: { paths: [from, to, the piece it
  // travels as] for each piece that slides, ret: a capture coming back,
  // back: an undo playing back, ms, t0 }
  let slide = null;
  const sqAt = (i) => boardEl.querySelector('.sq[data-i="'+i+'"]');
  // The board is rebuilt on every render, often twice for one move, so each
  // render starts the slide again at the point it had reached.
  function playSlide(){
    if(!slide) return;
    const el = performance.now() - slide.t0;
    if(el >= slide.ms){ slide = null; return; }
    const lively = fxOn();
    if(el < SLIDE_MS) for(const [from, to, as] of slide.paths){
      const sqTo = sqAt(to), sqFrom = sqAt(from), pc = sqTo && sqTo.querySelector(".pc");
      if(!pc || !sqFrom || !pc.animate) continue;
      const a = sqFrom.getBoundingClientRect(), b = sqTo.getBoundingClientRect(), is = pc.textContent;
      sqTo.style.zIndex = "5";   // above the squares it passes over
      if(as) pc.textContent = FILLED[as];   // (a promotion taken back goes back as the piece it became, and lands as the pawn)
      const an = pc.animate([{ transform:"translate("+(a.left-b.left)+"px,"+(a.top-b.top)+"px)" }, { transform:"none" }],
        { duration:SLIDE_MS, easing: lively ? SLIDE_EASE : "ease-in-out" });
      an.currentTime = el;
      an.onfinish = () => { sqTo.style.zIndex = ""; pc.textContent = is; };
    }
    if(slide.ret) playReturn(slide.ret, el);
  }
  // FX on, a moving piece leaves a short trail: copies of it at its own size
  // that follow it along its path, each a little later and fainter than the
  // one before (how far behind, in ms, and how strong), gone soon after it
  // lands. trails: { from, to, glyph, color, cls, t0 } while their copies
  // are out, kept apart from the slide so a reply or an undo's next step
  // doesn't cut them short; each render draws them again where they'd got to.
  const TRAIL = [[30,.3],[60,.2],[90,.12]], TRAIL_FADE = 120, TRAIL_END = SLIDE_MS + 90 + TRAIL_FADE;
  let trails = [];
  function startTrails(paths, t0){
    if(!fxOn()) return;
    const V = shown || G;
    for(const [from, to, as] of paths){
      const p = V.board[to]; if(!p) continue;
      const col = G.players[p.o].color;
      trails.push({ from, to, glyph:FILLED[as || p.t], color:col, cls: lum(col)>0.55 ? "lt" : "dk", t0 });
    }
  }
  function playTrails(){
    const now = performance.now();
    trails = trails.filter(t => now - t.t0 < TRAIL_END);
    for(const t of trails){
      const sqTo = sqAt(t.to), sqFrom = sqAt(t.from);
      if(!sqTo || !sqFrom || !sqTo.animate) continue;
      const a = sqFrom.getBoundingClientRect(), b = sqTo.getBoundingClientRect(), start = "translate("+(a.left-b.left)+"px,"+(a.top-b.top)+"px)";
      for(const [late, strong] of TRAIL){
        const g = document.createElement("span");
        g.className = "ghost " + t.cls; g.textContent = t.glyph; g.style.color = t.color;
        sqTo.appendChild(g);
        const an = g.animate([{ transform:start, opacity:strong, easing:SLIDE_EASE }, { transform:"none", opacity:strong, offset:SLIDE_MS/(SLIDE_MS+TRAIL_FADE) },
          { transform:"none", opacity:0 }], { duration:SLIDE_MS+TRAIL_FADE, delay:late, fill:"both" });
        an.currentTime = now - t.t0;
        an.onfinish = () => g.remove();
      }
    }
  }
  // a capture taken back, FX on: the piece rises out of its place in the
  // tray (ret.from) and flies back to its square the way it went, or, with
  // four players, grows back where it fell
  function playReturn(ret, el){
    const sq = sqAt(ret.sq), pc = sq && sq.querySelector(".pc");
    if(!pc || !pc.animate) return;
    const b = sq.getBoundingClientRect(), f = ret.from;
    let frames;
    if(f){
      const x = f.x - (b.left + b.width/2 + scrollX), y = f.y - (b.top + b.height/2 + scrollY);
      frames = [{ transform:"translate("+x+"px,"+y+"px) scale("+f.fs/parseFloat(getComputedStyle(pc).fontSize)+")" },
        { transform:"translate("+x*0.5+"px,"+(y*0.5-b.height*0.6)+"px) scale(.8)", offset:.5 }, { transform:"none" }];
    } else frames = [{ transform:"rotate(-25deg) scale(.3)", opacity:0 }, { transform:"none", opacity:getComputedStyle(pc).opacity }];
    sq.style.zIndex = "6";   // above the board, and the piece leaving
    const an = pc.animate(frames, { duration: f ? FLY_MS : FALL_MS, easing:"ease-in-out" });
    an.currentTime = el;
    an.onfinish = () => { sq.style.zIndex = ""; };
  }
  // a new game, an undo or a pause lands whatever is still on its way
  function stopMotion(){
    slide = null; shown = null; clearTimeout(backTimer); trails = [];
    inbound.clear(); flights.forEach(a=>a.cancel()); flights.clear(); lands.forEach(clearTimeout); lands.clear();
    document.querySelectorAll(".pc.fly").forEach(g=>g.remove());
  }
  // the captured piece, lifted off its square to the tray it lands in: its
  // place there is kept, unseen, until it lands on it (inbound); FX off it
  // doesn't fly, and its place fills as the move lands (lands: the timers)
  const inbound = new Set(), flights = new Set(), lands = new Set();
  function flyCapture(piece, fromSq, by, entry){
    const sq = sqAt(fromSq), lively = fxOn();
    if(!sq || !document.body.animate) return;
    const r = sq.getBoundingClientRect(), col = G.players[piece.o].color;
    let to = null, tp = null;
    if(G.mode===2){
      // (to the tray's newest piece: render() has just put it there)
      tp = lastCap(by);
      const tr = tp && tp.getBoundingClientRect();
      if(tr && tr.width) to = { x: tr.left + tr.width/2 - (r.left + r.width/2), y: tr.top + tr.height/2 - (r.top + r.height/2), s: parseFloat(getComputedStyle(tp).fontSize) / (r.width * 0.8) };
    }
    if(!lively){
      if(to){ tp.style.visibility = "hidden"; inbound.add(entry);
        const t = setTimeout(()=>{ lands.delete(t); if(inbound.delete(entry)) renderTrays(); }, SLIDE_MS); lands.add(t); }
      return;
    }
    const g = document.createElement("span");
    g.className = "pc fly " + (lum(col)>0.55?"lt":"dk");
    g.textContent = FILLED[piece.t]; g.style.color = col;
    g.style.left = (r.left + r.width/2) + "px"; g.style.top = (r.top + r.height/2) + "px";
    g.style.fontSize = (r.width * 0.8) + "px";
    document.body.appendChild(g);
    if(to){ tp.style.visibility = "hidden"; inbound.add(entry); }
    const end = to && { transform:"translate(-50%,-50%) translate("+to.x+"px,"+to.y+"px) scale("+to.s+")" };
    const frames = !to ? [{ transform:"translate(-50%,-50%) rotate(0)", opacity:1 }, { transform:"translate(-50%,-50%) rotate(-25deg) scale(.3)", opacity:0 }]
      : [{ transform:"translate(-50%,-50%)" },
         { transform:"translate(-50%,-50%) translate("+to.x*0.5+"px,"+(to.y*0.5-r.height*0.6)+"px) scale(.8)", offset:.5 }, end];
    const an = g.animate(frames, { duration: to ? FLY_MS : FALL_MS, easing:"ease-in-out" });
    flights.add(an);
    // landed: it goes, and the tray shows its own piece there
    an.onfinish = () => { g.remove(); if(flights.delete(an) && inbound.delete(entry)) renderTrays(); };
    an.oncancel = () => g.remove();
  }

  function render(){
    boardEl.innerHTML="";
    // (paused: the squares alone, with no piece, last move, check or move dot
    // on them, so a pause is no free look at the position)
    const hide = paused;
    if(hide) stopMotion();
    // the position drawn: the game's, or while an undo takes back two moves,
    // the one between them (playBack)
    const V = shown || G;
    const inCk = !hide && !V.over && inCheck(G,V.board,V.turn) ? kingSq(G,V.board,V.turn) : -1;
    const cells=[]; for(let i=0;i<G.board.length;i++) cells.push(i);
    const seq = flipped ? cells.slice().reverse() : cells;
    for(const i of seq){
      const [r,c]=rc(G,i); const sq=document.createElement("div");
      if(!G.valid(r,c)){ sq.className="sq off"; boardEl.appendChild(sq); continue; }
      sq.className="sq "+((r+c)%2===0?"l":"d"); sq.dataset.i=i;
      const p=hide ? null : V.board[i]; if(!p) sq.classList.add("empty");
      if(!hide && i===G.sel) sq.classList.add("sel");
      if(!hide && V.last&&(i===V.last.from||i===V.last.to)) sq.classList.add("last");
      if(i===inCk) sq.classList.add("check");
      const mv=hide ? null : G.legal.find(m=>m.to===i);
      if(mv){ const d=document.createElement("div"); d.className="dot"; sq.appendChild(d); if(mv.cap) sq.classList.add("cap"); }
      if(p){ const g=document.createElement("span"); const col=G.players[p.o].color;
        g.className="pc "+(lum(col)>0.55?"lt":"dk")+(p.dead?" dead":"");
        g.textContent=glyphOf(p); g.style.color=col; sq.appendChild(g); }
      // board coordinates on the frame-side edge squares; on the 4-player
      // cross, files a to n along each column's lowest square and ranks 1 to
      // 14 up each row's leftmost one (the names its move log uses)
      if(G.mode===2){
        const fileRow = flipped ? 0 : G.dim-1, rankCol = flipped ? G.dim-1 : 0;
        if(r===fileRow){ const f=document.createElement("i"); f.className="coord f"; f.textContent="abcdefgh"[c]||""; sq.appendChild(f); }
        if(c===rankCol){ const k=document.createElement("i"); k.className="coord rk"; k.textContent=G.dim-r; sq.appendChild(k); }
      } else {
        if(!G.valid(r+1,c)){ const f=document.createElement("i"); f.className="coord f"; f.textContent=FILES[c]; sq.appendChild(f); }
        if(!G.valid(r,c-1)){ const k=document.createElement("i"); k.className="coord rk"; k.textContent=G.dim-r; sq.appendChild(k); }
      }
      sq.addEventListener("click",()=>onSquare(i));
      boardEl.appendChild(sq);
    }
    placeStrips();
    if(G.mode===2) renderTrays(); else renderPlayers();
    renderClocks();
    renderLog();
    $("undoBtn").disabled = !canUndo();
    fitBoard();
    if(!hide){ playSlide(); playTrails(); }
  }

  // ---- the players' strips. Where the side column would stack under the
  // board and the log (a phone), or on a phone on its side, each player's
  // clock and the pieces they've taken sit in a slim strip at their own edge
  // of the board, as chess apps have them: Black's above, White's below,
  // the other way round when the board is flipped (cafe.css places them;
  // beside the board on a phone on its side). The clock shows in the strip
  // with no time control too, as the player's name, lit for whoever is on
  // the move. (STRIPS: the sizes cafe.css gives the strips.)
  const STRIPS = window.matchMedia ? matchMedia("(max-width: 879px), (orientation: landscape) and (max-height: 500px)") : null;
  let stripped = false;
  function placeStrips(){
    const on = G.mode===2 && !!STRIPS && STRIPS.matches, lay = document.querySelector(".layout");
    lay.classList.toggle("strips", on);
    lay.classList.toggle("flip", on && flipped);
    $("side2").style.display = G.mode===4 || on ? "none" : "block";
    if(on === stripped) return;
    stripped = on;
    const trayW = $("capW").parentNode, trayB = $("capB").parentNode;
    if(on){ $("stripW").append($("clkW"), trayW); $("stripB").append($("clkB"), trayB); }
    else $("side2").append($("clkW"), $("clkB"), trayW, trayB);
  }
  // The board as large as the first screen has room for: a square no wider
  // than the window allows (--sq) and no taller than leaves the whole board
  // in view, with the strip under it on a phone, clear of the table's brass
  // edge (FOOT spare below; a laptop's as it was), however tall the title
  // lines above it are. The screen's height is its smallest (a phone's
  // address bar showing, svh), so the board doesn't change size as the bar
  // comes and goes with a scroll.
  const FOOT = 4, FOOT_STRIPS = 8, LEAST_SQ = 20;
  const tall = document.createElement("div");
  tall.style.cssText = "position:fixed;left:0;top:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none";
  document.body.appendChild(tall);
  function fitBoard(){
    const b = boardEl.getBoundingClientRect();
    let below = 0;
    for(const id of ["stripW","stripB"]){
      const r = $(id).getBoundingClientRect();
      if(r.height && r.left < b.right && r.right > b.left && r.top >= b.bottom - 1) below = Math.max(below, r.bottom - b.bottom);
    }
    const H = Math.min(innerHeight, tall.offsetHeight || innerHeight);
    const room = H - (b.top + scrollY) - (boardEl.offsetHeight - boardEl.clientHeight) - below - (stripped ? FOOT_STRIPS : FOOT);
    const sq = Math.max(LEAST_SQ, Math.floor(room / G.dim)) + "px";
    if(boardEl.style.getPropertyValue("--sqh") !== sq) boardEl.style.setProperty("--sqh", sq);
    // (each strip as wide as the board)
    const w = boardEl.getBoundingClientRect().width + "px", lay = document.querySelector(".layout");
    if(lay.style.getPropertyValue("--boardw") !== w) lay.style.setProperty("--boardw", w);
  }
  // a new size of window (a phone turned, say): the strips in or out, and the board fitted again
  function refit(){ if(!G) return; placeStrips(); if(G.mode===2) renderTrays(); renderClocks(); fitBoard(); }
  addEventListener("resize", refit);
  if(STRIPS && STRIPS.addEventListener) STRIPS.addEventListener("change", refit);
  // the title lines above the board taller or shorter (the real lettering
  // arriving, a longer mode line, a status that runs to two lines)
  if(window.ResizeObserver){
    let queued = false;
    const ro = new ResizeObserver(() => { if(queued) return; queued = true; requestAnimationFrame(() => { queued = false; if(G) fitBoard(); }); });
    document.querySelectorAll("h1, .sub, #status").forEach((e) => ro.observe(e));
  }
  // each tray holds the other side's pieces in their own colour, outlined as
  // on the board (so a piece that flies there lands as itself); one still on
  // its way there has its place kept, unseen
  // After its pieces, the side ahead on material has its lead, "+3": pawn 1,
  // knight and bishop 3, rook 5, queen 9, counted on the board as it stands
  // (so a pawn promoted counts as what it became), none when level.
  function renderTrays(){
    const V = shown || G;
    let lead = 0;
    for(const p of V.board) if(p && !p.dead) lead += (p.o==="w" ? 1 : -1) * VAL[p.t];
    const caps = (by) => { const col = G.players[by==="w" ? "b" : "w"].color, cls = "pc " + (lum(col)>0.55?"lt":"dk"), up = by==="w" ? lead : -lead;
      return (V.capList.filter(x=>x.by===by).map(x=>'<span class="'+cls+'" style="color:'+col+(inbound.has(x) ? ';visibility:hidden' : '')+'">'+FILLED[x.t]+'</span>').join("")
        + (up > 0 ? '<span class="lead">+'+up+'</span>' : ""))||"&nbsp;"; };
    $("capW").innerHTML = caps("w");
    $("capB").innerHTML = caps("b");
  }
  // a side's newest piece in its tray (the lead, if any, comes after it)
  function lastCap(by){ const all = $(by==="w" ? "capW" : "capB").querySelectorAll(".pc"); return all[all.length-1] || null; }

  // ============================================================ clock
  function hasSufficientMaterial(b,col){
    let minors=0;
    for(const p of b){ if(!p||p.dead||p.o!==col) continue;
      if(p.t==="p"||p.t==="r"||p.t==="q") return true;
      if(p.t==="n"||p.t==="b") minors++; }
    return minors>=2;
  }
  // A position, as the repetition rule compares it: every piece on its
  // square, the side to move, the castling rights left, and an en-passant
  // square only when a pawn can really take there.
  function posKey(){
    let s=G.board.map(p=>p?p.o+p.t:".").join("")+" "+G.turn+" ";
    s+=G.castle ? ["wk","wq","bk","bq"].filter(k=>G.castle[k]).join("") : "";
    const ep=G.ep && G.board.some((p,i)=>p && p.o===G.turn && p.t==="p" && legalFor(G,i).some(m=>m.ep));
    return s+" "+(ep ? G.ep.sq : "-");
  }
  // K v K, K+B v K, K+N v K: neither side can ever mate
  function deadPosition(b){
    let minors=0;
    for(const p of b){ if(!p||p.dead||p.t==="k") continue;
      if(p.t!=="n"&&p.t!=="b") return false;
      minors++; }
    return minors<=1;
  }
  function flushElapsed(){
    if(G.clock && G.clock.running){ const now=Date.now();
      G.clock[G.clock.running] = Math.max(0, G.clock[G.clock.running]-(now-G.clock.lastTick));
      G.clock.lastTick=now; }
  }
  function setClockRunning(color){ if(!G.clock) return; flushElapsed(); G.clock.running=color; G.clock.lastTick=Date.now(); }
  function fmtClock(ms){ ms=Math.max(0,ms); const s=Math.ceil(ms/1000), m=Math.floor(s/60), r=s%60; return m+":"+(r<10?"0":"")+r; }
  function renderClocks(){
    // (in the strips the clock is the player's name too, so it shows with no time control, without its dial)
    const has = !!(G.clock && G.clock.enabled), show = has || stripped;
    $("clkW").style.display = show ? "flex" : "none";
    $("clkB").style.display = show ? "flex" : "none";
    $("clkWVal").style.display = $("clkBVal").style.display = has ? "" : "none";
    if(!show) return;
    if(!has){
      for(const c of ["w","b"]) $(c==="w" ? "clkW" : "clkB").classList.toggle("turn", G.mode===2 && G.turn===c && !G.over && !paused);
      $("clkW").classList.remove("warn"); $("clkB").classList.remove("warn");
      return;
    }
    $("clkWVal").textContent = fmtClock(G.clock.w);
    $("clkBVal").textContent = fmtClock(G.clock.b);
    $("clkW").classList.toggle("turn", G.clock.running==="w" && !G.over);
    $("clkB").classList.toggle("turn", G.clock.running==="b" && !G.over);
    $("clkW").classList.toggle("warn", G.clock.w<=20000 && G.clock.w>0);
    $("clkB").classList.toggle("warn", G.clock.b<=20000 && G.clock.b>0);
  }
  function flagLoss(color){
    if(G.over) return;
    const winner = color==="w" ? "b" : "w";
    if(!hasSufficientMaterial(G.board,winner)){
      endGame("Draw", G.players[color].name+" ran out of time, but "+G.players[winner].name+" doesn't have enough material to checkmate.");
    } else {
      G.winner=winner; SFX.win();
      gameOver(G.players[winner].name+" wins!", G.players[color].name+" ran out of time.");
    }
  }
  function tick(){
    if(!G || !G.clock || !G.clock.enabled || !G.clock.running || G.over) return;
    flushElapsed();
    if(G.clock[G.clock.running] <= 0){ flagLoss(G.clock.running); return; }
    renderClocks();
  }
  setInterval(tick, 100);
  function renderPlayers(){
    const wrap=$("side4"); wrap.innerHTML="";
    for(const o of G.order){
      const pl=G.players[o]; const chip=document.createElement("div");
      chip.className="pchip"+(o===G.turn&&!G.over?" turn":"")+(pl.alive?"":" dead");
      const score=G.capList.filter(x=>x.by===o).reduce((s,x)=>s+VAL[x.t],0);
      chip.innerHTML='<span class="dot2" style="background:'+pl.color+'"></span>'
        +'<span class="nm">'+pl.name+'</span>'
        +'<span class="meta">'+(pl.alive?(o===G.turn&&!G.over?"to move":(score?"+"+score:"")):"out")+'</span>';
      wrap.appendChild(chip);
    }
  }

  function setStatus(check){
    if(G.over) return;
    const pl=G.players[G.turn];
    let extra = check?'. <b style="color:var(--check)">Check!</b>':'';
    if(G.vsCPU && G.turn===G.cpuColor) extra += ' <span style="color:var(--muted)">(thinking…)</span>';
    statusEl.innerHTML='<span class="who"><i style="background:'+pl.color+'"></i>'+pl.name+'</span> to move' + extra;
  }

  function onSquare(i){
    if(G.over || cpuThinking) return;
    // (an undo still playing back lands first: a click never starts a move beside it)
    if(shown || (slide && slide.back && performance.now()-slide.t0 < slide.ms)){ stopMotion(); render(); }
    const p=G.board[i];
    if(p && !p.dead && p.o===G.turn){ G.sel=i; G.legal=legalFor(G,i); render(); return; }
    if(G.sel>=0){ const m=G.legal.find(mm=>mm.to===i);
      if(m){ if(m.promo){ askPromo(m); return; } doMove(m); return; } }
    G.sel=-1; G.legal=[]; render();
  }

  function askPromo(m){
    pendingPromo=m; const col=G.board[m.from].o, box=$("promoChoices"); box.innerHTML="";
    for(const t of ["q","r","b","n"]){ const btn=document.createElement("button");
      btn.textContent=FILLED[t]; btn.style.color=G.players[col].color;
      btn.className=lum(G.players[col].color)>0.55?"lt":"dk";   // same outline as on the board
      btn.addEventListener("click",()=>{ $("promoOverlay").classList.remove("show"); doMove(pendingPromo,t); pendingPromo=null; });
      box.appendChild(btn); }
    $("promoOverlay").classList.add("show");
  }
  // a game that ends (or is replaced) while the picker is up takes it away,
  // or its move would land on whatever board comes next
  function closePromo(){ $("promoOverlay").classList.remove("show"); pendingPromo=null; }

  function snapshot(){
    return { board:G.board.map(p=>p), turn:G.turn, ep:G.ep, last:G.last,
      castle:G.castle?Object.assign({},G.castle):null,
      players:JSON.parse(JSON.stringify(G.players)), capList:G.capList.slice(), over:G.over, winner:G.winner,
      halfmove:G.halfmove, positions:G.positions ? G.positions.slice() : null,
      sans:G.sans ? G.sans.slice() : null, result:G.result||null, opening:G.opening||null,
      clock: G.clock ? { enabled:G.clock.enabled, w:G.clock.w, b:G.clock.b, inc:G.clock.inc, running:G.clock.running } : null };
  }

  // ---- the move log. With 2 players, each move in standard algebraic
  // notation, as a scoresheet has it: the piece's letter (none for a pawn),
  // then the file, the rank or both of the square it left when another piece
  // of the same kind could have gone there too, x for a capture (a pawn's with
  // the file it left; en passant too), the square, =Q for a promotion, O-O and
  // O-O-O for castling, and + for check, # for mate. The 4-player cross has no
  // standard notation, so its moves are long algebraic in the board's own
  // square names (files a to n, ranks 1 to 14): the piece's letter, the square
  // it left, - or x, the square it went to, =Q, and + for check, # for mate
  // (as in chess: the board right after the move, whoever's turn is next).
  const FILES="abcdefghijklmn";
  const sqName=(i)=> FILES[i%G.dim]+(G.dim-((i/G.dim)|0));
  function longOf(m, promoType){
    const p=G.board[m.from];
    return (p.t==="p" ? "" : p.t.toUpperCase()) + sqName(m.from) + (G.board[m.to] ? "x" : "-") + sqName(m.to) + (m.promo ? "="+(promoType||"q").toUpperCase() : "");
  }
  function sanOf(m, promoType){   // (made before the move: from the board as it stands)
    const b=G.board, p=b[m.from], col=p.o;
    if(G.mode!==2) return longOf(m, promoType);
    if(m.castle) return m.castle==="k" ? "O-O" : "O-O-O";
    const takes = !!(m.ep || b[m.to]);
    if(p.t==="p") return (takes ? FILES[m.from%8]+"x" : "") + sqName(m.to) + (m.promo ? "="+(promoType||"q").toUpperCase() : "");
    let s=p.t.toUpperCase();
    const rivals=[];
    for(let j=0;j<b.length;j++){ const q=b[j];
      if(j!==m.from && q && !q.dead && q.o===col && q.t===p.t && legalFor(G,j).some(x=>x.to===m.to)) rivals.push(j); }
    if(rivals.length){
      const file=(i)=>i%8, rank=(i)=>(i/8)|0;
      if(!rivals.some(j=>file(j)===file(m.from))) s+=FILES[file(m.from)];
      else if(!rivals.some(j=>rank(j)===rank(m.from))) s+=8-rank(m.from);
      else s+=sqName(m.from);
    }
    return s + (takes ? "x" : "") + sqName(m.to);
  }
  function renderLog(){
    const box=$("logBox"), el=$("moveLog");
    if(!box || !el) return;
    const rows=[];
    if(G.mode===2){
      for(const e of G.sans){
        const last=rows[rows.length-1];
        if(e.col==="w") rows.push({ w:e.san, b:"" });
        else if(last && last.w && !last.b) last.b=e.san;
        else rows.push({ w:"…", b:e.san });      // (a log that starts on Black's move: "1. … e5")
      }
      el.innerHTML = rows.map((r,k)=>'<li><span class="n">'+(k+1)+'.</span><span class="ply">'+r.w+'</span><span class="ply">'+r.b+'</span></li>').join("");
    } else {
      // a numbered row a round, each move after a dot of its player's colour
      // (a round starts again whenever play comes back round the table)
      for(const e of G.sans){
        const last=rows[rows.length-1];
        if(!last || G.order.indexOf(e.col) <= G.order.indexOf(last[last.length-1].col)) rows.push([e]);
        else last.push(e);
      }
      el.innerHTML = rows.map((r,k)=>'<li class="round"><span class="n">'+(k+1)+'.</span>'
        + r.map(e=>'<span class="mv" title="'+G.players[e.col].name+'"><i style="background:'+G.players[e.col].color+'"></i>'+e.san+'</span>').join("")+'</li>').join("");
    }
    el.innerHTML += G.result ? '<li class="res">'+G.result+'</li>' : "";
    // (paused: no free look at the game, as on the board)
    el.classList.toggle("hid", paused);
    // the opening, under the heading (2 players), hidden by a pause as the log is
    const op=$("logOpening");
    if(op){ op.textContent = G.mode===2 && G.opening || ""; op.hidden = !op.textContent; op.classList.toggle("hid", paused); }
    $("logNone").hidden = rows.length>0 || !!G.result;
    el.scrollTop = el.scrollHeight;   // the latest move in view
  }

  // what a move (of p, col's) leaves of the castling rights, and the square a
  // pawn can take en passant on
  function rightsAfter(m, p, col){
    if(G.hasCastle && G.castle){
      if(p.t==="k"){ G.castle[col+"k"]=false; G.castle[col+"q"]=false; }
      if(m.from===56||m.to===56) G.castle.wq=false; if(m.from===63||m.to===63) G.castle.wk=false;
      if(m.from===0 ||m.to===0)  G.castle.bq=false; if(m.from===7 ||m.to===7)  G.castle.bk=false;
    }
    if(m.dbl){ const [fr,fc]=rc(G,m.from), [dr,dc]=G.pawnDir[col]; G.ep={ sq:idx(G,fr+dr,fc+dc), victim:m.to }; }
    else G.ep=null;
  }

  // ---- the openings the 2-player log names (their table is openings.js,
  // made from the lichess list by _dev/tools/chess-openings-build.js, which
  // also says how its lines are written). Each is kept as the position its
  // moves reach, as posKey() writes it (the pieces, the side to move,
  // castling rights and a real en passant), so a game that gets there by
  // another order of moves is named too. Built once, as the page loads, by
  // playing the lines through on a board of its own (G stands in for it
  // meanwhile, as the rules read G), each line from where it parts from the
  // one before, a few milliseconds at a time, so the board never waits on
  // it. Once it's built, the game under way (and each move Undo can go back
  // to) takes the name of the latest named position it has been through.
  const OPEN_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let OPENINGS = null, openMissed = 0;   // (position -> name, once built; lines that wouldn't play, for the tests)
  function buildOpenings(){
    const T = window.CHESS_OPENINGS;
    if(!T || typeof T.lines !== "string") return;
    const map = new Map(), lines = T.lines.split(","), W = make2P();
    const at = (w) => ({ board:w.board, castle:Object.assign({}, w.castle), ep:w.ep, turn:w.turn });
    const stack = [at(W)];   // (the position after each move of the line before)
    let n = 0;
    const slice = () => {
      const game = G, t0 = performance.now();
      try{
        G = W;
        while(n < lines.length && performance.now() - t0 < 8){
          const s = lines[n];
          let d = OPEN_ALPHA.indexOf(s[0]), ok = !!stack[d];
          if(ok){ const from = stack[d]; W.board = from.board; W.castle = Object.assign({}, from.castle); W.ep = from.ep; W.turn = from.turn; }
          for(let i = 1; ok && i < s.length; i += 2){
            const fr = OPEN_ALPHA.indexOf(s[i]), to = OPEN_ALPHA.indexOf(s[i+1]), promo = s[i+2]==="=" ? s[i+3] : "q";
            const m = W.board[fr] && W.board[fr].o===W.turn ? genPseudo(W, W.board, fr).find(x => x.to===to) : null;   // (the tool checked each is legal)
            if(!m){ ok = false; stack.length = d + 1; break; }
            const p = W.board[fr];
            W.board = applyTo(W, W.board, m, promo); rightsAfter(m, p, p.o); W.turn = p.o==="w" ? "b" : "w";
            stack[++d] = at(W);
            if(s[i+2]==="=") i += 2;
          }
          if(ok) map.set(posKey(), T.names[n]); else openMissed++;
          n++;
        }
      } finally { G = game; }
      if(n < lines.length) setTimeout(slice, 0);
      else { OPENINGS = map; nameFromPositions(); }
    };
    slice();
  }
  // the latest named position of a game's positions (null: none)
  function namedIn(positions){
    for(let k = (positions || []).length - 1; k >= 0; k--) if(OPENINGS.has(positions[k])) return OPENINGS.get(positions[k]);
    return null;
  }
  function nameFromPositions(){
    if(!G || G.mode!==2) return;
    G.opening = namedIn(G.positions);
    for(const h of G.history || []) h.opening = namedIn(h.positions);
    renderLog();
  }

  function doMove(m, promoType){
    const b=G.board, p=b[m.from], col=p.o;
    const captured = m.ep ? b[G.ep.victim] : b[m.to];
    const capSq = m.ep ? G.ep.victim : m.to;
    const san = sanOf(m, promoType);
    const [hr] = rc(G,m.from), rook = !m.castle ? null : m.castle==="k" ? [idx(G,hr,7), idx(G,hr,5)] : [idx(G,hr,0), idx(G,hr,3)];
    const h = snapshot();
    // (the move made from here, as Undo plays it back: the rules never read it)
    h.move = { from:m.from, to:m.to, rook, promo: m.promo ? (promoType||"q") : null, cap: captured ? { sq:capSq, by:col } : null };
    G.history.push(h);
    if(G.clock && G.clock.enabled) G.clock[col] += G.clock.inc;

    G.board = applyTo(G,b,m,promoType);
    const took = captured ? {by:col, t:captured.t} : null;
    if(took) G.capList.push(took);
    G.halfmove = captured || p.t==="p" ? 0 : (G.halfmove||0)+1;

    rightsAfter(m, p, col);
    let entry=null;
    if(G.mode===2){
      const opp = col==="w" ? "b" : "w";
      entry={ col, san: san + (inCheck(G,G.board,opp) ? (anyLegal(G,opp) ? "+" : "#") : "") };
    } else {
      // + when it checks another player's king; # when one it checks has no
      // move out of it on the board as it now stands (even if another
      // player's move could still break the mate before their turn)
      const checked = aliveOwners(G).filter(o=>{ const k=kingSq(G,G.board,o); return o!==col && k>=0 && attacked(G,G.board,k,o,col); });
      entry={ col, san: san + (checked.some(o=>!anyLegal(G,o)) ? "#" : checked.length ? "+" : "") };
    }
    G.sans.push(entry);

    G.last={from:m.from,to:m.to}; G.sel=-1; G.legal=[];
    if(m.castle) SFX.castle(); else if(m.promo) SFX.promote(); else if(captured) SFX.capture(); else SFX.move();

    slide = { paths:[[m.from, m.to]].concat(rook ? [rook] : []), ms:SLIDE_MS, t0:performance.now() };
    startTrails(slide.paths, slide.t0);
    render();
    if(captured) flyCapture(captured, capSq, col, took);
    advance(col);
  }

  // find the next player to move after `mover`, handling check/stalemate/elimination
  function advance(mover){
    let guard=0;
    let cur=mover;
    // 2-player: a position no sequence of moves can mate in is drawn at once
    if(G.mode===2 && deadPosition(G.board)) return endGame("Draw","Insufficient material: neither side can checkmate.");
    while(true){
      if(aliveOwners(G).length<=1){ return finishLastStanding(); }
      const nxt=nextAlive(cur);
      if(nxt===null){ return endGame("Draw","No players remain able to move."); }
      if(anyLegal(G,nxt)){
        G.turn=nxt;
        // 2-player: the same position a third time, or fifty moves each with
        // no capture and no pawn move, is a draw, with no claim needed
        if(G.mode===2){
          const key=posKey();
          G.positions.push(key);
          if(OPENINGS && OPENINGS.has(key)) G.opening=OPENINGS.get(key);   // (a name it keeps once its moves leave the table)
          if(G.positions.filter(k=>k===key).length>=3) return endGame("Draw: threefold repetition","The same position has come up three times, with the same player to move.");
          if(G.halfmove>=100) return endGame("Draw: 50-move rule","Fifty moves each have gone by with no capture and no pawn move.");
        }
        setClockRunning(nxt); const ck=inCheck(G,G.board,nxt);
        if(ck) SFX.check(); render(); setStatus(ck);
        if(G.vsCPU && nxt===G.cpuColor) requestCpuMove();
        return;
      }
      // no legal moves for nxt
      if(inCheck(G,G.board,nxt)){
        const credit = creditFor(nxt, mover);
        eliminate(nxt, credit);
        if(G.over) return;                 // ending option 1 ended the game
        if(aliveOwners(G).length<=1) return finishLastStanding();
        guard=0; cur=nxt; continue;        // board changed; keep scanning
      } else {
        // stalemate: a draw between two players; with four, that player
        // just sits this rotation out
        if(G.mode===2) return endGame("Draw","Stalemate: "+G.players[nxt].name+" has no legal move.");
        cur=nxt; if(++guard>G.order.length) return endGame("Draw","Everyone is stalemated.");
        continue;
      }
    }
  }
  function nextAlive(from){ const n=G.order.length, s=G.order.indexOf(from);
    for(let k=1;k<=n;k++){ const o=G.order[(s+k)%n]; if(G.players[o].alive) return o; } return null; }
  // which owner gets credit for the mate on `col`'s king (prefer the mover if they're a checker)
  function creditFor(col, mover){
    const k=kingSq(G,G.board,col); if(k<0) return mover;
    if(attacked(G,G.board,k,col,mover)) return mover;
    for(const o of aliveOwners(G)) if(o!==col && attacked(G,G.board,k,col,o)) return o;
    return mover;
  }

  function eliminate(col, by){
    G.players[col].alive=false; SFX.out();
    if(G.ending===1){ G.over=true; G.winner=by; render();
      gameOver(G.players[by].name+" wins!", "Checkmate: "+G.players[by].name+" checkmated "+G.players[col].name+"."); return; }
    if(G.ending===2){ // takeover: remove dead king, hand the rest to `by`
      G.board=G.board.map(p=> p&&p.o===col ? (p.t==="k"?null:{o:by,t:p.t,dead:false}) : p);
    } else { // ending 3: freeze the dead army as obstacles
      G.board=G.board.map(p=> p&&p.o===col ? {o:col,t:p.t,dead:true} : p);
    }
    render();
  }

  function finishLastStanding(){
    const last=aliveOwners(G)[0];
    G.over=true; G.winner=last; SFX.win(); render();
    gameOver(G.players[last].name+" wins!", G.players[last].name+" is the last player standing.");
    return;
  }
  const CHESS_REC = window.GameShell ? GameShell.record("chess_record") : null;
  function gameOver(title,msg){ setClockRunning(null); G.over=true; closePromo();
    // the score at the foot of the move log: 1-0, 0-1 or ½-½
    if(G.mode===2) G.result = title.indexOf("Draw")===0 ? "½-½" : title.indexOf("White wins")===0 ? "1-0" : title.indexOf("Black wins")===0 ? "0-1" : null;
    // (4 players: in words, 1-0 means nothing there: "Red wins", or the
    // players still in a drawn game sharing it, "Red and Blue share it")
    else if(title.indexOf("Draw")===0){ const n=aliveOwners(G).map(o=>G.players[o].name);
      G.result = n.length>1 ? n.slice(0,-1).join(", ")+" and "+n[n.length-1]+" share it" : n.length ? n[0]+" wins" : "Drawn"; }
    else G.result = title.replace(/!$/,"");
    renderLog();
    // Record only 2-player games against the CPU: local games and the 3/4-player
    // variants have no single "you" to credit. Every end path funnels through
    // here, and a win is always announced as "<player name> wins!".
    // A game counts once, the first time it ends: Undo can reopen it for
    // play (G.recorded isn't in the undo snapshots), but replaying the end
    // doesn't count it again; New Game starts a fresh G.
    if(CHESS_REC && G.mode===2 && G.vsCPU){
      const again = G.recorded;
      if(!again){
        G.recorded = true;
        const human = G.cpuColor==="w" ? "b" : "w";
        if(title.indexOf("Draw")===0) CHESS_REC.add("d");
        else if(G.players[human] && title.indexOf(G.players[human].name+" wins")===0) CHESS_REC.add("w");
        else CHESS_REC.add("l");
      }
      msg += "\n\nRecord vs CPU: " + CHESS_REC.text() + (again ? "\n(this game's first result already counted)" : "");
    }
    statusEl.innerHTML='<b>'+title+'</b>';
    if(G.mode===4) renderPlayers();
    if(title.indexOf("Draw")<0 && G.ending!==1) SFX.win();
    clearTimeout(endCardTimer);
    endCardTimer=setTimeout(()=>{ $("overTitle").textContent=title; $("overMsg").textContent=msg; $("overOverlay").classList.add("show"); },350);
  }
  function endGame(title,msg){ G.over=true; SFX.draw(); render(); gameOver(title,msg); }

  function popOnce(){
    const h=G.history.pop();
    G.board=h.board.map(p=>p); G.turn=h.turn; G.ep=h.ep; G.last=h.last; G.castle=h.castle;
    G.players=h.players; G.capList=h.capList; G.over=h.over; G.winner=h.winner; G.sel=-1; G.legal=[];
    G.halfmove=h.halfmove; G.positions=h.positions;   // (so the draw rules count from where play resumes)
    G.sans=h.sans; G.result=h.result; G.opening=h.opening;   // (and the move log, its opening too, ends where play resumes)
    if(h.clock) G.clock = { enabled:h.clock.enabled, w:h.clock.w, b:h.clock.b, inc:h.clock.inc, running:h.clock.running, lastTick:Date.now() };
    return h;
  }
  // Undo takes back your own moves: with none of them on the board (playing
  // Black, the CPU's opening move alone) it has nothing to do, and its button
  // shows that (render), so the CPU's move can't be taken back from under it.
  function canUndo(){ return !!G && G.history.length>0 && (!G.vsCPU || G.history.some(h=>h.turn!==G.cpuColor)); }
  // Vs CPU, undo always hands control back to the human: a completed CPU
  // reply pops twice (its move + the human move before it); a cancelled
  // mid-think undo pops just the human's move, since the CPU never moved.
  function undo(){
    if(!canUndo()) return;
    if(cpuThinking) cancelCpuThink();
    clearTimeout(endCardTimer);   // an undo just after the game ends: its end card mustn't show over the game again
    stopMotion(); render();       // (whatever is still on its way lands, so the playback starts from the board as it stands)
    const steps=[popOnce()];
    while(G.vsCPU && !G.over && G.turn===G.cpuColor && G.history.length) steps.push(popOnce());
    if(G.clock) G.clock.lastTick=Date.now();
    $("overOverlay").classList.remove("show"); playBack(steps, 0); setStatus(inCheck(G,G.board,G.turn));
  }
  // ---- Undo plays the moves it takes back in reverse, the last one first,
  // as a move plays with Visual FX on or off: each piece slides back to the
  // square it came from (castling's rook too; a promotion goes back as the
  // piece it became and lands as the pawn), and with FX on a piece it took
  // rises out of its tray and flies back to its square (with four players it
  // grows back where it fell; with FX off it's simply there again, as it
  // went). The game is back where play resumes at once: only the drawing
  // catches up, and an undo of two moves (yours and the CPU's reply) shows
  // the position between them while the reply goes back.
  let shown=null, backTimer=null;
  function playBack(steps, k){
    const h=steps[k], mv=h.move;
    shown = k<steps.length-1 ? h : null;
    let ret=null;
    if(mv && mv.cap && fxOn()){
      // (where it lies: its side's newest piece in the tray, on the board as drawn)
      const tp = G.mode===2 && lastCap(mv.cap.by), r = tp && tp.getBoundingClientRect();
      ret = { sq:mv.cap.sq, from: r && r.width ? { x:r.left+r.width/2+scrollX, y:r.top+r.height/2+scrollY, fs:parseFloat(getComputedStyle(tp).fontSize) } : null };
    }
    slide = mv ? { paths:[[mv.to, mv.from, mv.promo]].concat(mv.rook ? [[mv.rook[1], mv.rook[0]]] : []), ret, back:true,
      ms: ret ? (ret.from ? FLY_MS : FALL_MS) : SLIDE_MS, t0:performance.now() } : null;
    if(slide) startTrails(slide.paths, slide.t0);
    render();
    if(shown) backTimer=setTimeout(()=>playBack(steps, k+1), slide ? slide.ms : 0);
  }

  // ============================================================ CPU (worker)
  // Small material-only 1-ply fallback used only if the Worker can't run at
  // all (construction throws, or a runtime error): keeps the game playable,
  // just noticeably weaker than the real search, until the page is reloaded.
  function legalMovesOnBoard(b,col){
    const out=[];
    for(let i=0;i<b.length;i++){ const p=b[i]; if(p&&!p.dead&&p.o===col){
      for(const m of genPseudo(G,b,i)) if(!inCheck(G,applyTo(G,b,m,"q"),col)) out.push(m);
    }}
    return out;
  }
  function fallbackCpuMove(){
    const col=G.turn, moves=legalMovesOnBoard(G.board,col);
    if(!moves.length) return null;
    let best=moves[0], bestScore=-Infinity;
    for(const m of moves){
      const nb=applyTo(G,G.board,m,"q");
      let s=0; for(const p of nb) if(p&&!p.dead) s += (p.o===col?1:-1)*VAL[p.t];
      if(s>bestScore){ bestScore=s; best=m; }
    }
    return best;
  }
  // Humans don't reply instantly, so the CPU's move is held until it has
  // visibly "thought" for a while; the search itself (budgetMs) is unchanged,
  // this only paces when the move lands. The pace scales with the clock:
  // roughly remaining/30 plus most of the increment, with quick replies in
  // the opening and now and then (a "book move", an obvious recapture), an
  // occasional long think when time allows, a hurry in time trouble, and
  // never a hold long enough to flag itself.
  const THINK_RANGE={ easy:[800,2400], medium:[1000,3200], hard:[1200,4200], master:[1400,5500] };
  let cpuHoldTimer=null, cpuThinkStart=0;
  function pacedThinkMs(){
    const range=THINK_RANGE[G.difficulty]||THINK_RANGE.medium, lo=range[0], hi=range[1];
    let t = lo + Math.pow(Math.random(),1.6)*(hi-lo);       // jittered, skewed quick
    const moveNo=G.history.length>>1;
    if(moveNo<3) t*=0.35;                                    // opening: near-book speed
    else if(Math.random()<0.2) t*=0.35;                      // the odd quick, "obvious" reply
    if(G.clock && G.clock.enabled){
      const mine=G.clock[G.cpuColor];
      const pace=(mine/30 + G.clock.inc*0.7)*(0.6+Math.random()*0.9);
      if(pace>hi*2 && Math.random()<0.12) t=hi*(1.5+Math.random()); // a long think, time permitting
      t=Math.min(t, Math.max(250,pace));
      if(mine<20000) t=Math.min(t, Math.max(200, mine/25));  // time trouble: hurry
      t=Math.min(t, Math.max(120, mine-2000));               // never think into a flag
    }
    return t;
  }
  function playCpuMovePaced(mv, myId){
    const wait=Math.max(0, pacedThinkMs()-(Date.now()-cpuThinkStart));
    cpuHoldTimer=setTimeout(()=>{
      cpuHoldTimer=null;
      if(myId!==cpuRequestId) return;                        // undo / new game during the hold
      cpuThinking=false;
      if(G.over||!G.vsCPU||G.turn!==G.cpuColor) return;
      if(mv) doMove(mv,"q");
    }, wait);
  }
  function ensureWorker(){
    if(worker||workerFailed) return;
    try{
      worker=new Worker("cpu-worker.js");
      worker.onmessage=onCpuMessage;
      worker.onerror=onCpuError;
    }catch(e){ workerFailed=true; worker=null; }
  }
  function onCpuMessage(ev){
    const msg=ev.data;
    if(!msg||msg.requestId!==cpuRequestId) return;      // stale response: discard
    if(G.over||!G.vsCPU||G.turn!==G.cpuColor){ cpuThinking=false; return; } // state moved on: discard
    const mv = (msg.type==="move" && msg.move) ? msg.move : fallbackCpuMove();
    playCpuMovePaced(mv, msg.requestId);                 // held until it has "thought" long enough
  }
  function onCpuError(){
    workerFailed=true; try{ worker.terminate(); }catch(e){} worker=null;
    if(cpuThinking && !G.over && G.vsCPU && G.turn===G.cpuColor){
      playCpuMovePaced(fallbackCpuMove(), cpuRequestId);
    }
  }
  function cancelCpuThink(){
    cpuRequestId++; cpuThinking=false;
    if(cpuHoldTimer){ clearTimeout(cpuHoldTimer); cpuHoldTimer=null; }
    if(worker){ try{ worker.terminate(); }catch(e){} worker=null; }
  }
  function requestCpuMove(){
    if(!G||G.over||!G.vsCPU||G.turn!==G.cpuColor) return;
    cpuThinking=true;
    cpuThinkStart=Date.now();
    const myId=++cpuRequestId;
    const tier=G.difficulty||"medium";
    const BUDGET={ easy:60, medium:400, hard:1000, master:1800 };
    const DEPTH ={ easy:2, medium:4, hard:6, master:8 };
    let budgetMs=BUDGET[tier]||400;
    if(G.clock && G.clock.enabled) budgetMs=Math.min(budgetMs, Math.max(40, G.clock[G.cpuColor]*0.04));
    ensureWorker();
    if(!worker){ playCpuMovePaced(fallbackCpuMove(), myId); return; }
    try{
      worker.postMessage({ type:"think", requestId:myId,
        board:G.board.map(p=>p?{o:p.o,t:p.t,dead:!!p.dead}:null),
        turn:G.turn, castle:G.castle?Object.assign({},G.castle):null,
        ep:G.ep?{sq:G.ep.sq,victim:G.ep.victim}:null,
        difficulty:tier, budgetMs, maxDepth:DEPTH[tier]||4,
        // the draw rules' count: the positions since the last capture or pawn
        // move (only those can come round again) and the quiet half-moves
        positions:(G.positions||[]).slice(-((G.halfmove|0)+1)), halfmove:G.halfmove|0 });
    }catch(e){ playCpuMovePaced(fallbackCpuMove(), myId); }
  }

  // ============================================================ wiring
  $("newBtn").addEventListener("click",()=> start(G.mode, G.ending));
  $("overAgain").addEventListener("click",()=>{ $("overOverlay").classList.remove("show"); start(G.mode, G.ending); });
  $("undoBtn").addEventListener("click", undo);
  $("flipBtn").addEventListener("click",()=>{ flipped=!flipped; render(); });
  // Change Mode throws the game away (the menu has no way back), so mid-game
  // it asks first; the old game's CPU and clock stop with it, or a flag
  // behind the menu would still count as a loss
  function toModes(){ cancelCpuThink(); setClockRunning(null); renderClocks(); $("menu").classList.add("show"); }
  $("modeBtn").addEventListener("click",()=>{
    if(window.GameShell && GameShell.askQuit) GameShell.askQuit({ title:"Quit this game?", ok:"Quit" }, toModes); else toModes();
  });
  document.querySelectorAll("#menu .modebtn").forEach(b=> b.addEventListener("click",()=>{
    const mode=b.dataset.mode; if(b.disabled) return;
    if(mode==="3"){ window.location.href="./three.html"; return; }
    $("menu").classList.remove("show");
    if(mode==="4") $("endMenu").classList.add("show");
    else $("setup2Menu").classList.add("show");
  }));
  document.querySelectorAll("#endMenu .modebtn").forEach(b=> b.addEventListener("click",()=>{
    $("endMenu").classList.remove("show"); start(4, parseInt(b.dataset.end,10));
  }));
  // Esc on a setup menu (2-player setup, 4-player end rule) goes back one
  // level, to the mode menu; there, and mid-game, it's left to the shared
  // handler (it leaves for the games page)
  document.addEventListener("keydown",(e)=>{
    if(e.key!=="Escape" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const sub=["setup2Menu","endMenu"].find(id=>$(id).classList.contains("show"));
    if(!sub) return;
    e.preventDefault();
    $(sub).classList.remove("show"); $("menu").classList.add("show");
  });

  // ---- 2P setup menu (opponent / difficulty / side / time control) ----
  $("opponentPick").addEventListener("click",(e)=>{
    const b=e.target.closest(".modebtn"); if(!b) return;
    setup2.opponent=b.dataset.opp;
    [...$("opponentPick").children].forEach(x=>x.classList.toggle("sel", x===b));
    $("cpuOpts").style.display = setup2.opponent==="cpu" ? "block" : "none";
  });
  $("diffPick").addEventListener("click",(e)=>{
    const b=e.target.closest(".chip"); if(!b) return;
    setup2.difficulty=b.dataset.diff;
    [...$("diffPick").children].forEach(x=>x.classList.toggle("sel", x===b));
  });
  $("sidePick").addEventListener("click",(e)=>{
    const b=e.target.closest(".chip"); if(!b) return;
    setup2.side=b.dataset.side;
    [...$("sidePick").children].forEach(x=>x.classList.toggle("sel", x===b));
  });
  $("basePick").addEventListener("click",(e)=>{
    const b=e.target.closest(".chip"); if(!b) return;
    setup2.base=parseInt(b.dataset.base,10);
    [...$("basePick").children].forEach(x=>x.classList.toggle("sel", x===b));
    $("incPick").style.display = setup2.base>0 ? "flex" : "none";
  });
  $("incPick").addEventListener("click",(e)=>{
    const b=e.target.closest(".chip"); if(!b) return;
    setup2.inc=parseInt(b.dataset.inc,10);
    [...$("incPick").children].forEach(x=>x.classList.toggle("sel", x===b));
  });
  $("setup2Start").addEventListener("click",()=>{
    $("setup2Menu").classList.remove("show");
    start(2, null, Object.assign({}, setup2));
  });

  const menuUp=()=> ["menu","setup2Menu","endMenu"].some(id=>$(id).classList.contains("show"));
  // P or the pause button pauses a game in play. The clocks stop, a CPU
  // that was thinking stops and thinks again on the resume, and the board
  // is drawn bare (render). On the card, Restart is the same setup again and
  // Menu the modes; a hidden tab pauses a game whose clock runs (with no
  // clock there is nothing to stop). The game takes no key under the card.
  const P = window.GameShell && GameShell.pausable ? GameShell.pausable({
    canPause:()=> !!G && !G.over && !menuUp() && !$("overOverlay").classList.contains("show"),
    auto:()=> !!(G && G.clock && G.clock.enabled),
    hold:true,
    onChange:(on)=>{
      paused=on;
      document.documentElement.classList.toggle("cafe-held", on);   // (the steam off the cups holds too, cafe.css)
      if(on){
        if(G.clock){ pausedClock=G.clock.running; setClockRunning(null); }
        cancelCpuThink();
      } else {
        if(G.clock && pausedClock) setClockRunning(pausedClock);
        pausedClock=null;
        requestCpuMove();            // (only when it's the CPU's turn)
      }
      render();
    },
    restart:()=> start(G.mode, G.ending),
    menu:toModes
  }) : null;
  // Leaving asks first once a move is on the board of a game still in play
  // (the CPU's turn too), but not from the mode menus: the board behind them
  // is never resumed. The game pauses under the box.
  if(window.GameShell) GameShell.guardLeave({ active:()=> !!G && !G.over && G.history.length>0 && !menuUp(), pausable:P });
  // Menu keys, shown on the buttons. Mode menu: 2 / 4 / 3, the player counts.
  // 2-player setup: 1 2 the opponent, 3-6 the CPU's level, W / B / R the side,
  // Enter starts; the clock, the digits being taken, on the arrows: ← → the
  // time, ↑ ↓ over to the increment row and back (the keys on the chips). 4-player
  // menu: 1 2 3 pick the end rule and Enter starts (a number alone doesn't,
  // so the rules can be gone through first; a click still starts at once).
  // By the board: N new game (asking first once a move's been made, as
  // leaving does), U undo, F flip, C change mode; on the result card Enter
  // is its New Game.
  if(window.GameShell && GameShell.menuKeys){
    GameShell.menuKeys({ active:()=>$("menu").classList.contains("show"), groups:[{ sel:"#menu .modebtn", keys:["2","4","3"], into:".tag" }] });
    GameShell.menuKeys({ active:()=>$("setup2Menu").classList.contains("show"),
      groups:[{ sel:"#opponentPick .modebtn", into:".tag" }, "#diffPick .chip", { sel:"#sidePick .chip", keys:["w","b","r"] }], start:"#setup2Start", space:true });
    if(GameShell.rowKeys) GameShell.rowKeys({ active:()=>$("setup2Menu").classList.contains("show"),
      rows:[{ sel:"#basePick .chip" }, { sel:"#incPick .chip" }] });
    GameShell.menuKeys({ active:()=>$("endMenu").classList.contains("show"), groups:[{ sel:"#endMenu .modebtn", into:".tag", pick:true }] });
    GameShell.menuKeys({ active:()=>!menuUp() && !$("overOverlay").classList.contains("show"),
      groups:[{ sel:"#newBtn", keys:["n"], ask:{ title:"Start a new game?", ok:"New game" } }, { sel:"#undoBtn", keys:["u"] }, { sel:"#flipBtn", keys:["f"] }, { sel:"#modeBtn", keys:["c"] }] });
    GameShell.menuKeys({ active:()=>$("overOverlay").classList.contains("show"), start:"#overAgain", space:true });
  }

  start(2);  // build a board behind the menu
  // the openings table (openings.js: 3,865 lines, about 38 KB gzipped) is
  // fetched once the page itself has loaded, so it never holds up the board,
  // then built behind the menu a slice at a time
  function loadOpenings(){
    const s = document.createElement("script");
    s.src = "openings.js"; s.onload = buildOpenings;
    document.head.appendChild(s);
  }
  if(document.readyState==="complete") setTimeout(loadOpenings, 0);
  else addEventListener("load", () => setTimeout(loadOpenings, 0), { once:true });
})();
