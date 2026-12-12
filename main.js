import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import RAPIER from 'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.17.3/+esm';

const loading = document.querySelector('#loading');
const errorBox = document.querySelector('#error');
const speedEl = document.querySelector('#speed');
const gearEl = document.querySelector('#gear');
const stateEl = document.querySelector('#drive-state');
const fpsEl = document.querySelector('#fps');
const messageEl = document.querySelector('#message');

function fail(err){
  console.error(err);
  loading.hidden = true;
  errorBox.hidden = false;
  errorBox.textContent = 'BIMKA could not start.\n\n' + (err?.stack || err?.message || String(err)) + '\n\nTry refreshing the page. Make sure WebGL is enabled.';
}

try {
  await RAPIER.init();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bb6ca);
  scene.fog = new THREE.Fog(0x9bb6ca, 75, 260);

  const camera = new THREE.PerspectiveCamera(68, innerWidth/innerHeight, .1, 500);
  camera.position.set(0,5,10);
  const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  document.querySelector('#game').prepend(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xdceeff,0x65705c,2.0));
  const sun = new THREE.DirectionalLight(0xffedcf,3.2);
  sun.position.set(-35,55,25); sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.camera.left=-90;sun.shadow.camera.right=90;sun.shadow.camera.top=90;sun.shadow.camera.bottom=-90;
  scene.add(sun);

  const world = new RAPIER.World({x:0,y:-9.81,z:0});
  world.timestep = 1/60;
  const groundMat = new THREE.MeshStandardMaterial({color:0x59636a,roughness:.94});
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240,240),groundMat);
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  world.createCollider(RAPIER.ColliderDesc.cuboid(120,.25,120).setTranslation(0,-.25,0));

  const grid = new THREE.GridHelper(220,110,0x83929a,0x75828a);
  grid.position.y=.012;grid.material.transparent=true;grid.material.opacity=.22;scene.add(grid);

  function boxVisual(x,y,z,sx,sy,sz,color,rotation=0){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),new THREE.MeshStandardMaterial({color,roughness:.8}));
    mesh.position.set(x,y,z);mesh.rotation.y=rotation;mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);
    const rb=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x,y,z).setRotation({x:0,y:Math.sin(rotation/2),z:0,w:Math.cos(rotation/2)}));
    world.createCollider(RAPIER.ColliderDesc.cuboid(sx/2,sy/2,sz/2),rb);
    return mesh;
  }
  // A small driving playground: barriers, blocks, ramps and a slalom.
  for(let i=-5;i<=5;i++) boxVisual(i*9,.65,-34,7,1.3,.8,0xd6d9d5);
  for(let i=0;i<8;i++) boxVisual(-32,.7,-24+i*7,.9,1.4,5,0xe3a34b);
  for(let i=0;i<8;i++) boxVisual(32,.7,-24+i*7,.9,1.4,5,0xe3a34b);
  boxVisual(-13,.8,-10,3,1.6,3,0xb7c1c8,.25);
  boxVisual(12,.8,-14,3,1.6,3,0xb7c1c8,-.3);
  boxVisual(-8,.55,17,5,1.1,2,0x9babb4,.3);
  boxVisual(9,.55,21,5,1.1,2,0x9babb4,-.25);
  // Low ramp with a matching physics collider.
  const rampGeo=new THREE.BoxGeometry(9,.65,12);
  const ramp=new THREE.Mesh(rampGeo,new THREE.MeshStandardMaterial({color:0xc18b4c,roughness:.8}));
  ramp.position.set(0,.55,-48);ramp.rotation.x=-.22;ramp.castShadow=true;ramp.receiveShadow=true;scene.add(ramp);
  const rampBody=world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,.55,-48).setRotation({x:Math.sin(-.22/2),y:0,z:0,w:Math.cos(-.22/2)}));
  world.createCollider(RAPIER.ColliderDesc.cuboid(4.5,.325,6),rampBody);

  // Road markings and distant scenery.
  const lineMat=new THREE.MeshBasicMaterial({color:0xd5d0b9});
  for(let z=-100;z<100;z+=9){
    const mark=new THREE.Mesh(new THREE.BoxGeometry(.18,.025,4),lineMat);
    mark.position.set(0,.025,z);scene.add(mark);
  }
  const mountainMat=new THREE.MeshStandardMaterial({color:0x778d98,roughness:1});
  for(let i=0;i<22;i++){
    const h=10+(i*17%19), radius=8+(i*13%12);
    const m=new THREE.Mesh(new THREE.ConeGeometry(radius,h,5),mountainMat);
    const a=i/22*Math.PI*2;
    m.position.set(Math.cos(a)*125,h/2-3,Math.sin(a)*125);m.rotation.y=i*.7;scene.add(m);
  }

  // Vehicle: dynamic rigid chassis with a grippy arcade drivetrain and visible rolling wheels.
  const car = new THREE.Group();scene.add(car);
  const paint=new THREE.MeshStandardMaterial({color:0xc9342d,metalness:.48,roughness:.32});
  const dark=new THREE.MeshStandardMaterial({color:0x171d24,metalness:.18,roughness:.62});
  const glass=new THREE.MeshStandardMaterial({color:0x263b4a,metalness:.35,roughness:.2});
  const bodyMesh=new THREE.Mesh(new THREE.BoxGeometry(2.05,.62,4.05),paint);
  bodyMesh.position.y=.48;bodyMesh.castShadow=true;car.add(bodyMesh);
  const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.68,.72,1.95),glass);
  cabin.position.set(0,1.08,-.25);cabin.castShadow=true;car.add(cabin);
  const roof=new THREE.Mesh(new THREE.BoxGeometry(1.7,.12,1.95),paint);
  roof.position.set(0,1.47,-.25);car.add(roof);
  const bumperMat=new THREE.MeshStandardMaterial({color:0x252a30,metalness:.35,roughness:.5});
  for(const z of [-2.04,2.04]){
    const b=new THREE.Mesh(new THREE.BoxGeometry(2.12,.22,.18),bumperMat);b.position.set(0,.28,z);car.add(b);
  }
  const wheels=[];
  for(const x of [-1.04,1.04]) for(const z of [-1.32,1.32]){
    const pivot=new THREE.Group();pivot.position.set(x,.05,z);car.add(pivot);
    const tire=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.28,20),dark);
    tire.rotation.z=Math.PI/2;tire.castShadow=true;pivot.add(tire);
    const hub=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,.292,16),new THREE.MeshStandardMaterial({color:0xaeb6bd,metalness:.8,roughness:.25}));
    hub.rotation.z=Math.PI/2;pivot.add(hub);
    wheels.push({pivot,tire,front:z>0});
  }
  const headMat=new THREE.MeshBasicMaterial({color:0xffedc0});
  for(const x of [-.68,.68]){
    const lamp=new THREE.Mesh(new THREE.BoxGeometry(.42,.16,.06),headMat);lamp.position.set(x,.57,2.06);car.add(lamp);
  }
  const tailMat=new THREE.MeshBasicMaterial({color:0xe73a30});
  for(const x of [-.68,.68]){
    const lamp=new THREE.Mesh(new THREE.BoxGeometry(.42,.16,.06),tailMat);lamp.position.set(x,.57,-2.06);car.add(lamp);
  }

  const chassis=world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,2,8).setCanSleep(false).setLinearDamping(.12).setAngularDamping(1.25));
  chassis.enableCcd(true);
  world.createCollider(RAPIER.ColliderDesc.cuboid(1.02,.48,2.02).setDensity(1.2).setFriction(.9).setRestitution(.08),chassis);
  const keys={};
  addEventListener('keydown',e=>{keys[e.code]=true;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(e.code==='KeyR')resetCar();if(e.code==='KeyC')cameraMode=(cameraMode+1)%3;});
  addEventListener('keyup',e=>keys[e.code]=false);
  addEventListener('blur',()=>{for(const k in keys)keys[k]=false;});
  let cameraMode=0;
  let cameraYaw=0;
  let lastMessage=0;
  function toast(msg){messageEl.textContent=msg;messageEl.style.opacity='1';clearTimeout(lastMessage);lastMessage=setTimeout(()=>messageEl.style.opacity='0',1500);}
  function resetCar(){
    chassis.setTranslation({x:0,y:2,z:8},true);
    chassis.setRotation({x:0,y:0,z:0,w:1},true);
    chassis.setLinvel({x:0,y:0,z:0},true);
    chassis.setAngvel({x:0,y:0,z:0},true);
    toast('Vehicle reset');
  }

  const forward=new THREE.Vector3();
  const right=new THREE.Vector3();
  const tempPos=new THREE.Vector3();
  const desiredCam=new THREE.Vector3();
  const lookAt=new THREE.Vector3();
  let previous=performance.now(),accumulator=0,frames=0,fpsTime=0,fps=60;
  const fixed=1/60;
  function animate(now){
    requestAnimationFrame(animate);
    let dt=Math.min((now-previous)/1000,.05);previous=now;accumulator+=dt;
    const rot=chassis.rotation();
    const q=new THREE.Quaternion(rot.x,rot.y,rot.z,rot.w);
    forward.set(0,0,1).applyQuaternion(q);
    right.set(1,0,0).applyQuaternion(q);
    const velocity=chassis.linvel();
    const speed=Math.hypot(velocity.x,velocity.z);
    const throttle=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0);
    const steer=(keys.KeyA||keys.ArrowLeft?1:0)-(keys.KeyD||keys.ArrowRight?1:0);
    const handbrake=!!keys.Space;
    const boost=!!keys.ShiftLeft||!!keys.ShiftRight;
    while(accumulator>=fixed){
      const v=chassis.linvel();
      const currentSpeed=Math.hypot(v.x,v.z);
      const fwd=new THREE.Vector3(0,0,1).applyQuaternion(q);
      const side=new THREE.Vector3(1,0,0).applyQuaternion(q);
      const drive=throttle*(boost?43:31);
      chassis.applyImpulse({x:fwd.x*drive*fixed,y:0,z:fwd.z*drive*fixed},true);
      // Lateral tire grip keeps the car controllable while allowing slides.
      const lateral=v.x*side.x+v.z*side.z;
      const grip=handbrake?.72:5.8;
      chassis.applyImpulse({x:-side.x*lateral*grip*fixed,y:0,z:-side.z*lateral*grip*fixed},true);
      const steerPower=Math.min(currentSpeed/5,1.4)*(handbrake?1.35:1);
      chassis.applyTorqueImpulse({x:0,y:steer*steerPower*2.9*fixed,z:0},true);
      if(!throttle && currentSpeed>.15){
        chassis.applyImpulse({x:-v.x*.22*fixed,y:0,z:-v.z*.22*fixed},true);
      }
      if(throttle<0 && currentSpeed>1){
        chassis.applyImpulse({x:-v.x*.65*fixed,y:0,z:-v.z*.65*fixed},true);
      }
      world.step();
      accumulator-=fixed;
    }
    const p=chassis.translation(),r=chassis.rotation();
    car.position.set(p.x,p.y,p.z);car.quaternion.set(r.x,r.y,r.z,r.w);
    const forwardSpeed=velocity.x*forward.x+velocity.z*forward.z;
    wheels.forEach(w=>{
      if(w.front)w.pivot.rotation.y=steer*.38;
      w.tire.rotation.x-=forwardSpeed*dt/0.43;
    });
    const kmh=Math.round(speed*3.6);
    speedEl.textContent=String(kmh).padStart(3,'0');
    gearEl.textContent=throttle<0?'R':kmh<2?'N':'D';
    stateEl.textContent=handbrake?'HANDBRAKE':kmh<2?'PARKED':boost?'BOOST ACTIVE':'DRIVING';

    const carForward=new THREE.Vector3(0,0,1).applyQuaternion(car.quaternion);
    if(cameraMode===0){
      desiredCam.set(p.x-carForward.x*8,p.y+4.1,p.z-carForward.z*8);
      lookAt.set(p.x,p.y+1,p.z);
    }else if(cameraMode===1){
      desiredCam.set(p.x+carForward.x*2.8,p.y+1.6,p.z+carForward.z*2.8);
      lookAt.set(p.x+carForward.x*12,p.y+1,p.z+carForward.z*12);
    }else{
      desiredCam.set(p.x+10,p.y+9,p.z+10);lookAt.set(p.x,p.y,p.z);
    }
    camera.position.lerp(desiredCam,1-Math.pow(.001,dt));
    camera.lookAt(lookAt);
    renderer.render(scene,camera);
    frames++;fpsTime+=dt;
    if(fpsTime>.5){fps=Math.round(frames/fpsTime);fpsEl.textContent=fps+' FPS';frames=0;fpsTime=0;}
    if(p.y < -12 || Math.abs(p.x)>180 || Math.abs(p.z)>180)resetCar();
  }
  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
  loading.style.opacity='0';
  setTimeout(()=>loading.remove(),550);
  toast('WASD to drive • R to reset • C to change camera');
  requestAnimationFrame(animate);
} catch(err) { fail(err); }
