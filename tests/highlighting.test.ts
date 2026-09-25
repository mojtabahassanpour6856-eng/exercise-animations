import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { muscleGroups, normalizeMuscles } from '../src/highlighting/groups';
import { composeHighlights, assertAtlasCompatibility } from '../src/highlighting/core';
import { bakeMuscleAtlas } from '../src/highlighting/bake';
import { highlightRecipe, parseHighlightRecipe } from '../src/highlighting/recipe';
const read=(path:string)=>readFileSync(new URL('../'+path,import.meta.url));
const metadata=JSON.parse(read('src/character/generated/figure.json').toString());
const manifest=JSON.parse(read('src/highlighting/generated/atlas.json').toString());
const data=new Uint8Array(read('src/highlighting/generated/atlas.bin'));
const raw=read('src/character/generated/figure.bin'), buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),l=metadata.layout;
const geometry=new THREE.BufferGeometry();
geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(buffer,l.position.offset,l.position.length),3));
geometry.setAttribute('skinIndex',new THREE.BufferAttribute(new Uint16Array(buffer,l.skinIndex.offset,l.skinIndex.length),4));
geometry.setAttribute('skinWeight',new THREE.BufferAttribute(new Float32Array(buffer,l.skinWeight.offset,l.skinWeight.length),4));
geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer,l.index.offset,l.index.length),1));
const positions=geometry.getAttribute('position'), atlas={vertices:metadata.vertices,data};
const hash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');

test('Atlas build is deterministic and pinned to the exact body, authoring code, and profile',()=> {
  assertAtlasCompatibility(manifest,metadata);
  assert.equal(hash(data),manifest.sha256);
  assert.equal(hash(read('assets/muscle-regions.json')),manifest.profileSha256);
  assert.equal(hash(read('src/highlighting/bake.ts')),manifest.authoringSha256);
  assert.deepEqual(bakeMuscleAtlas(geometry,metadata),data);
  assert.throws(()=>assertAtlasCompatibility({...manifest,characterSha256:'different'},metadata),/does not match/);
  assert.throws(()=>assertAtlasCompatibility({...manifest,groups:[...manifest.groups].reverse()},metadata),/does not match/);
});

test('Muscle requests reject unknown IDs, strings, nulls, objects, and prototype names; duplicates canonicalize',()=> {
  for(const input of [null,undefined,'biceps',{},['biceps','unknown'],['__proto__'],['toString'],[1],['Biceps']])assert.throws(()=>normalizeMuscles(input),TypeError);
  assert.deepEqual(normalizeMuscles(['quads','biceps','biceps']),['biceps','quads']);
  assert.deepEqual(normalizeMuscles([]),[]);
});

test('Combinations are bounded unions, order-independent, idempotent, and neutral when empty or disabled',()=> {
  const biceps=composeHighlights(atlas,['biceps']),quads=composeHighlights(atlas,['quads']);
  const combined=composeHighlights(atlas,['biceps','quads']);
  assert.deepEqual(combined,composeHighlights(atlas,['quads','biceps','quads']));
  for(let i=0;i<combined.length;i++) {
    assert.equal(combined[i],Math.max(biceps[i],quads[i]));assert.ok(combined[i]>=0&&combined[i]<=1);
  }
  assert.ok(composeHighlights(atlas,[]).every(v=>v===0));
  assert.ok(composeHighlights(atlas,muscleGroups,false).every(v=>v===0));
  assert.throws(()=>composeHighlights({vertices:2,data:new Uint8Array(1)},[]),/length/);
  assert.throws(()=>composeHighlights(atlas,['biceps'],1 as unknown as boolean),/boolean/);
});

test('All eleven maps are nonempty, bilateral, and exclude the head, hands, feet, and opposite-facing torso',()=> {
  const indices=geometry.getAttribute('skinIndex'),weights=geometry.getAttribute('skinWeight');
  for(const [m,id] of muscleGroups.entries()) {
    let left=0,right=0,peak=0;
    for(let i=0;i<positions.count;i++) {
      const amount=data[i*muscleGroups.length+m];peak=Math.max(peak,amount);
      if(amount>=128) {if(positions.getX(i)<-.001)left++;if(positions.getX(i)>.001)right++;}
      let excluded=0;
      for(let slot=0;slot<4;slot++){const bone=metadata.bones[indices.getComponent(i,slot)].name;if(/head|Hand|Foot|finger/.test(bone))excluded+=weights.getComponent(i,slot);}
      if(excluded>.8 || positions.getY(i)>1.59 || positions.getY(i)<.15)assert.equal(amount,0,`${id} leaks onto protected vertex ${i}`);
      if(['chest','abs'].includes(id) && positions.getZ(i)<0)assert.equal(amount,0,`${id} leaks onto posterior torso`);
      if(['back','lats','glutes'].includes(id) && positions.getZ(i)>.025)assert.equal(amount,0,`${id} leaks onto anterior torso`);
    }
    assert.ok(peak>240,`${id} has no solid interior`);assert.ok(left>80&&right>80,`${id} missing one side`);
    assert.ok(Math.abs(left-right)/Math.max(left,right)<.02,`${id} is asymmetric`);
  }
});

test('Every region has connected main patches rather than disconnected paint islands',()=> {
  const index=geometry.getIndex()!,adj=Array.from({length:positions.count},()=>new Set<number>());
  for(let i=0;i<index.count;i+=3){const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);for(const [x,y] of [[a,b],[b,c],[c,a]]){adj[x].add(y);adj[y].add(x);}}
  for(const [m,id] of muscleGroups.entries()) {
    const seen=new Set<number>(),sizes:number[]=[];
    for(let i=0;i<positions.count;i++)if(data[i*muscleGroups.length+m]>=128&&!seen.has(i)) {
      const queue=[i];seen.add(i);let size=0;
      while(queue.length){const vertex=queue.pop()!;size++;for(const n of adj[vertex])if(!seen.has(n)&&data[n*muscleGroups.length+m]>=128){seen.add(n);queue.push(n);}}
      sizes.push(size);
    }
    assert.ok(sizes.length<=2,`${id} has ${sizes.length} patches: ${sizes}`);
    assert.ok(sizes.every(size=>size>=80),`${id} contains a detached island`);
  }
});

test('Opposing muscle groups have no overlapping strong interiors',()=> {
  for(const [a,b] of [['biceps','triceps'],['quads','hamstrings'],['chest','back'],['abs','lats']]) {
    const ai=muscleGroups.indexOf(a as any),bi=muscleGroups.indexOf(b as any);
    for(let i=0;i<positions.count;i++)assert.ok(!(data[i*11+ai]>=128&&data[i*11+bi]>=128),`${a}/${b} overlap at ${i}`);
  }
});

test('Selection recipes preserve canonical requests and refuse a stale atlas or figure',()=> {
  const recipe={...highlightRecipe(['quads','biceps']),pose:'elbow',view:'back',background:'white'};
  assert.deepEqual(parseHighlightRecipe(JSON.parse(JSON.stringify(recipe))),recipe);
  for(const change of [{version:2},{pose:'bad'},{view:'bad'},{background:'bad'},{muscles:['bad']},{atlasSha256:'old'},{characterSha256:'old'}])assert.throws(()=>parseHighlightRecipe({...recipe,...change}));
});
