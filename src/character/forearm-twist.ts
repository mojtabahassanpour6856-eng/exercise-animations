import { Bone, BufferGeometry, Group, Quaternion, Vector3 } from 'three';
import { rest } from './proportions';
import type { LimbPose } from '../engine/types';

interface TwistChain { indices:number[]; bones:Bone[]; start:Vector3; end:Vector3 }
/** Add render-only twist controls; the source surface and muscle atlas stay intact. */
export function createForearmTwist(geometry:BufferGeometry,bones:Bone[],group:Group) {
  const chains=new Map<number,TwistChain>();
  for(const side of ['left','right'] as const){
    const arm=side==='left'?rest.leftArm:rest.rightArm,index=bones.findIndex(b=>b.name===side+'Forearm');
    const chain:TwistChain={indices:[index],bones:[bones[index]],start:arm[1],end:arm[2]};
    for(let step=1;step<=4;step++){
      const bone=new Bone();bone.name=side+'ForearmTwist'+step;bone.position.copy(arm[1]).lerp(arm[2],step/4);
      chain.indices.push(bones.length);chain.bones.push(bone);bones.push(bone);group.add(bone);
    }
    chains.set(index,chain);
  }
  const indices=geometry.getAttribute('skinIndex'),weights=geometry.getAttribute('skinWeight'),positions=geometry.getAttribute('position');
  const point=new Vector3();
  for(let vertex=0;vertex<positions.count;vertex++){
    const influences=new Map<number,number>();
    const add=(index:number,weight:number)=>{if(weight>0)influences.set(index,(influences.get(index)??0)+weight);};
    for(let slot=0;slot<4;slot++){
      const index=indices.getComponent(vertex,slot),weight=weights.getComponent(vertex,slot),chain=chains.get(index);
      if(!chain||weight===0){add(index,weight);continue;}
      const axis=chain.end.clone().sub(chain.start);
      const t=Math.max(0,Math.min(1,point.fromBufferAttribute(positions,vertex).sub(chain.start).dot(axis)/axis.lengthSq()))*4;
      const lower=Math.floor(t),upper=Math.min(4,lower+1);
      add(chain.indices[lower],weight*(1-(t-lower)));add(chain.indices[upper],weight*(t-lower));
    }
    const sorted=[...influences].sort((a,b)=>b[1]-a[1]).slice(0,4),total=sorted.reduce((sum,p)=>sum+p[1],0);
    for(let slot=0;slot<4;slot++){indices.setComponent(vertex,slot,sorted[slot]?.[0]??0);weights.setComponent(vertex,slot,(sorted[slot]?.[1]??0)/total);}
  }
  indices.needsUpdate=true;weights.needsUpdate=true;
  return (side:'left'|'right',limb:LimbPose,swing:Quaternion)=>{
    const chain=[...chains.values()].find(c=>c.bones[0].name===side+'Forearm')!;
    const axis=limb.end.clone().sub(limb.joint).normalize(),twist=limb.forearmTwist??0;
    for(let step=1;step<=4;step++){
      const t=step/4,amount=t*t*(3-2*t),bone=chain.bones[step];
      bone.position.copy(limb.joint).lerp(limb.end,t);
      bone.quaternion.copy(swing).premultiply(new Quaternion().setFromAxisAngle(axis,twist*amount));
    }
  };
}
