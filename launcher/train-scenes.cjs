'use strict';
// Usage: node launcher/train-scenes.cjs <inbox> <labels.json>
// labels.json maps a photo's SHA-256 digest to true (on truck) or false
// (ordinary product photo). No image paths, raw photos or tokens in the index.
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const {files,folder}=require('../lib/inbox.cjs');
const {embedding}=require('../lib/recognize.cjs');
const {imageData}=require('../lib/album-vision.cjs');
const {packVector,readScenes,saveScenes,shadeFeatures}=require('../lib/photo-scenes.cjs');

async function train(dir,labels) {
  const keys=Object.keys(labels);
  if (!keys.length || keys.some(key=>!/^[a-f0-9]{64}$/.test(key) || typeof labels[key]!=='boolean'))
    throw Error('Nhãn phải là true hoặc false theo mã SHA-256 của ảnh.');
  const learned={}, found=new Set();
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage({offline:true});
    for (const file of files(dir,Date.now(),new Set(),{gallery:true})) {
      if(!Object.hasOwn(labels,file.key)) continue;
      const {full}=await imageData(page,file.buffer,false);
      const bytes=Buffer.from(full,'base64');
      const vec=await embedding(bytes);
      learned[file.key]={dispatch:labels[file.key],full:packVector(vec),shade:shadeFeatures(bytes)};
      found.add(file.key);
    }
  } finally {await browser.close();}
  if (found.size!==keys.length) throw Error('Thiếu ảnh mẫu. Chưa thay đổi chỉ mục.');
  const samples=readScenes(dir,true);
  for(const key of keys) samples[key]={...samples[key],...learned[key]};
  saveScenes(dir,samples);
  console.log('Đã học %d ảnh, gồm %d ảnh xuất hàng.',found.size,Object.values(labels).filter(Boolean).length);
}
if (require.main===module) {
  const [dir,source]=process.argv.slice(2);
  train(folder(path.resolve(dir)),JSON.parse(fs.readFileSync(source,'utf8'))).catch(e=>{
    console.error(e.message);process.exitCode=1;
  });
}
