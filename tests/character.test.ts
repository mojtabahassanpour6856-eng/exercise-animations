import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const meta=JSON.parse(readFileSync(new URL('../src/character/generated/figure.json',import.meta.url),'utf8'));
const bytes=readFileSync(new URL('../src/character/generated/figure.bin',import.meta.url));
const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
const attr=(name:string)=> { const a=meta.layout[name];return a.type==='f'?new Float32Array(buffer,a.offset,a.length):a.type==='H'?new Uint16Array(buffer,a.offset,a.length):new Uint32Array(buffer,a.offset,a.length); };

test('Versioned character asset matches its manifest and expected anatomical scale',()=>{
  assert.equal(bytes.length,meta.bytes);assert.equal(createHash('sha256').update(bytes).digest('hex'),meta.sha256);
  assert.equal(meta.unweightedVertices,0);assert.ok(meta.vertices>50000);
  const positions=attr('position');let min=Infinity,max=-Infinity;
  for(let i=0;i<positions.length;i++){assert.ok(Number.isFinite(positions[i]));if(i%3===1){min=Math.min(min,positions[i]);max=Math.max(max,positions[i]);}}
  assert.ok(Math.abs(min)<.003);assert.ok(Math.abs(max-min-1.82)<.006);
});
test('Every skin vertex has valid normalized nonnegative weights',()=>{
  const indices=attr('skinIndex'),weights=attr('skinWeight');
  for(let i=0;i<meta.vertices;i++){let total=0;for(let j=0;j<4;j++){assert.ok(indices[i*4+j]<meta.bones.length);assert.ok(weights[i*4+j]>=0);total+=weights[i*4+j];}assert.ok(Math.abs(total-1)<1e-6);}
});
test('The body is a connected indexed surface with no degenerate triangles',()=>{
  const positions=attr('position'),indices=attr('index'),parents=Array.from({length:meta.vertices},(_,i)=>i);
  function root(i:number):number{while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;}
  for(let i=0;i<indices.length;i+=3){const [a,b,c]=[indices[i],indices[i+1],indices[i+2]];assert.ok(a<meta.vertices&&b<meta.vertices&&c<meta.vertices);assert.ok(a!==b&&b!==c&&a!==c);parents[root(b)]=root(a);parents[root(c)]=root(a);
    const u=[positions[b*3]-positions[a*3],positions[b*3+1]-positions[a*3+1],positions[b*3+2]-positions[a*3+2]],v=[positions[c*3]-positions[a*3],positions[c*3+1]-positions[a*3+1],positions[c*3+2]-positions[a*3+2]];
    assert.ok(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>1e-12);
  }
  assert.equal(new Set(parents.map((_,i)=>root(i))).size,1);
});
