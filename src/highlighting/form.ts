import * as THREE from 'three';
import { AnatomicalHuman } from '../character/human';
import { reviewPose, type ReviewPose } from '../character/review-poses';
import { normalizeMuscles, type Muscle } from './groups';
import type { Pose } from '../engine/types';

export interface HighlightedFormOptions { pose?: ReviewPose | Pose }
export const reviewPoses: readonly ReviewPose[] = ['neutral','rest','elbow','overhead','squat'];
export function resolveHighlightPose(pose: ReviewPose | Pose = 'neutral'): Pose {
  if(typeof pose==='string') {
    if(!reviewPoses.includes(pose))throw new TypeError(`Unknown review pose: ${pose}.`);
    return reviewPose(pose);
  }
  const points=pose && [pose.hip,...['leftArm','rightArm','leftLeg','rightLeg'].flatMap(key=> {
    const limb=pose[key as 'leftArm'];return limb?[limb.start,limb.joint,limb.end]:[];
  })];
  if(!points || points.length!==13 || !Number.isFinite(pose.torsoTilt) || points.some(p=>!p?.isVector3 || ![p.x,p.y,p.z].every(Number.isFinite)))throw new TypeError('A custom pose must contain finite THREE.Vector3 joint positions.');
  return pose;
}
/** Creates a ready-to-use, independently owned figure. The caller owns dispose(). */
export async function createHighlightedForm(highlightedMuscles: readonly Muscle[], options: HighlightedFormOptions = {}): Promise<AnatomicalHuman> {
  const selected=normalizeMuscles(highlightedMuscles), pose=resolveHighlightPose(options.pose);
  const form=new AnatomicalHuman();
  try { form.highlight(selected);form.update(pose);await form.ready;return form; }
  catch(error){form.dispose();throw error;}
}
export type HighlightView='front'|'back'|'three-quarter'|'side';
export type HighlightBackground='studio'|'white'|'transparent';
export interface HighlightRenderOptions extends HighlightedFormOptions { view?: HighlightView; background?: HighlightBackground; size?: number }

/** Render one highlighted form to a PNG Blob without an exercise or equipment. */
export async function renderHighlightedForm(highlightedMuscles: readonly Muscle[], options: HighlightRenderOptions = {}): Promise<Blob> {
  const size=options.size??768, view=options.view??'front', background=options.background??'transparent';
  if(!Number.isInteger(size)||size<128||size>2048)throw new TypeError('PNG size must be an integer from 128 to 2048.');
  if(!['front','back','three-quarter','side'].includes(view))throw new TypeError('Unknown highlighted-form view.');
  if(!['studio','white','transparent'].includes(background))throw new TypeError('Unknown highlighted-form background.');
  const form=await createHighlightedForm(highlightedMuscles,options);
  let renderer: THREE.WebGLRenderer|undefined;
  try {
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
    renderer.setSize(size,size);renderer.setPixelRatio(1);
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
    const scene=new THREE.Scene();scene.background=background==='transparent'?null:new THREE.Color(background==='white'?'#ffffff':'#e9eae5');
    scene.add(form.group);addHighlightLighting(scene);
    const camera=createHighlightCamera(view);renderer.render(scene,camera);
    return await new Promise((resolve,reject)=>renderer!.domElement.toBlob(blob=>blob?resolve(blob):reject(new Error('Could not encode highlighted form.')),'image/png'));
  } finally {form.dispose();renderer?.dispose();renderer?.forceContextLoss();}
}
export function createHighlightCamera(view: HighlightView): THREE.PerspectiveCamera {
  const camera=new THREE.PerspectiveCamera(31,1,.01,30);
  const positions:Record<HighlightView,number[]>={front:[0,1.08,4.5],back:[0,1.08,-4.5],'three-quarter':[2.75,1.35,3.55],side:[4.5,1.08,0]};
  camera.position.fromArray(positions[view]);camera.lookAt(0,1.08,0);return camera;
}
export function addHighlightLighting(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight('#ffffff','#8c968c',2));
  const key=new THREE.DirectionalLight('#fff8ee',2.8);key.position.set(-3,5,4);scene.add(key);
  const rear=new THREE.DirectionalLight('#f4f7ff',2.4);rear.position.set(3,3,-4);scene.add(rear);
  const fill=new THREE.DirectionalLight('#ffffff',.65);fill.position.set(3,2,3);scene.add(fill);
}
