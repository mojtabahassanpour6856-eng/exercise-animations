import * as THREE from 'three';
import {equipmentColliders,signedDistance,triangleContact,type EquipmentCollider} from './geometry';
import { createSurfaceIndex } from './spatial-index';
import { prepareSkinning } from './skinning';
export interface BodyContact {equipment:string;bodyRegion:string;penetration:number;vertex:number;point:number[];allowed:boolean;source:'vertex'|'triangle'}
function gripContact(c:EquipmentCollider,bone:string):boolean {
  if(!/Hand|finger/.test(bone))return false;
  if(c.role==='bar')return true;
  return c.role==='handle' && (c.owner!=='left-dumbbell'||bone.startsWith('left')||bone.endsWith('.R')) && (c.owner!=='right-dumbbell'||bone.startsWith('right')||bone.endsWith('.L'));
}
export function intentionalContact(c:EquipmentCollider,bone:string,rest:THREE.Vector3,depth:number):boolean {
  const hand=/Hand|finger/.test(bone);
  if(gripContact(c,bone))return depth<=.002;
  if(c.role==='goblet-head' && hand && depth<=.003)return true;
  if(c.role==='bar' && c.upperBackSupport && /torso|UpperArm/.test(bone) && rest.y>1.40 && rest.z<.025 && depth<=.008)return true;
  if(c.role==='back-pad' && (bone==='torso'||bone==='pelvis') && rest.z<0 && depth<=.020)return true;
  if(c.role==='flat-pad' && (bone==='torso'||bone==='pelvis'||bone==='head') && rest.z<0 && depth<=.025)return true;
  if(c.role==='flat-pad' && /Thigh/.test(bone) && rest.y>.78 && depth<=.025)return true;
  if(c.role==='seat-pad' && /pelvis|Thigh/.test(bone) && rest.y<1.06 && rest.z<.04 && depth<=.025)return true;
  return false;
}
const cache=new WeakMap<THREE.BufferGeometry,{regions:string[];world:Float64Array;surface:ReturnType<typeof createSurfaceIndex>}>();
/** Checks the deformed body surface. Intentional contacts are explicit and depth-limited. */
export function auditBodyEquipment(body:THREE.SkinnedMesh,roots:THREE.Object3D[],tolerance=.002):BodyContact[] {
  if(!Number.isFinite(tolerance)||tolerance<0)throw new RangeError('Contact tolerance must be a nonnegative distance in meters.');
  const colliders=equipmentColliders(roots),geometry=body.geometry,positions=geometry.getAttribute('position');
  let cached=cache.get(geometry);
  if(!cached) {
    const indices=geometry.getAttribute('skinIndex'),weights=geometry.getAttribute('skinWeight'),regions:string[]=[];
    for(let i=0;i<positions.count;i++){let dominant=0;for(let slot=1;slot<4;slot++)if(weights.getComponent(i,slot)>weights.getComponent(i,dominant))dominant=slot;regions.push(body.skeleton.bones[indices.getComponent(i,dominant)].name);}
    cached={regions,world:new Float64Array(positions.count*3),surface:createSurfaceIndex(geometry)};cache.set(geometry,cached);
  }
  const {world,regions,surface}=cached,p=new THREE.Vector3(),rest=new THREE.Vector3(),worst=new Map<string,BodyContact>();
  const touched=new Set<string>();
  const record=(collider:EquipmentCollider,i:number,point:THREE.Vector3,depth:number,source:BodyContact['source'],restPoint=rest)=> {
    touched.add(collider.id);
    const bone=regions[i],allowed=intentionalContact(collider,bone,restPoint,depth),key=collider.id+':'+bone+':'+allowed;
    if(depth>(worst.get(key)?.penetration??0))worst.set(key,{equipment:collider.id,bodyRegion:bone,penetration:depth,vertex:i,point:point.toArray(),allowed,source});
  };
  const skinVertex=prepareSkinning(body);
  for(let i=0;i<positions.count;i++) {
    skinVertex(i,p);
    if(!Number.isFinite(p.x+p.y+p.z))throw new Error('Cannot check equipment against a nonfinite body pose.');
    p.toArray(world,i*3);
  }
  surface.refit(world);
  const candidates=new Map(colliders.map(c=>[c,surface.query(c.bounds)]));
  for(const collider of colliders)for(const bucket of candidates.get(collider)!){
    for(const i of bucket.vertices){
      p.fromArray(world,i*3);if(!collider.bounds.containsPoint(p))continue;
      const depth=-signedDistance(p,collider);
      if(depth>tolerance){rest.fromBufferAttribute(positions,i);record(collider,i,p,depth,'vertex');}
    }
  }
  {
    const indices=geometry.getIndex()!.array,a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
    for(const collider of colliders) {
      const {min,max}=collider.bounds;
      for(const bucket of candidates.get(collider)!){
      for(const face of bucket.faces) {
        const ia=indices[face],ib=indices[face+1],ic=indices[face+2],ai=ia*3,bi=ib*3,ci=ic*3;
        if(Math.min(world[ai],world[bi],world[ci])>max.x || Math.max(world[ai],world[bi],world[ci])<min.x || Math.min(world[ai+1],world[bi+1],world[ci+1])>max.y || Math.max(world[ai+1],world[bi+1],world[ci+1])<min.y || Math.min(world[ai+2],world[bi+2],world[ci+2])>max.z || Math.max(world[ai+2],world[bi+2],world[ci+2])<min.z)continue;
        a.fromArray(world,ai);b.fromArray(world,bi);c.fromArray(world,ci);
        // Vertices already represent fully contained faces. The remaining cases need clipping.
        if([a,b,c].every(point=>signedDistance(point,collider)<-tolerance))continue;
        const hit=triangleContact(a,b,c,collider,tolerance);
        if(hit){rest.fromBufferAttribute(positions,ia).add(new THREE.Vector3().fromBufferAttribute(positions,ib)).add(new THREE.Vector3().fromBufferAttribute(positions,ic)).divideScalar(3);record(collider,ia,hit.point,hit.depth,'triangle');}
      }
      }
    }
  }
  // Surface intersections alone miss an object entirely enclosed inside the body.
  // Three oblique rays avoid symmetry-aligned tangencies (e.g. across both thumbs).
  // Majority parity also tolerates a ray grazing a vertex or a coincident skin seam.
  const faces=geometry.getIndex()!.array;
  const directions=[new THREE.Vector3(1,.371,.173).normalize(),new THREE.Vector3(.217,1,.419).normalize(),new THREE.Vector3(.313,.137,1).normalize()];
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),intersection=new THREE.Vector3(),barycentric=new THREE.Vector3();
  for(const collider of colliders){
    if(touched.has(collider.id))continue;
    const center=new THREE.Vector3().setFromMatrixPosition(collider.mesh.matrixWorld);
    let insideVotes=0,nearest:{distance:number;vertex:number;rest:THREE.Vector3}|undefined;
    for(const direction of directions){
      const ray=new THREE.Ray(center,direction),hits:{distance:number;vertex:number;rest:THREE.Vector3}[]=[];
      for(const bucket of surface.query(ray)){
        for(const face of bucket.faces){
          const ia=faces[face],ib=faces[face+1],ic=faces[face+2];
          a.fromArray(world,ia*3);b.fromArray(world,ib*3);c.fromArray(world,ic*3);
          if(!ray.intersectTriangle(a,b,c,false,intersection))continue;
          const distance=intersection.distanceTo(center);if(distance<1e-7)continue;
          THREE.Triangle.getBarycoord(intersection,a,b,c,barycentric);
          const restPoint=new THREE.Vector3().fromBufferAttribute(positions,ia).multiplyScalar(barycentric.x).addScaledVector(new THREE.Vector3().fromBufferAttribute(positions,ib),barycentric.y).addScaledVector(new THREE.Vector3().fromBufferAttribute(positions,ic),barycentric.z);
          hits.push({distance,vertex:ia,rest:restPoint});
        }
      }
      hits.sort((a,b)=>a.distance-b.distance);
      const crossings=hits.filter((hit,i)=>i===0||Math.abs(hit.distance-hits[i-1].distance)>1e-6);
      if(crossings.length%2===1){insideVotes++;if(!nearest||crossings[0].distance<nearest.distance)nearest=crossings[0];}
    }
    if(insideVotes>=2 && nearest)record(collider,nearest.vertex,center,Math.max(tolerance+.0001,-signedDistance(center,collider)),'triangle',nearest.rest);
  }
  return [...worst.values()];
}
export class EquipmentIntersectionError extends Error {
  constructor(readonly contacts:BodyContact[],readonly exerciseId:string,readonly phase:number) {
    const hit=contacts[0];super(`Equipment contact blocked: ${hit.equipment} intersects ${hit.bodyRegion} by ${(hit.penetration*1000).toFixed(1)} mm. Adjust the motion or equipment placement.`);this.name='EquipmentIntersectionError';
  }
}
