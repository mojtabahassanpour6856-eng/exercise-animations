/** Deterministic motor trajectory with a fixed-step, critically damped load response. */
export type TimingProfile = 'controlled' | 'original';
export interface MotionSettings { duration?: number; profile?: TimingProfile; loadKg?: number; bodyMassKg?: number }
export interface Tempo { start: number; outward: number; hold: number; returning: number; finish: number; outwardLabel: string; returnLabel: string; naturalFrequency: number }
export function tempoFor(motion:string):Tempo {
  if(motion==='supine-triceps-extension') return {start:.045,outward:.34,hold:.07,returning:.46,finish:.085,outwardLabel:'Lower',returnLabel:'Extend',naturalFrequency:21};
  if(motion==='back-squat'||motion==='goblet-squat') return {start:.055,outward:.40,hold:.065,returning:.39,finish:.09,outwardLabel:'Lower',returnLabel:'Drive up',naturalFrequency:19};
  if(motion==='rdl') return {start:.06,outward:.43,hold:.045,returning:.37,finish:.095,outwardLabel:'Hinge',returnLabel:'Stand',naturalFrequency:19};
  return {start:.045,outward:.29,hold:.085,returning:.50,finish:.08,outwardLabel:motion==='row'?'Pull':motion==='shoulder-press'?'Press':'Lift',returnLabel:'Lower',naturalFrequency:22};
}
export function minimumJerk(t:number):number {
  const u=Math.max(0,Math.min(1,t));return u*u*u*(10+u*(-15+6*u));
}
/** Map an already eased parent joint onto an earlier finishing secondary joint.
 * A second ease-in would concentrate both joints' acceleration into the same
 * instant. This curve starts with the parent and settles with zero first and
 * second derivatives; use it for coordinated wrist, ankle, or other joint turns.
 */
export function coordinatedProgress(progress:number,completeAt=1):number {
  if(!Number.isFinite(progress)||!Number.isFinite(completeAt)||completeAt<=0||completeAt>1)throw new RangeError('Joint progress must be finite and its completion point must be in (0, 1].');
  const u=Math.max(0,Math.min(1,progress/completeAt));
  return 1-(1-u)**3;
}
export function wrapPhase(phase:number):number { const p=phase%1;return p<0?p+1:p; }
export function driveAt(phase:number,tempo:Tempo):number {
  const p=wrapPhase(phase),a=tempo.start,b=a+tempo.outward,c=b+tempo.hold,d=c+tempo.returning;
  if(p<a)return 0;if(p<b)return minimumJerk((p-a)/tempo.outward);if(p<c)return 1;
  if(p<d)return 1-minimumJerk((p-c)/tempo.returning);return 0;
}
export function phaseLabel(motion:string,phase:number):string {
  const t=tempoFor(motion),p=wrapPhase(phase);
  if(p<t.start||p>=1-t.finish)return 'Settle';
  if(p<t.start+t.outward)return t.outwardLabel;
  if(p<t.start+t.outward+t.hold)return 'Transition';return t.returnLabel;
}
const tables=new Map<string,Float64Array>();
const SAMPLES=960;
function integrate(motion:string,duration:number):Float64Array {
  const key=`${motion}:${duration}`;const cached=tables.get(key);if(cached)return cached;
  const tempo=tempoFor(motion),dt=duration/SAMPLES,omega=tempo.naturalFrequency;
  // Unit mass m=1, k=omega^2, c=2*omega. Exact integration under a held target
  // is unconditionally stable and cannot accumulate frame-rate-dependent drift.
  const decay=Math.exp(-omega*dt);let x=0,velocity=0;const table=new Float64Array(SAMPLES);
  for(let cycle=0;cycle<8;cycle++)for(let i=0;i<SAMPLES;i++) {
    if(cycle===7)table[i]=x;
    const target=driveAt((i+.5)/SAMPLES,tempo),error=x-target,c=velocity+omega*error;
    x=target+(error+c*dt)*decay;velocity=(velocity-omega*c*dt)*decay;
  }
  // Bounded cache: arbitrary API durations cannot grow memory indefinitely.
  if(tables.size>=64)tables.delete(tables.keys().next().value!);
  tables.set(key,table);return table;
}
export function movementProgress(motion:string,phase:number,settings:MotionSettings={}):number {
  const p=wrapPhase(phase);
  if(settings.profile==='original')return (1-Math.cos(2*Math.PI*p))/2;
  const duration=settings.duration??4;
  if(!Number.isFinite(duration)||duration<2||duration>8)throw new Error('Motion duration must be between 2 and 8 seconds.');
  const table=integrate(motion,duration),sample=p*SAMPLES,index=Math.floor(sample),t=sample-index;
  // A periodic cubic B-spline is C2 across every table boundary, including the
  // loop seam. Its nonnegative weights preserve the motor's bounds without a
  // clamp that could introduce a kink in velocity or acceleration.
  const at=(i:number)=>table[(i+SAMPLES)%SAMPLES];
  const a=at(index-1),b=at(index),c=at(index+1),d=at(index+2);
  return ((1-t)**3*a+(3*t*t*t-6*t*t+4)*b+(-3*t*t*t+3*t*t+3*t+1)*c+t*t*t*d)/6;
}
export function motionTelemetry(motion:string,phase:number,duration:number) {
  const h=1e-4,s={duration};const current=movementProgress(motion,phase,s);
  const before=movementProgress(motion,phase-h,s),after=movementProgress(motion,phase+h,s);
  return {progress:current,velocity:(after-before)/(2*h*duration),acceleration:(after-2*current+before)/(h*h*duration*duration),label:phaseLabel(motion,phase)};
}
