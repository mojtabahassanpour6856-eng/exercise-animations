/** Offline fitting against the actual skinned hand. Run with node --import tsx scripts/fit-grip.ts. */
import {readFileSync,writeFileSync} from 'node:fs';
import {Vector3,Quaternion} from 'three';
import metadata from '../src/character/generated/figure.json';
import {handBinding} from '../src/character/proportions';
const buffer=readFileSync(new URL('../src/character/generated/figure.bin',import.meta.url));
const layout=metadata.layout;
const positions=new Float32Array(buffer.buffer,buffer.byteOffset+layout.position.offset,layout.position.length);
const indices=new Uint16Array(buffer.buffer,buffer.byteOffset+layout.skinIndex.offset,layout.skinIndex.length);
const weights=new Float32Array(buffer.buffer,buffer.byteOffset+layout.skinWeight.offset,layout.skinWeight.length);
const bones=metadata.bones,v=(p:number[])=>new Vector3(...p),wrist=v(bones.find(b=>b.name==='rightHand')!.head),binding=handBinding.right;
const fingers=bones.filter(b=>'hand' in b&&b.hand==='rightHand');
const verts=[] as {p:Vector3;slots:{bone:number;weight:number}[];finger:number}[];
for(let i=0;i<positions.length/3;i++){
 const slots=[];let dominant=0;for(let k=0;k<4;k++){const bone=indices[i*4+k],weight=weights[i*4+k];if(weight>weights[i*4+dominant])dominant=k;if(weight)slots.push({bone,weight});}
 const name=bones[indices[i*4+dominant]].name;
 if(name==='rightHand'||name.endsWith('.L'))verts.push({p:new Vector3().fromArray(positions,i*3),slots,finger:name==='rightHand'?0:Number(name[6])});
}
const a=binding.across,f=binding.forward,n=binding.normal,axis=a.clone().negate();
function fit(radius:number){
 const offset=binding.offset.clone(),center=wrist.clone().add(offset);
 // Thumb opposition followed by IP flexion; four independent three-joint finger chains.
 let params=[.55,-.4,.3, .5,.3,  .20,1.1,1.1,  .20,1.1,1.1,  .20,1.1,1.1,  .20,1.1,1.1];
 const rotations=new Map<number,Quaternion>(),starts=new Map<number,Vector3>();
 function pose(p:number[]){
 rotations.clear();starts.clear();
 for(const info of fingers){
 const index=bones.indexOf(info),parent=info.parentFinger?bones.findIndex(b=>b.name===info.parentFinger):-1;
 const q=parent>=0?rotations.get(parent)!.clone():new Quaternion();
 const start=parent>=0?v(info.head).sub(v(bones[parent].head)).applyQuaternion(q).add(starts.get(parent)!):v(info.head);
 if(info.finger===1){
  if(info.segment===1)q.multiply(new Quaternion().setFromAxisAngle(a,p[0])).multiply(new Quaternion().setFromAxisAngle(f,p[1])).multiply(new Quaternion().setFromAxisAngle(n,p[2]));
  else q.multiply(new Quaternion().setFromAxisAngle(axis,p[info.segment+1]));
 }else {
  const first=5+(info.finger-2)*3;let angle=.25;for(let i=0;i<info.segment;i++)angle+=p[first+i];
  const target=f.clone().multiplyScalar(Math.cos(angle)).addScaledVector(n,Math.sin(angle));
  q.setFromUnitVectors(v(info.tail!).sub(v(info.head)).normalize(),target);
 }
 rotations.set(index,q);starts.set(index,start);
 }
 }
 function distance(p:Vector3){const d=p.clone().sub(center);d.addScaledVector(a,-d.dot(a));return d.length()-radius;}
 function evaluate(p:number[],details=false):any{
 pose(p);let loss=0,maxDepth=0;const gaps=Array(6).fill(Infinity),tips=Array(6).fill(Infinity);
 for(const vert of verts){const out=new Vector3();for(const slot of vert.slots){const q=rotations.get(slot.bone);out.addScaledVector(q?vert.p.clone().sub(v(bones[slot.bone].head)).applyQuaternion(q).add(starts.get(slot.bone)!):vert.p,slot.weight);}
 const d=distance(out);maxDepth=Math.max(maxDepth,-d);loss+=Math.max(0,.0003-d)**2*20;
 const along=out.clone().sub(center).dot(a);loss+=Math.max(0,Math.abs(along)-.065)**2*30;gaps[vert.finger]=Math.min(gaps[vert.finger],d);
 }
 for(const info of fingers){
  const index=bones.indexOf(info),q=rotations.get(index)!,start=starts.get(index)!,end=v(info.tail!).sub(v(info.head)).applyQuaternion(q).add(start);
  // Keep phalange centers outside the cylinder; avoid a joint folding through the shaft.
  for(const t of [.25,.5,.75,1])loss+=Math.max(0,.005-distance(start.clone().lerp(end,t)))**2*10;
  if(info.segment===3){tips[info.finger!]=distance(end);loss+=(distance(end)-.007)**2*4;}
 }
 for(let i=1;i<=5;i++)loss+=Math.max(0,gaps[i]-.001)**2*20;
 // Avoid extreme joint hyperextension while allowing a natural opposing thumb.
 for(let i=5;i<p.length;i++){loss+=Math.max(0,.04-p[i])**2*.1+Math.max(0,p[i]-1.65)**2*.1;}
 return details?{loss,maxDepth,gaps,tips}:loss;
 }
 let score=evaluate(params);
 for(const step of [.25,.12,.06,.03,.015,.0075,.003])for(let round=0;round<35;round++){
 let improved=false;for(let i=0;i<params.length;i++)for(const sign of [-1,1]){const trial=params.slice();trial[i]+=step*sign;const loss=evaluate(trial);if(loss<score){params=trial;score=loss;improved=true;}}
 if(!improved)break;
 }
 const result=evaluate(params,true);
 if(result.maxDepth>.002||result.gaps.some((gap:number,i:number)=>!Number.isFinite(gap)||gap>(i===0?.007:.003)))throw new Error(`Grip fit failed contact tolerances for radius ${radius}.`);
 console.log(radius,JSON.stringify({params,...result}));pose(params);
 return {radius,offset:offset.toArray(),fingers:Object.fromEntries(fingers.map(info=>[info.name.replace('.L',''),rotations.get(bones.indexOf(info))!.toArray()])),validation:result};
}
writeFileSync(new URL('../src/character/generated/grips.json',import.meta.url),JSON.stringify({version:1,description:'Cylinder contact poses fitted to the unchanged anatomical hand surface.',profiles:[fit(.018),fit(.017)]},null,2)+'\n');
