/* ---------- Handwriting (Enric, 29 November: Boox Note Air4 C) ----------
   1. «Nota a mano»: pages written with the pen, in the Adjuntos of a task and in the notes of a project. A page is a sheet of A4 proportions
      (1000 by 1414 units, the same on every screen). Bolígrafo, Pluma, Rotulador, Lápiz and Subrayador, with their colours, and the Goma,
      which takes whole strokes away (also the eraser end of a pen). Once a pen has touched the page, fingers no longer draw (the palm resting
      on the screen leaves no marks); with no pen (an iPhone, a mouse) the finger or the mouse writes. Pressure gives the width.
      A page is kept as an SVG file: an image every device shows, and its strokes inside (metadata «tareas-ink»), so it opens again to go
      on writing on any device. It is an attachment of kind photo with mime image/svg+xml, encrypted and synced as any other; on a project
      note, its task_id is the note's id. Saving again makes a new attachment with the same creation time and deletes the previous one.
   2. «Acta con Claude»: the pages and photos of a task or note, as images, with a request for the minutes and the actions, one per line,
      to paste back into Tareas.
   3. What another app shares with Tareas (Boox Notes, the gallery): Android only, through the share target of the manifest. sw.js keeps
      the files in IndexedDB (tareas-share) and opens the app with ?shared=<id>; the app offers a new task with the images (and the text
      in its notes) or adding them to a task already there. Only images: a PDF is asked again as an image. */
const INKI = { pen:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 4.5l4 4L8 20H4v-4L15.5 4.5z"/><path d="M13.5 6.5l4 4"/></svg>',
  ballpoint:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3l4 4L9 19l-5 1 1-5L17 3z"/></svg>',
  fountain:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21v-5"/><path d="M8 11l4-8 4 8-4 5-4-5z"/><circle cx="12" cy="10" r="1"/></svg>',
  marker:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4l5 5-8 8H7v-5l8-8z"/><path d="M7 17l-3 3"/></svg>',
  pencil:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3l5 5L9 20H4v-5L16 3z"/><path d="M4 15l5 5" stroke-dasharray="2 2"/></svg>',
  hl:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14l8-8 3 3-8 8-4 1 1-4z"/><path d="M3 21h9" stroke-width="3"/></svg>',
  eraser:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 21h12"/><path d="M4 16l9-9 6 6-6 6H8l-4-3z"/></svg>',
  close:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  undo:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/></svg>',
  clear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 10l6 6M15 10l-6 6"/></svg>',
  page:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M12 12v6M9 15h6"/></svg>',
  trash:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  claude:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/></svg>' };
const INK_W=1000, INK_H=1414, INK_MIME='image/svg+xml';
// The tools: base width in page units, how much pressure changes it, opacity and whether it marks under the ink (the highlighter)
const INK_TOOLS = { pen:{l:'Bolígrafo', i:'ballpoint', w:2.2, pr:0.9}, fountain:{l:'Pluma', i:'fountain', w:3.2, pr:1.4}, marker:{l:'Rotulador', i:'marker', w:7, pr:0},
  pencil:{l:'Lápiz', i:'pencil', w:1.7, pr:0.6, a:0.72}, hl:{l:'Subrayador', i:'hl', w:22, pr:0, a:0.38, under:true}, eraser:{l:'Goma', i:'eraser'} };
const INK_INK = [['#000000','Negro'],['#5A5A5E','Gris'],['#1F4FD8','Azul'],['#D81F26','Rojo'],['#1E8E3E','Verde'],['#E8710A','Naranja'],['#7B2CBF','Morado']];
const INK_HL = [['#FFE600','Amarillo'],['#7CFC5A','Verde'],['#FF7EB6','Rosa'],['#6EC6FF','Celeste']];
const INK = { on:false };
const isInk = a => !!a && a.kind==='photo' && baseMime(a.mime)===INK_MIME;
const inkHost = id => task(id) || noteRec(id) || null; // a task, or a project note
const inkTitle = () => 'Nota a mano, '+new Date().toLocaleDateString('es-ES', {day:'numeric', month:'long'});

/* ---------- Drawing a stroke (the editor, the exported page, the thumbnail): the same code everywhere ---------- */
// A stroke: {t: tool, c: colour, p: [x, y, pressure, x, y, pressure, ...]} in page units; pressure -1 when the device gives none
function inkWidth(s, pr){ const T=INK_TOOLS[s.t]||INK_TOOLS.pen; const q=pr<0?0.5:pr; return T.w*(T.pr?Math.max(0.25, 1+T.pr*(q-0.5)):1); }
function inkDraw(g, s, k, ox, oy){ const T=INK_TOOLS[s.t]||INK_TOOLS.pen, p=s.p, n=p.length/3; if(!n) return;
  g.save(); g.globalAlpha=T.a||1; g.globalCompositeOperation=T.under?'multiply':'source-over'; g.strokeStyle=g.fillStyle=s.c; g.lineCap=T.under?'butt':'round'; g.lineJoin='round';
  const X=i=>ox+p[i*3]*k, Y=i=>oy+p[i*3+1]*k;
  if(n===1){ g.beginPath(); g.arc(X(0), Y(0), inkWidth(s, p[2])*k/2, 0, Math.PI*2); g.fill(); g.restore(); return; }
  if(!T.pr||T.a){ g.lineWidth=inkWidth(s, -1)*k; g.beginPath(); g.moveTo(X(0), Y(0)); for(let i=1;i<n;i++) g.lineTo(X(i), Y(i)); g.stroke(); } // even width (and translucent ones in one pass, so overlaps do not darken)
  else for(let i=1;i<n;i++){ g.lineWidth=inkWidth(s, p[i*3+2])*k; g.beginPath(); g.moveTo(X(i-1), Y(i-1)); g.lineTo(X(i), Y(i)); g.stroke(); }
  g.restore(); }
function inkCanvas(strokes, scale){ const c=document.createElement('canvas'); c.width=Math.round(INK_W*scale); c.height=Math.round(INK_H*scale); const g=c.getContext('2d');
  g.fillStyle='#FFFFFF'; g.fillRect(0,0,c.width,c.height); strokes.filter(s=>(INK_TOOLS[s.t]||{}).under).concat(strokes.filter(s=>!(INK_TOOLS[s.t]||{}).under)).forEach(s=>inkDraw(g, s, scale, 0, 0)); return c; }
const canvasBlob = (c, type, q) => new Promise((res, rej)=>c.toBlob(b=>b?res(b):rej(new Error('sin imagen')), type, q));
// The SVG kept in the attachment: what any device shows, and the strokes to go on writing
function inkSVG(strokes){ const r=v=>Math.round(v*10)/10, w=s=>Math.round(inkWidth(s, -1)*10)/10, ord=strokes.filter(s=>(INK_TOOLS[s.t]||{}).under).concat(strokes.filter(s=>!(INK_TOOLS[s.t]||{}).under));
  const path=s=>{ const T=INK_TOOLS[s.t]||INK_TOOLS.pen, p=s.p, n=p.length/3; if(!n) return ''; let d='M'+r(p[0])+' '+r(p[1]); for(let i=1;i<n;i++) d+='L'+r(p[i*3])+' '+r(p[i*3+1]); if(n===1) d+='l0.1 0';
    return '<path d="'+d+'" fill="none" stroke="'+s.c+'" stroke-width="'+w(s)+'" stroke-linecap="'+(T.under?'butt':'round')+'" stroke-linejoin="round"'+(T.a?' stroke-opacity="'+T.a+'"':'')+(T.under?' style="mix-blend-mode:multiply"':'')+'/>'; };
  const data=JSON.stringify({v:1, w:INK_W, h:INK_H, s:strokes.map(s=>({t:s.t, c:s.c, p:s.p.map((v,i)=>i%3===2?Math.round(v*100)/100:r(v))}))});
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+INK_W+' '+INK_H+'" width="'+INK_W+'" height="'+INK_H+'"><rect width="100%" height="100%" fill="#FFFFFF"/>'+ord.map(path).join('')+
    '<metadata id="tareas-ink">'+data.replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</metadata></svg>'; }
function inkParse(text){ const m=String(text||'').match(/<metadata id="tareas-ink">([\s\S]*?)<\/metadata>/); if(!m) return null;
  try{ const o=JSON.parse(m[1].replace(/&lt;/g,'<').replace(/&amp;/g,'&')); return Array.isArray(o.s)?o.s.filter(s=>s&&Array.isArray(s.p)&&s.p.length>=3&&INK_TOOLS[s.t]&&s.t!=='eraser'):null; }catch(e){ return null; } }

/* ---------- The editor ---------- */
// host: a task or a project note; attId: the page to go on writing (null: a new page). o.fresh: a project note just made for it (dropped if
// nothing is kept). Opening an existing page needs its file: here, or downloaded
async function inkOpen(hostId, attId, o){ o=o||{}; if(INK.on||!inkHost(hostId)) return; if(!teamRoomOk()) return; flushEdits();
  let strokes=[]; if(attId){ const a=att(attId); if(!a) return; const f=await attFile(a); if(!f){ toast('La página no está en este dispositivo todavía'); return; }
    strokes=inkParse(await f.text()); if(!strokes){ openViewer(a.taskId, a.id); return; } } // a page without its strokes (another app): shown, not edited
  inkSheet(hostId, attId, strokes, o); }
// Two canvases: the page (opaque, low latency, what is kept) and above it the stroke being written with a translucent tool (Lápiz, Subrayador),
// drawn whole each frame so its overlaps do not darken. The opaque tools write straight on the page, segment by segment, as the pen moves.
// Speed (Enric, 29 November, writing felt slow on the Boox): pointerrawupdate where the browser has it (not tied to the screen's frames),
// the coalesced points, the canvas position read once per stroke, no full redraw when an opaque stroke ends, and redraws grouped per frame
function inkSegs(g, s, from, k){ const T=INK_TOOLS[s.t]||INK_TOOLS.pen, p=s.p, n=p.length/3; if(n<2||from>=n) return; from=Math.max(1, from);
  g.globalAlpha=1; g.globalCompositeOperation='source-over'; g.strokeStyle=s.c; g.lineCap='round'; g.lineJoin='round';
  if(!T.pr){ g.lineWidth=inkWidth(s,-1)*k; g.beginPath(); g.moveTo(p[(from-1)*3]*k, p[(from-1)*3+1]*k); for(let i=from;i<n;i++) g.lineTo(p[i*3]*k, p[i*3+1]*k); g.stroke(); return; }
  for(let i=from;i<n;i++){ g.lineWidth=inkWidth(s, p[i*3+2])*k; g.beginPath(); g.moveTo(p[(i-1)*3]*k, p[(i-1)*3+1]*k); g.lineTo(p[i*3]*k, p[i*3+1]*k); g.stroke(); } }
const inkSeeThrough = s => { const T=INK_TOOLS[s.t]||{}; return !!(T.a||T.under); };
function inkSheet(hostId, attId, strokes0, o){ o=o||{}; if(INK.on||!inkHost(hostId)) return; if(!teamRoomOk()) return; flushEdits();
  const pref=Object.assign({t:'pen', c:'#000000', h:'#FFE600'}, DB.settings.ink||{}); if(!INK_TOOLS[pref.t]) pref.t='pen';
  const el=document.createElement('div'); el.id='ink'; el.className='ink'; el.setAttribute('role','dialog'); el.setAttribute('aria-label','Nota a mano');
  const btn=(k, l, ic, cls)=>'<button class="ink-r'+(cls?' '+cls:'')+'" data-ink="'+k+'" aria-label="'+l+'" title="'+l+'">'+INKI[ic]+'</button>';
  const toolBtn=k=>'<button class="ink-r ink-t" data-ink-t="'+k+'" aria-label="'+INK_TOOLS[k].l+'" title="'+INK_TOOLS[k].l+'">'+INKI[INK_TOOLS[k].i]+'</button>';
  el.innerHTML='<div class="ink-rail">'+btn('cancel','Cancelar','close')+btn('save','Guardar','check','strong')+'<i class="ink-sep"></i>'+
    Object.keys(INK_TOOLS).map(toolBtn).join('')+'<i class="ink-sep"></i><div class="ink-cols"></div><i class="ink-sep"></i>'+
    btn('undo','Deshacer','undo')+btn('clear','Borrar la hoja','clear')+btn('page','Página nueva','page')+(attId?btn('del','Eliminar página','trash','red'):'')+'</div>'+
    '<div class="ink-pad"><canvas class="ink-base" aria-label="Escribe con el lápiz"></canvas><canvas class="ink-live" aria-hidden="true"></canvas><div class="ink-hint">Escribe con el lápiz</div></div>'+
    '<div class="ink-tip" hidden></div>';
  document.body.appendChild(el); INK.on=true;
  const pad=el.querySelector('.ink-pad'), cv=el.querySelector('.ink-base'), lv=el.querySelector('.ink-live'), hint=el.querySelector('.ink-hint'), tip=el.querySelector('.ink-tip');
  const st={strokes:(strokes0||[]).slice(), hist:[], cur:null, tool:pref.t, color:pref.c, hcolor:pref.h, pen:false, k:1, dpr:Math.min(window.devicePixelRatio||1, 3), armed:null, saving:false, dirty:false, R:null, raf:0, full:false, over:false};
  let g=null; try{ g=cv.getContext('2d', {desynchronized:true, alpha:false}); }catch(e){} if(!g) g=cv.getContext('2d'); // desynchronized and opaque: the shortest way to the screen
  const lg=lv.getContext('2d'), K=()=>st.k*st.dpr;
  const paint=()=>{ const sel=(q,k)=>el.querySelectorAll(q).forEach(b=>b.classList.toggle('on', b.dataset[k]===(k==='inkT'?st.tool:st.tool==='hl'?st.hcolor:st.color)));
    const pal=st.tool==='hl'?INK_HL:INK_INK; el.querySelector('.ink-cols').innerHTML=st.tool==='eraser'?'':pal.map(c=>'<button class="ink-c" data-ink-c="'+c[0]+'" aria-label="'+c[1]+'" title="'+c[1]+'" style="--c:'+c[0]+'"></button>').join('');
    sel('.ink-t','inkT'); sel('.ink-c','inkC'); };
  const size=()=>{ const r=pad.getBoundingClientRect(), W=Math.max(1, r.width-8), H=Math.max(1, r.height-8); st.k=Math.min(W/INK_W, H/INK_H);
    const w=Math.round(INK_W*st.k), h=Math.round(INK_H*st.k), x=Math.round((r.width-w)/2)+'px', y=Math.round((r.height-h)/2)+'px';
    [cv, lv].forEach(c=>{ c.width=Math.round(w*st.dpr); c.height=Math.round(h*st.dpr); c.style.width=w+'px'; c.style.height=h+'px'; c.style.left=x; c.style.top=y; }); redraw(); };
  function redraw(){ st.full=false; g.setTransform(1,0,0,1,0,0); g.globalAlpha=1; g.globalCompositeOperation='source-over'; g.fillStyle='#FFFFFF'; g.fillRect(0,0,cv.width,cv.height); const k=K();
    st.strokes.filter(s=>INK_TOOLS[s.t].under).forEach(s=>inkDraw(g, s, k, 0, 0)); st.strokes.filter(s=>!INK_TOOLS[s.t].under).forEach(s=>inkDraw(g, s, k, 0, 0));
    hint.hidden=st.strokes.length>0||!!st.cur; }
  const overlay=()=>{ st.over=false; lg.clearRect(0,0,lv.width,lv.height); const c=st.cur; if(c&&c.s) inkDraw(lg, c.s, K(), 0, 0); };
  const frame=()=>{ st.raf=0; if(st.full) redraw(); if(st.over) overlay(); };
  const later=what=>{ st[what]=true; if(!st.raf) st.raf=requestAnimationFrame(frame); };
  const flush=()=>{ if(st.raf){ cancelAnimationFrame(st.raf); st.raf=0; } if(st.full) redraw(); if(st.over) overlay(); };
  const at=e=>{ const R=st.R; return [(e.clientX-R.left)/st.k, (e.clientY-R.top)/st.k, e.pointerType==='pen'||(e.pressure>0&&e.pressure!==0.5)?e.pressure:-1]; };
  const accept=e=>{ if(e.pointerType==='pen'){ st.pen=true; return true; } return !st.pen; }; // a pen seen: the palm and the fingers no longer write
  const erasing=e=>st.tool==='eraser'||e.button===5||(e.buttons&32); // the Goma, or the eraser end of the pen
  const snap=()=>{ st.hist.push(st.strokes.slice()); if(st.hist.length>200) st.hist.shift(); st.dirty=true; };
  const eraseAt=pt=>{ const r=14; const near=(ax,ay,bx,by)=>{ const vx=bx-ax, vy=by-ay, l=vx*vx+vy*vy, t=l?Math.max(0, Math.min(1, ((pt[0]-ax)*vx+(pt[1]-ay)*vy)/l)):0, dx=ax+t*vx-pt[0], dy=ay+t*vy-pt[1]; return dx*dx+dy*dy; };
    const hit=s=>{ const w=inkWidth(s,-1)/2+r, p=s.p; if(p.length===3) return near(p[0],p[1],p[0],p[1])<=w*w; for(let i=3;i<p.length;i+=3) if(near(p[i-3],p[i-2],p[i],p[i+1])<=w*w) return true; return false; }; // along the line, not only at its points
    const keep=st.strokes.filter(s=>!hit(s)); if(keep.length!==st.strokes.length){ if(!st.cur.erased){ snap(); st.cur.erased=true; } st.strokes=keep; later('full'); } };
  pad.addEventListener('pointerdown', e=>{ if(e.target!==cv&&e.target!==lv) return; if(!accept(e)||(e.button>0&&e.button!==5)) return; e.preventDefault(); try{ pad.setPointerCapture(e.pointerId); }catch(_){} disarm();
    st.R=cv.getBoundingClientRect(); const pt=at(e); hint.hidden=true; if(erasing(e)){ st.cur={erase:true, id:e.pointerId}; eraseAt(pt); return; }
    const c=st.tool==='hl'?st.hcolor:st.color; st.cur={s:{t:st.tool, c, p:pt.slice()}, id:e.pointerId};
    if(inkSeeThrough(st.cur.s)) later('over'); else { g.globalAlpha=1; g.globalCompositeOperation='source-over'; g.fillStyle=c; g.beginPath(); g.arc(pt[0]*K(), pt[1]*K(), inkWidth(st.cur.s, pt[2])*K()/2, 0, Math.PI*2); g.fill(); } });
  const move=e=>{ const c=st.cur; if(!c||e.pointerId!==c.id) return; if(e.type==='pointerrawupdate') c.raw=true; else if(c.raw) return; // the raw events, where they come, are enough
    const evs=e.getCoalescedEvents?e.getCoalescedEvents():[], list=evs.length?evs:[e];
    if(c.erase){ list.forEach(ev=>eraseAt(at(ev))); return; }
    const p=c.s.p, from=p.length/3; list.forEach(ev=>{ const pt=at(ev), n=p.length; if(Math.abs(pt[0]-p[n-3])+Math.abs(pt[1]-p[n-2])<0.6) return; p.push(pt[0], pt[1], pt[2]); });
    if(p.length/3===from) return; if(inkSeeThrough(c.s)) later('over'); else inkSegs(g, c.s, from, K()); };
  pad.addEventListener('pointermove', move); if('onpointerrawupdate' in window) pad.addEventListener('pointerrawupdate', move);
  const end=e=>{ const c=st.cur; if(!c||e.pointerId!==c.id) return; st.cur=null; if(c.erase){ flush(); return; }
    snap(); st.strokes.push(c.s); lg.clearRect(0,0,lv.width,lv.height); st.over=false;
    if(INK_TOOLS[c.s.t].under) st.full=true; else if(inkSeeThrough(c.s)) inkDraw(g, c.s, K(), 0, 0); // the highlighter goes under the ink: the page is drawn again
    flush(); };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  ['touchstart','touchmove'].forEach(t=>pad.addEventListener(t, e=>e.preventDefault(), {passive:false})); // the page never scrolls nor zooms under the pen
  const TIPS={cancel:'Toca otra vez para descartar', del:'Toca otra vez para eliminar la página'};
  const disarm=()=>{ if(!st.armed) return; const b=el.querySelector('[data-ink="'+st.armed+'"]'); if(b) b.classList.remove('armed'); tip.hidden=true; st.armed=null; };
  const arm=k=>{ disarm(); st.armed=k; const b=el.querySelector('[data-ink="'+k+'"]'); if(!b) return; b.classList.add('armed'); tip.textContent=TIPS[k]; tip.hidden=false;
    const r=b.getBoundingClientRect(); tip.style.top=Math.round(r.top+r.height/2)+'px'; tip.style.left=Math.round(r.right+8)+'px'; };
  const close=()=>{ INK.on=false; if(st.raf) cancelAnimationFrame(st.raf); window.removeEventListener('resize', size); document.removeEventListener('keydown', key, true); el.remove(); };
  const drop=()=>{ close(); if(o.fresh&&!attOf(hostId).length){ const n=noteRec(hostId); if(n){ DB.projectNotes=DB.projectNotes.filter(x=>x!==n); save(); if(!UI.wide&&UI.stack.length&&UI.stack[UI.stack.length-1].id===hostId) pop(); else render(); } } };
  const cancel=()=>{ if(!st.dirty||st.armed==='cancel'){ drop(); return; } arm('cancel'); }; // a second tap discards what was written
  const key=e=>{ if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); cancel(); } else if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){ e.preventDefault(); e.stopPropagation(); undo(); } };
  const undo=()=>{ if(!st.hist.length) return; st.strokes=st.hist.pop(); st.dirty=true; redraw(); };
  const keep=async()=>{ if(st.saving) return false; if(!st.strokes.length){ toast('La hoja está en blanco'); return false; } st.saving=true;
    try{ const id=await inkSave(hostId, attId, st.strokes); if(!id){ st.saving=false; return false; } attId=id; st.dirty=false; st.saving=false; return true; }
    catch(err){ st.saving=false; log('error','Nota a mano no guardada: '+(err&&err.message||err)); toast('No se pudo guardar la nota'); return false; } };
  el.addEventListener('click', async e=>{ const t=e.target.closest('[data-ink-t]'); if(t){ st.tool=t.dataset.inkT; inkPref(st); paint(); disarm(); return; }
    const c=e.target.closest('[data-ink-c]'); if(c){ if(st.tool==='hl') st.hcolor=c.dataset.inkC; else st.color=c.dataset.inkC; inkPref(st); paint(); disarm(); return; }
    const b=e.target.closest('[data-ink]'); if(!b) return; const k=b.dataset.ink;
    if(k==='cancel'){ cancel(); return; }
    if(k==='del'){ if(st.armed!=='del'){ arm('del'); return; } close(); inkDelete(attId); return; }
    disarm();
    if(k==='undo'){ undo(); return; }
    if(k==='clear'){ if(!st.strokes.length) return; snap(); st.strokes=[]; redraw(); return; }
    if(k==='save'){ if(!st.dirty&&attId){ close(); return; } if(await keep()){ close(); toast('Nota a mano guardada'); } return; }
    if(k==='page'){ if(st.dirty||!attId){ if(!await keep()) return; } close(); toast('Página guardada'); inkSheet(hostId, null, [], {}); } });
  window.addEventListener('resize', size); document.addEventListener('keydown', key, true);
  paint(); requestAnimationFrame(size); log('info', attId?'Nota a mano abierta':'Nota a mano nueva'); }
function inkPref(st){ const was=DB.settings.ink||{}; DB.settings.ink={t:st.tool==='eraser'?(was.t||'pen'):st.tool, c:st.color, h:st.hcolor}; try{ save(); }catch(e){} } // the last tool that writes and its colours, on this device (the Goma is not kept)
// Keeps the page: a new attachment (the creation time of the page it replaces, so it keeps its place); the replaced one leaves
async function inkSave(hostId, oldId, strokes){ const host=inkHost(hostId); if(!host) return null; if(!teamRoomOk()) return null;
  const blob=new Blob([inkSVG(strokes)], {type:INK_MIME}), c=inkCanvas(strokes, THUMB_SIDE*1.4/INK_W), thumb=await canvasBlob(c, 'image/jpeg', THUMB_Q);
  const id=uid(), now=new Date().toISOString(), old=oldId?att(oldId):null;
  await FS.putFile(id, blob, {pending:true, thumb}); fuMake(id,'t',thumb);
  batch(()=>{ if(old) DB.attachments=DB.attachments.filter(a=>a.id!==old.id);
    DB.attachments.push({id, taskId:hostId, kind:'photo', path:null, mime:INK_MIME, size:blob.size, width:INK_W, height:INK_H, durationMs:null, created:old?old.created:now, modified:now});
    inkTouch(hostId); });
  log('info', old?'Nota a mano actualizada':'Nota a mano guardada', {strokes:strokes.length, size:blob.size}); haptic(8); attFlushSoon(); inkRepaint(hostId); return id; }
// A page added, changed or removed makes its task or its note newer (decision 29: as any attachment)
function inkTouch(hostId){ if(task(hostId)) updTask(hostId, {}); else { const n=noteRec(hostId); if(n){ n.modified=new Date().toISOString(); } save(); } }
function inkRepaint(hostId){ if(task(hostId)) attPaint(hostId); else { if(busyEditing()||touchDrag){ staleView=true; return; } render(); } }
function inkDelete(id){ const a=att(id); if(!a) return; const host=a.taskId; batch(()=>{ DB.attachments=DB.attachments.filter(x=>x.id!==id); inkTouch(host); }); haptic(14); inkRepaint(host); log('info','Página a mano eliminada');
  toast('Página eliminada', ()=>{ if(!att(a.id)) batch(()=>{ DB.attachments.push(a); inkTouch(host); }); inkRepaint(host); }); }

/* ---------- Project notes: their handwritten pages ---------- */
function inkNoteGroupHTML(n){ const ps=attOf(n.id,'photo');
  return '<div class="nink" data-note="'+esc(n.id)+'">'+(ps.length?'<div class="group-title">Páginas a mano</div><div class="group att-group"><div class="att-grid">'+ps.map(attTileHTML).join('')+'</div>'+
    '<button class="cell link" data-act="inkClaude">'+INKI.claude+'<span class="lbl">Acta con Claude</span></button></div>':'')+
    '<div class="group"><button class="cell link" data-act="inkNotePage">'+INKI.pen+'<span class="lbl">'+(ps.length?'Añadir página a mano':'Escribir a mano')+'</span></button></div></div>'; }
// «Nueva nota a mano» in a project's notes: a note titled with the day, and its first page open at once
function newInkNote(pid){ const n=newNote(pid); if(!n) return; n.title=inkTitle(); save(); if(UI.wide) render(); else { const t=document.querySelector('.screen.note [data-role=ntitle]'); if(t){ t.value=n.title; t.blur(); } }
  inkSheet(n.id, null, [], {fresh:true}); }

/* ---------- Acta con Claude ---------- */
// The pages and photos of a task or a note as images, and a request for the minutes and the actions one per line («Acción (Responsable) día»),
// the way Pegar varias líneas creates tasks. Shared where the device can share files (the Claude app among them); else the images are
// downloaded. The request is copied too, for an app that keeps the images and drops the text
async function inkClaude(hostId){ const x=task(hostId), n=x?null:noteRec(hostId); if(!x&&!n) return; flushEdits();
  const ps=attOf(hostId,'photo'); if(!ps.length){ toast('No hay páginas ni fotos que enviar'); return; }
  const files=[]; let k=0;
  for(const a of ps){ k++; const f=await attFile(a); if(!f) continue;
    if(isInk(a)){ const s=inkParse(await f.text()); if(!s) continue; const png=await canvasBlob(inkCanvas(s, 1.6), 'image/png'); files.push(new File([png], 'pagina-'+k+'.png', {type:'image/png'})); }
    else files.push(new File([f], 'foto-'+k+'.'+(ATT_EXT[baseMime(a.mime)]||'jpg'), {type:baseMime(a.mime)||'image/jpeg'})); }
  if(!files.length){ toast('Las páginas no están en este dispositivo todavía'); return; }
  const text=actaPrompt(x||n, !!x); log('info','Acta con Claude', {pages:files.length});
  try{ await navigator.clipboard.writeText(text); }catch(e){}
  if(navigator.canShare&&navigator.canShare({files})){ try{ await navigator.share({files, text, title:'Acta'}); toast('Petición copiada también, por si Claude solo recibe las imágenes'); return; }catch(e){ if(e&&e.name==='AbortError') return; } }
  files.forEach(f=>{ const u=URL.createObjectURL(f), l=document.createElement('a'); l.href=u; l.download=f.name; document.body.appendChild(l); l.click(); l.remove(); setTimeout(()=>URL.revokeObjectURL(u), 4000); });
  toast('Imágenes descargadas y petición copiada: pégalas en Claude'); }
function actaPrompt(r, isTask){ const p=proj(r.projectId), title=String((isTask?r.title:r.title)||'').trim()||'Reunión', notes=String((isTask?r.notes:r.body)||'').trim();
  const d=isTask&&r.date?r.date:localDay(r.created||new Date().toISOString())||todayStr(), day=new Date(d+'T12:00:00').toLocaleDateString('es-ES', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
  return ['Redacta el acta de esta reunión a partir de mis notas manuscritas, que van en las imágenes.', '', 'Reunión: '+title]
    .concat(p?['Proyecto: '+p.name]:[]).concat(['Fecha: '+day]).concat(notes?['', 'Notas escritas:', notes]:[])
    .concat(['', 'Estructura: asistentes, temas tratados, acuerdos y próximos pasos. Redacción sobria, en español, sin añadir nada que no esté en las notas; lo que no se lea, márcalo como [ilegible].',
      '', 'Al final, en un bloque aparte titulado «Tareas», escribe cada acción en una línea, sin viñetas ni números, así: «Acción (Responsable) día», por ejemplo «Enviar la propuesta revisada (Jorge) viernes». Si no hay responsable o día, quítalos. Ese bloque lo pegaré en mi app de tareas.']).join('\n'); }

/* ---------- Shared from another app (Android) ---------- */
const SHARE_IDB='tareas-share';
function shareIdb(){ return new Promise((res, rej)=>{ const r=indexedDB.open(SHARE_IDB, 1); r.onupgradeneeded=()=>r.result.createObjectStore('items'); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); }
async function shareTake(id){ const d=await shareIdb(); try{ return await new Promise((res, rej)=>{ const tx=d.transaction('items','readwrite'), s=tx.objectStore('items'); let v=null;
    const q=s.get(id); q.onsuccess=()=>{ v=q.result||null; s.delete(id); }; tx.oncomplete=()=>res(v); tx.onerror=()=>rej(tx.error); }); } finally{ d.close(); } }
async function shareInbound(id){ let it=null; try{ it=id&&id!=='error'?await shareTake(id):null; }catch(e){ log('warn','Compartido: no se pudo leer: '+(e&&e.message||e)); }
  if(!it){ toast('No se pudo recibir lo compartido'); return; }
  const files=(it.files||[]).map(f=>f&&f.blob?(f.blob instanceof File?f.blob:new File([f.blob], f.name||'imagen', {type:f.type||f.blob.type||''})):null).filter(Boolean);
  const imgs=files.filter(f=>/^image\//.test(f.type||'')), others=files.length-imgs.length;
  const text=[it.title, it.text, it.url].map(v=>String(v||'').trim()).filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join('\n');
  log('info','Recibido de otra app', {images:imgs.length, others, text:!!text});
  if(!imgs.length){ if(others){ toast('Solo se pueden recibir imágenes. Comparte la página como imagen (PNG)'); if(!text) return; }
    if(text){ addSheet(null, text.split('\n')[0].slice(0,200)); } return; }
  shareSheet2(imgs, text, others); }
// The images received: a new task (the first line of the text, or «Nota a mano» and the day, as its title; the rest of the text in its notes)
// or one of the open tasks of the space, searched by its title
function shareSheet2(imgs, text, others){ const lines=text?text.split('\n'):[], title0=(lines[0]||'Nota a mano, '+new Date().toLocaleDateString('es-ES', {day:'numeric', month:'long'})).slice(0,200), notes=lines.slice(1).join('\n');
  const n=imgs.length, what=n===1?'1 imagen':n+' imágenes';
  const list=q=>{ const k=norm(q||'').trim(); return pendingFor('todas').concat(spaceTasks().filter(x=>x.status==='waiting')).filter((x,i,a)=>a.indexOf(x)===i).filter(x=>!k||norm(x.title||'').includes(k))
    .sort((a,b)=>(b.modified||'')<(a.modified||'')?-1:1).slice(0,8); };
  const rows=q=>{ const xs=list(q); return xs.length?xs.map(x=>'<button class="cell" data-shto="'+esc(x.id)+'"><span class="lbl">'+esc(x.title||'Sin título')+'</span>'+I.chev.replace('<svg','<svg class="chev"')+'</button>').join(''):'<div class="cell"><span class="lbl" style="color:var(--ink2)">Ninguna tarea con ese nombre</span></div>'; };
  openSheet(sheadHTML('Nota recibida', 'Cancelar', 'Crear tarea')+'<div class="hint" style="margin:0 0 10px">'+what+(others?', y '+others+(others===1?' archivo que no es imagen y no se guarda':' archivos que no son imagen y no se guardan'):'')+'.</div>'+
    '<input class="titlein" data-role="shtitle" value="'+esc(title0)+'" placeholder="Título de la tarea" autocomplete="off" enterkeyhint="done">'+
    '<div class="group-title" style="margin-top:16px">O añádela a una tarea</div><input class="titlein shsearch" data-role="shq" placeholder="Buscar tarea" autocomplete="off" enterkeyhint="search">'+
    '<div class="group shlist">'+rows('')+'</div>', s=>{
    const q=$('[data-role=shq]', s), box=$('.shlist', s); q.addEventListener('input', ()=>{ box.innerHTML=rows(q.value); });
    const into=async(id, made)=>{ closeSheet(); const k=await addPhotos(id, imgs); if(!k) return; log('info', made?'Nota recibida, tarea nueva':'Nota recibida, añadida a una tarea', {n:k}); openDetail(id);
      toast(made?'Tarea creada con la nota':'Nota añadida a «'+clipTitle((task(id)||{}).title)+'»'); };
    s.onclick=e=>{ const t=e.target.closest('[data-shto]'); if(t){ into(t.dataset.shto, false); return; }
      const b=e.target.closest('[data-x]'); if(!b) return; if(b.dataset.x!=='ok'){ closeSheet(); return; }
      const ti=($('[data-role=shtitle]', s).value||'').trim()||title0; const x=addTask({title:ti, notes}); into(x.id, true); }; }); }
