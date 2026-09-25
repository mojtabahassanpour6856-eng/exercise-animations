import { mkdir, writeFile } from 'node:fs/promises';
const commit = 'a8bc2d54ff0ac92e78ff71431b1023eda42bf482';
const root = 'assets/source/makehuman';
await mkdir(root, {recursive:true});
const files = ['LICENSE.ASSETS.md', 'LICENSE.md', 'makehuman/data/3dobjs/base.obj', 'makehuman/data/rigs/default.mhskel', 'makehuman/data/rigs/default_weights.mhw'];
await Promise.all(files.map(async path => { const url=`https://raw.githubusercontent.com/makehumancommunity/makehuman/${commit}/${path}`; const response = await fetch(url); if(!response.ok) throw new Error(`${path}: ${response.status}`); const bytes = new Uint8Array(await response.arrayBuffer()); await writeFile(`${root}/${path.split('/').at(-1)}`,bytes); console.log(path,bytes.length); }));
