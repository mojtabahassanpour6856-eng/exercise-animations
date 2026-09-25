import { test, expect } from '@playwright/test';

test('Weight controls and physics inspection persist through recipe export and import',async({page})=>{
  await page.goto('/?exercise=romanian-deadlift');
  await page.getByRole('button',{name:'Pause animation',exact:true}).click();
  await page.locator('#load').fill('80');await page.locator('#timeline').fill('250');
  await expect(page.locator('#load-value')).toHaveText('80 kg');
  await expect(page.locator('#load-label')).toHaveText('Total barbell weight');
  await expect(page.locator('#load-direction')).toHaveText('Lowering');
  await expect(page.locator('#balance-margin')).toHaveText(/\d+\.\d cm/);
  await page.locator('#physics-visible').check();
  const download=page.waitForEvent('download');await page.locator('#save-recipe').click();
  const file=await download;const stream=await file.createReadStream();const chunks:Buffer[]=[];for await(const chunk of stream!)chunks.push(chunk);
  const recipe=JSON.parse(Buffer.concat(chunks).toString());expect(recipe.loadKg).toBe(80);
  await page.locator('#load').fill('40');
  await page.locator('#recipe-file').setInputFiles({name:'loaded.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(recipe))});
  await expect(page.locator('#load')).toHaveValue('80');
  await expect(page.locator('#physics-visible')).toBeChecked();
  await expect(page.locator('#export')).toBeEnabled();
});

test('Rendered bar tracks are vertical and inspection graphics stay out of PNG exports',async({page})=>{
  await page.goto('/render.html');
  const result=await page.evaluate(async()=>{
    // @ts-expect-error Browser-only Vite module import.
    const {ExerciseScene,getExercise,defaultRecipe,exportPng}=await import('/src/engine/index.ts');
    const e=getExercise('romanian-deadlift'),recipe={...defaultRecipe(e),view:'side'},box=document.createElement('div');box.style='width:512px;height:512px';document.body.append(box);
    const scene=new ExerciseScene(box,e,recipe,false);await scene.ready;scene.renderer.setPixelRatio(1);scene.resize();
    let minZ=Infinity,maxZ=-Infinity,minY=Infinity,maxY=-Infinity;
    try{
      for(const loadKg of [20,80,120]){scene.configure(e,{...recipe,loadKg});for(let i=0;i<=40;i++){scene.render(i/40);const bar=scene.equipmentObjects.find((o:any)=>o.name==='barbell');minZ=Math.min(minZ,bar.position.z);maxZ=Math.max(maxZ,bar.position.z);minY=Math.min(minY,bar.position.y);maxY=Math.max(maxY,bar.position.y);}}
      scene.configure(e,recipe);
      scene.setPhysicsVisible(true);scene.render(.25);
      const countBlue=async(blob:Blob)=>{const image=await createImageBitmap(blob),canvas=document.createElement('canvas');canvas.width=canvas.height=512;const context=canvas.getContext('2d')!;context.drawImage(image,0,0);const pixels=context.getImageData(0,0,512,512).data;let count=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i+2]>pixels[i]+40&&pixels[i+2]>pixels[i+1]+15)count++;image.close();return count;};
      const preview=await new Promise<Blob>(resolve=>scene.renderer.domElement.toBlob(resolve));
      return {drift:maxZ-minZ,travel:maxY-minY,previewBlue:await countBlue(preview),exportBlue:await countBlue(await exportPng(e,recipe,512,.25,scene))};
    }finally{scene.dispose();box.remove();}
  });
  expect(result.drift).toBeLessThan(.00001);expect(result.travel).toBeGreaterThan(.3);
  expect(result.previewBlue).toBeGreaterThan(20);expect(result.exportBlue).toBe(0);
});

test('A collision-free but unbalanced load and tempo is rejected by preview and GIF export',async({page})=>{
  await page.goto('/render.html');
  const result=await page.evaluate(async()=>{
    // @ts-expect-error Browser-only Vite module import.
    const {ExerciseScene,getExercise,defaultRecipe,analyzeMotion,exportGif}=await import('/src/engine/index.ts');
    const exercise=getExercise('standing-dumbbell-curl'),recipe={...defaultRecipe(exercise),loadKg:16,duration:2},box=document.createElement('div');box.style='width:256px;height:256px';document.body.append(box);
    const scene=new ExerciseScene(box,exercise,recipe,false);await scene.ready;scene.render(0);const before=scene.renderer.domElement.toDataURL();
    let phase=0;
    for(let i=0;i<200;i++)if(!analyzeMotion(exercise,i/200,1,{loadKg:16,duration:2}).supported){phase=i/200;break;}
    try{
      scene.update(phase);const collisions=scene.checkContacts().filter((c:any)=>!c.allowed);
      let preview='',gif='';try{scene.render(phase);}catch(error:any){preview=error.name;}
      const preserved=scene.renderer.domElement.toDataURL()===before;
      try{await exportGif(exercise,recipe,{size:256,fps:20});}catch(error:any){gif=error.name;}
      scene.configure(exercise,{...recipe,duration:6});scene.render(phase);
      return {phase,collisions,preview,gif,preserved,recovered:scene.lastDynamics.supported};
    }finally{scene.dispose();box.remove();}
  });
  expect(result.phase).toBeGreaterThan(0);expect(result.collisions).toEqual([]);
  expect(result.preview).toBe('BalanceError');expect(result.gif).toBe('BalanceError');
  expect(result.preserved).toBe(true);expect(result.recovered).toBe(true);
});
