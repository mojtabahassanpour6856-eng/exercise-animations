import { test, expect } from '@playwright/test';
import { exercises } from '../src/data/exercises';

for(const exercise of exercises)test(`${exercise.name}: equipment clears the deforming body throughout the supported motion`,async({page},testInfo)=>{
  await page.goto('/render.html');
  const result=await page.evaluate(async id=>{
    // @ts-expect-error Browser-only Vite module import.
    const {ExerciseScene,getExercise,defaultRecipe}=await import('/src/engine/index.ts');
    const exercise=getExercise(id),recipe=defaultRecipe(exercise),box=document.createElement('div');
    box.style.cssText='width:256px;height:256px';document.body.append(box);
    const scene=new ExerciseScene(box,exercise,recipe,false);await scene.ready;
    let poses=0,allowed=0,validGrips=0;const failures:any[]=[];
    const check=(phase:number)=>{
      scene.update(phase);poses++;
      const grips=scene.checkGrips();validGrips+=grips.filter((g:any)=>g.valid).length;
      if(grips.some((g:any)=>!g.valid))failures.push({phase,grips});
      const contacts=scene.checkContacts();allowed+=contacts.filter((c:any)=>c.allowed).length;
      const bad=contacts.filter((c:any)=>!c.allowed);
      if(bad.length)failures.push({phase,range:recipe.range,timing:recipe.timing,duration:recipe.duration,contacts:bad});
    };
    try {
      for(const range of [.5,.75,1]){
        recipe.range=range;recipe.timing='original';scene.configure(exercise,recipe);
        // Uniform movement progress catches intermediate poses, including exact endpoints.
        for(let i=0;i<=120;i++)check(Math.acos(1-2*i/120)/(2*Math.PI));
        recipe.timing='controlled';
        for(const duration of [2,8]){
          recipe.duration=duration;scene.configure(exercise,recipe);
          for(let i=0;i<=32;i++)check(i/32);
        }
      }
      // Test the public draw gate too, at both ends of the loop.
      scene.render(0);scene.render(1);
      return {exercise:id,poses,allowedContacts:allowed,validGrips,failures};
    }finally{scene.dispose();box.remove();}
  },exercise.id);
  await testInfo.attach('equipment-contact-audit',{body:JSON.stringify(result,null,2),contentType:'application/json'});
  expect(result.poses).toBe(561);
  expect(result.validGrips).toBe(1122);
  expect(result.failures).toEqual([]);
});

test('A custom motion driving a dumbbell into a leg cannot draw or export an invalid frame',async({page})=>{
  await page.goto('/render.html');
  const result=await page.evaluate(async()=>{
    // @ts-expect-error Browser-only Vite module import.
    const {ExerciseScene,getExercise,defaultRecipe,registerMotion,samplePose,exportGif,exportPng}=await import('/src/engine/index.ts');
    const base=getExercise('standing-dumbbell-curl'),box=document.createElement('div');box.style.cssText='width:256px;height:256px';document.body.append(box);
    const scene=new ExerciseScene(box,base,defaultRecipe(base),false);await scene.ready;scene.render(0);
    const before=scene.renderer.domElement.toDataURL();
    registerMotion('regression-leg-collision',()=>{
      const pose=samplePose(base,0);pose.leftArm.joint.x+=.16;pose.leftArm.end.x+=.16;return pose;
    });
    const bad={...base,id:'regression-leg-collision',motion:'regression-leg-collision'},recipe=defaultRecipe(bad);
    const failures:{name:string;message:string;regions:string[]}[]=[];
    const attempt=async(operation:()=>unknown)=>{try{await operation();failures.push({name:'MISSED',message:'',regions:[]});}catch(error:any){failures.push({name:error.name,message:error.message,regions:error.contacts?.map((c:any)=>c.bodyRegion)??[]});}};
    try{
      scene.configure(bad,recipe);await attempt(()=>scene.render(0));
      const preserved=before===scene.renderer.domElement.toDataURL(),canvases=document.querySelectorAll('canvas').length;
      await attempt(()=>exportPng(bad,recipe,256,0));
      await attempt(()=>exportGif(bad,{...recipe,duration:2},{size:256,fps:20}));
      const cleanedUp=document.querySelectorAll('canvas').length===canvases;
      scene.configure(base,defaultRecipe(base));scene.render(.3);
      return {failures,preserved,cleanedUp,recovered:scene.renderer.domElement.toDataURL()!==before};
    }finally{scene.dispose();box.remove();}
  });
  expect(result.failures).toHaveLength(3);
  for(const failure of result.failures){expect(failure.name).toBe('EquipmentIntersectionError');expect(failure.regions).toContain('leftThigh');}
  expect(result.preserved).toBe(true);expect(result.cleanedUp).toBe(true);expect(result.recovered).toBe(true);
});
