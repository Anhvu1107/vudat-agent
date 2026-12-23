'use strict';
const { files }=require('./inbox.cjs');
const { knownProduct, embedding, rankEmbedding }=require('./recognize.cjs');
const { family, specific, catalog }=require('../ui/sales.js');
const { doorColor }=require('./door-color.cjs');
const { fitScenes, readScenes, unpackVector, shadeFeatures }=require('./photo-scenes.cjs');

// CLIP needs the same square crop as the workshop samples. The owner sees
// an uncropped thumbnail, including the edges that the model does not see.
async function imageData(panel,buffer,thumbnail) {
  return panel.evaluate(async ({raw,thumbnail})=>{
    const file=new Blob([Uint8Array.from(atob(raw),v=>v.charCodeAt(0))]);
    const bmp=await createImageBitmap(file,{imageOrientation:'from-image'});
    try {
      const c=document.createElement('canvas');
      c.width=c.height=224;
      const ctx=c.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,224,224);
      ctx.imageSmoothingQuality='high';
      const w=Math.min(bmp.width,bmp.height);
      ctx.drawImage(bmp,(bmp.width-w)/2,(bmp.height-w)/2,w,w,0,0,224,224);
      const bytes=ctx.getImageData(0,0,224,224).data;
      let pixels='';
      for(let i=0;i<bytes.length;i+=8192) pixels+=String.fromCharCode(...bytes.subarray(i,i+8192));
      // Preserve the truck sides and sill, often outside the centre crop.
      ctx.fillStyle='white';ctx.fillRect(0,0,224,224);
      ctx.drawImage(bmp,0,0,224,224);
      const fullBytes=ctx.getImageData(0,0,224,224).data;
      let full='';
      for(let i=0;i<fullBytes.length;i+=8192) full+=String.fromCharCode(...fullBytes.subarray(i,i+8192));
      if(!thumbnail) return {full:btoa(full)};
      c.width=360;c.height=250;
      ctx.fillStyle='#edf1f6';ctx.fillRect(0,0,c.width,c.height);
      const scale=Math.min(c.width/bmp.width,c.height/bmp.height);
      const tw=bmp.width*scale,th=bmp.height*scale;
      ctx.drawImage(bmp,(c.width-tw)/2,(c.height-th)/2,tw,th);
      return {pixels:btoa(pixels),full:btoa(full),thumbnail:c.toDataURL('image/jpeg',0.84)};
    } finally {bmp.close();}
  },{raw:buffer.toString('base64'),thumbnail});
}

async function contactSheet(panel,thumbs) {
  const base64=await panel.evaluate(async entries=>{
    const cols=entries.length>6?3:2;
    const c=document.createElement('canvas');
    c.width=cols*366;c.height=Math.ceil(entries.length/cols)*256;
    const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
    for(const [i,src] of entries.entries()) {
      const x=i%cols*366+3,y=Math.floor(i/cols)*256+3;
      if(src) {
        const img=new Image();img.src=src;await img.decode();
        ctx.drawImage(img,x,y,360,250);
      }
      ctx.fillStyle='#103564';ctx.fillRect(x+6,y+6,54,40);
      ctx.font='bold 27px Arial';ctx.fillStyle='#fff';ctx.textAlign='center';
      ctx.fillText(String(i+1),x+33,y+36);
    }
    return c.toDataURL('image/jpeg',0.87).split(',')[1];
  },thumbs);
  return Buffer.from(base64,'base64');
}

const types=new Set(['door','sheet','trim','parts']);
function predict(vector,examples,rank=rankEmbedding(vector)) {
  const [first,second]=rank;
  const broad=family(first.topic);
  if(!types.has(broad) && first.topic!=='general') return {};
  const matches=examples.map(({topic,vec})=>({topic,group:family(topic),
    score:vec.reduce((total,n,i)=>total+vector[i]*n,0)})).sort((a,b)=>b.score-a.score);
  // Keep a confirmed mixed load generic on re-upload. A mixed photo is not
  // a positive or negative reference for a particular product family.
  const mixed=matches.find(m=>m.group==='general');
  const products=matches.filter(m=>types.has(m.group));
  if(mixed?.score>=0.94 && mixed.score-(products[0]?.score||0)>=0.04) return {topic:'general',source:'sample'};
  const closest=products[0];
  if(closest && closest.score>=0.84) {
    const other=products.find(x=>x.group!==closest.group);
    // Never infer a door from a similar truck alone. Colour only runs later.
    if (closest.group==='door' && closest.score<0.95 &&
        ![broad,family(second.topic)].includes('door')) return {};
    const pairMargin=broad==='door' && products.length>=3 &&
      products.slice(0,3).every(m=>m.group==='door' && m.score>=0.85) ? 0.025 : 0.045;
    if (other && closest.score-other.score<pairMargin) return {};
    if(first.score-second.score>0.025 && broad!==closest.group && closest.score<0.93) return {};
    // Similarity alone only suggests a variant. Apply the workshop colour
    // convention separately after classifying the family.
    const rival=products.find(x=>x.topic!==closest.topic);
    const hint=closest.topic!==closest.group && (!rival || closest.score-rival.score>=0.04)
      ? closest.topic : undefined;
    return {topic:closest.group,hint,source:'sample'};
  }
  if(types.has(broad) && first.score>=0.2 && first.score-second.score>=0.012)
    return {topic:broad,source:'model'};
  return {};
}

function productFromViews(vec,refs,crop,full=rankEmbedding(vec)) {
  const allowed=rank=>types.has(family(rank[0].topic)) || rank[0].topic==='general';
  if(!allowed(crop) || !allowed(full)) return {};
  if(crop[0].score>0.8) return predict(vec,refs,crop);
  const result=predict(vec,refs,full);
  if(result.topic) return result;
  // A second view can resolve a close vote. Do not force a product if
  // the centre and the complete frame are telling different stories.
  const top=family(full[0].topic);
  const gap=rank=>rank[0].score-rank[1].score;
  if(types.has(top) && family(crop[0].topic)===top && Math.min(full[0].score,crop[0].score)>=0.2 &&
      gap(crop)+gap(full)>=0.012) return {topic:top,source:'model'};
  // On wrapped doors the centre often resembles a panel. Require visual
  // support from the whole door and three close, labelled door examples.
  if(full.slice(0,2).some(r=>family(r.topic)==='door') &&
     crop.slice(0,3).some(r=>family(r.topic)==='door')) {
    const close=refs.filter(ref=>ref.vec.reduce((sum,n,i)=>sum+n*vec[i],0)>=0.88);
    if(close.length>=3 && close.every(r=>family(r.topic)==='door')) return {topic:'door',source:'sample'};
  }
  return {};
}

function createAlbumVision(withPanel) {
  // New confirmations are learned in memory. Read the owner's precomputed
  // reference vectors only for files still present, using their current labels.
  const cache=new Map();
  async function train(panel,dir,db,now) {
    const refs=[],active=new Set(),existing=new Map(),scenes=readScenes(dir);
    const hidden=new Set(db.inbox?.hiddenPhotos);
    let budget=32;
    for(const file of files(dir,now,new Set(),{gallery:true,scenes})) {
      const topic=knownProduct(file,'auto')?.topic;
      existing.set(file.key,{topic,dispatch:file.dispatch});
      if(hidden.has(file.key)) continue;
      if(!topic || (!types.has(family(topic)) && file.dispatch===undefined)) continue;
      active.add(file.key);
      if(!cache.has(file.key)) {
        const vec=unpackVector(scenes[file.key]);
        if(vec) cache.set(file.key,{vec,shade:scenes[file.key].shade});
      }
      if(!cache.has(file.key) && budget>0) {
        budget--;
        try {
          const {full}=await imageData(panel,file.buffer,false);
          const bytes=Buffer.from(full,'base64');
          cache.set(file.key,{vec:await embedding(bytes),shade:shadeFeatures(bytes)});
        } catch {continue;}
      }
      if(cache.has(file.key)) refs.push({topic:specific(topic,file.name),...cache.get(file.key),dispatch:file.dispatch});
    }
    for(const key of cache.keys()) if(!active.has(key)) cache.delete(key);
    return {refs,existing};
  }
  return (items,dir,db,now)=>withPanel(async panel=>{
    const {refs,existing}=await train(panel,dir,db,now);
    const isDispatch=fitScenes(refs);
    const thumbs=[],rows=[];
    for(const {photo,topic,conflict,dispatch} of items) {
      let image;
      if(photo) image=await imageData(panel,photo.data,true).catch(()=>null);
      thumbs.push(image?.thumbnail);
      if(!image) {rows.push({blocked:'Lỗi ảnh'});continue;}
      if(existing.has(photo.key)) {
        const old=existing.get(photo.key);
        rows.push({blocked:['Ảnh trùng',catalog[old?.topic]?.label,old?.dispatch?'🚚 Xuất hàng':''].filter(Boolean).join(' · ')});
        continue;
      }
      existing.set(photo.key,null);
      const exact=knownProduct({key:photo.key,name:'image.jpg'},'auto')?.topic;
      if(conflict || (exact && topic && (family(exact)!==family(topic) ||
          (family(exact)!==exact && family(topic)!==topic && exact!==topic)))) {
        rows.push({blocked:'Nhãn mâu thuẫn'});continue;
      }
      const pixels=Buffer.from(image.pixels,'base64');
      let row=exact || topic ? {topic:topic && topic!==family(topic)?topic:exact||topic,source:'label',exact} : {};
      let scene=dispatch;
      try {
        const bytes=Buffer.from(image.full,'base64'), vec=await embedding(bytes);
        if(scene===undefined) scene=isDispatch(vec,shadeFeatures(bytes));
        if(!row.topic) {
          // Workshop references shipped with the app use the centre crop.
          const rank=rankEmbedding(await embedding(pixels));
          row=productFromViews(vec,refs,rank);
        }
      } catch { /* Keep explicit labels and allow manual review without ONNX. */ }
      if(scene || dispatch===false) row.dispatch=scene;
      rows.push(doorColor(row,pixels));
    }
    return {rows,count:refs.length,sheet:items.length>1 ? await contactSheet(panel,thumbs) : null};
  });
}
module.exports={createAlbumVision,predict,productFromViews,imageData};
