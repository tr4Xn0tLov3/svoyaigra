import * as THREE from './vendor/three.module.min.js?v=portrait-relief-20261128';
import { OUTFIT_ITEMS, normalizeLook } from './avatar-outfits.js?v=outfit-16';

// Каталог предметов по слотам: {top: {id: item}, ...}. Заполняется сразу при импорте.
const OUTFIT_ITEM_BY_ID = registerOutfitCatalog(OUTFIT_ITEMS);

const SPECIES={
 cat:{fur:'#b9633d',edge:'#34292b'},fox:{fur:'#c86732',edge:'#33272a'},hyena:{fur:'#a7895e',edge:'#322a28'},gorilla:{fur:'#302d35',edge:'#171923'},eagle:{fur:'#49362d',edge:'#2c2426'},monkey:{fur:'#79503a',edge:'#34272a'},goat:{fur:'#cbbda7',edge:'#4b4140'},pig:{fur:'#d98b91',edge:'#52353a'},elephant:{fur:'#768c97',edge:'#303a42'},rabbit:{fur:'#cfc8bd',edge:'#454047'},penguin:{fur:'#203249',edge:'#16212e'},shark:{fur:'#4d7f9e',edge:'#263c4b'}
};
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const portraitTextures=new Map();
function textureFor(species){if(portraitTextures.has(species))return portraitTextures.get(species);const tex=new THREE.TextureLoader().load(new URL(`../packs/media/avatars/3d/animal-${species}.png`,import.meta.url).href,()=>{tex.userData.ready=true;});tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;tex.userData.ready=false;portraitTextures.set(species,tex);return tex;}
function sculptedSilhouette(parent,species){
 const points=OUTLINES[species].map(([x,y])=>[(x-256)/170,(256-y)/170]);
 const shape=new THREE.Shape();shape.moveTo(points[0][0],points[0][1]);for(let i=1;i<points.length;i++)shape.lineTo(points[i][0],points[i][1]);shape.closePath();
 const geometry=new THREE.ExtrudeGeometry(shape,{depth:.42,bevelEnabled:true,bevelSegments:4,bevelSize:.035,bevelThickness:.06,curveSegments:12});
 const backing=new THREE.Mesh(geometry,new THREE.MeshPhysicalMaterial({color:SPECIES[species].edge,roughness:.58,metalness:.01,clearcoat:.18}));backing.position.z=-.34;backing.castShadow=true;backing.receiveShadow=true;parent.add(backing);
 // A gently bowed, finely tessellated front preserves the hand-painted facial detail while turning as a real relief bust.
 const frontGeometry=new THREE.PlaneGeometry(3.012,3.012,72,72);const pos=frontGeometry.attributes.position;
 for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),r2=(x*x+y*y)/(1.506*1.506*2);pos.setZ(i,.055+.25*Math.max(0,1-r2));}frontGeometry.computeVertexNormals();
 const texture=textureFor(species),heightMap=new THREE.TextureLoader().load(new URL(`../packs/media/avatars/3d/animal-${species}-height.png`,import.meta.url).href);const front=new THREE.Mesh(frontGeometry,new THREE.MeshStandardMaterial({map:texture,emissiveMap:texture,emissive:new THREE.Color('#ffffff'),emissiveIntensity:.22,roughness:.76,displacementMap:heightMap,displacementScale:.10,displacementBias:-.05,transparent:true,alphaTest:.12,side:THREE.DoubleSide,depthWrite:true}));front.position.z=.105;front.renderOrder=1;parent.add(front);
 const backTexture=new THREE.TextureLoader().load(new URL(`../packs/media/avatars/3d/animal-${species}-back.png`,import.meta.url).href);backTexture.colorSpace=THREE.SRGBColorSpace;const backGeometry=new THREE.PlaneGeometry(3.012,3.012,40,40),backPos=backGeometry.attributes.position;for(let i=0;i<backPos.count;i++){const x=backPos.getX(i),y=backPos.getY(i),r2=(x*x+y*y)/(1.506*1.506*2);backPos.setZ(i,-.08*Math.max(0,1-r2));}backGeometry.computeVertexNormals();const rear=new THREE.Mesh(backGeometry,new THREE.MeshBasicMaterial({map:backTexture,transparent:true,alphaTest:.12,side:THREE.DoubleSide,depthWrite:true,toneMapped:false}));rear.position.z=-.405;rear.renderOrder=-1;parent.add(rear);return texture;
}
const OUTLINES={
"cat":[[108,54],[99,80],[95,124],[100,178],[116,229],[87,274],[65,296],[82,302],[74,305],[88,320],[75,316],[88,333],[118,356],[150,371],[135,371],[201,395],[190,413],[172,433],[182,428],[184,430],[167,451],[158,467],[172,455],[174,456],[138,511],[181,511],[201,466],[194,511],[286,511],[285,494],[291,511],[332,511],[299,449],[300,447],[312,458],[310,451],[282,402],[341,388],[333,386],[333,384],[369,374],[399,359],[412,349],[399,353],[396,351],[434,326],[431,326],[434,321],[423,320],[437,311],[441,312],[403,263],[392,240],[412,201],[428,139],[430,98],[422,65],[408,68],[378,85],[343,113],[314,145],[295,139],[263,135],[232,135],[208,139],[186,109],[143,71],[122,57]],"pig":[[42,62],[46,66],[44,68],[40,65],[48,73],[45,75],[53,95],[60,143],[75,166],[67,163],[87,176],[87,178],[77,176],[84,180],[111,183],[111,185],[104,186],[125,182],[132,183],[117,204],[104,233],[94,267],[91,295],[94,321],[100,339],[119,373],[135,390],[137,400],[127,407],[97,440],[48,511],[384,511],[359,474],[363,473],[348,457],[351,457],[331,434],[321,414],[350,393],[385,355],[405,323],[417,291],[420,276],[435,262],[439,255],[443,227],[437,203],[423,180],[403,161],[433,143],[446,129],[456,111],[478,90],[462,92],[440,100],[437,98],[423,104],[403,103],[375,87],[358,83],[356,81],[359,79],[346,81],[347,78],[343,78],[333,83],[311,106],[296,101],[284,93],[274,92],[261,96],[260,94],[254,95],[237,107],[223,104],[206,106],[201,104],[202,106],[191,114],[189,103],[189,113],[187,114],[183,102],[186,115],[184,116],[176,98],[167,88],[153,79],[146,77],[153,83],[143,79],[94,79],[78,73],[77,76]],"gorilla":[[170,42],[168,47],[182,53],[192,62],[179,61],[187,72],[161,93],[137,131],[128,127],[108,129],[94,139],[87,152],[85,163],[87,179],[94,194],[108,205],[92,238],[93,242],[97,244],[90,270],[90,292],[92,299],[96,300],[98,311],[80,325],[53,353],[38,374],[26,399],[28,407],[21,423],[16,455],[19,459],[18,497],[24,511],[64,511],[65,508],[66,511],[225,511],[227,509],[228,511],[425,511],[426,498],[427,511],[451,511],[452,509],[453,511],[488,511],[489,468],[484,445],[471,414],[473,407],[457,377],[441,357],[415,332],[406,328],[419,314],[423,297],[423,274],[427,268],[424,253],[415,233],[415,222],[401,203],[404,198],[384,176],[392,163],[394,154],[390,135],[384,128],[373,123],[358,128],[352,118],[357,112],[363,110],[363,105],[349,90],[340,86],[326,90],[289,66],[260,58],[259,56],[270,46],[284,38],[280,33],[261,32],[253,35],[252,32],[258,25],[251,24],[234,32],[225,42],[218,32],[209,26],[215,49],[198,39],[188,38]],"goat":[[353,22],[337,17],[322,16],[306,20],[288,32],[276,46],[267,62],[262,77],[259,101],[237,101],[216,56],[198,37],[188,31],[169,25],[159,25],[137,32],[116,48],[102,66],[97,80],[97,94],[103,102],[109,102],[132,83],[143,80],[156,82],[164,89],[178,119],[181,131],[177,140],[153,136],[120,136],[94,140],[76,146],[46,165],[25,192],[25,205],[39,218],[58,225],[79,227],[95,224],[119,214],[148,195],[168,177],[170,178],[167,223],[160,242],[166,237],[159,259],[163,260],[158,274],[159,276],[163,273],[160,283],[164,282],[164,303],[154,388],[138,455],[117,511],[303,511],[296,454],[317,457],[309,449],[313,447],[303,435],[304,432],[310,437],[313,434],[308,427],[306,413],[309,408],[321,402],[331,390],[345,383],[355,369],[356,358],[350,336],[351,310],[362,277],[374,267],[379,254],[380,240],[376,219],[365,204],[350,195],[356,171],[373,182],[392,190],[425,192],[453,182],[467,169],[472,159],[471,148],[465,142],[439,126],[420,118],[389,117],[366,122],[346,130],[342,120],[329,110],[312,107],[312,95],[316,81],[321,72],[329,65],[343,64],[351,67],[361,78],[366,90],[375,88],[381,79],[382,58],[378,46],[367,31]],"fox":[[100,9],[99,14],[94,12],[86,49],[82,86],[85,151],[92,179],[116,229],[111,237],[97,238],[80,245],[93,247],[94,250],[66,261],[42,281],[53,281],[66,288],[48,288],[65,299],[90,321],[71,314],[68,315],[77,320],[100,343],[123,359],[153,370],[149,373],[136,372],[201,395],[189,415],[173,432],[184,427],[185,429],[165,454],[159,466],[173,454],[175,455],[138,511],[331,511],[299,449],[300,447],[309,456],[312,456],[289,416],[295,404],[309,395],[340,388],[326,387],[326,385],[371,373],[402,357],[411,350],[395,354],[393,353],[443,324],[433,321],[424,322],[423,319],[452,309],[458,310],[441,286],[411,266],[427,264],[405,252],[398,251],[392,239],[424,189],[441,149],[455,94],[461,40],[458,41],[458,34],[439,39],[438,37],[443,30],[397,57],[353,96],[314,145],[306,143],[306,141],[310,141],[307,138],[294,136],[294,134],[303,133],[298,130],[281,129],[269,132],[277,122],[279,114],[270,122],[254,130],[252,129],[258,120],[244,129],[213,138],[186,88],[167,63],[122,20],[104,9],[104,12]],"rabbit":[[109,13],[98,26],[94,45],[95,63],[101,86],[126,135],[164,182],[150,210],[130,270],[114,280],[126,277],[126,282],[112,297],[123,294],[121,315],[124,326],[130,320],[133,333],[144,352],[176,378],[179,384],[165,393],[154,404],[137,428],[119,466],[108,511],[117,511],[118,509],[119,511],[178,511],[179,509],[180,511],[334,511],[335,509],[336,511],[366,511],[353,462],[338,430],[321,406],[305,392],[307,388],[317,387],[329,381],[357,343],[370,311],[372,281],[402,300],[391,288],[370,274],[366,257],[384,258],[419,267],[397,258],[363,251],[359,242],[362,239],[405,234],[377,233],[357,237],[343,219],[344,202],[336,177],[321,160],[308,154],[334,113],[351,77],[359,43],[356,22],[349,14],[334,11],[322,15],[309,24],[289,47],[277,69],[266,101],[262,134],[237,148],[255,128],[230,144],[244,122],[218,150],[201,155],[198,120],[193,98],[183,71],[171,49],[160,35],[139,17],[124,11]],"shark":[[429,24],[423,21],[404,21],[365,28],[309,43],[269,59],[263,59],[240,50],[237,52],[234,50],[222,51],[204,57],[195,63],[177,83],[168,106],[168,123],[141,155],[118,194],[114,198],[94,202],[72,211],[56,222],[49,230],[48,240],[68,258],[79,273],[83,283],[80,300],[48,323],[25,346],[9,372],[5,392],[8,396],[64,379],[71,380],[69,410],[71,413],[72,446],[84,511],[135,511],[136,504],[137,511],[301,511],[333,448],[399,467],[402,464],[403,456],[399,443],[386,419],[370,399],[350,380],[354,373],[354,365],[361,345],[356,307],[364,270],[366,267],[369,273],[374,271],[395,252],[403,240],[403,224],[426,143],[436,73],[435,40]],"eagle":[[122,65],[121,70],[129,95],[139,100],[114,155],[121,150],[123,153],[91,257],[101,249],[102,252],[80,339],[88,333],[90,335],[65,415],[30,511],[95,511],[96,508],[97,511],[109,511],[110,509],[111,511],[138,511],[139,508],[140,511],[145,511],[146,506],[147,511],[148,508],[149,511],[157,511],[158,504],[159,511],[472,511],[445,451],[422,374],[423,371],[430,376],[429,366],[421,338],[406,302],[407,299],[415,303],[397,255],[383,207],[373,154],[375,120],[370,104],[361,91],[362,89],[393,90],[399,57],[356,53],[288,40],[277,40],[275,43],[270,43],[268,41],[274,34],[240,39],[246,25],[245,22],[182,57]],"hyena":[[200,37],[187,45],[173,60],[156,93],[154,104],[156,123],[160,134],[171,150],[158,162],[151,175],[149,194],[153,204],[103,190],[80,190],[64,195],[57,202],[53,213],[55,232],[61,246],[72,261],[90,275],[112,283],[120,299],[128,300],[137,288],[143,290],[149,303],[156,304],[167,291],[179,305],[184,328],[183,346],[179,359],[172,362],[165,373],[151,377],[147,389],[157,402],[177,413],[195,419],[196,429],[188,456],[169,492],[162,511],[413,511],[402,480],[377,431],[370,408],[369,333],[376,298],[377,272],[367,208],[391,203],[405,195],[418,182],[428,165],[435,140],[435,115],[426,83],[420,73],[408,62],[398,61],[388,64],[357,85],[334,110],[320,131],[287,108],[285,115],[268,108],[251,107],[246,110],[251,115],[244,116],[231,71],[221,50],[211,38]],"elephant":[[65,67],[50,85],[39,107],[23,163],[22,181],[27,189],[43,199],[46,238],[57,260],[68,268],[77,271],[91,272],[105,269],[105,301],[99,318],[99,333],[107,352],[108,373],[91,391],[68,435],[58,470],[53,511],[87,511],[88,507],[89,511],[361,511],[362,508],[363,511],[447,511],[448,509],[450,511],[468,511],[462,452],[448,400],[438,378],[425,359],[414,348],[400,341],[399,275],[400,249],[420,256],[439,256],[457,251],[473,242],[487,228],[495,213],[499,195],[495,153],[483,119],[468,95],[457,84],[442,75],[432,72],[414,72],[389,84],[369,108],[352,86],[326,69],[305,61],[277,56],[248,56],[216,61],[192,70],[166,90],[149,85],[121,65],[102,56],[84,56]],"penguin":[[129,110],[112,130],[105,148],[105,176],[117,200],[94,327],[50,375],[33,404],[28,421],[28,435],[35,446],[46,450],[60,448],[62,450],[56,511],[446,511],[447,498],[463,504],[475,504],[486,499],[495,479],[495,461],[490,435],[469,387],[433,338],[420,229],[406,164],[393,131],[373,102],[351,82],[323,67],[293,57],[253,54],[232,57],[211,64],[179,83],[166,97],[147,100]],"monkey":[[443,106],[422,97],[410,97],[412,94],[390,101],[363,125],[362,116],[364,114],[356,103],[358,98],[341,79],[343,77],[352,81],[333,72],[333,70],[340,71],[338,69],[322,65],[333,60],[315,63],[323,55],[328,54],[312,61],[320,47],[309,60],[295,36],[304,54],[303,57],[276,36],[267,32],[286,46],[285,49],[273,45],[255,33],[267,45],[243,40],[231,40],[242,42],[243,45],[205,44],[219,45],[218,49],[205,49],[183,56],[182,59],[174,61],[148,76],[157,74],[158,76],[146,88],[139,100],[143,109],[135,134],[119,122],[103,120],[86,126],[73,137],[62,155],[58,169],[58,192],[66,213],[82,228],[110,235],[103,264],[103,278],[109,301],[119,318],[134,333],[151,344],[162,357],[174,363],[158,387],[161,384],[162,387],[145,413],[152,406],[153,408],[136,440],[140,437],[141,439],[125,471],[130,464],[131,467],[126,478],[119,511],[168,511],[172,483],[187,438],[188,443],[179,479],[176,511],[410,511],[409,487],[406,483],[407,479],[409,483],[402,456],[403,453],[407,459],[401,437],[402,433],[405,437],[393,403],[394,400],[398,405],[387,369],[391,373],[377,340],[378,338],[385,343],[370,320],[377,320],[359,306],[365,306],[348,296],[354,295],[353,293],[341,289],[351,269],[353,269],[353,274],[356,263],[359,264],[363,241],[368,247],[366,234],[382,241],[391,242],[412,239],[436,226],[454,205],[465,179],[467,147],[459,123]]};

function addCharacter(speciesKey,accentColor){const key=SPECIES[speciesKey]?speciesKey:'fox',root=new THREE.Group(),body=new THREE.Group(),head=new THREE.Group();root.add(body);body.add(head);head.position.y=1.78;const texture=sculptedSilhouette(head,key);const leftArm=new THREE.Group(),rightArm=new THREE.Group();body.add(leftArm,rightArm);return{root,body,head,leftArm,rightArm,tail:null,eyes:[],mouth:null,texture,speciesKey:key};}
export function createScene(speciesKey,accentColor,look){
  const scene=new THREE.Scene();scene.background=null;
  scene.add(new THREE.HemisphereLight('#eef4ff','#423943',1.55));
  const key=new THREE.DirectionalLight('#fff1dc',2.1);key.position.set(-3,7,7);scene.add(key);
  const fill=new THREE.DirectionalLight('#a8caff',1.25);fill.position.set(4,4,3);scene.add(fill);
  const rim=new THREE.DirectionalLight('#ffc886',1.15);rim.position.set(1,5,-4);scene.add(rim);
  const avatar=buildBody(speciesKey,accentColor);
  scene.add(avatar.root);
  // Фигура в полный рост: камера отъехала и смотрит на центр тела.
  const camera=new THREE.PerspectiveCamera(30,1,.1,60);
  const cameraTarget=new THREE.Vector3(0,1.32,0);
  const cameraOffset=new THREE.Vector3(0,.30,5.5);
  camera.position.copy(cameraOffset).add(cameraTarget);camera.lookAt(cameraTarget);
  const outfitGroups=buildOutfit(avatar,look||{},accentColor);
  return {scene,camera,cameraTarget,cameraOffset,avatar,accentColor,speciesKey:avatar.speciesKey,previousScore:null,cheerUntil:0,phase:Math.random()*Math.PI*2,lastSize:'',dragYaw:0,dragging:false,dragStartX:0,dragStartYaw:0,targetLookX:0,targetLookY:0,lookX:0,lookY:0,outfitGroups,lookKey:lookKeyOf(look)};
}

/** Компактный ключ образа: по нему видно, нужно ли пересобирать одежду. */
export function lookKeyOf(look){return OUTFIT_SLOT_ORDER.map((slot)=>`${slot}:${(look&&look[slot])||'-'}`).join('|');}

/** Образ игрока лежит в data-look соответствующей сцены (JSON). */
function normalizeLookForStage(stage){
  try { return normalizeLook(JSON.parse(stage.dataset.look||'{}')); } catch(_) { return normalizeLook({}); }
}

export function disposeObject(object) {
  object.traverse((node)=>{ if(node.geometry)node.geometry.dispose(); if(node.material)for(const mat of Array.isArray(node.material)?node.material:[node.material])mat.dispose(); });
}

// Огонь лидера освещает фигуру: по бокам стоят мерцающие тёплые источники света
// (как настоящее пламя у краёв карточки). Края фигуры, одежда и голова
// загораются оранжевыми отсветами, яркость и оттенок живут как у огня.
const FIRE_LIGHT_SPOTS=[[-1.55,.55,.35,0],[-1.45,1.95,.25,1.7],[1.55,.55,.35,3.1],[1.45,1.95,.25,4.6]];
function fireFlicker(time,seed){return .62+.16*Math.sin(time*9.3+seed)+.11*Math.sin(time*15.7+seed*2.3)+.07*Math.sin(time*23.1+seed*.7)+.05*Math.sin(time*4.1+seed*1.9);}
function updateLeaderFireLight(model,time){
  if(!model.fire&&!model.fireLights)return;
  if(!model.fireLights){
    model.fireLights=FIRE_LIGHT_SPOTS.map(([x,y,z,seed])=>{const light=new THREE.PointLight('#ff8a2a',0,6,2);light.position.set(x,y,z);light.userData.seed=seed;model.scene.add(light);return light;});
    model.fireLevel=0;
  }
  model.fireLevel+=((model.fire?1:0)-model.fireLevel)*.12;
  for(const light of model.fireLights){
    const seed=light.userData.seed,flicker=fireFlicker(time,seed);
    light.intensity=model.fireLevel*7.5*flicker;
    light.color.setRGB(1,.42+.16*flicker,.10+.06*Math.sin(time*11+seed));
  }
}

export class AvatarStageManager {
  constructor() {
    this.renderer=null; this.canvas=null; this.row=null; this.models=new Map(); this.disabled=false; this.lastFrame=0; this.lastWidth=0; this.lastHeight=0;
    this.pointer={x:window.innerWidth*.5,y:window.innerHeight*.45};
    this._animate=this._animate.bind(this); this._pointerMove=this._pointerMove.bind(this);
    window.addEventListener('pointermove',this._pointerMove,{passive:true});
    this.frameHandle=requestAnimationFrame(this._animate);
    this.onContextLost=(event)=>{event.preventDefault();this.disabled=true;this.canvas?.classList.add('avatar-3d-unavailable');this.row?.querySelectorAll('.avatar-3d-ready').forEach((stage)=>stage.classList.remove('avatar-3d-ready'));};
  }
  _pointerMove(event) { this.pointer.x=event.clientX; this.pointer.y=event.clientY; }
  _ensureRenderer(row) {
    if(this.disabled||this.renderer)return Boolean(this.renderer);
    try {
      this.canvas=document.createElement('canvas'); this.canvas.className='player-avatars-canvas'; this.canvas.setAttribute('aria-hidden','true'); this.canvas.addEventListener('webglcontextlost',this.onContextLost,false);
      this.renderer=new THREE.WebGLRenderer({canvas:this.canvas,alpha:true,antialias:true,powerPreference:'low-power',premultipliedAlpha:true});
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5)); this.renderer.setClearColor(0x000000,0); this.renderer.outputColorSpace=THREE.SRGBColorSpace;
      this.renderer.toneMapping=THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure=1.12; this.renderer.shadowMap.enabled=false; this.renderer.autoClear=false;
      row.appendChild(this.canvas); return true;
    } catch(error) { console.warn('3D-аватары недоступны; показаны портреты:',error); this.disabled=true; this.canvas?.classList.add('avatar-3d-unavailable'); return false; }
  }
  _bindRotation(stage,id) {
    if(stage.dataset.rotatable!=='true'||stage.dataset.rotationBound==='true')return;
    stage.dataset.rotationBound='true';
    stage.addEventListener('pointerdown',(event)=>{
      if(event.pointerType==='mouse'&&event.button!==0)return;
      const model=this.models.get(id); if(!model)return; if(event.pointerType==='mouse')event.preventDefault(); model.dragging=true; model.dragStartX=event.clientX; model.dragStartYaw=model.dragYaw; stage.classList.add('is-dragging');
      try{stage.setPointerCapture(event.pointerId);}catch(_){}
    });
    stage.addEventListener('pointermove',(event)=>{
      const model=this.models.get(id); if(!model?.dragging)return;
      model.dragYaw=model.dragStartYaw+(event.clientX-model.dragStartX)*.012;
    });
    const end=(event)=>{const model=this.models.get(id);if(model)model.dragging=false;stage.classList.remove('is-dragging');try{stage.releasePointerCapture(event.pointerId);}catch(_){}};
    stage.addEventListener('pointerup',end); stage.addEventListener('pointercancel',end); stage.addEventListener('lostpointercapture',end);
  }
  sync(row) {
    if(!row||!row.isConnected){this.row=null;this.canvas?.remove();for(const model of this.models.values()){this.sceneRemove(model);disposeObject(model.avatar.root);}this.models.clear();return;}
    this.row=row; const stages=[...row.querySelectorAll('[data-avatar-stage]')]; if(!stages.length||!this._ensureRenderer(row))return;
    if(this.canvas.parentElement!==row)row.appendChild(this.canvas); const liveIds=new Set();
    for(const stage of stages){
      const id=stage.dataset.playerId; liveIds.add(id); const speciesKey=(stage.dataset.avatar||'').match(/animal-([a-z]+)\./i)?.[1]||'fox';
      const color=/^#[0-9a-f]{6}$/i.test(stage.dataset.color||'')?stage.dataset.color:'#f5c451'; let model=this.models.get(id);
      const look=normalizeLookForStage(stage);
      const key=lookKeyOf(look);
      if(!model||model.speciesKey!==speciesKey||model.accentColor.toLowerCase()!==color.toLowerCase()){
        if(model){this.sceneRemove(model);disposeObject(model.avatar.root);} model=createScene(speciesKey,color,look); this.models.set(id,model);
      } else if(model.lookKey!==key){
        // Образ поменяли в редакторе — пересобираем только одежду, без перезагрузки модели.
        applyOutfit(model.avatar,model.outfitGroups,look,color); model.lookKey=key;
      }
      const score=Number(stage.dataset.score)||0; if(model.previousScore!==null&&score>model.previousScore)model.cheerUntil=performance.now()+1100;
      model.previousScore=score; model.answering=stage.dataset.answering==='true'; model.fire=stage.dataset.leaderFire==='true'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches; this._bindRotation(stage,id); if(model.avatar.texture?.userData?.ready)stage.classList.add('avatar-3d-ready');
    }
    for(const [id,model] of this.models)if(!liveIds.has(id)){this.sceneRemove(model);disposeObject(model.avatar.root);this.models.delete(id);}
  }
  sceneRemove(model){model.scene.remove(model.avatar.root);}
  _animate(now) {
    this.frameHandle=requestAnimationFrame(this._animate);
    if(!this.renderer||this.disabled||document.hidden||now-this.lastFrame<30||!this.row?.isConnected)return;
    this.lastFrame=now; const rowRect=this.row.getBoundingClientRect(),width=Math.max(1,Math.round(rowRect.width)),height=Math.max(1,Math.round(rowRect.height));
    if(this.lastWidth!==width||this.lastHeight!==height){this.renderer.setSize(width,height,false);this.lastWidth=width;this.lastHeight=height;}
    this.canvas.style.width=`${width}px`;this.canvas.style.height=`${height}px`;this.renderer.setScissorTest(false);this.renderer.clear(true,true,true);this.renderer.setScissorTest(true);
    const time=now*.001,avatarMasks=[];
    for(const stage of this.row.querySelectorAll('[data-avatar-stage]')){
      const model=this.models.get(stage.dataset.playerId);if(!model)continue;if(model.avatar.texture?.userData?.ready)stage.classList.add('avatar-3d-ready');const rect=stage.getBoundingClientRect();
      const x=Math.round(rect.left-rowRect.left),top=Math.round(rect.top-rowRect.top),w=Math.max(1,Math.round(rect.width)),h=Math.max(1,Math.round(rect.height));
      // Фигура в полный рост: обрезаем только по прямоугольнику сцены, без круга.
      const feather=Math.min(14,Math.max(6,Math.round(h*.06)));
      avatarMasks.push(`linear-gradient(to bottom, #fff calc(100% - ${feather}px), transparent 100%)`);
      if(rect.bottom<0||rect.top>window.innerHeight||rect.width<8||rect.height<8)continue;const y=height-top-h;
      this.renderer.setViewport(x,y,w,h);this.renderer.setScissor(x,y,w,h);
      // Рамка под пропорции подиума: в узких карточках фигура не обрезается.
      const aspect=w/h;
      const target=model.cameraTarget;
      // В узкой карточке отъезжаем, а не расширяем объектив: фигура целиком и без искажений.
      const needed=aspect<1?1/Math.max(.5,aspect):1;
      model.camera.position.copy(model.cameraOffset).multiplyScalar(needed).add(target);
      model.camera.lookAt(target);
      model.camera.aspect=aspect;
      model.camera.fov=30;
      model.camera.updateProjectionMatrix();
      const dx=(this.pointer.x-(rect.left+rect.width*.5))/(window.innerWidth*.48),dy=(this.pointer.y-(rect.top+rect.height*.5))/(window.innerHeight*.48);
      model.targetLookX=clamp(dx,-1,1);model.targetLookY=clamp(-dy,-1,1);model.lookX+=(model.targetLookX-model.lookX)*.12;model.lookY+=(model.targetLookY-model.lookY)*.12;
      const bob=Math.sin(time*2.1+model.phase)*.035;model.avatar.body.position.y=bob;
      model.avatar.root.rotation.y=model.dragYaw+Math.sin(time*.55+model.phase)*.035+model.lookX*.07;
      model.avatar.head.rotation.y=model.lookX*.34;model.avatar.head.rotation.x=-model.lookY*.19+Math.sin(time*.85+model.phase)*.018;
      for(const eye of model.avatar.eyes){eye.iris.position.x=eye.baseX+model.lookX*.040;eye.iris.position.y=eye.baseY+model.lookY*.040;}
    model.avatar.leftArm.rotation.z=-.12+Math.sin(time*1.7+model.phase)*.055;model.avatar.rightArm.rotation.z=.12+Math.sin(time*1.7+model.phase+1.4)*.055;
      if(model.answering){model.avatar.rightArm.rotation.z=-.72+Math.sin(time*4)*.1;model.avatar.root.rotation.z=Math.sin(time*2.8)*.018;}
      else if(now<model.cheerUntil){const progress=clamp((model.cheerUntil-now)/1100,0,1);model.avatar.rightArm.rotation.z=-1.15+progress*.36;model.avatar.leftArm.rotation.z=.55-progress*.35;model.avatar.root.rotation.z=Math.sin(time*7)*.045*progress;}
      else model.avatar.root.rotation.z=0;
      if(model.avatar.tail)model.avatar.tail.rotation.y=Math.sin(time*2.4+model.phase)*.20;
      updateLeaderFireLight(model,time);
      this.renderer.render(model.scene,model.camera);
    }
    const maskImage=avatarMasks.length?avatarMasks.join(','):'none';
    this.canvas.style.maskImage=maskImage;this.canvas.style.webkitMaskImage=maskImage;
    this.canvas.style.maskRepeat='no-repeat';this.canvas.style.webkitMaskRepeat='no-repeat';
    this.canvas.style.maskComposite='add';this.canvas.style.webkitMaskComposite='source-over';
    this.renderer.setScissorTest(false);
  }
}

// --- Фигура в полный рост и конструктор одежды -----------------------------
//
// Голова остаётся той же скульптурной головой животного, а всё ниже — тело,
// собранное из объёмных примитивов. Одежда и аксессуары — отдельные группы,
// которые пересобираются при смене образа (look), поэтому предметы садятся
// на любую фигуру: пропорции у всех двенадцати одинаковые.

export const BODY_METRICS = {
  headY: 2.19,        // центр головы
  headScale: 0.26,    // голова меньше, чем в портретном бюсте
  neckTop: 1.90,
  shoulderY: 1.84,
  chestY: 1.66,
  waistY: 1.34,
  hipY: 1.10,
  kneeY: 0.60,
  ankleY: 0.13,
  shoulderX: 0.27,
  hipX: 0.115
};

// Порядок решает, что рисуется поверх чего. Идентификаторы слотов совпадают
// с js/avatar-outfits.js (шея/очки/головной убор), чтобы образ доезжал как есть.
const OUTFIT_SLOT_ORDER = ['bottom', 'top', 'shoes', 'neck', 'eyewear', 'headwear'];

function clayMaterial(color, { metal = 0, roughness = 0.62, emissive = 0, opacity = 1 } = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness: metal,
    clearcoat: 0.35,
    clearcoatRoughness: 0.5,
    emissive: emissive ? new THREE.Color(color) : 0x000000,
    emissiveIntensity: emissive,
    transparent: opacity < 1,
    opacity
  });
}

function part(geometry, material) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/** Коробка со скруглёнными рёбрами — универсальный «кирпичик» пластилина. */
function roundedBox(w, h, d, radius = 0.06) {
  const geo = new THREE.BoxGeometry(w, h, d, 6, 6, 6);
  const pos = geo.attributes.position;
  const half = new THREE.Vector3(w / 2, h / 2, d / 2);
  const inner = new THREE.Vector3(half.x - radius, half.y - radius, half.z - radius);
  const v = new THREE.Vector3();
  const negInner = inner.clone().negate();
  const source = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    source.fromBufferAttribute(pos, i);
    // Направление «наружу» — до обрезки, иначе грань теряет знак.
    const dir = new THREE.Vector3(
      Math.sign(source.x) || 1,
      Math.sign(source.y) || 1,
      Math.sign(source.z) || 1
    );
    v.copy(source).clamp(negInner, inner).addScaledVector(dir, radius);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function limb(from, to, radius, material) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CapsuleGeometry(radius, Math.max(0.01, len - radius * 2), 8, 16);
  const mesh = part(geo, material);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

function sphere(radius, material, scale = [1, 1, 1]) {
  const mesh = part(new THREE.SphereGeometry(radius, 24, 18), material);
  mesh.scale.set(...scale);
  return mesh;
}

/** Тело в полный рост: ноги, торс, руки, шея и скульптурная голова. */
function buildBody(speciesKey, accentColor) {
  const palette = SPECIES[speciesKey] || SPECIES.fox;
  const fur = clayMaterial(palette.fur, { roughness: 0.72 });
  const furEdge = clayMaterial(palette.edge, { roughness: 0.68 });
  const belly = clayMaterial(new THREE.Color(palette.fur).lerp(new THREE.Color('#f4e9da'), 0.55), { roughness: 0.74 });

  const m = BODY_METRICS;
  const root = new THREE.Group();
  const body = new THREE.Group();      // «дыхание»
  const legs = new THREE.Group();
  const hips = new THREE.Group();
  const torso = new THREE.Group();
  const head = new THREE.Group();
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  root.add(body);
  body.add(legs, hips, torso);
  torso.add(head, leftArm, rightArm);

  // ноги
  for (const side of [-1, 1]) {
    const x = side * m.hipX;
    legs.add(limb([x, m.hipY + 0.02, 0], [x, m.kneeY, 0.015], 0.118, fur));
    legs.add(limb([x, m.kneeY, 0.015], [x, m.ankleY, 0], 0.098, fur));
    const foot = part(roundedBox(0.19, 0.10, 0.32, 0.045), furEdge);
    foot.position.set(x, 0.075, 0.075);
    legs.add(foot);
  }

  // бёдра
  hips.position.y = m.hipY;
  const pelvis = sphere(0.20, fur, [1.0, 0.66, 0.80]);
  pelvis.position.set(0, 0.02, 0);
  hips.add(pelvis);

  // торс: грудь шире, талия уже — читается фигура, а не шар
  torso.position.y = m.waistY;
  const chest = sphere(0.215, fur, [1.06, 1.12, 0.78]);
  chest.position.set(0, 0.30, 0);
  const waist = sphere(0.175, fur, [0.98, 0.78, 0.76]);
  waist.position.set(0, 0.06, 0);
  const tummy = sphere(0.135, belly, [0.94, 1.15, 0.55]);
  tummy.position.set(0, 0.15, 0.10);
  torso.add(chest, waist, tummy);
  for (const side of [-1, 1]) {
    const shoulder = sphere(0.105, fur);
    shoulder.position.set(side * (m.shoulderX - 0.03), 0.44, 0);
    torso.add(shoulder);
  }
  // шея
  torso.add(limb([0, 0.48, 0], [0, m.neckTop - m.waistY, 0], 0.072, fur));

  // голова: скульптурный бюст в масштабе фигуры
  const sculpt = new THREE.Group();
  sculpt.scale.setScalar(m.headScale);
  const texture = sculptedSilhouette(sculpt, speciesKey);
  head.add(sculpt);
  head.position.set(0, m.headY - m.waistY, 0);

  // руки
  leftArm.position.set(-m.shoulderX, m.shoulderY - m.waistY, 0);
  rightArm.position.set(m.shoulderX, m.shoulderY - m.waistY, 0);
  for (const arm of [leftArm, rightArm]) {
    const side = arm === leftArm ? -1 : 1;
    arm.add(limb([0, 0, 0], [side * 0.02, -0.40, 0.02], 0.078, fur));
    arm.add(limb([side * 0.02, -0.40, 0.02], [side * 0.03, -0.70, 0.05], 0.064, fur));
    const paw = sphere(0.076, furEdge, [1, 1.1, 0.9]);
    paw.position.set(side * 0.03, -0.74, 0.06);
    arm.add(paw);
  }

  const outline = new THREE.Group();
  root.add(outline);

  return { root, body, legs, hips, torso, head, leftArm, rightArm, tail: null, eyes: [], mouth: null, texture, speciesKey, outfitRoot: outline, accentColor };
}

/** Собирает детали образа в группы по слотам — их и переключаем. */
function buildOutfit(avatarRef, look, accentColor) {
  const groups = new Map();
  const make = (slotId) => {
    const group = new THREE.Group();
    group.name = `outfit-${slotId}`;
    avatarRef.outfitRoot.add(group);
    groups.set(slotId, group);
    return group;
  };
  for (const slot of OUTFIT_SLOT_ORDER) make(slot);
  applyOutfit(avatarRef, groups, look, accentColor);
  return groups;
}

function clearGroup(group) {
  for (const child of [...group.children]) {
    group.remove(child);
    disposeObject(child);
  }
}

/**
 * Пересобирает одежду под текущий образ. Вызывается и при смене образа в
 * редакторе (без пересоздания сцены), и при первом появлении игрока.
 */
export function applyOutfit(avatarRef, groups, look, accentColor = '#f5c451') {
  const m = BODY_METRICS;
  const safeLook = look || {};
  for (const [slotId, group] of groups) {
    clearGroup(group);
    const item = OUTFIT_ITEM_BY_ID[slotId]?.[safeLook[slotId]];
    if (!item) continue;
    const material = clayMaterial(item.color, {
      metal: item.shape === 'chain' || item.shape === 'medal' || item.shape === 'crown' ? 0.85 : 0,
      roughness: item.shape === 'chain' || item.shape === 'crown' ? 0.28 : 0.6,
      emissive: item.shape === 'visor' ? 0.35 : 0
    });
    const edgeMaterial = clayMaterial(new THREE.Color(item.color).multiplyScalar(0.6), { roughness: 0.55 });
    OUTFIT_BUILDERS[slotId]?.(group, item, material, edgeMaterial, safeLook, accentColor, m);
  }
  void avatarRef;
}

const OUTFIT_BUILDERS = {};

/** Регистрация каталога предметов одежды (см. js/avatar-outfits.js). */
export function registerOutfitCatalog(catalog) {
  const table = {};
  for (const [slotId, items] of Object.entries(catalog)) {
    table[slotId] = Object.fromEntries(items.map((item) => [item.id, item]));
  }
  return table;
}

// --- Детали одежды --------------------------------------------------------

OUTFIT_BUILDERS.bottom = (group, item, mat, edge, look, accent, m) => {
  const legTop = m.hipY + 0.02;
  if (item.shape === 'skirt') {
    const skirt = part(new THREE.CylinderGeometry(0.20, 0.30, 0.46, 22, 1, true), mat);
    skirt.material.side = THREE.DoubleSide;
    skirt.position.y = m.hipY - 0.08;
    group.add(skirt);
    for (let i = 0; i < 10; i++) {
      const pleat = part(new THREE.BoxGeometry(0.012, 0.44, 0.02), edge);
      const a = (i / 10) * Math.PI * 2;
      pleat.position.set(Math.sin(a) * 0.26, m.hipY - 0.08, Math.cos(a) * 0.26);
      pleat.rotation.y = a;
      group.add(pleat);
    }
    return;
  }
  const shorts = item.shape === 'shorts';
  const legEnd = shorts ? m.kneeY + 0.16 : m.ankleY + 0.10;
  for (const side of [-1, 1]) {
    const x = side * m.hipX;
    group.add(limb([x, legTop, 0], [x, legEnd, 0.01], shorts ? 0.135 : 0.115, mat));
    const cuff = part(new THREE.TorusGeometry(shorts ? 0.125 : 0.108, 0.022, 8, 20), edge);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(x, legEnd, 0.01);
    group.add(cuff);
  }
  const seatMesh = sphere(0.225, mat, [1.0, 0.78, 0.84]);
  seatMesh.position.y = m.hipY + 0.12;
  group.add(seatMesh);
  if (item.shape === 'overalls') {
    for (const side of [-1, 1]) {
      const strap = part(new THREE.BoxGeometry(0.055, 0.62, 0.035), mat);
      strap.position.set(side * 0.13, m.waistY + 0.34, 0.115);
      strap.rotation.z = side * 0.06;
      group.add(strap);
    }
    const bib = roundedBox(0.30, 0.26, 0.08, 0.03);
    const bibMesh = part(bib, mat);
    bibMesh.position.set(0, m.waistY + 0.18, 0.13);
    group.add(bibMesh);
  }
};

OUTFIT_BUILDERS.top = (group, item, mat, edge, look, accent, m) => {
  const long = ['hoodie', 'jacket', 'sweater', 'shirt'].includes(item.shape);
  const torsoH = m.shoulderY - m.waistY + 0.42;
  // Ткань повторяет тело: два мягких объёма (грудь и живот) плюс подол.
  const chestShell = sphere(0.275, mat, [0.94, 1.02, 0.86]);
  chestShell.position.y = m.waistY + 0.32;
  const bellyShell = sphere(0.245, mat, [0.95, 0.88, 0.86]);
  bellyShell.position.y = m.waistY + 0.04;
  const hemShell = part(new THREE.CylinderGeometry(0.235, 0.25, 0.10, 22), mat);
  hemShell.position.y = m.waistY - 0.04;
  group.add(chestShell, bellyShell, hemShell);
  // ворот
  const collar = part(new THREE.TorusGeometry(0.115, 0.038, 10, 24), edge);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = m.shoulderY + 0.12;
  group.add(collar);
  if (item.shape === 'hoodie') {
    const hood = sphere(0.20, mat, [1.05, 0.75, 0.85]);
    hood.position.set(0, m.shoulderY + 0.24, -0.06);
    group.add(hood);
    const pocket = part(roundedBox(0.24, 0.11, 0.045, 0.022), edge);
    pocket.position.set(0, m.waistY - 0.02, 0.215);
    group.add(pocket);
    for (const side of [-1, 1]) {
      const cord = part(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6), clayMaterial('#f7f3ea'));
      cord.position.set(side * 0.05, m.shoulderY - 0.02, 0.22);
      group.add(cord);
    }
  }
  if (item.shape === 'jacket') {
    // лацканы и полы
    for (const side of [-1, 1]) {
      const lapel = part(new THREE.BoxGeometry(0.07, 0.30, 0.03), edge);
      lapel.position.set(side * 0.09, m.shoulderY - 0.06, 0.225);
      lapel.rotation.z = side * 0.24;
      group.add(lapel);
    }
    const shirt = part(new THREE.BoxGeometry(0.13, torsoH - 0.14, 0.02), clayMaterial(item.id === 'suit-jacket' ? '#f7f5ef' : '#e9eef2'));
    shirt.position.set(0, m.waistY + torsoH / 2 - 0.14, 0.222);
    group.add(shirt);
  }
  if (item.shape === 'shirt' || item.shape === 'sweater') {
    // планка и пуговицы
    const placket = part(new THREE.BoxGeometry(0.05, torsoH - 0.16, 0.02), edge);
    placket.position.set(0, m.waistY + torsoH / 2 - 0.16, 0.224);
    group.add(placket);
    for (let i = 0; i < 4; i++) {
      const btn = sphere(0.017, clayMaterial('#f7f3ea'));
      btn.position.set(0, m.waistY + 0.16 + i * 0.15, 0.232);
      group.add(btn);
    }
  }
  // рукава
  const shoulderY = m.shoulderY;
  for (const side of [-1, 1]) {
    const start = [side * m.shoulderX, shoulderY, 0];
    const elbow = [side * (m.shoulderX + 0.04), shoulderY - 0.42, 0.02];
    const wrist = [side * (m.shoulderX + 0.07), shoulderY - 0.70, 0.05];
    group.add(limb(start, elbow, 0.098, mat));
    if (long) group.add(limb(elbow, wrist, 0.082, mat));
  }
};

OUTFIT_BUILDERS.shoes = (group, item, mat, edge, look, accent, m) => {
  for (const side of [-1, 1]) {
    const x = side * m.hipX;
    const kind = item.shape;
    if (kind === 'boot') {
      group.add(limb([x, m.ankleY + 0.16, 0], [x, m.ankleY - 0.02, 0.01], 0.105, mat));
      const sole = part(roundedBox(0.20, 0.07, 0.34, 0.03), edge);
      sole.position.set(x, 0.035, 0.07);
      group.add(sole);
    } else if (kind === 'sandal') {
      const sole = part(roundedBox(0.19, 0.045, 0.33, 0.02), mat);
      sole.position.set(x, 0.03, 0.07);
      group.add(sole);
      const strap = part(new THREE.TorusGeometry(0.095, 0.018, 8, 16, Math.PI), mat);
      strap.rotation.set(Math.PI / 2, 0, 0);
      strap.position.set(x, 0.075, 0.05);
      group.add(strap);
    } else if (kind === 'skate') {
      const boot = part(roundedBox(0.18, 0.14, 0.30, 0.04), mat);
      boot.position.set(x, 0.10, 0.06);
      group.add(boot);
      for (let i = 0; i < 4; i++) {
        const wheel = part(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 12), clayMaterial('#2a2a32', { roughness: 0.4 }));
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x + (i < 2 ? -0.06 : 0.06), 0.035, 0.02 + (i % 2) * 0.16);
        group.add(wheel);
      }
    } else if (kind === 'slipper') {
      const body = sphere(0.13, mat, [0.75, 0.42, 1.25]);
      body.position.set(x, 0.06, 0.07);
      group.add(body);
    } else {
      const boot = part(roundedBox(0.185, 0.13, 0.31, 0.05), mat);
      boot.position.set(x, 0.085, 0.06);
      group.add(boot);
      const sole = part(roundedBox(0.20, 0.045, 0.33, 0.02), clayMaterial('#f7f4ec'));
      sole.position.set(x, 0.025, 0.07);
      group.add(sole);
    }
  }
};

OUTFIT_BUILDERS.eyewear = (group, item, mat, edge, look, accent, m) => {
  const y = m.headY + 0.06;
  const z = 0.135;
  const kind = item.shape;
  if (kind === 'visor') {
    const band = part(new THREE.CylinderGeometry(0.235, 0.235, 0.10, 24, 1, true, -1.15, 2.30), mat);
    band.material.side = THREE.DoubleSide;
    band.position.set(0, y, -0.02);
    group.add(band);
    const glow = part(new THREE.CylinderGeometry(0.238, 0.238, 0.035, 24, 1, true, -1.0, 2.0), clayMaterial('#a8ffff', { emissive: 0.9, roughness: 0.2 }));
    glow.material.side = THREE.DoubleSide;
    glow.position.set(0, y, -0.02);
    group.add(glow);
    return;
  }
  if (kind === 'goggles') {
    const band = part(new THREE.TorusGeometry(0.225, 0.045, 10, 26), edge);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, y, -0.01);
    group.add(band);
    const lens = sphere(0.195, mat, [1.0, 0.55, 0.9]);
    lens.position.set(0, y, 0.04);
    group.add(lens);
    return;
  }
  if (kind === 'monocle') {
    const ring = part(new THREE.TorusGeometry(0.062, 0.011, 8, 20), mat);
    ring.position.set(0.10, y + 0.005, z);
    group.add(ring);
    const glass = sphere(0.058, clayMaterial('#dff3ff', { opacity: 0.35, roughness: 0.15 }), [1, 1, 0.25]);
    glass.position.set(0.10, y + 0.005, z);
    group.add(glass);
    const chainLink = part(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 5), mat);
    chainLink.position.set(0.14, y - 0.09, z - 0.03);
    chainLink.rotation.z = 0.35;
    group.add(chainLink);
    return;
  }
  for (const side of [-1, 1]) {
    const lensMat = item.shape === 'aviator' || item.shape === 'round' ? clayMaterial('#cfe4ff', { opacity: 0.55, roughness: 0.18 }) : mat;
    if (kind === 'round') {
      const ring = part(new THREE.TorusGeometry(0.070, 0.012, 8, 22), mat);
      ring.position.set(side * 0.095, y, z);
      group.add(ring);
    }
    const lens = sphere(0.072, lensMat, [1.15, 0.85, 0.35]);
    lens.position.set(side * 0.095, y, z);
    group.add(lens);
  }
  const bridge = part(new THREE.BoxGeometry(0.06, 0.014, 0.014), edge);
  bridge.position.set(0, y + 0.01, z);
  group.add(bridge);
  for (const side of [-1, 1]) {
    const temple = part(new THREE.BoxGeometry(0.014, 0.014, 0.16), edge);
    temple.position.set(side * 0.165, y + 0.02, z - 0.07);
    group.add(temple);
  }
};

OUTFIT_BUILDERS.headwear = (group, item, mat, edge, look, accent, m) => {
  const y = m.headY + 0.30;
  const kind = item.shape;
  if (kind === 'headphones') {
    const band = part(new THREE.TorusGeometry(0.245, 0.032, 10, 26, Math.PI), mat);
    band.position.set(0, y - 0.02, 0);
    group.add(band);
    for (const side of [-1, 1]) {
      const cup = part(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 18), mat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.245, y - 0.06, 0);
      group.add(cup);
    }
    return;
  }
  if (kind === 'crown') {
    const ring = part(new THREE.CylinderGeometry(0.185, 0.20, 0.09, 22, 1, true), mat);
    ring.material.side = THREE.DoubleSide;
    ring.position.y = y - 0.02;
    group.add(ring);
    for (let i = 0; i < 6; i++) {
      const spike = part(new THREE.ConeGeometry(0.035, 0.13, 4), mat);
      const a = (i / 6) * Math.PI * 2;
      spike.position.set(Math.sin(a) * 0.175, y + 0.08, Math.cos(a) * 0.175);
      group.add(spike);
    }
    return;
  }
  if (kind === 'tophat') {
    const brim = part(new THREE.CylinderGeometry(0.30, 0.30, 0.025, 26), mat);
    brim.position.y = y - 0.02;
    group.add(brim);
    const crown = part(new THREE.CylinderGeometry(0.165, 0.175, 0.34, 24), mat);
    crown.position.y = y + 0.16;
    group.add(crown);
    const band = part(new THREE.CylinderGeometry(0.178, 0.178, 0.05, 24), edge);
    band.position.y = y + 0.05;
    group.add(band);
    return;
  }
  if (kind === 'cowboy') {
    const brim = part(new THREE.CylinderGeometry(0.36, 0.38, 0.025, 28), mat);
    brim.position.y = y - 0.02;
    brim.scale.set(1, 1, 0.86);
    group.add(brim);
    const crown = part(new THREE.CylinderGeometry(0.16, 0.19, 0.20, 22), mat);
    crown.position.y = y + 0.09;
    group.add(crown);
    const band = part(new THREE.CylinderGeometry(0.192, 0.192, 0.04, 22), edge);
    band.position.y = y + 0.03;
    group.add(band);
    return;
  }
  if (kind === 'bucket') {
    const brim = part(new THREE.CylinderGeometry(0.30, 0.32, 0.02, 26), mat);
    brim.position.y = y - 0.03;
    group.add(brim);
    const crown = part(new THREE.CylinderGeometry(0.17, 0.20, 0.17, 22), mat);
    crown.position.y = y + 0.06;
    group.add(crown);
    return;
  }
  if (kind === 'beanie') {
    const dome = sphere(0.20, mat, [1.02, 0.85, 1.02]);
    dome.position.y = y + 0.03;
    group.add(dome);
    const fold = part(new THREE.CylinderGeometry(0.205, 0.205, 0.07, 22), edge);
    fold.position.y = y - 0.05;
    group.add(fold);
    const pom = sphere(0.055, edge);
    pom.position.y = y + 0.20;
    group.add(pom);
    return;
  }
  // кепка
  const dome = sphere(0.19, mat, [1.02, 0.78, 1.02]);
  dome.position.y = y + 0.015;
  group.add(dome);
  const visor = part(new THREE.CylinderGeometry(0.24, 0.24, 0.018, 24, 1, false, -1.1, 2.2), edge);
  visor.position.set(0, y - 0.055, 0.06);
  visor.rotation.x = -0.13;
  group.add(visor);
};

OUTFIT_BUILDERS.neck = (group, item, mat, edge, look, accent, m) => {
  const kind = item.shape;
  if (kind === 'scarf') {
    const wrap = part(new THREE.TorusGeometry(0.125, 0.055, 10, 24), mat);
    wrap.rotation.x = Math.PI / 2;
    wrap.position.y = m.shoulderY + 0.14;
    group.add(wrap);
    const tail = part(roundedBox(0.11, 0.42, 0.05, 0.025), mat);
    tail.position.set(0.10, m.shoulderY - 0.12, 0.13);
    tail.rotation.z = 0.12;
    group.add(tail);
    return;
  }
  if (kind === 'bowtie') {
    for (const side of [-1, 1]) {
      const wing = part(new THREE.ConeGeometry(0.065, 0.12, 10), mat);
      wing.rotation.z = side * Math.PI / 2;
      wing.position.set(side * 0.06, m.shoulderY + 0.10, 0.17);
      group.add(wing);
    }
    const knot = sphere(0.035, edge);
    knot.position.set(0, m.shoulderY + 0.10, 0.175);
    group.add(knot);
    return;
  }
  // цепочка по груди
  const radius = kind === 'pendant' ? 0.14 : 0.16;
  const beads = 16;
  for (let i = 0; i <= beads; i++) {
    const t = i / beads;
    const angle = Math.PI * (0.12 + t * 0.76);
    const bead = sphere(kind === 'chain' ? 0.026 : 0.019, mat);
    bead.position.set(
      Math.cos(angle) * radius * 1.25,
      m.shoulderY + 0.08 - Math.sin(angle) * radius * 0.95,
      0.11 + Math.sin(angle) * 0.05
    );
    group.add(bead);
  }
  if (kind === 'pendant' || kind === 'medal') {
    const pendant = part(new THREE.OctahedronGeometry(0.05, 0), mat);
    pendant.position.set(0, m.shoulderY - 0.16, 0.16);
    group.add(pendant);
    if (kind === 'medal') {
      for (const side of [-1, 1]) {
        const ribbon = part(new THREE.BoxGeometry(0.035, 0.20, 0.012), edge);
        ribbon.position.set(side * 0.03, m.shoulderY - 0.02, 0.145);
        ribbon.rotation.z = side * 0.3;
        group.add(ribbon);
      }
    }
  }
};
