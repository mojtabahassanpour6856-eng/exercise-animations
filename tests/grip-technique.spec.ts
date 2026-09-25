import { test, expect } from '@playwright/test';

test('Rendered forearms and hands preserve curl technique through the full loop',async({page})=>{
  await page.goto('/render.html');
  const result=await page.evaluate(async()=>{
    // @ts-expect-error Browser-only Vite module.
    const {ExerciseScene,getExercise,defaultRecipe}=await import('/src/engine/index.ts');
    // @ts-expect-error Browser-only Vite module.
    const {handBinding}=await import('/src/character/proportions.ts');
    const box=document.createElement('div');box.style='width:256px;height:256px';document.body.append(box);
    const e=getExercise('standing-dumbbell-curl'),s=new ExerciseScene(box,e,{...defaultRecipe(e),timing:'original'},false);await s.ready;
    try{
      const positions=s.human.mesh.geometry.getAttribute('position');let maxRestDisplacement=0;
      for(let i=0;i<positions.count;i++){
        const original=s.human.group.position.clone().fromBufferAttribute(positions,i),deformed=original.clone();
        s.human.mesh.applyBoneTransform(i,deformed);maxRestDisplacement=Math.max(maxRestDisplacement,original.distanceTo(deformed));
      }
      const directions:any[]=[];let maxWristDifference=0,maxGripGap=0;
      for(const phase of [0,.25,.5,.75,1]){
        s.render(phase);
        for(const side of ['left','right']){
          const hand=s.human.skeleton.bones.find((b:any)=>b.name===side+'Hand'),forearm=s.human.skeleton.bones.find((b:any)=>b.name===side+'ForearmTwist4');
          maxWristDifference=Math.max(maxWristDifference,hand.quaternion.angleTo(forearm.quaternion));
          directions.push({phase,side,normal:handBinding[side].normal.clone().applyQuaternion(hand.quaternion).toArray()});
        }
        maxGripGap=Math.max(maxGripGap,...s.checkGrips().flatMap((g:any)=>g.gaps.slice(1)));
      }
      return {directions,maxWristDifference,maxGripGap,maxRestDisplacement};
    }finally{s.dispose();box.remove();}
  });
  expect(result.maxRestDisplacement).toBeLessThan(1e-6);
  expect(result.maxWristDifference).toBeLessThan(1e-7);expect(result.maxGripGap).toBeLessThan(.003);
  for(const d of result.directions){
    if(d.phase===0||d.phase===1)expect(d.normal[0]*(d.side==='left'?1:-1)).toBeGreaterThan(.9);
    if(d.phase===.25||d.phase===.75)expect(d.normal[1]).toBeGreaterThan(.85);
    if(d.phase===.5)expect(d.normal[2]).toBeLessThan(-.7);
  }
});

test('Recipe imports cannot turn a standard curl into a reverse curl with stale muscle targets',async({page})=>{
  await page.goto('/?exercise=standing-dumbbell-curl');
  await expect(page.locator('#grip-technique')).toHaveText('Rotating underhand grip');
  await expect(page.locator('#muscle-chips')).toContainText('Biceps');
  const saved=page.waitForEvent('download');await page.locator('#save-recipe').click();
  const stream=await (await saved).createReadStream(),chunks:Buffer[]=[];for await(const chunk of stream!)chunks.push(chunk);
  const recipe=JSON.parse(Buffer.concat(chunks).toString());expect(recipe.grip).toBe('supinating');
  await page.locator('#recipe-file').setInputFiles({name:'wrong-grip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...recipe,grip:'pronated'}))});
  await expect(page.locator('#toast')).toContainText('does not match this exercise');
  await expect(page.locator('#grip-technique')).toHaveText('Rotating underhand grip');
  await expect(page.locator('#muscle-chips')).toContainText('Biceps');
  await page.locator('[data-exercise="romanian-deadlift"]').click();
  await expect(page.locator('#grip-technique')).toHaveText('Double overhand grip');
  await expect(page.locator('#muscle-chips')).toContainText('Hamstrings');
});
