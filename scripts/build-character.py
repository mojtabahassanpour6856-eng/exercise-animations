"""Reproducible CC0 asset bake. Pure Python; no MakeHuman application code is used."""
from pathlib import Path
import collections, hashlib, json, math, struct

ROOT=Path(__file__).resolve().parent.parent
PROFILE=json.loads((ROOT/'assets/character-profile.json').read_text())
SRC=ROOT/'assets/source/makehuman'
OUT=ROOT/'src/character/generated'; OUT.mkdir(parents=True, exist_ok=True)
verts=[]; faces=[]; group=''
for line in (SRC/'base.obj').read_text().splitlines():
    if line.startswith('v '): verts.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('g '): group=line[2:]
    elif line.startswith('f ') and group=='body':
        face=list(dict.fromkeys(int(x.split('/')[0])-1 for x in line.split()[1:]))
        if len(face)>=3: faces.append(face)
for name, weight in [('african-male-young',1/3),('asian-male-young',1/3),('caucasian-male-young',1/3),('universal-male-young-maxmuscle-averageweight',.75),('universal-male-young-maxmuscle-minweight',.25)]:
    for line in (SRC/(name+'.target')).read_text().splitlines():
        fields=line.split()
        if len(fields)==4 and not fields[0].startswith('#'):
            idx=int(fields[0]); delta=[float(n) for n in fields[1:]]
            verts[idx]=[v+weight*d for v,d in zip(verts[idx],delta)]
r=json.loads((SRC/'default.mhskel').read_text())
w=json.loads((SRC/'default_weights.mhw').read_text())['weights']
def average(points): return [sum(v[i] for v in points)/len(points) for i in range(3)]
def source_joint(bone, end='head'): return average([verts[v] for v in r['joints'][r['bones'][bone][end]]])
used=sorted({i for f in faces for i in f}); ground=min(verts[i][1] for i in used); top=max(verts[i][1] for i in used)
scale=PROFILE['heightMeters']/(top-ground)
hip=average([source_joint('upperleg01.L'),source_joint('upperleg01.R')]); zoffset=hip[2]
def normalize(v): return [v[0]*scale,(v[1]-ground)*scale,(v[2]-zoffset)*scale]
verts=[normalize(v) for v in verts]
def joint(bone,end='head'): return average([verts[v] for v in r['joints'][r['bones'][bone][end]]])
hip=average([joint('upperleg01.L'),joint('upperleg01.R')])
landmarks={'hip':hip}
for side,label in [('R','left'),('L','right')]:
    landmarks[label+'Arm']=[joint('upperarm01.'+side),joint('lowerarm01.'+side),joint('wrist.'+side)]
    landmarks[label+'Leg']=[joint('upperleg01.'+side),joint('lowerleg01.'+side),joint('foot.'+side)]
bones=[{'name':'pelvis','head':hip},{'name':'torso','head':hip},{'name':'head','head':joint('neck01')}]
for side,label in [('R','left'),('L','right')]:
    for name,key,part in [('upperArm',label+'Arm',0),('forearm',label+'Arm',1),('hand',label+'Arm',2),('thigh',label+'Leg',0),('shin',label+'Leg',1),('foot',label+'Leg',2)]:
        bone={'name':label+name[0].upper()+name[1:],'head':landmarks[key][part]}
        if part<2: bone['tail']=landmarks[key][part+1]
        bones.append(bone)
for side,label in [('R','left'),('L','right')]:
    for finger in range(1,6):
        for segment in range(1,4):
            name=f'finger{finger}-{segment}.{side}'
            bones.append({'name':name,'head':joint(name),'tail':joint(name,'tail'),'hand':label+'Hand','parentFinger':f'finger{finger}-{segment-1}.{side}' if segment>1 else None,'finger':finger,'segment':segment})
ids={b['name']:i for i,b in enumerate(bones)}
def remap(name):
    if name.startswith('finger'): return name
    side='right' if name.endswith('.L') else 'left'
    for prefix,part in [('upperarm','UpperArm'),('lowerarm','Forearm'),('wrist','Hand'),('metacarpal','Hand'),('upperleg','Thigh'),('lowerleg','Shin'),('foot','Foot'),('toe','Foot')]:
        if name.startswith(prefix): return side+part
    if name.startswith(('root','pelvis','spine05')): return 'pelvis'
    if name.startswith(('spine','clavicle','shoulder','breast','neck')): return 'torso'
    return 'head'
weights=[collections.defaultdict(float) for v in verts]
for name, entries in w.items():
    idx=ids[remap(name)]
    for vertex,weight in entries: weights[vertex][idx]+=weight
# Compact to the continuous body surface; all helper geometry stays out of runtime.
indexMap={old:new for new,old in enumerate(used)}
positions=[verts[i] for i in used]; weights=[dict(weights[i]) for i in used]
# Expand muscle bellies radially around the existing bones. Skin-weight blending
# keeps the sculpt continuous, and the smooth taper preserves wrists and knees.
fullness=PROFILE.get('muscleFullness',{})
for p, influences in zip(positions,weights):
    displacement=[0.,0.,0.]
    for bone_id,influence in influences.items():
        bone=bones[bone_id]; name=bone['name']
        region=next((region for part,region in [('UpperArm','upperArms'),('Forearm','forearms'),('Thigh','thighs'),('Shin','calves')] if name.endswith(part)),None)
        if region is None or 'tail' not in bone: continue
        head=bone['head']; axis=[b-a for a,b in zip(head,bone['tail'])]
        length_sq=sum(a*a for a in axis)
        t=sum((v-h)*a for v,h,a in zip(p,head,axis))/length_sq
        belly=math.sin(math.pi*max(0.,min(1.,t)))**2
        amount=fullness.get(region,0)*belly
        if region=='upperArms':
            amount+=fullness.get('shoulders',0)*math.exp(-((t-.04)/.24)**2)
        for d in range(3): displacement[d]+=(p[d]-head[d]-t*axis[d])*amount*influence
    for d in range(3): p[d]+=displacement[d]
    torso=influences.get(ids['torso'],0)
    upper=math.exp(-((p[1]-1.365)/.125)**2)*torso*fullness.get('upperTorso',0)
    p[0]*=1+upper
    p[2]*=1+upper
# Subtle anatomical relief is sculpted into the continuous torso, never attached as meshes.
def gaussian(x,y,cx,cy,sx,sy): return math.exp(-((x-cx)/sx)**2-((y-cy)/sy)**2)
refine=PROFILE['surfaceRefinement']
for p in positions:
    x,y,z=p; ax=abs(x)
    if 1.00<y<1.51 and z>.025 and ax<.235:
        front=max(0,min(1,(z-.025)/.04))
        displacement=refine['pectoralVolume']*gaussian(ax,y,.086,1.377,.08,.060)
        displacement-=refine['pectoralCrease']*gaussian(ax,y,.080,1.320,.074,.010)
        for row in [1.265,1.199,1.136]: displacement+=refine['abdominalRelief']*gaussian(ax,y,.035,row,.029,.031)
        displacement-=refine['lineaAlbaDepth']*gaussian(x,y,0,1.21,.010,.16)
        p[2]+=front*displacement

faces=[[indexMap[i] for i in face] for face in faces]
def blend_weights(items):
    out=collections.defaultdict(float)
    for item,weight in items:
        for key,val in item.items(): out[key]+=val*weight
    return dict(out)
# One Catmull-Clark pass retains the original anatomical surface and smooths silhouettes.
face_points=[average([positions[i] for i in f]) for f in faces]
face_weights=[blend_weights([(weights[i],1/len(f)) for i in f]) for f in faces]
edges={}; vertex_faces=[[] for p in positions]; vertex_edges=[[] for p in positions]
for fi,face in enumerate(faces):
    for vi,a in enumerate(face):
        b=face[(vi+1)%len(face)]; key=tuple(sorted((a,b)))
        if key not in edges: edges[key]=[]
        edges[key].append(fi); vertex_faces[a].append(fi)
for key in edges:
    for a in key: vertex_edges[a].append(key)
new_positions=[];new_weights=[]
for i,p in enumerate(positions):
    boundary=[e for e in vertex_edges[i] if len(edges[e])==1]
    if len(boundary)>=2:
        neighbors=[e[0] if e[1]==i else e[1] for e in boundary]
        new_positions.append([.75*p[d]+.25*sum(positions[j][d] for j in neighbors)/len(neighbors) for d in range(3)])
    elif vertex_faces[i]:
        n=len(vertex_faces[i]); f=average([face_points[j] for j in vertex_faces[i]]); mid=average([average([positions[a],positions[b]]) for a,b in vertex_edges[i]])
        new_positions.append([(f[d]+2*mid[d]+(n-3)*p[d])/n for d in range(3)])
    else: new_positions.append(p)
    new_weights.append(weights[i])
edge_ids={}
for key,fs in edges.items():
    a,b=key; edge_ids[key]=len(new_positions)
    if len(fs)==2:
        new_positions.append(average([positions[a],positions[b],face_points[fs[0]],face_points[fs[1]]]))
        new_weights.append(blend_weights([(weights[a],.25),(weights[b],.25),(face_weights[fs[0]],.25),(face_weights[fs[1]],.25)]))
    else:
        new_positions.append(average([positions[a],positions[b]]));new_weights.append(blend_weights([(weights[a],.5),(weights[b],.5)]))
face_offset=len(new_positions);new_positions+=face_points;new_weights+=face_weights
indices=[]
for fi,face in enumerate(faces):
    for i,a in enumerate(face):
        b=edge_ids[tuple(sorted((a,face[(i+1)%len(face)])))]; c=face_offset+fi; d=edge_ids[tuple(sorted((a,face[i-1])))]
        indices += [a,b,c,a,c,d]
skin_indices=[]; skin_weights=[]; unweighted=0
for weight in new_weights:
    best=sorted(weight.items(),key=lambda p:-p[1])[:4]
    total=sum(w for _,w in best)
    if total<=0: best=[(0,1)];total=1;unweighted+=1
    best+=[(0,0)]*(4-len(best));skin_indices += [i for i,w in best];skin_weights += [w/total for i,w in best]
chunks=[]; layout={};offset=0
for name,fmt,data in [('position','f',[v for p in new_positions for v in p]),('skinIndex','H',skin_indices),('skinWeight','f',skin_weights),('index','I',indices)]:
    chunk=struct.pack('<'+fmt*len(data),*data);layout[name]={'offset':offset,'length':len(data),'type':fmt};chunks.append(chunk);offset+=len(chunk)
blob=b''.join(chunks);(OUT/'figure.bin').write_bytes(blob)
meta={'version':PROFILE['version'],'sourceCommit':'a8bc2d54ff0ac92e78ff71431b1023eda42bf482','license':'CC0-1.0','height':PROFILE['heightMeters'],'vertices':len(new_positions),'triangles':len(indices)//3,'bones':bones,'rest':landmarks,'layout':layout,'bytes':len(blob),'sha256':hashlib.sha256(blob).hexdigest(),'unweightedVertices':unweighted,'sourceVertices':len(positions),'sourceFaces':len(faces),'eyes':[joint('eye.L'),joint('eye.R')]}
(OUT/'figure.json').write_text(json.dumps(meta,indent=2)+'\n')
print(json.dumps({k:v for k,v in meta.items() if k not in ['bones','layout']},indent=2))
