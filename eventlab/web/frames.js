'use strict';
// One request retrieves up to 24 WebP frames for the requested plane and channel.
const packets=new Map();
let busy=false,serial=0;
function packet(id,j,z,c){
 const path='media/'+id+(z<0?'':'_z'+z)+(c<0?'':'_c'+c)+'-'+Math.floor(j/24)+'.bin';
 if(packets.has(path)){
  const item=packets.get(path);packets.delete(path);packets.set(path,item);return item;
 }
 const result=fetch(path).then(async res=>{
  if(!res.ok)throw Error(path);
  const buf=await res.arrayBuffer(),v=new DataView(buf),list=[];
  for(let off=0;off<buf.byteLength;){
   const size=v.getUint32(off,true);off+=4;
   if(!size||off+size>buf.byteLength)throw Error('Invalid frame');
   list.push(new Blob([buf.slice(off,off+size)],{type:'image/webp'}));off+=size;
  }
  return list;
 }).catch(e=>{packets.delete(path);throw e});
 packets.set(path,result);
 if(packets.size>14)packets.delete(packets.keys().next().value);
 return result;
}
async function frameURL(id,j,z,c){
 const images=await packet(id,j,z,c);
 return URL.createObjectURL(images[j%24]);
}
let currentURL;
async function displayFrame(row,index,z,c){
 const n=++serial,loading=$('loading'),im=$('img');
 busy=true;$('shoot').disabled=true;
 loading.textContent='加载中…';loading.disabled=true;loading.hidden=true;
 const timeout=setTimeout(()=>{if(n===serial)loading.hidden=false},180);
 if(im.dataset.sample!==row.id){im.style.opacity=0;im.dataset.sample=row.id}
 try{
  const url=await frameURL(row.id,index,z,c);
  if(n!==serial){URL.revokeObjectURL(url);return}
  if(currentURL)URL.revokeObjectURL(currentURL);currentURL=url;
  im.src=url;await im.decode();
  if(n!==serial)return;
  im.style.opacity=1;fit();loading.hidden=true;$('shoot').disabled=false;
  if(index%24===17&&index+7<row.n)packet(row.id,index+7,z,c).catch(()=>{});
 }catch(err){
  if(n!==serial)return;
  stop();im.style.opacity=0;loading.hidden=false;loading.disabled=false;loading.textContent='加载失败，点此重试';loading.onclick=()=>go(j);
 }finally{clearTimeout(timeout);if(n===serial)busy=false}
}
