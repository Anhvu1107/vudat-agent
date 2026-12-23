'use strict';
const fs = require('node:fs');
const path = require('node:path');
const indexName = '.vudat-scenes.json';

// The private index travels with the inbox. A reference participates in the
// classifier only while the matching file is still visible in this folder.
function readScenes(dir,strict=false) {
  try {
    const name = path.join(dir, indexName);
    const stat = fs.lstatSync(name);
    if (!stat.isFile() || stat.size > 16*1024*1024) throw Error('Không thể đọc chỉ mục ảnh.');
    const data = JSON.parse(fs.readFileSync(name, 'utf8'));
    if(data?.version===1 && data.samples && typeof data.samples==='object' && !Array.isArray(data.samples)) return data.samples;
    throw Error('Chỉ mục ảnh không đúng định dạng.');
  } catch (error) {
    if(strict && error.code!=='ENOENT') throw error;
    return {};
  }
}
function saveScenes(dir,samples) {
  const dest=path.join(dir,indexName),temp=dest+'.'+process.pid+'.tmp';
  const text=JSON.stringify({version:1,samples});
  if(Buffer.byteLength(text)>16*1024*1024) throw Error('Chỉ mục ảnh quá lớn.');
  fs.writeFileSync(temp,text,{flag:'wx'});
  try {fs.renameSync(temp,dest);} finally {fs.rmSync(temp,{force:true});}
}
function correctScene(dir,key,dispatch) {
  const samples=readScenes(dir,true);
  samples[key]={...samples[key],override:dispatch};
  saveScenes(dir,samples);
}
function sceneLabel(text) {
  const words = String(text || '').toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ');
  if (/\b(?:anh thuong|khong (?:phai )?xuat hang|chua xuat hang)\b/.test(words)) return false;
  if (/\b(?:xuat hang|len xe|xep hang len xe)\b/.test(words)) return true;
}
function sceneOf(name, sample) {
  if(typeof sample?.override==='boolean') return sample.override;
  return sceneLabel(name) ?? (typeof sample?.dispatch === 'boolean' ? sample.dispatch : undefined);
}
function packVector(vec) {
  return Buffer.from(Float32Array.from(vec).buffer).toString('base64');
}
function unpackVector(sample) {
  if (typeof sample?.full !== 'string' || sample.full.length !== 2732) return;
  const b = Buffer.from(sample.full, 'base64');
  if (b.length !== 512 * 4) return;
  const v = Array.from(new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)));
  if (Math.abs(Math.hypot(...v)-1) < 0.001) return v;
}
const dot = (a,b) => a.reduce((sum,x,i)=>sum+x*b[i],0);
const centre = rows => rows[0].vec.map((_,i)=>rows.reduce((s,r)=>s+r.vec[i],0)/rows.length);

// A lit workshop wall can look like the inside of a truck. Measure shaded
// regions around the roof and side rails on the unbranded, uncropped image.
// Use 32px tile averages rather than individual dark pixels or lettering.
function shadeFeatures(full) {
  const tiles=[];
  for(let y=0;y<64;y+=32) for(let x=0;x<224;x+=32) {
    let sum=0;
    for(let j=y;j<y+32;j++) for(let i=x;i<x+32;i++) {
      const k=4*(j*224+i);
      sum+=full[k]+full[k+1]+full[k+2];
    }
    tiles.push(sum/(32*32*3*255));
  }
  tiles.sort((a,b)=>a-b);
  return [tiles[0],tiles.slice(0,4).reduce((s,n)=>s+n,0)/4];
}

// Fit a balanced nearest-centroid classifier on full-frame CLIP features.
// A truck can carry any product. Keep this decision independent of the SKU.
function fitScenes(refs) {
  const yes = refs.filter(r=>r.dispatch===true);
  const no = refs.filter(r=>r.dispatch===false);
  const valid=shade=>Array.isArray(shade) && shade.length===2 && shade.every(n=>Number.isFinite(n) && n>=0 && n<=1);
  const useShade=yes.concat(no).every(r=>valid(r.shade));
  const features=r=>useShade ? {...r,vec:r.vec.concat(r.shade)} : r;
  let axis, intercept, separation;
  if (yes.length >= 2 && no.length >= 2) {
    const a=centre(yes.map(features)), b=centre(no.map(features));
    axis=a.map((x,i)=>x-b[i]);
    intercept=(dot(a,axis)+dot(b,axis))/2;
    separation=dot(axis,axis);
  }
  return (vec,shade) => {
    const best = rows => rows.reduce((s,r)=>Math.max(s,dot(vec,r.vec)),-1);
    const positive=best(yes), negative=best(no);
    if (positive < 0.82 || positive-negative < 0.01) return false;
    if (positive >= 0.95 && positive-negative >= 0.04) return true;
    if (useShade && !valid(shade)) return false;
    return separation > 0.001 && (dot(features({vec,shade}).vec,axis)-intercept)/separation >= 0.1;
  };
}
module.exports={readScenes,saveScenes,correctScene,sceneLabel,sceneOf,packVector,unpackVector,shadeFeatures,fitScenes};
