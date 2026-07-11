import * as THREE from 'three';
import { Car } from './Car.js?v=1.6.0';

export class AICar extends Car {
  constructor(scene,track,effects,options={}) {
    super(scene,track,effects,options);this.skill=options.skill??.96;this.personality=options.personality??Math.random();this.difficulty=options.difficulty??1.05;
    this.laneOffset=options.laneOffset??(Math.random()-.5)*4;this.targetOffset=this.laneOffset;this.aiStuck=0;this.recoveryTimer=0;this.recoveryAttempts=0;
    this.aiTarget=new THREE.Vector3();this.localTarget=new THREE.Vector3();this.relativeVelocity=new THREE.Vector3();this.controls={throttle:1,brake:0,steer:0,handbrake:false,nitro:false};
  }

  updateAI(dt,cars) {
    const info=this.track.getTrackInfo(this.position),speed=Math.abs(this.speed);
    this.forward.set(Math.sin(this.heading),0,Math.cos(this.heading));this.right.set(this.forward.z,0,-this.forward.x);

    const player=cars.find(car=>car.isPlayer),score=car=>car.race.lap+(car.race.nextCheckpoint===0?1:car.race.progress);
    const gap=player?score(player)-score(this):0;
    const adaptivePace=THREE.MathUtils.clamp(1+gap*.16,.97,1.11);
    this.topSpeedMultiplier=this.difficulty*adaptivePace;
    this.enginePowerMultiplier=THREE.MathUtils.clamp(.98+(this.difficulty-1)*.75+Math.max(0,gap)*.1,.96,1.16);

    const lookAhead=Math.floor(15+speed*.32),targetIndex=(info.index+lookAhead)%this.track.sampleCount;
    const target=this.track.samples[targetIndex],futureNear=this.track.samples[(targetIndex+14)%this.track.sampleCount],futureFar=this.track.samples[(targetIndex+32)%this.track.sampleCount];
    const nearTurn=Math.acos(THREE.MathUtils.clamp(target.tangent.dot(futureNear.tangent),-1,1));
    const farTurn=Math.acos(THREE.MathUtils.clamp(target.tangent.dot(futureFar.tangent),-1,1));
    const cornerSeverity=THREE.MathUtils.clamp(Math.max(nearTurn/.34,farTurn/.64),0,1);
    const turnDirection=Math.sign(target.tangent.z*futureFar.tangent.x-target.tangent.x*futureFar.tangent.z);
    const racingLine=turnDirection*cornerSeverity*this.track.roadHalfWidth*.24;

    let avoidance=0,blocked=false;
    for(const other of cars){
      if(other===this||other.race.finished)continue;
      this.localTarget.copy(other.position).sub(this.position);
      const forwardDistance=this.localTarget.dot(this.forward),sideDistance=this.localTarget.dot(this.right);
      if(forwardDistance<=0||forwardDistance>22)continue;
      const relativeSideVelocity=this.relativeVelocity.copy(other.velocity).sub(this.velocity).dot(this.right);
      const predictedSide=sideDistance+relativeSideVelocity*Math.min(.8,forwardDistance/Math.max(10,speed));
      if(Math.abs(predictedSide)<3.1){
        const passDirection=predictedSide>0?-1:1;
        avoidance+=passDirection*(2.4+this.personality*1.5);blocked=forwardDistance<8;
      }
    }
    this.targetOffset+=(this.laneOffset+racingLine+avoidance-this.targetOffset)*(1-Math.exp(-dt*(2.5+this.personality)));
    this.aiTarget.copy(target.point).addScaledVector(target.right,THREE.MathUtils.clamp(this.targetOffset,-this.track.roadHalfWidth*.58,this.track.roadHalfWidth*.58));
    this.localTarget.copy(this.aiTarget).sub(this.position);
    const desiredHeading=Math.atan2(this.localTarget.x,this.localTarget.z),angle=this.wrapAngle(desiredHeading-this.heading);
    const straightSpeed=61*this.skill*this.difficulty*adaptivePace,cornerSpeed=27+9*this.skill;
    const targetSpeed=THREE.MathUtils.lerp(straightSpeed,cornerSpeed,cornerSeverity)*(blocked ? .86 : 1);
    this.controls.steer=THREE.MathUtils.clamp(angle*(2.05+cornerSeverity*.45),-1,1);
    this.controls.throttle=speed<targetSpeed?1:Math.max(0,(targetSpeed+3-speed)/3);
    this.controls.brake=speed>targetSpeed+1.5?Math.min(1,(speed-targetSpeed)/9):0;
    this.controls.handbrake=cornerSeverity>.72&&Math.abs(angle)>.34&&speed>30&&this.personality>.28;
    this.controls.nitro=this.nitro>24&&cornerSeverity<.12&&Math.abs(angle)<.075&&speed>29&&(gap>.025||this.personality>.6);
    if(speed<1.5&&this.controls.throttle)this.aiStuck+=dt;else this.aiStuck=Math.max(0,this.aiStuck-dt*2);
    if(this.aiStuck>2.8){this.recoveryAttempts++;this.aiStuck=0;if(this.recoveryAttempts>=2){this.onEvent('autoReset',{car:this});this.recoveryAttempts=0;}else this.recoveryTimer=1.1;}
    if(speed>8&&this.onRoad)this.recoveryAttempts=0;
    if(this.recoveryTimer>0){this.recoveryTimer-=dt;this.controls={throttle:0,brake:1,steer:angle>0?-1:1,handbrake:false,nitro:false};}
    if(this.recoveryTimer<=0&&Math.abs(info.signedDistance)>this.track.roadHalfWidth+3)this.onEvent('autoReset',{car:this});
    super.update(dt,this.controls,cars);
  }

  setDifficulty(value){this.difficulty=value;}

  wrapAngle(angle){while(angle>Math.PI)angle-=Math.PI*2;while(angle<-Math.PI)angle+=Math.PI*2;return angle;}
}
