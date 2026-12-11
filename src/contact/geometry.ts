import * as THREE from 'three';
export type ContactRole='solid'|'handle'|'bar'|'seat-pad'|'back-pad'|'flat-pad'|'goblet-head';
export interface EquipmentCollider {
  id:string; role:ContactRole; owner:string; mesh:THREE.Mesh; upperBackSupport:boolean;
  inverse:THREE.Matrix4; bounds:THREE.Box3; scale:number;
  shape: {kind:'box';half:THREE.Vector3;rounding:number}|{kind:'cylinder';radius:number;halfHeight:number;segments:number}|{kind:'sphere';radius:number};
}
/** Colliders derive from the same geometry parameters as the visible equipment. */
export function equipmentColliders(roots:THREE.Object3D[]):EquipmentCollider[] {
  const result:EquipmentCollider[]=[];
  for(const root of roots) {
    if(!root.visible)continue;root.updateWorldMatrix(true,true);let number=0;
    root.traverseVisible(object=>{
      if(!(object instanceof THREE.Mesh)||!object.visible||object.userData.contactIgnore)return;
      if(!object.matrixWorld.elements.every(Number.isFinite))throw new Error('Equipment transforms must contain only finite coordinates.');
      const parameters=(object.geometry as THREE.BufferGeometry & {parameters?:any}).parameters;
      let shape:EquipmentCollider['shape'];
      if(object.geometry.type==='CylinderGeometry' && parameters.radiusTop===parameters.radiusBottom && parameters.thetaLength===Math.PI*2 && !parameters.openEnded)shape={kind:'cylinder',radius:parameters.radiusTop,halfHeight:parameters.height/2,segments:parameters.radialSegments};
      else if(['BoxGeometry','RoundedBoxGeometry'].includes(object.geometry.type))shape={kind:'box',half:new THREE.Vector3(parameters.width,parameters.height,parameters.depth).multiplyScalar(.5),rounding:parameters.radius??0};
      else if(object.geometry.type==='SphereGeometry')shape={kind:'sphere',radius:parameters.radius};
      else throw new Error(`No equipment collision shape for ${object.geometry.type}. Define its collision geometry before rendering.`);
      const axes=[new THREE.Vector3().setFromMatrixColumn(object.matrixWorld,0),new THREE.Vector3().setFromMatrixColumn(object.matrixWorld,1),new THREE.Vector3().setFromMatrixColumn(object.matrixWorld,2)];
      const scale=axes[0].length();
      if(!Number.isFinite(scale)||scale<1e-8||axes.some(axis=>Math.abs(axis.length()-scale)>1e-6)||Math.abs(axes[0].dot(axes[1]))+Math.abs(axes[0].dot(axes[2]))+Math.abs(axes[1].dot(axes[2]))>1e-6)throw new Error('Equipment collision shapes require a finite, uniform scale without shear. Bake other transforms into supported geometry first.');
      if(!object.geometry.boundingBox)object.geometry.computeBoundingBox();
      result.push({id:`${root.name}/${object.name||number++}`,scale,role:object.userData.contactRole??'solid',owner:root.name,upperBackSupport:object.userData.upperBackSupport===true,mesh:object,inverse:object.matrixWorld.clone().invert(),bounds:object.geometry.boundingBox!.clone().applyMatrix4(object.matrixWorld),shape});
    });
  }
  return result;
}
function localDistance(p:THREE.Vector3,shape:EquipmentCollider['shape']):number {
  if(shape.kind==='sphere')return p.length()-shape.radius;
  if(shape.kind==='cylinder') {
    const radial=Math.hypot(p.x,p.z)-shape.radius,axial=Math.abs(p.y)-shape.halfHeight;
    return Math.hypot(Math.max(radial,0),Math.max(axial,0))+Math.min(Math.max(radial,axial),0);
  }
  const radius=shape.rounding;
  const x=Math.abs(p.x)-shape.half.x+radius,y=Math.abs(p.y)-shape.half.y+radius,z=Math.abs(p.z)-shape.half.z+radius;
  return Math.hypot(Math.max(x,0),Math.max(y,0),Math.max(z,0))+Math.min(Math.max(x,y,z),0)-radius;
}
/** Negative inside; cylinders conservatively include the small gaps outside their facets. */
export function signedDistance(point:THREE.Vector3,collider:EquipmentCollider):number {
  return localDistance(point.clone().applyMatrix4(collider.inverse),collider.shape)*collider.scale;
}

/** Clip a body triangle against the solid, catching thin bars between body vertices. */
const clippingPlanes=new WeakMap<EquipmentCollider,{tolerance:number;x:number;y:number;z:number;segments:number;planes:number[][]}>();
export function triangleContact(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,collider:EquipmentCollider,tolerance=.002):{point:THREE.Vector3;depth:number}|undefined {
  const localTolerance=tolerance/collider.scale;
  let polygon=[a,b,c].map(p=>p.clone().applyMatrix4(collider.inverse));
  const shape=collider.shape;
  if(shape.kind==='sphere') {
    const p=new THREE.Triangle(...polygon as [THREE.Vector3,THREE.Vector3,THREE.Vector3]).closestPointToPoint(new THREE.Vector3(),new THREE.Vector3());
    const depth=shape.radius-p.length();return depth>localTolerance?{point:p.applyMatrix4(collider.mesh.matrixWorld),depth:depth*collider.scale}:undefined;
  }
  const x=shape.kind==='box'?shape.half.x:shape.radius,y=shape.kind==='box'?shape.half.y:shape.halfHeight,z=shape.kind==='box'?shape.half.z:0,segments=shape.kind==='box'?0:shape.segments;
  let cached=clippingPlanes.get(collider);
  if(!cached||cached.tolerance!==localTolerance||cached.x!==x||cached.y!==y||cached.z!==z||cached.segments!==segments){
    const planes:number[][]=[];
    if(shape.kind==='box')for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){const plane=[0,0,0,shape.half.getComponent(axis)-localTolerance];plane[axis]=sign;planes.push(plane);}
    else {
      planes.push([0,1,0,shape.halfHeight-localTolerance],[0,-1,0,shape.halfHeight-localTolerance]);
      for(let i=0;i<shape.segments;i++){const angle=(i+.5)*2*Math.PI/shape.segments;planes.push([Math.sin(angle),0,Math.cos(angle),shape.radius*Math.cos(Math.PI/shape.segments)-localTolerance]);}
    }
    cached={tolerance:localTolerance,x,y,z,segments,planes};clippingPlanes.set(collider,cached);
  }
  for(const [x,y,z,d] of cached.planes) {
    // Most small skin triangles lie wholly on one side of a clipping plane.
    // Preserve the polygon unchanged in that case, avoiding per-plane garbage.
    let minimum=Infinity,maximum=-Infinity;
    for(const p of polygon){const distance=p.x*x+p.y*y+p.z*z-d;minimum=Math.min(minimum,distance);maximum=Math.max(maximum,distance);}
    if(minimum>0)return;
    if(maximum<=0)continue;
    const next:THREE.Vector3[]=[];
    for(let i=0;i<polygon.length;i++) {
      const current=polygon[i],previous=polygon[(i+polygon.length-1)%polygon.length];
      const dc=current.x*x+current.y*y+current.z*z-d,dp=previous.x*x+previous.y*y+previous.z*z-d;
      if((dc<0)!==(dp<0))next.push(previous.clone().lerp(current,dp/(dp-dc)));
      if(dc<=0)next.push(current);
    }
    polygon=next;if(!polygon.length)return;
  }
  const center=polygon.reduce((sum,p)=>sum.add(p),new THREE.Vector3()).divideScalar(polygon.length);
  // Rounded box corners are narrower than the clipping box. Evaluate the actual surface.
  let point=center,depth=-localDistance(center,shape);
  for(const p of polygon){const candidate=-localDistance(p,shape);if(candidate>depth){point=p;depth=candidate;}}
  return depth>localTolerance?{point:point.clone().applyMatrix4(collider.mesh.matrixWorld),depth:depth*collider.scale}:undefined;
}
