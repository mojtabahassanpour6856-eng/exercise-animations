import * as THREE from 'three';
import { createHighlightedForm, addHighlightLighting, createHighlightCamera, resolveHighlightPose } from './form';
import type { AnatomicalHuman } from '../character/human';
import type { Muscle } from './groups';
import type { ReviewPose } from '../character/review-poses';

/** Both views share exactly one figure, pose, mask, and light setup. */
export class MuscleViewer {
  readonly ready: Promise<void>;
  private renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
  private scene=new THREE.Scene();
  private front=createHighlightCamera('front');
  private back=createHighlightCamera('back');
  private form?: AnatomicalHuman;
  private muscles: readonly Muscle[]=[];
  private pose: ReviewPose='neutral';
  private angle=0;
  private maskOnly=false;
  private disposed=false;
  private observer: ResizeObserver;
  private diagnostic=new THREE.MeshBasicMaterial({color:'#101514',toneMapped:false});
  constructor(private container: HTMLElement) {
    this.scene.background=new THREE.Color('#e9eae5');addHighlightLighting(this.scene);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.1;
    container.append(this.renderer.domElement);this.renderer.domElement.setAttribute('role','img');this.renderer.domElement.setAttribute('aria-label','Front and back views of the selected muscle groups');
    this.diagnostic.onBeforeCompile=shader=> {
      shader.vertexShader='attribute float highlightAmount; varying float vAtlas;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvAtlas=highlightAmount;');
      shader.fragmentShader='varying float vAtlas;\n'+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=mix(vec3(.012),vec3(1.),vAtlas);');
    };
    this.observer=new ResizeObserver(()=>this.render());this.observer.observe(container);
    this.ready=createHighlightedForm([]).then(form=> {
      if(this.disposed){form.dispose();return;}
      this.form=form;this.scene.add(form.group);this.update(this.muscles,this.pose,this.maskOnly,this.angle);
    });
  }
  update(muscles: readonly Muscle[], pose: ReviewPose, maskOnly=false, angle=0) {
    this.muscles=muscles;this.pose=pose;this.maskOnly=maskOnly;this.angle=angle;
    if(this.form){
      this.form.highlight(muscles);this.form.update(resolveHighlightPose(pose));this.form.mesh!.material=maskOnly?this.diagnostic:this.form.material;
      this.form.group.traverse(node=>{if(node instanceof THREE.Mesh && node!==this.form!.mesh)node.visible=!maskOnly;});
    }
    this.render();
  }
  private render() {
    if(this.disposed)return;
    const width=this.container.clientWidth,height=this.container.clientHeight;
    if(!width||!height)return;
    this.renderer.setSize(width,height,false);this.renderer.setScissorTest(true);
    const half=Math.floor(width/2), aspect=half/height;
    const radius=Math.max(4.5,(this.pose==='rest'?1.38:.94)/(2*Math.tan(31*Math.PI/360)*aspect));
    for(const [i,camera] of [this.front,this.back].entries()) {
      const angle=this.angle+i*Math.PI;
      camera.position.set(Math.sin(angle)*radius,1.08,Math.cos(angle)*radius);camera.lookAt(0,1.08,0);camera.aspect=aspect;camera.updateProjectionMatrix();
      this.renderer.setViewport(i*half,0,i===1?width-half:half,height);this.renderer.setScissor(i*half,0,i===1?width-half:half,height);this.renderer.render(this.scene,camera);
    }
    this.renderer.setScissorTest(false);
  }
  dispose(){this.disposed=true;this.observer.disconnect();this.form?.dispose();this.diagnostic.dispose();this.renderer.dispose();this.renderer.forceContextLoss();}
}
