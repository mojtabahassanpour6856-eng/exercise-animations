import { Matrix4, SkinnedMesh, Vector3 } from 'three';

const cache=new WeakMap<SkinnedMesh,Matrix4[]>();
/** Match Three's CPU skinning, but multiply bone/inverse-bind matrices once per
 * pose instead of once for every vertex influence. Never cache a previous pose.
 */
export function prepareSkinning(body:SkinnedMesh) {
  body.updateWorldMatrix(true,false);
  for(const bone of body.skeleton.bones)bone.updateWorldMatrix(true,false);
  body.skeleton.update();
  let transforms=cache.get(body);
  if(!transforms||transforms.length!==body.skeleton.bones.length){transforms=body.skeleton.bones.map(()=>new Matrix4());cache.set(body,transforms);}
  for(let i=0;i<transforms.length;i++)transforms[i].multiplyMatrices(body.skeleton.bones[i].matrixWorld,body.skeleton.boneInverses[i]);
  const positions=body.geometry.getAttribute('position'),indices=body.geometry.getAttribute('skinIndex'),weights=body.geometry.getAttribute('skinWeight');
  const base=new Vector3();
  return (index:number,target:Vector3)=>{
    base.fromBufferAttribute(positions,index).applyMatrix4(body.bindMatrix);
    const x=base.x,y=base.y,z=base.z;let tx=0,ty=0,tz=0;
    for(let slot=0;slot<4;slot++){
      const weight=weights.getComponent(index,slot);if(weight===0)continue;
      const e=transforms[indices.getComponent(index,slot)].elements;
      const w=weight/(e[3]*x+e[7]*y+e[11]*z+e[15]);
      tx+=(e[0]*x+e[4]*y+e[8]*z+e[12])*w;
      ty+=(e[1]*x+e[5]*y+e[9]*z+e[13])*w;
      tz+=(e[2]*x+e[6]*y+e[10]*z+e[14])*w;
    }
    return target.set(tx,ty,tz).applyMatrix4(body.bindMatrixInverse).applyMatrix4(body.matrixWorld);
  };
}
