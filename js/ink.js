/* ---------- Handwriting (Enric, 29 November: Boox Note Air4 C) ----------
   1. «Nota a mano» in the Adjuntos of a task: a full-screen sheet of paper written with the pen. Once a pen has touched it, fingers no longer
      draw (the palm resting on the screen leaves no marks); with no pen (an iPhone, a mouse) the finger or the mouse writes. Pressure gives
      the width. Black, blue or red, Deshacer of the last stroke, Borrar todo. Guardar keeps the page as a photo of the task (processPhoto,
      the same encrypted attachment as any photo): no new kind of data.
   2. What another app shares with Tareas (Boox Notes, the gallery): Android only, through the share target of the manifest. sw.js keeps
      the files in IndexedDB (tareas-share) and opens the app with ?shared=<id>; the app offers a new task with the images (and the text
      in its notes) or adding them to a task already there. Only images: a PDF is asked again as an image. */
const INKI = { pen:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 4.5l4 4L8 20H4v-4L15.5 4.5z"/><path d="M13.5 6.5l4 4"/></svg>' };
const INK_COLORS = [['#000000','Negro'],['#1F4FD8','Azul'],['#D81F26','Rojo']];
const INK = { on:false };

function inkSheet(taskId){ const x=task(taskId); if(!x||INK.on) return; if(!teamRoomOk()) return; flushEdits();
  const el=document.createElement('div'); el.id='ink'; el.className='ink'; el.setAttribute('role','dialog'); el.setAttribute('aria-label','Nota a mano');
  el.innerHTML='<div class="ink-bar"><button class="ink-b" data-ink="cancel">Cancelar</button><div class="ink-tools">'+
    INK_COLORS.map((c,i)=>'<button class="ink-c'+(i?'':' on')+'" data-ink-c="'+c[0]+'" aria-label="'+c[1]+'" style="--c:'+c[0]+'"></button>').join('')+
    '<button class="ink-b" data-ink="undo">Deshacer</button><button class="ink-b" data-ink="clear">Borrar</button></div><button class="ink-b strong" data-ink="save">Guardar</button></div>'+
    '<div class="ink-pad"><canvas aria-label="Escribe con el lápiz"></canvas><div class="ink-hint">Escribe con el lápiz</div></div>';
  document.body.appendChild(el); INK.on=true;
  const pad=el.querySelector('.ink-pad'), cv=el.querySelector('canvas'), hint=el.querySelector('.ink-hint');
  const st={taskId, strokes:[], cur:null, color:INK_COLORS[0][0], pen:false, dpr:Math.min(window.devicePixelRatio||1, 3), w:0, h:0, cancelArmed:false, saving:false};
  let ctx=null; try{ ctx=cv.getContext('2d', {desynchronized:true}); }catch(e){} if(!ctx) ctx=cv.getContext('2d'); // desynchronized: less delay under the pen
  const size=()=>{ const r=pad.getBoundingClientRect(); st.w=Math.max(1, Math.round(r.width)); st.h=Math.max(1, Math.round(r.height));
    cv.width=Math.round(st.w*st.dpr); cv.height=Math.round(st.h*st.dpr); cv.style.width=st.w+'px'; cv.style.height=st.h+'px'; redraw(); };
  const width=p=>Math.max(1, 2.4*(0.45+(p==null?0.5:p))); // pressure: 0.45 to 1.45 times the base width
  const seg=(c, a, b, color)=>{ c.strokeStyle=color; c.lineCap='round'; c.lineJoin='round'; c.lineWidth=width(b.p)*st.dpr; c.beginPath(); c.moveTo(a.x*st.dpr, a.y*st.dpr); c.lineTo(b.x*st.dpr, b.y*st.dpr); c.stroke(); };
  const dot=(c, a, color)=>{ c.fillStyle=color; c.beginPath(); c.arc(a.x*st.dpr, a.y*st.dpr, width(a.p)*st.dpr/2, 0, Math.PI*2); c.fill(); };
  const drawStroke=(c, s)=>{ if(s.pts.length===1){ dot(c, s.pts[0], s.color); return; } for(let i=1;i<s.pts.length;i++) seg(c, s.pts[i-1], s.pts[i], s.color); };
  function redraw(){ ctx.clearRect(0,0,cv.width,cv.height); st.strokes.forEach(s=>drawStroke(ctx, s)); hint.hidden=st.strokes.length>0||!!st.cur; }
  const pt=e=>{ const r=cv.getBoundingClientRect(); return {x:e.clientX-r.left, y:e.clientY-r.top, p:e.pointerType==='pen'||e.pressure>0&&e.pressure!==0.5?e.pressure:null}; };
  const accept=e=>{ if(e.pointerType==='pen'){ st.pen=true; return true; } return !st.pen; }; // a pen seen: the palm and the fingers no longer write
  cv.addEventListener('pointerdown', e=>{ if(!accept(e)||e.button>0) return; e.preventDefault(); try{ cv.setPointerCapture(e.pointerId); }catch(_){}
    st.cur={color:st.color, pts:[pt(e)], id:e.pointerId}; hint.hidden=true; dot(ctx, st.cur.pts[0], st.color); disarm(); });
  cv.addEventListener('pointermove', e=>{ const s=st.cur; if(!s||e.pointerId!==s.id) return; e.preventDefault();
    const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e]; (evs.length?evs:[e]).forEach(ev=>{ const p=pt(ev), a=s.pts[s.pts.length-1]; if(Math.abs(p.x-a.x)+Math.abs(p.y-a.y)<0.6) return; s.pts.push(p); seg(ctx, a, p, s.color); }); });
  const end=e=>{ const s=st.cur; if(!s||e.pointerId!==s.id) return; st.cur=null; st.strokes.push(s); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  ['touchstart','touchmove'].forEach(t=>cv.addEventListener(t, e=>e.preventDefault(), {passive:false})); // the page never scrolls nor zooms under the pen
  const disarm=()=>{ if(!st.cancelArmed) return; st.cancelArmed=false; const b=el.querySelector('[data-ink=cancel]'); if(b){ b.textContent='Cancelar'; b.classList.remove('red'); } };
  const close=()=>{ INK.on=false; window.removeEventListener('resize', size); document.removeEventListener('keydown', key, true); el.remove(); };
  const cancel=()=>{ if(!st.strokes.length||st.cancelArmed){ close(); return; } st.cancelArmed=true; const b=el.querySelector('[data-ink=cancel]'); b.textContent='¿Descartar?'; b.classList.add('red'); }; // a second tap discards what was written
  const key=e=>{ if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); cancel(); } else if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'){ e.preventDefault(); e.stopPropagation(); st.strokes.pop(); redraw(); } };
  el.addEventListener('click', async e=>{ const c=e.target.closest('[data-ink-c]'); if(c){ st.color=c.dataset.inkC; el.querySelectorAll('.ink-c').forEach(b=>b.classList.toggle('on', b===c)); disarm(); return; }
    const b=e.target.closest('[data-ink]'); if(!b) return; const k=b.dataset.ink;
    if(k==='cancel'){ cancel(); return; } disarm();
    if(k==='undo'){ st.strokes.pop(); redraw(); return; }
    if(k==='clear'){ st.strokes=[]; redraw(); return; }
    if(k==='save'){ if(st.saving) return; if(!st.strokes.length){ toast('La hoja está en blanco'); return; } st.saving=true;
      try{ const file=await inkFile(st); if(!task(taskId)){ close(); return; } close(); const n=await addPhotos(taskId, [file]); if(n){ log('info','Nota a mano guardada', {strokes:st.strokes.length, w:st.w, h:st.h}); toast('Nota a mano guardada'); } }
      catch(err){ st.saving=false; log('error','Nota a mano no guardada: '+(err&&err.message||err)); toast('No se pudo guardar la nota'); } } });
  window.addEventListener('resize', size); document.addEventListener('keydown', key, true);
  requestAnimationFrame(size); log('info','Nota a mano abierta'); }
// The page as an image: white paper, the strokes as drawn, cut to the part written on (with a margin) so a few lines are not a huge empty sheet
function inkFile(st){ let x0=Infinity, y0=Infinity, x1=-Infinity, y1=-Infinity; st.strokes.forEach(s=>s.pts.forEach(p=>{ x0=Math.min(x0,p.x); y0=Math.min(y0,p.y); x1=Math.max(x1,p.x); y1=Math.max(y1,p.y); }));
  const m=24; x0=Math.max(0, x0-m); y0=Math.max(0, y0-m); x1=Math.min(st.w, x1+m); y1=Math.min(st.h, y1+m);
  const W=Math.max(1, x1-x0), H=Math.max(1, y1-y0), k=Math.min(2, 2048/Math.max(W, H)); // up to 2048 px on the long side, as any photo (decision 29)
  const c=document.createElement('canvas'); c.width=Math.round(W*k); c.height=Math.round(H*k); const g=c.getContext('2d');
  g.fillStyle='#FFFFFF'; g.fillRect(0,0,c.width,c.height);
  st.strokes.forEach(s=>{ const sc=p=>({x:(p.x-x0)*k, y:(p.y-y0)*k, p:p.p}); g.strokeStyle=g.fillStyle=s.color; g.lineCap='round'; g.lineJoin='round';
    const w=p=>Math.max(1, 2.4*(0.45+(p.p==null?0.5:p.p)))*k;
    if(s.pts.length===1){ const a=sc(s.pts[0]); g.beginPath(); g.arc(a.x, a.y, w(s.pts[0])/2, 0, Math.PI*2); g.fill(); return; }
    for(let i=1;i<s.pts.length;i++){ const a=sc(s.pts[i-1]), b=sc(s.pts[i]); g.lineWidth=w(s.pts[i]); g.beginPath(); g.moveTo(a.x,a.y); g.lineTo(b.x,b.y); g.stroke(); } });
  return new Promise((res, rej)=>c.toBlob(b=>b?res(new File([b], 'nota-a-mano.png', {type:'image/png'})):rej(new Error('sin imagen')), 'image/png')); }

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
