/** Offline anatomical mask authoring. No rendering, exercise, or network dependencies. */
import * as THREE from 'three';
import profile from '../../assets/muscle-regions.json';
import { muscleGroups, type Muscle } from './groups';

interface Definition {
  kind: 'limb' | 'shoulder' | 'surface'; bones: string[];
  chain?: 'Arm' | 'Leg'; segment?: number; side?: 'front' | 'back';
  span?: number[]; edge?: number; angle?: number; radius?: number[]; offset?: number[];
  depth?: number; polygon?: number[][]; ellipse?: number[];
}
export interface CharacterIdentity {
  sha256: string; version: string; vertices: number;
  bones: { name: string }[];
  rest: { leftArm: number[][]; rightArm: number[][]; leftLeg: number[][]; rightLeg: number[][] };
}
export const muscleProfile = profile;
const definitions = profile.regions as Record<Muscle, Definition>;
const gate = (value: number, edge: number, softness: number) => THREE.MathUtils.smoothstep(value, edge-softness, edge+softness);

function polygonMask(x: number, y: number, points: number[][]): number {
  let inside = false, distance = Infinity;
  for (let i=0,j=points.length-1;i<points.length;j=i++) {
    const [ax,ay]=points[j], [bx,by]=points[i], dx=bx-ax,dy=by-ay;
    if ((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
    const t=THREE.MathUtils.clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy),0,1);
    distance=Math.min(distance,Math.hypot(x-ax-t*dx,y-ay-t*dy));
  }
  return gate(inside ? distance : -distance,0,profile.edgeMeters);
}

export function bakeMuscleAtlas(geometry: THREE.BufferGeometry, character: CharacterIdentity): Uint8Array {
  if (Object.keys(definitions).join() !== muscleGroups.join()) throw new Error('Muscle profile IDs/order do not match the public catalog.');
  const positions=geometry.getAttribute('position'), indices=geometry.getAttribute('skinIndex'), weights=geometry.getAttribute('skinWeight');
  if (positions.count !== character.vertices) throw new Error('Character vertex count mismatch.');
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  const normals=geometry.getAttribute('normal'), result=new Uint8Array(positions.count*muscleGroups.length);
  const p=new THREE.Vector3(), normal=new THREE.Vector3();
  const chains=Object.fromEntries((['leftArm','rightArm','leftLeg','rightLeg'] as const).map(key=>[key,character.rest[key].map(point=>new THREE.Vector3(...point))]));
  for (let i=0;i<positions.count;i++) {
    p.fromBufferAttribute(positions,i); normal.fromBufferAttribute(normals,i);
    const influence=(allowed: string[])=> {
      let total=0;
      for(let slot=0;slot<4;slot++) {
        const name=character.bones[indices.getComponent(i,slot)].name;
        if (allowed.some(part=>name===part || name===`left${part}` || name===`right${part}`)) total+=weights.getComponent(i,slot);
      }
      return gate(total,.48,.25);
    };
    for (const [m,id] of muscleGroups.entries()) {
      const definition=definitions[id]; let amount=0;
      if (definition.kind==='limb') {
        for (const side of ['left','right']) {
          // Side identity prevents a limb mask reaching another part across a narrow gap.
          if ((side==='left' && p.x>0) || (side==='right' && p.x<0)) continue;
          const chain=chains[side+definition.chain!], start=chain[definition.segment!], end=chain[definition.segment!+1];
          const delta=end.clone().sub(start), t=p.clone().sub(start).dot(delta)/delta.lengthSq();
          const radial=p.clone().sub(start).addScaledVector(delta,-t);
          const direction=definition.side==='front'?1:-1;
          const [lo,hi]=definition.span!;
          amount=gate(t,lo,definition.edge!)*(1-gate(t,hi,definition.edge!)) * gate(direction*radial.z/Math.max(radial.length(),1e-9),definition.angle!, .13);
        }
      } else if (definition.kind==='shoulder') {
        const side=p.x<0?'left':'right', sign=p.x<0?-1:1, shoulder=chains[side+'Arm'][0];
        const [rx,ry,rz]=definition.radius!, [ox,oy,oz]=definition.offset!;
        const d=Math.hypot((p.x-shoulder.x-sign*ox)/rx,(p.y-shoulder.y-oy)/ry,(p.z-shoulder.z-oz)/rz);
        amount=(1-gate(d,.91,.10))*gate(Math.abs(p.x),Math.abs(shoulder.x)-.027,.014);
      } else {
        const direction=definition.side==='front'?1:-1;
        if (definition.polygon) amount=polygonMask(Math.abs(p.x),p.y,definition.polygon);
        else {
          const [x,y,rx,ry]=definition.ellipse!;
          amount=1-gate(Math.hypot((Math.abs(p.x)-x)/rx,(p.y-y)/ry),.9,.1);
        }
        // Both position and surface facing are required: no color shining through a torso.
        amount*=gate(direction*p.z,definition.depth!, .012)*gate(direction*normal.z,.06,.20);
      }
      // Keep the head and ankle/foot transition neutral, including faint edge pixels.
      amount*=influence(definition.bones)*gate(p.y,.16,.01)*(1-gate(p.y,1.58,.01));
      if (!Number.isFinite(amount)) throw new Error(`Nonfinite ${id} mask at vertex ${i}.`);
      result[i*muscleGroups.length+m]=Math.round(255*THREE.MathUtils.clamp(amount,0,1));
    }
    // Shoulder caps own their surface; glutes end before posterior thigh highlights.
    const at=(id:Muscle)=>i*muscleGroups.length+muscleGroups.indexOf(id);
    for (const id of ['biceps','triceps'] as const) result[at(id)]=Math.round(result[at(id)]*(1-result[at('deltoids')]/255));
    result[at('hamstrings')]=Math.round(result[at('hamstrings')]*(1-result[at('glutes')]/255));
    result[at('lats')]=Math.round(result[at('lats')]*(1-result[at('back')]/255));
  }
  return result;
}

export function atlasStatistics(data: Uint8Array, geometry: THREE.BufferGeometry) {
  const positions=geometry.getAttribute('position'), index=geometry.getIndex()!;
  const areas=new Float64Array(positions.count), a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  for(let i=0;i<index.count;i+=3) {
    const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)];
    a.fromBufferAttribute(positions,ids[0]);b.fromBufferAttribute(positions,ids[1]);c.fromBufferAttribute(positions,ids[2]);
    const area=b.sub(a).cross(c.sub(a)).length()/6;
    for(const id of ids) areas[id]+=area;
  }
  const totalArea=areas.reduce((a,b)=>a+b,0);
  return Object.fromEntries(muscleGroups.map((id,m)=> {
    let area=0, left=0, right=0, center=0, vertices=0;
    for(let i=0;i<positions.count;i++) { const value=data[i*muscleGroups.length+m]/255; area+=areas[i]*value;
      if(value>=.5){vertices++;if(positions.getX(i)<-.001)left++;else if(positions.getX(i)>.001)right++;else center++;}
    }
    return [id,{vertices,left,right,center,areaM2:Number(area.toFixed(5)),surfacePercent:Number((100*area/totalArea).toFixed(2))}];
  }));
}
