#!/usr/bin/env node
import {parseArgs} from 'node:util';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {chromium} from '@playwright/test';
const {values}=parseArgs({options:{muscles:{type:'string',default:'biceps'},view:{type:'string',default:'front'},pose:{type:'string',default:'neutral'},background:{type:'string',default:'transparent'},size:{type:'string',default:'768'},out:{type:'string',default:'exports/highlights'},catalog:{type:'boolean'},help:{type:'boolean'}}});
if(values.help){console.log('npm run highlight -- --muscles biceps,quads [--view front|back|three-quarter|side] [--pose neutral|rest|elbow|overhead|squat] [--background transparent|white|studio] [--size 768] [--out DIRECTORY]\nUse --catalog to render all 11 regions and the combined figure from the front and back.');process.exit(0);}
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),output=path.resolve(values.out);await mkdir(output,{recursive:true});
const server=await createServer({root,server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});let browser;
try{
  await server.listen();browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome',headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader']});
  const page=await browser.newPage();await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/render.html`);
  const jobs=await page.evaluate(async values=>{
    const {muscleGroups,normalizeMuscles}=await import('/src/highlighting/index.ts');
    return values.catalog?[...muscleGroups.map(id=>[id]),[...muscleGroups]].flatMap(muscles=>['front','back'].map(view=>({muscles,view}))):[{muscles:normalizeMuscles(values.muscles?values.muscles.split(','):[]),view:values.view}];
  },values);
  const gallery=[];
  for(const job of jobs){
    const result=await page.evaluate(async({job,values})=>{
      const {renderHighlightedForm,highlightRecipe,parseHighlightRecipe}=await import('/src/highlighting/index.ts');
      const recipe=parseHighlightRecipe({...highlightRecipe(job.muscles),pose:values.pose,background:values.background,view:job.view});
      const blob=await renderHighlightedForm(job.muscles,{...recipe,size:Number(values.size)});
      const base64=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(blob);});return{base64,recipe};
    },{job,values});
    const name=(job.muscles.length===11?'all':job.muscles.join('-')||'neutral')+'-'+job.view;
    await writeFile(path.join(output,name+'.png'),Buffer.from(result.base64,'base64'));await writeFile(path.join(output,name+'.json'),JSON.stringify(result.recipe,null,2)+'\n');gallery.push(name);console.log(`Saved ${name}.png`);
  }
  if(values.catalog)await writeFile(path.join(output,'index.html'),`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Form — Muscle atlas review</title><style>body{margin:36px;background:#f7f8f3;color:#3f4d37;font:14px system-ui}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px}figure{margin:0;border:1px solid #dce4d1;border-radius:8px;background:#e9eae5;padding:14px}img{width:100%;display:block}figcaption{padding:10px}a{color:#657e4e}</style><h1>Muscle atlas review</h1><p>Each region from both sides, using the standalone highlighted-form API.</p><main>${gallery.map(name=>`<figure><img src="${name}.png" alt="${name}"><figcaption>${name} · <a href="${name}.json">Recipe</a></figcaption></figure>`).join('')}</main></html>`);
}finally{await browser?.close();await server.close();}
