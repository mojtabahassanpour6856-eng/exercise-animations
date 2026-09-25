import { ExerciseScene } from './scene';
import type { AnimationRecipe, Exercise } from './types';

export interface ExportOptions { size: number; fps: number; signal?: AbortSignal; onProgress?: (progress: number) => void }

export async function exportGif(exercise: Exercise, recipe: AnimationRecipe, options: ExportOptions, preview?: ExerciseScene): Promise<Blob> {
  if (![256, 512, 768, 1024].includes(options.size)) throw new Error('Unsupported export size.');
  if (![20, 25, 50].includes(options.fps)) throw new Error('Use 20, 25, or 50 fps for exact GIF timing.');
  const container = document.createElement('div');
  container.style.cssText = `position:fixed;left:-10000px;top:0;width:${options.size}px;height:${options.size}px;`;
  document.body.append(container);
  let scene: ExerciseScene | undefined;
  const worker = new Worker(new URL('./gif.worker.ts', import.meta.url), { type: 'module' });
  const abort = () => new DOMException('Export canceled', 'AbortError');
  const exchange = (message: object, transfer: Transferable[] = []) => new Promise<any>((resolve, reject) => {
    if (options.signal?.aborted) { reject(abort()); return; }
    let timer: ReturnType<typeof setTimeout>;
    const cleanup = () => { clearTimeout(timer); options.signal?.removeEventListener('abort', onAbort); worker.onmessage = null; worker.onerror = null; };
    const onAbort = () => { cleanup(); reject(abort()); };
    options.signal?.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => { cleanup(); reject(new Error('The encoder timed out. Try a smaller export size.')); }, 60000);
    worker.onmessage = ({ data }) => { cleanup(); data.type === 'error' ? reject(new Error(data.message)) : resolve(data); };
    worker.onerror = event => { cleanup(); reject(new Error(event.message || 'The GIF encoder could not start.')); };
    worker.postMessage(message, transfer);
  });
  try {
    scene = new ExerciseScene(container, exercise, recipe, false);
    await scene.ready;
    scene.renderer.setPixelRatio(1); scene.resize();
    if (preview) scene.copyCameraFrom(preview);
    const canvas = document.createElement('canvas'); canvas.width = options.size; canvas.height = options.size;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Canvas is unavailable in this browser.');
    await exchange({ type: 'start' });
    const frames = Math.round(recipe.duration * options.fps);
    for (let frame = 0; frame < frames; frame++) {
      if (options.signal?.aborted) throw abort();
      scene.render(frame / frames);
      context.clearRect(0, 0, options.size, options.size); context.drawImage(scene.renderer.domElement, 0, 0);
      const pixels = context.getImageData(0, 0, options.size, options.size).data.buffer;
      await exchange({ type: 'frame', pixels, width: options.size, height: options.size, delay: 1000 / options.fps }, [pixels]);
      options.onProgress?.((frame + 1) / frames);
    }
    const result = await exchange({ type: 'finish' });
    return new Blob([result.bytes], { type: 'image/gif' });
  } finally { worker.terminate(); scene?.dispose(); container.remove(); }
}

export async function exportPng(exercise: Exercise, recipe: AnimationRecipe, size: number, phase: number, preview?: ExerciseScene): Promise<Blob> {
  const container = document.createElement('div');
  container.style.cssText = `position:fixed;left:-10000px;top:0;width:${size}px;height:${size}px;`;
  document.body.append(container);
  let scene: ExerciseScene | undefined;
  try {
    scene = new ExerciseScene(container, exercise, recipe, false);
    await scene.ready;
    scene.renderer.setPixelRatio(1); scene.resize(); if (preview) scene.copyCameraFrom(preview); scene.render(phase);
    const canvas = scene.renderer.domElement;
    return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create PNG.')), 'image/png'));
  } finally { scene?.dispose(); container.remove(); }
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob); const link = document.createElement('a');
  link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
