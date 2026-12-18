'use strict';
// Build time only, run beside tokenizer.json and text_model_quantized.onnx.
// Use matching Xenova CLIP tokenization and CPU encoder. Only the vectors ship at runtime.
const fs=require('node:fs'),ort=require(require.resolve('onnxruntime-node',{paths:[process.cwd()]}));
const categories={
  door:['a large metal walk-in freezer door with a handle and hinges','an insulated steel door for an industrial cold room','a large rectangular stainless steel door at the factory','a door covered in blue protective plastic film with a latch'],
  panel:['a stack of white foam insulation sandwich panels with metal facing','a pile of insulated panels for prefabricated walls','a stack of long thick white EPS foam construction panels in a factory','insulated metal roofing sheets stacked on top of each other'],
  trim:['a bundle of long narrow aluminum angle profiles and metal strips','long thin galvanized steel U channels and L shaped trim pieces','a close up of bent sheet metal profiles for construction','many shiny metal rails, angles and strips stacked together'],
  parts:['a close up of a stainless steel door hinge and door handle','a set of industrial hardware latches, door locks and metal hinges','spare parts for a walk-in freezer door','rubber door seal gasket and metal door fittings'],
  general:['the interior of a refrigerated warehouse or walk-in cold room','an industrial workshop with sheet metal and tools','workers installing insulated wall panels on a construction site','a warehouse with industrial cooling equipment'],
  people:['a portrait of a person or a selfie','a family photo of people or children','a group smiling for a photo'],
  document:['a screenshot of a website, chat conversation or smartphone app','a paper receipt or a document with text and numbers','a business card or graphic logo'],
  unrelated:['a landscape or outdoor street with cars','a picture of food or an animal','an ordinary household object at home','a colorful flower or a plant']
};
(async()=>{
 const py="import sys,json;sys.path.insert(0,'deps');from tokenizers import Tokenizer;t=Tokenizer.from_file('tokenizer.json');t=t.compile() if hasattr(t,'compile') else t;print(json.dumps([list(t.encode(x).ids) for x in json.load(sys.stdin)]))";
 const prompts=Object.values(categories).flat().map(s=>'a photo of '+s);
 const tokens=JSON.parse(require('node:child_process').execFileSync('python',['-c',py],{input:JSON.stringify(prompts),encoding:'utf8'}));
 const model=await ort.InferenceSession.create('text_model_quantized.onnx',{executionProviders:['cpu'],intraOpNumThreads:2});
 const unit=a=>a.map(x=>x/Math.hypot(...a));
 const vectors={};
 for(const [k,items] of Object.entries(categories)){
   const sum=Array(512).fill(0);
   for(const prompt of items){
     const ids=tokens.shift();
     const result=await model.run({input_ids:new ort.Tensor('int64',BigInt64Array.from(ids,BigInt),[1,ids.length])});
     unit(Array.from(result.text_embeds.data)).forEach((x,i)=>sum[i]+=x);
   }
   vectors[k]=unit(sum).map(x=>Number(x.toFixed(7)));
 }
 await model.release();
 fs.writeFileSync('vectors.json',JSON.stringify(vectors));
})().catch(e=>{console.error(e);process.exitCode=1});
