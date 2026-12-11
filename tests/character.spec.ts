import { test, expect } from '@playwright/test';

test('Character lab exposes the independent anatomy, deformation, and region controls',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/character.html');await expect(page.locator('#loading')).toBeHidden();
  await expect(page.getByRole('heading',{name:'Start with the human.'})).toBeVisible();
  await page.locator('[data-pose="elbow"]').click();await page.locator('#grip').check();
  await page.locator('#muscle').selectOption('biceps');await page.locator('#wireframe').check();
  await expect(page.locator('#pose-name')).toHaveText('ELBOW FLEXION');
  await page.locator('[data-pose="overhead"]').click();await page.locator('[data-view="back"]').click();
  await expect(page.locator('[data-view="back"]')).toHaveClass('selected');
  expect(errors).toEqual([]);
});

test('Deformed surface stays finite and grounded and arm rotations do not flip',async({page})=>{
  await page.goto('/character.html');await expect(page.locator('#loading')).toBeHidden();
  const result=await page.evaluate(async()=>{
    // @ts-expect-error Browser-only Vite import.
    const {AnatomicalHuman}=await import('/src/character/human.ts');
    // @ts-expect-error Browser-only Vite import.
    const {reviewPose}=await import('/src/character/review-poses.ts');
    // @ts-expect-error Browser-only Vite import.
    const {samplePose}=await import('/src/engine/motion.ts');
    // @ts-expect-error Browser-only Vite import.
    const {exercises}=await import('/src/data/exercises.ts');
    const human=new AnatomicalHuman();await human.ready;
    let minY=Infinity,maxRadius=0,maxAngleStep=0,maxAngleStepInfo:any=null;
    for(const kind of ['rest','neutral','elbow','overhead','squat']){
      human.update(reviewPose(kind));const attr=human.mesh.geometry.getAttribute('position');
      for(let i=0;i<attr.count;i++){
        const p=human.group.position.clone().fromBufferAttribute(attr,i);human.mesh.applyBoneTransform(i,p);
        if(!Number.isFinite(p.length()))throw Error('Nonfinite deformed vertex');
        minY=Math.min(minY,p.y);maxRadius=Math.max(maxRadius,Math.abs(p.x),Math.abs(p.z));
      }
    }
    for(const exercise of exercises){let previous:any[]=[];
      for(let i=0;i<=240;i++){
        human.update(samplePose(exercise,i/240));
        const rotations=human.skeleton.bones.map((b:any)=>b.quaternion.clone());
        if(previous.length)for(let b=0;b<rotations.length;b++){const step=previous[b].angleTo(rotations[b]);if(step>maxAngleStep){maxAngleStep=step;maxAngleStepInfo={exercise:exercise.id,bone:human.skeleton.bones[b].name,frame:i,phase:i/240,step};}}
        previous=rotations;
      }
    }
    human.dispose();return {minY,maxRadius,maxAngleStep,maxAngleStepInfo};
  });
  expect(result.minY).toBeGreaterThan(-.003);expect(result.maxRadius).toBeLessThan(.9);
  expect(result.maxAngleStep,JSON.stringify(result.maxAngleStepInfo)).toBeLessThan(.14);
});

test('Timing profile changes the trajectory and survives a recipe import',async({page})=>{
  await page.goto('/');await page.getByRole('button',{name:'Pause animation',exact:true}).click();
  await page.locator('#timeline').fill('250');await expect(page.locator('#phase-label')).toHaveText('LIFT');
  await page.locator('#timing').selectOption('original');await expect(page.locator('#phase-label')).toHaveText('ORIGINAL TIMING');
  await page.locator('#recipe-file').setInputFiles({name:'controlled.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({version:1,exerciseId:'incline-dumbbell-curl',duration:4,range:1,view:'front',background:'studio',highlights:true,primaryMuscles:['biceps'],timing:'controlled'}))});
  await expect(page.locator('#timing')).toHaveValue('controlled');
});
