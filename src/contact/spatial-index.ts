import { Box3, Ray, Vector3, type BufferGeometry } from 'three';

interface SurfaceNode {
  bounds:Box3;
  faces:number[];
  vertices:number[];
  children?:[SurfaceNode,SurfaceNode];
}

/** Fixed triangle topology, refitted to the exact deformed surface each frame.
 * No pose reuse or contact approximation: only disjoint bounds are skipped.
 */
export function createSurfaceIndex(geometry:BufferGeometry) {
  const indices=geometry.getIndex()!.array,positions=geometry.getAttribute('position');
  const centers=new Float64Array(indices.length),point=new Vector3();
  for(let face=0;face<indices.length;face+=3)for(let axis=0;axis<3;axis++){
    centers[face+axis]=(positions.getComponent(indices[face],axis)+positions.getComponent(indices[face+1],axis)+positions.getComponent(indices[face+2],axis))/3;
  }
  const nodes:SurfaceNode[]=[];
  const build=(faces:number[]):SurfaceNode=>{
    const bounds=new Box3();
    for(const face of faces)bounds.expandByPoint(point.fromArray(centers,face));
    const node:SurfaceNode={bounds,faces:[],vertices:[]};
    if(faces.length<=64){node.faces=faces;node.vertices=[...new Set(faces.flatMap(face=>[indices[face],indices[face+1],indices[face+2]]))];}
    else {
      const size=bounds.getSize(new Vector3()),axis=size.x>=size.y&&size.x>=size.z?0:size.y>=size.z?1:2;
      faces.sort((a,b)=>centers[a+axis]-centers[b+axis]);
      const middle=Math.floor(faces.length/2);
      node.children=[build(faces.slice(0,middle)),build(faces.slice(middle))];
    }
    nodes.push(node);return node;
  };
  const root=build(Array.from({length:indices.length/3},(_,i)=>i*3));
  return {
    refit(world:Float64Array) {
      for(const node of nodes){
        if(node.children){node.bounds.copy(node.children[0].bounds).union(node.children[1].bounds);continue;}
        node.bounds.makeEmpty();
        for(const vertex of node.vertices)node.bounds.expandByPoint(point.fromArray(world,vertex*3));
      }
    },
    query(shape:Box3|Ray):SurfaceNode[] {
      const leaves:SurfaceNode[]=[],stack=[root];
      while(stack.length){
        const node=stack.pop()!;
        if(!shape.intersectsBox(node.bounds))continue;
        if(node.children)stack.push(...node.children);else leaves.push(node);
      }
      return leaves;
    },
  };
}
