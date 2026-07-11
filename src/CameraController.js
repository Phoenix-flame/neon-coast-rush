import * as THREE from 'three';

const MODES = [
  { name:'CLOSE CHASE', distance:8.5, height:3.5, look:7 },
  { name:'FAR CHASE', distance:13.5, height:5.3, look:9 },
  { name:'HOOD CAM', distance:-1.15, height:1.15, look:13 }
];

export class CameraController {
  constructor(camera) {
    this.camera=camera; this.mode=0; this.position=new THREE.Vector3(); this.lookAt=new THREE.Vector3();
    this.shake=0; this.shakeSetting=.7; this.forward=new THREE.Vector3(); this.desired=new THREE.Vector3(); this.target=new THREE.Vector3();
  }
  reset(car) { this.position.copy(car.position).add(new THREE.Vector3(0,4,8)); this.lookAt.copy(car.position); }
  nextMode() { this.mode=(this.mode+1)%MODES.length; return MODES[this.mode].name; }
  addShake(amount) { this.shake=Math.min(1.2,this.shake+amount*this.shakeSetting); }

  update(dt, car) {
    const mode=MODES[this.mode]; const speedRatio=Math.min(1,Math.abs(car.speed)/70);
    this.forward.set(Math.sin(car.heading),0,Math.cos(car.heading));
    const velocityLook=car.velocity.clone().setY(0).multiplyScalar(.045);
    this.desired.copy(car.position).addScaledVector(this.forward,-mode.distance).add(new THREE.Vector3(0,mode.height,0));
    this.target.copy(car.position).addScaledVector(this.forward,mode.look).add(velocityLook).add(new THREE.Vector3(0,.75,0));
    const damping=1-Math.exp(-dt*(this.mode===2?14:6.5));
    this.position.lerp(this.desired,damping); this.lookAt.lerp(this.target,1-Math.exp(-dt*8));
    if(this.shake>.002){const amount=this.shake*.15;this.position.x+=(Math.random()-.5)*amount;this.position.y+=(Math.random()-.5)*amount;this.position.z+=(Math.random()-.5)*amount;this.shake*=Math.exp(-dt*7);}
    this.camera.position.copy(this.position); this.camera.lookAt(this.lookAt);
    const targetFov=(this.mode===2?68:60)+speedRatio*9+(car.nitroActive?11:0);
    this.camera.fov += (targetFov-this.camera.fov)*(1-Math.exp(-dt*4)); this.camera.updateProjectionMatrix();
  }
}
