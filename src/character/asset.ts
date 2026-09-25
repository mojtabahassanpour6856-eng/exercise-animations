import * as THREE from 'three';
import metadata from './generated/figure.json';
import url from './generated/figure.bin?url';

export const characterMetadata = metadata;
export { rest, characterAnatomy } from './proportions';
let pending: Promise<THREE.BufferGeometry> | undefined;
export function loadCharacter(): Promise<THREE.BufferGeometry> {
  return pending ??= (async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`The base human asset could not load (${response.status}).`);
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength !== metadata.bytes) throw new Error('The base human asset is incomplete.');
    const geometry = new THREE.BufferGeometry(), l = metadata.layout;
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buffer, l.position.offset, l.position.length), 3));
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(buffer, l.skinIndex.offset, l.skinIndex.length), 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(buffer, l.skinWeight.offset, l.skinWeight.length), 4));
    geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, l.index.offset, l.index.length), 1));
    geometry.computeVertexNormals(); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    return geometry;
  })();
}
