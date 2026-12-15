import A from 'node:assert/strict';import fs from 'node:fs';import {test,after} from 'node:test';import {resolveObjectURL} from 'node:buffer';
const html=fs.readFileSync('index.html','utf8'),key='pixel-loom-project-v1';let seq=0;
async function boot(disk=new Map(),{pngFails=false}={}){
 const calls=[],downloads=[],docEvents=new Map(),globalEvents=new Map();let accepted=true;
 function node(tag,attr=''){
  const events=new Map(),attrs={},classes=new Set(),ctx=new Proxy({putImageData(image){calls.push(['image',image.width,image.height]);},getImageData:()=>({data:new Uint8ClampedArray([18,52,86,255,18,52,86,0])})},{get(o,k){return o[k]??((...args)=>calls.push([k,...args.map(v=>typeof v==='number'?v:0)]));}});
  return {tagName:tag.toUpperCase(),id:attr.match(/\bid="([^"]*)"/)?.[1],dataset:Object.fromEntries([...attr.matchAll(/\bdata-(\w+)="([^"]*)"/g)].map(([,k,v])=>[k,v])),style:{},children:[],value:attr.match(/\bvalue="([^"]*)"/)?.[1]??'',checked:/\bchecked\b/.test(attr),open:false,
   classList:{add(k){classes.add(k)},remove(k){classes.delete(k)},toggle(k,v){classes[v?'add':'delete'](k)},contains:k=>classes.has(k)},
   setAttribute(k,v){attrs[k]=v},getAttribute:k=>attrs[k],append(...x){this.children.push(...x)},replaceChildren(...x){this.children=[...x]},focus(){},
   addEventListener(k,f){events.set(k,f)},dispatch(k,o={}){const event={target:this,preventDefault(){},...o};return this['on'+k]?.(event)??events.get(k)?.(event)},
   showModal(){this.open=true},close(){this.open=false},click(){if(this.download)downloads.push([this.download,this.href]);else if(!this.disabled)return this.dispatch('click')},
   getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:600,height:400}),setPointerCapture(){},toBlob:cb=>cb(pngFails?null:new Blob(['fake canvas PNG'],{type:'image/png'}))};
 }
 const roots=[...html.matchAll(/<(\w+)\b([^>]*)>/g)].map(([,tag,attr])=>node(tag,attr));
 const all=()=>roots.flatMap(function walk(el){return [el,...el.children.flatMap(walk)]}),e=id=>all().find(x=>x.id===id);
 const document={body:node('body'),createElement:node,getElementById:e,querySelector:q=>q==='dialog[open]'?all().find(x=>x.open):null,
  querySelectorAll:q=>all().filter(el=>Object.hasOwn(el.dataset,q.slice(6,-1))),addEventListener:(k,f)=>docEvents.set(k,f)};
 const window={innerHeight:980,confirm:()=>accepted,addEventListener:(k,f)=>globalEvents.set(k,f)};
 Object.assign(globalThis,{document,window,ImageData:class{constructor(data,width,height){Object.assign(this,{data,width,height});}},requestAnimationFrame:f=>{f();return 1},
   localStorage:{getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)}});
 e('brush-size').value='1';e('export-scale').value='2';
 const original={setTimeout,clearTimeout,setInterval,clearInterval};let seqTimer=0;const timeouts=new Map(),intervals=new Map();
 const stub=()=>Object.assign(globalThis,{setTimeout:f=>{timeouts.set(++seqTimer,f);return seqTimer},clearTimeout:i=>timeouts.delete(i),setInterval:f=>{intervals.set(++seqTimer,f);return seqTimer},clearInterval:i=>intervals.delete(i)});
 stub();try{await import('./stage/src/app.js?fixture='+(++seq))}finally{Object.assign(globalThis,original)}
 async function run(fn){stub();try{return await fn()}finally{Object.assign(globalThis,original)}}
 const stats=()=>JSON.parse(disk.get(key));
 return {e,calls,downloads,disk,stats,run,windowEvent:(k)=>globalEvents.get(k)(),touch:(k,o)=>e('art-canvas').dispatch(k,{clientX:130,clientY:110,button:0,pointerId:1,...o}),
  key:(k,o={})=>docEvents.get('keydown')({key:k,target:document.body,preventDefault(){},...o}),confirm:v=>{accepted=v},
  flush:()=>{for(const [i,f] of [...timeouts]){timeouts.delete(i);f()}},tick:()=>{for(const f of intervals.values())f()},running:()=>intervals.size};
}
test('real brush handlers record a line, undo/redo it, and cancel discards an unfinished stroke',async()=>{
 const u=await boot(),{e}=u;A.ok(u.calls.some(x=>x[0]==='image'));
 await u.run(()=>e('add-layer').click());u.flush();const blank=u.stats();
 await u.run(()=>{u.key('l');u.touch('pointerdown');u.touch('pointermove',{clientX:250,clientY:200});u.touch('pointerup');});u.flush();
 const painted=u.stats(),cel=painted.frames[0].cels.at(-1);A.ok(cel.filter(Boolean).length>1);
 await u.run(()=>u.key('z',{ctrlKey:true}));u.flush();A.deepEqual(u.stats(),blank);
 await u.run(()=>u.key('z',{ctrlKey:true,shiftKey:true}));u.flush();A.deepEqual(u.stats(),painted);
 await u.run(()=>{u.key('r');u.touch('pointerdown');u.touch('pointermove',{clientX:320,clientY:230});u.touch('pointercancel');});u.flush();A.deepEqual(u.stats(),painted);
});
test('flipbook frames, playback and export dispatch real app paths',async()=>{
 const u=await boot(),{e}=u;await u.run(()=>e('blank-frame').click());u.flush();const n=u.stats().frames.length;
 await u.run(()=>{e('onion').checked=true;e('onion').dispatch('change');e('play').click();});A.equal(u.running(),1);const before=e('preview-frame').textContent;u.tick();A.notEqual(e('preview-frame').textContent,before);
 await u.run(()=>e('play').click());A.equal(u.running(),0);await u.run(()=>e('delete-frame').click());u.flush();A.equal(u.stats().frames.length,n-1);
 const ids=['save-btn','export-sheet'];for(const id of ids)await u.run(()=>e(id).click());
 const [name,url]=u.downloads[0];A.match(name,/\.pixel-loom\.json$/);A.equal(JSON.parse(await resolveObjectURL(url).text()).frames.length,n-1);
 A.match(u.downloads[1][0],/sheet-2x\.png$/);e('export-scale').value='1';await u.run(()=>e('export-png').click());A.match(u.downloads[2][0],/frame-\d+\.png$/);
});
test('empty canvas, mirror/fill/picker/eraser and hidden layer protection',async()=>{
 const u=await boot(),{e}=u;
 await u.run(()=>{e('new-btn').click();e('new-width').value='8';e('new-height').value='8';e('new-name').value='Sprite';e('new-form').dispatch('submit',{submitter:{value:'create'}});e('new-dialog').close();});u.flush();
 A.match(e('dimensions').textContent,/8 . 8/);
 const tap=()=>{u.touch('pointerdown');u.touch('pointerup')};
 await u.run(()=>{u.key('i');tap();});A.match(e('toast').textContent,/transparent/);
 await u.run(()=>{e('hex-input').value='bad';e('hex-input').dispatch('change');});A.match(e('toast').textContent,/six-digit/);
 await u.run(()=>{e('hex-input').value='#123456';e('hex-input').dispatch('input');e('add-color').click();e('add-color').click();});A.match(e('toast').textContent,/already in your palette/);
 await u.run(()=>{u.key('b');e('mirror').checked=true;e('mirror').dispatch('change');tap();});u.flush();
 A.equal(u.stats().frames[0].cels[0].filter(x=>x==='#123456').length,2);
 await u.run(()=>{u.key('i');tap();u.key('e');tap();});u.flush();A.equal(u.stats().frames[0].cels[0].filter(Boolean).length,0);
 await u.run(()=>{u.key('f');tap();});u.flush();A.equal(u.stats().frames[0].cels[0].filter(Boolean).length,64);
 await u.run(()=>{e('opacity').value='0';e('opacity').dispatch('input');e('opacity').dispatch('change');u.key('b');tap();});A.match(e('toast').textContent,/raise its opacity/);
});
test('renames and reorders layers, native files round trip, and PNG import preserves transparent pixels',async()=>{
 const u=await boot(),{e}=u;await u.run(()=>e('add-layer').click());u.flush();const before=u.stats().layers.length;
 await u.run(()=>{e('rename-layer').click();e('layer-name').value='Line art';e('rename-form').dispatch('submit',{submitter:{value:'rename'}});e('rename-dialog').close();e('layer-down').click();});u.flush();
 A.equal(u.stats().layers.at(-2).name,'Line art');
 await u.run(()=>e('save-btn').click());const raw=await resolveObjectURL(u.downloads[0][1]).text();
 const f=e('project-file');f.files=[{size:4,text:async()=>'{bad'}];await u.run(()=>f.dispatch('change'));A.match(e('toast').textContent,/Could not open/);
 u.confirm(false);f.files=[{size:raw.length,text:async()=>raw}];await u.run(()=>f.dispatch('change'));A.doesNotMatch(e('toast').textContent,/Project opened/);
 u.confirm(true);await u.run(()=>f.dispatch('change'));A.match(e('toast').textContent,/Project opened/);u.flush();A.equal(u.stats().layers.length,before);
 const img=e('image-file');img.files=[{name:'sheet.jpg',size:4,type:'image/jpeg'}];await u.run(()=>img.dispatch('change'));A.match(e('toast').textContent,/Choose a PNG/);
 let closed=0;globalThis.createImageBitmap=async()=>({width:2,height:1,close(){closed++}});
 img.files=[{name:'test.png',size:8,type:'image/png'}];await u.run(()=>img.dispatch('change'));u.flush();A.equal(closed,1);A.deepEqual(u.stats().frames[0].cels[0],['#123456ff',null]);
});
test('single-frame and project bounds prevent invalid playback/import without losing work',async()=>{
 const u=await boot(new Map([[key,'{bad']])),{e}=u;A.match(e('toast').textContent,/could not be restored/);
 async function create(w,h,v='create'){await u.run(()=>{e('new-btn').click();e('new-width').value=w;e('new-height').value=h;e('new-form').dispatch('submit',{submitter:{value:v}});e('new-dialog').close();});}
 await create('0','800');A.doesNotMatch(e('toast').textContent,/Fresh canvas/);await create('8','8','cancel');A.doesNotMatch(e('toast').textContent,/Fresh canvas/);await create('8','8');u.flush();
 await u.run(()=>e('play').click());A.match(e('toast').textContent,/another frame/);
 const baseline=u.stats();e('fps').value='0';await u.run(()=>e('fps').dispatch('change'));u.flush();A.equal(u.stats().fps,1);
 await u.run(()=>{e('delete-frame').click();e('delete-layer').click();});u.flush();A.equal(u.stats().frames.length,baseline.frames.length);
 const p=e('project-file');p.files=[];await p.dispatch('change');p.files=[{size:13000000}];await u.run(()=>p.dispatch('change'));A.match(e('toast').textContent,/smaller than 12/);
 const f=e('image-file');f.files=[];await f.dispatch('change');f.files=[{name:'huge.png',size:13000000,type:'image/png'}];await u.run(()=>f.dispatch('change'));A.match(e('toast').textContent,/smaller than 12/);
 let closed=0;globalThis.createImageBitmap=async()=>({width:129,height:2,close(){closed++}});f.files=[{name:'wide.png',size:20,type:'image/png'}];await u.run(()=>f.dispatch('change'));A.match(e('toast').textContent,/128 . 128/);A.equal(closed,1);
 await u.run(()=>{e('export-scale').value='3000';e('export-sheet').click();});A.match(e('toast').textContent,/too large/);
});
test('frame selection and visibility protect hidden artwork; completed rectangles can be flipped',async()=>{
 const u=await boot(),{e}=u;
 await u.run(()=>{e('add-frame').click();e('frames').children[0].click();e('layers').children[0].children[2].click();e('layers').children[0].children[0].click();});u.flush();
 const before=u.stats();await u.run(()=>u.touch('pointerdown'));A.match(e('toast').textContent,/Show the active layer/);A.deepEqual(u.stats(),before);
 await u.run(()=>{e('layers').children[0].children[0].click();u.key('r');u.touch('pointerdown');u.touch('pointermove',{clientX:250,clientY:200});u.touch('lostpointercapture');e('flip').click();});u.flush();
 A.notDeepEqual(u.stats().frames[0].cels.at(-1),before.frames[0].cels.at(-1));
});
test('keyboard shortcuts respect dialogs and text editing, and playback ignores drawing',async()=>{
 const u=await boot(),{e}=u;
 await u.run(()=>{
  e('help-btn').click();u.key('b');u.key(' ');e('close-help').click();
  u.key(' ',{target:e('hex-input')});
 });
 A.equal(u.running(),0);
 await u.run(()=>u.key(' '));A.equal(u.running(),1);
 await u.run(()=>{u.touch('pointerdown');u.touch('pointerup');u.key('escape');});u.flush();
 A.equal(u.running(),0);
 const before=u.downloads.length;
 await u.run(()=>{u.key('s',{metaKey:true});u.key('x',{ctrlKey:true});});
 A.equal(u.downloads.length,before+1);
 await u.run(()=>{e('add-layer').click();u.key('z',{metaKey:true});u.key('y',{metaKey:true});});u.flush();
 const added=u.stats().layers.length;
 await u.run(()=>e('delete-layer').click());u.flush();
 A.equal(u.stats().layers.length,added-1);
});
test('palette limit, discarded bitmap and failing storage preserve the edit',async()=>{
 const u=await boot(),{e}=u;
 u.confirm(true);
 await u.run(()=>{e('save-btn').click();});
 const source=JSON.parse(await resolveObjectURL(u.downloads[0][1]).text());
 source.palette=Array.from({length:48},(_,i)=>'#'+i.toString(16).padStart(6,'0'));
 const file=e('project-file');file.files=[{size:10000,text:async()=>JSON.stringify(source)}];
 await u.run(()=>file.dispatch('change'));u.flush();A.equal(u.stats().palette.length,48);
 await u.run(()=>{e('color-input').value='#abcdef';e('color-input').dispatch('input');e('add-color').click();});
 A.match(e('toast').textContent,/up to 48/);
 const before=u.stats();let closed=0;
 globalThis.createImageBitmap=async()=>({width:2,height:2,close(){closed++}});
 const img=e('image-file');img.files=[{name:'candidate.png',size:8,type:'image/png'}];u.confirm(false);
 await u.run(()=>img.dispatch('change'));u.flush();A.equal(closed,1);A.deepEqual(u.stats(),before);
 globalThis.localStorage.setItem=()=>{throw Error('quota')};
 await u.run(()=>{e('add-layer').click();u.flush();});
 A.match(e('save-status').textContent,/Save a project backup/);
 A.deepEqual(u.stats(),before);
 const count=u.downloads.length;
 await u.run(()=>u.key('s',{ctrlKey:true}));
 const saved=JSON.parse(await resolveObjectURL(u.downloads[count][1]).text());
 A.equal(saved.layers.length,before.layers.length+1);
});
test('grid follows zoom; exports reject oversized sheets and failed encoding',async()=>{
 const u=await boot(new Map(),{pngFails:true}),{e}=u;
 e('grid').checked=true;
 for(let i=0;i<6;i++)await u.run(()=>e('zoom-in').click());
 await u.run(()=>e('grid').dispatch('change'));
 A.ok(u.calls.some(x=>x[0]==='stroke'));
 for(let i=0;i<24;i++)await u.run(()=>e('zoom-out').click());
 A.equal(e('zoom-label').textContent,'100%');
 u.calls.length=0;
 await u.run(()=>e('grid').dispatch('change'));
 A.equal(u.calls.some(x=>x[0]==='stroke'),false);
 e('export-scale').value='4096';
 await u.run(()=>e('export-sheet').click());A.match(e('toast').textContent,/too large/);
 e('export-scale').value='1';
 await u.run(()=>e('export-png').click());A.match(e('toast').textContent,/PNG export failed/);
 A.equal(u.downloads.length,0);
});
test('document cancellation, demo confirmation and keyboard guards preserve artwork',async()=>{
 const u=await boot(),{e}=u;
 await u.run(()=>u.windowEvent('beforeunload'));
 A.equal(u.disk.has(key),false);
 await u.run(()=>{e('add-layer').click();u.windowEvent('beforeunload');});
 const before=u.stats();
 await u.run(()=>{e('new-form').dispatch('submit',{submitter:{value:'cancel'}});e('rename-form').dispatch('submit',{submitter:{value:'cancel'}});u.key('q');});
 u.confirm(false); await u.run(()=>e('demo-btn').click());u.flush();
 A.deepEqual(u.stats(),before);
 u.confirm(true); await u.run(()=>e('demo-btn').click());u.flush();
 A.match(e('toast').textContent,/cottage is back/);
 A.notDeepEqual(u.stats(),before);
 await u.run(()=>{e('layer-name').value='   ';e('rename-form').dispatch('submit',{submitter:{value:'rename'}});});u.flush();
 A.ok(u.stats().layers.some(l=>l.name==='Layer'));
});
test('empty history, non-primary clicks and wrong pointer do not create edits',async()=>{
 const u=await boot(),{e}=u;
 await u.run(()=>{u.key('z',{ctrlKey:true});u.key('y',{ctrlKey:true});u.touch('pointerdown',{button:2});u.touch('pointermove',{pointerId:5});u.touch('pointerup');});u.flush();
 A.equal(u.disk.has(key),false);
 await u.run(()=>{e('add-layer').click();});u.flush();
 const before=u.stats();
 await u.run(()=>{u.touch('pointerdown');u.touch('pointermove',{pointerId:5,clientX:450});u.touch('pointerup');});u.flush();
 A.equal(u.stats().frames[0].cels.at(-1).filter(Boolean).length,1);
 A.notDeepEqual(u.stats(),before);
});
test('no-op edits stay out of history and punctuation-only names export safely',async()=>{
 const u=await boot(),{e}=u;
 await u.run(()=>{
  e('new-width').value='4';e('new-height').value='4';e('new-name').value='!!!';
  e('new-form').dispatch('submit',{submitter:{value:'create'}});
 });u.flush();
 A.equal(e('undo').disabled,true);
 await u.run(()=>{
  e('fps').dispatch('change');
  e('hex-input').value='#12';e('hex-input').dispatch('input');
  u.key('e');u.touch('pointerdown');u.touch('pointerup');
 });
 A.equal(e('undo').disabled,true);
 A.equal(u.stats().fps,8);
 await u.run(()=>e('save-btn').click());
 A.equal(u.downloads.at(-1)[0],'pixel-loom.pixel-loom.json');
});
after(()=>fs.writeFileSync('stage/ui.json',JSON.stringify(globalThis.__coverage__??{})));
