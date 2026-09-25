import '@fontsource-variable/dm-sans';
import '@fontsource-variable/manrope';
import './lab.css';
import { muscleGroups,muscleNames,muscleDetails,normalizeMuscles,type Muscle } from './groups';
import { highlightMetadata } from './atlas';
import { MuscleViewer } from './viewer';
import { highlightRecipe,parseHighlightRecipe } from './recipe';
import { renderHighlightedForm,type HighlightView,type HighlightBackground } from './form';
import type { ReviewPose } from '../character/review-poses';

const $=<T extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<T>(s)!;
const sections: [string,Muscle[]][]=[['Arms & shoulders',['biceps','triceps','deltoids']],['Torso',['chest','back','lats','abs']],['Legs',['glutes','quads','hamstrings','calves']]];
$('#muscle-lab').innerHTML=`
<header><a class="logo" href="/">form<span>.</span></a><span class="divider"></span><span class="project">MUSCLE DEVELOPMENT</span><nav><a href="/character.html">Character lab ↗</a><a href="/">Animation studio ↗</a></nav></header>
<main><div class="intro"><div><span class="eyebrow">FOUNDATION / 02</span><h1>Make the target clear.</h1><p>One shared figure. A precise, repeatable layer of muscle highlights.</p></div><div class="version"><span>MUSCLE ATLAS</span><strong>v${highlightMetadata.version}</strong><small>Figure v${highlightMetadata.characterVersion}</small></div></div>
<div class="workspace"><div class="review"><section class="stage"><div class="stage-top"><span><i></i> LIVE MUSCLE REVIEW</span><span id="selection-count" aria-live="polite"></span></div><div id="muscle-viewport"></div><div class="view-labels"><span id="front-label">FRONT</span><span id="back-label">BACK</span></div><div class="stage-bottom"><span id="legend"><i></i> Orange marks the selected surfaces</span><div class="angles" aria-label="Review angle"><button data-angle="0" aria-pressed="true">Front / back</button><button data-angle="0.65" aria-pressed="false">¾ views</button><button data-angle="1.5708" aria-pressed="false">Sides</button></div></div><div id="loading">Loading the figure and muscle atlas…</div></section>
<section class="review-controls"><label for="pose">REVIEW POSE<select id="pose"><option value="neutral">Neutral stance</option><option value="rest">Bind pose</option><option value="elbow">Elbow flexion</option><option value="overhead">Overhead reach</option><option value="squat">Deep squat</option></select></label><label class="mask-control"><input type="checkbox" id="mask-only"><span>Inspect mask boundaries<small>White = selected · Black = unselected</small></span></label></section>
<section class="selected-panel"><div class="section-heading"><span class="eyebrow">SELECTED SURFACES</span><span id="coverage"></span></div><div id="selection-details"></div></section>
<section class="api-panel"><div><span class="eyebrow">THE REUSABLE FUNCTION</span><h2>Muscle groups in. Highlighted form out.</h2><p>The same highlighting layer powers this review and every exercise.</p></div><pre><code id="api-example"></code></pre><div class="api-links"><a href="/docs/highlighting.md" target="_blank">API & acceptance criteria ↗</a><button id="save-recipe">Save selection JSON ↓</button><button id="import-recipe">Import selection ↑</button><input type="file" id="recipe-file" accept=".json,application/json" hidden></div></section></div>
<aside><section><div class="section-heading"><h2>Choose muscle groups</h2><span class="count">11</span></div><p class="hint">Combine groups, or inspect one on its own.</p><div class="presets"><button data-preset="front">Front groups</button><button data-preset="back">Back groups</button><button data-preset="all">All</button><button data-preset="none">Clear</button></div>${sections.map(([name,ids])=>`<fieldset><legend>${name}</legend>${ids.map(id=>`<div class="muscle-row"><label><input type="checkbox" value="${id}" data-muscle="${id}"><span>${muscleNames[id]}<small>${muscleDetails[id].anatomy}</small></span></label><button data-only="${id}" aria-label="Isolate ${muscleNames[id]}">Only</button></div>`).join('')}</fieldset>`).join('')}</section>
<section class="export-panel"><span class="eyebrow">A FORM YOU CAN REUSE</span><h2>Export the selection.</h2><div class="export-fields"><label for="export-view">View<select id="export-view"><option value="front">Front</option><option value="back">Back</option><option value="three-quarter">¾ view</option><option value="side">Side</option></select></label><label for="background">Background<select id="background"><option value="transparent">Transparent</option><option value="white">White</option><option value="studio">Studio</option></select></label></div><button id="export-png" class="primary">Export highlighted form <span>↓</span></button><p class="export-note">PNG · 768 × 768 · Current pose</p></section></aside></div>
<footer><span>Form / Muscle lab</span><span>Versioned surface map · Shared across every exercise</span></footer><div id="toast" role="status" hidden></div></main>`;
let selected:Muscle[]=['biceps'], pose:ReviewPose='neutral',angle=0;
const viewer=new MuscleViewer($('#muscle-viewport'));
const refresh=()=> {
  selected=normalizeMuscles(selected);
  document.querySelectorAll<HTMLInputElement>('[data-muscle]').forEach(input=>input.checked=selected.includes(input.value as Muscle));
  $('#selection-count').textContent=`${selected.length} ${selected.length===1?'GROUP':'GROUPS'} SELECTED`;
  $('#coverage').textContent=selected.length?'Left + right surfaces':'';
  $('#selection-details').innerHTML=selected.length?selected.map(id=>`<article><span class="dot"></span><div><h3>${muscleNames[id]} <small>${muscleDetails[id].view==='both'?'FRONT + BACK':muscleDetails[id].view.toUpperCase()}</small></h3><p>${muscleDetails[id].description}</p></div></article>`).join(''):'<p class="empty">No groups selected. The figure is neutral gray.</p>';
  const mask=$<HTMLInputElement>('#mask-only').checked;
  $('#legend').innerHTML=mask?'White marks the selected surfaces':'<i></i> Orange marks the selected surfaces';
  $('#api-example').textContent=`const form = await createHighlightedForm(\n  ${JSON.stringify(selected)},\n  { pose: '${pose}' }\n);\nscene.add(form.group);`;
  viewer.update(selected,pose,mask,angle);
};
for(const input of document.querySelectorAll<HTMLInputElement>('[data-muscle]'))input.onchange=()=>{selected=Array.from(document.querySelectorAll<HTMLInputElement>('[data-muscle]:checked'),i=>i.value as Muscle);refresh();};
for(const button of document.querySelectorAll<HTMLButtonElement>('[data-only]'))button.onclick=()=>{selected=[button.dataset.only as Muscle];$<HTMLSelectElement>('#export-view').value=muscleDetails[selected[0]].view==='back'?'back':'front';refresh();};
for(const button of document.querySelectorAll<HTMLButtonElement>('[data-preset]'))button.onclick=()=>{const preset=button.dataset.preset;selected=preset==='none'?[]:muscleGroups.filter(id=>preset==='all'||muscleDetails[id].view===preset||muscleDetails[id].view==='both');refresh();};
$('#pose').onchange=()=>{pose=$<HTMLSelectElement>('#pose').value as ReviewPose;refresh();};
$('#mask-only').onchange=refresh;
for(const button of document.querySelectorAll<HTMLButtonElement>('[data-angle]'))button.onclick=()=>{
  angle=Number(button.dataset.angle);document.querySelectorAll('[data-angle]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  $('#front-label').textContent=angle===0?'FRONT':angle<1?'FRONT ¾':'LEFT SIDE';$('#back-label').textContent=angle===0?'BACK':angle<1?'BACK ¾':'RIGHT SIDE';refresh();
};
let toastTimer:ReturnType<typeof setTimeout>;
const toast=(message:string)=>{clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').hidden=false;toastTimer=setTimeout(()=>$('#toast').hidden=true,5000);};
const download=(blob:Blob,name:string)=>{const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);};
const recipe=()=>({...highlightRecipe(selected),pose,view:$<HTMLSelectElement>('#export-view').value as HighlightView,background:$<HTMLSelectElement>('#background').value as HighlightBackground});
$('#save-recipe').onclick=()=>download(new Blob([JSON.stringify(recipe(),null,2)+'\n'],{type:'application/json'}),'highlighted-form.json');
$('#import-recipe').onclick=()=>$<HTMLInputElement>('#recipe-file').click();
$('#recipe-file').onchange=async()=>{
  const input=$<HTMLInputElement>('#recipe-file'),file=input.files?.[0];if(!file)return;
  try{const request=parseHighlightRecipe(JSON.parse(await file.text()));selected=request.muscles;pose=request.pose;$<HTMLSelectElement>('#pose').value=pose;$<HTMLSelectElement>('#export-view').value=request.view;$<HTMLSelectElement>('#background').value=request.background;refresh();toast('Selection restored.');}catch(error){toast(error instanceof Error?error.message:'Could not import selection.');}finally{input.value='';}
};
$('#export-png').onclick=async()=>{
  const button=$<HTMLButtonElement>('#export-png'),request=recipe();button.disabled=true;button.textContent='Rendering form…';
  try{const blob=await renderHighlightedForm(request.muscles,{...request,size:768});download(blob,`form-${request.muscles.join('-')||'neutral'}-${request.view}.png`);toast('Highlighted form exported.');}catch(error){toast(error instanceof Error?error.message:'Could not export form.');}finally{button.disabled=false;button.innerHTML='Export highlighted form <span>↓</span>';}
};
refresh();viewer.ready.then(()=>$('#loading').hidden=true).catch(error=>$('#loading').textContent=error.message);
window.addEventListener('pagehide',()=>viewer.dispose());
