'use strict';
const $=id=>document.getElementById(id),v=id=>Number($(id).value),put=(id,s)=>$(id).textContent=s;
const options=(id,items)=>$(id).replaceChildren(...items.map(([k,label])=>new Option(label,k)));
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem('eventlab.'+k))??d}catch{return d}};
const save=(k,data)=>{try{localStorage.setItem('eventlab.'+k,JSON.stringify(data))}catch{alert('本机存储不可用，请导出轨迹。')}};
const logs=read('logs',[]),labels=read('labels',{});
let r,timer,x,y,j,seen,epoch=0;
function download(name,data){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
}
function stop(){clearInterval(timer);timer=undefined;put('play','▶ 播放')}
function page(id){
 stop();for(const b of document.querySelectorAll('nav button'))b.classList.toggle('on',b.dataset.page===id);
 for(const s of document.querySelectorAll('main>section'))s.hidden=s.id!==id;
 if(id==='logs')historyView();if(id==='library')library();
 window.scrollTo(0,0);requestAnimationFrame(fit);if(r)history.replaceState(null,'','#'+(id==='lab'?r.id:id));
}
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>page(b.dataset.page);
function link(url,title){const a=document.createElement('a');a.href=url;a.textContent=title;a.target='_blank';a.rel='noopener';return a}
function slider(id,label,min,max,defaultValue,step,unit){
 const el=document.createElement('label');el.innerHTML=label+'<output id="'+id+'V"></output><input id="'+id+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+defaultValue+'">';
 $('sliders').append(el);$(id).dataset.unit=unit;$(id).oninput=forecast;
}
slider('power','相对照明',5,100,30,5,'%');slider('exp','单层曝光',5,300,50,5,' ms');slider('travel','载物台速度',50,500,200,10,' µm/s');
function pick(id){
 stop();epoch++;if(!$('lab').hidden)history.replaceState(null,'','#'+id);r=LAB.find(a=>a.id===id);$('cases').value=id;seen=false;$('reveal').checked=false;
 put('category',r.group+'　 /　'+r.bio+'　 ·　'+r.tier);put('title',r.title);put('detail',r.gear+'　 ·　'+r.opt);
 put('fmt',r.kind+'　 /　'+r.dims);$('time').max=r.n-1;
 options('z',[[-1,r.z?'最大投影':'原视图'],...Array.from({length:r.z},(_,i)=>[i,'Z '+(i+1)])]);
 options('ch',r.c===1?[[-1,'源画面']]:[[-1,'叠加'],[0,'通道 1'],[1,'通道 2']]);
 options('layers',(r.z?[1,3,5,7].filter(m=>m<=r.z):[1]).map(n=>[n,n+' 层']));
 $('source').replaceChildren();
 for(const s of [r.gear+'　'+r.opt, r.dims+'　 ·　'+r.kind, '时基 · '+r.basis+(r.interval?'　约 '+r.interval+' s / 源步':'　各次曝光见帧下记录'), r.member||r.credit, r.article||r.credit||'']){
  const d=document.createElement('div');d.textContent=s;$('source').append(d)
 }
 const links=document.createElement('div');links.className='links';
 links.append(link(r.paper,'来源与方法 ↗'),link(r.source,r.id.startsWith('m')?'论文视频 ↗':'数据归档 ↗'));
 if(r.archive)links.append(link(r.archive,'原始 TIRF 库 ↗'));
 if(r.id.startsWith('m'))links.append(link('evidence/'+r.id+'.html','核查设备证据'));
 if(r.trace)links.append(link('results/eda-timing.csv','下载时序表'));
 if(r.id==='eda')links.append(link('https://creativecommons.org/licenses/by/4.0/','CC BY 4.0'));
 $('source').append(links);
 $('mag').value=2;$('power').value=30;$('exp').value=50;$('travel').value=200;$('burst').value=2;$('lag').value=250;
 x=.5;y=.5;const q=ref();$('lo').value=q.window[0]+1;$('hi').value=q.window[1]+1;
 put('feedback','每次触发消耗模拟时间。缩放、亮度和光剂量为代理量。');
 go(0);
}
function ref(){return labels[r.id]||r}
function fit(){
 const im=$('img'),box=$('stage');if(!im.naturalWidth||!box.clientWidth)return;
 const k=Math.min(box.clientWidth/im.naturalWidth,box.clientHeight/im.naturalHeight);
 $('plane').style.width=im.naturalWidth*k+'px';$('plane').style.height=im.naturalHeight*k+'px';
}
$('img').onload=fit;window.addEventListener('resize',fit);
function go(i){
 j=clamp(i,0,r.n-1);$('time').value=j;displayFrame(r,j,v('z'),v('ch'));
 put('clock',r.times[j].toFixed(2)+' s　·　'+r.basis);put('frame',(j+1)+' / '+r.n);
 let s='源帧 '+r.seq[j]+'　 ·　'+ref().windowStatus+'　'+r.task;
 if(r.trace){let m=r.trace[j];s+='　实录 XY '+m.x+' / '+m.y+' µm，Z '+m.z+' µm，曝光 '+m.ms+' ms，路间差 '+m.lag+' ms，原模型峰值 '+m.nn+'。'}
 $('timing').hidden=!r.trace;
 if(r.trace)$('ruler').replaceChildren(...r.times.map((tm,i)=>{
  const btn=document.createElement('button');btn.style.left=(tm/r.times.at(-1)*100)+'%';btn.classList.toggle('mark',i===j);btn.title=tm.toFixed(3)+' s';btn.setAttribute('aria-label',btn.title);btn.onclick=()=>{stop();go(i)};return btn;
 }));
 put('clue',s);forecast();
}
function plan(){
 const mag=v('mag'),n=v('layers'),burst=v('burst'),p=v('power')/100,ex=v('exp');
 const w=1/mag,h=w;
 const left=clamp(x-w/2,0,1-w),top=clamp(y-h/2,0,1-h);
 const distance=Math.hypot((left+w/2-.5)*160,(top+h/2-.5)*120);
 const move=distance/v('travel')+(distance>0?.08:0),objective=mag===1?0:mag===2?1.8:2.6;
 const integration=n*(ex+10)/1000,lag=clamp(v('lag')||0,0,600000)/1000;
 const ready=r.times[j]+move+objective+lag;
 let now=ready,indices=[];
 for(let k=0;k<burst;k++){
  const i=r.times.findIndex((s,q)=>q>j&&s>=now+integration-1e-8);
  if(i<0)break;
  indices.push(i);now=r.times[i]
 }
 let zCenter=v('z')<0?Math.floor(r.z/2):v('z'),z0=clamp(zCenter-Math.floor(n/2),0,Math.max(0,r.z-n));
 return {left,top,w,h,mag,zoom:mag*20,z0,planes:n,burst,ch:v('ch'),move,objective,integration,lag,distance,exposure:ex,power:p,velocity:v('travel'),dose:n*burst*p*ex,ready,indices,finish:now};
}
function forecast(){
 if(!r)return;
 const p=plan();
 for(let i of ['power','exp','travel'])put(i+'V',v(i)+$(i).dataset.unit);
 Object.assign($('focus').style,{left:p.left*100+'%',top:p.top*100+'%',width:p.w*100+'%',height:p.h*100+'%'});
 put('pixel','中心 '+Math.round((p.left+p.w/2)*100)+'%, '+Math.round((p.top+p.h/2)*100)+'%');
 const [a,b]=ref().window;
 $('interval').hidden=!$('reveal').checked;if($('reveal').checked)seen=true;
 Object.assign($('interval').style,{left:100*a/(r.n-1)+'%',width:100*(b-a)/(r.n-1)+'%'});
 $('cost').innerHTML='移台 '+p.distance.toFixed(1)+' µm　·　切镜 '+p.objective.toFixed(1)+' s　·　剂量 '+p.dose.toFixed(1)+' / 120<br>最早完成首帧 '+(p.ready+p.integration).toFixed(2)+' s　·　可取 '+p.indices.length+' / '+p.burst+' 帧'+(r.z?'<br>采集 Z '+(p.z0+1)+' – '+(p.z0+p.planes)+'，多层取最大投影':'');
}
function status(rec){
 const q=ref(),[a,b]=q.window,[tx,ty]=q.xy,p=rec.plan;
 const errors=[];
 if(!p.indices.length||p.indices.length<p.burst)errors.push('剩余源帧不足');
 if(p.indices.some(i=>i<a))errors.push('过早');
 if(p.indices.some(i=>i>b)||p.ready+p.integration>r.times[b])errors.push('超时');
 if(tx<p.left||tx>p.left+p.w||ty<p.top||ty>p.top+p.h)errors.push('目标在视野外');
 if(r.focal!==undefined&&(r.focal<p.z0||r.focal>=p.z0+p.planes))errors.push('参考 Z 不在栈内');
 if(p.dose>120)errors.push('超出剂量预算');
 if(p.exposure*p.power<5||p.exposure*p.power>65)errors.push('亮度代理超界');
 return errors
}
async function capture(rec,id){
 const p=rec.plan,canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 const all=[];
 for(const i of p.indices){
  const imgs=await Promise.all(Array.from({length:p.planes},async(_,k)=>{
   const img=new Image();img.src=await frameURL(id,i,r.z?p.z0+k:-1,p.ch);await img.decode();URL.revokeObjectURL(img.src);return img
  }));
  if(rec.epoch!==epoch)return;
  let im=imgs[0],w=im.width*p.w,h=im.height*p.h;
  canvas.width=Math.round(w);canvas.height=Math.round(h);
  ctx.filter='brightness('+Math.sqrt(p.power*p.exposure/15)+')';
  ctx.globalCompositeOperation='lighten';
  for(im of imgs)ctx.drawImage(im,p.left*im.width,p.top*im.height,w,h,0,0,canvas.width,canvas.height);
  const result=canvas.toDataURL('image/png'),link=document.createElement('a');link.href=result;link.download=id+'-T'+i+'-sim.png';
  const thumb=new Image();thumb.src=result;thumb.title='下载模拟视野';link.append(thumb);all.push(link)
 }
 if(rec.epoch===epoch){$('feedback').append(...all);if(all.length)$('feedback').append(' 点按缩略图保存模拟视野。')}
}
$('shoot').onclick=async()=>{
 stop();epoch++;
 const rec={epoch,at:new Date().toISOString(),id:r.id,observation:j,time:r.times[j],source:r.seq[j],zView:v('z'),revealed:seen,plan:plan(),window:ref().window,xy:ref().xy,reference:ref().windowStatus,clock:r.basis};
 rec.errors=status(rec);logs.unshift(rec);save('logs',logs);
 const idx=rec.plan.indices;
 put('feedback',(rec.errors.length?rec.errors.join(' · '):'通过模拟条件')+'　'+(idx.length?'取到回放帧 '+idx.map(i=>i+1).join('、')+'。':'未取到结果。'));
 go(idx.length?idx.at(-1):r.n-1);
 try{await capture(rec,r.id)}catch(e){if(epoch===rec.epoch)$('feedback').append(' 裁剪图未加载，请检查网络后重试。')}
};
$('plane').onclick=e=>{const b=$('plane').getBoundingClientRect();x=(e.clientX-b.left)/b.width;y=(e.clientY-b.top)/b.height;forecast()};
$('play').onclick=()=>{if(timer)return stop();if(j===r.n-1)go(0);put('play','Ⅱ 暂停');timer=setInterval(()=>{if(busy)return;go(j+1);if(j===r.n-1)stop()},220/v('speed'))};
$('speed').onchange=()=>{if(timer){stop();$('play').click()}};
$('time').oninput=()=>{stop();go(v('time'))};
for (const [id,n] of [['back',-1],['forth',1]])$(id).onclick=()=>{stop();go(j+n)};
for (const [id,n] of [['prev',-1],['next',1]])$(id).onclick=()=>pick(LAB[(LAB.indexOf(r)+n+LAB.length)%LAB.length].id);
for(const id of ['mag','lag','layers','burst','reveal'])$(id).oninput=forecast;
for(const id of ['z','ch'])$(id).oninput=()=>go(j);
$('reset').onclick=()=>pick(r.id);
$('save').onclick=()=>{
 const a=v('lo')-1,b=v('hi')-1;
 if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<a||b>=r.n)return alert('请检查起止帧号');
 const p=plan();labels[r.id]={window:[a,b],xy:[p.left+p.w/2,p.top+p.h/2],windowStatus:'用户校订'};save('labels',labels);$('reveal').checked=true;go(j)
};
$('undo').onclick=()=>{delete labels[r.id];save('labels',labels);pick(r.id)};
function library(){
 const query=$('search').value.trim().toLowerCase();
 const list=LAB.filter(a=>(!$('group').value||a.group===$('group').value)&&(!$('kind').value||a.tier===$('kind').value)&&[a.title,a.bio,a.gear,a.kind,a.id,a.article,a.opt].join(' ').toLowerCase().includes(query));
 put('count',list.length+' 个样本');
 $('cards').replaceChildren(...list.map(a=>{
  const b=document.createElement('button');b.className='card';b.innerHTML='<img loading="lazy" alt="" src="'+'thumb/'+a.id+'.webp'+'"><div><small>'+a.group+' · '+a.tier+'</small><b>'+a.title+'</b><small>'+a.bio+'　/　'+a.kind+'</small></div>';
  b.onclick=()=>{page('lab');pick(a.id)};return b
 }))
}
function historyView(){
 const p=PILOT;
 const hit=p.actions.filter(a=>a.pred===a.fast).length;
 put('experiment','比较响应峰值与两类历史均值的距离。均值分别为 '+p.means.map(x=>x.toFixed(1)).join(' 和 ')+'。');
 $('stats').innerHTML='<div>'+hit+'/5<small>时序判断相符</small></div><div>12<small>拟合间隔</small></div>';
 $('test').replaceChildren(...p.actions.map(a=>{const d=document.createElement('div');d.className='outcome';d.textContent='第 '+(a.t+1)+' 组　预测'+(a.pred?'快':'慢')+'采　实际 '+a.gap.toFixed(2)+' s　'+(a.pred===a.fast?'相符':'不符');return d}));
 put('history',logs.length?'':'尚无记录。回到调度台，点击图像选点，再触发采集。');
 for(const a of logs){
  const d=document.createElement('div');d.className='record';d.textContent=LAB.find(b=>b.id===a.id)?.title+'　·　帧 '+(a.observation+1)+'　·　'+a.plan.zoom+'×　·　'+a.plan.exposure+' ms　·　剂量 '+a.plan.dose.toFixed(1)+'　·　'+(a.errors.join('、')||'通过模拟条件')+'　·　'+a.reference; $('history').append(d)
 }
}
$('export').onclick=()=>download('observations.jsonl',logs.slice().reverse().map(x=>JSON.stringify(x)).join('\n')+'\n');
$('labels').onclick=()=>download('labels.json',JSON.stringify(labels,null,2));
options('cases',LAB.map(a=>[a.id,a.title+(a.event==='embryo-separation'?' · '+a.id.at(-1):a.id==='eda'?' · iSIM':'')]));
$('cases').onchange=()=>pick($('cases').value);
for (const [el,k,t] of [['group','group','全部过程'],['kind','tier','全部数据']])options(el,[['',t],...Array.from(new Set(LAB.map(a=>a[k]))).map(q=>[q,q])]);
for(const id of ['search','group','kind'])$(id).oninput=library;
put('counts',new Set(LAB.map(a=>a.event)).size+' 类事件　 /　'+LAB.length+' 个样本　 /　'+new Set(LAB.map(a=>a.paper)).size+' 个来源条目');
$('example').onclick=()=>{page('lab');pick('eda');x=0.7366071428571429;y=0.33035714285714285;$('burst').value=1;$('lag').value=0;$('reveal').checked=true;go(5)};
const initial=location.hash.slice(1);
pick(LAB.find(a=>a.id===initial)?.id||'s2');
if(['logs','library'].includes(initial))page(initial);
window.addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(['logs','library'].includes(h))page(h);else if(LAB.some(a=>a.id===h)){page('lab');pick(h)}});
