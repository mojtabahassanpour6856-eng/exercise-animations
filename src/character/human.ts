import * as THREE from 'three';
import { characterMetadata, loadCharacter, rest } from './asset';
import { handBinding } from './proportions';
import { createForearmTwist } from './forearm-twist';
import gripProfiles from './generated/grips.json';
import type { Muscle, Pose, LimbPose } from '../engine/types';
import { normalizeMuscles } from '../highlighting/groups';
import { loadMuscleAtlas, composeHighlights, highlightMetadata, type MuscleAtlas } from '../highlighting/atlas';

const xAxis = new THREE.Vector3(1, 0, 0), yAxis = new THREE.Vector3(0, 1, 0);
const skinColor = new THREE.Color('#c0c3c1'), clothColor = new THREE.Color('#343b36'), orangeColor = new THREE.Color(highlightMetadata.color);
const v = (p: number[]) => new THREE.Vector3(...p);
/** One continuous anatomical surface, deformed by a shared skeleton and normalized skin weights. */
export class AnatomicalHuman {
  readonly group = new THREE.Group();
  readonly ready: Promise<void>;
  readonly material = new THREE.MeshStandardMaterial({ color: skinColor, roughness: .66, metalness: 0 });
  mesh?: THREE.SkinnedMesh;
  skeleton?: THREE.Skeleton;
  private boneMap = new Map<string, THREE.Bone>();
  private restDirections = new Map<string, THREE.Vector3>();
  private latestPose?: Pose;
  private activeMuscles: Muscle[] = [];
  private enabled = false;
  private atlas?: MuscleAtlas;
  private disposed = false;
  private gripAmount = 0;
  private updateForearmTwist?:ReturnType<typeof createForearmTwist>;
  private gripRadius = .018;
  private eyes = new THREE.Group();
  constructor() {
    this.material.onBeforeCompile = shader => {
      shader.uniforms.formShorts = { value: clothColor };
      shader.uniforms.formOrange = { value: orangeColor };
      shader.vertexShader = 'attribute float highlightAmount; varying float vFormHighlight; varying vec3 vFormRest;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFormRest = position; vFormHighlight = highlightAmount;');
      shader.fragmentShader = 'uniform vec3 formShorts; uniform vec3 formOrange; varying float vFormHighlight; varying vec3 vFormRest;\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb,formOrange,vFormHighlight);\nfloat formCloth = smoothstep(0.7745,0.7755,vFormRest.y) * (1.0-smoothstep(1.0645,1.0655,vFormRest.y)) * (1.0-smoothstep(0.319,0.321,abs(vFormRest.x)));\ndiffuseColor.rgb = mix(diffuseColor.rgb,formShorts,formCloth*(1.0-vFormHighlight));');
    };
    this.ready = Promise.all([loadCharacter(),loadMuscleAtlas()]).then(([template,atlas]) => {
      if (this.disposed) return;
      const geometry = template.clone();
      const bones = characterMetadata.bones.map(info => {
        const bone = new THREE.Bone(); bone.name = info.name; bone.position.copy(v(info.head));
        this.boneMap.set(info.name,bone); this.group.add(bone);
        if ('tail' in info && info.tail) this.restDirections.set(info.name,v(info.tail).sub(v(info.head)).normalize());
        return bone;
      });
      this.updateForearmTwist=createForearmTwist(geometry,bones,this.group);
      this.skeleton = new THREE.Skeleton(bones);
      this.mesh = new THREE.SkinnedMesh(geometry,this.material);
      this.mesh.name = 'Form anatomical body v2'; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
      this.mesh.frustumCulled = false; this.group.add(this.mesh); this.group.updateMatrixWorld(true); this.mesh.bind(this.skeleton);
      this.atlas=atlas;
      geometry.setAttribute('highlightAmount',new THREE.BufferAttribute(new Float32Array(atlas.vertices),1));
      // Neutral gray ocular surfaces sit inside the sculpted eyelids.
      const eyesMaterial = new THREE.MeshStandardMaterial({ color:'#aeb2af',roughness:.6 });
      for (const center of characterMetadata.eyes) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(.0113,24,16),eyesMaterial); eye.position.copy(v(center)); this.eyes.add(eye);
      }
      this.group.add(this.eyes); this.highlight(this.activeMuscles,this.enabled);
      if (this.latestPose) this.update(this.latestPose);
    });
  }
  /** Replace the selected regions atomically. An empty array restores the neutral figure. */
  highlight(names: readonly Muscle[], enabled = true) {
    const selected=normalizeMuscles(names);
    if(typeof enabled!=='boolean')throw new TypeError('Highlight visibility must be a boolean.');
    if(this.disposed)throw new Error('Cannot highlight a disposed figure.');
    this.activeMuscles=selected;this.enabled=enabled;
    if(!this.mesh || !this.atlas)return;
    const amounts=this.mesh.geometry.getAttribute('highlightAmount') as THREE.BufferAttribute;
    amounts.array.set(composeHighlights(this.atlas,selected,enabled));
    amounts.needsUpdate=true;
  }
  setGrip(amount: number) { this.gripAmount=THREE.MathUtils.clamp(amount,0,1); }
  setGripRadius(radius: .017 | .018) { this.gripRadius=radius; }
  grip(side:'left'|'right'):{position:THREE.Vector3;rotation:THREE.Quaternion} | undefined {
    const hand=this.boneMap.get(side+'Hand');if(!hand)return;
    const binding=handBinding[side];
    const position=binding.offset.clone().applyQuaternion(hand.quaternion).add(hand.position);
    const across=binding.across.clone().applyQuaternion(hand.quaternion);
    const rotation=new THREE.Quaternion().setFromUnitVectors(xAxis,across);
    return {position,rotation};
  }
  setWireframe(enabled: boolean) { this.material.wireframe=enabled; }
  update(pose: Pose) {
    this.latestPose=pose;if(!this.mesh) return;
    const tilt = new THREE.Quaternion().setFromAxisAngle(xAxis,pose.torsoTilt);
    const pelvisTilt = new THREE.Quaternion().setFromAxisAngle(xAxis,pose.torsoTilt*.4);
    const transform=(point:THREE.Vector3,q:THREE.Quaternion)=>point.clone().sub(rest.hip).applyQuaternion(q).add(pose.hip);
    const set=(name:string,position:THREE.Vector3,rotation:THREE.Quaternion) => { const bone=this.boneMap.get(name)!;bone.position.copy(position);bone.quaternion.copy(rotation); };
    set('pelvis',pose.hip,pelvisTilt);set('torso',pose.hip,tilt);
    const headStart=v(characterMetadata.bones[2].head);set('head',transform(headStart,tilt),tilt);
    this.eyes.position.copy(pose.hip).sub(rest.hip.clone().applyQuaternion(tilt));this.eyes.quaternion.copy(tilt);
    const updateLimb=(label:string,limb:LimbPose,type:'Arm'|'Leg') => {
      const names=type==='Arm' ? ['UpperArm','Forearm','Hand'] : ['Thigh','Shin','Foot'];
      let distalRotation = new THREE.Quaternion();
      for(const [i,pair] of [[limb.start,limb.joint],[limb.joint,limb.end]].entries()) {
        const name=label+names[i];const rotation=new THREE.Quaternion().setFromUnitVectors(this.restDirections.get(name)!,pair[1].clone().sub(pair[0]).normalize());
        set(name,pair[0],rotation);distalRotation=rotation;
      }
      if(type==='Arm')this.updateForearmTwist!(label as 'left'|'right',limb,limb.forearmSwing ?? distalRotation);
      // Feet keep their planted orientation; wrists follow the forearm without a frame flip.
      set(label+names[2],limb.end,limb.rotation ?? (type==='Leg' ? new THREE.Quaternion() : distalRotation));
    };
    updateLimb('left',pose.leftArm,'Arm');updateLimb('right',pose.rightArm,'Arm');
    updateLimb('left',pose.leftLeg,'Leg');updateLimb('right',pose.rightLeg,'Leg');
    for(const info of characterMetadata.bones) {
      if(!('hand' in info) || !info.hand || !('tail' in info) || !info.tail) continue;
      const hand=this.boneMap.get(info.hand)!;const handRest=v(characterMetadata.bones.find(b=>b.name===info.hand)!.head);
      let start=v(info.head).sub(handRest).applyQuaternion(hand.quaternion).add(hand.position);
      let parentRotation=hand.quaternion.clone();
      if(info.parentFinger) {
        const parent=this.boneMap.get(info.parentFinger)!;const parentInfo=characterMetadata.bones.find(b=>b.name===info.parentFinger)!;
        start=v(info.head).sub(v(parentInfo.head)).applyQuaternion(parent.quaternion).add(parent.position);parentRotation.copy(parent.quaternion);
      }
      const profile=gripProfiles.profiles.find(p=>p.radius===this.gripRadius)!;
      const fitted=profile.fingers[info.name.slice(0,-2) as keyof typeof profile.fingers];
      const local=new THREE.Quaternion(...fitted as [number,number,number,number]);
      if(info.hand==='leftHand'){local.y*=-1;local.z*=-1;}
      const rotation=hand.quaternion.clone().multiply(new THREE.Quaternion().slerp(local,this.gripAmount));
      set(info.name,start,rotation);
    }
    this.group.updateMatrixWorld(true);this.skeleton!.update();
  }
  dispose() {
    this.disposed=true;this.mesh?.geometry.dispose();this.material.dispose();this.skeleton?.dispose();
    this.eyes.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});
  }
}
