import * as THREE from 'three';

export class EffectsManager {
  constructor(scene, quality = 'medium') {
    this.scene = scene; this.quality = quality;
    this.pools = {}; this.activeMarks = [];
    this.streaks = new THREE.Group(); scene.add(this.streaks);
    this.createPool('smoke', 70, 0xbec9d0, .65);
    this.createPool('dust', 45, 0xc49a68, .75);
    this.createPool('spark', 45, 0xffb02e, .12);
    this.createPool('exhaust', 30, 0x20bfff, .18);
    this.createStreaks();
  }

  createPool(name, count, color, size) {
    const geometry = new THREE.SphereGeometry(size, 5, 4);
    const material = new THREE.MeshBasicMaterial({ color, transparent:true, opacity:0, depthWrite:false, blending: name === 'spark' || name === 'exhaust' ? THREE.AdditiveBlending : THREE.NormalBlending });
    const items = [];
    for (let i=0;i<count;i++) { const mesh=new THREE.Mesh(geometry,material.clone()); mesh.visible=false; this.scene.add(mesh); items.push({mesh,life:0,maxLife:1,velocity:new THREE.Vector3()}); }
    this.pools[name] = { items, cursor:0 };
  }

  emit(name, position, velocity = new THREE.Vector3(), life = .7, scale = 1) {
    const pool=this.pools[name]; if (!pool) return;
    const item=pool.items[pool.cursor++ % pool.items.length];
    item.mesh.visible=true; item.mesh.position.copy(position); item.mesh.scale.setScalar(scale); item.mesh.material.opacity=1;
    item.velocity.copy(velocity); item.life=item.maxLife=life;
  }

  burstSparks(position, normal, amount=10) {
    for(let i=0;i<amount;i++) this.emit('spark',position,new THREE.Vector3((Math.random()-.5)*7,Math.random()*5,(Math.random()-.5)*7).addScaledVector(normal,3),.25+Math.random()*.3,.5+Math.random());
  }

  addTireMark(position, heading) {
    if (this.activeMarks.length > 150) { const old=this.activeMarks.shift(); this.scene.remove(old); old.geometry.dispose(); old.material.dispose(); }
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(.22,1.6),new THREE.MeshBasicMaterial({color:0x111216,transparent:true,opacity:.5,depthWrite:false}));
    mesh.rotation.x=-Math.PI/2; mesh.rotation.z=-heading; mesh.position.copy(position); mesh.position.y += .025; this.scene.add(mesh); this.activeMarks.push(mesh);
  }

  createStreaks() {
    const geometry=new THREE.BufferGeometry(); const positions=[];
    for(let i=0;i<55;i++){const x=(Math.random()-.5)*22,y=Math.random()*10-2,z=-5-Math.random()*30;positions.push(x,y,z,x,y,z-3-Math.random()*7);}
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    this.streaks.add(new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:0x67dfff,transparent:true,opacity:.55,blending:THREE.AdditiveBlending})));
    this.streaks.visible=false;
  }

  setNitro(active, camera) { this.streaks.visible=active; if(active){this.streaks.position.copy(camera.position);this.streaks.quaternion.copy(camera.quaternion);} }
  setQuality(quality) { this.quality=quality; }

  update(dt) {
    Object.entries(this.pools).forEach(([name,pool])=>pool.items.forEach(item=>{
      if(item.life<=0)return; item.life-=dt;
      if(item.life<=0){item.mesh.visible=false;return;}
      item.mesh.position.addScaledVector(item.velocity,dt); item.velocity.y+= name==='spark' ? -12*dt : 1.1*dt;
      const t=item.life/item.maxLife; item.mesh.material.opacity=t*.8; item.mesh.scale.multiplyScalar(1+dt*(item.maxLife>.5?1.8:.3));
    }));
  }
}
