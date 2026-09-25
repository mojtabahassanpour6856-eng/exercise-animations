import { writeFile } from 'node:fs/promises';
const commit='a8bc2d54ff0ac92e78ff71431b1023eda42bf482';
const names=['african-male-young','asian-male-young','caucasian-male-young','universal-male-young-maxmuscle-averageweight','universal-male-young-maxmuscle-minweight'];
await Promise.all(names.map(async name=> {const url=`https://raw.githubusercontent.com/makehumancommunity/makehuman/${commit}/makehuman/data/targets/macrodetails/${name}.target`;const r=await fetch(url);if(!r.ok)throw new Error(`${name}: ${r.status}`);await writeFile(`assets/source/makehuman/${name}.target`,new Uint8Array(await r.arrayBuffer())); console.log(name);}));
