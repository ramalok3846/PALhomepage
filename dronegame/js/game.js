import * as THREE from 'three';
const DGI=window.DGI||(window.DGI={x:0,y:0,z:0,yaw:0,boost:false,drop:false,brake:false,active:false});
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {Sky} from 'three/addons/objects/Sky.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const $=id=>document.getElementById(id);
const rnd=(a,b)=>a+Math.random()*(b-a);
function logMsg(t){const l=$('log');const d=document.createElement('div');d.textContent=`[${fmtT(simTime)}] ${t}`;l.prepend(d);while(l.children.length>7)l.lastChild.remove();}
const fmtT=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');
function loadMsg(a,b){ $('ltxt').textContent=a; if(b!==undefined)$('lsub').textContent=b; }

// ===== geo =====
let LAT0=35.1749, LON0=128.1411;       // 진주시 충무공동(혁신도시)
let KX=111320*Math.cos(LAT0*Math.PI/180), KZ=110574; function setOrigin(a,b){LAT0=a;LON0=b;KX=111320*Math.cos(a*Math.PI/180);}
const w2ll=(x,z)=>[LAT0-z/KZ, LON0+x/KX];
const ll2w=(lat,lon)=>[(lon-LON0)*KX, (LAT0-lat)*KZ];
function lonlat2tile(lon,lat,z){const n=2**z;const r=lat*Math.PI/180;return [(lon+180)/360*n,(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*n];}
function loadImg(url){return new Promise(res=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>res(i);i.onerror=()=>res(null);i.src=url;});}
let LIMIT=980, RADIUS=2000;

// ===== renderer / scene =====
let QSEL='auto'; try{ QSEL=localStorage.getItem('dg_quality')||'auto'; }catch(e){}
const weakGPU=(()=>{ try{ const g=document.createElement('canvas').getContext('webgl'), x=g.getExtension('WEBGL_debug_renderer_info'), n=x?String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)):''; const l=g.getExtension('WEBGL_lose_context'); if(l) l.loseContext();
  return /Intel(?!.*Arc)|UHD|Iris|SwiftShader|llvmpipe|Basic Render|Mali|Adreno|Vega \d\b|Radeon\(TM\) Graphics/i.test(n)||(navigator.hardwareConcurrency||8)<=4; }catch(e){ return false; } })();
//          resolution cap, shadow map (0 = off), shadow refresh interval (frames), shadow half-width, cloud puffs, blurred panels
const PRESETS={ low:{pr:.85,sm:0,every:0,box:0,puffs:2,blur:false}, mid:{pr:1,sm:1024,every:4,box:230,puffs:4,blur:false}, high:{pr:2,sm:4096,every:1,box:380,puffs:99,blur:true} };
const presetName=()=>QSEL==='auto'?(weakGPU?'low':'high'):QSEL;
let Q=PRESETS[presetName()]||PRESETS.high, resScale=1;
const renderer=new THREE.WebGLRenderer({canvas:$('c'),antialias:presetName()==='high',logarithmicDepthBuffer:false,powerPreference:'high-performance'});
const basePR=()=>QSEL==='auto'&&weakGPU?Math.min(devicePixelRatio,1):Math.min(devicePixelRatio,Q.pr);
renderer.setPixelRatio(basePR());
renderer.setSize(innerWidth,innerHeight);
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=0.5;
const scene=new THREE.Scene();
scene.fog=new THREE.Fog(0xbfd8ee,900,4500);
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,1,40000);
camera.position.set(-600,520,800);
const controls=new OrbitControls(camera,renderer.domElement);
controls.enableDamping=true; controls.maxPolarAngle=Math.PI*0.49; controls.maxDistance=9000; controls.minDistance=5;

const sky=new Sky(); sky.scale.setScalar(30000); scene.add(sky);
const su=sky.material.uniforms; su.turbidity.value=3.5; su.rayleigh.value=1.5; su.mieCoefficient.value=0.004; su.mieDirectionalG.value=0.85;
const sunVec=new THREE.Vector3();
const hemi=new THREE.HemisphereLight(0xbfdfff,0x55603f,0.8); scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff2dd,3); sun.castShadow=true; sun.shadow.mapSize.set(4096,4096);
Object.assign(sun.shadow.camera,{left:-380,right:380,top:380,bottom:-380,near:10,far:2500}); sun.shadow.bias=-0.0005; sun.shadow.normalBias=0.6;
scene.add(sun,sun.target);
function setSun(el){
  const phi=THREE.MathUtils.degToRad(90-el),th=THREE.MathUtils.degToRad(150);
  sunVec.setFromSphericalCoords(1,phi,th); su.sunPosition.value.copy(sunVec);
  const k=Math.min(1,el/25); sun.intensity=.6+2.6*k; sun.color.setHSL(.09+.03*k,.7-.5*k,.6+.3*k); hemi.intensity=.35+.55*k;
  scene.fog.color.setHSL(.58,.35,.45+.3*k);
}

// ===== ground state =====
let satCtx=null, satInfo=null, elev=null, groundMesh=null, bmesh=null, binfo=[], safeY=120;
function groundH(x,z){
  if(!elev) return 0;
  const [lat,lon]=w2ll(x,z); const [tx,ty]=lonlat2tile(lon,lat,elev.z);
  const px=(tx-elev.tx0)*256-.5, py=(ty-elev.ty0)*256-.5;
  const x0=Math.max(0,Math.min(elev.W-2,Math.floor(px))), y0=Math.max(0,Math.min(elev.H-2,Math.floor(py)));
  const fx=Math.min(1,Math.max(0,px-x0)), fy=Math.min(1,Math.max(0,py-y0));
  const d=elev.d, W=elev.W, h=(i,j)=>d[(j*W+i)];
  return (h(x0,y0)*(1-fx)*(1-fy)+h(x0+1,y0)*fx*(1-fy)+h(x0,y0+1)*(1-fx)*fy+h(x0+1,y0+1)*fx*fy)-elev.h0;
}
function satColor(x,z,out){
  if(!satCtx){return out.setRGB(.5,.5,.5);}
  const px=Math.round(x/satInfo.mpp+satInfo.cpx), py=Math.round(z/satInfo.mpp+satInfo.cpy);
  const d=satCtx.getImageData(Math.max(0,Math.min(satInfo.size-1,px)),Math.max(0,Math.min(satInfo.size-1,py)),1,1).data;
  return out.setRGB(d[0]/255,d[1]/255,d[2]/255,THREE.SRGBColorSpace);
}

// ===== ground: satellite texture + DEM mesh (height map, craters, damage overlay, water mask) =====
let gInfo=null, hm=null, hm0=null, dmgCv=null, dmgCtx=null, dmgTex=null, dmgMesh=null, dmgDirty=false, waterHeur=null, waterMask=null;
const WS=1024, DS=matchMedia('(pointer:coarse)').matches?1024:2048;
const ruinLayer=L.layerGroup();
function terrainY(x,z){
  if(!hm) return groundH(x,z);
  const n=gInfo.N, fx=(x-gInfo.x0)/gInfo.W*n, fz=(z-gInfo.z0)/gInfo.W*n;
  if(fx<0||fz<0||fx>=n||fz>=n) return groundH(x,z);
  const i=Math.floor(fx), j=Math.floor(fz), a=fx-i, b=fz-j, s=n+1;
  return hm[j*s+i]*(1-a)*(1-b)+hm[j*s+i+1]*a*(1-b)+hm[(j+1)*s+i]*(1-a)*b+hm[(j+1)*s+i+1]*a*b;
}
// ---- water mask (OSM water polygons + satellite colour heuristic - building footprints) ----
let waterWays=[], waterHoles=[];
function isWater(x,z){
  if(!waterMask||!gInfo) return false;
  const px=Math.floor((x-gInfo.x0)/gInfo.W*WS), pz=Math.floor((z-gInfo.z0)/gInfo.W*WS);
  if(px<0||pz<0||px>=WS||pz>=WS) return false;
  return waterMask[pz*WS+px]===1;
}
function rebuildWater(){
  if(!gInfo) return 0;
  const c=rebuildWater.c||(rebuildWater.c=document.createElement('canvas')); c.width=c.height=WS;
  const g=c.getContext('2d',{willReadFrequently:true});
  g.fillStyle='#000'; g.fillRect(0,0,WS,WS);
  if(waterHeur){ const im=g.createImageData(WS,WS); for(let i=0;i<WS*WS;i++){ if(waterHeur[i]){im.data[i*4]=im.data[i*4+1]=im.data[i*4+2]=255;} im.data[i*4+3]=255; } g.putImageData(im,0,0); }
  const W2=(x,z)=>[(x-gInfo.x0)/gInfo.W*WS,(z-gInfo.z0)/gInfo.W*WS];
  const poly=(pts,col)=>{ g.fillStyle=col; g.beginPath(); pts.forEach((p,i)=>{const [u,v]=W2(p[0],p[1]); i?g.lineTo(u,v):g.moveTo(u,v);}); g.closePath(); g.fill(); };
  for(const w of waterWays) poly(w,'#fff');
  for(const w of waterHoles) poly(w,'#000');
  for(const b of binfo) if(b.pts) poly(b.pts,'#000');
  const d=g.getImageData(0,0,WS,WS).data, m=new Uint8Array(WS*WS); let cnt=0;
  for(let i=0;i<WS*WS;i++) if(d[i*4]>127){m[i]=1;cnt++;}
  waterMask=m; return cnt;
}
// ---- damage overlay painted on the 3D ground (+ mirrored on the Leaflet map) ----
const D2=(x,z)=>[(x-gInfo.x0)/gInfo.W*DS,(z-gInfo.z0)/gInfo.W*DS];
function paintRuin(b){
  if(!dmgCtx||b.painted||!b.pts) return; b.painted=true; const g=dmgCtx;
  g.save(); g.globalAlpha=.97; g.fillStyle='#6a6358'; g.beginPath();
  b.pts.forEach((p,i)=>{const [u,v]=D2(p[0],p[1]); i?g.lineTo(u,v):g.moveTo(u,v);}); g.closePath(); g.fill();
  g.fillStyle='#2e2924'; g.globalAlpha=.55; const [cu,cv2]=D2(b.x,b.z), rr=Math.max(1.5,Math.sqrt(b.area)/2/gInfo.W*DS);
  for(let k=0;k<7;k++){ g.beginPath(); g.arc(cu+(Math.random()-.5)*rr*1.4,cv2+(Math.random()-.5)*rr*1.4,rr*(.15+Math.random()*.3),0,7); g.fill(); }
  g.restore(); dmgDirty=true;
  try{ L.polygon(b.pts.map(p=>w2ll(p[0],p[1])),{color:'#2b2520',weight:1,fillColor:'#4a4036',fillOpacity:.93,interactive:false}).addTo(ruinLayer); }catch(e){}
}
function mapDamaged(b){ // partially damaged: orange hatch outline on the map
  if(b.mapDmg||!b.pts) return; b.mapDmg=true;
  try{ L.polygon(b.pts.map(p=>w2ll(p[0],p[1])),{color:'#ff7043',weight:2,fillColor:'#ff7043',fillOpacity:.28,interactive:false}).addTo(ruinLayer); }catch(e){}
}
function paintScorch(x,z,r,a=.8){
  if(!dmgCtx) return; const g=dmgCtx, [u,v]=D2(x,z), rr=r/gInfo.W*DS;
  const gr=g.createRadialGradient(u,v,rr*.05,u,v,rr);
  gr.addColorStop(0,`rgba(12,9,7,${a})`); gr.addColorStop(.6,`rgba(22,17,13,${a*.8})`); gr.addColorStop(1,'rgba(30,24,18,0)');
  g.fillStyle=gr; g.beginPath(); g.arc(u,v,rr,0,7); g.fill(); dmgDirty=true;
  try{ L.circle(w2ll(x,z),{radius:r*.7,color:'#000',weight:0,fillColor:'#15110d',fillOpacity:.55,interactive:false}).addTo(ruinLayer); }catch(e){}
}
function crater(P,R,depth){
  if(!hm||!groundMesh) return;
  const n=gInfo.N+1, cell=gInfo.W/gInfo.N, pa=groundMesh.geometry.attributes.position;
  const i0=Math.max(0,Math.floor((P.x-R-gInfo.x0)/cell)), i1=Math.min(n-1,Math.ceil((P.x+R-gInfo.x0)/cell));
  const j0=Math.max(0,Math.floor((P.z-R-gInfo.z0)/cell)), j1=Math.min(n-1,Math.ceil((P.z+R-gInfo.z0)/cell));
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
    const x=gInfo.x0+i*cell, z=gInfo.z0+j*cell, q=Math.hypot(x-P.x,z-P.z)/R; if(q>=1)continue;
    const bowl=-depth*(1-q*q)*(1-q*q)+depth*.16*Math.exp(-(((q-.82)/.13)**2));
    const idx=j*n+i; hm[idx]+=bowl; pa.setY(idx,hm[idx]);
  }
  pa.needsUpdate=true; groundMesh.geometry.computeVertexNormals();
}
function resetGroundDamage(){
  if(dmgCtx){ dmgCtx.clearRect(0,0,DS,DS); dmgTex.needsUpdate=true; if(dmgMesh) dmgMesh.visible=false; }
  ruinLayer.clearLayers();
  if(hm&&hm0&&groundMesh){ hm.set(hm0); const pa=groundMesh.geometry.attributes.position; for(let i=0;i<hm.length;i++) pa.setY(i,hm[i]); pa.needsUpdate=true; groundMesh.geometry.computeVertexNormals(); }
  rebuildWater();
}

async function buildGround(){
  const t0=performance.now(), rep={};
  const maxT=renderer.capabilities.maxTextureSize||4096;
  const Z=RADIUS<=2000?17:16;
  const mpt=156543.03392*Math.cos(LAT0*Math.PI/180)/2**Z*256;
  let N=2*Math.ceil(RADIUS/mpt)+3; N=Math.min(N,Math.floor(maxT/256)); if(N%2===0) N--;
  const [cx,cy]=lonlat2tile(LON0,LAT0,Z), half=(N-1)/2;
  const tx0=Math.floor(cx)-half, ty0=Math.floor(cy)-half, size=N*256;
  const cv=document.createElement('canvas'); cv.width=cv.height=size; const g=cv.getContext('2d',{willReadFrequently:true});
  g.fillStyle='#5b7a4a'; g.fillRect(0,0,size,size);
  let loaded=0, okc=0, next=0; const total=N*N;
  const worker=async()=>{
    while(next<total){
      const k=next++, i=k%N, j=Math.floor(k/N);
      let img=await loadImg(tileUrl(baseLayer,Z,tx0+i,ty0+j));
      if(!img) img=await loadImg(`https://tile.openstreetmap.org/${Z}/${tx0+i}/${ty0+j}.png`);
      if(img){g.drawImage(img,i*256,j*256);okc++;}
      loaded++; if(loaded%6===0||loaded===total) loadMsg('위성사진 타일 불러오는 중...',`${loaded}/${total} · ${((performance.now()-t0)/1000).toFixed(0)}초`);
    }
  };
  await Promise.all(Array.from({length:16},worker));
  const mpp=156543.03392*Math.cos(LAT0*Math.PI/180)/2**Z;
  satInfo={mpp,cpx:(cx-tx0)*256,cpy:(cy-ty0)*256,size};
  try{ g.getImageData(0,0,1,1); satCtx=g; }catch(e){ satCtx=null; }
  const Wm=size*mpp;
  gInfo={x0:-satInfo.cpx*mpp, z0:-satInfo.cpy*mpp, W:Wm, N:Math.min(640,Math.max(140,Math.round(Wm/9)))};
  rep.sat=`${okc}/${total}`;
  // ---- elevation (Terrarium DEM), fetched in parallel and covering the WHOLE mesh ----
  loadMsg('지형(고도) 데이터 불러오는 중...','');
  elev=null;
  try{
    const ez=Wm>5500?13:14, halfM=Wm/2+150;
    const [a1,b1]=lonlat2tile(LON0-halfM/KX,LAT0+halfM/KZ,ez), [a2,b2]=lonlat2tile(LON0+halfM/KX,LAT0-halfM/KZ,ez);
    const ex0=Math.floor(a1), ey0=Math.floor(b1), ex1=Math.floor(a2), ey1=Math.floor(b2);
    const W=(ex1-ex0+1)*256, H=(ey1-ey0+1)*256;
    if(W*H<=6e7){
      const ec=document.createElement('canvas'); ec.width=W; ec.height=H; const eg=ec.getContext('2d',{willReadFrequently:true});
      const jobs=[]; for(let x=ex0;x<=ex1;x++)for(let y=ey0;y<=ey1;y++) jobs.push([x,y]);
      let got=0;
      await Promise.all(jobs.map(async([x,y])=>{ const im=await loadImg(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${ez}/${x}/${y}.png`); if(im){eg.drawImage(im,(x-ex0)*256,(y-ey0)*256);got++;} }));
      rep.dem=`${got}/${jobs.length}`;
      if(got===jobs.length){
        const dd=eg.getImageData(0,0,W,H).data, d=new Float32Array(W*H);
        for(let i=0;i<W*H;i++) d[i]=dd[i*4]*256+dd[i*4+1]+dd[i*4+2]/256-32768;
        elev={d,W,H,tx0:ex0,ty0:ey0,z:ez,h0:0}; elev.h0=groundH(0,0);
      }
    }
  }catch(e){ elev=null; }
  // ---- mesh: one vertex grid shared by the textured layer and the damage layer ----
  const SEG=gInfo.N;
  const geo=new THREE.PlaneGeometry(Wm,Wm,SEG,SEG); geo.rotateX(-Math.PI/2);
  geo.translate((size/2-satInfo.cpx)*mpp,0,(size/2-satInfo.cpy)*mpp);
  const p=geo.attributes.position; hm=new Float32Array(p.count); let mn=1e9,mx=-1e9;
  for(let i=0;i<p.count;i++){ const y=groundH(p.getX(i),p.getZ(i)); hm[i]=y; p.setY(i,y); if(y<mn)mn=y; if(y>mx)mx=y; }
  hm0=hm.slice(); geo.computeVertexNormals();
  const tex=new THREE.CanvasTexture(cv); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());
  groundMesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:tex,roughness:.95}));
  groundMesh.receiveShadow=true; scene.add(groundMesh);
  dmgCv=document.createElement('canvas'); dmgCv.width=dmgCv.height=DS; dmgCtx=dmgCv.getContext('2d');
  dmgTex=new THREE.CanvasTexture(dmgCv); dmgTex.colorSpace=THREE.SRGBColorSpace; dmgTex.anisotropy=8;
  dmgMesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:dmgTex,transparent:true,roughness:1,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
  dmgMesh.receiveShadow=true; dmgMesh.renderOrder=1; dmgMesh.visible=false; scene.add(dmgMesh);
  groundMesh.pair=[[groundMesh,0],[dmgMesh,1]]; tileGround(groundMesh,SEG);
  // ---- water from satellite colour (only meaningful for the satellite layer) ----
  waterHeur=null; waterWays=[]; waterHoles=[]; waterMask=null;
  if(baseLayer==='sat'&&satCtx){
    try{
      const t=document.createElement('canvas'); t.width=t.height=WS; const tg=t.getContext('2d',{willReadFrequently:true}); tg.drawImage(cv,0,0,WS,WS);
      const d=tg.getImageData(0,0,WS,WS).data, raw=new Uint8Array(WS*WS);
      for(let i=0;i<WS*WS;i++){ const r=d[i*4],gg=d[i*4+1],b=d[i*4+2]; if(b>r+14&&b>=gg-6&&r<120&&(r+gg+b)/3<150) raw[i]=1; }
      waterHeur=new Uint8Array(WS*WS);
      for(let y=1;y<WS-1;y++)for(let x=1;x<WS-1;x++){ const i=y*WS+x; if(!raw[i])continue; let c=0; for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) c+=raw[i+dy*WS+dx]; if(c>=8) waterHeur[i]=1; }
    }catch(e){ waterHeur=null; }
  }
  rebuildWater();
  rep.mesh=`${(Wm/SEG).toFixed(1)}m 격자 · 고도 ${mn.toFixed(0)}~${mx.toFixed(0)}m`+(elev?'':' (DEM 실패→평지)');
  rep.sec=((performance.now()-t0)/1000).toFixed(1);
  window._groundReport=rep;
  if(!okc) logMsg('위성 타일을 불러오지 못했습니다 (네트워크 확인)');
}

function tileGround(mesh,SEG){
  const g=mesh.geometry, per=Math.ceil(SEG/10), row=SEG+1, p=g.attributes.position;
  for(let ty=0;ty<SEG;ty+=per) for(let tx=0;tx<SEG;tx+=per){
    const ex=Math.min(SEG,tx+per), ey=Math.min(SEG,ty+per), idx=[], box=new THREE.Box3(), v=new THREE.Vector3();
    for(let y=ty;y<ey;y++) for(let x=tx;x<ex;x++){ const a=x+row*y, b=x+row*(y+1), c=b+1, d=a+1; idx.push(a,b,d,b,c,d); }
    for(let y=ty;y<=ey;y++) for(let x=tx;x<=ex;x++) box.expandByPoint(v.fromBufferAttribute(p,x+row*y));
    box.min.y-=140; box.max.y+=20;
    const t=new THREE.BufferGeometry(); for(const k in g.attributes) t.setAttribute(k,g.attributes[k]); t.setIndex(idx); t.boundingBox=box; t.boundingSphere=box.getBoundingSphere(new THREE.Sphere());
    for(const [parent,order] of mesh.pair){ const m=new THREE.Mesh(t,parent.material); m.receiveShadow=true; m.renderOrder=order; parent.add(m); }
  }
  g.setDrawRange(0,0);   // the full mesh is kept for editing only; the tiles are what gets drawn
}

// ===== buildings (OSM: ways + multipolygon relations) =====
// well-known towers whose OSM outline often lacks a usable height tag (the real height lives in building:part ways, or is missing)
const LANDMARKS=[[/롯데\s*월드\s*타워|lotte\s*world\s*tower/i,555],[/63\s*빌딩|63\s*building|63\s*square/i,249],[/burj\s*khalifa|부르즈\s*칼리파/i,828],[/empire\s*state/i,443],[/shanghai\s*tower|上海中心/i,632],[/taipei\s*101|台北\s*101/i,508],[/petronas|페트로나스/i,452],[/one\s*world\s*trade|원\s*월드\s*트레이드/i,541],[/the\s*shard|샤드/i,310],[/sydney\s*tower|centrepoint\s*tower/i,309],[/트라이볼|tribowl/i,167],[/잠실\s*롯데|lotte\s*world\s*mall/i,60],[/송도\s*(?:G|지)타워|동북아\s*무역\s*타워|northeast\s*asia\s*trade/i,305],[/해운대\s*엘시티|lct\s*landmark|엘시티\s*랜드마크/i,411],[/skytree|스카이트리/i,634]];
function landmarkH(t){ const n=[t.name,t['name:ko'],t['name:en'],t['name:ja'],t['name:zh']].filter(Boolean).join(' '); if(!n) return 0; for(const [re,h] of LANDMARKS) if(re.test(n)) return h; return 0; }
function guessHeight(t){
  const lm=landmarkH(t); const f0=parseFloat(t.height); if(lm&&!(f0>lm*.6)) return lm;
  const f=parseFloat(t.height); if(f>0) return f;
  const lv=parseFloat(t['building:levels']); if(lv>0) return lv*3.3+1;
  const b=t.building;
  if(b==='apartments') return (12+Math.floor(Math.random()*14))*3;
  if(['commercial','retail','office','hospital','hotel'].includes(b)) return (4+Math.floor(Math.random()*5))*3.4;
  if(['school','public','civic','university','government'].includes(b)) return 14;
  if(['industrial','warehouse','garage','garages'].includes(b)) return 8;
  if(['house','detached','residential','dormitory'].includes(b)) return 9;
  return 3.3*(2+Math.floor(Math.random()*3));
}
// walls get procedural windows + vertical shading in the shader, so every building reads as 3D even without OSM height tags
const bMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.05});
bMat.onBeforeCompile=sh=>{
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;varying vec3 vWN;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=position;vWN=normal;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;varying vec3 vWN;').replace('#include <color_fragment>',`#include <color_fragment>
   if(abs(vWN.y)<.5){
     float u=dot(vWP.xz,normalize(vec2(-vWN.z,vWN.x)));
     float fy=fract(vWP.y/3.3), fu=fract(u/3.2);
     float w=step(.16,fu)*step(fu,.84)*step(.28,fy)*step(fy,.82);
     float h=fract(sin(floor(u/3.2)*12.9898+floor(vWP.y/3.3)*78.233)*43758.5);
     vec3 glass=vec3(.15,.21,.29)+h*.18+(h>.88?vec3(.55,.42,.12):vec3(0.));
     diffuseColor.rgb=mix(diffuseColor.rgb,glass,w*.72);
   }`);
};
const BG=48; let bgrid=new Map();
function bgAdd(b){ for(let gx=Math.floor(b.minx/BG);gx<=Math.floor(b.maxx/BG);gx++)for(let gz=Math.floor(b.minz/BG);gz<=Math.floor(b.maxz/BG);gz++){ const k=gx+','+gz; let l=bgrid.get(k); if(!l){l=[];bgrid.set(k,l);} l.push(b); } }
function inPoly(pts,x,z){ let c=false; for(let i=0,j=pts.length-1;i<pts.length;j=i++){ const a=pts[i],b=pts[j]; if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]) c=!c; } return c; }
function buildingAt(x,z){
  const l=bgrid.get(Math.floor(x/BG)+','+Math.floor(z/BG)); if(!l) return null; let best=null;
  for(const b of l){ if(x<b.minx||x>b.maxx||z<b.minz||z>b.maxz) continue; if(inPoly(b.pts,x,z)&&(!best||b.curTop>best.curTop)) best=b; }
  return best;
}
function buildingNear(x,z,r){
  for(let gx=Math.floor((x-r)/BG);gx<=Math.floor((x+r)/BG);gx++)for(let gz=Math.floor((z-r)/BG);gz<=Math.floor((z+r)/BG);gz++){
    const l=bgrid.get(gx+','+gz); if(!l) continue;
    for(const b of l) if(b.maxx>x-r&&b.minx<x+r&&b.maxz>z-r&&b.minz<z+r) return b;
  }
  return null;
}
function ringsFrom(el){
  const out=[], tags=el.tags||{};
  if(el.type==='way'&&el.geometry) out.push({g:el.geometry,tags});
  else if(el.type==='relation'&&el.members) for(const m of el.members) if(m.type==='way'&&m.role!=='inner'&&m.geometry&&m.geometry.length>=4) out.push({g:m.geometry,tags});
  return out;
}
function buildBuildings(data){
  if(!data||!data.elements) return 0;
  const geos=[], tmpC=new THREE.Color(), roofC=new THREE.Color(), wallC=new THREE.Color(), gray=new THREE.Color(.72,.72,.72), warm=new THREE.Color(.86,.84,.8);
  let top=0; const minA=RADIUS>2500?30:14;
  // building:part ways carry the REAL tower geometry (e.g. Lotte World Tower = 555 m). An outline that contains parts is not drawn itself.
  const partC=[]; for(const el of data.elements){ if(el.type==='way'&&el.tags&&el.tags['building:part']&&el.geometry&&el.geometry.length>=4){ let sx=0,sz=0; for(const q of el.geometry){const p=ll2w(q.lat,q.lon);sx+=p[0];sz+=p[1];} partC.push([sx/el.geometry.length,sz/el.geometry.length]); } }
  const hasParts=pts=>{ if(!partC.length) return false; let a=1e9,b=-1e9,c=1e9,d=-1e9; for(const p of pts){a=Math.min(a,p[0]);b=Math.max(b,p[0]);c=Math.min(c,p[1]);d=Math.max(d,p[1]);} for(const q of partC) if(q[0]>=a&&q[0]<=b&&q[1]>=c&&q[1]<=d&&inPoly(pts,q[0],q[1])) return true; return false; };
  const lmPolys=[]; for(const el of data.elements){ if(el.tags&&el.tags.building&&landmarkH(el.tags)){ for(const r of ringsFrom(el)){ const p=r.g.map(q=>ll2w(q.lat,q.lon)); p.pop(); if(p.length>=3) lmPolys.push(p); } } }
  for(const el of data.elements){
    const isPart=!!(el.tags&&el.tags['building:part']&&!el.tags.building);
    for(const {g:geom,tags} of ringsFrom(el)){
      const pts=geom.map(q=>ll2w(q.lat,q.lon));
      if(Math.hypot(pts[0][0]-pts.at(-1)[0],pts[0][1]-pts.at(-1)[1])>1) continue; // open way, not a footprint
      pts.pop(); if(pts.length<3) continue;
      if(!isPart&&hasParts(pts)&&!landmarkH(tags)) continue;
      let A=0,cx=0,cz=0,minx=1e9,maxx=-1e9,minz=1e9,maxz=-1e9;
      for(const [x,z] of pts){cx+=x;cz+=z;minx=Math.min(minx,x);maxx=Math.max(maxx,x);minz=Math.min(minz,z);maxz=Math.max(maxz,z);} cx/=pts.length; cz/=pts.length;
      for(let i=0;i<pts.length;i++){const [x1,z1]=pts[i],[x2,z2]=pts[(i+1)%pts.length];A+=x1*z2-x2*z1;} A=Math.abs(A)/2;
      if(A<(isPart?6:minA)) continue;
      if(isPart&&lmPolys.some(p=>inPoly(p,cx,cz))) continue;
      if(Math.abs(cx)>LIMIT+60||Math.abs(cz)>LIMIT+60) continue;
      let minH=terrainY(cx,cz); for(const [x,z] of pts) minH=Math.min(minH,terrainY(x,z));
      const h=Math.max(4,guessHeight(tags)), mh=Math.min(h-3,Math.max(0,parseFloat(tags.min_height)||0));
      const base=minH-1.5+mh, depth=h+1.5-mh;
      const shape=new THREE.Shape(pts.map(([x,z])=>new THREE.Vector2(x,-z)));
      let gm; try{ gm=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false}); }catch(e){continue;}
      gm.rotateX(-Math.PI/2); gm.translate(0,base,0); gm.deleteAttribute('uv');
      satColor(cx,cz,tmpC); roofC.copy(tmpC).lerp(gray,.4); wallC.copy(warm).lerp(tmpC,.22);
      const n=gm.attributes.normal, pa=gm.attributes.position, cnt=pa.count, col=new Float32Array(cnt*3);
      for(let i=0;i<cnt;i++){ const roof=n.getY(i)>.8; const c=roof?roofC:wallC; const t=Math.min(1,(pa.getY(i)-base)/depth); const k=roof?1:.7+.3*t; col[i*3]=c.r*k;col[i*3+1]=c.g*k;col[i*3+2]=c.b*k; }
      gm.setAttribute('color',new THREE.BufferAttribute(col,3));
      geos.push(gm); top=Math.max(top,base+depth);
      binfo.push({x:cx,z:cz,area:A,top:base+depth,base,vc:cnt,name:tags.name||tags['name:ko']||'',h,pts,minx,maxx,minz,maxz,f:1,curTop:base+depth});
    }
  }
  if(!geos.length) return 0;
  const parts=[], cells=new Map(), TS=550;
  binfo.forEach((b,i)=>{ const k=Math.floor(b.x/TS)+','+Math.floor(b.z/TS); let l=cells.get(k); if(!l) cells.set(k,l=[]); l.push(i); });
  const grp=new THREE.Group();
  for(const l of cells.values()){
    const m=mergeGeometries(l.map(i=>geos[i])); if(!m) continue;
    let off=0; for(const i of l){ const b=binfo[i]; b.chunk=parts.length; b.off=off; off+=b.vc; }
    parts.push(m);
  }
  for(const p of parts){ p.computeBoundingSphere(); const m=new THREE.Mesh(p,bMat); m.castShadow=m.receiveShadow=true; grp.add(m); }
  bmesh=grp; scene.add(grp);
  geos.forEach(g=>g.dispose());
  bgrid=new Map(); binfo.forEach(bgAdd);
  safeY=top+10;
  return binfo.length;
}
const ray=new THREE.Raycaster();
function surfaceAt(x,z){ const t=terrainY(x,z), b=buildingAt(x,z); return b?Math.max(t,b.curTop):t; }  // fast analytic version (no raycast)
function nearestBuilding(x,z,filter){
  let best=null,bd=1e12; for(const b of binfo){ if(filter&&!filter(b))continue; const d=(b.x-x)**2+(b.z-z)**2; if(d<bd){bd=d;best=b;} }
  return best?{b:best,d:Math.sqrt(bd)}:null;
}

// ===== roads (OSM highway ways) =====
let roadSegs=[], rgrid=new Map(), roadMesh=null; const RG=40;
const RC={motorway:{w:14,l:110,c:0xff8a65},trunk:{w:12,l:90,c:0xffb74d},primary:{w:10,l:70,c:0xffd54f},secondary:{w:8,l:60,c:0xfff59d},tertiary:{w:7,l:50,c:0xffffff},unclassified:{w:6,l:50,c:0xcfd8dc},residential:{w:6,l:30,c:0xb0bec5},living_street:{w:5,l:20,c:0xb0bec5},service:{w:4,l:20,c:0x90a4ae}};
const roadCls=h=>RC[h]||RC[(h||'').replace('_link','')]||RC.residential;
function buildRoads(data){
  roadSegs=[]; rgrid=new Map(); if(roadMesh){scene.remove(roadMesh);roadMesh.geometry.dispose();roadMesh=null;}
  const P=[],C=[],I=[]; const c=new THREE.Color(); let quads=0;
  for(const el of data.elements){
    if(el.type!=='way'||!el.geometry||el.geometry.length<2||!el.tags||!el.tags.highway) continue;
    const rc=roadCls(el.tags.highway), name=el.tags.name||el.tags['name:ko']||'', ms=parseFloat(el.tags.maxspeed), lim=ms>0?ms:rc.l;
    const pts=el.geometry.map(q=>ll2w(q.lat,q.lon));
    for(let i=0;i<pts.length-1;i++){
      const [x1,z1]=pts[i],[x2,z2]=pts[i+1];
      if(Math.max(Math.abs(x1),Math.abs(z1))>LIMIT+120&&Math.max(Math.abs(x2),Math.abs(z2))>LIMIT+120) continue;
      const si=roadSegs.length; roadSegs.push({x1,z1,x2,z2,w:rc.w,l:lim,name,hw:el.tags.highway});
      const m=rc.w/2+1;
      for(let gx=Math.floor((Math.min(x1,x2)-m)/RG);gx<=Math.floor((Math.max(x1,x2)+m)/RG);gx++)for(let gz=Math.floor((Math.min(z1,z2)-m)/RG);gz<=Math.floor((Math.max(z1,z2)+m)/RG);gz++){ const k=gx+','+gz; let l=rgrid.get(k); if(!l){l=[];rgrid.set(k,l);} l.push(si); }
      if(quads>260000) continue;
      const len=Math.hypot(x2-x1,z2-z1), n=Math.max(1,Math.ceil(len/14)), nx=-(z2-z1)/(len||1)*.7, nz=(x2-x1)/(len||1)*.7; c.setHex(rc.c);
      for(let k=0;k<n;k++){
        const a=k/n,b=(k+1)/n,xa=x1+(x2-x1)*a,za=z1+(z2-z1)*a,xb=x1+(x2-x1)*b,zb=z1+(z2-z1)*b, ya=terrainY(xa,za)+.45, yb=terrainY(xb,zb)+.45, v=P.length/3;
        P.push(xa+nx,ya,za+nz,xa-nx,ya,za-nz,xb+nx,yb,zb+nz,xb-nx,yb,zb-nz); for(let q=0;q<4;q++) C.push(c.r,c.g,c.b);
        I.push(v,v+1,v+2,v+1,v+3,v+2); quads++;
      }
    }
  }
  if(P.length){
    const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3)); geo.setIndex(I);
    roadMesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.7,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));
    roadMesh.renderOrder=2; roadMesh.visible=$('roadvis').checked; scene.add(roadMesh);
  }
  return roadSegs.length;
}
function segDist(s,x,z){ const dx=s.x2-s.x1,dz=s.z2-s.z1, t=Math.max(0,Math.min(1,((x-s.x1)*dx+(z-s.z1)*dz)/(dx*dx+dz*dz||1))); return Math.hypot(x-(s.x1+dx*t),z-(s.z1+dz*t)); }
function roadAt(x,z){
  const l=rgrid.get(Math.floor(x/RG)+','+Math.floor(z/RG)); if(!l) return null; let best=null,bd=1e9;
  for(const si of l){ const s=roadSegs[si], d=segDist(s,x,z); if(d<bd){bd=d;best=s;} }
  return best&&bd<=best.w/2+1.5?{s:best,d:bd}:null;
}
function nearestRoadPoint(x,z,maxR=700){
  if(!roadSegs.length) return null; let best=null,bd=1e12;
  const cx=Math.floor(x/RG), cz=Math.floor(z/RG);
  for(let r=0;r<=Math.ceil(maxR/RG);r++){
    for(let gx=cx-r;gx<=cx+r;gx++)for(let gz=cz-r;gz<=cz+r;gz++){
      if(Math.max(Math.abs(gx-cx),Math.abs(gz-cz))!==r) continue;
      const l=rgrid.get(gx+','+gz); if(!l) continue;
      for(const si of l){ const s=roadSegs[si], dx=s.x2-s.x1,dz=s.z2-s.z1, t=Math.max(0,Math.min(1,((x-s.x1)*dx+(z-s.z1)*dz)/(dx*dx+dz*dz||1))), px=s.x1+dx*t,pz=s.z1+dz*t, d=(px-x)**2+(pz-z)**2; if(d<bd&&!buildingAt(px,pz)&&!isWater(px,pz)){bd=d;best={x:px,z:pz,h:Math.atan2(dx,dz)};} }
    }
    if(best&&r>=1) break;
  }
  return best;
}

// ===== water polygons =====
function buildWater(data){
  waterWays=[]; waterHoles=[];
  for(const el of data.elements){
    if(el.type==='way'&&el.geometry&&el.geometry.length>=4) waterWays.push(el.geometry.map(q=>ll2w(q.lat,q.lon)));
    else if(el.type==='relation'&&el.members) for(const m of el.members){ if(m.type!=='way'||!m.geometry||m.geometry.length<4) continue; (m.role==='inner'?waterHoles:waterWays).push(m.geometry.map(q=>ll2w(q.lat,q.lon))); }
  }
  return rebuildWater();
}

// ===== placement helpers (everything that was built before OSM finished is re-seated afterwards) =====
function relayout(){
  if(depot.g&&!depot.dead){ depot.y=surfaceAt(depot.x,depot.z); depot.g.position.y=depot.y; if(depot.struct) depot.struct.y=depot.y; }
  for(const s of stations){ s.y=surfaceAt(s.x,s.z); s.g.position.y=s.y; if(s.struct) s.struct.y=s.y; }
  for(const d of deliveries){ if(d.status==='queued'){ d.y=surfaceAt(d.x,d.z); d.g.position.y=d.y; } }
  if(grounded&&!mission.step&&Math.hypot(pos.x-depot.x,pos.z-depot.z)<6) pos.y=depot.y+REST_Y;
}
function hubSpotOK(x,z){
  if(Math.abs(x)>LIMIT-70||Math.abs(z)>LIMIT-70) return false;
  if(isWater(x,z)||buildingAt(x,z)||buildingNear(x,z,28)) return false;
  for(let a=0;a<8;a++){ const px=x+Math.cos(a*.785)*26,pz=z+Math.sin(a*.785)*26; if(isWater(px,pz)) return false; }
  return Math.abs(terrainY(x+10,z)-terrainY(x-10,z))<3.2&&Math.abs(terrainY(x,z+10)-terrainY(x,z-10))<3.2;
}
function findHubSpot(){
  if(hubSpotOK(0,0)) return [0,0];
  for(let r=20;r<=600;r+=20){ const n=Math.ceil(r/6); for(let k=0;k<n;k++){ const a=k/n*6.283, x=Math.cos(a)*r, z=Math.sin(a)*r; if(hubSpotOK(x,z)) return [x,z]; } }
  return [0,0];
}
function maybeRelocateHub(){
  if(depot.dead||mission.active||mission.step||!depot.g) return;
  if(hubSpotOK(depot.x,depot.z)) return;
  const [x,z]=findHubSpot(); if(x===depot.x&&z===depot.z) return;
  setupDepot(x,z); logMsg('허브를 건물·물과 겹치지 않는 열린 지점으로 옮겼습니다');
}

// ===== clouds =====
function cloudTex(){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');const gr=g.createRadialGradient(64,64,4,64,64,62);gr.addColorStop(0,'rgba(255,255,255,.95)');gr.addColorStop(.5,'rgba(255,255,255,.45)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);}
const ctex=cloudTex(), clouds=[];
for(let i=0;i<50;i++){
  const grp=new THREE.Group(); const puffs=6+Math.floor(Math.random()*6);
  for(let j=0;j<puffs;j++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:ctex,transparent:true,opacity:.9,depthWrite:false,fog:false}));const sc=rnd(160,320);s.scale.set(sc,sc*.5,1);s.position.set(rnd(-250,250),rnd(-20,20),rnd(-120,120));grp.add(s);}
  grp.position.set(rnd(-3500,3500),rnd(450,800),rnd(-3500,3500)); grp.userData.idx=i/50; scene.add(grp); clouds.push(grp);
}

// ===== drone =====
const S=2.2;
const drone=new THREE.Group(); scene.add(drone); drone.scale.setScalar(S);
const body=new THREE.Group(); drone.add(body);
const white=new THREE.MeshStandardMaterial({color:0xf2f4f7,roughness:.35,metalness:.2});
const dark=new THREE.MeshStandardMaterial({color:0x22262b,roughness:.5,metalness:.4});
const core=new THREE.Mesh(new THREE.BoxGeometry(1.6,.55,1.6),white); core.castShadow=true; body.add(core);
const dome=new THREE.Mesh(new THREE.SphereGeometry(.55,24,12,0,Math.PI*2,0,Math.PI/2),new THREE.MeshStandardMaterial({color:0x1e88e5,roughness:.2,metalness:.5})); dome.position.y=.27; body.add(dome);
const rotors=[]; const bladeG=new THREE.BoxGeometry(2.2,.04,.18);
[[1,1],[-1,1],[1,-1],[-1,-1]].forEach(([sx,sz],i)=>{
  const arm=new THREE.Mesh(new THREE.BoxGeometry(2.2,.12,.16),dark); arm.position.set(sx*.9,0,sz*.9); arm.rotation.y=Math.atan2(-sz,sx); arm.castShadow=true; body.add(arm);
  const motor=new THREE.Mesh(new THREE.CylinderGeometry(.2,.2,.3,16),dark); motor.position.set(sx*1.6,.1,sz*1.6); body.add(motor);
  const rg=new THREE.Group(); rg.position.set(sx*1.6,.3,sz*1.6);
  const b1=new THREE.Mesh(bladeG,dark),b2=b1.clone(); b2.rotation.y=Math.PI/2; b1.castShadow=true;
  const disc=new THREE.Mesh(new THREE.CircleGeometry(1.1,32),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.05,side:THREE.DoubleSide})); disc.rotation.x=-Math.PI/2;
  rg.add(b1,b2,disc); body.add(rg); rotors.push({g:rg,dir:i%2?1:-1,disc});
});
const sk1=new THREE.Mesh(new THREE.BoxGeometry(.08,.08,2.0),dark); sk1.position.set(.6,-.7,0); const sk2=sk1.clone(); sk2.position.x=-.6; body.add(sk1,sk2);
for(const sx of [-.6,.6])for(const sz of [-.6,.6]){const l=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,.6),dark);l.position.set(sx,-.4,sz);body.add(l);}
const navR=new THREE.Mesh(new THREE.SphereGeometry(.1),new THREE.MeshBasicMaterial({color:0xff2020})); navR.position.set(1.6,0,1.6);
const navG=new THREE.Mesh(new THREE.SphereGeometry(.1),new THREE.MeshBasicMaterial({color:0x20ff40})); navG.position.set(-1.6,0,1.6);
body.add(navR,navG);
// ---- realistic details ----
const carbon=new THREE.MeshStandardMaterial({color:0x15181c,roughness:.35,metalness:.7});
const orange=new THREE.MeshStandardMaterial({color:0xff6d00,roughness:.4,metalness:.3});
const fuselage=new THREE.Mesh(new THREE.CapsuleGeometry(.5,.9,8,16),white); fuselage.rotation.x=Math.PI/2; fuselage.scale.set(1.1,1,.8); fuselage.castShadow=true; body.add(fuselage);
const batt=new THREE.Mesh(new THREE.BoxGeometry(.9,.28,1.3),orange); batt.position.y=.38; batt.castShadow=true; body.add(batt);
const gimbal=new THREE.Group(); gimbal.position.set(0,-.38,.7);
const gb=new THREE.Mesh(new THREE.SphereGeometry(.22,16,16),carbon); const lens=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,.16,12),new THREE.MeshStandardMaterial({color:0x0d47a1,metalness:.9,roughness:.1})); lens.rotation.x=Math.PI/2; lens.position.z=.2; gimbal.add(gb,lens); body.add(gimbal);
const winch=new THREE.Mesh(new THREE.CylinderGeometry(.25,.25,.5,16),carbon); winch.rotation.z=Math.PI/2; winch.position.y=-.4; body.add(winch);
for(const sx of [-1,1]){ const ant=new THREE.Mesh(new THREE.CylinderGeometry(.015,.015,.6),carbon); ant.position.set(sx*.4,.7,-.5); ant.rotation.z=sx*-.25; body.add(ant); }
for(const sx of [-1,1]){ const rail=new THREE.Mesh(new THREE.CapsuleGeometry(.05,1.9,4,8),carbon); rail.rotation.x=Math.PI/2; rail.position.set(sx*.75,-.82,0); rail.castShadow=true; body.add(rail); for(const sz of [-.55,.55]){ const lg=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.55),carbon); lg.position.set(sx*.7,-.55,sz); lg.rotation.z=sx*.18; body.add(lg);} }
rotors.forEach(r=>{ r.g.children[0].geometry=new THREE.BoxGeometry(2.3,.02,.16); r.g.children[1].geometry=new THREE.BoxGeometry(2.3,.02,.16); r.g.children[0].material=carbon; r.g.children[1].material=carbon; const hub=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,.12,12),orange); r.g.add(hub); });
const rope=new THREE.Mesh(new THREE.CylinderGeometry(.03,.03,1),new THREE.MeshBasicMaterial({color:0xffee58})); drone.add(rope);
const pkg=new THREE.Group();
const pbox=new THREE.Mesh(new THREE.BoxGeometry(1.1,.8,1.1),new THREE.MeshStandardMaterial({color:0xc89b6a,roughness:.8})); const ptape=new THREE.Mesh(new THREE.BoxGeometry(1.12,.82,.2),new THREE.MeshStandardMaterial({color:0xe53935}));
pbox.castShadow=true; pkg.add(pbox,ptape); drone.add(pkg);
// locator halo
const haloC=document.createElement('canvas');haloC.width=haloC.height=64;{const g=haloC.getContext('2d');g.strokeStyle='#4fc3f7';g.lineWidth=5;g.beginPath();g.arc(32,32,24,0,7);g.stroke();g.fillStyle='#4fc3f7';g.beginPath();g.arc(32,32,5,0,7);g.fill();}
const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(haloC),sizeAttenuation:false,depthTest:false,transparent:true,opacity:.85})); halo.scale.set(.04,.04,1); halo.renderOrder=20; scene.add(halo);

let ropeLoc=0, pkgAttached=true, pkgShown=false;
function updateRope(){
  const L=Math.max(ropeLoc,.01); rope.scale.set(1,L,1); rope.position.set(0,-.7-L/2,0); rope.visible=ropeLoc>.05&&pkgShown;
  pkg.visible=pkgShown||!pkgAttached;
  if(pkgAttached){ const b=Math.max(0,Math.min(1,1-ropeLoc)); const sc=1-.3*b; pkg.scale.setScalar(sc); pkg.position.set(0,(-.7-L-.4*sc)*(1-b)+(-.55)*b,0); }
}
function makeItemMeshLegacy(type){
  const g=new THREE.Group();
  const M=(w,h,d,c,y,x=0,z=0)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color:c,roughness:.65,metalness:type==='노트북'?.5:.05}));m.position.set(x,y,z);m.castShadow=true;g.add(m);return m;};
  if(type==='노트북'){ M(1.2,.14,.85,0xaeb6bf,-.33); M(1.22,.03,.87,0x263238,-.25); M(.3,.01,.2,0xeeeeee,-.235); }
  else if(type==='의약품'){ M(.9,.6,.9,0xf5f5f5,-.1); M(.5,.62,.14,0xe53935,-.1,0,.45); M(.14,.62,.5,0xe53935,-.1,0,.45); }
  else if(type==='음식'){ M(.95,.7,.95,0xff9800,-.05); M(.97,.12,.97,0xffeb3b,.1); }
  else if(type==='서류'){ M(1.2,.07,.9,0xfafafa,-.37); M(.5,.075,.3,0x1976d2,-.37,.2); }
  else { M(1.1,.8,1.1,0xc89b6a,0); M(1.12,.82,.2,0xe53935,0); }
  return g;
}
function setPkgType(t){ if(pkg.userData.type===t)return; pkg.userData.type=t; pkg.clear(); pkg.add(makeItemMesh(t)); }
function dockPackage(show){ if(pkg.parent!==drone){scene.remove(pkg);drone.add(pkg);pkg.scale.setScalar(1);} pkgAttached=true; pkgShown=show; if(show&&typeof mission!=='undefined'&&mission.carried&&mission.carried[0]) setPkgType(mission.carried[0].item); updateRope(); }

// downwash
const dwN=140,dwGeo=new THREE.BufferGeometry(),dwPos=new Float32Array(dwN*3).fill(-1000),dwLife=new Float32Array(dwN);
dwGeo.setAttribute('position',new THREE.BufferAttribute(dwPos,3));
const dw=new THREE.Points(dwGeo,new THREE.PointsMaterial({color:0xffffff,size:.7,transparent:true,opacity:.35,depthWrite:false})); dw.frustumCulled=false; scene.add(dw);
// trail
const TRN=4000,trPos=new Float32Array(TRN*3);let trCount=0;
const trGeo=new THREE.BufferGeometry();trGeo.setAttribute('position',new THREE.BufferAttribute(trPos,3));trGeo.setDrawRange(0,0);
const trail=new THREE.Line(trGeo,new THREE.LineBasicMaterial({color:0x4fc3f7}));trail.frustumCulled=false;scene.add(trail);

// ===== markers =====
function labelSprite(txt,bg){
  const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');
  g.fillStyle=bg;g.beginPath();g.arc(48,48,42,0,7);g.fill();g.strokeStyle='#fff';g.lineWidth=5;g.stroke();
  g.fillStyle='#fff';g.font='bold 52px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(txt,48,52);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),sizeAttenuation:false,depthTest:false,transparent:true}));
  s.scale.set(.045,.045,1); s.renderOrder=15; return s;
}
function makeBeam(color,h=90,r=.9){const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,10,1,true),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.4,depthWrite:false}));m.position.y=h/2;return m;}
function makePad(color,isDepot){
  const g=new THREE.Group();
  const base=new THREE.Mesh(new THREE.CylinderGeometry(7.5,7.5,.5,40),new THREE.MeshStandardMaterial({color:0x2b3036,roughness:.6})); base.position.y=.25; base.castShadow=base.receiveShadow=true; g.add(base);
  const ringM=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.8});
  const ring=new THREE.Mesh(new THREE.TorusGeometry(6.2,.28,8,48),ringM); ring.rotation.x=Math.PI/2; ring.position.y=.6; g.add(ring);
  const coil=new THREE.Mesh(new THREE.TorusGeometry(3.4,.2,8,40),ringM); coil.rotation.x=Math.PI/2; coil.position.y=.6; g.add(coil);
  g.userData={ringM};
  return g;
}

// ===== state =====
const depot={id:'D',name:'진주 드론 허브',x:0,z:0,y:0,isDepot:true};
const stations=[]; const deliveries=[];
let nextDel=1,nextSt=1;
const pos=new THREE.Vector3(), vel=new THREE.Vector3();
let battery=100, simTime=0, totalDist=0, chargeCount=0, simSpeedMul=4, paused=false, ready=false, mode='del';
const params={alt:20,spd:22,cap:3};
const mission={active:false,step:null,carried:[],finished:false};
let grounded=true, rotorPower=0, wobT=0;
const REST=1.5*S/S*S/S; // placeholder
const REST_Y=0.7*S+0.05;   // center height above surface when landed
const DROP_H=14;
const cruiseY=()=>safeY+params.alt;

// ===== Leaflet =====
const map=L.map('lmap',{zoomControl:false,attributionControl:false}).setView([LAT0,LON0],15);
const BASEMAPS={
 sat:{n:'위성 (Esri)',u:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',mz:19},
 osm:{n:'OpenStreetMap 표준',u:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',mz:19},
 light:{n:'Carto 라이트 (Positron)',u:'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',s:'abcd',mz:19},
 dark:{n:'Carto 다크 (Dark Matter)',u:'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',s:'abcd',mz:19},
 voyager:{n:'Carto 보이저',u:'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png',s:'abcd',mz:19},
 street:{n:'Esri 거리',u:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',mz:19},
 topo:{n:'Esri 지형',u:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',mz:19},
 gray:{n:'Esri 라이트 그레이',u:'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',mz:16},
 darkesri:{n:'Esri 다크 그레이',u:'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',mz:16},
 otm:{n:'OpenTopoMap',u:'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',s:'abc',mz:17},
 cyclosm:{n:'CyclOSM',u:'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',s:'abc',mz:19},
 hot:{n:'OSM 인도주의 (HOT)',u:'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',s:'abc',mz:19},
 gsat:{n:'Google 위성 (미니맵 전용)',u:'https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',s:'0123',mz:20,nocors:1},
 ghyb:{n:'Google 하이브리드 (미니맵 전용)',u:'https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',s:'0123',mz:20,nocors:1},
 gmap:{n:'Google 지도 (미니맵 전용)',u:'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',s:'0123',mz:20,nocors:1},
 gter:{n:'Google 지형 (미니맵 전용)',u:'https://mt{s}.google.com/vt/lyrs=p&x={x}&y={y}&z={z}',s:'0123',mz:20,nocors:1}
};
const mapLayers={}; for(const [k,b] of Object.entries(BASEMAPS)) mapLayers[k]=L.tileLayer(b.u,{maxZoom:20,maxNativeZoom:b.mz,subdomains:b.s||'abc'});
let curMapLayer='sat'; mapLayers.sat.addTo(map);
function setMapLayer(k){ if(!mapLayers[k]||k===curMapLayer) return; mapLayers[curMapLayer].remove(); mapLayers[k].addTo(map); curMapLayer=k; }
{ const nm={}; for(const [k,b] of Object.entries(BASEMAPS)) nm[b.n]=mapLayers[k]; L.control.layers(nm,null,{position:'topleft'}).addTo(map); }
map.on('baselayerchange',e=>{ curMapLayer=Object.keys(mapLayers).find(k=>mapLayers[k]===e.layer)||curMapLayer; });
ruinLayer.addTo(map);
{const a=w2ll(-LIMIT,-LIMIT),b=w2ll(LIMIT,LIMIT); window._rect0=L.rectangle([a,b],{color:'#ffd54f',weight:1,fill:false,dashArray:'4 4'}).addTo(map);}
const lDrone=L.marker([LAT0,LON0],{icon:L.divIcon({html:'<div style="font-size:22px;filter:drop-shadow(0 0 3px #000)">🚁</div>',className:'',iconSize:[24,24],iconAnchor:[12,12]}),zIndexOffset:1000}).addTo(map);
const lTrail=L.polyline([],{color:'#4fc3f7',weight:3}).addTo(map);
function lIcon(t,bg){return L.divIcon({html:`<div class="lic" style="background:${bg}">${t}</div>`,className:'',iconSize:[22,22],iconAnchor:[11,11]});}
setTimeout(()=>map.invalidateSize(),300);
$('mapbtn').onclick=()=>{const w=$('mapwrap');w.classList.toggle('big');$('mapbtn').textContent=w.classList.contains('big')?'축소':'확대';setTimeout(()=>map.invalidateSize(),50);};

// ===== add / remove points =====
function addDelivery(x,z,name){
  x=THREE.MathUtils.clamp(x,-LIMIT,LIMIT); z=THREE.MathUtils.clamp(z,-LIMIT,LIMIT);
  if(isWater(x,z)){ logMsg('💧 물 위에는 배송지를 만들 수 없습니다'); return null; }
  const y=surfaceAt(x,z); const id=nextDel++;
  if(!name){const nb=nearestBuilding(x,z,b=>b.name); name=(nb&&nb.d<70)?nb.b.name:`배송지 ${id}`;}
  const g=new THREE.Group(); g.position.set(x,y,z);
  const ring=new THREE.Mesh(new THREE.RingGeometry(3.5,5,40),new THREE.MeshBasicMaterial({color:0xff5252,side:THREE.DoubleSide,transparent:true,opacity:.9,depthWrite:false})); ring.rotation.x=-Math.PI/2; ring.position.y=.35; g.add(ring);
  const beam=makeBeam(0xff5252); g.add(beam);
  const lab=labelSprite(String(id),'#e53935'); lab.position.y=96; g.add(lab); scene.add(g);
  const sp=resolveItem($('itemtype').value);
  const it={id,name,item:$('itemtype').value,tier:sp.tier,x,z,y,status:'queued',g,ring,beam,lab,lm:L.marker(w2ll(x,z),{icon:lIcon(id,'#e53935')}).addTo(map)};
  deliveries.push(it); SFX.place(); renderLists(); logMsg(`배송지 ${id} 추가: ${name}`); return it;
}
function addStation(x,z,name){
  x=THREE.MathUtils.clamp(x,-LIMIT,LIMIT); z=THREE.MathUtils.clamp(z,-LIMIT,LIMIT);
  if(isWater(x,z)){ logMsg('💧 물 위에는 충전소를 설치할 수 없습니다'); return null; }
  const y=surfaceAt(x,z); const id=nextSt++;
  const g=makePad(0x00e5ff); g.position.set(x,y,z); const beam=makeBeam(0x00e5ff,70,.7); g.add(beam);
  const lab=labelSprite('⚡','#00838f'); lab.position.y=76; g.add(lab); scene.add(g);
  const st={id,name:name||`충전소 ${id}`,x,z,y,g,lm:L.marker(w2ll(x,z),{icon:lIcon('⚡','#00838f')}).addTo(map)};
  st.struct=addStruct({kind:'station',name:st.name,x,z,r:8,y,max:100,objs:[g],ringM:g.userData.ringM,beam,lab,onDead:()=>killStation(st)});
  stations.push(st); SFX.place(); renderLists(); logMsg(`무선 충전소 추가: ${st.name}`); return st;
}
function killStation(st){ const i=stations.indexOf(st); if(i>=0) stations.splice(i,1); st.dead=true; try{ map.removeLayer(st.lm); }catch(e){} renderLists(); }
const chargers=()=>[...(depot.dead||depot.struct.state==='burning'?[]:[depot]),...stations.filter(s=>pwr(s)>0)];
function updateHubBtn(){ $('rebuildhub').style.display=depot.dead?'inline-block':'none'; }
function setupDepot(x=0,z=0){
  if(depot.g&&depot.g.parent) depot.g.parent.remove(depot.g); if(depot.lm) map.removeLayer(depot.lm);
  if(depot.struct){ const i=structs.indexOf(depot.struct); if(i>=0) structs.splice(i,1); }
  depot.x=x; depot.z=z; depot.dead=false; depot.y=surfaceAt(x,z);
  const g=makePad(0xffca28,true); g.position.set(x,depot.y,z); depot.g=g;
  const c=document.createElement('canvas');c.width=c.height=128;const k=c.getContext('2d');k.fillStyle='#ffca28';k.font='bold 100px sans-serif';k.textAlign='center';k.textBaseline='middle';k.fillText('H',64,70);
  const m=new THREE.Mesh(new THREE.CircleGeometry(3,32),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true})); m.rotation.x=-Math.PI/2; m.position.y=.55; g.add(m);
  const lab=labelSprite('H','#f9a825'); lab.position.y=66; g.add(lab); const beam=makeBeam(0xffca28,60,.7); g.add(beam); scene.add(g);
  hubAnim.items.length=0; hubAnim.open=0; hubAnim.run=false;
  depot.lm=L.marker(w2ll(x,z),{icon:lIcon('H','#f9a825')}).addTo(map);
  buildHub(g);
  depot.struct=addStruct({kind:'hub',name:'드론 허브',x:x-9,z,r:17,y:depot.y,max:240,objs:[g],ringM:g.userData.ringM,beam,lab,
    onState:s=>{ if(s.state!=='ok') hubAnim.run=false; updateHubBtn(); },
    onDead:()=>{ depot.dead=true; depot.lm.setIcon(lIcon('✖','#555')); hubAnim.run=false; updateHubBtn(); }});
  updateHubBtn();
  if(grounded&&!mission.step&&!droneDead){ pos.set(x,depot.y+REST_Y,z); vel.set(0,0,0); }
}
function removeDelivery(id){
  const i=deliveries.findIndex(d=>d.id===id); if(i<0)return; const d=deliveries[i];
  if(['loading','delivering'].includes(d.status)||mission.carried.includes(d)){logMsg('진행 중인 배송지는 삭제할 수 없습니다');return;}
  scene.remove(d.g); map.removeLayer(d.lm); deliveries.splice(i,1); renderLists();
}
function removeStation(id){const i=stations.findIndex(s=>s.id===id);if(i<0)return;const s=stations[i];if(s.struct){const k=structs.indexOf(s.struct);if(k>=0)structs.splice(k,1);}scene.remove(s.g);map.removeLayer(s.lm);stations.splice(i,1);renderLists();}
window._rmD=removeDelivery; window._rmS=removeStation;
const stText={queued:'대기',loading:'적재',delivering:'배송중',done:'완료',failed:'실패'};
const hpTag=s=>!s?'':s.state==='ok'?'':s.state==='damaged'?`<small style="color:#ffb74d">⚡손상 ${Math.round(s.hp/s.max*100)}%</small>`:`<small style="color:#ef5350">🔥화재 ${Math.round(s.hp/s.max*100)}%</small>`;
window._rep=id=>{ const s=id==='hub'?depot.struct:(stations.find(x=>x.id===id)||{}).struct; if(s) repairStruct(s); };
function renderLists(){
  $('dlist').innerHTML=deliveries.map(d=>{ const sp=resolveItem(d.item), tb=sp.kind==='bomb'?` T${d.tier||3}`:''; return `<div class="item"><span>${d.id}. ${d.name} <small style="opacity:.6">[${sp.emoji} ${d.item}${tb}]</small></span><span><b class="st-${d.status}">${stText[d.status]}</b>${d.status==='queued'?`<span class="x" style="color:#90caf9" onclick="_up(${d.id})">▲</span>`:''}<span class="x" onclick="_rmD(${d.id})">✕</span></span></div>`; }).join('')||'<div style="opacity:.6">지도를 클릭해 추가하세요</div>';
  const hs=depot.struct, hubS=depot.dead?'<small style="color:#ef5350">파괴됨</small>':hpTag(hs);
  $('clist').innerHTML=[`<div class="item"><span>🏭 허브(출발/충전) ${hubS}</span><span>${hs&&!depot.dead&&hs.hp<hs.max?`<span class="x" style="color:#a5d6a7" onclick="_rep('hub')">🔧</span>`:''}<span style="color:#ffca28">H</span></span></div>`].concat(stations.map(s=>`<div class="item"><span>⚡ ${s.name} ${hpTag(s.struct)}</span><span>${s.struct&&s.struct.hp<s.struct.max?`<span class="x" style="color:#a5d6a7" onclick="_rep(${s.id})">🔧</span>`:''}<span class="x" onclick="_rmS(${s.id})">✕</span></span></div>`)).join('');
  $('done').textContent=`${deliveries.filter(d=>d.status==='done').length} / ${deliveries.length}`;
}
// sample data
function addSamples(){
  const cand=binfo.filter(b=>b.area>120).sort(()=>Math.random()-.5);
  const named=cand.filter(b=>b.name); const pool=named.concat(cand);
  const chosen=[]; 
  for(const b of pool){
    if(chosen.length>=6)break; if(Math.hypot(b.x,b.z)<150||Math.abs(b.x)>LIMIT-40||Math.abs(b.z)>LIMIT-40)continue;
    if(chosen.every(c=>Math.hypot(c.x-b.x,c.z-b.z)>260)) chosen.push(b);
  }
  if(!chosen.length){ for(let i=0;i<6;i++) chosen.push({x:rnd(-800,800),z:rnd(-800,800),name:''}); }
  chosen.forEach(b=>addDelivery(b.x,b.z,b.name||undefined));
}
function pickStationSpot(ax,az){
  const nb=nearestBuilding(ax,az,b=>b.area>180&&b.h<45&&!isWater(b.x,b.z)); const p=nb&&nb.d<260?[nb.b.x,nb.b.z]:[ax,az];
  if(!isWater(p[0],p[1])) return p;
  for(let r=40;r<=480;r+=40) for(let a=0;a<8;a++){ const x=p[0]+Math.cos(a*.785)*r, z=p[1]+Math.sin(a*.785)*r; if(Math.abs(x)<LIMIT-30&&Math.abs(z)<LIMIT-30&&!isWater(x,z)&&!isWater(x+9,z)&&!isWater(x-9,z)) return [x,z]; }
  return null;
}
function defaultStations(){
  const k=Math.min(2.6,LIMIT/980), base=[[-560,-400],[580,-320],[120,640],[-380,420]], anchors=base.map(([x,z])=>[x*k,z*k]);
  if(LIMIT>1800) base.forEach(([x,z])=>anchors.push([-x*k*.55,z*k*.7]));
  for(const a of anchors){ const p=pickStationSpot(a[0],a[1]); if(!p) continue; const st=addStation(p[0],p[1],`옥상 충전소 ${nextSt}`); if(st) st.anchor=a; }
}
function reseatStations(){
  for(const s of stations){ if(!s.anchor) continue; const p=pickStationSpot(s.anchor[0],s.anchor[1]); if(!p||(Math.abs(p[0]-s.x)<1&&Math.abs(p[1]-s.z)<1)) continue;
    s.x=p[0]; s.z=p[1]; s.y=surfaceAt(s.x,s.z); s.g.position.set(s.x,s.y,s.z); s.lm.setLatLng(w2ll(s.x,s.z)); if(s.struct){ s.struct.x=s.x; s.struct.z=s.z; s.struct.y=s.y; } }
}
// ===== energy model & planner =====
const rHover=0.12, rSpeed=0.012;
function est(ax,ay,az,bx,by,bz,carry){
  const cy=cruiseY(), v=params.spd, m=carry?1.15:1;
  const climb=Math.max(0,(cy-ay))/10*(rHover+0.2)*m;
  const d=Math.hypot(bx-ax,bz-az); const cr=d/v*(rHover+rSpeed*v)*m;
  const desc=Math.max(0,(cy-by))/8*rHover*m;
  return climb+cr+desc+10*rHover;
}
function nearestCharger(x,z,y,carry){
  const all=chargers(); let best=null,bv=1e9;
  for(const s of all){const e=est(x,y,z,s.x,s.y,s.z,carry); if(e<bv){bv=e;best=s;}} return {s:best,e:bv};
}
function atStation(){ if(!grounded) return null; for(const s of [depot,...stations]) if(Math.hypot(pos.x-s.x,pos.z-s.z)<4) return s; return null; }
function pendingItems(){return deliveries.filter(d=>d.status==='queued');}

function plan(){
  if(depot.dead||depot.struct.state==='burning'){ mission.active=false; mission.q=[]; logMsg('🏭 허브가 가동 불능입니다 — 수리(🔧)/재건(U) 후 임무를 다시 시작하세요'); return; }
  const q=[]; const carried=mission.carried;
  const here=atStation(); const carry=carried.length>0;
  const E=(bx,by,bz)=>est(pos.x,pos.y,pos.z,bx,by,bz,carry);
  const R=12;
  const goCharge=(excl)=>{
    const cands=chargers().filter(s=>s!==excl);
    let ok=cands.filter(s=>battery>=E(s.x,s.y,s.z)+5);
    let pick;
    if(carry&&carried[0]){const n=carried[0]; pick=(ok.length?ok:cands).sort((a,b)=>(E(a.x,a.y,a.z)+est(a.x,a.y,a.z,n.x,n.y,n.z,true))-(E(b.x,b.y,b.z)+est(b.x,b.y,b.z,n.x,n.y,n.z,true)))[0];}
    else pick=(ok.length?ok:cands).sort((a,b)=>E(a.x,a.y,a.z)-E(b.x,b.y,b.z))[0];
    if(!pick) return false;
    q.push({t:'fly',x:pick.x,z:pick.z},{t:'land',s:pick},{t:'charge',s:pick}); logMsg(`배터리 ${battery.toFixed(0)}% - ${pick===depot?'허브':pick.name}로 이동해 충전`); return true;
  };
  if(!carry){
    const pend=pendingItems();
    if(!pend.length){
      if(here===depot){ mission.active=false; mission.finished=true; setStatus('임무 완료'); logMsg('모든 배송 완료. 허브에서 대기'); return; }
      // return to depot
      if(battery>=E(depot.x,depot.y,depot.z)+R){ q.push({t:'fly',x:depot.x,z:depot.z},{t:'land',s:depot}); logMsg('허브로 복귀'); }
      else goCharge(null);
    } else {
      if(here===depot){
        if(battery<97){ q.push({t:'charge',s:depot}); }
        else q.push({t:'load'});
      } else {
        if(battery>=E(depot.x,depot.y,depot.z)+R){ q.push({t:'fly',x:depot.x,z:depot.z},{t:'land',s:depot}); logMsg('화물 적재를 위해 허브로 이동'); }
        else goCharge(null);
      }
    }
  } else {
    const n=carried[0];
    const back=nearestCharger(n.x,n.z,n.y,false);
    const need=E(n.x,n.y,n.z)+back.e+R;
    if(battery>=need){ q.push({t:'fly',x:n.x,z:n.z},{t:'deliver',d:n}); }
    else if(here&&battery>=99){ // even full battery cannot do it
      n.status='failed'; carried.shift(); logMsg(`배송지 ${n.id}: 현재 배터리로 도달 불가 - 건너뜀`); renderLists(); if(!carried.length) {} return;
    }
    else if(!goCharge(here)){ n.status='failed'; carried.shift(); renderLists(); }
  }
  mission.q=(mission.q||[]).concat(q);
}

// ===== step execution =====
const stepState={};
function setStatus(t){ $('status').textContent=t; }
function steer3(gx,gy,gz,hMax,vMax,dt,acc=1.4){
  const dx=gx-pos.x,dz=gz-pos.z,dy=gy-pos.y,hd=Math.hypot(dx,dz);
  const hs=hd>.02?Math.min(hMax,hd*.6+.15):0; const vs=Math.sign(dy)*Math.min(vMax,Math.abs(dy)*.7+.1);
  const wx=hd>.001?dx/hd*hs:0,wz=hd>.001?dz/hd*hs:0; const k=1-Math.exp(-dt*acc);
  vel.x+=(wx-vel.x)*k; vel.y+=(vs-vel.y)*k; vel.z+=(wz-vel.z)*k;
  const p0=pos.clone(); pos.addScaledVector(vel,dt); totalDist+=pos.distanceTo(p0);
  return hd;
}
function runStep(st,dt){
  const sp=params.spd;
  switch(st.t){
    case 'fly': {
      st.T=(st.T||0)+dt;
      if(!st.cam){st.cam=1; if(autoCam()&&(camMode==='hub'||camMode==='cargo')) setCam('follow'); logMsg('이륙');}
      if(st.T<2){ setStatus('모터 가동'); grounded=false; vel.multiplyScalar(.9); return false; }
      grounded=false;
      const cy=cruiseY(); const allowH=pos.y>safeY-1;
      setStatus(allowH?'순항 비행':'상승 중');
      const hd=steer3(st.x,cy,st.z,allowH?sp:0,10,dt,1.1);
      return hd<2&&Math.hypot(vel.x,vel.z)<1.5&&Math.abs(pos.y-cy)<6;
    }
    case 'rope': {
      setStatus('윈치 회수'); ropeLoc=Math.max(0,ropeLoc-dt*4); vel.multiplyScalar(.9);
      if(ropeLoc<=.05){ropeLoc=0;dockPackage(false);return true;} return false;
    }
    case 'land': {
      const s=st.s; const ty=surfaceAt(s.x,s.z)+REST_Y; setStatus('착륙 중');
      steer3(s.x,ty,s.z,3,7,dt,1.6);
      if(Math.abs(pos.y-ty)<.12&&vel.length()<.4){pos.y=ty;vel.set(0,0,0);grounded=true;return true;}
      return false;
    }
    case 'charge': {
      const kk=st.s.dead?0:pwr(st.s); if(kk===0){ logMsg('⚡ 충전 설비 고장 — 다른 충전소를 찾습니다'); mission.q=[]; return true; } setStatus(kk<1?'충전 중 (설비 손상 40%)':'무선 충전 중'); if(kk===1) st.s.g.userData.ringM.emissiveIntensity=.8+.7*Math.sin(simTime*6);
      if(!st.init){st.init=1;chargeCount++;st.s.g.userData.charging=true; if(st.s===depot&&autoCam()) setCam('hub'); logMsg('무선 충전 시작');}
      battery=Math.min(100,battery+dt*2.2*kk);
      if(battery>=100){st.s.g.userData.ringM.emissiveIntensity=.8;logMsg('충전 완료 100%');return true;}
      return false;
    }
    case 'load': {
      st.T=(st.T||0)+dt;
      if(depot.dead||depot.struct.state==='burning'){ if(st.pend) st.pend.forEach(d=>{if(d.status==='loading')d.status='queued';}); hubAnim.open=0;hubAnim.run=false; hubAnim.items.forEach(it=>depot.g&&depot.g.remove(it.m)); hubAnim.items.length=0; mission.active=false; mission.q=[]; renderLists(); logMsg('🔥 허브 화재 — 컨베이어 가동 중단, 임무 중단'); return true; }
      if(!st.init){ st.init=1; st.pend=pendingItems().slice(0,capFn()); st.gap=st.pend.length>10?.25:st.pend.length>5?.5:.9; st.pend.forEach(d=>d.status='loading'); renderLists(); st.total=1.2+st.pend.length*st.gap+2.8+1.2; st.spawned=0; if(autoCam()) setCam('hub'); logMsg('허브 해치 개방 - 컨베이어 벨트로 물품 적재 시작'); }
      const T=st.T, n=st.pend.length;
      hubAnim.open=T<1.2?T/1.2:(T>st.total-1.2?Math.max(0,(st.total-T)/1.2):1);
      hubAnim.run=T>1&&T<st.total-1.2;
      setStatus(T<1.2?'해치 개방':T>st.total-1.2?'해치 폐쇄':'컨베이어 적재 중');
      while(st.spawned<n&&T>=1.2+st.spawned*st.gap){ const d=st.pend[st.spawned]; const m=makeItemMesh(d.item); m.scale.setScalar(1.5); m.position.set(-12,1.4,0); depot.g.add(m); hubAnim.items.push({m,t0:T}); st.spawned++; logMsg(`컨베이어 투입: ${d.item} (배송지 ${d.id})`); }
      for(const it of hubAnim.items.slice()){
        const a=T-it.t0;
        if(a<2.2) it.m.position.set(-12+10.5*(a/2.2),1.4,0);
        else if(a<2.8){ const k=(a-2.2)/.6; it.m.position.set(-1.5+1.5*k,1.4+Math.sin(k*Math.PI)*.8-.5*k,0); it.m.scale.setScalar(1.5*(1-.4*k)); }
        else { depot.g.remove(it.m); hubAnim.items.splice(hubAnim.items.indexOf(it),1); }
      }
      if(T>=st.total){ mission.carried=st.pend.slice(); dockPackage(true); hubAnim.open=0; hubAnim.run=false; renderLists(); logMsg(`적재 완료: ${st.pend.map(d=>d.id).join(', ')}번 배송 예정`); return true; }
      return false;
    }
    case 'deliver': {
      const d=st.d; if(d.status!=='delivering'){d.status='delivering'; renderLists(); if(autoCam()) setCam('cargo');}
      const ty=surfaceAt(d.x,d.z); st.ph=st.ph||'desc'; st.T=(st.T||0)+dt;
      if(st.ph==='desc'){ setStatus(`배송지 ${d.id} 하강`); steer3(d.x,ty+DROP_H,d.z,3,12,dt,1.5); if(Math.abs(pos.y-(ty+DROP_H))<.4&&vel.length()<.6){st.ph='lower';} }
      else if(st.ph==='lower'){ setStatus('윈치로 화물 하강'); steer3(d.x,ty+DROP_H,d.z,2,2,dt,2); ropeLoc=Math.min(DROP_H/S-1.1,ropeLoc+dt*2.2); if(ropeLoc>=DROP_H/S-1.1-.01){st.ph='rel';st.T=0;} }
      else if(st.ph==='rel'){ setStatus('화물 분리'); steer3(d.x,ty+DROP_H,d.z,2,2,dt,2);
        if(st.T>.8&&pkgAttached){ const wp=pkg.getWorldPosition(new THREE.Vector3()); drone.remove(pkg); scene.add(pkg); pkg.scale.setScalar(S); pkg.position.set(d.x,ty+.45*S,d.z); pkg.rotation.set(0,0,0); pkgAttached=false; d.pkg=pkg.clone(); scene.add(d.pkg); d.pkg.position.copy(pkg.position); d.pkg.traverse(o=>{if(o.isMesh)o.castShadow=true;}); scene.remove(pkg); pkgShown=false;
          triggerEffect(d); d.status='done'; d.beam.material.color.set(0x66bb6a); d.ring.material.color.set(0x66bb6a); d.lm.setIcon(lIcon('✓','#2e7d32')); mission.carried.shift(); renderLists(); logMsg(`배송지 ${d.id} (${d.name}) 배송 완료`); }
        if(st.T>1.8) st.ph='raise'; }
      else { setStatus('윈치 회수'); steer3(d.x,ty+DROP_H,d.z,2,2,dt,2); ropeLoc=Math.max(0,ropeLoc-dt*4); if(ropeLoc<=.05){ropeLoc=0; dockPackage(mission.carried.length>0); if(autoCam()&&!fxList.some(f=>f.cam)) setCam('follow'); return true;} }
      return false;
    }
  }
  return true;
}

function simulate(dt){
  simTime+=dt;
  if(!droneDead) droneSim(dt);
  if(appMode==='car') carStep(dt/simSpeedMul);
}
function droneSim(dt){
  if(!ctl.manual) ctl.hdg=null;
  if(shorting){ vel.multiplyScalar(1-dt*.8); vel.y-=6*dt; pos.addScaledVector(vel,dt); const gnd=terrainY(pos.x,pos.z)+REST_Y; if(pos.y<gnd){pos.y=gnd;vel.set(0,0,0);} rotorPower*=.92; waterContact(dt); return; }
  if(droneHp<45&&!grounded){ vel.y-=1.4*dt; vel.x+=Math.sin(simTime*3)*dt; }
  if(ctl.manual){ manualStep(dt/simSpeedMul); setStatus('수동 조종'); }   // 수동 조종은 시뮬 배속과 무관하게 실시간
  else if(ctl.hold&&!grounded){ steer3(ctl.hx,ctl.hy,ctl.hz,0,6,dt,1.5); setStatus('관제 정지(호버링)'); }
  else if(mission.active||mission.step||(mission.q&&mission.q.length)){
    if(!mission.step){
      if((!mission.q||!mission.q.length)&&mission.active) plan();
      if(mission.q&&mission.q.length) mission.step=mission.q.shift();
    }
    if(mission.step){ if(runStep(mission.step,dt)) mission.step=null; }
  } else { vel.multiplyScalar(.9); }
  // battery
  if(!grounded){
    const hs=Math.hypot(vel.x,vel.z); let r=rHover+rSpeed*hs+(vel.y>.5?.02*vel.y:0); if(mission.carried.length||!pkgAttached===false&&pkgShown) r*=1.15; if(droneHp<45) r*=1.6;
    battery=Math.max(0,battery-r*dt); if(battery<25&&!ctl.warned){ctl.warned=true;logMsg('경고: 배터리 25% 미만');} if(battery>60)ctl.warned=false;
    if(battery<=0&&mission.active){ mission.active=false; mission.step=null; mission.q=[]; setStatus('배터리 방전 - 비상착륙'); logMsg('배터리 방전! 비상 착륙'); const ty=surfaceAt(pos.x,pos.z)+REST_Y; pos.y=ty; vel.set(0,0,0); grounded=true; }
  }
  if(trCount<TRN&&!grounded&&Math.floor(simTime*2)!==Math.floor((simTime-dt)*2)){ trPos[trCount*3]=pos.x;trPos[trCount*3+1]=pos.y;trPos[trCount*3+2]=pos.z;trCount++;trGeo.setDrawRange(0,trCount);trGeo.attributes.position.needsUpdate=true; }
  waterContact(dt);
}

// ===== visuals =====
let hudT=0, headY=0; const camGoal=new THREE.Vector3(),lookGoal=new THREE.Vector3(); let camMode='free';
function visuals(dt,t){
  const flying=!grounded; rotorPower+=((flying?1:0)-rotorPower)*Math.min(1,dt*(flying?2:1.2));
  wobT+=dt; const wob=flying?Math.sin(wobT*2.3)*.08:0;
  drone.position.set(pos.x,pos.y+wob,pos.z);
  const hv=Math.hypot(vel.x,vel.z);
  if(ctl.manual&&ctl.hdg!=null&&camMode!=='free'){let dy=ctl.hdg-drone.rotation.y;dy=Math.atan2(Math.sin(dy),Math.cos(dy));drone.rotation.y+=dy*Math.min(1,dt*4);}
  else if(hv>1.5){let dy=Math.atan2(vel.x,vel.z)-drone.rotation.y;dy=Math.atan2(Math.sin(dy),Math.cos(dy));drone.rotation.y+=dy*Math.min(1,dt*2.5);}
  const loc=new THREE.Vector3(vel.x,0,vel.z).applyAxisAngle(new THREE.Vector3(0,1,0),-drone.rotation.y);
  const tp=THREE.MathUtils.clamp(loc.z*.02,-.4,.4),tr=THREE.MathUtils.clamp(-loc.x*.02,-.4,.4);
  body.rotation.x+=(tp-body.rotation.x)*Math.min(1,dt*4); body.rotation.z+=(tr-body.rotation.z)*Math.min(1,dt*4);
  if(pkgAttached){pkg.rotation.z=Math.sin(t*1.6)*.03-loc.x*.008;pkg.rotation.x=loc.z*.008;}
  updateRope();
  if(hubAnim.door) hubAnim.door.position.z=hubAnim.open*3.6; if(hubAnim.tex&&hubAnim.run) hubAnim.tex.offset.x-=dt*.8;
  rotors.forEach(r=>{r.g.rotation.y+=r.dir*dt*rotorPower*90*(r.out?.1:1); r.disc.material.opacity=.03+.13*rotorPower;});
  const blink=Math.sin(t*6)>0; navR.visible=navG.visible=blink||!flying;
  // downwash
  const alt=Math.max(pos.y-surfaceAt(pos.x,pos.z),.1);
  for(let i=0;i<dwN;i++){
    dwLife[i]-=dt;
    if(dwLife[i]<=0){dwLife[i]=rnd(.4,1.1);const a=Math.random()*6.28,rr=Math.random()*5; dwPos[i*3]=pos.x+Math.cos(a)*rr;dwPos[i*3+1]=rotorPower>.3?pos.y-1:-1000;dwPos[i*3+2]=pos.z+Math.sin(a)*rr;}
    if(dwPos[i*3+1]>-900){dwPos[i*3+1]-=dt*Math.min(alt*1.2,25); if(alt<1.2) dwPos[i*3+1]=-1000;}
  }
  dwGeo.attributes.position.needsUpdate=true;
  // shadow
  sun.target.position.set(drone.position.x,0,drone.position.z); sun.position.copy(sunVec).multiplyScalar(1200).add(sun.target.position);
  halo.position.copy(drone.position);
  // markers pulse
  deliveries.forEach(d=>{d.ring.scale.setScalar(1+.08*Math.sin(t*3+d.id));});
  clouds.forEach(c=>{c.position.x+=dt*4;if(c.position.x>3800)c.position.x=-3800;});
  // HUD
  hudT+=dt; if(hudT>.12){ hudT=0;
  const [lat,lon]=w2ll(pos.x,pos.z);
  $('ll').textContent=`${lat.toFixed(5)}, ${lon.toFixed(5)}`;
  $('hh').textContent=`${Math.max(0,pos.y-REST_Y-depot.y).toFixed(0)} m`;
  $('vv').textContent=`${(vel.length()*3.6).toFixed(0)} km/h`;
  $('load').textContent=mission.carried.length;
  $('dist').textContent=totalDist>1000?(totalDist/1000).toFixed(2)+' km':totalDist.toFixed(0)+' m';
  $('chgn').textContent=chargeCount; $('clk').textContent=fmtT(simTime);
  $('bat').textContent=battery.toFixed(0)+'%'; const bb=$('batbar'); bb.style.width=battery+'%'; bb.style.background=battery<20?'#e53935':battery<45?'#fbc02d':'#43a047';
  }
  if(hudT===0&&!mission.active&&!mission.step&&!mission.finished&&ready&&!droneDead&&!shorting&&appMode==='drone'&&!ctl.manual&&!ctl.hold) setStatus('대기');
  updateEffects(dt);
  camera.position.sub(lastShake); lastShake.set(0,0,0);
  updateCamera(dt);
  if(shake>.02){ lastShake.set((Math.random()-.5)*shake,(Math.random()-.5)*shake,(Math.random()-.5)*shake); camera.position.add(lastShake); }
}
function updateCamera(dt){
  if(camMode==='free'){ controls.update(); return; }
  const k=1-Math.exp(-dt*3), carM=appMode==='car'&&(carObj.visible||car.dead), F=carM?carObj:drone, dp=carM?new THREE.Vector3(car.x,car.y,car.z):drone.position;
  if(camMode==='bomb'){
    const b=bombs[0]; if(b){ const bp=b.m.position; camGoal.set(bp.x+26,bp.y+12,bp.z+26); camera.position.lerp(camGoal,1-Math.exp(-dt*6)); camera.lookAt(bp); return; }
  }
  if(camMode==='follow'||camMode==='bomb'){ const back=carM?new THREE.Vector3(0,5.5,-13):new THREE.Vector3(0,14,-38); back.applyAxisAngle(new THREE.Vector3(0,1,0),carM?car.h:drone.rotation.y); camGoal.copy(dp).add(back); lookGoal.copy(dp); if(carM) lookGoal.y+=1.5; }
  else if(camMode==='top'){ camGoal.set(dp.x,dp.y+260,dp.z+.1); lookGoal.copy(dp); }
  else if(camMode==='over'){ camGoal.set(0,LIMIT*1.5,LIMIT*1.3); lookGoal.set(0,0,0); }
  else if(camMode==='fx'){ camGoal.set(fxPos.x+fxDist,fxPos.y+fxDist*.6,fxPos.z+fxDist); lookGoal.set(fxPos.x,fxPos.y+fxLook,fxPos.z); }
  else if(camMode==='hub'){ camGoal.set(depot.x+15,depot.y+6,depot.z+17); lookGoal.set(depot.x-5,depot.y+2.5,depot.z); }
  else { camGoal.copy(dp).add(new THREE.Vector3(18,-4,18)); lookGoal.copy(pkg.getWorldPosition(new THREE.Vector3())); const gy=surfaceAt(camGoal.x,camGoal.z)+3; camGoal.y=Math.max(camGoal.y,gy); }
  camera.position.lerp(camGoal,k); camera.lookAt(lookGoal);
}
function setCam(m){
  camMode=m; controls.enabled=(m==='free');
  document.querySelectorAll('[data-cam]').forEach(b=>b.classList.toggle('on',b.dataset.cam===m));
  if(m==='free'){ controls.target.copy(drone.position); }
}
document.querySelectorAll('[data-cam]').forEach(b=>b.onclick=()=>setCam(b.dataset.cam));

// ===== UI =====
function setMode(m){ mode=m; ['view','del','chg','go','strike'].forEach(k=>$('m-'+k).classList.remove('on')); $('m-'+m).classList.add('on'); $('b-strike').classList.toggle('on',m==='strike'); if(m==='strike') logMsg('🎯 폭격 지정 모드 — 3D 화면 또는 지도를 클릭하면 그 지점 하늘에서 폭탄이 떨어집니다'); }
$('m-view').onclick=()=>setMode('view'); $('m-del').onclick=()=>setMode('del'); $('m-chg').onclick=()=>setMode('chg'); $('m-go').onclick=()=>setMode('go'); $('m-strike').onclick=()=>setMode('strike');
function handleAdd(x,z,shift){ if(!ready)return; if(mode==='strike'||shift){ strikeAt(x,z); return; } if(mode==='go'){const [la,lo]=w2ll(x,z); loadWorld(la,lo,'선택 지점'); return;} if(Math.abs(x)>LIMIT||Math.abs(z)>LIMIT){logMsg('범위 밖입니다. 위치 이동 모드로 이 지역을 먼저 불러오세요');return;} if(mode==='del') addDelivery(x,z); else if(mode==='chg') addStation(x,z); }
map.on('click',e=>{const [x,z]=ll2w(e.latlng.lat,e.latlng.lng); handleAdd(x,z,e.originalEvent&&e.originalEvent.shiftKey);});
let downAt=null; const mv=new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown',e=>downAt=[e.clientX,e.clientY]);
renderer.domElement.addEventListener('pointerup',e=>{
  if(!downAt||Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])>4)return;
  mv.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1); ray.setFromCamera(mv,camera);
  const objs=[]; if(bmesh)objs.push(bmesh); if(groundMesh)objs.push(groundMesh);
  const h=ray.intersectObjects(objs,true)[0]; if(h) handleAdd(h.point.x,h.point.z,e.shiftKey);
});
$('sample').onclick=()=>{if(ready)addSamples();};
$('start').onclick=()=>{
  if(!ready)return; if(droneDead){logMsg('기체가 파괴되었습니다 (Enter로 재투입)');return;} if(osmBusy){logMsg('건물·도로 데이터를 불러오는 중입니다. 완료 후 시작하세요');return;} if(mission.active){logMsg('이미 진행 중');return;}
  if(!pendingItems().length&&!mission.carried.length){logMsg('배송지를 먼저 추가하세요');return;}
  mission.active=true; mission.finished=false; mission.q=[]; paused=false; $('pause').textContent='일시정지';
  logMsg(`임무 시작: 배송지 ${pendingItems().length}곳, 충전소 ${stations.length+1}곳`);
  if(camMode==='free') setCam('over');
};
$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'재개':'일시정지';};
$('reset').onclick=()=>{
  mission.active=false;mission.step=null;mission.q=[];mission.carried=[];mission.finished=false;
  deliveries.forEach(d=>{scene.remove(d.g);if(d.pkg)scene.remove(d.pkg);map.removeLayer(d.lm);}); deliveries.length=0; nextDel=1;
  pos.set(0,depot.y+REST_Y,0);vel.set(0,0,0);grounded=true;battery=100;totalDist=0;chargeCount=0;simTime=0;trCount=0;trGeo.setDrawRange(0,0);ropeLoc=0;dockPackage(false);
  clearFx(); if(droneDead) respawnDrone(); pos.set(depot.x,depot.y+REST_Y,depot.z); vel.set(0,0,0); grounded=true; lTrail.setLatLngs([]); renderLists(); setStatus('대기'); logMsg('초기화 완료 (손상된 시설 수리, 파괴된 허브 재건)');
};
$('carspd').oninput=()=>{ $('carspdv').textContent=$('carspd').value+'%'; };
$('simspd').onchange=e=>simSpeedMul=+e.target.value;
$('spd').oninput=e=>{params.spd=+e.target.value;$('spdv').textContent=e.target.value;};
$('alt').oninput=e=>{params.alt=+e.target.value;$('altv').textContent=e.target.value;};
$('sun').oninput=e=>setSun(+e.target.value);
$('cloud').oninput=e=>{const v=+e.target.value/100;clouds.forEach(c=>c.visible=c.userData.idx<v);};
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});

// ===== control center / hub =====
const ctl={hold:false,manual:false,hx:0,hy:0,hz:0,warned:false};
const hubAnim={open:0,run:false,items:[],door:null,tex:null};
const autoCam=()=>$('autocam').checked;
function buildHub(g){
  const wall=new THREE.MeshStandardMaterial({color:0xf3f5f7,roughness:.6});
  const b=new THREE.Mesh(new THREE.BoxGeometry(9,7,9),wall); b.position.set(-17,3.5,0); b.castShadow=b.receiveShadow=true; g.add(b);
  const roof=new THREE.Mesh(new THREE.BoxGeometry(9.6,.5,9.6),new THREE.MeshStandardMaterial({color:0x1e88e5})); roof.position.set(-17,7.2,0); g.add(roof);
  const op=new THREE.Mesh(new THREE.BoxGeometry(.2,3.2,3.2),new THREE.MeshBasicMaterial({color:0x05080c})); op.position.set(-12.45,2.2,0); g.add(op);
  const door=new THREE.Mesh(new THREE.BoxGeometry(.35,3.4,3.4),new THREE.MeshStandardMaterial({color:0x90a4ae,metalness:.6,roughness:.4})); door.position.set(-12.3,2.2,0); g.add(door); hubAnim.door=door;
  const c=document.createElement('canvas'); c.width=64; c.height=64; const k=c.getContext('2d'); k.fillStyle='#2a2d31'; k.fillRect(0,0,64,64); k.fillStyle='#14161a'; for(let i=0;i<4;i++)k.fillRect(i*16,0,4,64);
  const tex=new THREE.CanvasTexture(c); tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.repeat.set(8,1); hubAnim.tex=tex;
  const side=new THREE.MeshStandardMaterial({color:0x37474f}); const top=new THREE.MeshStandardMaterial({map:tex,roughness:.9});
  const belt=new THREE.Mesh(new THREE.BoxGeometry(11,.3,2.6),[side,side,top,side,side,side]); belt.position.set(-7,.65,0); belt.castShadow=belt.receiveShadow=true; g.add(belt);
  for(const z of [-1.4,1.4]){ const r=new THREE.Mesh(new THREE.BoxGeometry(11,.5,.2),new THREE.MeshStandardMaterial({color:0xffc107})); r.position.set(-7,.9,z); g.add(r); }
  for(const x of [-11.5,-7,-2.5]) for(const z of [-1.2,1.2]){ const l=new THREE.Mesh(new THREE.BoxGeometry(.2,.5,.2),side); l.position.set(x,.25,z); g.add(l); }
}
const _fv=new THREE.Vector3();
function manualStep(dt){
  if(droneDead) return;
  const K=keys, cl=v=>Math.max(-1,Math.min(1,v));
  const f=cl(((K.KeyW||K.ArrowUp)?1:0)-((K.KeyS||K.ArrowDown)?1:0)+DGI.y), r=cl(((K.KeyD||K.ArrowRight)?1:0)-((K.KeyA||K.ArrowLeft)?1:0)+DGI.x), u=cl((K.KeyR?1:0)-(K.KeyF?1:0)+DGI.z), boost=(K.ShiftLeft||K.ShiftRight||DGI.boost)?2.2:1;
  // 기수(heading)를 따로 관리: 후진·옆이동 때 기체가 속도 방향으로 돌아 카메라가 따라 도는 '빙빙' 현상 방지
  const yawIn=cl((K.KeyE?1:0)-(K.KeyQ?1:0)+DGI.yaw);
  if(ctl.hdg==null) ctl.hdg=drone.rotation.y;
  if(camMode==='free'){ camera.getWorldDirection(_fv); _fv.y=0; if(_fv.lengthSq()<1e-4) _fv.set(Math.sin(ctl.hdg),0,Math.cos(ctl.hdg)); _fv.normalize(); ctl.hdg=Math.atan2(_fv.x,_fv.z); }
  else { ctl.hdg-=(yawIn*1.6+(f>.2?r*f*.7:0))*dt; _fv.set(Math.sin(ctl.hdg),0,Math.cos(ctl.hdg)); }
  if(grounded){
    vel.set(0,0,0); pos.y=surfaceAt(pos.x,pos.z)+REST_Y; const st=atStation();
    if(st){ battery=Math.min(100,battery+dt*2.2*pwr(st)); if(!st.struct||st.struct.state==='ok') st.g.userData.ringM.emissiveIntensity=.8+.7*Math.sin(simTime*6); }
    if(u>0) grounded=false; return;
  }
  const sp=params.spd*boost, k=1-Math.exp(-dt*2.2);
  const wx=(_fv.x*f-_fv.z*r)*sp, wz=(_fv.z*f+_fv.x*r)*sp, wy=u*7*(boost>1?1.4:1);
  vel.x+=(wx-vel.x)*k; vel.y+=(wy-vel.y)*k; vel.z+=(wz-vel.z)*k;
  const px=pos.x,pz=pos.z, p0=pos.clone(); pos.addScaledVector(vel,dt); totalDist+=pos.distanceTo(p0);
  pos.x=THREE.MathUtils.clamp(pos.x,-LIMIT,LIMIT); pos.z=THREE.MathUtils.clamp(pos.z,-LIMIT,LIMIT);
  const b=buildingAt(pos.x,pos.z);
  if(b&&pos.y-(b.curTop+REST_Y)<-1.2){                      // flew into the side of a building
    const imp=Math.hypot(vel.x,vel.z); pos.x=px; pos.z=pz; vel.x*=-.2; vel.z*=-.2;
    if(imp>1.5){ shake=Math.max(shake,Math.min(2,imp*.1)); burst(sparks,drone.position,Math.min(40,imp*3),6,[COL(0xffe082),COL(0xffffff)],.5,14,.4); SFX.thud(drone.position,Math.min(.6,.15+imp*.025)); noise(.2,2500,300,Math.min(.5,imp*.03),'lowpass',drone.position); if($('deathOn').checked) hitDrone(imp*7,'건물 충돌'); }
  }
  const s2=surfaceAt(pos.x,pos.z)+REST_Y;
  if(pos.y<=s2){
    if(vel.y<-8&&$('deathOn').checked) hitDrone((-vel.y-8)*6,'경착륙');
    pos.y=s2; if(u<=0&&Math.hypot(vel.x,vel.z)<3){ vel.set(0,0,0); grounded=true; } else if(vel.y<0) vel.y=0;
  }
}
const homeOpen=()=>$('home').style.display!=='none';
addEventListener('keydown',e=>{
  const tg=e.target.tagName; if(tg==='INPUT'||tg==='SELECT'||tg==='TEXTAREA'){ if(e.key==='Escape') e.target.blur(); return; }
  if(askGo){ e.preventDefault(); if(e.code==='KeyY'||e.code==='Enter') answerUnsu(true); else if(e.code==='KeyN'||e.code==='Escape') answerUnsu(false); return; }
  if(e.code==='F1'||e.key==='?'){ e.preventDefault(); const h=$('help'); h.style.display=h.style.display==='flex'?'none':'flex'; return; }
  if(e.code==='Escape'){ if($('help').style.display==='flex'){ $('help').style.display='none'; return; } if(!homeOpen()) showHome(); return; }
  if(homeOpen()) return;
  keys[e.code]=true; if(e.repeat) return;
  if(e.code==='Tab'){ e.preventDefault(); document.body.classList.toggle('zen'); return; }
  if(e.code==='Space'){ e.preventDefault(); if(appMode==='drone'){ dropFromDrone(); fireT=.45; } return; }
  if(/^Digit[0-9]$/.test(e.code)){ if(payMode!=='bomb') setPayMode('bomb'); setTier(e.code==='Digit0'?10:+e.code.slice(5)); return; }
  switch(e.code){
    case 'BracketRight': setTier(Math.min(TMAX,selTier+1)); break;
    case 'BracketLeft': setTier(Math.max(1,selTier-1)); break;
    case 'KeyI': setPayMode(payMode==='bomb'?'item':'bomb'); break;
    case 'KeyB': setMode(mode==='strike'?'del':'strike'); break;
    case 'KeyG': if(appMode==='drone') $('manual').click(); break;
    case 'KeyH': if(appMode==='drone') $('rtl').click(); break;   // car mode: horn (held, see soundTick)
    case 'KeyK': $('b-snd').click(); break;
    case 'KeyJ': $('b-music').click(); break;
    case 'KeyP': $('pause').click(); break;
    case 'KeyC': { const order=['follow','free','top','over','cargo','hub']; setCam(order[(order.indexOf(camMode)+1)%order.length]); break; }
    case 'KeyM': $('mapbtn').click(); break;
    case 'KeyT': $('start').click(); break;
    case 'KeyU': if(depot.dead) $('rebuildhub').click(); break;
    case 'KeyX': setAppMode(appMode==='drone'?'car':'drone'); break;
    case 'KeyN': $('bombcam').click(); logMsg('폭발 카메라 연출: '+($('bombcam').checked?'켬':'끔')); break;
    case 'Enter': if(appMode==='drone'&&droneDead) respawnDrone(); else if(appMode==='car'&&car.dead) respawnCar(); break;
  }
});
addEventListener('keyup',e=>{ keys[e.code]=false; });
addEventListener('blur',()=>{ for(const k in keys) keys[k]=false; });
$('hold').onclick=()=>{ctl.hold=!ctl.hold;ctl.hx=pos.x;ctl.hy=pos.y;ctl.hz=pos.z;$('hold').classList.toggle('on',ctl.hold);logMsg(ctl.hold?'관제: 제자리 정지(호버링)':'관제: 정지 해제');};
$('manual').onclick=()=>{ctl.manual=!ctl.manual;$('manual').classList.toggle('on',ctl.manual);if(ctl.manual){setCam('follow');logMsg('관제: 수동 조종 전환 (WASD/RF)');}else logMsg('관제: 자동 임무 복귀');};
$('rtl').onclick=()=>{
  if(!ready||droneDead)return;
  if(mission.step&&mission.step.t==='load'&&mission.step.pend){ mission.step.pend.forEach(d=>d.status='queued'); hubAnim.open=0;hubAnim.run=false; hubAnim.items.forEach(it=>depot.g.remove(it.m)); hubAnim.items.length=0; }
  mission.carried.forEach(d=>{if(d.status!=='done')d.status='queued';}); mission.carried=[];
  mission.active=false; mission.step=null; mission.finished=false;
  ctl.manual=false; ctl.hold=false; $('manual').classList.remove('on'); $('hold').classList.remove('on');
  const q=[]; if(ropeLoc>.05) q.push({t:'rope'}); else dockPackage(false);
  if(!grounded||Math.hypot(pos.x-depot.x,pos.z-depot.z)>4){ q.push({t:'fly',x:depot.x,z:depot.z},{t:'land',s:depot},{t:'charge',s:depot}); }
  mission.q=q; renderLists(); logMsg('관제: 긴급 복귀 명령 - 허브로 귀환 후 충전');
};
window._up=id=>{const i=deliveries.findIndex(d=>d.id===id);if(i<0)return;const first=deliveries.findIndex(d=>d.status==='queued');if(first<0||i===first)return;const [it]=deliveries.splice(i,1);deliveries.splice(first,0,it);renderLists();logMsg(`관제: 배송지 ${id} 우선 배송 지정`);};

// ===== tile layers / OSM fetch (parallel mirrors) =====
let baseLayer='sat';
function tileUrl(k,z,x,y){ const b=BASEMAPS[k]||BASEMAPS.sat; const sd=b.s?b.s[(x+y)%b.s.length]:''; return b.u.replace('{s}',sd).replace('{z}',z).replace('{x}',x).replace('{y}',y); }
// ===== OSM loader: hedged mirror requests, IndexedDB cache, progressive apply =====
const OVP=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter','https://overpass.private.coffee/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass.osm.jp/api/interpreter'];
function idb(){ return new Promise((res,rej)=>{ const r=indexedDB.open('dronesim',1); r.onupgradeneeded=()=>r.result.createObjectStore('osm'); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); }
async function cacheGet(k){ try{ const db=await idb(); return await new Promise(res=>{ const q=db.transaction('osm').objectStore('osm').get(k); q.onsuccess=()=>{ const v=q.result; res(v&&Date.now()-v.t<7*864e5?v.d:null); }; q.onerror=()=>res(null); }); }catch(e){ return null; } }
async function cachePut(k,d){ try{ const db=await idb(); db.transaction('osm','readwrite').objectStore('osm').put({t:Date.now(),d},k); }catch(e){} }
async function overpass(q){
  const ctrls=[]; let done=false;
  const attempt=(ep,delay)=>new Promise((res,rej)=>{
    setTimeout(async()=>{
      if(done) return rej(new Error('skip'));
      const ac=new AbortController(); ctrls.push(ac); const tm=setTimeout(()=>ac.abort(),55000);
      try{ const r=await fetch(ep+'?data='+encodeURIComponent(q),{signal:ac.signal}); if(!r.ok) throw new Error('http '+r.status); const j=await r.json(); if(!j.elements) throw new Error('empty'); res(j); }
      catch(e){ rej(e); } finally{ clearTimeout(tm); }
    },delay);
  });
  try{ const j=await Promise.any(OVP.map((ep,i)=>attempt(ep,i*3000))); done=true; ctrls.forEach(c=>c.abort()); return j; }
  catch(e){ done=true; return null; }
}
async function fetchOSM(kind){
  const R=RADIUS+(RADIUS<=2000?200:350), dla=R/KZ, dlo=R/KX;
  const bb=`${(LAT0-dla).toFixed(6)},${(LON0-dlo).toFixed(6)},${(LAT0+dla).toFixed(6)},${(LON0+dlo).toFixed(6)}`;
  const key=`${kind}_${LAT0.toFixed(4)}_${LON0.toFixed(4)}_${RADIUS}`;
  const c=await cacheGet(key); if(c) return {data:c,cached:true};
  let q;
  if(kind==='bld'){ const cap=RADIUS<=1000?9000:RADIUS<=2000?18000:RADIUS<=3000?26000:36000; q=`[out:json][timeout:75];(way["building"](${bb});relation["building"](${bb});way["building:part"](${bb}););out tags geom ${cap+4000};`; }
  else if(kind==='road'){ const cls=RADIUS<=1500?'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link':'motorway|trunk|primary|secondary|tertiary|unclassified|residential|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link'; q=`[out:json][timeout:60];way["highway"~"^(${cls})$"](${bb});out tags geom 30000;`; }
  else q=`[out:json][timeout:60];(way["natural"="water"](${bb});relation["natural"="water"](${bb});way["waterway"="riverbank"](${bb});relation["waterway"="riverbank"](${bb});way["landuse"="reservoir"](${bb}););out tags geom 4000;`;
  let j=await overpass(q); if(!j) j=await overpass(q);
  if(j) cachePut(key,j);
  return {data:j,cached:false};
}
let osmGen=0; const osmState={bld:'',road:'',water:''}; let osmBusy=false;
async function loadOSM(){
  const gen=++osmGen, t0=performance.now(), st=$('osmst'); osmBusy=true;
  osmState.bld=osmState.road=osmState.water='⏳'; st.style.display='block';
  const upd=()=>{ st.textContent=`OSM  🏢 건물 ${osmState.bld}  ·  🛣 도로 ${osmState.road}  ·  💧 물 ${osmState.water}  ·  ${((performance.now()-t0)/1000).toFixed(0)}초`; };
  upd(); const tick=setInterval(()=>{ if(gen!==osmGen){clearInterval(tick);return;} upd(); },1000);
  const run=async(kind,apply)=>{
    let r; try{ r=await fetchOSM(kind); }catch(e){ r={data:null}; }
    if(gen!==osmGen) return;
    if(r.data){ try{ apply(r.data); osmState[kind]=(r.cached?'캐시 ':'')+'✓'; }catch(e){ console.error(e); osmState[kind]='✗오류'; } }
    else osmState[kind]='✗실패'; upd();
  };
  await Promise.all([
    run('bld',d=>{ const n=buildBuildings(d); logMsg(n?`OSM 건물 ${n}동 3D 생성`:'이 지역엔 OSM 건물 데이터가 없습니다'); rebuildWater(); reseatStations(); relayout(); maybeRelocateHub(); }),
    run('water',d=>{ const n=buildWater(d); logMsg(`OSM 물 영역 반영 (${waterWays.length}곳)`); reseatStations(); maybeRelocateHub(); relayout(); }),
    run('road',d=>{ const n=buildRoads(d); logMsg(`OSM 도로 ${n}구간 반영`); if(appMode==='car'&&car.placed&&Math.abs(car.v)<.1) spawnCar({x:car.x,z:car.z}); })
  ]);
  if(gen!==osmGen) return; clearInterval(tick); osmBusy=false; upd();
  const gr=window._groundReport||{};
  $('alignrep').textContent=`정합 점검 · 위성 ${gr.sat||'-'} · DEM ${gr.dem||'-'} · ${gr.mesh||''} · 건물 ${binfo.length}동 / 도로 ${roadSegs.length} / 물 ${waterWays.length}`;
  setTimeout(()=>{ if(gen===osmGen) st.style.display='none'; },7000);
}


// ===== item catalog =====
const ITEMS=[
 {kind:'bomb',emoji:'💣',keys:['💣','🧨','폭탄','bomb','tnt','다이너마이트','폭죽','폭발','시한','수류탄','grenade','벙커','핵','원자','수소','nuke','atomic','hydrogen','☢','☄','🚀','운수','우은수','🌈','나트륨','sodium','포타슘','칼륨','potassium','세슘','cesium','caesium','💧','🧂']},
 {kind:'demolish',emoji:'🔨',keys:['🔨','⚒','🛠','⛏','🪓','철거','망치','해머','hammer','쇠뭉치','도끼','곡괭이','굴착','중장비','demolition','파괴']},
 {kind:'gift',emoji:'🎁',keys:['🎁','선물','gift']},
 {kind:'balloon',emoji:'🎈',keys:['🎈','풍선','balloon']},
 {kind:'firework',emoji:'🎆',keys:['🎆','🎇','불꽃','firework']},
 {kind:'tree',emoji:'🌳',keys:['🌳','🌲','🌴','나무','묘목','tree']},
 {kind:'flag',emoji:'🚩',keys:['🚩','🏳','🏴','깃발','flag']},
 {kind:'smoke',emoji:'🌫',keys:['🌫','연막','smoke']},
 {kind:'lamp',emoji:'💡',keys:['💡','🏮','가로등','조명','lamp']},
 {kind:'rescue',emoji:'🚑',keys:['🚑','🩹','구급','응급','aed']},
 {kind:'ball',emoji:'⚽',keys:['⚽','🏀','🏐','⚾','🧸','축구공','농구공','ball','인형']},
 {kind:'extinguisher',emoji:'🧯',keys:['🧯','소화기']},
 {kind:'flower',emoji:'💐',keys:['💐','🌸','🌹','🌷','🌻','꽃','flower']},
 {kind:'laptop',emoji:'💻',keys:['💻','🖥','노트북','laptop','컴퓨터']},
 {kind:'food',emoji:'🍱',keys:['🍕','🍔','🍟','🍗','🍜','🍱','🍰','🎂','☕','🍩','🍣','음식','피자','치킨','햄버거','라면','케이크','커피','도시락','pizza','coffee']},
 {kind:'doc',emoji:'📄',keys:['📄','📋','📃','📑','서류','문서','document']},
 {kind:'medicine',emoji:'💊',keys:['💊','💉','🩺','의약품','약품','medicine']},
 {kind:'construct',emoji:'🏗',keys:['🏗','🧱','🏠','🏢','🏡','건설','건축','시공','벽돌','시멘트','크레인','construction']},
 {kind:'box',emoji:'📦',keys:['📦','택배','박스','box','parcel']}
];
const FOODMAP={'피자':'🍕','치킨':'🍗','햄버거':'🍔','커피':'☕','라면':'🍜','케이크':'🎂','도시락':'🍱'};
const KIND_NAME={bomb:'폭탄 (타이머 후 폭발)',demolish:'철거 도구 (건물·구조물 해체)',gift:'선물 (팡 터짐)',balloon:'풍선 (날아감)',firework:'불꽃놀이 (하늘에서 폭죽)',tree:'나무 (자라나는 구조물)',flag:'깃발 (펄럭임)',smoke:'연막탄 (색 연기)',lamp:'가로등 (전기 설비)',rescue:'응급키트',ball:'공/인형 (통통 튐)',extinguisher:'소화기 (분사)',flower:'꽃 (꽃잎)',laptop:'노트북',medicine:'의약품',doc:'서류',food:'음식 (김이 모락모락)',construct:'건설 자재 (새 건물을 짓습니다)',box:'택배박스',generic:'일반 물품 (이모티콘 상자)'};
function parseTier(low){
  if(/우은수|운수|🌈/.test(low)) return UNSU;
  if(/💧|물\s*폭탄|water\s*bomb/.test(low)) return 12;
  if(/세슘|cesium|caesium/.test(low)) return 11;
  if(/포타슘|칼륨|potassium|🟣/.test(low)) return 10;
  if(/나트륨|sodium|🧂/.test(low)) return 9;
  if(/수소|hydrogen|h-?bomb|fusion|50\s*mt/.test(low)) return 8;
  if(/원자|atom|히로시마|hiroshima|15\s*kt/.test(low)) return 7;
  if(/전술핵|tactical|핵|nuke|nuclear|☢/.test(low)) return 6;
  if(/벙커|bunker|moab|🚀/.test(low)) return 5;
  if(/대형|2\s*톤|large/.test(low)) return 4;
  if(/중형|medium|250/.test(low)) return 3;
  if(/수류탄|grenade/.test(low)) return 2;
  if(/폭죽|firecracker|🧨/.test(low)) return 1;
  const m=low.match(/(?:등급|tier|lv)\s*(\d+)/); return m&&+m[1]>=1&&+m[1]<=TMAX?+m[1]:0;
}
function resolveItem(text){
  text=(text||'').trim(); const low=text.toLowerCase();
  const em=text.match(/\p{Extended_Pictographic}/u);
  const tm=low.match(/(\d+)\s*(초|sec|s\b)/); const sec=tm?Math.max(1,Math.min(60,+tm[1])):5;
  for(const it of ITEMS){
    if(it.keys.some(k=>low.includes(k.toLowerCase()))){
      let emoji=em?em[0]:it.emoji;
      if(it.kind==='food'&&!em){ for(const [k,v] of Object.entries(FOODMAP)) if(low.includes(k)) emoji=v; }
      const tier=it.kind==='bomb'?(parseTier(low)||selTier):0;
      return {kind:it.kind,emoji:it.kind==='bomb'&&!em?TIERS[tier].e:emoji,label:text||it.emoji,sec,tier};
    }
  }
  return {kind:'generic',emoji:em?em[0]:'📦',label:text||'물품',sec,tier:0};
}
const EMOJI_FONT='"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
function emojiTex(e,bg){
  const c=document.createElement('canvas'); c.width=c.height=128; const g=c.getContext('2d');
  if(bg){g.fillStyle=bg;g.fillRect(0,0,128,128);}
  g.font='84px '+EMOJI_FONT; g.textAlign='center'; g.textBaseline='middle'; g.fillText(e,64,70);
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return t;
}
function emojiSprite(e,sz){
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:emojiTex(e,null),transparent:true,depthWrite:false}));
  s.scale.set(sz,sz,1); return s;
}
const stdM=(c,o={})=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.6},o));
function buildCustomMesh(sp){
  if(sp.kind==='construct') return buildConstructMesh(sp);
  const g=new THREE.Group();
  const add=(geo,m,x=0,y=0,z=0,p=g)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=true;p.add(o);return o;};
  let ey=1.2;
  switch(sp.kind){
    case 'bomb': {
      add(new THREE.SphereGeometry(.5,24,18),stdM(0x1a1a1a,{metalness:.6,roughness:.3}));
      add(new THREE.CylinderGeometry(.13,.16,.2,12),stdM(0x666666,{metalness:.8}),0,.55,0);
      add(new THREE.CylinderGeometry(.025,.025,.35),stdM(0xc8a165),.05,.8,0);
      const spark=add(new THREE.SphereGeometry(.09),new THREE.MeshBasicMaterial({color:0xffa000}),.05,.99,0); spark.name='spark';
      add(new THREE.TorusGeometry(.5,.04,6,24),stdM(0xd32f2f),0,0,0).rotation.x=Math.PI/2;
      ey=1.7; break; }
    case 'demolish': {
      const pv=new THREE.Group(); pv.name='pv'; pv.position.set(-.8,-.4,0); g.add(pv);
      add(new THREE.CylinderGeometry(.06,.07,1.8,10),stdM(0x8d6e63),0,.9,0,pv);
      const hd=add(new THREE.BoxGeometry(.95,.45,.45),stdM(0x78909c,{metalness:.8,roughness:.3}),0,1.85,0,pv); hd.name='head';
      add(new THREE.BoxGeometry(.97,.08,.47),stdM(0xffc107),0,1.85,0,pv);
      pv.rotation.z=-1.5; ey=.9; break; }
    case 'gift': {
      add(new THREE.BoxGeometry(1,.7,1),stdM(0xe91e63),0,-.15,0);
      const lid=add(new THREE.BoxGeometry(1.08,.25,1.08),stdM(0xc2185b),0,.32,0); lid.name='lid';
      add(new THREE.BoxGeometry(1.1,.72,.18),stdM(0xffeb3b),0,-.15,0); add(new THREE.BoxGeometry(.18,.72,1.1),stdM(0xffeb3b),0,-.15,0);
      add(new THREE.SphereGeometry(.17),stdM(0xffeb3b),.15,.55,0,lid.parent); add(new THREE.SphereGeometry(.17),stdM(0xffeb3b),-.15,.55,0,lid.parent);
      ey=1.3; break; }
    case 'balloon': {
      add(new THREE.BoxGeometry(.5,.35,.5),stdM(0x795548),0,-.3,0);
      [[-.45,0xf44336],[.45,0x2196f3],[0,0xffeb3b]].forEach(([x,c],i)=>{
        const b=add(new THREE.SphereGeometry(.45,16,12),stdM(c,{roughness:.2,metalness:.1}),x,1.9+i*.2,(i-1)*.15); b.scale.y=1.25;
        add(new THREE.CylinderGeometry(.01,.01,1.7),new THREE.MeshBasicMaterial({color:0xffffff}),x/2,.55+i*.1,(i-1)*.07);
      });
      ey=3.4; break; }
    case 'extinguisher': {
      add(new THREE.CylinderGeometry(.28,.28,1.1,16),stdM(0xd32f2f,{metalness:.3,roughness:.3}),0,0,0);
      add(new THREE.CylinderGeometry(.12,.16,.2,12),stdM(0x222222),0,.65,0);
      add(new THREE.BoxGeometry(.5,.08,.1),stdM(0x222222),.1,.78,0);
      add(new THREE.CylinderGeometry(.04,.04,.5,8),stdM(0x222222),.35,.45,0).rotation.z=-1;
      ey=1.5; break; }
    case 'flower': {
      add(new THREE.CylinderGeometry(.4,.3,.5,14),stdM(0xa1522f),0,-.35,0);
      add(new THREE.CylinderGeometry(.03,.03,.9),stdM(0x2e7d32),0,.3,0);
      for(let i=0;i<6;i++){const a=i/6*6.283; add(new THREE.SphereGeometry(.17),stdM(0xff80ab),Math.cos(a)*.22,.8,Math.sin(a)*.22);}
      add(new THREE.SphereGeometry(.14),stdM(0xffd600),0,.82,0);
      ey=1.7; break; }
    default: {
      const t=emojiTex(sp.emoji,'#f4efe6');
      add(new THREE.BoxGeometry(1.05,.95,1.05),new THREE.MeshStandardMaterial({map:t,roughness:.7}),0,0,0);
      add(new THREE.BoxGeometry(1.08,.1,1.08),stdM(0x37474f),0,.5,0);
      ey=1.5; }
  }
  const es=emojiSprite(sp.emoji,1.1); es.position.y=ey; g.add(es);
  return g;
}
function windowTex(){ const c=document.createElement('canvas');c.width=128;c.height=64;const g=c.getContext('2d');g.fillStyle='#d9d4c7';g.fillRect(0,0,128,64);for(let x=8;x<128;x+=24){g.fillStyle=Math.random()<.8?'#8fb8dc':'#ffe9a8';g.fillRect(x,14,14,30);} const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.repeat.set(3,1);return t; }
function buildConstructMesh(sp){
  const g=new THREE.Group(); const add=(geo,m,x,y,z)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=true;g.add(o);return o;};
  add(new THREE.BoxGeometry(1.1,.5,1.1),stdM(0xb5651d),0,-.2,0); add(new THREE.BoxGeometry(1,.4,1),stdM(0xc9733a),0,.2,0);
  const hat=add(new THREE.SphereGeometry(.4,16,10,0,6.283,0,1.57),stdM(0xffc107),0,.5,0); add(new THREE.CylinderGeometry(.5,.5,.05,16),stdM(0xffc107),0,.5,0);
  const es=emojiSprite(sp.emoji,1.1); es.position.y=1.5; g.add(es); return g;
}
function makeItemMesh(type){
  const sp=resolveItem(type);
  const legacy={box:'택배박스',laptop:'노트북',medicine:'의약품',doc:'서류'}[sp.kind];
  if(legacy && !( /\p{Extended_Pictographic}/u.test(type) && sp.kind==='doc')) return makeItemMeshLegacy(legacy);
  return buildCustomMesh(sp);
}

// ===== particles / fx =====
const COL=h=>new THREE.Color(h);
function createPS(N,size,add,op){
  const geo=new THREE.BufferGeometry();
  const P=new Float32Array(N*3).fill(-1e5),C=new Float32Array(N*3),BC=new Float32Array(N*3),V=new Float32Array(N*3),LF=new Float32Array(N),ML=new Float32Array(N).fill(1),G=new Float32Array(N); let h=0;
  geo.setAttribute('position',new THREE.BufferAttribute(P,3)); geo.setAttribute('color',new THREE.BufferAttribute(C,3));
  const pts=new THREE.Points(geo,new THREE.PointsMaterial({size,map:ctex,vertexColors:true,transparent:true,opacity:op,depthWrite:false,blending:add?THREE.AdditiveBlending:THREE.NormalBlending}));
  pts.frustumCulled=false; pts.visible=false; scene.add(pts); let left=0;
  return {
    spawn(x,y,z,vx,vy,vz,col,life,g){ if(life>left) left=life; pts.visible=true; const i=h++%N;P[i*3]=x;P[i*3+1]=y;P[i*3+2]=z;V[i*3]=vx;V[i*3+1]=vy;V[i*3+2]=vz;BC[i*3]=col.r;BC[i*3+1]=col.g;BC[i*3+2]=col.b;LF[i]=ML[i]=life;G[i]=g;},
    update(dt){
      if(left<=0){ pts.visible=false; return; } left-=dt;
      for(let i=0;i<N;i++){
        if(LF[i]<=0)continue; LF[i]-=dt;
        if(LF[i]<=0){P[i*3+1]=-1e5;continue;}
        P[i*3]+=V[i*3]*dt;P[i*3+1]+=V[i*3+1]*dt;P[i*3+2]+=V[i*3+2]*dt;V[i*3+1]-=G[i]*dt;
        const f=add?LF[i]/ML[i]:1; C[i*3]=BC[i*3]*f;C[i*3+1]=BC[i*3+1]*f;C[i*3+2]=BC[i*3+2]*f;
      }
      geo.attributes.position.needsUpdate=true; geo.attributes.color.needsUpdate=true;
    }
  };
}
const sparks=createPS(6000,1.6,true,1), smoke=createPS(2600,10,false,.32), steam=createPS(1200,3.2,false,.45);
function burst(ps,p,n,speed,cols,life,grav,up=0,rad=0){
  n=Math.max(1,Math.round(n*FXS));
  for(let i=0;i<n;i++){
    const a=Math.random()*6.283,b=Math.acos(2*Math.random()-1),s=speed*(.3+Math.random()*.7);
    const dx=Math.sin(b)*Math.cos(a),dy=Math.cos(b),dz=Math.sin(b)*Math.sin(a);
    ps.spawn(p.x+dx*rad,p.y+dy*rad,p.z+dz*rad,dx*s,dy*s+up*speed*.5,dz*s,cols[(Math.random()*cols.length)|0],life*(.6+Math.random()*.4),grav);
  }
}
const fxList=[], debris=[], demolished=[]; let shake=0; const lastShake=new THREE.Vector3(); const fxPos=new THREE.Vector3();
function clearFx(){
  fxList.forEach(f=>f.cleanup&&f.cleanup()); fxList.length=0;
  debris.forEach(o=>scene.remove(o)); debris.length=0;
  chunks.forEach(c=>scene.remove(c.m)); chunks.length=0; collapses.length=0; timers.length=0; smoulder.length=0;
  bombs.forEach(b=>{ scene.remove(b.m); if(b.mark){ scene.remove(b.mark.g); map.removeLayer(b.mark.lm); } }); bombs.length=0;
  itemsFlying.forEach(b=>{ scene.remove(b.m); if(b.mark){ scene.remove(b.mark.g); map.removeLayer(b.mark.lm); } }); itemsFlying.length=0;
  landedItems.forEach(o=>scene.remove(o)); landedItems.length=0;
  dormant.slice().forEach(removeDormant);
  for(const s of structs.slice()){ if(s.kind==='station'||s.kind==='hub') continue; s.objs.forEach(o=>o&&o.parent&&o.parent.remove(o)); structs.splice(structs.indexOf(s),1); }
  restoreBuildings(); shake=0; resetGroundDamage();
  if(depot.g&&depot.dead) setupDepot(depot.x,depot.z);
  structs.slice().forEach(repairStruct);
}
function updateEffects(dt){
  sparks.update(dt); smoke.update(dt); steam.update(dt);
  for(let i=fxList.length-1;i>=0;i--){ if(fxList[i].update(dt)){ fxList[i].cleanup&&fxList[i].cleanup(); fxList.splice(i,1);} }
  shake*=Math.exp(-dt*3);
  for(let i=timers.length-1;i>=0;i--){ const q=timers[i]; q.t-=dt; if(q.t<=0){ timers.splice(i,1); try{ q.fn(); }catch(e){ console.error(e); } } }
  updateChunks(dt); updateCollapses(dt); updateStructFx(dt);
  if(camMode==='fx'&&autoCam()&&!fxList.some(f=>f.cam)) setCam('follow');
  if(camMode==='bomb'&&!bombs.length) setCam('follow');
}
function crumble(b,f){
  if(!bmesh||b.chunk==null) return; const pa=bmesh.children[b.chunk].geometry.attributes.position;
  if(!b.orig){ b.orig=new Float32Array(b.vc); for(let i=0;i<b.vc;i++) b.orig[i]=pa.getY(b.off+i); demolished.push(b); }
  for(let i=0;i<b.vc;i++) pa.setY(b.off+i,b.base+(b.orig[i]-b.base)*f);
  pa.needsUpdate=true; b.f=f; b.curTop=b.base+(b.top-b.base)*Math.max(f,.04);
}
function restoreBuildings(){
  if(bmesh) demolished.forEach(b=>{ const pa=bmesh.children[b.chunk]?.geometry.attributes.position; if(pa&&b.orig){ for(let i=0;i<b.vc;i++) pa.setY(b.off+i,b.orig[i]); pa.needsUpdate=true; } });
  demolished.forEach(b=>{ b.orig=null; b.fallen=false; b.f=1; b.curTop=b.top; b.painted=false; b.mapDmg=false; }); demolished.length=0;
}
function rubble(x,y,z,r,n){
  const mat=stdM(0x8a8277,{roughness:1});
  for(let i=0;i<n;i++){const s=rnd(.8,3);const o=new THREE.Mesh(new THREE.BoxGeometry(s,s*rnd(.4,1),s*rnd(.6,1.4)),mat);o.position.set(x+rnd(-r,r),y+s*.25,z+rnd(-r,r));o.rotation.set(rnd(0,3),rnd(0,3),rnd(0,3));o.castShadow=true;scene.add(o);debris.push(o);}
}
function makeTimerSprite(){
  const c=document.createElement('canvas');c.width=256;c.height=128;const t=new THREE.CanvasTexture(c);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true,depthTest:false}));s.scale.set(10,5,1);s.userData.c=c;s.renderOrder=30;return s;
}
function setTimerSprite(s,txt,col){
  const c=s.userData.c,g=c.getContext('2d');g.clearRect(0,0,256,128);
  g.fillStyle='rgba(0,0,0,.7)';g.beginPath();g.roundRect(8,8,240,112,24);g.fill();
  g.fillStyle=col;g.font='bold 64px monospace';g.textAlign='center';g.textBaseline='middle';g.fillText('⏱'+txt,128,68);
  s.material.map.needsUpdate=true;
}
// ===== bomb tiers: 1 (firecracker) ... 8 (hydrogen bomb) =====
const TIERS=[null,
 {n:'폭죽탄',e:'🧨',c:'#ffd54f',R:10,p:.12,cd:.25,kg:'0.2 kg'},
 {n:'수류탄',e:'💣',c:'#ffb74d',R:22,p:.3,cd:.4,kg:'수류탄급'},
 {n:'중형 폭탄',e:'💣',c:'#ff8a65',R:45,p:.6,cd:.8,kg:'250 kg'},
 {n:'대형 폭탄',e:'💥',c:'#ef5350',R:90,p:.85,cd:1.5,kg:'2 톤'},
 {n:'벙커버스터',e:'🚀',c:'#ec407a',R:170,p:1,cd:2.5,kg:'10 톤급'},
 {n:'전술핵',e:'☢',c:'#ab47bc',R:340,p:1,cd:4,kg:'0.1 kt',m:1},
 {n:'원자폭탄',e:'☢',c:'#7e57c2',R:850,p:1,cd:7,kg:'15 kt',m:2},
 {n:'수소폭탄',e:'☢',c:'#42a5f5',R:2300,p:1,cd:12,kg:'50 Mt',m:3}];
// water-reactive alkali-metal bombs (w): explode on contact with water, lie dormant on dry land. wb: water bomb (ignites dormant metal)
TIERS.push(
 {n:'나트륨 폭탄',e:'🧂',c:'#ffca28',fc:0xffc23a,R:130,p:.9,cd:.5,kg:'Na 금속 · 물에 닿으면 폭발',eq:4,w:1,s:1.3},
 {n:'포타슘 폭탄',e:'🟣',c:'#ba68c8',fc:0xc77dff,R:260,p:1,cd:.9,kg:'K 금속 · 물에 닿으면 폭발',eq:5,w:1,s:1.5},
 {n:'세슘 폭탄',e:'🔵',c:'#4dd0e1',fc:0x5ad8ff,R:520,p:1,cd:1.6,kg:'Cs 금속 · 물에 닿으면 대폭발',eq:6,w:1,s:1.7,m:1},
 {n:'물 폭탄',e:'💧',c:'#4fc3f7',R:90,p:0,cd:.3,kg:'물 · 땅의 Na/K/Cs 점화',wb:1,s:1});
// 🌈 운수 폭탄: 가장 강력한 만능 폭탄 (반경 5 km 이상). 폭격 시 확인(Y/N) 후 잠시 '우은수 폭탄'으로 이름이 바뀜
TIERS.push({n:'운수 폭탄',e:'🌈',c:'#ff80ab',R:5000,p:1,cd:3,kg:'만능 · 가장 강력 · 반경 5 km 이상',eq:8,m:3,all:1,s:2.2,unsu:1});
const UNSU=TIERS.length-1, TMAX=UNSU;
// 쿨타임 없음: 투하 사이 대기시간이 없습니다. 꾹 누르면 cd 간격으로 연속 투하(자동 연사)만 합니다.
let selTier=3, rubbleBudget=0, chunkBudget=0;
// ---- 성능: 폭발 렉 방지
const FXS=matchMedia('(pointer:coarse)').matches?.5:1;      // 터치 기기는 파티클 수 절반
const boomLights=[0,1,2].map(()=>{ const l=new THREE.PointLight(0xffa040,0,0,2); scene.add(l); return l; }); let bli=0;   // 조명 개수가 변하지 않게 고정
const getBoomLight=()=>boomLights[(bli++)%boomLights.length];
let warmed=false;
function prewarmFx(){   // 첫 폭발 때 셰이더 컴파일로 멈추지 않게, 폭발에 쓰는 재질을 한 번 미리 그려 둠
  const f=new THREE.Vector3(); camera.getWorldDirection(f); const at=camera.position.clone().addScaledVector(f,6), objs=[];
  const add=o=>{ o.position.copy(at); o.scale.setScalar(.01); scene.add(o); objs.push(o); };
  add(new THREE.Mesh(new THREE.SphereGeometry(1,8,6),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.001,depthWrite:false,toneMapped:false})));
  add(new THREE.Mesh(new THREE.RingGeometry(.97,1,16),new THREE.MeshBasicMaterial({color:0xffe0b0,transparent:true,opacity:.001,side:THREE.DoubleSide,depthWrite:false,toneMapped:false})));
  add(new THREE.Mesh(new THREE.SphereGeometry(1,8,6,0,6.283,0,1.57),new THREE.MeshBasicMaterial({color:0xfff0d8,transparent:true,opacity:.001,side:THREE.DoubleSide,depthWrite:false,toneMapped:false})));
  add(new THREE.Sprite(new THREE.SpriteMaterial({map:ctex,color:0xff9040,transparent:true,opacity:.001,depthWrite:false,fog:false})));
  add(new THREE.Mesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshStandardMaterial({color:0x888888,emissive:0x333333,metalness:.7,roughness:.35})));
  try{ renderer.compile(scene,camera); }catch(e){}
  setTimeout(()=>objs.forEach(o=>{ scene.remove(o); o.geometry&&o.geometry.dispose(); o.material.dispose(); }),400);
}
const fmtR=R=>R>=1000?(R/1000).toFixed(1)+' km':R+' m';

// ===== audio (procedural WebAudio, no files) =====
let ac=null, AU=null, voices=0, sndEvents=0;
const soundOn=()=>$('soundOn').checked;
const VOL={master:80,sfx:100,engine:70,amb:60,music:55,track:'auto'};
try{ Object.assign(VOL,JSON.parse(localStorage.getItem('dg_vol')||'{}')); }catch(e){}
function audio(){
  if(!ac){ try{ ac=new (window.AudioContext||window.webkitAudioContext)(); buildAudio(); }catch(e){ console.warn('audio',e); ac=null; AU=null; } }
  if(ac&&ac.state==='suspended'&&!document.hidden) ac.resume().catch(()=>{});
  return ac;
}
function mkNoise(sec,kind){
  const n=Math.floor(ac.sampleRate*sec), b=ac.createBuffer(1,n,ac.sampleRate), d=b.getChannelData(0); let last=0, env=0;
  for(let i=0;i<n;i++){
    const w=Math.random()*2-1;
    if(kind==='brown'){ last=(last+.02*w)/1.02; d[i]=last*3.5; }
    else if(kind==='crackle'){ if(Math.random()<.0007) env=.3+Math.random()*.7; env*=.985; d[i]=w*env; }
    else d[i]=w;
  }
  return b;
}
function buildAudio(){
  const g=(v,to)=>{ const x=ac.createGain(); x.gain.value=v; if(to) x.connect(to); return x; };
  const meter=ac.createAnalyser(); meter.fftSize=2048; meter.connect(ac.destination);
  const comp=ac.createDynamicsCompressor(); comp.threshold.value=-14; comp.knee.value=12; comp.ratio.value=7; comp.attack.value=.004; comp.release.value=.28; comp.connect(meter);
  const master=g(0,comp), sfx=g(1,master), engine=g(1,master), amb=g(1,master);
  const irLen=Math.floor(ac.sampleRate*1.4), ir=ac.createBuffer(2,irLen,ac.sampleRate);
  for(let c=0;c<2;c++){ const d=ir.getChannelData(c); for(let i=0;i<irLen;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/irLen,3.2); }
  const conv=ac.createConvolver(); conv.buffer=ir; const rev=g(1); rev.connect(conv); conv.connect(g(.45,sfx));
  AU={meter,master,sfx,engine,amb,rev,ir,white:mkNoise(3,'white'),brown:mkNoise(5,'brown'),crackle:mkNoise(4,'crackle'),L:{}};
  buildLoops(); buildMusic();
  { const lim=ac.createDynamicsCompressor(); lim.threshold.value=-2; lim.knee.value=2; lim.ratio.value=20; lim.attack.value=.002; lim.release.value=.2; lim.connect(meter);
    comp.disconnect(); comp.connect(lim); AU.boomBus=g(1,lim);
    AU.eDuck=g(1,master); AU.aDuck=g(1,master); engine.disconnect(); engine.connect(AU.eDuck); amb.disconnect(); amb.connect(AU.aDuck); }
  applyVol(); [3,'c',1,2,4,5,6,7,8].forEach((t,i)=>setTimeout(()=>{ t==='c'?mkCrumble():mkBoom(t); },200+i*220));   // render ahead so the first blast does not stutter
}
function applyVol(){
  if(!AU) return; const t=ac.currentTime, v=k=>Math.pow(VOL[k]/100,1.6);
  AU.master.gain.setTargetAtTime(soundOn()?v('master')*1.6:0,t,.03);   // compressor behind it catches the peaks
  AU.sfx.gain.setTargetAtTime(v('sfx')*1.6,t,.03); AU.boomBus.gain.setTargetAtTime(soundOn()?v('master')*v('sfx')*1.35:0,t,.03); AU.music.gain.setTargetAtTime(VOL.track==='off'?0:v('music'),t,.08); AU.engine.gain.setTargetAtTime(v('engine'),t,.03); AU.amb.gain.setTargetAtTime(v('amb'),t,.03);
}
const live=()=>{ if(!soundOn()) return null; const a=audio(); return a&&AU&&a.state==='running'?a:null; };
// position relative to the camera -> volume, stereo pan, air absorption, travel time
const _sr=new THREE.Vector3(), _sd=new THREE.Vector3();
function spatial(P,ref=70){
  _sd.set(P.x,P.y||0,P.z).sub(camera.position); const d=_sd.length();
  _sr.set(1,0,0).applyQuaternion(camera.quaternion);
  return {d,g:1/(1+Math.pow(d/ref,1.35)),pan:d>1?THREE.MathUtils.clamp(_sd.dot(_sr)/d,-1,1)*.85:0,lp:Math.max(500,19000/(1+d/(ref*3)))};
}
// shared output chain: [source] -> head ... envelope -> (distance lowpass -> panner) -> bus, optional reverb send
function chain(src,head,o,t0,dur){
  const a=ac, env=a.createGain(); let vol=o.vol==null?.3:o.vol, tail=env, sp=null;
  if(o.P){ sp=spatial(o.P,o.ref); vol*=sp.g; }
  const atk=Math.min(o.atk==null?.004:o.atk,dur*.8);
  env.gain.setValueAtTime(0,t0); env.gain.linearRampToValueAtTime(vol,t0+atk);
  if(o.hold) env.gain.setValueAtTime(vol,t0+Math.max(atk,dur*o.hold));
  env.gain.exponentialRampToValueAtTime(.0004,t0+dur);
  head.connect(env);
  const nodes=[env];
  if(sp){ const f=a.createBiquadFilter(); f.type='lowpass'; f.frequency.value=sp.lp; tail.connect(f); tail=f; nodes.push(f);
    if(a.createStereoPanner){ const p=a.createStereoPanner(); p.pan.value=sp.pan; tail.connect(p); tail=p; nodes.push(p); } }
  tail.connect(AU[o.bus||'sfx']);
  if(o.rev){ const s=a.createGain(); s.gain.value=o.rev; tail.connect(s); s.connect(AU.rev); nodes.push(s); }
  voices++; sndEvents++;
  src.onended=()=>{ voices--; for(const n of nodes) n.disconnect(); };
}
function ns(o){
  const a=live(); if(!a||(voices>110&&!o.pri)) return;
  const dur=o.dur||.3, t0=a.currentTime+(o.t||0)+.005, buf=AU[o.buf||'white'];
  const s=a.createBufferSource(); s.buffer=buf; s.loop=true; s.playbackRate.value=o.rate||1;
  const f=a.createBiquadFilter(); f.type=o.type||'lowpass'; f.Q.value=o.q==null?.8:o.q;
  f.frequency.setValueAtTime(o.f0||2000,t0); f.frequency.exponentialRampToValueAtTime(Math.max(25,o.f1||o.f0||2000),t0+dur);
  s.connect(f); chain(s,f,o,t0,dur);
  s.start(t0,Math.random()*(buf.duration-.1)); s.stop(t0+dur+.05);
}
function tn(o){
  const a=live(); if(!a||(voices>110&&!o.pri)) return;
  const dur=o.dur||.2, t0=a.currentTime+(o.t||0)+.005;
  const s=a.createOscillator(); s.type=o.type||'sine'; s.frequency.setValueAtTime(o.f0||440,t0);
  if(o.f1) s.frequency.exponentialRampToValueAtTime(Math.max(15,o.f1),t0+dur);
  if(o.vib){ const l=a.createOscillator(), lg=a.createGain(); l.frequency.value=o.vib; lg.gain.value=o.depth||20; l.connect(lg); lg.connect(s.frequency); l.start(t0); l.stop(t0+dur+.05); }
  chain(s,s,o,t0,dur); s.start(t0); s.stop(t0+dur+.05);
}
const gate={}; function every(key,ms){ const n=performance.now(); if(gate[key]&&n-gate[key]<ms) return false; gate[key]=n; return true; }
function noise(dur,f0,f1,vol,type='lowpass',P){ ns({dur,f0,f1,vol,type,P}); }
const seq=(notes,step,o)=>notes.forEach((f,i)=>tn(Object.assign({f0:f,t:i*step+(o.t0||0)},o)));

// explosions and collapses are rendered into sample buffers: dense, saturated and strong in the mid band,
// so they are clearly audible on small laptop speakers (pure sub-bass is not)
const boomCache={};
const BOOM_DUR=[0,1.3,1.9,2.6,3.4,4.2,5.5,8,10.5];
function mkBoom(tier){
  if(boomCache[tier]) return boomCache[tier];
  const sr=24000, dur=BOOM_DUR[tier], n=Math.floor(sr*dur), buf=ac.createBuffer(2,n,sr);
  const rolls=tier>=6?[1.3,2.7,4.4]:[];
  for(let c=0;c<2;c++){
    const d=buf.getChannelData(c); let l1=0,l2=0,br=0,lm=0,ls=0,ph=0,deb=0,hi=0,a=.4,eC=0,eB=0,eR=0,eP=0,eU=0,eD=0,eO=1,df=0;
    for(let i=0;i<n;i++){
      if((i&63)===0){ const t=i/sr; let swell=1; for(const r of rolls) swell+=1.8*Math.exp(-Math.pow((t-r)/.28,2));
        a=1-Math.exp(-6.283*(260+4200*Math.exp(-t/(.09+dur*.05)))/sr); eC=t<.15?Math.exp(-t/.022)*1.3:0; eB=2.6*Math.exp(-t/(dur*.15+.1));
        eR=4.6*Math.exp(-t/(dur*.27))*(.8+.2*Math.sin(t*43+c*2+Math.sin(t*11)*3))*swell; eP=Math.exp(-t/(.2+tier*.06))*1.1; df=6.283*(48+125*Math.exp(-t/.1))/sr;
        eU=3.2*Math.min(1,t/.12)*Math.exp(-t/(dur*.34))*swell*(.55+tier*.07); eD=t>.1?(26+tier*7)/sr*Math.exp(-t/(dur*.38)):0; eO=.96*Math.min(1,(n-i)/(sr*dur*.2)); }
      const w=Math.random()*2-1; l1+=a*(w-l1); l2+=a*(l1-l2); br=(br+.04*w)/1.04; lm+=.135*(w-lm); ls+=.024*(lm-ls); ph+=df;
      if(Math.random()<eD) deb=.35+Math.random()*.9; deb*=.993; hi+=.58*(w-hi);
      const x=w*eC+l2*eB+(lm-ls)*eR+Math.sin(ph)*eP+br*eU+(hi-lm)*deb*1.5;
      d[i]=Math.tanh(x*1.5)*eO;
    }
  }
  return boomCache[tier]=buf;
}
function mkCrumble(){
  if(boomCache.crumble) return boomCache.crumble;
  const sr=24000, dur=2.6, n=Math.floor(sr*dur), buf=ac.createBuffer(2,n,sr);
  for(let c=0;c<2;c++){
    const d=buf.getChannelData(c); let g=0,k=.2,f=0,f2=0,br=0,lm=0,ls=0,ring=0,rp=0,rf=300;
    for(let i=0;i<n;i++){
      const t=i/sr, w=Math.random()*2-1, shape=Math.min(1,t/.18)*Math.exp(-t/.85);
      if(Math.random()<95/sr*shape+(t<.01?.01:0)){ g=.4+Math.random()*1.3; k=.1+Math.random()*.7; }
      if(Math.random()<11/sr*shape){ ring=.7; rf=180+Math.random()*900; }
      g*=.995; ring*=.996; f+=k*(w-f); f2+=.04*(f-f2); br=(br+.04*w)/1.04; lm+=.15*(w-lm); ls+=.03*(lm-ls); rp+=6.283*rf/sr;
      const x=(f-f2)*g*2.4+(lm-ls)*3.2*shape+br*2.6*shape+Math.sin(rp)*ring*.35;
      d[i]=Math.tanh(x*1.4)*.9*Math.min(1,(n-i)/(sr*.5));
    }
  }
  return boomCache.crumble=buf;
}
// play a rendered buffer on the explosion bus (its own limiter, so engines and music cannot squash it)
function blast(buf,o){
  const a=ac, t0=a.currentTime+(o.t||0)+.01, s=a.createBufferSource(); s.buffer=buf; s.playbackRate.value=o.rate||1;
  const f=a.createBiquadFilter(); f.type='lowpass'; f.frequency.value=o.lp||18000; const g=a.createGain(); g.gain.value=o.vol; s.connect(f); f.connect(g);
  let tail=g; const nodes=[f,g];
  if(a.createStereoPanner){ const p=a.createStereoPanner(); p.pan.value=o.pan||0; g.connect(p); tail=p; nodes.push(p); }
  tail.connect(AU.boomBus); if(o.rev){ const r=a.createGain(); r.gain.value=o.rev; tail.connect(r); r.connect(AU.rev); nodes.push(r); }
  voices++; sndEvents++; s.onended=()=>{ voices--; nodes.forEach(x=>x.disconnect()); }; s.start(t0);
}
function duckBeds(t0,depth,hold){ for(const g of [AU.eDuck.gain,AU.aDuck.gain]){ g.cancelScheduledValues(ac.currentTime); g.setTargetAtTime(depth,t0,.02); g.setTargetAtTime(1,t0+hold,.6); } }
function boom(t,P){
  if(!live()) return;
  duck(t);
  const sp=P?spatial(P,140+t*t*40):{d:0,g:1,pan:0,lp:19000}, dl=Math.min(.9,sp.d/900);
  const vol=Math.min(1.25,(.62+t*.085)*(.65+.55*sp.g)), lp=Math.max(2600,sp.lp), pan=sp.pan*.6;
  duckBeds(ac.currentTime+dl,t>=3?.18:.4,.5+t*.4);
  blast(mkBoom(t),{t:dl,vol,lp,pan,rev:.2+t*.04});
  if(t>=2) blast(mkCrumble(),{t:dl+.28,vol:Math.min(.8,.2+t*.08),lp,pan:-pan,rate:Math.max(.6,1.15-t*.07)});
  if(t===1) for(let i=0;i<16;i++) ns({t:dl+.15+Math.random()*.9,dur:.05,type:'bandpass',f0:1500+Math.random()*4000,q:3,vol:.5,pri:1});
  if(t>=4) tn({t:dl,f0:62,f1:19,dur:1.2+t*.45,vol:.25+t*.03,pri:1});
  if(t>=6){
    ns({t:dl+.9,dur:5+(t-6)*2,type:'bandpass',f0:260,f1:1300,q:1.3,vol:.35,atk:2,rev:.4,pri:1});     // blast wind
    blast(mkBoom(5),{t:dl+2.2,vol:.5,lp:1600,rate:.62,rev:.7});                                        // rolling echo
    if(t>=7) blast(mkBoom(5),{t:dl+4.8,vol:.35,lp:900,rate:.5,rev:.8});
    if(P&&sp.d<TIERS[t].R*2.5) tn({t:dl+.25,f0:4150,dur:3.8,vol:.06,atk:.3,pri:1});                   // ringing ears
  }
}
const SFX={
  zap(P){ if(!every('zap',95)) return; const f=2500+Math.random()*4000; ns({dur:.05+Math.random()*.09,type:'bandpass',f0:f,f1:f*.4,q:2.5,vol:.22,P}); tn({type:'sawtooth',f0:100+Math.random()*30,dur:.09,vol:.05,P});
    if(Math.random()<.5) ns({t:.03,dur:.02,type:'highpass',f0:5000,vol:.25,P}); },
  buzz(P){ seq([100,100,100],.13,{type:'sawtooth',dur:.1,vol:.14,P}); ns({buf:'crackle',dur:.9,type:'highpass',f0:2500,vol:.5,P}); },
  ignite(P){ ns({dur:1.3,f0:200,f1:2400,vol:.35,atk:.35,P,rev:.2}); ns({buf:'crackle',t:.3,dur:2.2,type:'bandpass',f0:1500,q:.5,vol:.9,P}); tn({f0:70,f1:40,dur:.6,vol:.25,P}); },
  metal(P,v=.3){ if(!every('metal',60)) return; for(const f of [211,367,583,941,1423]) tn({type:'triangle',f0:f*(.92+Math.random()*.16),dur:.18+Math.random()*.4,vol:v*.28,P,rev:.3}); ns({dur:.12,type:'bandpass',f0:2600,f1:700,q:1,vol:v,P}); },
  glass(P){ for(let i=0;i<22;i++) tn({t:Math.random()*.45,f0:2200+Math.random()*5200,dur:.04+Math.random()*.14,vol:.045,P}); ns({dur:.4,type:'highpass',f0:4200,vol:.25,P}); },
  thud(P,v=.35){ tn({f0:95,f1:34,dur:.24,vol:v,P}); ns({dur:.16,f0:520,f1:90,vol:v*.8,P}); },
  debris(P,s){ if(!every('debris',70)) return; ns({dur:.06+Math.min(.12,s*.05),type:'bandpass',f0:420+Math.random()*900/Math.max(.5,s),q:3,vol:Math.min(.3,.08+s*.09),P,ref:35}); },
  collapse(P,size=1){ if(!every('collapse',230)||!live()) return; const k=Math.min(1.6,size), sp=spatial(P,220);
    blast(mkCrumble(),{t:Math.random()*.2,vol:Math.min(.85,.25+k*.35)*(.45+.65*sp.g),lp:Math.max(1800,sp.lp),pan:sp.pan*.7,rate:1.2-k*.28+Math.random()*.15,rev:.25}); },
  splash(P){ if(!every('splash',120)) return; ns({dur:.55,type:'bandpass',f0:2600,f1:380,q:.6,vol:.55,atk:.012,P,rev:.15}); ns({t:.08,dur:1.1,type:'highpass',f0:1800,f1:3800,vol:.2,atk:.1,P}); tn({f0:190,f1:55,dur:.25,vol:.3,P});
    for(let i=0;i<9;i++){ const f=300+Math.random()*700; tn({t:.2+Math.random()*.8,f0:f,f1:f*2.2,dur:.07,vol:.07,P}); } },
  sizzle(P,dur=.7){ if(!every('sizzle',250)) return; ns({dur,type:'highpass',f0:3800,vol:.22,atk:.03,P}); ns({buf:'crackle',dur,type:'highpass',f0:2000,vol:.7,P}); },
  release(P){ ns({dur:.05,type:'bandpass',f0:1700,q:3,vol:.45,P}); tn({type:'square',f0:130,f1:70,dur:.09,vol:.16,P}); ns({t:.05,dur:.45,type:'bandpass',f0:900,f1:250,q:1,vol:.2,atk:.1,P}); },
  lock(){ seq([880,880,1320],.12,{type:'square',dur:.07,vol:.09}); ns({t:.38,dur:.35,type:'bandpass',f0:1800,q:1,vol:.09,hold:.7}); },
  deny(){ if(!every('deny',250)) return; seq([190,150],.1,{type:'square',dur:.09,vol:.11}); },
  click(){ if(!every('click',40)) return; tn({type:'triangle',f0:1500,f1:900,dur:.045,vol:.11}); },
  tier(i){ tn({type:'square',f0:300+i*95,dur:.06,vol:.07}); tn({t:.05,type:'square',f0:420+i*95,dur:.05,vol:.06}); ns({dur:.03,type:'highpass',f0:3000,vol:.12}); },
  ready(){ ns({dur:.035,type:'bandpass',f0:2400,q:4,vol:.3}); tn({t:.07,f0:1250,dur:.08,vol:.11}); },
  place(){ if(!every('place',110)) return; tn({f0:520,f1:1040,dur:.11,vol:.2}); },
  chime(){ seq([784,988,1319],.09,{type:'triangle',dur:.45,vol:.17,rev:.3}); },
  ding(){ seq([1047,1568],.11,{dur:.6,vol:.2,rev:.35}); },
  fanfare(){ seq([523,659,784,1047],.13,{type:'triangle',dur:.3,vol:.2,rev:.3}); for(const f of [523,659,784,1047]) tn({t:.56,type:'sawtooth',f0:f,dur:1.2,vol:.045,atk:.03,rev:.5}); },
  start(){ seq([660,880],.14,{type:'square',dur:.1,vol:.09}); },
  esc(){ seq([1046,1318,1568],.1,{type:'square',dur:.075,vol:.07}); },
  boot(){ seq([392,523,659,784],.085,{type:'square',dur:.08,vol:.08}); ns({t:.35,dur:.5,type:'bandpass',f0:300,f1:1500,vol:.12,atk:.2}); },
  alarm(){ seq([1760,1320],.16,{type:'square',dur:.12,vol:.085}); },
  lowbat(){ seq([1480,1480,1480],.11,{type:'square',dur:.06,vol:.075}); },
  servo(P,up){ tn({type:'sawtooth',f0:up?160:330,f1:up?330:160,dur:.8,vol:.07,hold:.8,atk:.06,P,bus:'engine'}); ns({t:.8,dur:.1,f0:900,f1:200,vol:.25,P}); },
  crash(P){ this.metal(P,.7); this.thud(P,.55); this.glass(P); this.buzz(P); tn({type:'sawtooth',f0:420,f1:28,dur:1.3,vol:.18,P}); for(let i=0;i<7;i++) ns({t:.1+Math.random()*.9,dur:.08,type:'bandpass',f0:600+Math.random()*2500,q:3,vol:.25,P}); },
  carCrash(P){ this.metal(P,.8); this.glass(P); this.thud(P,.7); ns({dur:.7,f0:1800,f1:120,vol:.55,P,rev:.3}); },
  crank(P){ for(let i=0;i<5;i++){ tn({t:i*.13,type:'sawtooth',f0:62,f1:88,dur:.1,vol:.16,P,bus:'engine'}); ns({t:i*.13,dur:.08,f0:700,vol:.2,P,bus:'engine'}); } tn({t:.68,type:'sawtooth',f0:55,f1:130,dur:.35,vol:.2,P,bus:'engine'}); ns({t:.68,dur:.6,buf:'brown',f0:600,f1:200,vol:.4,P,bus:'engine'}); },
  shift(P){ ns({dur:.07,type:'bandpass',f0:1100,q:2,vol:.14,P,bus:'engine'}); },
  repair(P){ for(let i=0;i<9;i++){ ns({t:i*.07,dur:.03,type:'bandpass',f0:2600+i*90,q:6,vol:.45,P}); } seq([660,990],.12,{t0:.7,type:'triangle',dur:.3,vol:.16,P}); },
  whoosh(){ ns({dur:.5,type:'bandpass',f0:300,f1:2600,q:1.2,vol:.22,atk:.22}); },
  // delivery items
  beep(P,urgent){ tn({type:'square',f0:urgent?2100:1250,dur:urgent?.05:.07,vol:.13,P,ref:90}); },
  arm(P){ seq([700,930,1240],.09,{type:'square',dur:.06,vol:.1,P}); ns({buf:'crackle',t:.25,dur:1.2,type:'highpass',f0:3000,vol:.45,P}); },
  clank(P){ this.metal(P,.55); this.thud(P,.5); ns({t:.05,dur:.5,type:'bandpass',f0:700,f1:200,vol:.22,P,rev:.25}); },
  pop(P){ ns({dur:.09,type:'bandpass',f0:1300,f1:400,q:1,vol:.8,P,rev:.25}); tn({f0:420,f1:110,dur:.1,vol:.28,P}); },
  gift(P){ this.pop(P); seq([784,988,1175,1568,1976],.075,{t0:.1,type:'triangle',dur:.35,vol:.15,P,rev:.35}); ns({t:.5,dur:.12,type:'bandpass',f0:1500,vol:.5,P}); },
  balloon(P){ tn({f0:520,f1:1250,dur:.7,vol:.13,vib:17,depth:55,P}); ns({dur:.35,type:'bandpass',f0:3000,q:5,vol:.14,P}); seq([523,784],.3,{t0:.8,dur:.6,vol:.1,P,rev:.4}); },
  hiss(P,dur){ ns({dur,type:'highpass',f0:2200,f1:1600,vol:.5,atk:.05,hold:.82,P}); ns({dur,type:'bandpass',f0:900,f1:700,q:.7,vol:.25,atk:.05,hold:.82,P}); ns({dur:.12,f0:1500,f1:200,vol:.45,P}); },
  flower(P){ seq([659,831,988,1319,988,1661],.17,{dur:.7,vol:.12,P,rev:.55}); },
  food(P){ this.ding(); ns({buf:'crackle',dur:5.5,type:'highpass',f0:1700,vol:.55,atk:.2,hold:.7,P}); ns({dur:5,type:'highpass',f0:5200,vol:.06,atk:.3,hold:.7,P}); },
  crane(P){ tn({type:'sawtooth',f0:74,f1:92,dur:9.5,vol:.07,atk:.5,hold:.9,vib:7,depth:3,P,ref:80,bus:'engine'}); for(let i=0;i<9;i++) tn({t:.4+i*1.05,type:'square',f0:980,dur:.14,vol:.045,P}); },
  floor(P){ this.thud(P,.6); this.metal(P,.28); ns({t:.05,dur:.55,buf:'brown',f0:500,f1:90,vol:.35,P,rev:.2}); for(let i=0;i<3;i++) ns({t:.18+i*.12,dur:.05,type:'bandpass',f0:1900,q:5,vol:.35,P}); },
  launch(P){ tn({f0:600,f1:2100,dur:.9,vol:.09,vib:30,depth:45,P,ref:130}); ns({dur:.9,type:'bandpass',f0:900,f1:3200,q:1.5,vol:.18,atk:.05,P,ref:130}); },
  burstFw(P){ const d=Math.random()*.08; ns({t:d,dur:.8,f0:2400,f1:90,vol:.7,P,ref:160,rev:.6,pri:1}); tn({t:d,f0:110,f1:35,dur:.5,vol:.45,P,ref:160});
    for(let i=0;i<24;i++) ns({t:d+.25+Math.random()*1.3,dur:.025,type:'highpass',f0:2500+Math.random()*4000,vol:.28,P,ref:130,rev:.4}); },
  rustle(P){ for(let i=0;i<12;i++) ns({t:i*.22+Math.random()*.1,dur:.25,type:'bandpass',f0:2800+Math.random()*2500,q:.9,vol:.13,atk:.07,P}); this.thud(P,.25); seq([523,659,880],.4,{t0:.4,dur:.7,vol:.08,P,rev:.5}); },
  flap(P){ this.thud(P,.4); this.metal(P,.18); for(let i=0;i<7;i++) ns({t:.25+i*.19,dur:.13,type:'bandpass',f0:650+Math.random()*500,q:1,vol:.2,atk:.03,P}); },
  smokeBomb(P){ this.pop(P); ns({t:.08,dur:9,type:'bandpass',f0:2400,f1:900,q:.6,vol:.28,atk:.2,hold:.6,P}); },
  boing(P,v){ const k=Math.min(1,v/11); tn({f0:150+k*60,f1:430+k*120,dur:.16,vol:.12+k*.2,P}); this.thud(P,.08+k*.2); },
  lampOn(P){ this.metal(P,.2); ns({t:.4,dur:.04,type:'bandpass',f0:2200,vol:.45,P}); for(const t of [.55,.75,.9]) tn({t,type:'sawtooth',f0:120,dur:t===.9?1.8:.07,vol:.09,P}); },
  siren(P){ for(let i=0;i<6;i++) tn({t:i*.45,type:'sawtooth',f0:i%2?770:960,dur:.44,vol:.09,atk:.03,hold:.9,P,ref:100,rev:.25}); },
  laptop(){ for(const f of [370,466,554,740]) tn({f0:f,dur:1.3,vol:.075,atk:.12,rev:.5}); },
  medicine(P){ seq([988,1319,1760],.1,{dur:.35,vol:.13,P,rev:.4}); }
};
function zap(P){ SFX.zap(P); }

// ----- continuous loops (rotors, engine, road, wind, fire, water, machines, ambience) -----
function buildLoops(){
  const g=to=>{ const x=ac.createGain(); x.gain.value=0; x.connect(to); return x; };
  const flt=(type,f,q,to)=>{ const x=ac.createBiquadFilter(); x.type=type; x.frequency.value=f; x.Q.value=q; x.connect(to); return x; };
  const osc=(type,f,to,vol=1)=>{ const o=ac.createOscillator(); o.type=type; o.frequency.value=f; const v=ac.createGain(); v.gain.value=vol; o.connect(v); v.connect(to); o.start(); return o; };
  const src=(buf,to,vol=1,rate=1)=>{ const s=ac.createBufferSource(); s.buffer=AU[buf]; s.loop=true; s.playbackRate.value=rate; const v=ac.createGain(); v.gain.value=vol; s.connect(v); v.connect(to); s.start(0,Math.random()*2); return s; };
  const pan=to=>{ if(!ac.createStereoPanner) return {in:to,p:null}; const p=ac.createStereoPanner(); p.connect(to); return {in:p,p}; };
  const L=AU.L;
  { const pn=pan(AU.engine), out=g(pn.in), lp=flt('lowpass',1500,.7,out); const os=[1,1.013,.987,1.031].map((k,i)=>osc(i%2?'square':'sawtooth',80*k,lp,.17));
    const hi=osc('triangle',640,out,.05); const wash=flt('bandpass',900,.8,out); src('white',wash,.55); L.rotor={g:out,lp,os,hi,wash,p:pn.p}; }
  { const pn=pan(AU.engine), out=g(pn.in), lp=flt('lowpass',600,1.2,out); const sh=ac.createWaveShaper(); const c=new Float32Array(256); for(let i=0;i<256;i++){ const x=i/127.5-1; c[i]=Math.tanh(x*3); } sh.curve=c; sh.connect(lp);
    const a=osc('sawtooth',30,sh,.45), b=osc('square',15,sh,.3), d=osc('sawtooth',60.5,sh,.18); const nf=flt('lowpass',240,.7,lp); src('brown',nf,.5); L.car={g:out,lp,a,b,d,p:pn.p}; }
  { const out=g(AU.engine), f=flt('lowpass',500,.6,out); src('brown',f,1,1.2); L.road={g:out,f}; }
  { const out=g(AU.sfx), f=flt('bandpass',1050,9,out); src('white',f,2.2); const o=osc('sawtooth',980,out,.045); L.skid={g:out,f,o}; }
  { const out=g(AU.sfx); const lp=flt('lowpass',2400,.5,out); osc('sawtooth',415,lp,.5); osc('sawtooth',494,lp,.5); L.horn={g:out}; }
  { const out=g(AU.amb), f=flt('bandpass',450,.6,out); src('white',f,.8,.7); L.wind={g:out,f}; }
  { const pn=pan(AU.sfx), out=g(pn.in); const c=flt('highpass',900,.5,out); src('crackle',c,1.5); const r=flt('lowpass',380,.7,out); src('brown',r,.8,.8); L.fire={g:out,p:pn.p}; }
  { const out=g(AU.amb), f=flt('bandpass',620,.7,out); src('brown',f,1.6,1.4); const h=flt('highpass',3200,.5,out); src('white',h,.05); L.water={g:out,f}; }
  { const out=g(AU.sfx); osc('sine',120,out,.6); osc('sine',240,out,.25); const w=osc('sine',1850,out,.07); L.charge={g:out,w}; }
  { const out=g(AU.engine), lp=flt('lowpass',700,.8,out); const m=osc('square',48,lp,.3); const am=ac.createGain(); am.gain.value=.5; am.connect(out); const nf=flt('bandpass',1300,2,am); src('white',nf,.7); osc('square',7.5,am.gain,.5); L.belt={g:out,m}; }
  { const out=g(AU.engine), lp=flt('lowpass',1900,1,out); const o=osc('sawtooth',330,lp,.4), o2=osc('square',47,lp,.25); L.winch={g:out,o,o2}; }
  { const pn=pan(AU.sfx), out=g(pn.in); const o=osc('sine',900,out,1); const nf=flt('bandpass',900,12,out); src('white',nf,1.5); L.fall={g:out,o,nf,p:pn.p}; }
  { const out=g(AU.amb), f=flt('lowpass',210,.5,out); src('brown',f,1,.9); L.city={g:out}; }
}
const to=(p,v,tc=.06)=>p.setTargetAtTime(v,ac.currentTime,tc);
let snap=null, tAcc=0, birdT=3, beepT=0, fireAlarmT=0, fireLv=0, fireBuzz=0, firePan=0, waterLv=0, gear=1;
function snapshot(){ return {gr:grounded,dd:droneDead,dhp:droneHp,cd:car.dead,chp:car.hp,mode:appMode,done:deliveries.filter(d=>d.status==='done').length,fail:deliveries.filter(d=>d.status==='failed').length,
  act:mission.active,fin:mission.finished,step:mission.step?mission.step.t:'',bat:battery,rope:ropeLoc,pk:pkgAttached,open:hubAnim.open,od:0,cdw:0,tier:selTier,placed:car.placed}; }
function soundTick(dt){
  if(!AU||ac.state!=='running') return; const L=AU.L, on=soundOn();
  const quiet=!on||!ready||paused||homeOpen();
  if(quiet){ for(const k in L) to(L[k].g.gain,0,.08); snap=null; return; }
  if(!snap){ snap=snapshot(); return; }
  const s=snap, n=snapshot(); const DP=drone.position, CP={x:car.x,y:car.y+1,z:car.z};
  // ---- one-shot events from state changes ----
  if(n.mode!==s.mode){ SFX.whoosh(); if(n.mode==='car'&&!car.dead) SFX.crank(); }
  if(!n.dd){ if(s.gr&&!n.gr) SFX.esc(); if(!s.gr&&n.gr&&!s.dd){ SFX.thud(DP,.4); ns({dur:.5,type:'bandpass',f0:700,f1:200,vol:.18,atk:.05,P:DP}); } }
  if(n.dd&&!s.dd) SFX.crash(DP);
  if(!n.dd&&s.dd) SFX.boot();
  if(!n.dd&&n.dhp<s.dhp-4){ SFX.metal(DP,.45); SFX.alarm(); }
  if(n.cd&&!s.cd) SFX.carCrash(CP);
  if(!n.cd&&s.cd&&n.mode==='car') SFX.crank();
  if(!n.cd&&n.chp<s.chp-4){ SFX.metal(CP,.55); SFX.thud(CP,.45); if(s.chp-n.chp>18) SFX.glass(CP); }
  if(n.done>s.done) SFX.ding();
  if(n.fail>s.fail) SFX.deny();
  if(n.act&&!s.act) SFX.start();
  if(n.fin&&!s.fin) SFX.fanfare();
  if(n.step!==s.step){ if(n.step==='charge') seq([440,660],.12,{type:'triangle',dur:.2,vol:.14}); if(s.step==='charge'&&n.bat>=99.5) SFX.chime(); if(n.step==='deliver') SFX.lock(); }
  if(s.pk&&!n.pk) SFX.release(DP);
  if(!s.pk&&n.pk) ns({dur:.06,type:'bandpass',f0:1500,q:4,vol:.4,P:DP});
  const od=n.open-s.open; n.od=Math.abs(od)>1e-4?Math.sign(od):0; if(n.od&&n.od!==s.od) SFX.servo({x:depot.x-12,y:depot.y+2,z:depot.z},n.od>0);
  if(n.tier!==s.tier) SFX.tier(n.tier);
  // ---- periodic warnings ----
  beepT-=dt;
  if(beepT<=0&&appMode==='drone'&&!droneDead){
    if(droneHp<35){ SFX.alarm(); beepT=1.1; }
    else if(battery<25&&!grounded){ SFX.lowbat(); beepT=battery<10?1.2:3.2; }
  }
  // ---- drone rotors ----
  { const sp=spatial(DP,55), hv=Math.hypot(vel.x,vel.z), pw=droneDead?0:rotorPower;
    let f=38+pw*(72+Math.min(40,hv*1.1)+THREE.MathUtils.clamp(vel.y*3,-14,28))+(mission.carried.length?9:0), amp=pw<.03?0:Math.min(1,pw*1.2)*sp.g*.34;
    if(droneHp<45){ f*=.9+Math.random()*.16; if(Math.random()<.12) amp*=.25; }
    if(shorting){ f*=.5+Math.random()*.7; amp*=Math.random()<.4?.1:1; }
    L.rotor.os.forEach((o,i)=>to(o.frequency,f*[1,1.013,.987,1.031][i],.05)); to(L.rotor.hi.frequency,f*7.9); to(L.rotor.wash.frequency,300+f*6); to(L.rotor.lp.frequency,Math.min(sp.lp,500+f*9)); to(L.rotor.g.gain,amp,.07); if(L.rotor.p) to(L.rotor.p.pan,sp.pan,.1); }
  // ---- car engine, tyres, horn ----
  { const driving=appMode==='car'&&car.placed&&!car.dead, v=Math.abs(car.v), sp=car.placed?spatial(CP,26):{g:0,pan:0,lp:500};
    const thr=driving&&(keys.KeyW||keys.ArrowUp||(car.v<-.3&&(keys.KeyS||keys.ArrowDown)))?1:0, lim=[0,8,15,23,32,60];
    let ng=1; while(ng<5&&v>lim[ng]) ng++; if(car.v<-.3) ng=1;
    if(driving&&ng>gear&&v>3) SFX.shift(CP); gear=ng;
    const k=THREE.MathUtils.clamp((v-lim[ng-1]*.72)/(lim[ng]-lim[ng-1]*.72),0,1), rpm=850+k*4300+thr*500+(driving&&keys.Space&&thr?1500:0);
    const f=rpm/30*(car.hp<40?.9+Math.random()*.15:1);
    to(L.car.a.frequency,f,.05); to(L.car.b.frequency,f/2,.05); to(L.car.d.frequency,f*2.01,.05); to(L.car.lp.frequency,Math.min(sp.lp,260+rpm*.22+thr*650));
    to(L.car.g.gain,driving?(.13+thr*.13+k*.05)*Math.max(.25,sp.g*1.5):0,.08); if(L.car.p) to(L.car.p.pan,sp.pan,.1);
    const rough=driving&&!car.road;
    to(L.road.f.frequency,rough?260:320+v*22); to(L.road.g.gain,driving?Math.min(.55,v*(rough?.035:.011))*(rough?.55+Math.random()*.9:1):0,rough?.02:.1);
    if(rough&&v>4&&Math.random()<dt*v*.35) ns({dur:.07,f0:500,f1:150,vol:.16,P:CP,ref:30});
    const sk=driving&&((keys.Space&&v>7)||(car.brake&&v>17)||(Math.abs(car.steer)*v>7.5))&&!!car.road;
    to(L.skid.g.gain,sk?Math.min(.16,.04+v*.004):0,sk?.04:.09); to(L.skid.f.frequency,900+v*9+Math.random()*120); to(L.skid.o.frequency,860+v*8+Math.random()*70,.03);
    to(L.horn.g.gain,driving&&keys.KeyH?.2:0,.015); }
  // ---- wind ----
  { const sp=appMode==='car'?Math.abs(car.v):Math.hypot(vel.x,vel.y,vel.z), h=Math.max(0,camera.position.y-depot.y);
    to(L.wind.f.frequency,240+sp*22+Math.sin(performance.now()*.0011)*80,.2); to(L.wind.g.gain,Math.min(.34,.012+sp*sp*.00016+Math.min(.08,h*.00022)),.25); }
  // ---- slow environment scan ----
  tAcc-=dt;
  if(tAcc<=0){ tAcc=.2;
    let f=0,bz=0,pn=0,alarmP=null;
    for(const q of structs){ if(q.state==='ok') continue; const sp=spatial(q,45); if(q.state==='burning'){ f+=sp.g*1.1; pn+=sp.pan*sp.g*1.1; if(q.kind==='hub'||q.kind==='station') alarmP=q; } else bz+=sp.g; }
    for(const q of smoulder){ const sp=spatial(q,28+q.r*2), w=sp.g*.45*Math.min(1,q.t/12); f+=w; pn+=sp.pan*w; }
    fireLv=Math.min(1,f); fireBuzz=Math.min(1,bz); firePan=f>0?pn/f:0; fireAlarmT-=.2;
    if(alarmP&&fireAlarmT<=0){ fireAlarmT=1.15; seq([2850,2350],.2,{type:'square',dur:.17,vol:.12,P:alarmP,ref:60,rev:.2}); }
    const fx=appMode==='car'?car.x:pos.x, fz=appMode==='car'?car.z:pos.z, fy=appMode==='car'?car.y:pos.y;
    let w=isWater(fx,fz)?1:0; if(!w) for(let i=0;i<8;i++) if(isWater(fx+Math.cos(i*.785)*35,fz+Math.sin(i*.785)*35)) w+=.14;
    waterLv=Math.min(1,w)/(1+Math.max(0,fy-terrainY(fx,fz))/30);
  }
  to(L.fire.g.gain,fireLv*.75,.2); if(L.fire.p) to(L.fire.p.pan,firePan,.2);
  if(fireBuzz>.04&&Math.random()<dt*3*fireBuzz) tn({type:'sawtooth',f0:100,dur:.12+Math.random()*.2,vol:.09*fireBuzz});
  to(L.water.g.gain,waterLv*.3,.4); to(L.water.f.frequency,480+Math.sin(performance.now()*.0017)*170+Math.random()*90,.25);
  // ---- machines ----
  { const chg=!droneDead&&grounded&&((mission.step&&mission.step.t==='charge')||(ctl.manual&&battery<99.5&&!!atStation())), sp=spatial(DP,45);
    to(L.charge.g.gain,chg?.16*Math.max(.25,sp.g):0,.15); to(L.charge.w.frequency,1500+battery*9+Math.sin(performance.now()*.012)*35,.05); }
  { const sp=spatial({x:depot.x-7,y:depot.y+1,z:depot.z},35); to(L.belt.g.gain,hubAnim.run&&!depot.dead?.4*sp.g:0,.1); }
  { const rd=ropeLoc-s.rope, moving=Math.abs(rd)>1e-3, sp=spatial(DP,45); to(L.winch.g.gain,moving?.17*Math.max(.2,sp.g):0,.07); to(L.winch.o.frequency,rd>0?290:385); }
  // ---- falling bomb whistle ----
  { let best=null,bs=null; for(const b of bombs){ const sp=spatial(b.m.position,120+b.tier*45); if(!bs||sp.g>bs.g){ best=b; bs=sp; } }
    if(best){ const h=Math.max(0,best.m.position.y-surfaceAt(best.m.position.x,best.m.position.z)), f=Math.max(260,420+Math.min(1500,h*5.5)-best.tier*22);
      to(L.fall.o.frequency,f,.07); to(L.fall.nf.frequency,f*1.02,.07); to(L.fall.g.gain,.17*bs.g*Math.min(1,best.t*2.5),.08); if(L.fall.p) to(L.fall.p.pan,bs.pan,.08); }
    else to(L.fall.g.gain,0,.03); }
  // ---- city ambience and birds ----
  { const alt=Math.max(0,camera.position.y-depot.y), low=1/(1+alt/140);
    to(L.city.g.gain,.13*low+.015,.5); birdT-=dt;
    if(birdT<=0){ birdT=2.5+Math.random()*7;
      if(alt<180&&fireLv<.15){ const pan={x:camera.position.x+rnd(-60,60),y:camera.position.y+rnd(-10,10),z:camera.position.z+rnd(-60,60)}, base=2600+Math.random()*2200, k=2+(Math.random()*4|0);
        for(let i=0;i<k;i++) tn({t:i*(.11+Math.random()*.05),f0:base*(1+Math.random()*.25),f1:base*(.75+Math.random()*.7),dur:.07,vol:.09*low,atk:.012,P:pan,ref:60,bus:'amb',rev:.25}); }
      else if(Math.random()<.2){ for(const f of [392,466]) tn({type:'square',f0:f,dur:.45,vol:.012,atk:.03,hold:.8,bus:'amb',rev:.9}); } } }
  snap=n;
}
// ----- background music (generative: composed live, no files) -----
const TRACKS={
  home:   {n:'홈 (잔잔)',bpm:72, chords:[[48,55,59,64],[45,52,55,60],[41,48,52,57],[43,50,55,59]], scale:[72,74,76,79,81,84]},
  flight: {n:'비행',     bpm:96, chords:[[50,57,61,64],[47,54,57,62],[43,50,54,59],[45,52,57,61]], scale:[74,76,78,81,83,86]},
  drive:  {n:'드라이브', bpm:118,chords:[[45,52,57,60],[41,48,53,57],[48,55,60,64],[43,50,55,59]], scale:[69,72,74,76,79,81]},
  tension:{n:'긴장',     bpm:136,chords:[[38,45,50,53],[34,41,46,50],[31,38,43,46],[33,40,45,49]], scale:[62,65,67,69,70,74]}
};
const MU={step:0,next:0,cur:'',hold:0,mel:2,notes:0,timer:0};
const hz=m=>440*Math.pow(2,(m-69)/12);
function mNote(t,midi,dur,vol,o={}){
  const g=ac.createGain(), f=ac.createBiquadFilter(), atk=Math.min(o.atk||.008,dur*.5); f.type='lowpass'; f.Q.value=o.q||.7;
  f.frequency.setValueAtTime(o.cut||2400,t); if(o.cut1) f.frequency.exponentialRampToValueAtTime(o.cut1,t+dur);
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+atk); if(o.hold) g.gain.setValueAtTime(vol,t+Math.max(atk,dur*o.hold)); g.gain.exponentialRampToValueAtTime(.0004,t+dur);
  f.connect(g); g.connect(AU.music); const sends=[];
  if(o.echo){ const s=ac.createGain(); s.gain.value=o.echo; g.connect(s); s.connect(AU.echo); sends.push(s); }
  if(o.rev){ const s=ac.createGain(); s.gain.value=o.rev; g.connect(s); s.connect(AU.mrev); sends.push(s); }
  const os=(o.det?[-o.det,o.det]:[0]).map(c=>{ const x=ac.createOscillator(); x.type=o.type||'triangle'; x.frequency.value=hz(midi); x.detune.value=c; x.connect(f); x.start(t); x.stop(t+dur+.05); return x; });
  os[0].onended=()=>{ g.disconnect(); f.disconnect(); sends.forEach(s=>s.disconnect()); };
  MU.notes++;
}
function mHit(t,dur,type,freq,vol,q=.8){
  const s=ac.createBufferSource(), f=ac.createBiquadFilter(), g=ac.createGain(); s.buffer=AU.white; f.type=type; f.frequency.value=freq; f.Q.value=q;
  g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.0004,t+dur); s.connect(f); f.connect(g); g.connect(AU.music); s.onended=()=>{ f.disconnect(); g.disconnect(); }; s.start(t,Math.random()*2); s.stop(t+dur+.02);
}
function mKick(t,vol,f0=140){ const o=ac.createOscillator(), g=ac.createGain(); o.frequency.setValueAtTime(f0,t); o.frequency.exponentialRampToValueAtTime(42,t+.13);
  g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.0004,t+.26); o.connect(g); g.connect(AU.music); o.onended=()=>g.disconnect(); o.start(t); o.stop(t+.3); }
// one 16th-note step of the current track; 8-bar sections add and remove layers so it does not loop identically
function mStep(name,i,t){
  const T=TRACKS[name], d=60/T.bpm/4, s=i%16, bar=Math.floor(i/16), sec=Math.floor(bar/8)%4, ch=T.chords[(name==='home'?Math.floor(bar/2):bar)%4], rest=sec===0;
  const pickMel=()=>{ MU.mel=THREE.MathUtils.clamp(MU.mel+((Math.random()*5|0)-2),0,T.scale.length-1); return T.scale[MU.mel]; };
  if(name==='home'){
    if(s===0&&bar%2===0){ ch.forEach((m,k)=>mNote(t+k*.05,m+12,d*34,.045,{type:'sawtooth',det:9,cut:650,cut1:1100,atk:1.3,hold:.7,rev:.6})); mNote(t,ch[0]-12,d*30,.13,{type:'sine',atk:.4,hold:.6}); }
    if(s%4===2&&Math.random()<.42) mNote(t,pickMel(),1.8,.07,{type:'sine',echo:.5,rev:.6,cut:6000});
  } else if(name==='flight'){
    if(s===0) ch.forEach(m=>mNote(t,m+12,d*17,.032,{type:'sawtooth',det:11,cut:900,cut1:1500,atk:.5,hold:.8,rev:.45}));
    if(s===0||s===10) mNote(t,ch[0]-12,d*6,.17,{type:'triangle',cut:500,hold:.5});
    if(s%2===0){ const a=[0,2,1,3,2,1,3,2][s/2]; mNote(t,ch[a]+24,d*2.4,.05,{cut:3200,cut1:900,echo:.4}); }
    if(!rest){ if(s%8===0) mKick(t,.3,110); if(s%4===2) mHit(t,.045,'highpass',7500,.07); if(s===12&&sec>1) mHit(t,.14,'bandpass',2100,.07,1.4); }
    if(sec>=2&&(s===0||s===6||s===8||s===14)&&Math.random()<.65) mNote(t,pickMel(),d*(s%8?2.5:5),.075,{type:'square',cut:1900,atk:.03,echo:.45,rev:.4});
  } else if(name==='drive'){
    if(s%2===0) mNote(t,ch[0]-12+(s%4===2?12:0),d*1.8,.12,{type:'sawtooth',cut:900,cut1:180,q:5});
    if(s%4===0) mKick(t,.42);
    if(s%4===2) mHit(t,.07,'highpass',8000,.1); else if(sec>0&&s%2===1) mHit(t,.025,'highpass',9500,.045);
    if(s===4||s===12){ mHit(t,.17,'bandpass',1800,.2,.9); mNote(t,ch[0]+19,.09,.05,{type:'triangle'}); }
    if(s===0) ch.forEach(m=>mNote(t,m+12,d*16,.025,{type:'sawtooth',det:16,cut:1700,atk:.06,hold:.85,rev:.3}));
    if(!rest&&[0,3,6,8,11,14].includes(s)) mNote(t,ch[1+(s%3)]+24,d*1.7,.045,{type:'square',cut:2600,cut1:700,echo:.35});
    if(sec>=2&&s%4===0&&Math.random()<.6) mNote(t,pickMel()+(sec===3?12:0),d*3.5,.065,{type:'sawtooth',det:7,cut:2800,atk:.02,echo:.4,rev:.3});
  } else {
    if(s%2===0) mNote(t,ch[0]-(s===14?-1:0),d*1.6,.15,{type:'sawtooth',cut:s%4?420:800,cut1:140,q:4});
    if(s===0||s===6||s===8||s===11) mKick(t,.4,160);
    if(s%2===1) mHit(t,.03,'highpass',6500,.05);
    if(s===12||(bar%4===3&&s>12)) mKick(t,.22,260-(s-12)*35);
    if(s===0) ch.slice(1).forEach(m=>mNote(t,m+12,d*15,.038,{type:'sawtooth',det:14,cut:500,cut1:2200,atk:.35,hold:.85,rev:.4}));
    if(bar%2===1&&(s===0||s===3||s===6)) mNote(t,ch[3]+24,d*1.6,.07,{type:'square',cut:2200,rev:.35});
  }
}
function wantTrack(){
  const sel=VOL.track||'auto'; if(sel!=='auto') return sel;
  if(!ready||homeOpen()) return 'home';
  const dmg=appMode==='drone'?(!droneDead&&(droneHp<40||(battery<18&&!grounded)||shorting)):(!car.dead&&car.hp<35);
  if(bombs.length||dmg||fireLv>.55) MU.hold=ac.currentTime+9;
  if(ac.currentTime<MU.hold) return 'tension';
  return appMode==='car'?'drive':'flight';
}
function musicTick(){
  if(!AU||!soundOn()||ac.state!=='running'||VOL.track==='off'||!VOL.music){ MU.next=0; return; }
  const want=wantTrack(), now=ac.currentTime;
  if(!MU.cur||(want!==MU.cur&&(MU.step%4===0||!MU.next))){ MU.cur=want; MU.step=0; if(AU.echo) AU.echo.delayTime.setTargetAtTime(60/TRACKS[want].bpm*.75,now,.05); showTrack(); }
  if(MU.next<now) MU.next=now+.08;
  while(MU.next<now+1.1){ mStep(MU.cur,MU.step,MU.next); MU.step++; MU.next+=60/TRACKS[MU.cur].bpm/4; }
  AU.mpause.gain.setTargetAtTime(paused&&!homeOpen()?.35:1,now,.2);
}
function buildMusic(){
  const g=v=>{ const x=ac.createGain(); x.gain.value=v; return x; };
  AU.music=g(0); AU.duck=g(1); AU.mpause=g(1); AU.music.connect(AU.duck); AU.duck.connect(AU.mpause); AU.mpause.connect(AU.master);
  const dl=ac.createDelay(1.5), fb=g(.34), lp=ac.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=2600; dl.delayTime.value=.5; dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(AU.music); AU.echo=dl;
  const mr=ac.createConvolver(); mr.buffer=AU.ir; AU.mrev=g(.5); AU.mrev.connect(mr); mr.connect(AU.music);
  if(!MU.timer) MU.timer=setInterval(musicTick,90);
}
function duck(tier){ if(!AU||!AU.duck) return; const t=ac.currentTime, g=AU.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(Math.max(.12,.75-tier*.1),t,.03); g.setTargetAtTime(1,t+.5+tier*.45,.8); }
function showTrack(){ const e=$('nowplay'); if(e) e.textContent=VOL.track==='off'?'음악 꺼짐':MU.cur?'♪ 재생 중: '+TRACKS[MU.cur].n:''; }
function setTrack(v){ VOL.track=v; $('musicsel').value=v; try{ localStorage.setItem('dg_vol',JSON.stringify(VOL)); }catch(x){} audio(); applyVol(); showTrack(); }
$('musicsel').value=VOL.track||'auto'; $('musicsel').onchange=e=>setTrack(e.target.value);
let lastTrack=VOL.track&&VOL.track!=='off'?VOL.track:'auto';
$('b-music').onclick=()=>{ if(VOL.track==='off') setTrack(lastTrack); else { lastTrack=VOL.track||'auto'; setTrack('off'); } logMsg('배경음악: '+(VOL.track==='off'?'끔':'켬')); };
// unlock on the first user gesture, mute when the tab is hidden, volume sliders
for(const ev of ['pointerdown','keydown']) addEventListener(ev,()=>{ if(soundOn()) audio(); },{capture:true});
document.addEventListener('visibilitychange',()=>{ if(!ac) return; if(document.hidden) ac.suspend(); else ac.resume().catch(()=>{}); });
document.querySelectorAll('[data-vol]').forEach(e=>{ e.value=VOL[e.dataset.vol]; e.oninput=()=>{ VOL[e.dataset.vol]=+e.value; try{ localStorage.setItem('dg_vol',JSON.stringify(VOL)); }catch(x){} audio(); applyVol(); }; });
function syncSndBtn(){ $('b-snd').textContent=soundOn()?'🔊':'🔇'; const k=document.createElement('kbd'); k.textContent='K'; $('b-snd').appendChild(k); }
$('soundOn').addEventListener('change',()=>{ audio(); applyVol(); syncSndBtn(); logMsg('소리: '+(soundOn()?'켬':'끔')); });
$('b-snd').onclick=()=>$('soundOn').click();
document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('button,.tier,[data-start],#tabs button'); if(b&&!b.classList.contains('tier')) SFX.click(); },true);
function flash(a,dur){ const f=$('flash'); f.style.transition='none'; f.style.opacity=a; void f.offsetWidth; f.style.transition=`opacity ${dur}s ease-out`; f.style.opacity=0; }
let toastT=0; function toast(t,sec=3){ const e=$('toast'); e.textContent=t; e.style.display='block'; toastT=sec; }

// ===== delayed callbacks, debris physics, small effects =====
const timers=[]; function after(sec,fn){ timers.push({t:sec,fn}); }
const chunks=[], chunkGeo=new THREE.BoxGeometry(1,1,1);
const chunkMats=[stdM(0x8a8277,{roughness:1}),stdM(0x4a4540,{roughness:1}),stdM(0xcfd3d6,{roughness:.8}),stdM(0x23262a,{roughness:.6,metalness:.4})];
function spawnChunks(P,n,spread,speed,smin,smax,mi){
  for(let i=0;i<n;i++){
    const m=new THREE.Mesh(chunkGeo,chunkMats[mi!=null?mi:(Math.random()*chunkMats.length|0)]), s=rnd(smin,smax);
    m.scale.set(s,s*rnd(.4,1),s*rnd(.6,1.3)); m.position.set(P.x+rnd(-spread,spread),P.y+rnd(0,spread*.5),P.z+rnd(-spread,spread)); m.rotation.set(rnd(0,3),rnd(0,3),rnd(0,3)); m.castShadow=true;
    const a=Math.random()*6.283, sp=speed*(.3+Math.random()); scene.add(m);
    chunks.push({m,vx:Math.cos(a)*sp,vy:rnd(.3,1)*speed*.9,vz:Math.sin(a)*sp,rx:rnd(-6,6),rz:rnd(-6,6),rest:false,age:0});
  }
  while(chunks.length>650){ const c=chunks.shift(); scene.remove(c.m); }
}
function updateChunks(dt){
  for(let i=chunks.length-1;i>=0;i--){
    const c=chunks[i]; c.age+=dt;
    if(c.rest){ if(c.age>90){ scene.remove(c.m); chunks.splice(i,1); } continue; }
    c.vy-=26*dt; const m=c.m; m.position.x+=c.vx*dt; m.position.y+=c.vy*dt; m.position.z+=c.vz*dt; m.rotation.x+=c.rx*dt; m.rotation.z+=c.rz*dt;
    const gy=terrainY(m.position.x,m.position.z)+m.scale.y*.4;
    if(m.position.y<gy){ m.position.y=gy; if(Math.abs(c.vy)>4){ SFX.debris(m.position,m.scale.x); c.vy*=-.3; c.vx*=.6; c.vz*=.6; c.rx*=.5; c.rz*=.5; } else c.rest=true; }
  }
}
function puff(P,s=1){
  burst(sparks,P,Math.floor(60*s),14*Math.sqrt(s),[COL(0xffe082),COL(0xff9800),COL(0xffffff)],.9,18,.5);
  burst(smoke,new THREE.Vector3(P.x,P.y+1,P.z),Math.floor(22*s),5*Math.sqrt(s),[COL(0x444444),COL(0x777777)],2.6,-1,.8);
}
function splash(P){ SFX.splash(P); burst(steam,new THREE.Vector3(P.x,P.y,P.z),50,7,[COL(0xcfe8ff),COL(0xffffff)],1.6,14,1.2); }

// ===== destructible structures: hp, electrical faults, fire, collapse =====
const structs=[], smoulder=[], arcs=[];
for(let i=0;i<6;i++){ const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(24),3)); const l=new THREE.Line(g,new THREE.LineBasicMaterial({color:0xaee4ff})); l.visible=false; l.frustumCulled=false; scene.add(l); arcs.push({l,t:0}); }
function arcFx(a,b){
  const A=arcs.find(x=>x.t<=0); if(!A) return; A.t=.07+Math.random()*.06; const p=A.l.geometry.attributes.position;
  for(let i=0;i<8;i++){ const k=i/7, j=(i>0&&i<7)?1.1:0; p.setXYZ(i,a.x+(b.x-a.x)*k+rnd(-j,j),a.y+(b.y-a.y)*k+rnd(-j,j),a.z+(b.z-a.z)*k+rnd(-j,j)); }
  p.needsUpdate=true; A.l.visible=true;
}
function addStruct(o){ o.max=o.hp=o.max||100; o.state='ok'; o.fxT=0; o.dead=false; if(o.y==null) o.y=terrainY(o.x,o.z); structs.push(o); return o; }
function structPt(s,h=1){ const r=s.r*.6; return new THREE.Vector3(s.x+rnd(-r,r),s.y+rnd(.4,Math.max(.8,h*3)),s.z+rnd(-r,r)); }
const pwr=o=>{ const s=o&&o.struct; return !s?1:s.state==='ok'?1:s.state==='damaged'?.4:0; };   // charging capability of a charger
function damageStruct(s,dmg,why){
  if(s.dead||dmg<=0) return; s.hp-=dmg;
  if(s.hp<=0){ destroyStruct(s,why); return; }
  const f=s.hp/s.max, ns=f>.7?'ok':f>.35?'damaged':'burning';
  if(ns!==s.state){
    const old=s.state; s.state=ns;
    const sP={x:s.x,y:s.y+2,z:s.z}; if(ns==='damaged'){ SFX.buzz(sP); SFX.zap(sP); } if(ns==='burning') SFX.ignite(sP);
    if(ns==='damaged') logMsg(`⚡ ${s.name} 손상: 누전·스파크 발생 (출력 40%)`);
    if(ns==='burning'){ logMsg(`🔥 ${s.name} 화재! 가동 불능 — 배터리 열폭주 위험`); if(s.objs[0]) s.objs[0].rotation.z=rnd(-.05,.05); }
    if(s.onState) s.onState(s,old);
  }
  renderLists();
}
function destroyStruct(s,why){
  if(s.dead) return; s.dead=true; s.hp=0; s.state='dead';
  const i=structs.indexOf(s); if(i>=0) structs.splice(i,1);
  const P=new THREE.Vector3(s.x,s.y+2,s.z);
  if(s.kind==='tree'){ SFX.metal(P,.1); SFX.rustle(P); } else { SFX.metal(P,.55); SFX.collapse(P,s.r/12); if(s.kind!=='flag') SFX.buzz(P); }
  for(const o of s.objs){
    if(!o||!o.parent) continue; const bb=new THREE.Box3().setFromObject(o);
    if(!bb.isEmpty()){ const c=bb.getCenter(new THREE.Vector3()), sz=bb.getSize(new THREE.Vector3()); spawnChunks(c,Math.min(40,6+Math.floor(sz.x*sz.y*sz.z/60)),Math.max(1,Math.min(sz.x,sz.z)/3),9,.4,Math.max(.6,Math.min(2.5,sz.y/4))); }
    o.parent.remove(o);
  }
  puff(P,Math.min(2.5,s.r/6)); shake=Math.max(shake,.8);
  if(s.kind==='station'||s.kind==='hub'){
    for(let k=0;k<3;k++) after(.3+k*.45,()=>{ const q=structPt(s,2); puff(q,.8); zap(q); SFX.metal(q,.4); noise(.5,1800,90,.45,'lowpass',q); arcFx(q,structPt(s,2)); spawnChunks(q,5,2,12,.3,.8); });
  }
  const m=new THREE.Mesh(new THREE.CylinderGeometry(s.r*.7,s.r*.85,.5,16),stdM(0x1d1a17,{roughness:1})); m.position.set(s.x,s.y+.25,s.z); m.receiveShadow=true; scene.add(m); debris.push(m);
  paintScorch(s.x,s.z,s.r*1.6,.7);
  smoulder.push({x:s.x,y:s.y+1,z:s.z,r:s.r*.5,t:(s.kind==='hub'||s.kind==='built')?60:35});
  if(s.onDead) s.onDead(s,why);
  renderLists(); logMsg(`💥 ${s.name} 파괴${why?' ('+why+')':''}`);
}
function repairStruct(s){ if(s.dead) return; SFX.repair({x:s.x,y:s.y+2,z:s.z}); s.hp=s.max; s.state='ok'; if(s.objs[0]) s.objs[0].rotation.z=0; if(s.ringM) s.ringM.emissiveIntensity=.8; if(s.beam) s.beam.visible=true; if(s.lab) s.lab.visible=true; renderLists(); logMsg(`🔧 ${s.name} 수리 완료`); }
function updateStructFx(dt){
  for(const a of arcs) if(a.t>0){ a.t-=dt; if(a.t<=0) a.l.visible=false; }
  for(const s of structs){
    if(s.state==='ok') continue; s.fxT-=dt; const burning=s.state==='burning';
    if(s.ringM) s.ringM.emissiveIntensity=burning?(Math.random()<.5?0:1.2):(Math.random()<.2?0:.8);
    if(s.beam) s.beam.visible=!burning&&Math.random()>.25; if(s.lab) s.lab.visible=!burning;
    if(s.fxT<=0){
      s.fxT=burning?rnd(.08,.25):rnd(.35,1.1); const p=structPt(s,1);
      burst(sparks,p,burning?18:10,burning?9:6,[COL(0xbfe9ff),COL(0xffffff),COL(0x7fc8ff)],.5,14,.6);
      if(Math.random()<(burning?.7:.45)){ arcFx(p,structPt(s,1)); zap(p); }
    }
    if(burning) for(let k=0;k<3;k++){ const p=structPt(s,1.2); sparks.spawn(p.x,p.y,p.z,rnd(-1,1),rnd(3,7),rnd(-1,1),COL(Math.random()<.5?0xff7a18:0xffc04d),.7,-3); smoke.spawn(p.x,p.y+1,p.z,rnd(-1,1),rnd(2,4),rnd(-1,1),COL(0x2a2a2a),3.2,-.6); }
  }
  for(let i=smoulder.length-1;i>=0;i--){
    const q=smoulder[i]; q.t-=dt; if(q.t<=0){ smoulder.splice(i,1); continue; }
    if(Math.random()<Math.min(1,q.t/12)){ smoke.spawn(q.x+rnd(-q.r,q.r),q.y,q.z+rnd(-q.r,q.r),rnd(-.5,.5),rnd(2,4),rnd(-.5,.5),COL(0x303030),3.5,-.5); if(Math.random()<.4) sparks.spawn(q.x+rnd(-q.r,q.r),q.y,q.z+rnd(-q.r,q.r),rnd(-1,1),rnd(2,5),rnd(-1,1),COL(0xff6a10),.6,-2); }
  }
}

// ===== building collapse queue (shockwave arrival delay per building) =====
const collapses=[];
function startCollapse(b,to,delay){ collapses.push({b,from:b.f,to,t:-delay,dur:rnd(.7,1.5)}); }
function finishDamage(b){ if(b.f<.3) paintRuin(b); else mapDamaged(b); }
function updateCollapses(dt){
  for(let i=collapses.length-1;i>=0;i--){
    const c=collapses[i]; c.t+=dt; if(c.t<0) continue; const b=c.b, r=Math.sqrt(b.area)/2;
    if(!c.s){ c.s=1; SFX.collapse({x:b.x,y:b.base+b.h*.5,z:b.z},.35+Math.sqrt(b.area)/40+b.h/90); if(chunkBudget-->0) spawnChunks(new THREE.Vector3(b.x,b.base+b.h*.7,b.z),3,r,7,.8,2.2,0); }
    const k=Math.min(1,c.t/c.dur), e=k*k*(3-2*k), f=c.from+(c.to-c.from)*e; if(f<b.f) crumble(b,f);
    if(k>=1){ collapses.splice(i,1); finishDamage(b); if(b.f<.3&&rubbleBudget-->0) rubble(b.x,b.base+1.5,b.z,r,4); }
    else if(Math.random()<.04) smoke.spawn(b.x+rnd(-r,r),b.base+rnd(2,Math.max(3,b.h*b.f)),b.z+rnd(-r,r),rnd(-4,4),rnd(2,6),rnd(-4,4),COL(0x9e9486),3.5,-.2);
  }
}

// ===== detonation =====
let fxDist=34, fxLook=4;
function applyBlast(P,tier,tS,T0){
  const T=T0||TIERS[tier], R=T.R, spd=R/tS; let nb=0, ns=0;
  for(const b of binfo){
    if(b.chunk==null||b.f<=.05) continue; const r=Math.sqrt(b.area)/2, e=Math.hypot(b.x-P.x,b.z-P.z)-r; if(e>=R) continue; const q=Math.max(0,e)/R;
    let to=q<.3?.03+q*.1:q<.6?.12+(q-.3)/.3*.25:.55+(q-.6)/.4*.38; to=1-(1-to)*T.p; if(to>.95||to>=b.f) continue;
    startCollapse(b,to,Math.max(0,e)/spd); nb++;
  }
  for(const s of structs.slice()){
    const e=Math.hypot(s.x-P.x,s.z-P.z)-s.r; if(e>=R) continue; const q=Math.max(0,e)/R;
    const dmg=s.max*1.6*Math.pow(1-q,1.1)*T.p*(tier>=5?2:1)+(q<.05?9999:0); after(Math.max(0,e)/spd,()=>damageStruct(s,dmg,'폭발')); ns++;
  }
  for(const d of deliveries){
    const e=Math.hypot(d.x-P.x,d.z-P.z);
    if(d.status==='queued'&&e<R*.5) after(e/spd,()=>{ if(d.status==='queued'){ d.status='failed'; scene.remove(d.g); d.lm.setIcon(lIcon('✖','#555')); renderLists(); } });
    if(d.pkg&&e<R*.8) after(e/spd,()=>{ if(d.pkg){ spawnChunks(d.pkg.position,6,1,8,.3,.7); scene.remove(d.pkg); d.pkg=null; } });
  }
  if($('selfDmg').checked){
    if(!droneDead){ const dd=Math.hypot(pos.x-P.x,pos.y-P.y,pos.z-P.z); if(dd<R){ const q=dd/R; after(Math.max(0,dd-5)/spd,()=>hitDrone(220*Math.pow(1-q,.9)*Math.max(.35,T.p)+(q<.35?999:0),'폭발 충격파')); } }
    if(car.placed&&!car.dead){ const cd=Math.hypot(car.x-P.x,car.z-P.z); if(cd<R){ const q=cd/R; after(Math.max(0,cd-4)/spd,()=>hitCar(220*Math.pow(1-q,.9)*Math.max(.35,T.p)+(q<.35?999:0),'폭발 충격파')); } }
  }
  return {nb,ns};
}
function detonate(P0,tier,opt={}){
  const T=TIERS[tier], R=T.R, gy=Math.max(terrainY(P0.x,P0.z),surfaceAt(P0.x,P0.z)); tier=T.eq||tier;   // 새 폭탄은 같은 급의 연출을 사용
  const Rv=Math.min(R,2400);   // 연출(구체·분화구·버섯구름)은 상한을 둠. 피해 판정은 실제 R 사용
  const P=new THREE.Vector3(P0.x,Math.max(P0.y,gy),P0.z), tS=.5+tier*.3;
  rubbleBudget=120+tier*40; chunkBudget=60+tier*20;
  const camD=camera.position.distanceTo(P);
  boom(tier,P);
  const fa=tier>=4?Math.min(1,(R*2.5)/(camD+R*.3))*(tier>=7?1:.55):0; if(fa>.05) flash(fa,.5+tier*.45);
  shake=Math.max(shake,Math.min(14,(.5+tier*1.3)*Math.min(1,(R*3+40)/(camD+10))));
  if(autoCam()&&$('bombcam').checked&&(!ctl.manual||tier>=5)&&appMode==='drone'||(autoCam()&&$('bombcam').checked&&tier>=6)){ fxPos.copy(P); fxDist=Math.max(34,Rv*.9+30); fxLook=Math.min(R*.25,600); setCam('fx'); }
  const inWater=isWater(P.x,P.z);
  burst(sparks,P,Math.min(900,150+tier*90),20+R*.25,T.fc?[COL(T.fc),COL(T.fc),COL(0xffffff),COL(0xff9800)]:[COL(0xffe082),COL(0xff9800),COL(0xff5722),COL(0xffffff)],1.4+tier*.1,22,.6);
  if(T.w&&(inWater||opt.water)){   // 알칼리 금속 + 물: 수소 폭발 · 수증기 기둥 · 연쇄 물보라
    burst(steam,new THREE.Vector3(P.x,P.y+2,P.z),Math.min(320,90+R*.35),8+R*.05,[COL(0xeef6ff),COL(0xffffff),COL(T.fc)],3,18,2,Math.min(40,3+R*.05));
    for(let k=1;k<=5;k++) after(k*.16,()=>splash(new THREE.Vector3(P.x+rnd(-R*.12,R*.12),P.y,P.z+rnd(-R*.12,R*.12))));
    logMsg(`💧 ${T.n} 물과 반응 — 수소 기체 폭발!`);
  }
  burst(smoke,new THREE.Vector3(P.x,P.y+3,P.z),Math.min(500,110+tier*50),9+R*.05,[COL(0x444444),COL(0x666666),COL(0x888888)],5,-1.2,1,Math.min(60,4+R*.04));
  if(inWater) splash(P);
  const Rf=Rv*(tier>=6?.32:.2)+2;
  const ball=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:1,depthWrite:false,toneMapped:false}));
  ball.position.set(P.x,P.y+Rf*.4,P.z); scene.add(ball);
  const ring=new THREE.Mesh(new THREE.RingGeometry(.97,1,72),new THREE.MeshBasicMaterial({color:0xffe0b0,transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false,toneMapped:false}));
  ring.rotation.x=-Math.PI/2; ring.position.set(P.x,P.y+.5,P.z); scene.add(ring);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(1,40,20,0,Math.PI*2,0,Math.PI/2),new THREE.MeshBasicMaterial({color:0xfff0d8,transparent:true,opacity:.18,side:THREE.DoubleSide,depthWrite:false,toneMapped:false}));
  dome.position.set(P.x,P.y,P.z); scene.add(dome);
  const light=getBoomLight(); light.color.set(T.fc||0xffa040); light.intensity=12*Rv*Rv+2000; light.position.set(P.x,P.y+Math.max(4,Rv*.1),P.z);
  const bc=new THREE.Color(), fcol=new THREE.Color(T.fc||0xffffff);
  fxList.push({cam:true,t:0,update(dt){
    const t=this.t+=dt, k=Math.min(1,t/(1+tier*.35)), e=1-Math.pow(1-k,3);
    ball.scale.setScalar(Math.max(.5,Rf*e)); ball.position.y=P.y+Rf*(.4+.9*k*(tier>=6?1.2:.3));
    bc.setRGB(1,Math.max(.1,1-k*.75),Math.max(0,.85-k*1.2)); ball.material.color.copy(bc); if(T.fc) ball.material.color.lerp(fcol,.6); ball.material.opacity=Math.max(0,1-Math.pow(k,1.6)*1.05);
    const ks=Math.min(1,t/tS); ring.scale.setScalar(Math.max(.1,R*ks)); ring.material.opacity=Math.max(0,.85*(1-ks*.9)); dome.scale.setScalar(Math.max(.1,R*ks)); dome.material.opacity=Math.max(0,.18*(1-ks));
    light.intensity=Math.max(0,(12*Rv*Rv+2000)*Math.max(0,1-t/(1.2+tier*.4)));
    return t>Math.max(4,tS+1,2+tier*.5);
  },cleanup(){ scene.remove(ball); scene.remove(ring); scene.remove(dome); light.intensity=0; }});
  const res=applyBlast(P,tier,tS,T);
  if(tier>=2) after(tS*.3,()=>{ const cr=Rv*(tier>=6?.24:.16); crater(P,cr,Math.min(110,cr*.4)); });
  after(tS*.5,()=>paintScorch(P.x,P.z,Rv*(tier>=6?.9:.55),.85));
  for(let k=0;k<Math.min(14,2+tier*2);k++){ const a=Math.random()*6.283, rr=Math.sqrt(Math.random())*R*.45; if(tier>=3) smoulder.push({x:P.x+Math.cos(a)*rr,y:terrainY(P.x+Math.cos(a)*rr,P.z+Math.sin(a)*rr)+1,z:P.z+Math.sin(a)*rr,r:Math.max(2,R*.05),t:18+tier*5}); }
  if(T.m) mushroom(P,Rv,T.m);
  logMsg(`💥 ${T.n} 폭발 (반경 ${T.unsu?'5 km 이상':fmtR(R)}) · 건물 ${res.nb}동 · 시설 ${res.ns}곳 영향`);
}
function mushroom(P,R,m){
  const grp=new THREE.Group(); grp.position.set(P.x,P.y,P.z); scene.add(grp);
  const H=R*(m===3?.95:1), capR=R*.34, stemR=capR*.2, sp=[];
  const mk=(n,cap)=>{ for(let i=0;i<n;i++){ const s=new THREE.Sprite(new THREE.SpriteMaterial({map:ctex,color:0xff9040,transparent:true,opacity:.9,depthWrite:false,fog:false})); grp.add(s); sp.push({s,cap,a:Math.random()*6.283,b:Math.random()*6.283,rr:.5+Math.random()*.5,k:Math.random(),sz:cap?capR*rnd(.45,.8):stemR*rnd(1.2,2.2)}); } };
  mk(Math.round(44*FXS),false); mk(Math.round(90*FXS),true);
  const c0=new THREE.Color(0xffa040), c1=new THREE.Color(0x6b5d52), c2=new THREE.Color(0xd9d2c8), cc=new THREE.Color();
  fxList.push({t:0,update(dt){
    const t=this.t+=dt, h=H*(1-Math.exp(-t/7)), g=Math.min(1,t/9);
    cc.copy(c0).lerp(c1,Math.min(1,t/5)).lerp(c2,Math.min(1,Math.max(0,(t-8)/20)));
    const op=t>26?Math.max(0,1-(t-26)/16):1;
    for(const q of sp){
      q.s.material.color.copy(cc); q.s.material.opacity=.9*op;
      if(q.cap){ const rr=capR*(.25+.75*g)*q.rr; q.s.position.set(Math.cos(q.a)*rr*(.65+.35*Math.cos(q.b)),h+capR*.4*Math.sin(q.b)*(.4+g*.6)+capR*.2,Math.sin(q.a)*rr*(.65+.35*Math.cos(q.b))); q.s.scale.set(q.sz*(.7+g),q.sz*(.7+g)*.75,1); }
      else { q.s.position.set(Math.cos(q.a)*stemR*(.5+q.rr*.8)*(1+q.k*.4),h*q.k*.92,Math.sin(q.a)*stemR*(.5+q.rr*.8)*(1+q.k*.4)); q.s.scale.set(q.sz,q.sz,1); }
    }
    return t>42;
  },cleanup(){ scene.remove(grp); sp.forEach(q=>q.s.material.dispose()); }});
}

// ===== remotely dropped bombs (from the drone or from the sky above a clicked point) =====
const bombs=[], ZAX=new THREE.Vector3(0,0,1);
function makeBombMesh(tier){
  const T=TIERS[tier], g=new THREE.Group(), s=T.s||.55+tier*.22, col=new THREE.Color(T.c);
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.34*s,.9*s,6,14),stdM(tier>=6?0x3a4046:0x2b3036,{metalness:.6,roughness:.35})); body.rotation.x=Math.PI/2; body.castShadow=true; g.add(body);
  const band=new THREE.Mesh(new THREE.CylinderGeometry(.36*s,.36*s,.14*s,14),new THREE.MeshBasicMaterial({color:col})); band.rotation.x=Math.PI/2; band.position.z=.2*s; g.add(band);
  for(let i=0;i<4;i++){ const f=new THREE.Mesh(new THREE.BoxGeometry(.04*s,.5*s,.4*s),stdM(0x555b61)); f.position.z=-.72*s; f.rotation.z=i*Math.PI/2; const h=new THREE.Group(); h.add(f); f.position.y=.3*s; h.rotation.z=i*Math.PI/2; f.rotation.z=0; g.add(h); }
  return g;
}
function dropBomb(P,v,tier,opts={}){
  const m=makeBombMesh(tier); m.position.copy(P); scene.add(m);
  const b={m,v:v.clone(),tier,t:0,mark:opts.mark||null,fuse:opts.fuse||0}; bombs.push(b); SFX.release(P);
  if(opts.cam&&autoCam()&&$('bombcam').checked&&(!ctl.manual||tier>=4)) setCam('bomb');
  return b;
}
function dropFromDrone(){
  if(droneDead){ return; } if(grounded){ SFX.deny(); logMsg('이륙한 뒤에 투하할 수 있습니다 (R로 상승)'); return; }
  if(payMode==='bomb'&&selTier===UNSU&&!unsuOK){ askUnsu(dropFromDrone); return; }
  if(payFull()){ SFX.deny(); return; } const T=TIERS[selTier]; const P=drone.position.clone(); P.y-=2;
  const N=payN(), sec=payS(), V0=new THREE.Vector3(vel.x,Math.min(vel.y,0)-1,vel.z), spr=payMode==='bomb'?Math.max(2,Math.min(T.R*.25,80)):1.2;
  for(let i=0;i<N;i++){
    const go=()=>{ const Q=droneDead?P.clone():drone.position.clone(); if(!droneDead) Q.y-=2; const a=i*2.4, r=i?spr*Math.sqrt(i):0; Q.x+=Math.cos(a)*r; Q.z+=Math.sin(a)*r; spawnPayload(Q,V0,i===0,sec); };
    if(i) after(i*.1,go); else go();
  }
  logMsg(payMode==='bomb'?`💣 ${T.n} ×${N} 원격 투하${sec?` · ⏱ ${sec}초 타이머`:''} (${T.kg})`:`📦 ${$('itemtype').value||'물품'} ×${N} 투하${sec?` · ⏱ ${sec}초 후 작동`:''}`);
}
// ===== 물품/폭탄 투하: 개수 · 타이머 =====
let payMode='bomb'; const itemsFlying=[], landedItems=[];
const payN=()=>Math.max(1,Math.min(50,Math.floor(+$('dropN').value)||1));
const payS=()=>Math.max(0,Math.min(60,+$('dropSec').value||0));
const payFull=()=>payMode==='bomb'?bombs.length>=60:itemsFlying.length>=80;
function spawnPayload(P,v,first,sec,mark){
  if(payMode==='bomb') dropBomb(P,v,selTier,{cam:first,fuse:sec,mark});
  else dropItem(P,v,$('itemtype').value||'택배박스',sec,{mark});
}
function landFused(P,tier,sec){   // 타이머가 있는 폭탄: 땅에 박혀 카운트다운 후 작동
  const T=TIERS[tier], text=T.e+' 폭탄', m=makeItemMesh(text); m.scale.setScalar(S); m.position.set(P.x,P.y+.45*S,P.z); scene.add(m);
  triggerEffect({item:text,tier,pkg:m,sec,quiet:true});
}
function dropItem(P,v,text,sec,opts={}){
  const m=makeItemMesh(text); m.scale.setScalar(S); m.position.copy(P); scene.add(m);
  itemsFlying.push({m,v:v.clone(),text,sec,t:0,mark:opts.mark||null,spin:new THREE.Vector3(rnd(-2,2),rnd(-2,2),rnd(-2,2))}); SFX.release(P);
}
function updateItems(dt){
  for(let i=itemsFlying.length-1;i>=0;i--){
    const b=itemsFlying[i], m=b.m; b.t+=dt; b.v.y-=24*dt; b.v.multiplyScalar(1-.1*dt); m.position.addScaledVector(b.v,dt);
    m.rotation.x+=b.spin.x*dt; m.rotation.z+=b.spin.z*dt;
    if(b.mark) b.mark.g.children[0].material.opacity=.4+.5*Math.abs(Math.sin(b.t*8));
    const gy=surfaceAt(m.position.x,m.position.z);
    if(m.position.y<=gy+.45*S||b.t>40){
      itemsFlying.splice(i,1); if(b.mark){ scene.remove(b.mark.g); map.removeLayer(b.mark.lm); }
      landItem(b,gy);
    }
  }
}
function landItem(b,gy){
  const m=b.m, P=m.position;
  if(isWater(P.x,P.z)){ splash(P); scene.remove(m); logMsg(`💧 ${b.text} 이(가) 물에 빠졌습니다`); return; }
  m.rotation.set(0,m.rotation.y,0); m.position.y=gy+.45*S; SFX.thud(m.position,.3);
  const sp=resolveItem(b.text), d={item:b.text,tier:sp.tier||selTier,pkg:m,sec:b.sec,quiet:true};
  landedItems.push(m); while(landedItems.length>100){ const o=landedItems.shift(); scene.remove(o); }
  if(sp.kind==='bomb'||!(b.sec>0)){ triggerEffect(d); return; }
  const lab=makeTimerSprite(); lab.position.set(P.x,P.y+6,P.z); scene.add(lab);
  fxList.push({t:0,update(dt){ this.t+=dt; const left=Math.max(0,b.sec-this.t); setTimerSprite(lab,left>=10?left.toFixed(0):left.toFixed(1),left<3?'#ff1744':'#4fc3f7'); if(left<=0){ scene.remove(lab); triggerEffect(d); return true; } return false; },cleanup(){ scene.remove(lab); }});
}
function setPayMode(m){
  payMode=m; document.body.classList.toggle('pay-item',m==='item'); $('pay-bomb').classList.toggle('on',m==='bomb'); $('pay-item').classList.toggle('on',m==='item');
  $('dropl').textContent=m==='item'?'📦 투하':'💣 투하'; $('strl').textContent=m==='item'?'🎯 지점 투하':'🎯 폭격지정'; $('padDropI').textContent=m==='item'?'📦':'💣';
  setTier(selTier);
}
// 꾹 누르면 연속 투하 (쿨타임 없음 — 간격만 폭탄 등급에 맞춰 조절)
let fireT=0, unsuOK=false, askGo=null, unsuNameT=0;
function askUnsu(go){ if(askGo) return; askGo=go; $('confirm').style.display='flex'; }
function answerUnsu(yes){
  const go=askGo; askGo=null; $('confirm').style.display='none'; if(!go) return;
  if(!yes){ logMsg('🌈 운수 폭탄: 취소했습니다'); return; }
  TIERS[UNSU].n='우은수 폭탄'; unsuNameT=14; buildTiers(); setTier(selTier);   // 잠시 이름이 바뀜
  unsuOK=true; try{ go(); } finally{ unsuOK=false; }
}
$('conf-y').onclick=()=>answerUnsu(true); $('conf-n').onclick=()=>answerUnsu(false);
function autoFire(dt){
  fireT-=dt; if(fireT>0||appMode!=='drone'||droneDead||homeOpen()||askGo||(payMode==='bomb'&&selTier===UNSU)) return;
  if(keys.Space||DGI.drop){ dropFromDrone(); fireT=payMode==='item'?Math.max(.25,payN()*.1+.2):Math.max(.1,TIERS[selTier].cd*.6); }
}
function strikeAt(x,z){
  if(payMode==='bomb'&&selTier===UNSU&&!unsuOK){ askUnsu(()=>strikeAt(x,z)); return; }
  if(payFull()){ SFX.deny(); return; } const T=TIERS[selTier]; SFX.lock(); const gy=surfaceAt(x,z), eq=T.eq||selTier, H=eq>=7?700:eq>=5?420:260;
  const g=new THREE.Group(); g.position.set(x,gy,z);
  const rg=new THREE.Mesh(new THREE.RingGeometry(Math.max(2,T.R*.12),Math.max(3,T.R*.12)+1.2,40),new THREE.MeshBasicMaterial({color:0xff1744,side:THREE.DoubleSide,transparent:true,opacity:.9,depthWrite:false})); rg.rotation.x=-Math.PI/2; rg.position.y=.6; g.add(rg);
  const bm=makeBeam(0xff1744,Math.min(H,200),.5); g.add(bm); scene.add(g);
  const lm=L.marker(w2ll(x,z),{icon:lIcon('🎯','#d32f2f')}).addTo(map);
  const N=payN(), sec=payS(), spr=payMode==='bomb'?Math.max(4,Math.min(T.R*.35,200)):3, HH=payMode==='bomb'?H:140;
  for(let i=0;i<N;i++){
    const a=i*2.4, r=i?spr*Math.sqrt(i):0, X=x+Math.cos(a)*r, Z=z+Math.sin(a)*r;
    const go=()=>spawnPayload(new THREE.Vector3(X,surfaceAt(X,Z)+HH,Z),new THREE.Vector3(0,-30,0),i===0,sec,i===0?{g,lm}:null);
    if(i) after(i*.12,go); else go();
  }
  logMsg(payMode==='bomb'?`🎯 ${T.n} ×${N} 지점 투하 요청${sec?` · ⏱ ${sec}초 타이머`:''}`:`🎯 ${$('itemtype').value||'물품'} ×${N} 지점 투하${sec?` · ⏱ ${sec}초 후 작동`:''}`);
}
function updateBombs(dt){
  for(let i=bombs.length-1;i>=0;i--){
    const b=bombs[i]; b.t+=dt; b.v.y-=24*dt; b.v.multiplyScalar(1-.04*dt); const m=b.m; m.position.addScaledVector(b.v,dt);
    if(b.v.lengthSq()>.01) m.quaternion.setFromUnitVectors(ZAX,b.v.clone().normalize());
    smoke.spawn(m.position.x,m.position.y,m.position.z,rnd(-.3,.3),rnd(-.3,.3),rnd(-.3,.3),COL(0xdddddd),1.2,0);
    const BT=TIERS[b.tier];
    if(BT.fc) sparks.spawn(m.position.x,m.position.y,m.position.z,rnd(-2,2),rnd(-2,2),rnd(-2,2),COL(BT.fc),.5,0);
    else if(b.tier>=6) sparks.spawn(m.position.x,m.position.y,m.position.z,rnd(-2,2),rnd(-2,2),rnd(-2,2),COL(b.tier>=8?0x80c0ff:0xc080ff),.5,0);
    if(b.mark) b.mark.g.children[0].material.opacity=.4+.5*Math.abs(Math.sin(b.t*8));
    const gy=surfaceAt(m.position.x,m.position.z);
    if(m.position.y<=gy+.3||b.t>40){
      scene.remove(m); bombs.splice(i,1); if(b.mark){ scene.remove(b.mark.g); map.removeLayer(b.mark.lm); }
      const IP=new THREE.Vector3(m.position.x,Math.max(m.position.y,gy),m.position.z);
      if(b.fuse>0) landFused(IP,b.tier,b.fuse); else impactBomb(IP,b.tier);
    }
  }
}
// ---- 물과 반응하는 폭탄 (나트륨·포타슘·세슘) / 물 폭탄
const dormant=[];
function nearWater(x,z,r){ for(let d=3;d<=r;d+=3) for(let k=0;k<16;k++){ const a=k/16*6.2832, wx=x+Math.cos(a)*d, wz=z+Math.sin(a)*d; if(isWater(wx,wz)) return {x:wx,z:wz}; } return null; }
function impactBomb(P,tier){
  const T=TIERS[tier];
  if(T.wb){ waterBurst(P,T); return; }
  if(T.all){   // 만능: 물이 없어도 폭발하고, 맵 어디에 있든 대기 중인 금속 폭탄을 전부 점화
    detonate(P,tier);
    for(const d of dormant.slice()) after(1+Math.hypot(d.P.x-P.x,d.P.z-P.z)/900,()=>{ if(dormant.includes(d)){ removeDormant(d); detonate(d.P,d.tier,{water:true}); } });
    return;
  }
  if(!T.w){ detonate(P,tier); return; }
  if(isWater(P.x,P.z)){ detonate(P,tier,{water:true}); return; }                       // 물 위에 떨어짐 → 즉시 폭발
  const w=nearWater(P.x,P.z,15);
  if(w){ SFX.splash(P); logMsg(`${T.e} ${T.n}이(가) 물가로 굴러 들어갑니다…`); after(.9,()=>detonate(new THREE.Vector3(w.x,Math.max(terrainY(w.x,w.z),P.y-1),w.z),tier,{water:true})); return; }
  makeDormant(P,tier);                                                                    // 마른 땅 → 불활성 대기
}
function makeDormant(P,tier){
  const T=TIERS[tier]; if(dormant.length>=24) removeDormant(dormant[0]);
  const g=new THREE.Group(); g.position.set(P.x,P.y,P.z);
  const mat=new THREE.MeshStandardMaterial({color:T.c,emissive:new THREE.Color(T.fc),emissiveIntensity:.55,metalness:.7,roughness:.35});
  for(let i=0;i<9;i++){ const o=new THREE.Mesh(new THREE.IcosahedronGeometry(rnd(.5,1.1),0),mat); o.position.set(rnd(-2.2,2.2),rnd(.2,.9),rnd(-2.2,2.2)); o.rotation.set(rnd(0,6),rnd(0,6),rnd(0,6)); o.castShadow=true; g.add(o); }
  scene.add(g);
  const lm=L.marker(w2ll(P.x,P.z),{icon:lIcon(T.e,'#ff8f00')}).addTo(map);
  dormant.push({P:P.clone(),tier,g,lm,t:0}); SFX.thud(P,.25); burst(sparks,P,40,8,[COL(T.fc),COL(0xffffff)],.8,14,.5);
  logMsg(`${T.e} ${T.n} 불발(마른 땅) — 물 폭탄 💧 이나 물에 닿으면 폭발합니다`);
}
function removeDormant(d){ const i=dormant.indexOf(d); if(i<0) return; dormant.splice(i,1); scene.remove(d.g); map.removeLayer(d.lm); }
function waterBurst(P,T){
  splash(P); burst(steam,new THREE.Vector3(P.x,P.y+1,P.z),90,9,[COL(0xcfe8ff),COL(0xffffff)],2,14,1.5,T.R*.15);
  const ring=new THREE.Mesh(new THREE.RingGeometry(.9,1,48),new THREE.MeshBasicMaterial({color:0x7fd4ff,transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false}));
  ring.rotation.x=-Math.PI/2; ring.position.set(P.x,P.y+.4,P.z); scene.add(ring);
  fxList.push({t:0,update(dt){ const t=this.t+=dt, k=Math.min(1,t/1.2); ring.scale.setScalar(Math.max(.1,T.R*k)); ring.material.opacity=.8*(1-k); return k>=1; },cleanup(){ scene.remove(ring); }});
  let hit=0;
  for(const d of dormant.slice()){ const e=Math.hypot(d.P.x-P.x,d.P.z-P.z); if(e<T.R){ hit++; after(.3+e/60,()=>{ if(dormant.includes(d)){ removeDormant(d); detonate(d.P,d.tier,{water:true}); } }); } }
  logMsg(hit?`💧 물 폭탄 — 반경 ${T.R}m 안의 금속 폭탄 ${hit}개 점화!`:'💧 물 폭탄 — 반응할 금속이 없습니다');
}
function updateDormant(dt){
  for(let i=dormant.length-1;i>=0;i--){
    const d=dormant[i], T=TIERS[d.tier]; d.t+=dt;
    if(Math.random()<.5) sparks.spawn(d.P.x+rnd(-2,2),d.P.y+1,d.P.z+rnd(-2,2),rnd(-1,1),rnd(1,3),rnd(-1,1),COL(T.fc),.5,-2);
    if(Math.random()<.12) smoke.spawn(d.P.x+rnd(-1.5,1.5),d.P.y+1,d.P.z+rnd(-1.5,1.5),rnd(-.4,.4),rnd(1,2.5),rnd(-.4,.4),COL(0xbbbbbb),2.5,-.2);
    if(d.t>300){ removeDormant(d); logMsg(`${T.e} ${T.n} 자연 산화되어 무해해졌습니다`); }
  }
}

// ===== vehicles: damage / death / respawn =====
let droneDead=false, droneHp=100, respT=0, wetT=0, shorting=false;
function hitDrone(dmg,why){
  if(droneDead||dmg<=0) return; droneHp-=dmg;
  if(droneHp<=0){ killDrone(why); return; }
  if(dmg>5){ toast(`⚠ 기체 손상 — 잔여 ${Math.round(droneHp)}% (${why})`,2.2); puff(drone.position,.4); }
}
function killDrone(why){
  if(droneDead) return; droneDead=true; droneHp=0; respT=4; shorting=false;
  const P=drone.position.clone(); puff(P,1.4); spawnChunks(P,26,2.5,11,.25,.7,2); spawnChunks(P,10,2,9,.3,.6,3);
  if(isWater(P.x,P.z)) splash(P);
  drone.visible=false; halo.visible=false; dockPackage(false); ropeLoc=0; updateRope();
  mission.active=false; mission.step=null; mission.q=[]; hubAnim.open=0; hubAnim.run=false; hubAnim.items.forEach(it=>depot.g&&depot.g.remove(it.m)); hubAnim.items.length=0;
  for(const d of deliveries){ if(d.status==='loading') d.status='queued'; else if(d.status==='delivering'||mission.carried.includes(d)) d.status='failed'; }
  mission.carried=[]; ctl.manual=false; ctl.hold=false; $('manual').classList.remove('on'); $('hold').classList.remove('on');
  renderLists(); setStatus('기체 손실');
  toast(`💀 기체 손실: ${why} — 4초 후 허브에서 재투입 (Enter: 즉시)`,4); logMsg(`💀 드론 파괴: ${why}`);
}
function respawnDrone(){
  droneDead=false; droneHp=100; wetT=0; shorting=false; respT=0; drone.visible=true; halo.visible=true;
  if(!depot.dead&&isWater(depot.x,depot.z)) maybeRelocateHub();
  let hx=depot.x,hz=depot.z; if(depot.dead){ [hx,hz]=findHubSpot(); }
  pos.set(hx,surfaceAt(hx,hz)+REST_Y,hz); vel.set(0,0,0); grounded=true; battery=100; ropeLoc=0; dockPackage(false); rotorPower=0;
  drone.rotation.set(0,0,0); body.rotation.set(0,0,0); rotors.forEach(r=>r.out=false); trCount=0; trGeo.setDrawRange(0,0);
  setStatus('대기'); toast('🚁 새 기체 투입 완료',1.6); if(camMode==='free') controls.target.copy(drone.position);
}
// drone critical parts (fuselage electronics, battery, motors) vs water
function waterContact(dt){
  if(droneDead||!$('deathOn').checked) return;
  if(!isWater(pos.x,pos.z)){ wetT=Math.max(0,wetT-dt*2); shorting=false; return; }
  const wy=terrainY(pos.x,pos.z), h=pos.y-wy-REST_Y;       // height of the landing-gear bottom above the water surface
  if(h<3&&rotorPower>.3&&Math.random()<.5) burst(steam,new THREE.Vector3(pos.x+rnd(-3,3),wy+.3,pos.z+rnd(-3,3)),3,4,[COL(0xcfe8ff)],1,6,.5);
  if(h<0.7){ // water reaches the fuselage / battery / ESC line
    wetT+=dt; if(!shorting){ shorting=true; toast('⚡ 침수 합선! 전자부품이 물에 닿았습니다',2.5); logMsg('⚡ 수면 접촉: 배터리·제어부 합선'); }
    const p=drone.position, q=new THREE.Vector3(p.x+rnd(-1.5,1.5),p.y+rnd(-1,1),p.z+rnd(-1.5,1.5));
    burst(sparks,q,10,8,[COL(0xbfe9ff),COL(0xffffff)],.5,14,.6); if(Math.random()<.6){ arcFx(q,new THREE.Vector3(p.x+rnd(-2,2),p.y+rnd(-1,1),p.z+rnd(-2,2))); zap(q); SFX.sizzle(q); }
    if(wetT>1.4||h<-.5){ splash(drone.position); killDrone('침수·합선 (수면 접촉)'); }
  } else if(h<1.2&&!shorting&&Math.random()<.02) logMsg('⚠ 수면에 너무 가깝습니다 — 고도를 높이세요');
}

// ===== car (road driving) =====
const keys={};
let appMode='drone';
const car={x:0,z:0,y:0,h:0,v:0,steer:0,hp:100,dead:false,placed:false,wetT:0,road:null,wheel:0,pitch:0,roll:0,respT:0,brake:false};
const carObj=new THREE.Group(); carObj.visible=false; scene.add(carObj);
const carWheels=[];
{
  const paint=stdM(0xd32f2f,{metalness:.5,roughness:.3}), glass=stdM(0x1c2b36,{metalness:.8,roughness:.1}), blk=stdM(0x15171a,{roughness:.7});
  const add=(geo,m,x,y,z)=>{ const o=new THREE.Mesh(geo,m); o.position.set(x,y,z); o.castShadow=true; carObj.add(o); return o; };
  add(new THREE.BoxGeometry(1.9,.62,4.3),paint,0,.72,0);
  add(new THREE.BoxGeometry(1.7,.5,1.4),paint,0,.95,1.35).rotation.x=.08;
  add(new THREE.BoxGeometry(1.62,.62,2.2),glass,0,1.28,-.25);
  add(new THREE.BoxGeometry(1.5,.06,1.9),paint,0,1.62,-.25);
  add(new THREE.BoxGeometry(2,.2,.25),blk,0,.5,2.15); add(new THREE.BoxGeometry(2,.2,.25),blk,0,.5,-2.15);
  const hl=new THREE.MeshBasicMaterial({color:0xfff4c2}), tl=new THREE.MeshBasicMaterial({color:0x660000});
  carObj.userData.tl=tl;
  for(const sx of [-.65,.65]){ add(new THREE.BoxGeometry(.4,.16,.08),hl,sx,.8,2.16); add(new THREE.BoxGeometry(.4,.16,.08),tl,sx,.82,-2.16); }
  for(const [sx,sz] of [[-1,1.35],[1,1.35],[-1,-1.35],[1,-1.35]]){
    const w=new THREE.Group(); w.position.set(sx*.98,.4,sz); const tire=new THREE.Mesh(new THREE.CylinderGeometry(.4,.4,.3,20),blk); tire.rotation.z=Math.PI/2; tire.castShadow=true;
    const rim=new THREE.Mesh(new THREE.CylinderGeometry(.24,.24,.32,10),stdM(0xbfc5ca,{metalness:.8,roughness:.3})); rim.rotation.z=Math.PI/2; w.add(tire,rim); carObj.add(w); carWheels.push({g:w,tire,front:sz>0});
  }
}
const roadNameOf=r=>r?(r.s.name||({motorway:'고속도로',trunk:'간선도로',primary:'주간선도로',secondary:'보조간선',tertiary:'집산도로',residential:'이면도로',service:'진입로',unclassified:'일반도로'})[r.s.hw.replace('_link','')]||'도로'):'도로 이탈';
function spawnCar(near){
  const sx=near?near.x:depot.x, sz=near?near.z:depot.z;
  const r=nearestRoadPoint(sx,sz,900);
  if(r){ car.x=r.x; car.z=r.z; car.h=r.h; }
  else { let x=depot.x+30,z=depot.z; for(let k=0;k<16;k++){ if(!buildingAt(x,z)&&!isWater(x,z)) break; x=depot.x+30*Math.cos(k),z=depot.z+30*Math.sin(k); } car.x=x; car.z=z; car.h=0; }
  car.v=0; car.steer=0; car.hp=100; car.dead=false; car.placed=true; car.wetT=0; car.respT=0;
  carObj.visible=true; carObj.position.set(car.x,terrainY(car.x,car.z),car.z); carObj.rotation.set(0,car.h,0);
}
function hitCar(dmg,why){
  if(car.dead||dmg<=0) return; car.hp-=dmg;
  if(car.hp<=0){ killCar(why); return; }
  if(dmg>5) toast(`⚠ 차체 손상 — 잔여 ${Math.round(car.hp)}% (${why})`,2);
}
function killCar(why){
  if(car.dead) return; car.dead=true; car.hp=0; car.respT=3.5; const P=new THREE.Vector3(car.x,car.y+1,car.z);
  puff(P,1.5); spawnChunks(P,22,2.5,10,.3,.9,3); spawnChunks(P,10,2,9,.3,.7,1); if(isWater(car.x,car.z)) splash(P);
  carObj.visible=false; toast(`💀 차량 파손: ${why} — 3.5초 후 가까운 도로에서 재시동 (Enter: 즉시)`,4); logMsg(`💀 자동차 파괴: ${why}`);
}
function respawnCar(){ spawnCar({x:car.x,z:car.z}); toast('🚗 차량 재시동',1.5); }
function carStep(dt){
  if(car.dead||!car.placed) return;
  const up=keys.KeyW||keys.ArrowUp||DGI.y>.2, dn=keys.KeyS||keys.ArrowDown||DGI.y<-.2, lf=keys.KeyA||keys.ArrowLeft, rt=keys.KeyD||keys.ArrowRight, hb=keys.Space||DGI.brake, bo=keys.ShiftLeft||keys.ShiftRight||DGI.boost;
  const steerIn=Math.max(-1,Math.min(1,((lf?1:0)-(rt?1:0))-DGI.x));
  const rd=roadAt(car.x,car.z); car.road=rd;
  const cm=+$('carspd').value/100, vmax=(bo?78:50)*cm;   // 도로·비포장·어디서나 같은 속도 (설정 탭에서 배율 조절)
  let acc=0; if(up) acc=car.v<-.5?22:17*Math.max(1,cm*.9); if(dn) acc=car.v>.5?-26:-8;
  car.v+=acc*dt;
  car.v-=Math.sign(car.v)*Math.min(Math.abs(car.v),(1.2+car.v*car.v*.0008)*dt);
  if(hb) car.v-=Math.sign(car.v)*Math.min(Math.abs(car.v),24*dt);
  if(car.v>vmax) car.v-=(car.v-vmax)*Math.min(1,dt*2); car.v=Math.max(-6,car.v);
  car.brake=!!(dn&&car.v>.5)||!!hb;
  const tgt=steerIn*Math.min(car.v<0?.3:.55,Math.atan(60/(car.v*car.v+4))); car.steer+=(tgt-car.steer)*Math.min(1,dt*((lf||rt)?3.2:5.5));   // 속도가 빠를수록 핸들 각도 제한(횡가속도 한계)
  car.h+=car.v/2.8*Math.tan(car.steer)*dt;
  const sn=Math.sin(car.h), cs=Math.cos(car.h), nx=car.x+sn*car.v*dt, nz=car.z+cs*car.v*dt;
  let hit=null;
  for(const [lx,lz] of [[0,2.2],[0,-2.2],[.95,1.6],[-.95,1.6],[.95,-1.6],[-.95,-1.6]]){
    const wx=nx+sn*lz+cs*lx, wz=nz+cs*lz-sn*lx, b=buildingAt(wx,wz);
    if(b&&b.curTop>terrainY(wx,wz)+1.2){ hit=b; break; }
  }
  if(hit){
    const imp=Math.abs(car.v); car.v*=-.25;
    if(imp>2.5){ hitCar(imp*2.2,'건물 충돌'); shake=Math.max(shake,Math.min(2,imp*.1)); burst(sparks,new THREE.Vector3(car.x+sn*2.2,car.y+1,car.z+cs*2.2),Math.min(40,imp*3),6,[COL(0xffe082),COL(0xffffff)],.5,14,.4); SFX.thud({x:car.x,y:car.y+1,z:car.z},Math.min(.8,.2+imp*.025)); noise(.25,2500,300,Math.min(.5,imp*.03),'lowpass',{x:car.x,y:car.y+1,z:car.z}); }
  } else { car.x=nx; car.z=nz; }
  car.x=THREE.MathUtils.clamp(car.x,-LIMIT,LIMIT); car.z=THREE.MathUtils.clamp(car.z,-LIMIT,LIMIT);
  // water: engine floods and the car is lost
  if(isWater(car.x,car.z)){
    car.wetT+=dt; car.v*=Math.max(0,1-dt*1.5);
    if(Math.random()<.5) burst(steam,new THREE.Vector3(car.x+rnd(-1.5,1.5),terrainY(car.x,car.z)+.3,car.z+rnd(-1.5,1.5)),3,4,[COL(0xcfe8ff)],1,6,.5);
    if(car.wetT===dt) toast('🌊 차량이 물에 진입했습니다!',2);
    if($('deathOn').checked&&car.wetT>1.8) killCar('침수 (엔진·전장 합선)');
  } else car.wetT=Math.max(0,car.wetT-dt);
  // terrain following (4 wheel samples)
  const yF=terrainY(car.x+sn*1.8,car.z+cs*1.8), yR=terrainY(car.x-sn*1.8,car.z-cs*1.8), yL=terrainY(car.x-cs*.9,car.z+sn*.9), yRt=terrainY(car.x+cs*.9,car.z-sn*.9);
  car.y=(yF+yR)/2; car.pitch=Math.atan2(yR-yF,3.6); car.roll=Math.atan2(yL-yRt,1.8);
  car.wheel+=car.v*dt/.4;
  if(car.hp<60&&Math.random()<.4) smoke.spawn(car.x+sn*1.6,car.y+1.1,car.z+cs*1.6,rnd(-.5,.5),rnd(1.5,3),rnd(-.5,.5),COL(car.hp<30?0x111111:0x666666),2.4,-.4);
  if(car.hp<30){ car.hp-=2*dt; if(Math.random()<.5) sparks.spawn(car.x+sn*1.6,car.y+1,car.z+cs*1.6,rnd(-1,1),rnd(3,6),rnd(-1,1),COL(0xff7a18),.6,-3); if(car.hp<=0) killCar('차량 화재'); }
}
function carVisuals(dt){
  if(!carObj.visible) return;
  carObj.position.set(car.x,car.y,car.z); carObj.rotation.set(car.pitch*.9,car.h,car.roll*.9,'YXZ');
  for(const w of carWheels){ w.tire.rotation.x+=0; w.g.children.forEach(c=>c.rotation.x=0); w.g.rotation.x=car.wheel; if(w.front){ w.g.rotation.order='YXZ'; w.g.rotation.y=car.steer*.8; } }
  carObj.userData.tl.color.setHex(car.brake?0xff2020:0x660000);
}
// ===== app mode (drone <-> car) =====
function setAppMode(m){
  appMode=m; document.body.classList.toggle('carmode',m==='car'); $('modetxt').textContent=m==='car'?'🚗 자동차':'🚁 드론';
  if(m==='car'){
    if(!car.placed||car.dead) spawnCar({x:pos.x,z:pos.z});
    carObj.visible=!car.dead;
    if(ctl.manual){ ctl.manual=false; $('manual').classList.remove('on'); if(!grounded){ ctl.hold=true; ctl.hx=pos.x;ctl.hy=pos.y;ctl.hz=pos.z; $('hold').classList.add('on'); } }
    setCam('follow');
  } else { if(!grounded&&!droneDead){ ctl.hold=false; $('hold').classList.remove('on'); } if(camMode!=='free') setCam('follow'); }
  updateHint();
}

function triggerEffect(d){
  const sp=resolveItem(d.item),m=d.pkg; if(!m)return;
  const P=m.position.clone(),gy=P.y-.45*S;
  const camfx=()=>{if(d.quiet)return;fxPos.copy(P);fxDist=34;fxLook=4;if(autoCam())setCam('fx');};
  const confetti=[COL(0xff4081),COL(0xffeb3b),COL(0x40c4ff),COL(0x76ff03),COL(0xff9100)];
  const sparkle=(c)=>burst(sparks,new THREE.Vector3(P.x,P.y+2,P.z),70,10,[COL(c),COL(0xffffff)],1.4,6,.5);
  switch(sp.kind){
    case 'bomb': {
      camfx(); const T=d.sec!=null?d.sec:sp.sec; logMsg(`💣 ${TIERS[d.tier||sp.tier||3].n} 설치: ${T}초 후 폭발 (반경 ${fmtR(TIERS[d.tier||sp.tier||3].R)})`);
      const lab=makeTimerSprite();lab.position.set(P.x,P.y+6,P.z);scene.add(lab); SFX.arm(P);
      fxList.push({cam:true,t:0,update(dt){
        this.t+=dt;const left=Math.max(0,T-this.t);
        this.bp=(this.bp==null?1.4:this.bp)-dt; if(this.bp<=0&&left>.05){ this.bp=Math.max(.09,Math.min(1,left/9)); SFX.beep(P,left<3); }
        setTimerSprite(lab,left>=10?left.toFixed(0):left.toFixed(1),left<3?'#ff1744':'#ffeb3b');
        m.scale.setScalar(S*(1+.05*Math.sin(this.t*(8+(T-left)*2))));
        sparks.spawn(P.x+.1,P.y+2.2,P.z,rnd(-2,2),rnd(2,6),rnd(-2,2),COL(0xffb300),.5,8);
        if(left<=0){scene.remove(lab);scene.remove(m);impactBomb(new THREE.Vector3(P.x,P.y+.5,P.z),d.tier||sp.tier||3);return true;}
        return false;},
        cleanup(){scene.remove(lab);}});
      break; }
    case 'demolish': {
      camfx();
      { const bs=structs.find(q=>q.kind==='built'&&Math.hypot(q.x-P.x,q.z-P.z)<q.r+30), nb0=nearestBuilding(P.x,P.z,b=>!b.fallen&&b.chunk!=null);
        if(bs&&(!nb0||nb0.d>40)){ logMsg('🔨 건설된 건물 철거 시작'); SFX.clank(P); const o=bs.objs[0], y0=o.position.y;
          fxList.push({cam:true,t:0,update(dt){ this.t+=dt; if(bs.dead) return true; if(every('demo',750)){ SFX.clank(P); SFX.collapse(P,.6); } const f=1-.94*Math.min(1,this.t/6); o.scale.y=Math.max(.06,f); if(Math.random()<.5) smoke.spawn(bs.x+rnd(-bs.r,bs.r),bs.y+rnd(0,25)*f,bs.z+rnd(-bs.r,bs.r),rnd(-3,3),rnd(1,4),rnd(-3,3),COL(0xb8aa96),3,-.2); shake=Math.max(shake,.5); if(this.t>6.5){ bs.objs.forEach(q=>{ if(q&&q.parent) q.parent.remove(q); }); const i=structs.indexOf(bs); if(i>=0) structs.splice(i,1); bs.dead=true; rubble(bs.x,bs.y,bs.z,bs.r,14); logMsg('🏚 철거 완료'); return true; } return false; }}); break; } }
      const pv=m.getObjectByName('pv'),head=m.getObjectByName('head');
      const nb=nearestBuilding(P.x,P.z,b=>!b.fallen&&b.chunk!=null),tgt=(nb&&nb.d<50)?nb.b:null;
      const dust=[COL(0xb8aa96),COL(0x9e9486)],hv=new THREE.Vector3();
      logMsg(tgt?`🔨 철거 작업 시작${tgt.name?': '+tgt.name:''}`:'🔨 철거 도구 작동 (근처에 철거할 건물 없음)');
      if(tgt)tgt.fallen=true;
      const END=tgt?8.5:5;
      fxList.push({cam:true,t:0,lastC:-1,dd:0,update(dt){
        this.t+=dt;const t=this.t,per=.9;
        if(t<.6)pv.rotation.z=-1.5;
        else{
          const c=Math.floor((t-.6)/per),u=((t-.6)%per)/per;
          const ez=x=>x*x*(3-2*x);
          pv.rotation.z=u<.6?-1.5+2.4*ez(u/.6):.9-2.4*Math.min(1,(u-.6)/.12);
          if(u>=.72&&this.lastC!==c){
            this.lastC=c;head.getWorldPosition(hv);SFX.clank(hv);
            burst(smoke,hv,14,5,dust,2.4,-.5,.8);burst(sparks,hv,26,14,[COL(0xffe082),COL(0xffffff)],.6,20,.5);
            shake=Math.max(shake,.6);
          }
        }
        if(tgt&&t>1.8){
          const f=1-.94*Math.min(1,(t-1.8)/5.2);crumble(tgt,f);
          this.dd-=dt;
          if(every('demo2',900)&&f>.07) SFX.collapse(P,.7);
          if(this.dd<=0&&f>.07){this.dd=.12;const r=Math.sqrt(tgt.area)/2;
            for(let i=0;i<6;i++)smoke.spawn(tgt.x+rnd(-r,r),tgt.base+1.5+rnd(0,tgt.h*f),tgt.z+rnd(-r,r),rnd(-3,3),rnd(1,4),rnd(-3,3),dust[i%2],3.5,-.2);
            shake=Math.max(shake,.9);}
        }
        if(t>END){
          if(tgt){finishDamage(tgt);rubble(tgt.x,tgt.base+1.5,tgt.z,Math.sqrt(tgt.area)/2,16);logMsg('🏚 철거 완료 (지도에도 반영)');}
          else rubble(P.x,gy,P.z,4,6);
          return true;}
        return false;}});
      break; }
    case 'gift': {
      camfx();const lid=m.getObjectByName('lid'),ly0=lid.position.y;logMsg('🎁 선물 상자 오픈');
      fxList.push({cam:true,t:0,p1:0,p2:0,update(dt){
        this.t+=dt;const tt=this.t-.6;
        if(tt>0){
          if(!this.p1){this.p1=1;SFX.gift(P);burst(sparks,new THREE.Vector3(P.x,P.y+2,P.z),260,24,confetti,3,9,1);shake=.3;}
          lid.position.y=ly0+Math.max(0,5*tt-9*tt*tt);lid.rotation.z=Math.min(.6,tt*2);
          if(tt>.4&&!this.p2){this.p2=1;SFX.pop(P);burst(sparks,new THREE.Vector3(P.x,P.y+3,P.z),160,18,confetti,3,9,1);}
        }
        return this.t>3.5;}});
      break; }
    case 'balloon': {
      camfx();logMsg('🎈 풍선이 하늘로 날아갑니다'); SFX.balloon(P);
      fxList.push({cam:true,t:0,update(dt){this.t+=dt;m.position.y+=dt*(1.5+this.t*.9);m.position.x+=dt*1.2;m.rotation.y+=dt*.5;
        if(this.t>9){scene.remove(m);return true;}return false;}});
      break; }
    case 'extinguisher': {
      camfx();logMsg('🧯 소화기 분사'); SFX.hiss(P,3.3);
      fxList.push({cam:true,t:0,update(dt){this.t+=dt;
        if(this.t<3.2)for(let i=0;i<10;i++)steam.spawn(P.x+.8,P.y+1.4,P.z,rnd(5,11),rnd(0,4),rnd(-2,2),COL(0xffffff),1.5,2);
        return this.t>4;}});
      break; }
    case 'flower': {
      camfx();logMsg('💐 꽃 배달'); SFX.flower(P);
      fxList.push({cam:true,t:0,p:0,update(dt){this.t+=dt;
        if(!this.p&&this.t>.3){this.p=1;burst(sparks,new THREE.Vector3(P.x,P.y+2,P.z),100,6,[COL(0xff80ab),COL(0xf8bbd0),COL(0xffeb3b)],3.2,1.5,.6);}
        m.scale.setScalar(S*(1+.08*Math.sin(this.t*4)));return this.t>3.6;}});
      break; }
    case 'food': {
      camfx();logMsg(`${sp.emoji} 따끈한 음식 도착`); SFX.food(P);
      fxList.push({cam:true,t:0,update(dt){this.t+=dt;
        if(this.t<6)for(let i=0;i<2;i++)steam.spawn(P.x+rnd(-.6,.6),P.y+1.4,P.z+rnd(-.6,.6),rnd(-.3,.3),rnd(1.5,3),rnd(-.3,.3),COL(0xf5f5f5),2.6,0);
        return this.t>6;}});
      break; }
    case 'construct': {
      camfx(); logMsg('🏗 건설 시작: 새 건물을 짓습니다'); SFX.crane(P);
      const W=14,FH=3,N=8,grp=new THREE.Group(); grp.position.set(P.x,gy,P.z); scene.add(grp); debris.push(grp);
      const wm=new THREE.MeshStandardMaterial({map:windowTex(),roughness:.7});
      const crane=new THREE.Group(); crane.position.set(P.x+12,gy,P.z); scene.add(crane);
      const ym=stdM(0xffc107); const mast=new THREE.Mesh(new THREE.BoxGeometry(.9,34,.9),ym); mast.position.y=17; const jib=new THREE.Mesh(new THREE.BoxGeometry(22,.7,.7),ym); jib.position.set(-7,34,0); const cw=new THREE.Mesh(new THREE.BoxGeometry(3,2,2),stdM(0x555555)); cw.position.set(5,33,0); const cab=new THREE.Mesh(new THREE.BoxGeometry(1.8,1.8,1.8),stdM(0x37474f)); cab.position.set(0,35.2,0); crane.add(mast,jib,cw,cab); crane.traverse(o=>{if(o.isMesh)o.castShadow=true;});
      const bsx=addStruct({kind:'built',name:'건설된 건물',x:P.x,z:P.z,r:W*.75,y:gy,max:300,objs:[grp,crane]}); const fl=[],done=[]; for(let i=0;i<N;i++){ const f=new THREE.Mesh(new THREE.BoxGeometry(W,FH,W),wm); f.castShadow=f.receiveShadow=true; f.visible=false; grp.add(f); fl.push(f); }
      const roof=new THREE.Mesh(new THREE.BoxGeometry(W+1,.7,W+1),stdM(0x1e88e5)); roof.visible=false; roof.position.y=N*FH+.35; grp.add(roof);
      fxList.push({cam:true,t:0,update(dt){ if(bsx.dead) return true; this.t+=dt; const t=this.t; crane.rotation.y+=dt*.4;
        for(let i=0;i<N;i++){ const st=1+i*.9, k=Math.max(0,Math.min(1,(t-st)/.6)); if(k>0){ fl[i].visible=true; const e=k*k*(3-2*k); fl[i].position.y=i*FH+FH/2+(1-e)*9; if(k>=1&&!done[i]){ done[i]=1; SFX.floor({x:P.x,y:gy+i*FH+1,z:P.z}); burst(smoke,new THREE.Vector3(P.x,gy+i*FH+1,P.z),10,5,[COL(0xb8aa96)],2.4,-.3,.6,W/2); shake=Math.max(shake,.25); } } }
        if(t>1+N*.9+.3) roof.visible=true;
        if(t>1+N*.9+2.5){ logMsg('🏗 건설 완료'); SFX.fanfare(); return true; } return false; },
        cleanup(){ scene.remove(crane); }});
      break; }
    case 'firework': {
      camfx(); logMsg('🎆 불꽃놀이 발사');
      const cols=[[COL(0xff4081),COL(0xffffff)],[COL(0x40c4ff),COL(0xffffff)],[COL(0xffeb3b),COL(0xff9100)],[COL(0x76ff03),COL(0xffffff)]];
      fxList.push({cam:true,t:0,n:0,update(dt){ this.t+=dt;
        while(this.n<7&&this.t>.4+this.n*.7){ const ph=this.n++, bx=P.x+rnd(-14,14), bz=P.z+rnd(-14,14), by=P.y+rnd(40,75), c=cols[ph%4]; SFX.launch(P);
          for(let i=0;i<14;i++) after(i*.06,()=>sparks.spawn(P.x+(bx-P.x)*i/14,P.y+(by-P.y)*i/14,P.z+(bz-P.z)*i/14,0,0,0,COL(0xffe082),.5,0));
          after(.9,()=>{ burst(sparks,new THREE.Vector3(bx,by,bz),170,22,c,2.2,7,.2); SFX.burstFw({x:bx,y:by,z:bz}); }); }
        return this.t>7;}});
      break; }
    case 'tree': {
      camfx(); logMsg('🌳 나무를 심었습니다 (자라는 중)'); SFX.rustle(P); scene.remove(m);
      const tg=new THREE.Group(); tg.position.set(P.x,gy,P.z); scene.add(tg);
      const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.35,.5,5,8),stdM(0x6d4c41)); trunk.position.y=2.5; trunk.castShadow=true;
      const crown=new THREE.Group(); crown.position.y=5;
      [[0,0,0,3.4],[1.4,.8,.5,2.4],[-1.3,1,-.6,2.3],[0,2,0,2]].forEach(([x,y,z,r])=>{ const s=new THREE.Mesh(new THREE.IcosahedronGeometry(r,1),stdM(0x2e7d32,{roughness:.9})); s.position.set(x,y,z); s.castShadow=true; crown.add(s); });
      tg.add(trunk,crown); tg.scale.setScalar(.05);
      const ts=addStruct({kind:'tree',name:'나무',x:P.x,z:P.z,r:3,y:gy,max:40,objs:[tg]});
      fxList.push({cam:true,t:0,update(dt){ this.t+=dt; const k=Math.min(1,this.t/3), e=k*k*(3-2*k); tg.scale.setScalar(.05+.95*e);
        if(!this.p&&this.t>.2){ this.p=1; burst(sparks,new THREE.Vector3(P.x,P.y+2,P.z),60,5,[COL(0x76ff03),COL(0xc5e1a5)],2,2,.6); } return this.t>3.6||ts.dead; }});
      break; }
    case 'flag': {
      camfx(); logMsg('🚩 깃발 설치'); SFX.flap(P); scene.remove(m);
      const fg=new THREE.Group(); fg.position.set(P.x,gy,P.z); scene.add(fg);
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(.12,.15,12,8),stdM(0xcfd8dc,{metalness:.7})); pole.position.y=6; pole.castShadow=true;
      const cloth=new THREE.Mesh(new THREE.PlaneGeometry(5,3,12,4),new THREE.MeshStandardMaterial({color:0xe53935,side:THREE.DoubleSide,roughness:.8})); cloth.position.set(2.6,10,0); cloth.castShadow=true; fg.add(pole,cloth);
      const fs=addStruct({kind:'flag',name:'깃발',x:P.x,z:P.z,r:2,y:gy,max:30,objs:[fg]}), pa=cloth.geometry.attributes.position, base=pa.array.slice();
      fxList.push({t:0,update(dt){ this.t+=dt; if(fs.dead) return true; for(let i=0;i<pa.count;i++){ const x=base[i*3]; pa.setZ(i,Math.sin(x*1.2-this.t*5)*.35*(x+2.5)/5); } pa.needsUpdate=true; return false; }});
      burst(sparks,new THREE.Vector3(P.x,P.y+2,P.z),50,6,[COL(0xff5252),COL(0xffffff)],1.5,6,.5); break; }
    case 'smoke': {
      camfx(); logMsg('🌫 연막탄 발화'); SFX.smokeBomb(P); const col=[COL(0xff5252),COL(0x69f0ae),COL(0x40c4ff),COL(0xffeb3b)][(Math.random()*4)|0];
      fxList.push({cam:true,t:0,update(dt){ this.t+=dt; if(this.t<9) for(let i=0;i<8;i++) smoke.spawn(P.x+rnd(-.5,.5),P.y+1,P.z+rnd(-.5,.5),rnd(-3,3),rnd(1,4),rnd(-3,3),col,5,-.3); return this.t>10; }}); break; }
    case 'ball': {
      camfx(); logMsg(`${sp.emoji} 통통 튀며 굴러갑니다`); let vy=11,vx=rnd(-3,3),vz=rnd(-3,3);
      fxList.push({cam:true,t:0,update(dt){ this.t+=dt; vy-=26*dt; m.position.x+=vx*dt; m.position.z+=vz*dt; m.position.y+=vy*dt; m.rotation.x+=vz*dt; m.rotation.z-=vx*dt;
        const g0=terrainY(m.position.x,m.position.z)+.45*S; if(m.position.y<g0){ m.position.y=g0; if(Math.abs(vy)>2.5) SFX.boing(m.position,Math.abs(vy)); vy=Math.abs(vy)*.6; vx*=.8; vz*=.8; if(vy<2) vy=0; } return this.t>6; }}); break; }
    case 'lamp': {
      camfx(); logMsg('💡 가로등 설치 (전기 설비)'); SFX.lampOn(P); scene.remove(m);
      const lg=new THREE.Group(); lg.position.set(P.x,gy,P.z); scene.add(lg);
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(.14,.2,9,8),stdM(0x37474f,{metalness:.6})); pole.position.y=4.5; const arm=new THREE.Mesh(new THREE.BoxGeometry(2.2,.15,.15),stdM(0x37474f)); arm.position.set(1,9,0);
      const bulb=new THREE.Mesh(new THREE.SphereGeometry(.4),new THREE.MeshBasicMaterial({color:0xfff2b0,toneMapped:false})); bulb.position.set(2,8.8,0); const gl=emojiSprite('✨',3); gl.position.set(2,8.8,0); lg.add(pole,arm,bulb,gl);
      const ls=addStruct({kind:'lamp',name:'가로등',x:P.x,z:P.z,r:2,y:gy,max:40,objs:[lg]});
      fxList.push({t:0,update(dt){ if(ls.dead) return true; bulb.visible=gl.visible=ls.state==='ok'?true:Math.random()>.5; return false; }}); break; }
    case 'rescue': {
      camfx(); logMsg('🚑 응급키트 도착'); SFX.siren(P); burst(sparks,new THREE.Vector3(P.x,P.y+2,P.z),90,8,[COL(0x69f0ae),COL(0xffffff),COL(0xff5252)],2.5,3,.8); break; }

    case 'laptop': sparkle(0x40c4ff); SFX.laptop(); break;
    case 'medicine': sparkle(0x69f0ae); SFX.medicine(P); break;
    default: sparkle(0xffd54f); SFX.chime();
  }
}

// ===== world loader (city / province / nation / world) =====
let loadingWorld=false, curName='진주시 충무공동', worldLoaded=false;
async function loadWorld(lat,lon,name){
  if(loadingWorld) return; loadingWorld=true; ready=false; osmGen++; osmBusy=false;
  const ld=$('loading'); ld.style.display='flex'; loadMsg((name||'선택 지역')+' 불러오는 중...','');
  try{
    mission.active=false;mission.step=null;mission.q=[];mission.carried=[];mission.finished=false;ctl.manual=false;ctl.hold=false;
    $('manual').classList.remove('on'); $('hold').classList.remove('on');
    clearFx();
    for(const d of deliveries){scene.remove(d.g);if(d.pkg)scene.remove(d.pkg);map.removeLayer(d.lm);} deliveries.length=0;
    for(const s of stations){scene.remove(s.g);map.removeLayer(s.lm);} stations.length=0; structs.length=0;
    if(depot.g&&depot.g.parent) depot.g.parent.remove(depot.g); if(depot.lm) map.removeLayer(depot.lm); depot.g=null; depot.struct=null;
    if(groundMesh){scene.remove(groundMesh);groundMesh.children.forEach(c=>c.geometry.dispose());groundMesh.geometry.dispose();groundMesh.material.map.dispose();groundMesh=null;}
    if(dmgMesh){scene.remove(dmgMesh);dmgMesh.material.map.dispose();dmgMesh.material.dispose();dmgMesh=null;}
    if(bmesh){scene.remove(bmesh);bmesh.children.forEach(c=>c.geometry.dispose());bmesh=null;}
    if(roadMesh){scene.remove(roadMesh);roadMesh.geometry.dispose();roadMesh=null;}
    binfo=[];bgrid=new Map();roadSegs=[];rgrid=new Map();waterMask=null;waterWays=[];waterHoles=[];hm=null;hm0=null;gInfo=null;
    elev=null;satCtx=null;safeY=120;nextDel=1;nextSt=1;
    hubAnim.items.length=0;hubAnim.open=0;hubAnim.run=false;
    setOrigin(lat,lon); RADIUS=+$('radius').value||2000;
    await buildGround();
    LIMIT=Math.max(300,Math.min(RADIUS,Math.floor(satInfo.size*satInfo.mpp/2*.9)));
    scene.fog.near=Math.max(900,LIMIT*.9); scene.fog.far=Math.max(4500,LIMIT*4.5);
    droneDead=false; droneHp=100; shorting=false; wetT=0; drone.visible=true; halo.visible=true; rotors.forEach(r=>r.out=false);
    car.placed=false; car.dead=false; carObj.visible=false;
    setupDepot(0,0); defaultStations(); renderLists();
    pos.set(0,depot.y+REST_Y,0);vel.set(0,0,0);grounded=true;battery=100;simTime=0;totalDist=0;chargeCount=0;trCount=0;trGeo.setDrawRange(0,0);ropeLoc=0;dockPackage(false);
    lTrail.setLatLngs([]); lDrone.setLatLng([lat,lon]);
    if(window._rect0)map.removeLayer(window._rect0);
    window._rect0=L.rectangle([w2ll(-LIMIT,-LIMIT),w2ll(LIMIT,LIMIT)],{color:'#ffd54f',weight:1,fill:false,dashArray:'4 4'}).addTo(map);
    curName=name||curName; document.title=`3D 드론·자동차 시뮬레이터 - ${curName}`;
    camera.position.set(-LIMIT*.5,LIMIT*.42,LIMIT*.7);controls.target.set(0,0,0);setCam('free');
    controls.maxDistance=Math.max(4000,LIMIT*4);
    if(appMode==='car'){ spawnCar({x:0,z:0}); setCam('follow'); }
    setStatus('대기'); ready=true; worldLoaded=true; logMsg(`${curName} 로드 완료 (반경 ${LIMIT}m) — 건물·도로·물 데이터는 이어서 불러옵니다`);
  }catch(e){ console.error(e); loadMsg('오류: '+e.message,String(e.stack||'').slice(0,200)); loadingWorld=false; return; }
  ld.style.display='none'; loadingWorld=false; loadOSM();
}
async function geocode(q){
  const r=await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=ko&q='+encodeURIComponent(q));
  return (await r.json())[0];
}
$('qgo').onclick=async()=>{
  const q=$('q').value.trim(); if(!q)return; logMsg('검색: '+q);
  try{const p=await geocode(q); if(!p){logMsg('검색 결과 없음');return;} map.setView([+p.lat,+p.lon],15); loadWorld(+p.lat,+p.lon,p.display_name.split(',')[0]);}
  catch(e){logMsg('검색 실패 (네트워크)');}
};
$('q').addEventListener('keydown',e=>{if(e.key==='Enter')$('qgo').click();});
$('preset').onchange=e=>{
  const v=e.target.value; if(!v)return; const [la,lo]=v.split(',').map(Number);
  map.setView([la,lo],15); loadWorld(la,lo,e.target.selectedOptions[0].text);
};
$('baselayer').onchange=e=>{baseLayer=e.target.value; setMapLayer(baseLayer); loadWorld(LAT0,LON0,curName);};
document.querySelectorAll('[data-scope]').forEach(b=>b.onclick=()=>{
  const s=b.dataset.scope;
  const v={city:[[35.1749,128.1411],15],prov:[[35.4606,128.2132],9],nation:[[36.3,127.8],7],world:[[20,10],2]}[s];
  map.setView(v[0],v[1]);
  document.querySelectorAll('[data-scope]').forEach(x=>x.classList.toggle('on',x===b));
  if(s==='city'){ setMode('del'); if(Math.hypot(LAT0-35.1749,LON0-128.1411)>.01) loadWorld(35.1749,128.1411,'진주시 충무공동'); }
  else{
    setMode('go'); $('mapwrap').classList.add('big'); $('mapbtn').textContent='축소'; setTimeout(()=>map.invalidateSize(),60);
    logMsg(({prov:'경상남도',nation:'전국',world:'전세계'})[s]+' 지도: 원하는 곳을 클릭하면 그 지점의 3D 세계를 불러옵니다');
  }
});

// ===== tiers / dock / tabs / home =====
function buildTiers(){
  const c=$('tiers'); c.innerHTML='';
  for(let i=1;i<=TMAX;i++){ const T=TIERS[i], d=document.createElement('div'); d.className='tier'+(T.w?' reactive':'')+(T.wb?' watery':'')+(T.unsu?' unsu':''); d.style.setProperty('--c',T.c); d.dataset.t=i; d.title=`${T.n} · ${T.kg} · 반경 ${fmtR(T.R)}  [${i<10?i:i===10?0:''}]`; d.innerHTML=`<i>${T.e}</i><b>${i<10?i+'. ':''}${T.n}</b><small>${T.wb?'점화':T.unsu?'5 km+':fmtR(T.R)}</small>`; d.onclick=()=>setTier(i); c.appendChild(d); }
}
function setTier(i){
  selTier=i; document.body.classList.toggle('unsu',!!TIERS[i].unsu); document.querySelectorAll('.tier').forEach(e=>e.classList.toggle('on',+e.dataset.t===i)); const T=TIERS[i];
  $('tinfo').innerHTML=`${T.e} <b style="color:${T.c}">${T.n}</b> · ${T.kg}${T.wb?` · 효과 반경 <b>${fmtR(T.R)}</b>`:` · 폭발 반경 <b>${T.unsu?'5 km 이상':fmtR(T.R)}</b>`}${T.w?' · 💧 물에 닿으면 폭발 / 마른 땅이면 대기':''}${T.R>=300&&!T.wb?' · ⚠ 내 기체도 파괴됩니다':''}`; if(payN()>1||payS()>0) $('tinfo').innerHTML+=` · <b>×${payN()}</b> · ⏱ <b>${payS()}초</b>`;
  if(payMode==='item'){ const sp=resolveItem($('itemtype').value); $('tinfo').innerHTML=`${sp.emoji} <b>${$('itemtype').value||'물품'}</b> · <b>×${payN()}</b> · ⏱ ${payS()?'<b>'+payS()+'초</b> 후 작동':'착지 즉시 작동'} · ${KIND_NAME[sp.kind]||''}`; }
  updateItemPrev(); markItemCards();
}
function updateItemPrev(){ const s=resolveItem($('itemtype').value); $('itemprev').textContent=s.emoji+' '+KIND_NAME[s.kind]+(s.kind==='bomb'?` · T${s.tier} ${TIERS[s.tier].n} (반경 ${fmtR(TIERS[s.tier].R)}) · ${s.sec}초`:''); }
$('itemtype').addEventListener('input',updateItemPrev);
function updateHint(){ $('hint').textContent=appMode==='car'?'🚗 W/S 가속·브레이크 · A/D 조향 · Space 핸드브레이크 · Shift 부스트 · H 경적 · K 소리 · J 음악 · X 드론 전환 · F1 도움말':'🚁 G 수동조종 · Space 폭탄 투하(꾹 누르면 연속) · 1~0 등급 · B 또는 Shift+클릭 폭격 · 🕹 조이스틱 · F1 도움말'; }
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{ document.querySelectorAll('#tabs button').forEach(x=>x.classList.toggle('on',x===b)); document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('on',t.id===b.dataset.tab)); });
document.addEventListener('click',e=>{ const b=e.target.closest&&e.target.closest('button'); if(b) b.blur(); });
// capacity mode: default / custom / unlimited
const capFn=()=>{ const m=$('capmode').value; return m==='inf'?Infinity:m==='custom'?Math.max(1,Math.min(99,Math.floor(+$('capn').value)||1)):+$('cap').value; };
$('capmode').onchange=()=>{ const m=$('capmode').value; $('caprow-basic').style.display=m==='basic'?'flex':'none'; $('caprow-custom').style.display=m==='custom'?'flex':'none'; logMsg('적재 용량: '+(m==='inf'?'무제한':m==='custom'?$('capn').value+'개 (직접)':$('cap').value+'개 (기본)')); };
$('capn').onchange=()=>logMsg('적재 용량: '+capFn()+'개 (직접)');
// dock buttons
$('b-drop').onclick=()=>{ if(appMode==='drone') dropFromDrone(); else { setMode('strike'); logMsg('🎯 폭격 지정 모드: 지도/화면을 클릭하세요'); } };
$('b-strike').onclick=()=>setMode(mode==='strike'?'del':'strike');
$('b-manual').onclick=()=>$('manual').click(); $('b-rtl').onclick=()=>$('rtl').click();
$('b-cam').onclick=()=>{ const order=['follow','free','top','over','cargo','hub']; setCam(order[(order.indexOf(camMode)+1)%order.length]); };
$('b-map').onclick=()=>$('mapbtn').click(); $('b-help').onclick=$('openhelp').onclick=()=>{ $('help').style.display='flex'; };
$('b-swap').onclick=()=>setAppMode(appMode==='drone'?'car':'drone');
$('rebuildhub').onclick=()=>{ if(!depot.dead) return; setupDepot(depot.x,depot.z); relayout(); logMsg('🏗 드론 허브를 재건했습니다'); renderLists(); };
$('roadvis').onchange=e=>{ if(roadMesh) roadMesh.visible=e.target.checked; };
$('reloadosm').onclick=()=>{ if(!ready) return; const k=`_${LAT0.toFixed(4)}_${LON0.toFixed(4)}_${RADIUS}`; (async()=>{ try{ const db=await idb(); const tx=db.transaction('osm','readwrite'); ['bld','road','water'].forEach(x=>tx.objectStore('osm').delete(x+k)); }catch(e){} loadWorld(LAT0,LON0,curName); })(); };
$('reloadworld').onclick=()=>{ if(ready) loadWorld(LAT0,LON0,curName); };
$('radius').onchange=e=>{ $('h-radius').value=e.target.value; if(ready) loadWorld(LAT0,LON0,curName); };
// base layers (3D ground texture + mini-map)
{ const sel=$('baselayer'); sel.innerHTML=Object.entries(BASEMAPS).filter(([k,b])=>!b.nocors).map(([k,b])=>`<option value="${k}">${b.n}</option>`).join(''); sel.value='sat'; }
// home screen
{ const hp=$('h-preset'); hp.innerHTML=[...$('preset').options].slice(1).map(o=>`<option value="${o.value}">${o.text}</option>`).join(''); }
{ const add=(v,t)=>{ for(const s of [$('preset'),$('h-preset')]){ const o=document.createElement('option'); o.value=v; o.textContent=t; s.appendChild(o); } }; add('37.5126,127.1026','서울 롯데월드타워 (555m)'); add('37.5172,126.9340','서울 여의도 63빌딩'); add('35.1706,129.1313','부산 센텀·벡스코'); }
function showHome(){ $('home').style.display='flex'; $('resume').style.display=worldLoaded?'inline-block':'none'; }
$('resume').onclick=()=>{ $('home').style.display='none'; };
$('gohome').onclick=showHome;
async function startFromHome(m){
  const v=$('h-preset').value; let [la,lo]=v.split(',').map(Number), name=$('h-preset').selectedOptions[0].text; const q=$('h-q').value.trim();
  if(q){ try{ const p=await geocode(q); if(p){ la=+p.lat; lo=+p.lon; name=p.display_name.split(',')[0]; } else logMsg('검색 결과 없음 - 선택한 지역으로 시작'); }catch(e){} }
  const rad=+$('h-radius').value; $('radius').value=rad; appMode=m; document.body.classList.toggle('carmode',m==='car'); $('modetxt').textContent=m==='car'?'🚗 자동차':'🚁 드론';
  $('home').style.display='none'; paused=false; $('pause').textContent='일시정지';
  const same=worldLoaded&&!q&&Math.hypot(la-LAT0,lo-LON0)<1e-4&&rad===RADIUS;
  if(!same){ map.setView([la,lo],15); await loadWorld(la,lo,name); }
  setAppMode(m); if(m==='drone') setCam(camMode==='follow'?'free':camMode);
}
document.querySelectorAll('[data-start]').forEach(b=>b.onclick=()=>startFromHome(b.dataset.start));
// ===== per-frame extras =====
const lCar=L.marker([LAT0,LON0],{icon:L.divIcon({html:'<div style="font-size:22px;filter:drop-shadow(0 0 3px #000)">🚗</div>',className:'',iconSize:[24,24],iconAnchor:[12,12]}),zIndexOffset:900});
function droneFx(dt){
  if(droneDead||!drone.visible) return; const P=drone.position;
  rotors.forEach((r,i)=>{ r.out=shorting||(droneHp<45&&i===1); });
  if(droneHp<60&&Math.random()<.5){ smoke.spawn(P.x,P.y+.5,P.z,rnd(-1,1),rnd(1,3),rnd(-1,1),COL(droneHp<35?0x111111:0x666666),2.2,-.4); if(Math.random()<.3) burst(sparks,P,5,5,[COL(0xbfe9ff),COL(0xffffff)],.4,12,.4); }
  if(droneHp<35){ sparks.spawn(P.x+rnd(-.8,.8),P.y+.3,P.z+rnd(-.8,.8),rnd(-1,1),rnd(2,5),rnd(-1,1),COL(0xff7a18),.6,-3); if(!paused){ droneHp-=3*dt; if(droneHp<=0) killDrone('기체 화재 (배터리 열폭주)'); } }
  body.rotation.z+=droneHp<45?(.18-body.rotation.z)*Math.min(1,dt*2)*.5:0;
}
let dmgUpT=0;
function extraVisuals(dt){
  if(DGI.active&&appMode==='drone'&&!ctl.manual&&!droneDead&&ready&&!homeOpen()){ $('manual').click(); toast('🕹 조이스틱 수동 조종',1.2); }
  if(!paused){ updateBombs(dt); updateItems(dt); updateDormant(dt); autoFire(dt); }
  if(unsuNameT>0){ unsuNameT-=dt; if(unsuNameT<=0){ TIERS[UNSU].n='운수 폭탄'; buildTiers(); setTier(selTier); } }
  if(toastT>0){ toastT-=dt; if(toastT<=0) $('toast').style.display='none'; }
  if(droneDead){ respT-=dt; if(respT<=0&&appMode==='drone') respawnDrone(); else if(respT<=-30) respawnDrone(); }
  if(car.dead){ car.respT-=dt; if(car.respT<=0&&appMode==='car') respawnCar(); }
  carVisuals(dt); droneFx(dt); soundTick(dt);
  if(dmgDirty&&dmgTex&&dmgMesh){ dmgUpT-=dt; if(dmgUpT<=0){ dmgTex.needsUpdate=true; dmgMesh.visible=true; dmgDirty=false; dmgUpT=.3; } }
  if(ready&&!warmed){ warmed=true; prewarmFx(); }
  if(hudT!==0){}
  else if(appMode==='car'){
    const rd=car.road, kmh=Math.abs(car.v)*3.6, lim=rd?rd.s.l:0;
    $('hh').textContent=`${Math.max(0,car.y).toFixed(0)} m`; $('vv').textContent=`${kmh.toFixed(0)} km/h`;
    $('xl1').textContent='차체 HP'; $('load').textContent=Math.max(0,car.hp).toFixed(0)+'%';
    $('xl2').textContent='현재 도로'; $('roadst').textContent=rd?`${roadNameOf(rd)} (제한 ${lim})`:'⚠ 도로 이탈 (감속)'; $('roadst').style.color=!rd?'#ffb74d':kmh>lim+20?'#ef5350':'#fff';
    $('bl').textContent='차체 상태'; $('bat').textContent=Math.max(0,car.hp).toFixed(0)+'%'; const bb=$('batbar'); bb.style.width=Math.max(0,car.hp)+'%'; bb.style.background=car.hp<30?'#e53935':car.hp<60?'#fbc02d':'#43a047';
    $('status').textContent=car.dead?'차량 파손':car.wetT>0?'🌊 침수 중':Math.abs(car.v)>.5?'주행 중':'정차';
    const [la,lo]=w2ll(car.x,car.z); $('ll').textContent=`${la.toFixed(5)}, ${lo.toFixed(5)}`; $('clk').textContent=fmtT(simTime);
  } else {
    $('xl1').textContent='적재 화물'; $('xl2').textContent='기체 상태'; $('bl').textContent='배터리'; $('roadst').style.color='#fff';
    $('roadst').textContent=droneDead?'파괴':droneHp>70?'정상':droneHp>35?`⚡ 손상 ${Math.round(droneHp)}%`:`🔥 화재 ${Math.round(droneHp)}%`;
    if(droneDead) $('status').textContent='기체 손실'; else if(shorting) $('status').textContent='⚡ 침수 합선!';
  }
  if(car.placed){ if(!map.hasLayer(lCar)) lCar.addTo(map); lCar.setLatLng(w2ll(car.x,car.z)); lCar.getElement()&&(lCar.getElement().style.display=car.dead?'none':''); }
}
setSun(42); clouds.forEach(c=>c.visible=c.userData.idx<.45);
buildTiers(); setTier(3); updateHint();
$('pay-bomb').onclick=()=>setPayMode('bomb'); $('pay-item').onclick=()=>setPayMode('item');
$('dropN').addEventListener('input',()=>setTier(selTier)); $('dropSec').addEventListener('input',()=>setTier(selTier));
$('itemtype').addEventListener('input',()=>setTier(selTier));
// 도크 물품 카드: 설정 탭 '물품' 목록(datalist)의 모든 물품·폭탄을 그대로 보여 줌
function buildItemCards(){
  const c=$('itemcards'); c.innerHTML='';
  for(const o of document.querySelectorAll('#itemlist option')){
    const v=o.value, sp=resolveItem(v), name=v.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u,'')||v, d=document.createElement('div');
    d.className='tier icard'+(sp.kind==='bomb'?' ibomb':''); d.dataset.v=v; d.title=`${v} · ${KIND_NAME[sp.kind]||''}`;
    d.innerHTML=`<i>${sp.emoji}</i><b>${name}</b>`;
    d.onclick=()=>{ $('itemtype').value=v; if(payMode!=='item') setPayMode('item'); else setTier(selTier); };
    c.appendChild(d);
  }
}
function markItemCards(){ const v=$('itemtype').value.trim(); document.querySelectorAll('.icard').forEach(e=>e.classList.toggle('on',e.dataset.v===v)); }
buildItemCards(); document.body.classList.remove('carmode');
function applyQuality(){
  Q=PRESETS[presetName()]||PRESETS.high; resScale=1;
  renderer.setPixelRatio(basePR()); renderer.setSize(innerWidth,innerHeight);
  sun.castShadow=Q.sm>0;
  if(Q.sm){ if(sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map=null; } sun.shadow.mapSize.set(Q.sm,Q.sm); Object.assign(sun.shadow.camera,{left:-Q.box,right:Q.box,top:Q.box,bottom:-Q.box}); sun.shadow.camera.updateProjectionMatrix(); }
  renderer.shadowMap.autoUpdate=Q.every<=1; renderer.shadowMap.needsUpdate=true;
  clouds.forEach(c=>c.children.forEach((p,j)=>p.visible=j<Q.puffs));
  document.body.classList.toggle('fastui',!Q.blur);
}
let frameNo=0, arT=0, arN=0, arSum=0, arLast=0, fpsNow=0;
function autoRes(){
  const n=performance.now(), d=(n-arLast)/1000; arLast=n; if(d>.5||loadingWorld) return;
  arSum+=d; arN++; arT+=d; if(arT<2.5) return;
  fpsNow=arN/arSum; arT=arN=arSum=0; $('fps').textContent=`${fpsNow.toFixed(0)} fps · 해상도 ${Math.round(renderer.getPixelRatio()/Math.max(1,devicePixelRatio)*100)}%`;
  if(QSEL!=='auto') return;
  let next=resScale; if(fpsNow<27) next=Math.max(.7,resScale-.1); else if(fpsNow>50) next=Math.min(1,resScale+.1);
  if(next!==resScale){ resScale=next; renderer.setPixelRatio(basePR()*resScale); renderer.setSize(innerWidth,innerHeight); }
  else if(fpsNow<22&&resScale<=.71&&sun.castShadow) sun.castShadow=false;
}
$('quality').value=QSEL;
$('quality').onchange=e=>{ const before=presetName()==='high'; QSEL=e.target.value; try{ localStorage.setItem('dg_quality',QSEL); }catch(x){} applyQuality(); logMsg('화질: '+e.target.selectedOptions[0].text+(before!==(presetName()==='high')?' — 계단현상 보정은 새로고침 후 적용':'')); };
applyQuality();
const clock=new THREE.Clock(); let lt=0,mapT=0;
function loop(){
  const real=Math.min(clock.getDelta(),.1), t=clock.elapsedTime;
  if(ready&&!paused&&!homeOpen()){ const sim=real*simSpeedMul, n=Math.max(1,Math.ceil(sim/.05)), h=sim/n; for(let i=0;i<n;i++) simulate(h); }
  visuals(real,t); extraVisuals(real);
  mapT+=real; if(mapT>.2){mapT=0; const ll=w2ll(pos.x,pos.z); lDrone.setLatLng(ll); if(!grounded&&Math.floor(simTime)!==lt){lt=Math.floor(simTime);lTrail.addLatLng(ll);} }
  if(!homeOpen()){ frameNo++; if(Q.sm&&Q.every>1&&frameNo%Q.every===0) renderer.shadowMap.needsUpdate=true; renderer.render(scene,camera); autoRes(); }
  requestAnimationFrame(loop);
}
loop();
window._dbg={setPayMode,get payMode(){return payMode},itemsFlying,landedItems,drone,dormant,impactBomb,waterBurst,TMAX,mkBoom,get fps(){return fpsNow},get Q(){return Q},weakGPU,renderer,scene,camera,sun,MU,get au(){return AU},get ac(){return ac},get sndEvents(){return sndEvents},get voices(){return voices},SFX,boom,soundTick,triggerEffect,makeItemMesh,addDelivery,deliveries,get ready(){return ready},structs,bombs,TIERS,detonate,dropFromDrone,strikeAt,setTier,killDrone,hitDrone,spawnCar,setAppMode,isWater,buildingAt,terrainY,get binfo(){return binfo},car,get droneHp(){return droneHp},pos,loadWorld,get LIMIT(){return LIMIT}};

