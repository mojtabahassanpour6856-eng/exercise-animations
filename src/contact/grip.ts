import { SkinnedMesh, Vector3, type Object3D } from 'three';
import { equipmentColliders, signedDistance } from './geometry';
import { prepareSkinning } from './skinning';

export interface GripContact {
  hand: 'left' | 'right';
  equipment: string;
  /** Minimum surface distance for the palm, thumb, index, middle, ring and little finger. */
  gaps: number[];
  valid: boolean;
}
const cache=new WeakMap<SkinnedMesh,{index:number;side:'left'|'right';region:number}[]>();
/** Check the posed skin against the finite handle, including separation as well as penetration. */
export function auditGrips(body:SkinnedMesh,equipment:Object3D[]):GripContact[] {
  let vertices=cache.get(body);
  if(!vertices){
    vertices=[];
    const indices=body.geometry.getAttribute('skinIndex'),weights=body.geometry.getAttribute('skinWeight');
    for(let index=0;index<indices.count;index++){
      let slot=0;for(let k=1;k<4;k++)if(weights.getComponent(index,k)>weights.getComponent(index,slot))slot=k;
      const name=body.skeleton.bones[indices.getComponent(index,slot)].name;
      if(!/Hand|finger/.test(name))continue;
      vertices.push({index,side:name.startsWith('left')||name.endsWith('.R')?'left':'right',region:name.includes('Hand')?0:Number(name[6])});
    }
    cache.set(body,vertices);
  }
  const handles=equipmentColliders(equipment).filter(c=>c.role==='handle'||c.role==='bar');
  const skinVertex=prepareSkinning(body),p=new Vector3(),result:GripContact[]=[];
  for(const handle of handles)for(const side of ['left','right'] as const){
    if(handle.owner==='left-dumbbell'&&side==='right'||handle.owner==='right-dumbbell'&&side==='left')continue;
    const gaps=Array<number>(6).fill(Infinity);
    for(const vertex of vertices){
      if(vertex.side!==side)continue;
      skinVertex(vertex.index,p);
      gaps[vertex.region]=Math.min(gaps[vertex.region],signedDistance(p,handle));
    }
    result.push({hand:side,equipment:handle.id,gaps,valid:gaps.every((gap,i)=>Number.isFinite(gap)&&gap>=-.002&&gap<=(i===0?.007:.003))});
  }
  return result;
}
export class GripContactError extends Error {
  constructor(readonly grips:GripContact[]){super('The hands must close around the handles. Adjust the wrist alignment or grip pose.');this.name='GripContactError';}
}
