import { test,expect } from '@playwright/test';

test('Standalone highlighted forms validate atomically, isolate instances, and retain paint through deformation',async({page})=> {
  await page.goto('/render.html');
  const result=await page.evaluate(async()=> {
    // @ts-expect-error Browser-only Vite module.
    const {createHighlightedForm}=await import('/src/highlighting/index.ts');
    // @ts-expect-error Browser-only Vite module.
    const {reviewPose}=await import('/src/character/review-poses.ts');
    const [a,b]=await Promise.all([createHighlightedForm(['biceps']),createHighlightedForm(['quads'])]);
    const attr=(form:any)=>Array.from(form.mesh.geometry.getAttribute('highlightAmount').array) as number[];
    const painted=attr(a),other=attr(b),position=Array.from(a.mesh.geometry.getAttribute('position').array),weights=Array.from(a.mesh.geometry.getAttribute('skinWeight').array);
    let rejected=false;
    try{a.highlight(['not-a-muscle']);}catch{rejected=true;}
    const atomic=JSON.stringify(painted)===JSON.stringify(attr(a));
    const poses=['neutral','rest','elbow','overhead','squat'];
    for(const pose of poses){a.update(reviewPose(pose));if(JSON.stringify(painted)!==JSON.stringify(attr(a)))throw Error('Paint changed with pose');}
    const geometryStable=JSON.stringify(position)===JSON.stringify(Array.from(a.mesh.geometry.getAttribute('position').array))&&JSON.stringify(weights)===JSON.stringify(Array.from(a.mesh.geometry.getAttribute('skinWeight').array));
    a.highlight([]);const cleared=attr(a).every(v=>v===0),isolated=JSON.stringify(other)===JSON.stringify(attr(b));
    let badPose=false;try{await createHighlightedForm(['biceps'],{pose:'invalid'});}catch{badPose=true;}
    a.dispose();b.dispose();return {rejected,atomic,geometryStable,cleared,isolated,badPose,painted:painted.filter(x=>x>.5).length};
  });
  expect(result).toEqual({rejected:true,atomic:true,geometryStable:true,cleared:true,isolated:true,badPose:true,painted:expect.any(Number)});
  expect(result.painted).toBeGreaterThan(200);
});

test('Every individual muscle produces visible orange in a standalone transparent PNG; neutral produces none',async({page})=>{
  await page.goto('/render.html');
  const result=await page.evaluate(async()=> {
    // @ts-expect-error Browser-only Vite module.
    const {renderHighlightedForm,muscleGroups,muscleDetails}=await import('/src/highlighting/index.ts');
    const inspect=async(muscles:string[],view='front')=> {
      const blob=await renderHighlightedForm(muscles,{size:256,view}),bitmap=await createImageBitmap(blob);
      const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d')!;ctx.drawImage(bitmap,0,0);bitmap.close();
      const pixels=ctx.getImageData(0,0,256,256).data;let orange=0,opaque=0;
      for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]>0)opaque++;if(pixels[i]>180&&pixels[i+1]>45&&pixels[i+1]<185&&pixels[i+2]<125&&pixels[i+3]>200)orange++;}
      return {orange,opaque,alpha:pixels[3],type:blob.type};
    };
    const regions=[];for(const id of muscleGroups)regions.push({id,...await inspect([id],muscleDetails[id].view==='back'?'back':'front')});
    return {regions,neutral:await inspect([])};
  });
  expect(result.neutral.orange).toBe(0);expect(result.neutral.opaque).toBeGreaterThan(1800);
  for(const region of result.regions){expect(region.orange,region.id).toBeGreaterThan(35);expect(region.alpha).toBe(0);expect(region.type).toBe('image/png');}
});

test('Muscle Lab supports combinations, isolation, mask inspection, poses, exports, and validated recipes',async({page})=> {
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/muscles.html');await expect(page.locator('#loading')).toBeHidden();
  await page.locator('[data-muscle="quads"]').check();await expect(page.locator('#selection-count')).toHaveText('2 GROUPS SELECTED');
  await expect(page.locator('#api-example')).toContainText('["biceps","quads"]');
  await page.locator('[data-only="lats"]').click();await expect(page.locator('[data-muscle="biceps"]')).not.toBeChecked();await expect(page.locator('#export-view')).toHaveValue('back');
  await page.locator('#pose').selectOption('overhead');await page.locator('#mask-only').check();await page.locator('[data-angle="0.65"]').click();
  await expect(page.locator('#legend')).toContainText('White');
  const pngPending=page.waitForEvent('download');await page.locator('#export-png').click();expect((await pngPending).suggestedFilename()).toBe('form-lats-back.png');
  const pending=page.waitForEvent('download');await page.locator('#save-recipe').click();const download=await pending;const saved=await download.path();expect(saved).toBeTruthy();
  await page.locator('[data-preset="none"]').click();await expect(page.locator('#selection-count')).toHaveText('0 GROUPS SELECTED');
  await page.locator('#recipe-file').setInputFiles(saved!);await expect(page.locator('[data-muscle="lats"]')).toBeChecked();await expect(page.locator('#pose')).toHaveValue('overhead');
  await page.locator('#recipe-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"version":1,"muscles":["bad"]}')});await expect(page.locator('#toast')).toContainText('Unknown muscle group');await expect(page.locator('[data-muscle="lats"]')).toBeChecked();
  expect(errors).toEqual([]);
});

test('Muscle Lab controls and selection stay usable on mobile',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/muscles.html');await expect(page.locator('#loading')).toBeHidden();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('[data-only="glutes"]').click();await expect(page.locator('#selection-count')).toHaveText('1 GROUP SELECTED');
  await page.locator('#export-png').scrollIntoViewIfNeeded();await expect(page.locator('#export-png')).toBeInViewport();
});
