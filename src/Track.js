import * as THREE from 'three';

export class Track {
  constructor(scene, quality='medium') {
    this.scene=scene; this.quality=quality; this.roadHalfWidth=9.5; this.sampleCount=720;
    this.group=new THREE.Group(); this.group.name='Neon Coast Circuit'; scene.add(this.group);
    this.samples=[]; this.shortcuts=[]; this.checkpoints=[]; this.pickups=[]; this.ramps=[]; this.breakables=[]; this.animated=[];
    this.temp=new THREE.Vector3();
    this.buildCurve(); this.buildRoad(); this.buildEnvironment(); this.buildRaceObjects();
  }

  buildCurve() {
    const worldScale=1.65;
    const p=(x,z,y=0)=>new THREE.Vector3(x*worldScale,y,z*worldScale);
    // Clockwise perimeter points keep the closed spline tangent continuous at the finish line.
    const points=[p(155,0,2),p(150,-45,3),p(125,-95,5),p(90,-145,9),p(40,-180,12),p(-20,-190,10),p(-75,-175,7),p(-120,-140,3),p(-150,-90),p(-160,-35),p(-150,25,1),p(-120,75,2),p(-70,110),p(-10,125),p(50,120,2),p(105,95,5),p(140,55,4)];
    this.curve=new THREE.CatmullRomCurve3(points,true,'centripetal',.45);
    for(let i=0;i<this.sampleCount;i++){
      const t=i/this.sampleCount, point=this.curve.getPointAt(t), tangent=this.curve.getTangentAt(t).setY(0).normalize();
      const right=new THREE.Vector3(tangent.z,0,-tangent.x);
      this.samples.push({point,tangent,right,t});
    }
    this.createShortcutSamples(Math.floor(this.sampleCount*.175),Math.floor(this.sampleCount*.229),42);
    this.createShortcutSamples(Math.floor(this.sampleCount*.592),Math.floor(this.sampleCount*.646),44);
  }

  createShortcutSamples(startIndex,endIndex,count){
    const start=this.samples[startIndex],end=this.samples[endIndex],distance=start.point.distanceTo(end.point),handle=distance*.32;
    // Cubic handles follow the main racing line, so shortcut entries and exits have no cusp.
    const control1=start.point.clone().addScaledVector(start.tangent,handle);
    const control2=end.point.clone().addScaledVector(end.tangent,-handle);
    const curve=new THREE.CubicBezierCurve3(start.point.clone(),control1,control2,end.point.clone()),samples=[];
    for(let i=0;i<count;i++){const u=i/(count-1),point=curve.getPoint(u),tangent=curve.getTangent(u).setY(0).normalize(),right=new THREE.Vector3(tangent.z,0,-tangent.x),mappedIndex=Math.round(THREE.MathUtils.lerp(startIndex,endIndex,u));samples.push({point,tangent,right,t:mappedIndex/this.sampleCount,mappedIndex});}
    this.shortcuts.push(samples);
  }

  buildRoad() {
    const vertices=[], normals=[], uvs=[], indices=[];
    for(let i=0;i<=this.sampleCount;i++){
      const sample=this.samples[i%this.sampleCount];
      for(const side of [-1,1]){
        const pos=sample.point.clone().addScaledVector(sample.right,this.roadHalfWidth*side);
        vertices.push(pos.x,pos.y,pos.z); normals.push(0,1,0); uvs.push(side<0?0:1,i/12);
      }
    }
    for(let i=0;i<this.sampleCount;i++){const a=i*2;indices.push(a,a+2,a+1,a+2,a+3,a+1);}
    const geometry=new THREE.BufferGeometry(); geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3)); geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3)); geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2)); geometry.setIndex(indices);
    const road=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0x242b35,roughness:.76,metalness:.12})); road.receiveShadow=true; this.group.add(road);

    const shoulderMat=new THREE.MeshStandardMaterial({color:0x9d3651,roughness:.72});
    this.group.add(this.ribbonMesh(this.roadHalfWidth+1.05,this.roadHalfWidth+.15,shoulderMat));
    const lineMat=new THREE.MeshBasicMaterial({color:0xffe8a5});
    const center=this.ribbonMesh(.09,-.09,lineMat); center.position.y=.025; this.group.add(center);
    const shortcutMat=new THREE.MeshStandardMaterial({color:0x313b44,roughness:.82,metalness:.08});
    this.shortcuts.forEach(samples=>{const mesh=this.customRibbonMesh(samples,this.roadHalfWidth*.72,shortcutMat);mesh.position.y=.035;mesh.receiveShadow=true;this.group.add(mesh);});

    const barrierGeo=new THREE.BoxGeometry(.18,.62,1.8), barrierMat=new THREE.MeshStandardMaterial({color:0xe8edf0,roughness:.45,metalness:.35});
    const count=Math.ceil(this.sampleCount/4)*2, barriers=new THREE.InstancedMesh(barrierGeo,barrierMat,count); barriers.castShadow=false; barriers.receiveShadow=true;
    const matrix=new THREE.Matrix4(), quaternion=new THREE.Quaternion(), scale=new THREE.Vector3(1,1,1); let n=0;
    for(let i=0;i<this.sampleCount;i+=4){const s=this.samples[i],angle=Math.atan2(s.tangent.x,s.tangent.z);quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),angle);for(const side of [-1,1]){const pos=s.point.clone().addScaledVector(s.right,side*(this.roadHalfWidth+1.15));pos.y+=.35;matrix.compose(pos,quaternion,scale);barriers.setMatrixAt(n++,matrix);}}
    barriers.count=n; this.group.add(barriers);
  }

  ribbonMesh(outer,inner,material) {
    const vertices=[],indices=[];
    for(let i=0;i<=this.sampleCount;i++){const s=this.samples[i%this.sampleCount];for(const width of [inner,outer]){const v=s.point.clone().addScaledVector(s.right,width);vertices.push(v.x,v.y+.015,v.z);}}
    for(let i=0;i<this.sampleCount;i++){const a=i*2;indices.push(a,a+2,a+1,a+2,a+3,a+1);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();return new THREE.Mesh(g,material);
  }

  customRibbonMesh(samples,halfWidth,material){
    const vertices=[],indices=[];samples.forEach(s=>{for(const side of [-1,1]){const p=s.point.clone().addScaledVector(s.right,side*halfWidth);vertices.push(p.x,p.y,p.z);}});for(let i=0;i<samples.length-1;i++){const a=i*2;indices.push(a,a+2,a+1,a+2,a+3,a+1);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();return new THREE.Mesh(g,material);
  }

  buildEnvironment() {
    const water=new THREE.Mesh(new THREE.PlaneGeometry(1100,1100,28,28),new THREE.MeshStandardMaterial({color:0x086591,roughness:.25,metalness:.18,transparent:true,opacity:.88}));
    water.rotation.x=-Math.PI/2;water.position.set(190,-3,-155);water.receiveShadow=true;this.group.add(water);this.water=water;
    const ground=new THREE.Mesh(new THREE.CircleGeometry(650,72),new THREE.MeshStandardMaterial({color:0x365b49,roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-3.15;ground.receiveShadow=true;this.group.add(ground);
    this.createBuildings(); this.createTrees(); this.createStreetlights(); this.createMountains(); this.createTunnel(); this.createClouds();
  }

  createBuildings() {
    const count=this.quality==='low'?35:70, geometry=new THREE.BoxGeometry(1,1,1), material=new THREE.MeshStandardMaterial({color:0x546779,roughness:.72,metalness:.12});
    const mesh=new THREE.InstancedMesh(geometry,material,count), matrix=new THREE.Matrix4();
    for(let i=0;i<count;i++){
      const angle=Math.random()*Math.PI*2,radius=62+Math.random()*145,x=-30+Math.cos(angle)*radius,z=-102+Math.sin(angle)*radius;
      const info=this.getTrackInfo(new THREE.Vector3(x,0,z)); if(info.distance<28){i--;continue;}
      const h=9+Math.random()*38,w=7+Math.random()*11; matrix.compose(new THREE.Vector3(x,h/2-2.8,z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.random()*Math.PI),new THREE.Vector3(w,h,w*.8));mesh.setMatrixAt(i,matrix);
    }
    mesh.castShadow=this.quality==='high';mesh.receiveShadow=true;this.group.add(mesh);
  }

  createTrees() {
    const trunkMat=new THREE.MeshStandardMaterial({color:0x5a3827}), leafMat=new THREE.MeshStandardMaterial({color:0x1f704f});
    for(let i=0;i<38;i++){
      const s=this.samples[(i*17+27)%this.sampleCount],side=i%2?1:-1,pos=s.point.clone().addScaledVector(s.right,16+Math.random()*14);
      const tree=new THREE.Group();const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.28,2.3,6),trunkMat);trunk.position.y=1.1;const crown=new THREE.Mesh(new THREE.ConeGeometry(1.25,3.5,7),leafMat);crown.position.y=3.3;tree.add(trunk,crown);tree.position.set(pos.x,s.point.y,pos.z);this.group.add(tree);
    }
  }

  createStreetlights() {
    const poleGeo=new THREE.CylinderGeometry(.06,.08,5,6),poleMat=new THREE.MeshStandardMaterial({color:0x263640,metalness:.8});
    const bulbGeo=new THREE.SphereGeometry(.16,6,5),bulbMat=new THREE.MeshBasicMaterial({color:0xffcf86});
    for(let i=0;i<this.sampleCount;i+=24){const s=this.samples[i],side=(i/24)%2?1:-1,pos=s.point.clone().addScaledVector(s.right,side*13);const pole=new THREE.Mesh(poleGeo,poleMat);pole.position.copy(pos);pole.position.y+=2.5;const bulb=new THREE.Mesh(bulbGeo,bulbMat);bulb.position.copy(pos);bulb.position.y+=5;this.group.add(pole,bulb);}
  }

  createMountains() {
    const mat=new THREE.MeshStandardMaterial({color:0x493f61,roughness:1});
    for(let i=0;i<18;i++){const a=i/18*Math.PI*2,r=420+Math.random()*70,h=35+Math.random()*65,m=new THREE.Mesh(new THREE.ConeGeometry(36+Math.random()*42,h,5),mat);m.position.set(Math.cos(a)*r,h/2-5,Math.sin(a)*r-100);m.rotation.y=Math.random();this.group.add(m);}
  }

  createTunnel() {
    const s=this.samples[Math.floor(this.sampleCount*.425)], tunnel=new THREE.Group(), mat=new THREE.MeshStandardMaterial({color:0x333e49,roughness:.7,side:THREE.DoubleSide});
    for(let i=-7;i<=7;i++){const arch=new THREE.Mesh(new THREE.TorusGeometry(11.2,.45,6,20,Math.PI),mat);arch.rotation.z=Math.PI/2;arch.rotation.y=Math.atan2(s.tangent.x,s.tangent.z)+Math.PI/2;arch.position.copy(s.point).addScaledVector(s.tangent,i*2.5);arch.position.y+=.1;this.group.add(arch);}
    const sign=new THREE.Mesh(new THREE.BoxGeometry(7,.8,.25),new THREE.MeshBasicMaterial({color:0x1de2ff}));sign.position.copy(s.point).add(new THREE.Vector3(0,5.6,0));sign.rotation.y=Math.atan2(s.tangent.x,s.tangent.z);this.group.add(sign);
  }

  createClouds() {
    const mat=new THREE.MeshBasicMaterial({color:0xffd8c2,transparent:true,opacity:.55,depthWrite:false});
    for(let i=0;i<10;i++){const cloud=new THREE.Group();for(let j=0;j<4;j++){const puff=new THREE.Mesh(new THREE.SphereGeometry(5+Math.random()*5,7,5),mat);puff.position.set(j*5,(Math.random()-.5)*2,(Math.random()-.5)*3);cloud.add(puff);}cloud.position.set((Math.random()-.5)*580,45+Math.random()*30,(Math.random()-.5)*580-100);cloud.userData.speed=.5+Math.random()*.5;this.group.add(cloud);this.animated.push(cloud);}
  }

  buildRaceObjects() {
    for(let i=0;i<12;i++){const index=Math.floor(i*this.sampleCount/12),s=this.samples[index];this.checkpoints.push({index,position:s.point.clone(),passed:false});}
    const start=this.samples[0], finish=new THREE.Mesh(new THREE.PlaneGeometry(this.roadHalfWidth*2,2),new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide}));finish.rotation.x=-Math.PI/2;finish.rotation.z=-Math.atan2(start.tangent.x,start.tangent.z);finish.position.copy(start.point);finish.position.y+=.04;this.group.add(finish);
    [Math.floor(this.sampleCount*.154),Math.floor(this.sampleCount*.65)].forEach((index,rampNumber)=>{const s=this.samples[index],ramp=new THREE.Mesh(new THREE.BoxGeometry(5.5,.28,5),new THREE.MeshStandardMaterial({color:0xff7138,emissive:0x3d0900,metalness:.45}));ramp.position.copy(s.point).addScaledVector(s.right,rampNumber===0?2.2:-2.2);ramp.position.y+=.22;ramp.rotation.x=-.11;ramp.rotation.y=Math.atan2(s.tangent.x,s.tangent.z);this.group.add(ramp);this.ramps.push({index,position:ramp.position.clone(),radius:4.3});});
    for(let i=0;i<9;i++){const index=Math.floor((this.sampleCount*(.073+i*.11))%this.sampleCount),s=this.samples[index],mesh=new THREE.Mesh(new THREE.OctahedronGeometry(.48),new THREE.MeshBasicMaterial({color:0x2ce7ff}));mesh.position.copy(s.point).addScaledVector(s.right,(i%3-1)*3);mesh.position.y+=1.15;mesh.userData.baseY=mesh.position.y;this.group.add(mesh);this.pickups.push({mesh,index,active:true,respawn:0});}
    const coneGeometry=new THREE.ConeGeometry(.28,.85,8),coneMaterial=new THREE.MeshStandardMaterial({color:0xff6938,roughness:.7});
    for(let i=0;i<22;i++){const s=this.samples[Math.floor((this.sampleCount*(.038+i*.04))%this.sampleCount)],mesh=new THREE.Mesh(coneGeometry,coneMaterial);mesh.position.copy(s.point).addScaledVector(s.right,(i%2?1:-1)*(this.roadHalfWidth-.55));mesh.position.y+=.43;this.group.add(mesh);this.breakables.push({mesh,active:true,respawn:0});}
    this.createFlags(0); this.createFlags(Math.floor(this.sampleCount*.5));
  }

  createFlags(index){const s=this.samples[index];for(const side of [-1,1]){const pole=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,4,5),new THREE.MeshStandardMaterial({color:0xd9e6ec}));pole.position.copy(s.point).addScaledVector(s.right,side*(this.roadHalfWidth+1.5));pole.position.y+=2;const flag=new THREE.Mesh(new THREE.PlaneGeometry(1.7,.8,4,1),new THREE.MeshBasicMaterial({color:side<0?0x24dfff:0xff357e,side:THREE.DoubleSide}));flag.position.copy(pole.position).add(new THREE.Vector3(.8,1,0));flag.rotation.y=Math.atan2(s.tangent.x,s.tangent.z);flag.userData.phase=Math.random()*6;this.group.add(pole,flag);this.animated.push(flag);}}

  getTrackInfo(position) {
    let best=Infinity,bestSample=this.samples[0],bestIndex=0;
    for(let i=0;i<this.samples.length;i++){const s=this.samples[i],dx=position.x-s.point.x,dz=position.z-s.point.z,d=dx*dx+dz*dz;if(d<best){best=d;bestSample=s;bestIndex=i;}}
    let shortcut=false;
    for(const samples of this.shortcuts){for(const s of samples){const dx=position.x-s.point.x,dz=position.z-s.point.z,d=dx*dx+dz*dz;if(d<best){best=d;bestSample=s;bestIndex=s.mappedIndex;shortcut=true;}}}
    const delta=this.temp.copy(position).sub(bestSample.point),signed=delta.dot(bestSample.right),width=shortcut?this.roadHalfWidth*.72:this.roadHalfWidth;
    return { ...bestSample,index:bestIndex,progress:bestIndex/this.sampleCount,distance:Math.sqrt(best),signedDistance:signed,onRoad:Math.abs(signed)<width+.2,height:bestSample.point.y,roadHalfWidth:width,shortcut };
  }

  isRamp(position){return this.ramps.find(r=>r.position.distanceToSquared(position)<r.radius*r.radius);}
  getStartTransform(slot=0){const s=this.samples[(this.sampleCount-10-Math.floor(slot/2)*9)%this.sampleCount],side=slot%2?2.7:-2.7;return{position:s.point.clone().addScaledVector(s.right,side).add(new THREE.Vector3(0,.02,0)),heading:Math.atan2(s.tangent.x,s.tangent.z)};}

  update(dt,time,playerPosition){
    if(this.water){this.water.material.opacity=.84+Math.sin(time*.7)*.035;this.water.position.y=-3+Math.sin(time*.45)*.08;}
    this.animated.forEach((item)=>{if(item.userData.speed){item.position.x+=item.userData.speed*dt;if(item.position.x>430)item.position.x=-430;}else{item.rotation.z=Math.sin(time*3+item.userData.phase)*.08;}});
    this.pickups.forEach(p=>{if(p.active){p.mesh.rotation.y+=dt*2.5;p.mesh.position.y=p.mesh.userData.baseY+Math.sin(time*3+p.index)*.18;}else{p.respawn-=dt;if(p.respawn<=0){p.active=true;p.mesh.visible=true;}}});
    this.breakables.forEach(p=>{if(!p.active){p.respawn-=dt;if(p.respawn<=0){p.active=true;p.mesh.visible=true;}}});
  }

  collectPickup(position){for(const p of this.pickups){if(p.active&&p.mesh.position.distanceToSquared(position)<4){p.active=false;p.mesh.visible=false;p.respawn=12;return true;}}return false;}
  destroyBreakable(position){for(const p of this.breakables){if(p.active&&p.mesh.position.distanceToSquared(position)<2.4){p.active=false;p.mesh.visible=false;p.respawn=10;return true;}}return false;}
  setQuality(quality){this.quality=quality;}
}
