import * as THREE from 'three';
import { samplePose } from '../engine/motion';
import type { AnimationRecipe, Exercise } from '../engine/types';
import type { Dynamics } from './dynamics';
import { equipmentMassPoints } from './load';

/** Optional inspection graphics; never included in exported artwork or collisions. */
export class PhysicsOverlay {
  readonly group = new THREE.Group();
  private paths = new THREE.Group();
  private pressure = new THREE.Mesh(new THREE.SphereGeometry(.014,12,8),new THREE.MeshBasicMaterial({color:'#41834e'}));
  private center = new THREE.Mesh(new THREE.SphereGeometry(.018,12,8),new THREE.MeshBasicMaterial({color:'#327cba'}));
  private support = new THREE.LineLoop(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#41834e'}));
  private arrows = [0,1].map(()=>new THREE.ArrowHelper(new THREE.Vector3(0,1,0),new THREE.Vector3(),.2,0x327cba,.045,.025));
  constructor() { this.group.name='Physics inspection';this.group.visible=false;this.group.add(this.paths,this.pressure,this.center,this.support,...this.arrows);this.group.traverse(o=>{if(o instanceof THREE.Mesh||o instanceof THREE.Line){o.renderOrder=10;const materials=Array.isArray(o.material)?o.material:[o.material];materials.forEach(m=>m.depthTest=false);}}); }
  configure(exercise:Exercise,recipe:AnimationRecipe) {
    this.clearPaths();
    const tracks:THREE.Vector3[][]=[];
    for(let i=0;i<=120;i++){
      const pose=samplePose(exercise,i/120,recipe.range,{duration:recipe.duration,profile:recipe.timing,loadKg:recipe.loadKg});
      equipmentMassPoints(exercise,pose,{loadKg:recipe.loadKg}).forEach((p,index)=>(tracks[index]??=[]).push(p.position));
    }
    for(const points of tracks)this.paths.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#327cba',transparent:true,opacity:.65,depthTest:false})));
  }
  update(dynamics:Dynamics) {
    if(!this.group.visible)return;
    this.center.position.copy(dynamics.centerOfMass);
    this.pressure.position.copy(dynamics.centerOfPressure);this.pressure.position.y=.018;
    this.support.geometry.dispose();this.support.geometry=new THREE.BufferGeometry().setFromPoints(dynamics.support.map(p=>new THREE.Vector3(p.x,.012,p.z)));
    this.arrows.forEach((arrow,i)=>{
      const load=dynamics.loads[i];arrow.visible=!!load&&load.velocity.length()>.015;
      if(!arrow.visible)return;arrow.position.copy(load.position);arrow.setDirection(load.velocity.clone().normalize());arrow.setLength(Math.min(.45,load.velocity.length()*.35),.04,.022);
    });
  }
  private clearPaths(){this.paths.traverse(o=>{if(o instanceof THREE.Line){o.geometry.dispose();(o.material as THREE.Material).dispose();}});this.paths.clear();}
  dispose(){this.clearPaths();for(const mesh of [this.center,this.pressure,this.support]){mesh.geometry.dispose();mesh.material.dispose();}for(const arrow of this.arrows)arrow.dispose();}
}
