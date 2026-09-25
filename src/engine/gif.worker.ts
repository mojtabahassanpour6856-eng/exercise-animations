import { GIFEncoder, quantize, applyPalette } from 'gifenc';

let encoder = GIFEncoder();
self.onmessage = (event: MessageEvent) => {
  try {
    const message = event.data;
    if (message.type === 'start') { encoder = GIFEncoder(); self.postMessage({ type: 'ready' }); }
    if (message.type === 'frame') {
      const rgba = new Uint8Array(message.pixels);
      const palette = quantize(rgba, 256, { format: 'rgba4444', oneBitAlpha: true });
      const transparentIndex = palette.findIndex(color => color[3] === 0);
      const index = applyPalette(rgba, palette, 'rgba4444');
      encoder.writeFrame(index, message.width, message.height, {
        palette, delay: message.delay, repeat: 0, dispose: 2,
        transparent: transparentIndex !== -1,
        transparentIndex: Math.max(0, transparentIndex),
      });
      self.postMessage({ type: 'ready' });
    }
    if (message.type === 'finish') { encoder.finish(); const bytes = encoder.bytes(); self.postMessage({ type: 'done', bytes }); }
  } catch (error) { self.postMessage({ type: 'error', message: error instanceof Error ? error.message : 'GIF encoding failed.' }); }
};
