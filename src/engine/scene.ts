import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createBarbell, createBench, createFlatBench, createDumbbell, createRack } from './models';
import { AnatomicalHuman } from '../character/human';
import { samplePose } from './motion';
import type { AnimationRecipe, Exercise, View } from './types';
import { auditBodyEquipment, EquipmentIntersectionError } from '../contact/audit';
import { auditGrips, GripContactError } from '../contact/grip';
import { analyzeMotion, BalanceError, type Dynamics } from '../physics/dynamics';
import { PhysicsOverlay } from '../physics/overlay';

import { validateGripTechnique } from './grip-technique';

export class ExerciseScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, .01, 40);
  readonly controls: OrbitControls;
  readonly human = new AnatomicalHuman();
  readonly physicsOverlay = new PhysicsOverlay();
  lastDynamics?: Dynamics;
  readonly ready = this.human.ready;
  private dumbbells = [createDumbbell(), createDumbbell()];
  private barbell = createBarbell();
  private bench = createBench();
  private flatBench = createFlatBench();
  private rack = createRack();
  private floor: THREE.Mesh;
  private observer: ResizeObserver;
  private exercise: Exercise;
  private recipe: AnimationRecipe;
  private width = 1;
  private height = 1;
  private hasDisposed = false;

  constructor(readonly container: HTMLElement, exercise: Exercise, recipe: AnimationRecipe, interactive = true) {
    this.exercise = exercise; this.recipe = recipe;
    this.dumbbells[0].name='left-dumbbell';this.dumbbells[1].name='right-dumbbell';
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.setAttribute('aria-label', 'Interactive 3D exercise animation. Drag to rotate; scroll to zoom.');
    this.renderer.domElement.setAttribute('role', 'img');
    this.container.append(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enabled = interactive;
    this.controls.enableDamping = false;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.6; this.controls.maxDistance = 8;
    this.controls.minPolarAngle = .25; this.controls.maxPolarAngle = Math.PI / 2 + .12;
    this.scene.add(new THREE.HemisphereLight('#fffaf1', '#858f87', 2.2));
    const key = new THREE.DirectionalLight('#fff7e8', 3.2); key.position.set(-3, 6, 4); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); key.shadow.camera.left = -2; key.shadow.camera.right = 2;
    key.shadow.camera.top = 3; key.shadow.camera.bottom = -1; key.shadow.normalBias = .025;
    key.shadow.bias = -.0002; key.shadow.radius = 4; this.scene.add(key);
    const rim = new THREE.DirectionalLight('#ffffff', 1.8); rim.position.set(2, 3, -3); this.scene.add(rim);
    const fill = new THREE.DirectionalLight('#dce9ef', .65); fill.position.set(3, 1, 3); this.scene.add(fill);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: .12 }));
    this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true; this.floor.position.y = .002;
    this.scene.add(this.floor, this.human.group, this.physicsOverlay.group, ...this.dumbbells, this.barbell, this.bench, this.flatBench, this.rack);
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(container);
    this.configure(exercise, recipe); this.setView(recipe.view); this.resize();
  }
  configure(exercise: Exercise, recipe: AnimationRecipe) {
    validateGripTechnique(exercise,recipe.grip);
    const changed = this.exercise.id !== exercise.id;
    const cameraChanged = this.recipe.view !== recipe.view;
    this.exercise = exercise; this.recipe = { ...recipe };
    this.barbell.traverse(object=>{if(object.name==='shaft')object.userData.upperBackSupport=exercise.motion==='back-squat';});
    this.dumbbells[0].name=exercise.motion==='goblet-squat'?'goblet-dumbbell':'left-dumbbell';
    this.dumbbells[0].traverse(object=>{if(object.name==='right-head')object.userData.contactRole=exercise.motion==='goblet-squat'?'goblet-head':'solid';});
    this.human.setGrip(1);
    this.human.setGripRadius(exercise.equipment.includes('barbell') ? .017 : .018);
    this.bench.visible = exercise.equipment.includes('incline-bench');
    this.flatBench.visible = exercise.equipment.includes('flat-bench');
    this.rack.visible = exercise.equipment.includes('rack');
    this.barbell.visible = exercise.equipment.includes('barbell');
    this.dumbbells.forEach((d, i) => { d.visible = exercise.equipment.includes('dumbbells') && !(exercise.motion === 'goblet-squat' && i === 1); });
    this.human.highlight(recipe.primaryMuscles, recipe.highlights);
    if(this.physicsOverlay.group.visible)this.physicsOverlay.configure(exercise,recipe);
    this.renderer.setClearColor(recipe.background === 'white' ? '#ffffff' : '#eeeee7', recipe.background === 'transparent' ? 0 : 1);
    this.floor.visible = recipe.background !== 'transparent';
    if (changed || cameraChanged || this.camera.position.length() === 0) this.setView(recipe.view);
  }
  setView(view: View) {
    const seated = this.exercise.motion === 'incline-curl',supine=this.exercise.motion==='supine-triceps-extension';
    const target = new THREE.Vector3(0, supine ? .88 : seated ? .76 : 1.02, supine ? -.05 : 0);
    // A face-up exercise needs a genuinely elevated camera: the shared
    // standing presets sit too close to the horizon and make the hands/handles
    // appear foreshortened from below. Keep this override exercise-scoped.
    const supineViews = {
      'three-quarter': [2.8, 3.1, 4.3],
      front: [0, 3.0, 5.1],
      side: [5.1, 2.8, 0],
      back: [-2.8, 3.1, -4.3],
    };
    const standardViews = { 'three-quarter': [3.0, 1.35, 4.2], front: [0, .8, 5.1], side: [5.1, .65, 0], back: [-2.9, 1.25, -4.25] };
    const views = supine ? supineViews : standardViews;
    const offset = new THREE.Vector3(...views[view]).multiplyScalar(seated ? .78 : supine ? .95 : .9);
    if (this.exercise.motion === 'shoulder-press' || this.exercise.motion === 'back-squat') offset.multiplyScalar(1.15);
    this.camera.position.copy(target).add(offset); this.controls.target.copy(target); this.controls.update();
  }
  resize() {
    if (this.hasDisposed) return;
    this.width = this.container.clientWidth || 640; this.height = this.container.clientHeight || 640;
    this.renderer.setSize(this.width, this.height); this.camera.aspect = this.width / this.height; this.camera.updateProjectionMatrix();
  }
  update(phase: number) {
    const pose = samplePose(this.exercise, phase, this.recipe.range, {duration:this.recipe.duration,profile:this.recipe.timing ?? 'controlled',loadKg:this.recipe.loadKg});
    this.human.update(pose);
    for (const [i, arm] of [pose.leftArm, pose.rightArm].entries()) {
      const d = this.dumbbells[i],grip=this.human.grip(i===0?'left':'right');
      d.position.copy(grip?.position??arm.end); d.quaternion.copy(grip?.rotation??new THREE.Quaternion());
      if (this.exercise.motion === 'goblet-squat') {
        const left=this.human.grip('left'),right=this.human.grip('right');
        d.position.copy(left?.position??pose.leftArm.end).add(right?.position??pose.rightArm.end).multiplyScalar(.5);
        d.rotation.set(0, 0, Math.PI / 2);
      }
    }
    if (pose.bar) {
      this.barbell.position.copy(pose.bar);
      if(this.exercise.motion==='rdl') {
        const left=this.human.grip('left'),right=this.human.grip('right');
        if(left&&right)this.barbell.position.copy(left.position).add(right.position).multiplyScalar(.5);
      }
    }
    this.scene.updateMatrixWorld(true);
    return pose;
  }
  render(phase: number) {
    // Wait for the actual surface; never draw unchecked equipment while it loads.
    if (!this.human.mesh) return;
    const pose=this.update(phase);
    const forbidden = this.checkContacts().filter(contact => !contact.allowed);
    if (forbidden.length) throw new EquipmentIntersectionError(forbidden, this.exercise.id, phase);
    const looseGrips=this.checkGrips().filter(grip=>!grip.valid);
    if(looseGrips.length)throw new GripContactError(looseGrips);
    const dynamics=this.lastDynamics=analyzeMotion(this.exercise,phase,this.recipe.range,{duration:this.recipe.duration,profile:this.recipe.timing,loadKg:this.recipe.loadKg},pose);
    if(!dynamics.supported)throw new BalanceError(dynamics,this.exercise.id,phase);
    this.physicsOverlay.update(dynamics);
    this.renderer.render(this.scene, this.camera);
  }
  setPhysicsVisible(visible:boolean) {
    this.physicsOverlay.group.visible=visible;
    if(visible)this.physicsOverlay.configure(this.exercise,this.recipe);
  }
  /** Audit the current pose, including caller-supplied equipment changes. Does not draw. */
  checkContacts() {
    if (!this.human.mesh) throw new Error('Await scene.ready before checking body–equipment contact.');
    return auditBodyEquipment(this.human.mesh, this.equipmentObjects);
  }
  checkGrips() {
    if(!this.human.mesh)throw new Error('Await scene.ready before checking grips.');
    return auditGrips(this.human.mesh,this.equipmentObjects);
  }
  get equipmentObjects(): THREE.Object3D[] { return [...this.dumbbells,this.barbell,this.bench,this.flatBench,this.rack]; }
  /** Separate offscreen scene for export: never resize or pause the live preview. */
  copyCameraFrom(other: ExerciseScene) {
    this.camera.position.copy(other.camera.position); this.camera.quaternion.copy(other.camera.quaternion);
    this.controls.target.copy(other.controls.target); this.camera.updateProjectionMatrix();
  }
  dispose() {
    if (this.hasDisposed) return; this.hasDisposed = true;
    this.observer.disconnect(); this.controls.dispose(); this.renderer.setAnimationLoop(null);
    this.physicsOverlay.dispose();this.scene.remove(this.physicsOverlay.group);
    this.human.dispose();
    const geometries = new Set<THREE.BufferGeometry>();
    this.scene.traverse(object => { if (object instanceof THREE.Mesh && object.geometry.type !== 'SphereGeometry') geometries.add(object.geometry); });
    for (const geometry of geometries) geometry.dispose();
    this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
