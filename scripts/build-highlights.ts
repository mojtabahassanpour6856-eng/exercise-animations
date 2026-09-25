import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { bakeMuscleAtlas, atlasStatistics, muscleProfile } from '../src/highlighting/bake';
import { muscleGroups } from '../src/highlighting/groups';
const root=new URL('../',import.meta.url);
const read=(path:string)=>readFileSync(new URL(path,root));
const hash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
const character=JSON.parse(read('src/character/generated/figure.json').toString());
const raw=read('src/character/generated/figure.bin');
if(hash(raw)!==character.sha256)throw new Error('Character asset hash mismatch. Rebuild the character.');
const profileHash=hash(read('assets/muscle-regions.json'));
const authoringHash=hash(read('src/highlighting/bake.ts'));
const output='src/highlighting/generated/';
if(process.argv.includes('--check')) {
  const manifest=JSON.parse(read(output+'atlas.json').toString()), bytes=read(output+'atlas.bin');
  if(manifest.characterSha256!==character.sha256 || manifest.profileSha256!==profileHash || manifest.authoringSha256!==authoringHash || manifest.sha256!==hash(bytes) || bytes.length!==character.vertices*muscleGroups.length || manifest.groups.join()!==muscleGroups.join()) {
    throw new Error('The muscle atlas is stale or corrupt. Run npm run highlights:build before using this body.');
  }
  console.log(`Muscle atlas v${manifest.version} matches character v${character.version}; ${muscleGroups.length} groups verified.`);
} else {
  const buffer=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength), geometry=new THREE.BufferGeometry(), l=character.layout;
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(buffer,l.position.offset,l.position.length),3));
  geometry.setAttribute('skinIndex',new THREE.BufferAttribute(new Uint16Array(buffer,l.skinIndex.offset,l.skinIndex.length),4));
  geometry.setAttribute('skinWeight',new THREE.BufferAttribute(new Float32Array(buffer,l.skinWeight.offset,l.skinWeight.length),4));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer,l.index.offset,l.index.length),1));
  const bytes=bakeMuscleAtlas(geometry,character);
  const manifest={version:muscleProfile.version,color:muscleProfile.color,characterVersion:character.version,characterSha256:character.sha256,profileSha256:profileHash,authoringSha256:authoringHash,sha256:hash(bytes),vertices:character.vertices,groups:muscleGroups,bytes:bytes.length,layout:'vertex-major uint8; 0..255 = no highlight..full highlight',statistics:atlasStatistics(bytes,geometry)};
  mkdirSync(new URL(output,root),{recursive:true});
  writeFileSync(new URL(output+'atlas.bin',root),bytes);
  writeFileSync(new URL(output+'atlas.json',root),JSON.stringify(manifest,null,2)+'\n');
  console.log(JSON.stringify(manifest.statistics,null,2));geometry.dispose();
}
