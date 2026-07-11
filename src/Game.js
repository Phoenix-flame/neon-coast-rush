import * as THREE from 'three';
import { Track } from './Track.js?v=1.6.0';
import { Car } from './Car.js?v=1.6.0';
import { AICar } from './AICar.js?v=1.6.0';
import { InputManager } from './InputManager.js?v=1.6.0';
import { CameraController } from './CameraController.js?v=1.6.0';
import { AudioManager } from './AudioManager.js?v=1.6.0';
import { EffectsManager } from './EffectsManager.js?v=1.6.0';

const $=(id)=>document.getElementById(id);
const DRIVER_NAMES=['YOU','VEX','NOVA','KITE','ORBIT','RUSH'];
const COLORS=[0x19d9ff,0xff345f,0xffb026,0x9b5cff,0x42ed83,0xf1f5f7];

export class Game {
  constructor(container) {
    if (!(container instanceof HTMLElement)) {
      throw new TypeError('Game requires a valid HTML container element. Expected #game-root.');
    }
    this.container=container;this.state='loading';this.quality='medium';this.settingsWasPaused=false;
    this.input=new InputManager();this.audio=new AudioManager();this.clock=new THREE.Clock();this.cars=[];
    this.raceTime=0;this.countdown=0;this.lastCountdown=4;this.timeScale=1;this.slowMotionTimer=0;
    this.drift={current:0,total:0,combo:1,cooldown:0};this.airStart=0;this.nearMissCooldown=0;this.messageTimer=0;
    this.fps={frames:0,time:0,value:60};this.debug=false;this.wasNitroActive=false;this.settings={cameraShake:.7,sensitivity:1,difficulty:1.05};
    this.boundLoop=this.loop.bind(this);this.boundResize=this.resize.bind(this);
  }

  async initialize() {
    if(!window.WebGLRenderingContext)throw new Error('WebGL is not supported by this browser.');
    try{this.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});}catch(error){throw new Error('WebGL could not create a rendering context.');}
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));this.renderer.setSize(innerWidth,innerHeight);this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.12;this.container.replaceChildren(this.renderer.domElement);
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0xf08a74);this.scene.fog=new THREE.FogExp2(0xc26f7d,.00235);
    this.camera=new THREE.PerspectiveCamera(60,innerWidth/innerHeight,.12,850);
    this.addLighting();this.track=new Track(this.scene,this.quality);this.effects=new EffectsManager(this.scene,this.quality);this.createCars();
    this.cameraController=new CameraController(this.camera);this.cameraController.reset(this.player);
    this.input.initialize();this.createRpmBars();this.drawMinimap();
    window.addEventListener('resize',this.boundResize);document.addEventListener('visibilitychange',()=>{if(document.hidden&&['racing','countdown'].includes(this.state))this.pause();});
    this.state='menu';this.clock.start();requestAnimationFrame(this.boundLoop);
  }

  addLighting() {
    const hemi=new THREE.HemisphereLight(0xffc7b5,0x244353,2.3);this.scene.add(hemi);
    const sun=new THREE.DirectionalLight(0xffd0a4,3.1);sun.position.set(-90,160,90);sun.castShadow=true;sun.shadow.mapSize.set(1536,1536);sun.shadow.camera.left=-380;sun.shadow.camera.right=380;sun.shadow.camera.top=380;sun.shadow.camera.bottom=-380;sun.shadow.camera.far=650;sun.shadow.bias=-.00025;this.scene.add(sun);this.sun=sun;
    const sunDisc=new THREE.Mesh(new THREE.SphereGeometry(13,16,12),new THREE.MeshBasicMaterial({color:0xffd38b}));sunDisc.position.set(-205,95,-310);this.scene.add(sunDisc);
  }

  createCars() {
    for(let i=0;i<6;i++){
      const options={name:DRIVER_NAMES[i],color:COLORS[i],isPlayer:i===0,skill:i===0?1:.94+i*.02,personality:.2+i*.14,laneOffset:(i%3-1)*2.1,difficulty:this.settings.difficulty};
      const car=i===0?new Car(this.scene,this.track,this.effects,options):new AICar(this.scene,this.track,this.effects,options);
      car.onEvent=(type,data)=>this.handleCarEvent(type,data);car.reset(this.track.getStartTransform(i));this.cars.push(car);
    }
    this.player=this.cars[0];
  }

  startRace() {
    this.audio.start();this.audio.setPaused(false);this.resetRaceState();this.state='countdown';this.countdown=3.8;this.lastCountdown=4;
    $('start-menu').classList.add('hidden');$('results-menu').classList.add('hidden');$('pause-menu').classList.add('hidden');$('hud').classList.remove('hidden');
    $('touch-controls').classList.add('game-active');this.input.clear();this.showMessage('GET READY');
  }

  resetRaceState() {
    this.raceTime=0;this.drift={current:0,total:0,combo:1,cooldown:0};this.airStart=0;this.nearMissCooldown=0;this.slowMotionTimer=0;this.timeScale=1;this.wasNitroActive=false;
    this.cars.forEach((car,i)=>{car.reset(this.track.getStartTransform(i));car.race={lap:0,nextCheckpoint:1,lastProgress:0,progress:0,finished:false,finishTime:0,lapStart:0,bestLap:Infinity,currentLap:0};car.nitro=i===0?72:55+Math.random()*30;});
    this.cameraController.reset(this.player);this.updateHUD();
  }

  restartRace(){this.audio.play('ui');this.startRace();}
  pause(){if(!['racing','countdown'].includes(this.state))return;this.previousState=this.state;this.state='paused';this.audio.setPaused(true);this.input.clear();$('pause-menu').classList.remove('hidden');$('touch-controls').classList.remove('game-active');}
  resume(){if(this.state!=='paused')return;this.audio.start();this.audio.setPaused(false);this.state=this.previousState==='countdown'?'countdown':'racing';this.clock.getDelta();$('pause-menu').classList.add('hidden');$('touch-controls').classList.add('game-active');}
  quitToMenu(){this.state='menu';this.audio.setPaused(true);this.input.clear();$('pause-menu').classList.add('hidden');$('results-menu').classList.add('hidden');$('hud').classList.add('hidden');$('touch-controls').classList.remove('game-active');$('start-menu').classList.remove('hidden');}

  update(dt,elapsed) {
    if(this.input.consume('Escape')){if(this.state==='paused')this.resume();else this.pause();}
    if(this.input.consume('KeyC')&&['racing','countdown'].includes(this.state))this.showMessage(this.cameraController.nextMode());
    if(this.input.consume('KeyR')&&['racing','countdown'].includes(this.state))this.resetCar(this.player,true);
    if(this.state==='paused'){this.input.endFrame();return;}
    if(this.slowMotionTimer>0){this.slowMotionTimer-=dt;this.timeScale=.38;}else this.timeScale+=(1-this.timeScale)*(1-Math.exp(-dt*10));
    const gameDt=dt*this.timeScale;
    this.track.update(gameDt,elapsed,this.player.position);this.effects.update(gameDt);
    if(this.state==='menu'){this.updateMenuCamera(elapsed,dt);this.input.endFrame();return;}
    if(this.state==='countdown')this.updateCountdown(dt);
    const active=this.state==='racing';
    const playerControls=active?this.input.getControls():{throttle:0,brake:0,steer:0,handbrake:false,nitro:false};
    playerControls.steer*=this.settings.sensitivity;
    if(active){
      this.player.update(gameDt,playerControls,this.cars);
      if(this.player.nitroActive&&!this.wasNitroActive)this.audio.play('nitro');this.wasNitroActive=this.player.nitroActive;
      this.cars.slice(1).forEach(car=>car.updateAI(gameDt,this.cars));
      this.resolveCarCollisions();
    }else{
      this.cars.forEach(car=>{car.velocity.set(0,0,0);car.speed=0;car.lateralSpeed=0;car.gear='N';car.nitroActive=false;});
    }
    if(active){this.raceTime+=gameDt;this.cars.forEach(car=>this.updateRaceProgress(car));this.updateDrift(gameDt);this.updateBonuses(gameDt);}
    this.cameraController.update(dt,this.player);this.effects.setNitro(this.player.nitroActive,this.camera);
    this.audio.updateEngine(this.player.rpm,Math.min(1,Math.abs(this.player.speed)/65),this.player.nitroActive,this.player.drifting);
    this.updateHUD();this.input.endFrame();
  }

  updateCountdown(dt) {
    this.countdown-=dt;const number=Math.ceil(this.countdown);
    if(number!==this.lastCountdown&&number>0){this.lastCountdown=number;$('countdown').textContent=number;this.audio.play('countdown');}
    if(this.countdown<=0){this.state='racing';$('countdown').textContent='GO!';this.audio.play('go');setTimeout(()=>{if($('countdown'))$('countdown').textContent='';},650);this.cars.forEach(c=>c.race.lapStart=this.raceTime);}
  }

  resolveCarCollisions() {
    for(let i=0;i<this.cars.length;i++)for(let j=i+1;j<this.cars.length;j++){
      const a=this.cars[i],b=this.cars[j];
      if(a.race.finished||b.race.finished||Math.abs(a.position.y-b.position.y)>1.2)continue;
      const dx=a.position.x-b.position.x,dz=a.position.z-b.position.z;
      if(dx*dx+dz*dz>34)continue;

      let minOverlap=Infinity,nx=0,nz=0,separated=false;
      for(let axisIndex=0;axisIndex<4;axisIndex++){
        const axis=axisIndex===0?a.right:axisIndex===1?a.forward:axisIndex===2?b.right:b.forward;
        const projection=dx*axis.x+dz*axis.z;
        const radiusA=a.halfWidth*Math.abs(axis.dot(a.right))+a.halfLength*Math.abs(axis.dot(a.forward));
        const radiusB=b.halfWidth*Math.abs(axis.dot(b.right))+b.halfLength*Math.abs(axis.dot(b.forward));
        const overlap=radiusA+radiusB-Math.abs(projection);
        if(overlap<=0){separated=true;break;}
        if(overlap<minOverlap){minOverlap=overlap;const sign=projection>=0?1:-1;nx=axis.x*sign;nz=axis.z*sign;}
      }
      if(separated)continue;

      const correction=Math.min(minOverlap,1.2)*.52;
      a.position.x+=nx*correction;a.position.z+=nz*correction;
      b.position.x-=nx*correction;b.position.z-=nz*correction;
      const rvx=a.velocity.x-b.velocity.x,rvz=a.velocity.z-b.velocity.z,normalSpeed=rvx*nx+rvz*nz;
      if(normalSpeed>=0)continue;

      const impact=Math.abs(normalSpeed),restitution=.16+Math.min(.1,impact/80),impulse=-(1+restitution)*normalSpeed/(1/a.mass+1/b.mass);
      a.velocity.x+=nx*impulse/a.mass;a.velocity.z+=nz*impulse/a.mass;
      b.velocity.x-=nx*impulse/b.mass;b.velocity.z-=nz*impulse/b.mass;
      const tx=-nz,tz=nx,tangentSpeed=rvx*tx+rvz*tz;
      const friction=THREE.MathUtils.clamp(-tangentSpeed*.11,-impulse*.38,impulse*.38);
      a.velocity.x+=tx*friction/a.mass;a.velocity.z+=tz*friction/a.mass;
      b.velocity.x-=tx*friction/b.mass;b.velocity.z-=tz*friction/b.mass;

      const sideA=nx*a.right.x+nz*a.right.z,sideB=-nx*b.right.x-nz*b.right.z,strength=Math.min(1,impact/24);
      a.yawVelocity+=-sideA*impulse*.032;b.yawVelocity+=-sideB*impulse*.032;
      a.applyImpact(strength,sideA);b.applyImpact(strength,sideB);
      if(impact>1.6&&a.collisionCooldown<=0&&b.collisionCooldown<=0){
        const eventCar=a===this.player?a:b===this.player?b:a;
        const normal=new THREE.Vector3(eventCar===a?nx:-nx,0,eventCar===a?nz:-nz),position=a.position.clone().lerp(b.position,.5);
        this.handleCarEvent('collision',{car:eventCar,strength,position,normal});a.collisionCooldown=.3;b.collisionCooldown=.3;
      }
    }
  }

  updateRaceProgress(car) {
    const info=this.track.getTrackInfo(car.position),wrapped=car.race.lastProgress>.85&&info.progress<.15;car.race.progress=info.progress;
    const checkpoint=this.track.checkpoints[car.race.nextCheckpoint];
    if(checkpoint&&(car.position.distanceToSquared(checkpoint.position)<225||(car.race.nextCheckpoint===0&&wrapped))){
      if(car.race.nextCheckpoint===0){
        car.race.lap++;const lapTime=this.raceTime-car.race.lapStart;car.race.currentLap=lapTime;car.race.bestLap=Math.min(car.race.bestLap,lapTime);car.race.lapStart=this.raceTime;car.race.nextCheckpoint=1;
        if(car===this.player){this.audio.play('checkpoint');if(car.race.lap===2)this.showMessage('FINAL LAP');}
        if(car.race.lap>=3){car.race.finished=true;car.race.finishTime=this.raceTime;if(car===this.player)this.finishRace();}
      } else {
        car.race.nextCheckpoint=(car.race.nextCheckpoint+1)%this.track.checkpoints.length;
        if(car===this.player){this.audio.play('checkpoint');this.flashCheckpoint();}
      }
    }
    car.race.lastProgress=info.progress;
  }

  getStandings() {
    return [...this.cars].sort((a,b)=>{
      if(a.race.finished&&b.race.finished)return a.race.finishTime-b.race.finishTime;
      if(a.race.finished)return -1;if(b.race.finished)return 1;
      const score=c=>c.race.lap+(c.race.nextCheckpoint===0?1:c.race.progress);
      return score(b)-score(a);
    });
  }

  updateDrift(dt) {
    if(this.player.drifting){this.drift.cooldown=.45;this.drift.combo=Math.min(5,1+this.drift.current/850);this.drift.current+=dt*Math.abs(this.player.speed)*12*this.drift.combo;$('drift-hud').classList.add('active');if(Math.random()<dt*2)this.audio.play('drift');}
    else if(this.drift.cooldown>0)this.drift.cooldown-=dt;
    else if(this.drift.current>0){if(this.drift.current>700)this.showMessage('LONG DRIFT');this.drift.total+=this.drift.current;this.player.nitro=Math.min(100,this.player.nitro+Math.min(16,this.drift.current/160));this.drift.current=0;this.drift.combo=1;$('drift-hud').classList.remove('active');}
  }

  updateBonuses(dt) {
    this.nearMissCooldown=Math.max(0,this.nearMissCooldown-dt);
    if(this.track.collectPickup(this.player.position)){this.player.nitro=Math.min(100,this.player.nitro+28);this.showMessage('NITRO CHARGED');this.audio.play('checkpoint');}
    if(this.nearMissCooldown<=0){for(const car of this.cars.slice(1)){const distance=this.player.position.distanceTo(car.position),relative=this.player.velocity.clone().sub(car.velocity).length();if(distance>2.35&&distance<4.2&&relative>10){this.nearMissCooldown=2;this.player.nitro=Math.min(100,this.player.nitro+10);this.drift.total+=250;this.showMessage('NEAR MISS');break;}}}
    if(this.player.nitroActive&&this.player.nitro>45&&Math.abs(this.player.lateralSpeed)<1)this.perfectNitroTime=(this.perfectNitroTime||0)+dt;else this.perfectNitroTime=0;
    if(this.perfectNitroTime>1.1){this.showMessage('PERFECT NITRO');this.perfectNitroTime=-99;}
  }

  handleCarEvent(type,data) {
    const {car}=data;
    if(type==='autoReset'){this.resetCar(car,false);return;}
    if(type==='collision'){this.effects.burstSparks(data.position,data.normal,Math.round(5+data.strength*12));if(car===this.player){this.audio.play('collision',data.strength);this.cameraController.addShake(.25+data.strength*.7);if(data.strength>.55){this.flashImpact();this.slowMotionTimer=.14;}}}
    if(type==='jump'&&car===this.player){this.airStart=this.raceTime;this.showMessage('AIR TIME');this.cameraController.addShake(.12);}
    if(type==='breakable'&&car===this.player){this.drift.total+=120;this.player.nitro=Math.min(100,this.player.nitro+4);this.showMessage('ROAD RAGE');}
    if(type==='landing'&&car===this.player){const duration=Math.max(0,this.raceTime-this.airStart);this.audio.play('landing',data.strength);this.cameraController.addShake(.18+data.strength*.45);if(duration>.35){this.player.nitro=Math.min(100,this.player.nitro+duration*8);this.drift.total+=duration*300;this.showMessage(`${duration.toFixed(1)}s AIR TIME`);}this.airStart=0;}
  }

  resetCar(car,manual=false) {
    const info=this.track.getTrackInfo(car.position),index=(info.index+this.track.sampleCount-4)%this.track.sampleCount,s=this.track.samples[index];
    car.reset({position:s.point.clone().add(new THREE.Vector3(0,.02,0)),heading:Math.atan2(s.tangent.x,s.tangent.z)});if(manual)this.showMessage('CAR RESET');
  }

  finishRace() {
    this.state='finished';this.audio.setPaused(true);const standings=this.getStandings(),position=standings.indexOf(this.player)+1;
    $('result-title').textContent=position===1?'COAST CHAMPION':position<=3?'PODIUM FINISH':'RACE COMPLETE';
    $('result-summary').innerHTML=`<div><strong>#${position}</strong><span>POSITION</span></div><div><strong>${this.formatTime(this.raceTime)}</strong><span>TIME</span></div><div><strong>${Math.round(this.drift.total)}</strong><span>STYLE</span></div>`;
    $('result-table').innerHTML=standings.map((car,i)=>`<div class="result-row ${car===this.player?'player':''}"><b>${i+1}</b><span>${car.name}</span><span>${car.race.finished?this.formatTime(car.race.finishTime):`LAP ${Math.min(3,car.race.lap+1)}`}</span></div>`).join('');
    setTimeout(()=>{$('results-menu').classList.remove('hidden');$('touch-controls').classList.remove('game-active');},700);
  }

  updateHUD() {
    const speed=Math.max(0,Math.round(Math.abs(this.player.speed)*3.6));$('speed-value').textContent=speed;$('gear-value').textContent=this.player.gear;
    $('nitro-fill').style.width=`${this.player.nitro}%`;$('lap-value').textContent=`${Math.min(3,this.player.race.lap+1)} / 3`;$('time-value').textContent=this.formatTime(this.raceTime);
    $('best-value').textContent=Number.isFinite(this.player.race.bestLap)?this.formatTime(this.player.race.bestLap):'--:--.---';
    $('position-value').textContent=this.getStandings().indexOf(this.player)+1;$('drift-score').textContent=Math.round(this.drift.current);$('drift-combo').textContent=this.drift.combo.toFixed(1);
    const rpmRatio=this.player.rpm/8000;document.querySelectorAll('#rpm-bars i').forEach((bar,i)=>bar.classList.toggle('on',i/12<rpmRatio));this.drawMinimap();
  }

  drawMinimap() {
    const canvas=$('minimap');if(!canvas||!this.track)return;const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);
    const xs=this.track.samples.map(s=>s.point.x),zs=this.track.samples.map(s=>s.point.z),minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs),scale=Math.min((w-28)/(maxX-minX),(h-24)/(maxZ-minZ));
    const map=p=>({x:w/2+(p.x-(minX+maxX)/2)*scale,y:h/2+(p.z-(minZ+maxZ)/2)*scale});ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();this.track.samples.forEach((s,i)=>{const p=map(s.point);i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);});ctx.closePath();ctx.strokeStyle='#263f55';ctx.lineWidth=7;ctx.stroke();ctx.strokeStyle='#77a4bd';ctx.lineWidth=2;ctx.stroke();
    this.cars.forEach((car,i)=>{const p=map(car.position);ctx.beginPath();ctx.arc(p.x,p.y,i===0?4:2.6,0,Math.PI*2);ctx.fillStyle=i===0?'#25e8ff':'#ff4d73';ctx.shadowBlur=i===0?9:0;ctx.shadowColor=ctx.fillStyle;ctx.fill();ctx.shadowBlur=0;});
  }

  createRpmBars(){const root=$('rpm-bars');root.innerHTML='';for(let i=0;i<12;i++){const bar=document.createElement('i');if(i>8)bar.className='hot';root.appendChild(bar);}}
  showMessage(text){const el=$('message-banner');el.textContent=text;el.classList.remove('pop');void el.offsetWidth;el.classList.add('pop');}
  flashImpact(){const el=$('impact-flash');el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash');}
  flashCheckpoint(){/* HUD sound and banner pacing keep checkpoints readable without extra geometry. */}
  formatTime(seconds){if(!Number.isFinite(seconds))return'--:--.---';const min=Math.floor(seconds/60),sec=Math.floor(seconds%60),ms=Math.floor((seconds%1)*1000);return`${String(min).padStart(2,'0')}:${String(sec).padStart(2,'0')}.${String(ms).padStart(3,'0')}`;}

  updateMenuCamera(elapsed,dt){
    const t=(elapsed*.012)%1,point=this.track.curve.getPointAt(t),tangent=this.track.curve.getTangentAt(t).setY(0).normalize();
    const right=new THREE.Vector3(tangent.z,0,-tangent.x),desired=point.clone().addScaledVector(right,28).addScaledVector(tangent,-14).add(new THREE.Vector3(0,11,0));
    this.camera.position.lerp(desired,1-Math.exp(-dt*2.4));
    this.camera.lookAt(point.clone().addScaledVector(tangent,10).add(new THREE.Vector3(0,1.2,0)));
  }
  applySettings(settings){
    this.quality=settings.quality;this.settings.cameraShake=settings.cameraShake;this.settings.sensitivity=settings.sensitivity;this.settings.difficulty=settings.difficulty;
    this.cameraController.shakeSetting=settings.cameraShake;this.audio.setVolumes(settings.soundVolume,settings.musicVolume);this.debug=settings.debug;
    this.cars.slice(1).forEach(car=>car.setDifficulty(settings.difficulty));
    $('fps-counter').classList.toggle('hidden',!settings.debug);this.effects.setQuality(settings.quality);this.track.setQuality(settings.quality);
    const ratios={low:1,medium:1.5,high:2};this.renderer.setPixelRatio(Math.min(devicePixelRatio,ratios[settings.quality]));this.renderer.shadowMap.enabled=settings.quality!=='low';this.renderer.setSize(innerWidth,innerHeight);
  }
  resize(){if(!this.renderer)return;this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);}

  loop(time) {
    requestAnimationFrame(this.boundLoop);const dt=Math.min(.05,this.clock.getDelta()),elapsed=time*.001;
    this.update(dt,elapsed);this.renderer.render(this.scene,this.camera);
    if(this.debug){this.fps.frames++;this.fps.time+=dt;if(this.fps.time>=.5){this.fps.value=Math.round(this.fps.frames/this.fps.time);this.fps.frames=0;this.fps.time=0;$('fps-counter').textContent=`${this.fps.value} FPS`;}}
  }
}
