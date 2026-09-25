import { muscleGroups, normalizeMuscles, type Muscle } from './groups';

export interface MuscleAtlas { readonly vertices: number; readonly data: Uint8Array }
export function assertAtlasCompatibility(atlas: { vertices: number; characterSha256: string; groups: string[]; bytes: number }, base: { vertices: number; sha256: string }) {
  if (atlas.characterSha256!==base.sha256 || atlas.vertices!==base.vertices || atlas.groups.join()!==muscleGroups.join() || atlas.bytes!==base.vertices*muscleGroups.length) {
    throw new Error('The muscle atlas does not match the base figure. Run npm run highlights:build.');
  }
}
/** A union, not additive color: order and duplicates never change the result. */
export function composeHighlights(atlas: MuscleAtlas, names: readonly Muscle[], enabled=true): Float32Array {
  const selected=normalizeMuscles(names);
  if(typeof enabled!=='boolean')throw new TypeError('Highlight visibility must be a boolean.');
  if(atlas.data.length!==atlas.vertices*muscleGroups.length)throw new Error('Invalid muscle atlas length.');
  const result=new Float32Array(atlas.vertices);
  if(enabled)for(const id of selected) {
    const group=muscleGroups.indexOf(id);
    for(let i=0;i<result.length;i++)result[i]=Math.max(result[i],atlas.data[i*muscleGroups.length+group]/255);
  }
  return result;
}
