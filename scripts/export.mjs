#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';

const { values } = parseArgs({ options: {
  exercise: { type: 'string' }, all: { type: 'boolean' }, recipe: { type: 'string' },
  size: { type: 'string', default: '512' }, fps: { type: 'string', default: '50' },
  format: { type: 'string', default: 'gif' }, out: { type: 'string', default: 'exports' },
  view: { type: 'string' }, background: { type: 'string' }, help: { type: 'boolean' },
} });
if (values.help) {
  console.log('Usage: npm run export -- [--exercise ID | --all | --recipe FILE] [--size 512|768|1024] [--fps 20|25|50] [--format gif|png] [--view three-quarter|front|side|back] [--background studio|white|transparent] [--out DIRECTORY]');
  process.exit(0);
}
if ([values.exercise, values.all, values.recipe].filter(Boolean).length > 1) throw new Error('Choose one of --exercise, --all, or --recipe.');
const size = Number(values.size), fps = Number(values.fps);
if (![256, 512, 768, 1024].includes(size)) throw new Error('Unsupported size.');
if (![20, 25, 50].includes(fps)) throw new Error('FPS must be 20, 25, or 50.');
if (!['gif', 'png'].includes(values.format)) throw new Error('Format must be gif or png.');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.resolve(values.out); await mkdir(output, { recursive: true });
const recipeInput = values.recipe ? JSON.parse(await readFile(values.recipe, 'utf8')) : undefined;
const server = await createServer({ root, server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' });
let browser;
try {
  await server.listen();
  const address = server.httpServer.address();
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome', headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${address.port}/render.html`);
  const jobs = await page.evaluate(async ({ values, recipeInput }) => {
    const { exercises, getExercise, defaultRecipe, parseRecipe } = await import('/src/engine/index.ts');
    let recipes = values.all ? exercises.map(defaultRecipe) : [recipeInput ? parseRecipe(recipeInput) : defaultRecipe(getExercise(values.exercise || 'incline-dumbbell-curl'))];
    return recipes.map(recipe => parseRecipe({ ...recipe, ...(values.view ? { view: values.view } : {}), ...(values.background ? { background: values.background } : {}) }));
  }, { values, recipeInput });
  for (const recipe of jobs) {
    console.log(`Rendering ${recipe.exerciseId} (${size}px, ${values.format})…`);
    const base64 = await page.evaluate(async ({ recipe, size, fps, format }) => {
      const { getExercise, exportGif, exportPng } = await import('/src/engine/index.ts');
      const exercise = getExercise(recipe.exerciseId);
      const blob = format === 'gif' ? await exportGif(exercise, recipe, { size, fps }) : await exportPng(exercise, recipe, size, .15);
      return await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]); reader.onerror = reject; reader.readAsDataURL(blob); });
    }, { recipe, size, fps, format: values.format });
    const filename = `${recipe.exerciseId}-${size}.${values.format}`;
    await writeFile(path.join(output, filename), Buffer.from(base64, 'base64'));
    await writeFile(path.join(output, `${recipe.exerciseId}.json`), JSON.stringify(recipe, null, 2) + '\n');
    console.log(`Saved ${path.join(output, filename)}`);
  }
} finally { await browser?.close(); await server.close(); }
