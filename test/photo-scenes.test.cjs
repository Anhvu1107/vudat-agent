'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {composeTexts}=require('../lib/copy.cjs');
const {sceneLabel,sceneOf,packVector,unpackVector,fitScenes,shadeFeatures}=require('../lib/photo-scenes.cjs');
const {predict,productFromViews}=require('../lib/album-vision.cjs');
const {catalog}=require('../ui/sales.js');

test('Chỉ lấy nhãn bối cảnh rõ ràng và ưu tiên sửa tay',()=>{
  assert.equal(sceneLabel('Panel-EPS-Xuat-hang-tg-abc.jpg'),true);
  assert.equal(sceneLabel('Nẹp U xuất hàng'),true);
  assert.equal(sceneLabel('chưa xuất hàng'),false);
  assert.equal(sceneLabel('cửa trắng'),undefined);
  assert.equal(sceneOf('Panel-Anh-thuong.jpg',{dispatch:true}),false);
  assert.equal(sceneOf('Panel.jpg',{dispatch:true}),true);
  assert.equal(sceneOf('Panel.jpg',{dispatch:'true'}),undefined);
  const v=Array(512).fill(0);v[0]=1;
  assert.deepEqual(unpackVector({full:packVector(v)}),v);
  assert.equal(unpackVector({full:'broken'}),undefined);
  const image=Buffer.alloc(224*224*4,255);
  assert.deepEqual(shadeFeatures(image),[1,1]);
  image.fill(0,0,224*64*4);
  assert.deepEqual(shadeFeatures(image),[0,0]);
});
test('Học hai bối cảnh, tránh suy diễn cả khi chỉ có một loại ảnh',()=>{
  const a={vec:[1,0],dispatch:true},b={vec:[0,1],dispatch:false};
  const isTruck=fitScenes([a,b,{...a,vec:[0.98,0.2]},{...b,vec:[0.2,0.98]}]);
  assert.equal(isTruck([0.85,0.53]),true);
  assert.equal(isTruck([0.53,0.85]),false);
  assert.equal(isTruck([0.7,0.7]),false);
  assert.equal(fitScenes([])(a.vec),false);
  assert.equal(fitScenes([a])([0.85,0.53]),false);
});
test('Panel trên xe giống nền ảnh cửa, không tự chọn inox theo màu hay đoán EPS',()=>{
  const rank=[{topic:'general',score:0.28},{topic:'panel',score:0.277},{topic:'door',score:0.273}];
  const refs=[{topic:'door430',vec:[0.87],dispatch:true}];
  assert.deepEqual(predict([1],refs,rank),{});
  assert.deepEqual(productFromViews([1],refs,rank,rank),{});
  assert.equal(predict([1],[...refs,{topic:'general',vec:[0.97]}],rank).topic,'general');
  refs.push({topic:'panel',vec:[0.93],dispatch:true});
  assert.equal(productFromViews([1],refs,rank,rank).topic,'sheet');
  const personal=[{topic:'people',score:0.3},rank[0]];
  assert.deepEqual(productFromViews([1],refs,personal,rank),{});
});
test('Bài xuất hàng viết theo đúng sản phẩm, khác nhóm, dùng lại ảnh và không bịa ngày giao',async()=>{
  const opts={ids:['a','b','c','d'],contact:'0900 123 456',tones:{b:'short',c:'owner'}};
  const db={history:[],jobs:[]};
  for(const [topic,p] of Object.entries(catalog)) {
    const file={key:'a12f0c43',name:p.code+'-Xuat-hang.jpg'};
    const result=await composeTexts(opts,file,topic,db);
    const previousCaptions=Object.values(result.variants);
    assert.equal(new Set(previousCaptions).size,4);
    assert.equal(new Set(previousCaptions.map(x=>x.split('\n')[1])).size,4);
    for(const t of previousCaptions) {
      assert.match(t,/Vũ Đạt/);
      assert.match(t,/xuất hàng|lên xe/i);
      assert.doesNotMatch(t,/hôm nay|đã giao|vừa giao|vừa xuất/i);
      assert.ok(t.toLowerCase().includes(p.name.toLowerCase()));
      assert.ok(t.includes(opts.contact));
      if(topic==='sheet') assert.doesNotMatch(t,/EPS|430|304|cửa kho/i);
    }
    const reuse=await composeTexts({...opts,previousCaptions},file,topic,db);
    assert.ok(!previousCaptions.includes(reuse.text));
  }
});
