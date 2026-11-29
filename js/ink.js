/* ---------- Notes from the Boox (Enric, 29 November: Boox Note Air4 C) ----------
   1. Pages of a task or of a project note. The handwriting editor of v0.41.0 and v0.41.1 is gone (v0.42.0, Enric: the e-ink screen did
      not refresh well); the pages written with it stay as images (SVG with their strokes, drawn here for thumbnails and the Acta) and can
      still be opened, deleted and sent to Claude. On a project note, an attachment's task_id is the note's id (inkHost).
   2. «Importar PDF» (v0.42.0): a PDF exported from Boox Notes becomes a project note with one image per page (JPEG, 2048 px on its long side,
      decision 29.1), from the notes of a project or shared from another app. pdf.js (vendor/pdfjs-3.11.174, legacy build) loads only then,
      with isEvalSupported off.
   3. «Acta con Claude»: the pages and photos of a task or note, as images, with a request for the minutes and the actions, one per line,
      to paste back into Tareas.
   4. What another app shares with Tareas (Boox Notes, the gallery): Android only, through the share target of the manifest. sw.js keeps
      the files in IndexedDB (tareas-share) and opens the app with ?shared=<id>; images go to a new task or one already there, a PDF to a
      project note. */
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
  pdf:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M12 11v6M9 14l3 3 3-3"/></svg>',
  claude:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/></svg>' };
const INK_W=1000, INK_H=1414, INK_MIME='image/svg+xml';
// The tools: base width in page units, how much pressure changes it, opacity and whether it marks under the ink (the highlighter)
const INK_TOOLS = { pen:{l:'Bolígrafo', i:'ballpoint', w:2.2, pr:0.9}, fountain:{l:'Pluma', i:'fountain', w:3.2, pr:1.4}, marker:{l:'Rotulador', i:'marker', w:7, pr:0},
  pencil:{l:'Lápiz', i:'pencil', w:1.7, pr:0.6, a:0.72}, hl:{l:'Subrayador', i:'hl', w:22, pr:0, a:0.38, under:true}, eraser:{l:'Goma', i:'eraser'} };
const INK_INK = [['#000000','Negro'],['#5A5A5E','Gris'],['#1F4FD8','Azul'],['#D81F26','Rojo'],['#1E8E3E','Verde'],['#E8710A','Naranja'],['#7B2CBF','Morado']];
const INK_HL = [['#FFE600','Amarillo'],['#7CFC5A','Verde'],['#FF7EB6','Rosa'],['#6EC6FF','Celeste']];
const isInk = a => !!a && a.kind==='photo' && baseMime(a.mime)===INK_MIME;
const inkHost = id => task(id) || noteRec(id) || null; // a task, or a project note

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

// A page added, changed or removed makes its task or its note newer (decision 29: as any attachment)
function inkTouch(hostId){ if(task(hostId)) updTask(hostId, {}); else { const n=noteRec(hostId); if(n){ n.modified=new Date().toISOString(); } save(); } }
function inkRepaint(hostId){ if(task(hostId)) attPaint(hostId); else { if(busyEditing()||touchDrag){ staleView=true; return; } render(); } }
function inkDelete(id){ const a=att(id); if(!a) return; const host=a.taskId; batch(()=>{ DB.attachments=DB.attachments.filter(x=>x.id!==id); inkTouch(host); }); haptic(14); inkRepaint(host); log('info','Página a mano eliminada');
  toast('Página eliminada', ()=>{ if(!att(a.id)) batch(()=>{ DB.attachments.push(a); inkTouch(host); }); inkRepaint(host); }); }

/* ---------- Project notes: their pages (imported PDF, or written with the old editor) ---------- */
function inkNoteGroupHTML(n){ const ps=attOf(n.id,'photo'); if(!ps.length) return '';
  return '<div class="nink" data-note="'+esc(n.id)+'"><div class="group-title">Páginas</div><div class="group att-group"><div class="att-grid">'+ps.map(attTileHTML).join('')+'</div>'+
    '<button class="cell link" data-act="inkClaude">'+INKI.claude+'<span class="lbl">Acta con Claude</span></button></div></div>'; }

/* ---------- Importar PDF ---------- */
const PDF_DIR='vendor/pdfjs-3.11.174/', PDF_MAX=60;
let PDF_LIB=null;
function pdfLib(){ if(window.pdfjsLib) return Promise.resolve(window.pdfjsLib); if(PDF_LIB) return PDF_LIB;
  PDF_LIB=new Promise((res, rej)=>{ const sc=document.createElement('script'); sc.src=PDF_DIR+'pdf.min.js'; sc.async=true;
    sc.onload=()=>{ const L=window.pdfjsLib; if(!L){ rej(new Error('pdf.js no disponible')); return; } L.GlobalWorkerOptions.workerSrc=PDF_DIR+'pdf.worker.min.js'; res(L); };
    sc.onerror=()=>rej(new Error('No se pudo cargar el lector de PDF')); document.head.appendChild(sc); }).catch(e=>{ PDF_LIB=null; throw e; });
  return PDF_LIB; }
const isPdf = f => !!f && (/pdf$/i.test(f.type||'') || /\.pdf$/i.test(f.name||''));
const pdfTitle = f => String((f&&f.name)||'').replace(/\.pdf$/i,'').replace(/[_]+/g,' ').trim().slice(0,120) || 'Notas importadas';
// The pages of a PDF as JPEG images (white paper), with their thumbnails; prog(k, n) after each one
async function pdfPages(file, prog){ const L=await pdfLib(), doc=await L.getDocument({data:new Uint8Array(await file.arrayBuffer()), isEvalSupported:false}).promise;
  const n=Math.min(doc.numPages, PDF_MAX), out=[];
  try{ for(let i=1;i<=n;i++){ const pg=await doc.getPage(i), v1=pg.getViewport({scale:1}), k=Math.min(4, PHOTO_MAX/Math.max(v1.width, v1.height)), vp=pg.getViewport({scale:k});
      const c=document.createElement('canvas'); c.width=Math.max(1, Math.round(vp.width)); c.height=Math.max(1, Math.round(vp.height)); const g=c.getContext('2d', {alpha:false});
      g.fillStyle='#FFFFFF'; g.fillRect(0,0,c.width,c.height); await pg.render({canvasContext:g, viewport:vp}).promise;
      const blob=await canvasBlob(c, 'image/jpeg', PHOTO_Q), tz=thumbSize(c.width, c.height), t=document.createElement('canvas'); t.width=tz.w; t.height=tz.h;
      const tg=t.getContext('2d'); tg.imageSmoothingQuality='high'; tg.drawImage(c, 0, 0, tz.w, tz.h); const thumb=await canvasBlob(t, 'image/jpeg', THUMB_Q);
      out.push({blob, thumb, w:c.width, h:c.height}); c.width=c.height=t.width=t.height=0; pg.cleanup(); if(prog) prog(i, n); } }
  finally{ try{ doc.destroy(); }catch(e){} }
  return {pages:out, total:doc.numPages}; }
// A PDF into a new note of project pid: its file name as the title, one image per page. Opens the note
async function pdfImport(pid, file){ const p=proj(pid); if(!p||!file) return null; if(!teamRoomOk()) return null;
  const t0=Date.now(); toast('Importando «'+pdfTitle(file)+'»…');
  let r; try{ r=await pdfPages(file, (k, n)=>toast('Importando página '+k+' de '+n+'…')); }
  catch(e){ log('error','PDF no importado: '+(e&&e.message||e), {size:file.size}); toast(/password|contraseña/i.test(String(e&&e.message||e))?'El PDF está protegido con contraseña':'No se pudo leer el PDF'); return null; }
  if(!r.pages.length){ toast('El PDF no tiene páginas'); return null; }
  const n=addNote(pid), base=Date.now(); n.title=pdfTitle(file);
  for(let i=0;i<r.pages.length;i++){ const g=r.pages[i], id=uid(), at=new Date(base+i).toISOString(); await FS.putFile(id, g.blob, {pending:true, thumb:g.thumb}); fuMake(id,'t',g.thumb);
    DB.attachments.push({id, taskId:n.id, kind:'photo', path:null, mime:'image/jpeg', size:g.blob.size, width:g.w, height:g.h, durationMs:null, created:at, modified:at}); }
  n.modified=new Date().toISOString(); save(); attFlushSoon(); haptic(8);
  log('info','PDF importado', {pages:r.pages.length, total:r.total, ms:Date.now()-t0});
  openNote(n.id); toast(r.pages.length+(r.pages.length===1?' página importada':' páginas importadas')+(r.total>r.pages.length?' (las '+PDF_MAX+' primeras de '+r.total+')':''));
  return n; }
function pdfPick(pid){ if(!proj(pid)) return; if(!teamRoomOk()) return; let inp=$('#pdfFile');
  if(!inp){ inp=document.createElement('input'); inp.type='file'; inp.id='pdfFile'; inp.accept='application/pdf,.pdf'; inp.tabIndex=-1; inp.setAttribute('aria-hidden','true'); inp.style.display='none'; document.body.appendChild(inp); }
  inp.value=''; inp.onchange=()=>{ const f=(inp.files||[])[0]; inp.value=''; if(!f) return; if(!isPdf(f)){ toast('Elige un archivo PDF'); return; } pdfImport(pid, f); }; inp.click(); }
// A PDF shared from another app: the project for its note
function pdfShareSheet(pdfs, others){ const ps=DB.projects.filter(p=>p.spaceId===space().id&&!p.archived).sort((a,b)=>(a.order||0)-(b.order||0));
  const f=pdfs[0], extra=pdfs.length-1+others;
  if(!ps.length){ toast('Crea un proyecto para guardar las notas'); return; }
  openSheet(sheadHTML('Importar notas', 'Cancelar', '')+'<div class="hint" style="margin:0 0 10px">«'+esc(pdfTitle(f))+'» se guardará como una nota del proyecto que elijas, con una imagen por página.'+(extra?' Solo se importa el primer archivo.':'')+'</div>'+
    '<div class="group shlist">'+ps.map(p=>'<button class="cell" data-pdfto="'+esc(p.id)+'"><span class="pdot" style="background:'+esc(p.color)+'"></span><span class="lbl">'+esc(p.name)+'</span>'+I.chev.replace('<svg','<svg class="chev"')+'</button>').join('')+'</div>', s=>{
    s.onclick=e=>{ const t=e.target.closest('[data-pdfto]'); if(t){ closeSheet(); pdfImport(t.dataset.pdfto, f); return; } const b=e.target.closest('[data-x]'); if(b) closeSheet(); }; }); }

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
  const pdfs=files.filter(isPdf), imgs=files.filter(f=>/^image\//.test(f.type||'')), others=files.length-imgs.length-pdfs.length;
  const text=[it.title, it.text, it.url].map(v=>String(v||'').trim()).filter(Boolean).filter((v,i,a)=>a.indexOf(v)===i).join('\n');
  log('info','Recibido de otra app', {images:imgs.length, pdfs:pdfs.length, others, text:!!text});
  if(pdfs.length){ pdfShareSheet(pdfs, imgs.length+others); return; } // v0.42.0: a PDF from Boox Notes, to a project note
  if(!imgs.length){ if(others){ toast('Solo se pueden recibir imágenes y PDF'); if(!text) return; }
    if(text){ addSheet(null, text.split('\n')[0].slice(0,200)); } return; }
  shareSheet2(imgs, text, others); }
// The images received: a new task (the first line of the text, or «Nota a mano» and the day, as its title; the rest of the text in its notes)
// or one of the open tasks of the space, searched by its title
function shareSheet2(imgs, text, others){ const lines=text?text.split('\n'):[], title0=(lines[0]||'Nota recibida, '+new Date().toLocaleDateString('es-ES', {day:'numeric', month:'long'})).slice(0,200), notes=lines.slice(1).join('\n');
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
