import { test, expect } from '@playwright/test';

test('Open fingers reject a floating handle and recover without drawing an invalid frame',async({page})=>{
  await page.goto('/render.html');
  const result=await page.evaluate(async()=>{
    // @ts-expect-error Browser-only Vite module.
    const {ExerciseScene,getExercise,defaultRecipe}=await import('/src/engine/index.ts');
    const exercise=getExercise('standing-dumbbell-curl'),box=document.createElement('div');
    box.style='width:256px;height:256px';document.body.append(box);
    const scene=new ExerciseScene(box,exercise,defaultRecipe(exercise),false);await scene.ready;
    try{
      scene.render(0);const before=scene.renderer.domElement.toDataURL();
      scene.human.setGrip(0);let error='';try{scene.render(.2);}catch(e:any){error=e.name;}
      const open=scene.checkGrips(),preserved=before===scene.renderer.domElement.toDataURL();
      scene.human.setGrip(1);scene.render(.2);
      return {error,open,preserved,recovered:scene.checkGrips().every((g:any)=>g.valid)};
    }finally{scene.dispose();box.remove();}
  });
  expect(result.error).toBe('GripContactError');expect(result.preserved).toBe(true);
  expect(result.open.every((g:any)=>!g.valid)).toBe(true);expect(result.recovered).toBe(true);
});

test('The gripping hand no longer exempts a handle driven through the palm',async({page})=>{
  await page.goto('/render.html');
  const contacts=await page.evaluate(async()=>{
    // @ts-expect-error Browser-only Vite module.
    const {ExerciseScene,getExercise,defaultRecipe}=await import('/src/engine/index.ts');
    // @ts-expect-error Browser-only Vite module.
    const {handBinding}=await import('/src/character/proportions.ts');
    // @ts-expect-error Browser-only Vite module.
    const {handRotation}=await import('/src/character/grip.ts');
    const exercise=getExercise('standing-dumbbell-curl'),box=document.createElement('div');box.style='width:128px;height:128px';document.body.append(box);
    const scene=new ExerciseScene(box,exercise,defaultRecipe(exercise),false);await scene.ready;
    try{
      const pose=scene.update(0),normal=handBinding.left.normal.clone().applyQuaternion(handRotation(pose.leftArm,'left'));
      scene.equipmentObjects.find((o:any)=>o.name==='left-dumbbell').position.addScaledVector(normal,-.030);
      return scene.checkContacts().filter((c:any)=>c.equipment==='left-dumbbell/handle'&&!c.allowed);
    }finally{scene.dispose();box.remove();}
  });
  expect(contacts.some((c:any)=>c.bodyRegion==='leftHand'&&c.penetration>.005)).toBe(true);
});
