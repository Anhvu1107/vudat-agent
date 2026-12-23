'use strict';

// Vũ Đạt's packaging convention. Colour is only a label for a product
// already identified as a door, never a material test or product detector.
function doorColor(row,pixels) {
  if (row.topic!=='door' || !pixels || pixels.length!==224*224*4) return row;
  // Sample the original centre crop before adding the logo. Require colour
  // across several tiles to avoid a blue strap or a white reflection.
  const side=32, tiles=5, total=(tiles*side)**2;
  let blue=0,saturated=0,neutral=0,bright=0,blueTiles=0,whiteTiles=0;
  const cols=new Set(),lines=new Set();
  for (let y=0;y<tiles;y++) for (let x=0;x<tiles;x++) {
    let b=0,w=0;
    for (let i=0;i<side;i++) for(let j=0;j<side;j++) {
      const pos=((32+y*side+i)*224+32+x*side+j)*4;
      const red=pixels[pos],green=pixels[pos+1],blueChannel=pixels[pos+2];
      const cool=blueChannel>72 && blueChannel-red>36 && blueChannel>green+8 && green>=red-8;
      if (cool && red<blueChannel*0.78) {
        b++;
        // White wrapping in a truck can have a blue cast. Only the more
        // saturated pixels count as evidence against a white surface.
        if(red<blueChannel*0.62) {saturated++;continue;}
      }
      const min=Math.min(red,green,blueChannel),range=Math.max(red,green,blueChannel)-min;
      if(min>=116 && range<=50) w++;
      if(min>=158 && range<=50) bright++;
    }
    blue+=b;
    neutral+=w;
    if(b>=side*side*0.35) {
      blueTiles++;
      lines.add(y);
      cols.add(x);
    }
    if(w>=side*side*0.52) whiteTiles++;
  }
  let topic;
  if(blue>=total*0.18 && saturated>=total*0.08 && blueTiles>=6 && lines.size>=2 && cols.size>=2 &&
     whiteTiles<=4 && bright<total*0.18) topic='door304';
  else if(saturated<total*0.035 && whiteTiles>=12 &&
          ((neutral>=total*0.55 && bright>=total*0.16) ||
           (row.hint==='door430' && neutral>=total*0.4 && bright>=total*0.06))) topic='door430';
  if(!topic) return row;
  return {...row,topic,color:topic==='door304'?'xanh dương':'trắng',hint:undefined};
}
module.exports={doorColor};
