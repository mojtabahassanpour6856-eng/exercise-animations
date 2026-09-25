import manifest from './generated/atlas.json';
import character from '../character/generated/figure.json';
import url from './generated/atlas.bin?url';

export const highlightMetadata = manifest;
import { assertAtlasCompatibility, type MuscleAtlas } from './core';
export { composeHighlights, assertAtlasCompatibility } from './core';
export type { MuscleAtlas } from './core';
let pending: Promise<MuscleAtlas> | undefined;
export function loadMuscleAtlas(): Promise<MuscleAtlas> {
  return pending ??= (async()=> {
    assertAtlasCompatibility(manifest, character);
    const response=await fetch(url);
    if(!response.ok)throw new Error(`The muscle atlas could not load (${response.status}).`);
    const buffer=await response.arrayBuffer();
    if(buffer.byteLength!==manifest.bytes)throw new Error('The muscle atlas is incomplete.');
    const digest=await crypto.subtle.digest('SHA-256',buffer);
    const hash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    if(hash!==manifest.sha256)throw new Error('The muscle atlas failed its integrity check.');
    return {vertices:manifest.vertices,data:new Uint8Array(buffer)};
  })().catch(error=>{pending=undefined;throw error;});
}

