import { test, expect } from '@playwright/test';

test('Library, playback, settings, camera, and recipes work together', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Incline dumbbell curl' })).toBeVisible();
  await page.getByRole('button', { name: 'Pause animation', exact: true }).click();
  await page.locator('#timeline').fill('500');
  await expect(page.locator('#elapsed')).toHaveText('2.00 s');
  await page.getByRole('button', { name: 'Legs', exact: true }).click();
  await expect(page.locator('[data-exercise]')).toHaveCount(3);
  await page.locator('[data-exercise="barbell-back-squat"]').click();
  await expect(page.getByRole('heading', { name: 'Barbell back squat' })).toBeVisible();
  await expect(page.locator('#muscle-chips')).toContainText('Quadriceps');
  await page.locator('#duration').fill('6'); await page.locator('#range').fill('75');
  await page.locator('[data-view="side"]').click();
  await page.locator('[data-background="transparent"]').click();
  const saved = page.waitForEvent('download'); await page.getByRole('button', { name: 'Save recipe' }).click();
  expect((await saved).suggestedFilename()).toBe('barbell-back-squat.json');
  await page.locator('#recipe-file').setInputFiles({ name: 'recipe.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ version: 1, exerciseId: 'incline-dumbbell-curl', duration: 6, range: .75, view: 'back', background: 'white', highlights: false, primaryMuscles: ['biceps'] })) });
  await expect(page.locator('#duration')).toHaveValue('6');
  await expect(page.locator('#highlights')).not.toBeChecked();
  await expect(page.locator('[data-view="back"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#recipe-file').setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{"version":2}') });
  await expect(page.locator('#toast')).toContainText('not supported');
  await expect(page.getByRole('heading', { name: 'Incline dumbbell curl' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Supine dumbbell triceps extension renders on its flat bench through the full loop', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Arms', exact: true }).click();
  await expect(page.locator('[data-exercise]')).toHaveCount(3);
  await page.locator('[data-exercise="supine-dumbbell-triceps-extension"]').click();
  await expect(page.getByRole('heading', { name: 'Supine dumbbell triceps extension' })).toBeVisible();
  await expect(page.locator('#equipment-label')).toHaveText('DUMBBELLS + FLAT BENCH');
  for (const view of ['three-quarter', 'front', 'side', 'back']) {
    await page.locator('[data-view="' + view + '"]').click();
    for (const phase of ['0', '250', '500', '750']) {
      await page.locator('#timeline').fill(phase);
      await page.waitForTimeout(120);
      await expect(page.locator('#toast')).not.toContainText('Animation paused');
    }
  }
  expect(errors).toEqual([]);
});

test('Real GIF and transparent PNG exports contain rendered frames', async ({ page }) => {
  await page.goto('/render.html');
  const result = await page.evaluate(async () => {
    // @ts-expect-error Browser-only Vite module import.
    const { exportGif, exportPng, exercises, defaultRecipe } = await import('/src/engine/index.ts');
    const exercise = exercises[0], recipe = { ...defaultRecipe(exercise), duration: 2, background: 'transparent' };
    const png = await exportPng(exercise, recipe, 256, .1);
    const bitmap = await createImageBitmap(png), canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d')!; ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, 256, 256).data; let orange = 0, opaque = 0;
    for (let i = 0; i < data.length; i += 4) { if (data[i + 3] > 0) opaque++; if (data[i] > 180 && data[i + 1] > 45 && data[i + 1] < 180 && data[i + 2] < 110) orange++; }
    const gif = await exportGif(exercise, recipe, { size: 256, fps: 20 });
    const supine = exercises.find((item:any) => item.id === 'supine-dumbbell-triceps-extension');
    if (!supine) throw new Error('Supine triceps extension is missing from the exercise catalog.');
    const supineRecipe = { ...defaultRecipe(supine), duration: 2, background: 'transparent' };
    const supinePng = await exportPng(supine, supineRecipe, 256, .5);
    const supineGif = await exportGif(supine, supineRecipe, { size: 256, fps: 20 });
    const supineBytes = new Uint8Array(await supineGif.arrayBuffer());
    const supineHeader = new TextDecoder('latin1').decode(supineBytes.slice(0, 6));
    const bytes = new Uint8Array(await gif.arrayBuffer());
    const encoded = new TextDecoder('latin1').decode(bytes);
    return { pngSize: png.size, orange, opaque, cornerAlpha: data[3], gifSize: gif.size, header: encoded.slice(0, 6), loop: encoded.includes('NETSCAPE2.0'), width: bytes[6] | bytes[7] << 8, height: bytes[8] | bytes[9] << 8, supinePngSize: supinePng.size, supineGifSize: supineGif.size, supineHeader };
  });
  expect(result.header).toBe('GIF89a'); expect(result.loop).toBe(true);
  expect(result.width).toBe(256); expect(result.height).toBe(256); expect(result.gifSize).toBeGreaterThan(10000);
  expect(result.pngSize).toBeGreaterThan(2000); expect(result.cornerAlpha).toBe(0);
  expect(result.opaque).toBeGreaterThan(3000); expect(result.orange).toBeGreaterThan(30);
  expect(result.supinePngSize).toBeGreaterThan(2000); expect(result.supineGifSize).toBeGreaterThan(10000); expect(result.supineHeader).toBe('GIF89a');
});

test('Export can be canceled and the preview remains usable', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name: 'Export animation' }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.locator('#toast')).toHaveText('Export canceled.');
  await expect(page.getByRole('button', { name: 'Export animation' })).toBeEnabled();
  await page.getByRole('button', { name: 'Pause animation', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Play animation', exact: true })).toBeVisible();
});

test('Mobile layout keeps controls accessible without page overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Incline dumbbell curl' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Export animation' }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Export animation' })).toBeInViewport();
});
