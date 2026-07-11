import * as THREE from 'three';

export class Car {
  constructor(scene, track, effects, options={}) {
    this.scene=scene;this.track=track;this.effects=effects;this.name=options.name||'Player';this.isPlayer=!!options.isPlayer;
    this.skill=options.skill??1;this.color=options.color??0x14cfff;this.group=new THREE.Group();this.group.name=this.name;scene.add(this.group);
    this.position=this.group.position;this.velocity=new THREE.Vector3();this.forward=new THREE.Vector3();this.right=new THREE.Vector3();
    this.heading=0;this.verticalVelocity=0;this.speed=0;this.lateralSpeed=0;this.rpm=900;this.gear=1;this.nitro=75;this.nitroActive=false;
    this.inAir=false;this.drifting=false;this.onRoad=true;this.stuckTime=0;this.lastRamp=-1;this.rampCooldown=0;this.collisionCooldown=0;
    this.rideHeight=-.02;this.halfWidth=.98;this.halfLength=2.05;this.mass=1;
    this.enginePowerMultiplier=1;this.topSpeedMultiplier=1;this.yawVelocity=0;this.impactWobble=0;
    this.bodyRoll=0;this.bodyPitch=0;this.wheelSpin=0;this.steerVisual=0;this.onEvent=()=>{};
    this.race={lap:0,nextCheckpoint:1,lastProgress:0,progress:0,finished:false,finishTime:0,lapStart:0,bestLap:Infinity,currentLap:0};
    this.buildModel(options);
  }

  buildModel(options) {
    const paint=new THREE.MeshStandardMaterial({color:this.color,roughness:.28,metalness:.68});
    const dark=new THREE.MeshStandardMaterial({color:0x071018,roughness:.32,metalness:.75});
    const glass=new THREE.MeshStandardMaterial({color:0x122b43,roughness:.08,metalness:.45,transparent:true,opacity:.86});
    this.visual=new THREE.Group();this.group.add(this.visual);
    const body=new THREE.Mesh(new THREE.BoxGeometry(1.95,.52,4.25),paint);body.position.y=.62;body.castShadow=true;this.visual.add(body);
    const nose=new THREE.Mesh(new THREE.BoxGeometry(1.86,.24,1.1),paint);nose.position.set(0,.89,1.42);nose.rotation.x=-.09;this.visual.add(nose);
    const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.55,.68,1.9),glass);cabin.position.set(0,1.12,-.25);cabin.geometry.scale(.88,1,1);this.visual.add(cabin);
    const splitter=new THREE.Mesh(new THREE.BoxGeometry(2.1,.12,.48),dark);splitter.position.set(0,.35,2.03);this.visual.add(splitter);
    const wing=new THREE.Mesh(new THREE.BoxGeometry(2,.1,.4),dark);wing.position.set(0,1.08,-1.83);this.visual.add(wing);
    const strutGeo=new THREE.BoxGeometry(.08,.5,.08);for(const x of [-.66,.66]){const s=new THREE.Mesh(strutGeo,dark);s.position.set(x,.85,-1.75);this.visual.add(s);}
    this.wheels=[];const wheelGeo=new THREE.CylinderGeometry(.4,.4,.3,12);wheelGeo.rotateZ(Math.PI/2);
    for(const z of [-1.35,1.35])for(const x of [-1.03,1.03]){const pivot=new THREE.Group(),wheel=new THREE.Mesh(wheelGeo,dark);pivot.position.set(x,.42,z);wheel.castShadow=true;pivot.add(wheel);this.visual.add(pivot);this.wheels.push({pivot,wheel,front:z>0});}
    const headMat=new THREE.MeshBasicMaterial({color:0xe8fbff}),brakeMat=new THREE.MeshBasicMaterial({color:0xff163c});
    for(const x of [-.62,.62]){const h=new THREE.Mesh(new THREE.BoxGeometry(.4,.12,.05),headMat);h.position.set(x,.65,2.14);this.visual.add(h);const b=new THREE.Mesh(new THREE.BoxGeometry(.42,.14,.05),brakeMat);b.position.set(x,.66,-2.14);this.visual.add(b);}
    this.brakeLights=this.visual.children.filter(o=>o.material===brakeMat);
    this.flames=[];const flameMat=new THREE.MeshBasicMaterial({color:0x35eaff,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false});
    for(const x of [-.5,.5]){const f=new THREE.Mesh(new THREE.ConeGeometry(.13,.75,7),flameMat);f.rotation.x=-Math.PI/2;f.position.set(x,.46,-2.45);f.visible=false;this.visual.add(f);this.flames.push(f);}
    this.shadow=new THREE.Mesh(new THREE.CircleGeometry(1.4,16),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.22,depthWrite:false}));this.shadow.rotation.x=-Math.PI/2;this.shadow.scale.z=1.65;this.scene.add(this.shadow);
  }

  reset(transform=this.track.getStartTransform(0)) {
    this.position.copy(transform.position);this.position.y=this.track.getTrackInfo(this.position).height+this.rideHeight;this.heading=transform.heading;this.velocity.set(0,0,0);this.verticalVelocity=0;this.yawVelocity=0;this.impactWobble=0;this.inAir=false;this.stuckTime=0;this.rampCooldown=0;
    this.group.rotation.y=this.heading;this.visual.rotation.set(0,0,0);this.shadow.position.copy(this.position);this.shadow.position.y=this.track.getTrackInfo(this.position).height+.04;
  }

  update(dt, controls, nearbyCars=[]) {
    if(this.race.finished){controls={throttle:0,brake:0,steer:0,handbrake:false,nitro:false};}
    dt=Math.min(dt,.04);this.collisionCooldown=Math.max(0,this.collisionCooldown-dt);this.rampCooldown=Math.max(0,this.rampCooldown-dt);
    this.heading+=this.yawVelocity*dt;this.yawVelocity*=Math.exp(-dt*4.2);this.impactWobble*=Math.exp(-dt*5.5);
    this.forward.set(Math.sin(this.heading),0,Math.cos(this.heading));this.right.set(this.forward.z,0,-this.forward.x);
    let forwardSpeed=this.velocity.dot(this.forward),lateralSpeed=this.velocity.dot(this.right);this.speed=forwardSpeed;this.lateralSpeed=lateralSpeed;
    const absSpeed=Math.abs(forwardSpeed),speedRatio=Math.min(1,absSpeed/62),offroad=this.onRoad?1:.48;
    let acceleration=0;
    if(controls.throttle){acceleration=(forwardSpeed<-.5?28:25*offroad)*this.enginePowerMultiplier;}
    if(controls.brake){acceleration=forwardSpeed>2?-39:-13;}
    this.nitroActive=controls.nitro&&this.nitro>0.2&&forwardSpeed>8&&controls.throttle;
    if(this.nitroActive){acceleration+=35*this.enginePowerMultiplier;this.nitro=Math.max(0,this.nitro-dt*18);}
    const maxSpeed=(this.nitroActive?82:60*this.skill)*this.topSpeedMultiplier;
    if(forwardSpeed>maxSpeed)acceleration-=22*(forwardSpeed-maxSpeed)/12;
    if(forwardSpeed<-15)acceleration+=18;
    acceleration-=forwardSpeed*Math.abs(forwardSpeed)*.0055;
    if(!controls.throttle&&!controls.brake)acceleration-=forwardSpeed*1.05;
    forwardSpeed+=acceleration*dt;
    const highSpeedSteer=1/(1+absSpeed*.018),steerRate=(1.9*highSpeedSteer+.12)*(controls.handbrake?1.35:1);
    if(absSpeed>.4)this.heading+=controls.steer*steerRate*dt*Math.sign(forwardSpeed||1);
    const grip=controls.handbrake&&absSpeed>8?1.15:(this.onRoad?7.6:3.0);
    lateralSpeed*=Math.exp(-grip*dt);
    if(controls.handbrake&&absSpeed>10)lateralSpeed-=controls.steer*absSpeed*.72*dt;
    this.drifting=this.onRoad&&!this.inAir&&absSpeed>10&&Math.abs(lateralSpeed)>2.1;
    if(this.drifting){this.nitro=Math.min(100,this.nitro+dt*(1.7+Math.abs(lateralSpeed)*.22));this.emitDriftEffects(dt);}
    this.forward.set(Math.sin(this.heading),0,Math.cos(this.heading));this.right.set(this.forward.z,0,-this.forward.x);
    this.velocity.copy(this.forward).multiplyScalar(forwardSpeed).addScaledVector(this.right,lateralSpeed);
    this.position.addScaledVector(this.velocity,dt);
    const info=this.track.getTrackInfo(this.position);this.onRoad=info.onRoad;
    if(this.track.destroyBreakable(this.position))this.onEvent('breakable',{car:this});
    this.handleVertical(dt,info,absSpeed);
    this.handleBoundary(info,forwardSpeed,lateralSpeed);
    if(!this.onRoad&&!this.inAir&&absSpeed>4&&Math.random()<dt*13){const p=this.position.clone().add(new THREE.Vector3((Math.random()-.5)*1.5,.1,(Math.random()-.5)*1.5));this.effects.emit('dust',p,new THREE.Vector3(0,1.4,0),.7,.8);}
    this.updateVisuals(dt,controls,forwardSpeed,lateralSpeed,info);
    this.rpm=900+Math.min(1,absSpeed/maxSpeed)*7100+(this.nitroActive?550:0);this.gear=forwardSpeed<-.5?'R':forwardSpeed<1?'N':Math.min(6,Math.max(1,Math.floor(absSpeed/10)+1));
    if(absSpeed<.8&&controls.throttle)this.stuckTime+=dt;else this.stuckTime=Math.max(0,this.stuckTime-dt*2);
    if(this.position.y<-12||this.stuckTime>5)this.onEvent('autoReset',{car:this});
  }

  handleVertical(dt,info,absSpeed) {
    const ground=info.height+this.rideHeight,ramp=this.track.isRamp(this.position);
    if(ramp&&!this.inAir&&this.rampCooldown<=0&&absSpeed>14){this.verticalVelocity=8.2+absSpeed*.055;this.inAir=true;this.rampCooldown=2;this.onEvent('jump',{car:this,speed:absSpeed});}
    if(this.inAir){this.verticalVelocity-=21*dt;this.position.y+=this.verticalVelocity*dt;if(this.position.y<=ground&&this.verticalVelocity<0){const impact=Math.abs(this.verticalVelocity);this.position.y=ground;this.verticalVelocity=0;this.inAir=false;this.onEvent('landing',{car:this,strength:Math.min(1,impact/12)});}}
    else{const suspension=1-Math.exp(-dt*16);this.position.y+=(ground-this.position.y)*suspension;}
  }

  handleBoundary(info,forwardSpeed,lateralSpeed) {
    const limit=(info.roadHalfWidth??this.track.roadHalfWidth)+.72;
    if(Math.abs(info.signedDistance)>limit){
      const side=Math.sign(info.signedDistance),penetration=Math.abs(info.signedDistance)-limit;
      const outward=info.right.clone().multiplyScalar(side),normal=outward.clone().negate();
      this.position.addScaledVector(normal,penetration);
      const outwardSpeed=this.velocity.dot(outward);
      if(outwardSpeed>0){
        this.velocity.addScaledVector(outward,-outwardSpeed*1.18);this.velocity.multiplyScalar(.88);
        this.yawVelocity-=side*Math.min(.75,outwardSpeed*.022);this.applyImpact(Math.min(1,outwardSpeed/18),-side);
        if(outwardSpeed>1&&this.collisionCooldown<=0){this.onEvent('collision',{car:this,strength:Math.min(1,outwardSpeed/18),position:this.position.clone(),normal});this.collisionCooldown=.3;}
      }
    }
  }

  applyImpact(strength,side=0){
    const wobble=strength*(side||1);if(Math.abs(wobble)>Math.abs(this.impactWobble))this.impactWobble=wobble;
    this.yawVelocity=THREE.MathUtils.clamp(this.yawVelocity,-1.7,1.7);
  }

  emitDriftEffects(dt){if(Math.random()<dt*25){for(const x of [-.78,.78]){const rear=this.position.clone().addScaledVector(this.forward,-1.45).addScaledVector(this.right,x).add(new THREE.Vector3(0,.15,0));this.effects.emit('smoke',rear,new THREE.Vector3(0,.8,0).addScaledVector(this.velocity,.05),.75,.65);if(Math.random()<.42)this.effects.addTireMark(rear,this.heading);}}}

  updateVisuals(dt,controls,forwardSpeed,lateralSpeed,info){
    this.group.rotation.y=this.heading;this.wheelSpin+=forwardSpeed*dt/.4;this.steerVisual+=(controls.steer*.48-this.steerVisual)*(1-Math.exp(-dt*10));
    this.wheels.forEach(({pivot,wheel,front})=>{wheel.rotation.x=this.wheelSpin;if(front)pivot.rotation.y=this.steerVisual;});
    const impactRoll=Math.sin(performance.now()*.045)*this.impactWobble*.085;
    const targetRoll=THREE.MathUtils.clamp(-lateralSpeed*.026-controls.steer*Math.min(1,Math.abs(forwardSpeed)/30)*.04+impactRoll,-.2,.2),targetPitch=THREE.MathUtils.clamp((controls.brake-controls.throttle)*.035+Math.abs(this.impactWobble)*.025,-.08,.08);
    this.bodyRoll+=(targetRoll-this.bodyRoll)*(1-Math.exp(-dt*7));this.bodyPitch+=(targetPitch-this.bodyPitch)*(1-Math.exp(-dt*8));this.visual.rotation.z=this.bodyRoll;this.visual.rotation.x=this.bodyPitch+Math.sin(performance.now()*.02)*Math.min(.012,Math.abs(forwardSpeed)*.0002);
    this.brakeLights.forEach(l=>l.scale.setScalar(controls.brake?1.35:1));this.flames.forEach((f)=>{f.visible=this.nitroActive;f.scale.y=this.nitroActive ? .75+Math.random()*.85 : 0;});
    if(this.nitroActive&&Math.random()<dt*35){const p=this.position.clone().addScaledVector(this.forward,-2.2).add(new THREE.Vector3(0,.45,0));this.effects.emit('exhaust',p,this.forward.clone().multiplyScalar(-5),.25,.7+Math.random());}
    this.shadow.position.set(this.position.x,info.height+.025,this.position.z);this.shadow.material.opacity=this.inAir?Math.max(.05,.22-(this.position.y-info.height)*.025):.22;const airScale=this.inAir?1+Math.min(.7,(this.position.y-info.height)*.04):1;this.shadow.scale.set(airScale,airScale*1.65,1);
  }

  dispose(){this.scene.remove(this.group);this.scene.remove(this.shadow);}
}
