import '@fontsource-variable/dm-sans';
import '@fontsource-variable/manrope';
import './style.css';
import { createIcons, ArrowUpRight, ArrowDownToLine, Box, Check, ChevronDown, ChevronRight, Dumbbell, FileJson, Focus, Info, Layers, Maximize2, MoveUpRight, Pause, Play, RotateCcw, Search, SlidersHorizontal, Upload, X } from 'lucide';
import { exercises, getExercise } from './data/exercises';
import { ExerciseScene } from './engine/scene';
import { movementProgress, phaseLabel, tempoFor } from './engine/timing';
import { defaultRecipe, parseRecipe } from './engine/recipe';
import { defaultLoadKg } from './physics/load';
import { download, exportGif, exportPng } from './engine/export';
import { muscleNames, type AnimationRecipe, type View, type Background } from './engine/types';

import { gripTechniques } from './engine/grip-technique';

const icons = { ArrowUpRight, ArrowDownToLine, Box, Check, ChevronDown, ChevronRight, Dumbbell, FileJson, Focus, Info, Layers, Maximize2, MoveUpRight, Pause, Play, RotateCcw, Search, SlidersHorizontal, Upload, X };
const refreshIcons = () => createIcons({ icons, attrs: { 'stroke-width': 1.7 } });
let exercise = exercises[0];
let recipe = defaultRecipe(exercise);
let phase = 0, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, speed = 1;
let filter = 'All', query = '';
let abortController: AbortController | undefined;
let lastTime = performance.now();
let scene: ExerciseScene;
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const icon = (name: string) => `<i data-lucide="${name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()}" aria-hidden="true"></i>`;

$('#app').innerHTML = `
<header class="topbar">
  <a class="brand" href="/" aria-label="Form home"><span class="brand-mark"><b></b><b></b><b></b></span>form<span class="brand-dot">.</span></a>
  <span class="brand-description">EXERCISE MOTION STUDIO</span>
  <div class="topbar-right"><a class="text-button" href="/character.html">Character lab ↗</a><a class="text-button" href="/muscles.html">Muscle lab ↗</a><span class="local-status"><span></span>All rendering happens on your device</span><button id="import-recipe" class="text-button">${icon('Upload')} Import recipe</button><input type="file" id="recipe-file" accept=".json,application/json" hidden></div>
</header>
<div class="workspace">
  <aside class="library">
    <div class="library-heading"><span class="eyebrow">YOUR MOVEMENT LIBRARY</span><span class="count">08</span></div>
    <h1>Good form.<br>In motion.</h1>
    <p class="library-intro">One consistent figure.<br>Every movement, made clear.</p>
    <label class="search-box">${icon('Search')}<input id="search" placeholder="Find an exercise" aria-label="Find an exercise"><span>⌕</span></label>
    <div class="filters" aria-label="Filter by muscle area">${['All', 'Arms', 'Shoulders', 'Legs', 'Back'].map(label => `<button class="filter ${label === 'All' ? 'active' : ''}" data-filter="${label}" aria-pressed="${label === 'All'}">${label}</button>`).join('')}</div>
    <div id="exercise-list" class="exercise-list"></div>
    <div class="library-footer">${icon('Layers')}<div><strong>Built to belong together</strong><span>Shared anatomy. Shared equipment.<br>A single visual language.</span></div></div>
  </aside>
  <main>
    <div class="page-heading"><div class="breadcrumb">WORKSPACE <span>/</span> ANIMATION STUDIO</div><span class="version-tag">FORM / 001</span></div>
    <div class="exercise-heading"><div><div id="exercise-category" class="eyebrow"></div><h2 id="exercise-title"></h2></div><button id="save-recipe" class="outline-button">${icon('FileJson')} Save recipe</button></div>
    <div class="studio-layout">
      <div class="preview-column">
        <section class="viewer" aria-label="Exercise preview">
          <div class="viewer-top"><span class="preview-label"><span></span>LIVE PREVIEW</span><div class="viewer-actions"><button id="reset-camera" class="icon-button" aria-label="Reset camera" title="Reset camera">${icon('RotateCcw')}</button><button id="fullscreen" class="icon-button" aria-label="Expand preview" title="Expand preview">${icon('Maximize2')}</button></div></div>
          <div id="canvas-container"></div>
          <div class="viewer-bottom"><span class="figure-label">FIGURE 01 <span> / </span> HUMAN ANATOMY</span><span class="orbit-hint">${icon('Focus')} Drag to explore</span></div>
        </section>
        <div class="player">
          <button id="play" class="play-button" aria-label="${playing ? 'Pause animation' : 'Play animation'}">${icon(playing ? 'Pause' : 'Play')}</button>
          <div class="timeline-wrap"><input id="timeline" class="timeline" type="range" min="0" max="1000" value="0" aria-label="Animation position"><div class="timeline-labels"><span id="elapsed">0.00 s</span><span id="phase-label">SETTLE</span><span id="total-time">4.00 s</span></div></div>
          <button id="speed" class="speed-button" aria-label="Playback speed">1×</button>
        </div>
        <div class="view-strip"><span>CAMERA VIEW</span><div class="view-options">${[['three-quarter', '¾ view'], ['front', 'Front'], ['side', 'Side'], ['back', 'Back']].map(([value, label]) => `<button data-view="${value}" class="view-button ${value === 'three-quarter' ? 'active' : ''}" aria-pressed="${value === 'three-quarter'}">${label}</button>`).join('')}</div></div>
        <section class="physics-panel"><div class="physics-heading"><span class="eyebrow">LOAD & BALANCE</span><label><input id="physics-visible" type="checkbox"> Show path & balance</label></div><div class="physics-readouts"><span>Support margin<strong id="balance-margin">—</strong></span><span>Weight speed<strong id="load-speed">—</strong></span><span>Direction<strong id="load-direction">—</strong></span></div><p id="physics-note">Blue: weight path, travel direction, and combined center of mass. Green: support area and pressure point.</p></section>
        <section class="motion-curve"><div><span class="eyebrow">MOTION TIMING</span><span class="curve-legend"><b></b> Controlled <i></i> Original</span></div><svg id="timing-curve" viewBox="0 0 400 64" preserveAspectRatio="none" aria-label="Comparison of controlled and original motion timing" role="img"></svg><p id="tempo-note"></p></section><section class="movement-notes"><div class="section-caption">THE MOVEMENT <span id="equipment-label"></span></div><p id="exercise-description"></p><p id="grip-technique" class="grip-technique"></p><ol id="exercise-cues"></ol></section>
      </div>
      <aside class="settings" aria-label="Animation settings">
        <div class="settings-heading">${icon('SlidersHorizontal')}<h3>Make it yours</h3><span>01</span></div>
        <section class="setting-section">
          <div class="label-row"><h4>Target muscles</h4><label class="switch"><input id="highlights" type="checkbox" checked aria-label="Highlight target muscles"><span></span></label></div>
          <p class="setting-hint">The focus of every repetition.</p>
          <div id="muscle-chips" class="muscle-chips"></div>
          <div class="muscle-legend"><span></span>Orange indicates the target area</div>
        </section>
        <section class="setting-section">
          <div class="label-row"><label for="duration">Rep duration</label><output id="duration-value">4.0 s</output></div>
          <input id="duration" type="range" min="2" max="8" step="0.2" value="4"><div class="range-labels"><span>2 s · Faster</span><span>8 s · Slower</span></div>
          <div class="label-row range-label"><label for="load" id="load-label">Weight per dumbbell</label><output id="load-value">8 kg</output></div><input id="load" type="range" min="2" max="40" step="1" value="8"><p class="setting-hint">Simulated load · 80 kg figure</p>
          <div class="label-row range-label"><label for="range">Movement range</label><output id="range-value">100%</output></div>
          <input id="range" type="range" min="50" max="100" step="5" value="100"><div class="range-labels"><span>Reduced</span><span>Full motion</span></div>
        </section>
        <section class="setting-section">
          <label class="label-row" for="timing"><h4>Motion profile</h4></label><select id="timing" class="timing-select"><option value="controlled">Controlled · damped response</option><option value="original">Original timing · compare</option></select><p class="setting-hint">Distinct effort and return phases, with a smooth response to the changing load.</p><h4>Background</h4><div class="background-options">${[['studio', 'Studio'], ['white', 'White'], ['transparent', 'Transparent']].map(([value, label]) => `<button class="background-button ${value === 'studio' ? 'active' : ''}" data-background="${value}" aria-pressed="${value === 'studio'}"><span class="swatch ${value}">${value === 'studio' ? icon('Check') : ''}</span>${label}</button>`).join('')}</div>
        </section>
        <section class="export-section">
          <div class="export-title"><h4>Ready for your next project.</h4>${icon('MoveUpRight')}</div><p>Take your movement anywhere.</p>
          <div class="export-fields"><label>FORMAT<select id="format"><option value="gif">Looping GIF</option><option value="png">Still PNG</option></select></label><label>SIZE<select id="size"><option value="512">512 × 512</option><option value="768">768 × 768</option><option value="1024">1024 × 1024</option></select></label></div>
          <button id="export" class="export-button">${icon('ArrowDownToLine')}<span>Export animation</span>${icon('ArrowUpRight')}</button>
          <div id="export-progress" class="export-progress" hidden><progress max="1" value="0"></progress><div><span id="progress-label">Preparing frames…</span><button id="cancel-export">Cancel</button></div></div>
          <div class="export-detail" id="export-detail">50 FPS <span>·</span> SEAMLESS LOOP <span>·</span> NO WATERMARK</div>
        </section>
        <div class="studio-note">${icon('Info')}<p>Every exercise uses the same figure and equipment. Adjust once. Stay consistent.</p></div>
      </aside>
    </div>
    <footer class="main-footer"><span>A clearer way to move.</span><span>DESIGNED FOR REPETITION <span class="orange-dot">●</span></span></footer>
  </main>
</div>
<div id="toast" role="status" aria-live="polite"></div>`;

function renderLibrary() {
  const visible = exercises.filter(e => (filter === 'All' || e.category === filter) && `${e.name} ${e.primary.join(' ')}`.toLowerCase().includes(query));
  $('#exercise-list').innerHTML = visible.length ? visible.map(e => `<button class="exercise-item ${e.id === exercise.id ? 'selected' : ''}" data-exercise="${e.id}" aria-pressed="${e.id === exercise.id}"><span class="exercise-thumbnail" data-thumb="${e.id}">${icon('Dumbbell')}</span><span class="exercise-item-copy"><strong>${e.name}</strong><span>${e.category} <b>·</b> ${e.equipment.includes('barbell') ? 'Barbell' : 'Dumbbell'}</span></span><span class="item-arrow">${icon('ChevronRight')}</span></button>`).join('') : '<div class="empty-state">No exercises found.<br><span>Try a different name or muscle area.</span></div>';
  for (const [id, url] of thumbnails) { const el = document.querySelector<HTMLElement>(`[data-thumb="${id}"]`); if (el) el.innerHTML = `<img src="${url}" alt="" />`; }
  document.querySelectorAll<HTMLButtonElement>('[data-exercise]').forEach(button => button.addEventListener('click', () => selectExercise(button.dataset.exercise!)));
  refreshIcons();
}
let blockedPhase:number|undefined;
function configure() { blockedPhase=undefined; scene?.configure(exercise, recipe); updateSettings(); }
function updateSettings() {
  const barbell=exercise.equipment.includes('barbell');
  $('#load-label').textContent=barbell?'Total barbell weight':exercise.motion==='goblet-squat'?'Dumbbell weight':'Weight per dumbbell';
  const weight=$<HTMLInputElement>('#load');weight.min=barbell?'20':'2';weight.max=barbell?'120':'40';weight.step=barbell?'5':'1';weight.value=String(recipe.loadKg??defaultLoadKg(exercise));
  $('#load-value').textContent=`${recipe.loadKg??defaultLoadKg(exercise)} kg`;
  $('#exercise-title').textContent = exercise.name;
  $('#exercise-category').textContent = `${exercise.category.toUpperCase()} / ${String(exercises.indexOf(exercise) + 1).padStart(2, '0')}`;
  $('#exercise-description').textContent = exercise.description;
  $('#grip-technique').textContent = gripTechniques[exercise.grip].label;
  $('#equipment-label').textContent = exercise.equipment.includes('flat-bench') ? 'DUMBBELLS + FLAT BENCH' : exercise.equipment.includes('incline-bench') ? 'DUMBBELLS + INCLINE BENCH' : exercise.equipment.includes('rack') ? 'BARBELL + SQUAT RACK' : exercise.equipment.includes('barbell') ? 'BARBELL' : 'DUMBBELLS';
  $('#exercise-cues').innerHTML = exercise.cues.map((cue, i) => `<li><span>${String(i + 1).padStart(2, '0')}</span>${cue}</li>`).join('');
  $('#muscle-chips').innerHTML = recipe.primaryMuscles.map(m => `<span class="muscle-chip ${recipe.highlights ? '' : 'muted'}"><span></span>${muscleNames[m]}</span>`).join('');
  $<HTMLInputElement>('#highlights').checked = recipe.highlights;
  $<HTMLInputElement>('#duration').value = String(recipe.duration); $('#duration-value').textContent = `${recipe.duration.toFixed(1)} s`;
  $<HTMLInputElement>('#range').value = String(recipe.range * 100); $('#range-value').textContent = `${Math.round(recipe.range * 100)}%`;
  $('#total-time').textContent = `${recipe.duration.toFixed(2)} s`;
  $<HTMLSelectElement>('#timing').value=recipe.timing??'controlled';
  const curve=(profile:'controlled'|'original')=>Array.from({length:161},(_,i)=>`${i?'L':'M'}${(i/160*396+2).toFixed(2)},${(57-movementProgress(exercise.motion,i/160,{duration:recipe.duration,profile})*50).toFixed(2)}`).join(' ');
  $('#timing-curve').innerHTML=`<path d="M2 57H398" stroke="#dfe4d7"/><path d="${curve('original')}" fill="none" stroke="#b1bba5" stroke-width="1.5" stroke-dasharray="4 4"/><path d="${curve('controlled')}" fill="none" stroke="#d88149" stroke-width="2"/><line id="curve-position" x1="2" x2="2" y1="2" y2="61" stroke="#5f7848" stroke-width="1"/>`;
  const tempo=tempoFor(exercise.motion);$('#tempo-note').textContent=`${(tempo.outward*recipe.duration).toFixed(2)} s ${tempo.outwardLabel.toLowerCase()} · ${(tempo.returning*recipe.duration).toFixed(2)} s ${tempo.returnLabel.toLowerCase()} · cushioned transitions`;
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b => { const active = b.dataset.view === recipe.view; b.classList.toggle('active', active); b.setAttribute('aria-pressed', String(active)); });
  document.querySelectorAll<HTMLButtonElement>('[data-background]').forEach(b => { const active = b.dataset.background === recipe.background; b.classList.toggle('active', active); b.setAttribute('aria-pressed', String(active)); b.querySelector('.swatch')!.innerHTML = active ? icon('Check') : ''; });
  $('.viewer').classList.toggle('transparent', recipe.background === 'transparent');
  refreshIcons();
}
function selectExercise(id: string) {
  exercise = getExercise(id);
  recipe = { ...recipe, exerciseId: id, grip:exercise.grip, primaryMuscles: [...exercise.primary], duration: exercise.duration, loadKg: defaultLoadKg(exercise), view: defaultRecipe(exercise).view };
  phase = 0; configure(); renderLibrary();
  const url = new URL(location.href); url.searchParams.set('exercise', id); history.replaceState(null, '', url);
}
function toast(message: string, error = false) {
  $('#toast').textContent = message; $('#toast').classList.toggle('error', error); $('#toast').classList.add('visible');
  setTimeout(() => $('#toast').classList.remove('visible'), 6000);
}
const thumbnails = new Map<string, string>();
const requested = new URLSearchParams(location.search).get('exercise');
if (requested) { try { exercise = getExercise(requested); recipe = defaultRecipe(exercise); } catch { toast('Exercise not found. Showing incline dumbbell curl.', true); } }
renderLibrary(); updateSettings();
try {
  scene = new ExerciseScene($('#canvas-container'), exercise, recipe);
  scene.ready.catch(error=>{ toast(error.message,true); $<HTMLButtonElement>('#export').disabled=true; });
  scene.renderer.setAnimationLoop((time: number) => {
    const dt = Math.min((time - lastTime) / 1000, .1); lastTime = time;
    if(!scene.human.mesh)return;
    if (playing) phase = (phase + dt * speed / recipe.duration) % 1;
    if(blockedPhase!==phase) {
      try { scene.render(phase);blockedPhase=undefined;if(!abortController)$<HTMLButtonElement>('#export').disabled=false; }
      catch(error) {
        blockedPhase=phase;playing=false;
        $('#play').innerHTML=icon('Play');$('#play').setAttribute('aria-label','Play animation');refreshIcons();
        $<HTMLButtonElement>('#export').disabled=true;
        toast(`Animation paused. ${error instanceof Error?error.message:'Could not validate equipment contact.'}`,true);
      }
    }
    const dynamics=scene.lastDynamics;
    if(dynamics){
      $('#balance-margin').textContent=`${(dynamics.margin*100).toFixed(1)} cm`;
      const load=dynamics.loads[0];$('#load-speed').textContent=`${(load?.velocity.length()??0).toFixed(2)} m/s`;
      $('#load-direction').textContent=!load||load.velocity.length()<.015?'Settled':load.velocity.y>.015?'Rising':load.velocity.y<-.015?'Lowering':'Horizontal';
      $('.physics-panel').classList.toggle('unbalanced',!dynamics.supported);
    }
    $<HTMLInputElement>('#timeline').value = String(phase * 1000);
    $('#phase-label').textContent=recipe.timing==='original'?'ORIGINAL TIMING':phaseLabel(exercise.motion,phase).toUpperCase();
    const cursor=$('#curve-position');cursor?.setAttribute('x1',String(2+phase*396));cursor?.setAttribute('x2',String(2+phase*396));
    $('#timeline').style.setProperty('--progress', `${phase * 100}%`); $('#elapsed').textContent = `${(phase * recipe.duration).toFixed(2)} s`;
  });
} catch (error) {
  $('#canvas-container').innerHTML = '<div class="webgl-error">3D rendering is unavailable.<br><span>Enable hardware acceleration in your browser, then reload.</span></div>';
  $<HTMLButtonElement>('#export').disabled = true;
  toast(error instanceof Error ? error.message : 'Could not start the 3D studio.', true);
}
$('#search').addEventListener('input', e => { query = (e.target as HTMLInputElement).value.toLowerCase().trim(); renderLibrary(); });
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-filter]')) button.addEventListener('click', () => {
  filter = button.dataset.filter!; document.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach(b => { b.classList.toggle('active', b === button); b.setAttribute('aria-pressed', String(b === button)); }); renderLibrary();
});
$('#play').addEventListener('click', () => { playing = !playing; $('#play').innerHTML = icon(playing ? 'Pause' : 'Play'); $('#play').setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation'); refreshIcons(); });
$('#timeline').addEventListener('input', e => { phase = Number((e.target as HTMLInputElement).value) / 1000; });
$('#speed').addEventListener('click', () => { speed = speed === 1 ? .5 : speed === .5 ? 1.5 : 1; $('#speed').textContent = `${speed}×`; });
$('#timing').addEventListener('change', e=>{recipe.timing=(e.target as HTMLSelectElement).value as 'controlled'|'original';configure();});
$('#highlights').addEventListener('change', e => { recipe.highlights = (e.target as HTMLInputElement).checked; configure(); });
$('#physics-visible').addEventListener('change',e=>scene?.setPhysicsVisible((e.target as HTMLInputElement).checked));
$('#load').addEventListener('input',e=>{recipe.loadKg=Number((e.target as HTMLInputElement).value);configure();});
$('#duration').addEventListener('input', e => { recipe.duration = Number((e.target as HTMLInputElement).value); configure(); });
$('#range').addEventListener('input', e => { recipe.range = Number((e.target as HTMLInputElement).value) / 100; configure(); });
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-view]')) button.addEventListener('click', () => { recipe.view = button.dataset.view as View; configure(); scene?.setView(recipe.view); });
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-background]')) button.addEventListener('click', () => { recipe.background = button.dataset.background as Background; configure(); });
$('#reset-camera').addEventListener('click', () => scene?.setView(recipe.view));
$('#fullscreen').addEventListener('click', async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await $('.viewer').requestFullscreen(); } catch { toast('Fullscreen is not available in this browser.', true); } });
$('#save-recipe').addEventListener('click', () => { download(new Blob([JSON.stringify(recipe, null, 2)], { type: 'application/json' }), `${exercise.id}.json`); toast('Recipe saved. Import it to recreate this animation.'); });
$('#import-recipe').addEventListener('click', () => $<HTMLInputElement>('#recipe-file').click());
$('#recipe-file').addEventListener('change', async e => {
  const input = e.target as HTMLInputElement;
  try { const file = input.files?.[0]; if (!file) return; if (file.size > 100000) throw new Error('Recipe files must be smaller than 100 KB.'); recipe = parseRecipe(JSON.parse(await file.text())); exercise = getExercise(recipe.exerciseId); phase = 0; configure(); renderLibrary(); toast('Recipe loaded. Your animation is ready.'); }
  catch (error) { toast(error instanceof Error ? error.message : 'Could not read this recipe.', true); }
  finally { input.value = ''; }
});
$('#format').addEventListener('change', () => {
  const gif = $<HTMLSelectElement>('#format').value === 'gif'; $('#export span').textContent = gif ? 'Export animation' : 'Export still';
  $('#export-detail').textContent = gif ? '50 FPS · SEAMLESS LOOP · NO WATERMARK' : 'CURRENT POSE · PNG · NO WATERMARK';
});
$('#cancel-export').addEventListener('click', () => abortController?.abort());
$('#export').addEventListener('click', async () => {
  const button = $<HTMLButtonElement>('#export'); if (button.disabled) return;
  const format = $<HTMLSelectElement>('#format').value, size = Number($<HTMLSelectElement>('#size').value);
  const exportedExercise = exercise, exportedRecipe = { ...recipe, primaryMuscles: [...recipe.primaryMuscles] };
  button.disabled = true; abortController = new AbortController();
  $('#export-progress').hidden = false; $<HTMLProgressElement>('#export-progress progress').value = 0; $('#progress-label').textContent = 'Preparing frames…';
  try {
    const blob = format === 'gif' ? await exportGif(exportedExercise, exportedRecipe, { size, fps: 50, signal: abortController.signal, onProgress: progress => { $<HTMLProgressElement>('#export-progress progress').value = progress; $('#progress-label').textContent = `Rendering your loop… ${Math.round(progress * 100)}%`; } }, scene) : await exportPng(exportedExercise, exportedRecipe, size, phase, scene);
    download(blob, `${exportedExercise.id}-${size}.${format}`); toast(`${format === 'gif' ? 'Looping animation' : 'Still image'} exported. Ready to use.`);
  } catch (error) { if (error instanceof Error && error.name === 'AbortError') toast('Export canceled.'); else toast(error instanceof Error ? error.message : 'Export failed. Please try again.', true); }
  finally { button.disabled = blockedPhase!==undefined; $('#export-progress').hidden = true; abortController = undefined; }
});

// One reusable offscreen renderer supplies every library thumbnail.
setTimeout(async () => {
  if (!scene) return;
  const container = document.createElement('div'); container.style.cssText = 'position:fixed;left:-10000px;width:140px;height:140px'; document.body.append(container);
  let thumbnailScene: ExerciseScene | undefined;
  try {
    thumbnailScene = new ExerciseScene(container, exercises[0], defaultRecipe(exercises[0]), false);
    await thumbnailScene.ready;
    thumbnailScene.renderer.setPixelRatio(1); thumbnailScene.resize();
    for (const e of exercises) {
      thumbnailScene.configure(e, defaultRecipe(e)); thumbnailScene.render(.35);
      thumbnails.set(e.id, thumbnailScene.renderer.domElement.toDataURL('image/png'));
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    renderLibrary();
  } catch { /* Thumbnails are optional; the library retains accessible icons. */ }
  finally { thumbnailScene?.dispose(); container.remove(); }
}, 250);

window.addEventListener('pagehide', () => { abortController?.abort(); scene?.dispose(); });
// Supported integration API for embedding, scripted rendering, and batch generation.
export { ExerciseScene, exportGif, exportPng, exercises, getExercise, defaultRecipe, parseRecipe };
export type { AnimationRecipe };
