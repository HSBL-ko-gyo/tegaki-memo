import {fitImage} from './geometry.mjs';
const $ = s => document.querySelector(s), canvas = $('#canvas'), paper = $('.paper');
const ctx = canvas.getContext('2d', {willReadFrequently:true,alpha:false});
const key = 'tegaki-memo:draft:v1', pref = 'tegaki-memo:brush:v1';
const read = (k,d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k,v) => { try { localStorage.setItem(k,JSON.stringify(v)); return true; } catch { return false; } };
const initial = read(pref,{});
const hexValid = str => /^#?[0-9a-f]{6}$/i.test(str);
const normalize = str => '#'+str.replace('#','').toUpperCase();
let color = hexValid(initial.color) && normalize(initial.color)!=='#D2C219' ? normalize(initial.color) : '#152634';
let thickness = Math.min(64,Math.max(1,Number(initial.thickness)||8));
let recent = (Array.isArray(initial.recent)?initial.recent:['#152634','#176BEF','#E84C64','#087F71','#FFD43B']).filter(c=>hexValid(c)&&normalize(c)!=='#D2C219').slice(0,5);
let tool = 'pen', pointer = null, last, timer, hasInk = false, initialized = false, scale = 1, fitFactor = 1;
let undo = [], redo = [], underlay = null, importing = false;
function toast(t) { const el=$('.toast'); el.textContent=t; el.hidden=false; clearTimeout(timer); timer=setTimeout(()=>el.hidden=true,1700); }
function white() { ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height); }
function sizeCanvas() {
 const w=Math.max(1,paper.clientWidth), h=Math.max(1,paper.clientHeight);
 if (!initialized) return;
 if (!hasInk && !undo.length && !redo.length && pointer===null) {
  scale=Math.min(2,devicePixelRatio||1,1400/Math.max(w,h));
  canvas.width=Math.round(w*scale); canvas.height=Math.round(h*scale); white();
 }
 const factor=Math.min(w/canvas.width,h/canvas.height);
 fitFactor=factor; canvas.style.width=canvas.width*factor+'px'; canvas.style.height=canvas.height*factor+'px';
}
function snapshot() { return {image:ctx.getImageData(0,0,canvas.width,canvas.height),ink:hasInk,underlay}; }
function remember() { undo.push(snapshot()); if(undo.length>12)undo.shift(); redo=[]; update(); }
function restore(s) { ctx.putImageData(s.image,0,0); hasInk=s.ink; underlay=s.underlay; saveDraft(); update(); }
function move(from,to) { if(pointer!==null||!from.length)return; to.push(snapshot());restore(from.pop()); }
function saveDraft() { if(!hasInk||underlay){try{localStorage.removeItem(key)}catch{}return;} if(!write(key,{png:canvas.toDataURL('image/png')}))toast('下書き容量の上限です。PNGで保存してください'); }
function update() { $('#undo').disabled=!undo.length;$('#redo').disabled=!redo.length;$('#clear').disabled=!hasInk; }
function brushUI() { $('#color').style.background=color; $('#size').value=thickness; $('#dot').style.cssText='width:'+Math.min(42,thickness)+'px;height:'+Math.min(42,thickness)+'px;background:'+(tool==='erase'?'white':color)+';border:1px solid '+(tool==='erase'?'#aaa':'#0002'); write(pref,{color,thickness,recent}); }
function select(t) { tool=t; document.querySelectorAll('[data-tool]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.tool===t))); brushUI(); }
function pick(c, rememberColor=true) {
 color=normalize(c);
 if(rememberColor)recent=[color,...recent.filter(v=>v!==color)].slice(0,5);
 brushUI();
}
function locate(e) { const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(canvas.width-1,(e.clientX-r.left)*canvas.width/r.width)),Math.max(0,Math.min(canvas.height-1,(e.clientY-r.top)*canvas.height/r.height))]; }
function draw(a,b) {
 const width=thickness/fitFactor*(tool==='erase'?1.55:1);
 if(tool==='erase' && underlay){
  const dx=b[0]-a[0],dy=b[1]-a[1],r=width/2,length=Math.hypot(dx,dy);
  ctx.save();
  ctx.beginPath();
  if(length){
   const nx=-dy*r/length,ny=dx*r/length;
   ctx.moveTo(a[0]+nx,a[1]+ny);ctx.lineTo(a[0]-nx,a[1]-ny);ctx.lineTo(b[0]-nx,b[1]-ny);ctx.lineTo(b[0]+nx,b[1]+ny);ctx.closePath();
  }
  for(const [x,y] of length?[a,b]:[a]){ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,Math.PI*2);}
  ctx.clip();ctx.drawImage(underlay,0,0);ctx.restore();return;
 }
 ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=ctx.fillStyle=tool==='erase'?'#fff':color;
 ctx.beginPath();
 if(a[0]===b[0]&&a[1]===b[1]){ctx.arc(b[0],b[1],width/2,0,Math.PI*2);ctx.fill();}
 else{ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();}
 hasInk=true;
}
const rgb = c => [1,3,5].map(n=>parseInt(c.slice(n,n+2),16));
const toHex = a => '#'+a.slice(0,3).map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
function flood(x,y) {
 const w=canvas.width,h=canvas.height, img=ctx.getImageData(0,0,w,h), a=img.data;
 x=Math.floor(x);y=Math.floor(y);const at=y*w+x, base=Array.from(a.slice(at*4,at*4+3)), next=rgb(color);
 const match=i=> Math.abs(a[i*4]-base[0])<=23 && Math.abs(a[i*4+1]-base[1])<=23 && Math.abs(a[i*4+2]-base[2])<=23;
 if(next.every((n,j)=>n===base[j]))return;
 remember();
 const seen=new Uint8Array(w*h), queue=new Int32Array(w*h);let head=0,tail=1;
 queue[0]=at;seen[at]=1;
 const add=i=>{if(!seen[i]){seen[i]=1;if(match(i))queue[tail++]=i;}};
 while(head<tail){
  const i=queue[head++], k=i*4; a[k]=next[0];a[k+1]=next[1];a[k+2]=next[2];
  if(i%w>0)add(i-1); if(i%w<w-1)add(i+1); if(i>=w)add(i-w);if(i<w*(h-1))add(i+w);
 }
 ctx.putImageData(img,0,0);hasInk=true;saveDraft();update();
}
canvas.addEventListener('pointerdown',e=>{
 if(!initialized||importing||pointer!==null||e.button!==0)return;
 e.preventDefault();const p=locate(e);
 if(tool==='eye'){const q=ctx.getImageData(Math.floor(p[0]),Math.floor(p[1]),1,1).data;pick(toHex(Array.from(q)));select('pen');return;}
 if(tool==='fill'){flood(...p);return;}
 if(tool==='erase'&&!hasInk)return;
 canvas.setPointerCapture(e.pointerId);pointer=e.pointerId;remember();last=p;draw(p,p);
});
canvas.addEventListener('pointermove',e=>{
 if(e.pointerId!==pointer)return;
 const seq=e.getCoalescedEvents?.()||[];
 for(const item of seq.length?seq:[e]){const p=locate(item);draw(last,p);last=p;}
});
function end(e){if(pointer!==e.pointerId)return;if(e.type==='pointerup'){const p=locate(e);draw(last,p);}pointer=null;last=null;saveDraft();update();}
for(const n of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(n,end);
$('#size').oninput=e=>{thickness=Number(e.target.value);brushUI();};
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>select(b.dataset.tool));
$('#undo').onclick=()=>move(undo,redo);$('#redo').onclick=()=>move(redo,undo);
$('#clear').onclick=()=>{const d=$('#clear-check');d.returnValue='';d.showModal();};
$('#clear-check').onclose=()=>{if($('#clear-check').returnValue==='clear'&&hasInk){remember();underlay=null;white();hasInk=false;saveDraft();update();}};
const imageInput=$('#image-file');
$('#import').onclick=()=>{if(!importing&&pointer===null)imageInput.click();};
imageInput.onchange=async()=>{
 const file=imageInput.files?.[0]; imageInput.value='';
 if(!file||importing||pointer!==null||!initialized)return;
 importing=true;const url=URL.createObjectURL(file);
 try{
  const im=new Image();im.src=url;await im.decode();
  if(!im.naturalWidth||!im.naturalHeight)throw Error('empty image');
  const layer=document.createElement('canvas');layer.width=canvas.width;layer.height=canvas.height;
  const bg=layer.getContext('2d');bg.fillStyle='#fff';bg.fillRect(0,0,layer.width,layer.height);
  const rect=fitImage(layer.width,layer.height,im.naturalWidth,im.naturalHeight);
  bg.imageSmoothingQuality='high';bg.drawImage(im,...rect);
  remember();underlay=layer;ctx.drawImage(layer,0,0);hasInk=true;select('pen');saveDraft();update();toast('画像を取り込みました');
 }catch{toast('この画像を開けませんでした。PNGかJPEGをお試しください');}
 finally{URL.revokeObjectURL(url);importing=false;}
};
$('#save').onclick=()=>canvas.toBlob(blob=>{
 if(!blob){toast('保存できませんでした');return;}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='tegaki-'+new Date().toISOString().replace(/[:.]/g,'-')+'.png';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);toast('PNGを生成しました');
},'image/png');
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!document.querySelector('dialog[open]')){e.preventDefault();e.shiftKey?move(redo,undo):move(undo,redo);}});
const palette=$('#palette'), sv=$('#sv'), hue=$('#hue'), field=$('#hex');
let hsv=[0,0,0], draft=color;
function fromHex(hex){const [r,g,b]=rgb(hex).map(x=>x/255), v=Math.max(r,g,b), d=v-Math.min(r,g,b);
 let h=0;if(d)h=v===r?(g-b)/d:v===g?(b-r)/d+2:(r-g)/d+4;
 return [(h*60+360)%360,v?d/v:0,v];
}
function fromHSV([h,s,v]){const f=n=>{const k=(n+h/60)%6;return Math.round(255*(v-v*s*Math.max(0,Math.min(k,4-k,1))));};return toHex([f(5),f(3),f(1)]);}
function refresh(replace=true){
 draft=fromHSV(hsv); sv.style.backgroundColor='hsl('+hsv[0]+' 100% 50%)';hue.value=Math.round(hsv[0]);$('#pin').style.left=100*hsv[1]+'%';$('#pin').style.top=100*(1-hsv[2])+'%';$('#new-color').style.background=draft;
 if(replace)field.value=draft;$('#apply-color').disabled=!hexValid(field.value);
}
function svPoint(e){const r=sv.getBoundingClientRect(),c=n=>Math.min(1,Math.max(0,n));hsv[1]=c((e.clientX-r.left)/r.width);hsv[2]=1-c((e.clientY-r.top)/r.height);refresh();}
sv.onpointerdown=e=>{e.preventDefault();sv.setPointerCapture(e.pointerId);svPoint(e);};
sv.onpointermove=e=>{if(sv.hasPointerCapture(e.pointerId))svPoint(e);};
hue.oninput=()=>{hsv[0]=Number(hue.value);refresh();};
field.oninput=()=>{if(hexValid(field.value)){hsv=fromHex(normalize(field.value));refresh(false);}else $('#apply-color').disabled=true;};
$('#color').onclick=()=>{
 palette.returnValue='';$('#old-color').style.background=color;hsv=fromHex(color);refresh();
 $('#recent').replaceChildren(...recent.map(c=>{const b=document.createElement('button');b.type='button';b.className='chip';b.style.background=c;b.setAttribute('aria-label',c);b.onclick=()=>{hsv=fromHex(c);refresh();};return b;}));
 palette.showModal();field.blur();
};
palette.onclose=()=>{if(palette.returnValue==='apply'&&hexValid(field.value)){pick(normalize(field.value));if(tool==='erase'||tool==='eye')select('pen');}};
const cached=read(key,null);
if(cached?.png?.startsWith('data:image/png;base64,')){
 const im=new Image();im.onload=()=>{canvas.width=im.naturalWidth;canvas.height=im.naturalHeight;ctx.drawImage(im,0,0);hasInk=true;initialized=true;sizeCanvas();update();};
 im.onerror=()=>{initialized=true;sizeCanvas();};im.src=cached.png;
}else{initialized=true;sizeCanvas();}
new ResizeObserver(sizeCanvas).observe(paper);brushUI();update();
