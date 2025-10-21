import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import questions from "./questions";

function useSFX(){
  const ctxRef = useRef(null);
  useEffect(()=>{ try{ ctxRef.current = new (window.AudioContext||window.webkitAudioContext)(); }catch(e){ctxRef.current=null;} },[]);
  const tone=(f,d=120)=>{ const ctx=ctxRef.current; if(!ctx)return; const o=ctx.createOscillator(); const g=ctx.createGain(); o.frequency.value=f; g.gain.value=0.03; o.connect(g); g.connect(ctx.destination); o.start(); setTimeout(()=>o.stop(),d); };
  return { ok:()=>tone(880,140), bad:()=>tone(240,140), fall:()=>tone(110,700), move:()=>tone(520,90), win:()=>{tone(1200,200); setTimeout(()=>tone(1000,150),200);} };
}

function makeCircularPositions(count=20, radius=4.2, height=0){
  const positions=[];
  for(let i=0;i<count;i++){
    const angle = (i/count)*Math.PI*2;
    const x = Math.cos(angle)*radius;
    const z = Math.sin(angle)*radius;
    const y = height;
    const rot = -angle + Math.PI/2;
    positions.push({x,y,z,rot});
  }
  return positions;
}

function createWoodMaterial(){ return new THREE.MeshStandardMaterial({color:0xE6D7C0, metalness:0.1, roughness:0.6}); }
function createToonMaterial(color){ return new THREE.MeshStandardMaterial({color, metalness:0.02, roughness:0.5}); }

export default function App(){
  const mountRef = useRef(null);
  const positions = useRef(makeCircularPositions(20,4.2)).current;
  const cellsRef = useRef([]);
  const tokensRef = useRef({A:null,B:null});
  const [started,setStarted] = useState(false);
  const [showInstructions,setShowInstructions] = useState(false);
  const [turn,setTurn] = useState("A");
  const [posA,setPosA] = useState(0);
  const [posB,setPosB] = useState(0);
  const [scoreA,setScoreA] = useState(0);
  const [scoreB,setScoreB] = useState(0);
  const [failsA,setFailsA] = useState(0);
  const [failsB,setFailsB] = useState(0);
  const [current,setCurrent] = useState(()=>questions[Math.floor(Math.random()*questions.length)]);
  const [message,setMessage] = useState(null);
  const sfx = useSFX();
  const rendererRef = useRef(null);
  const cameraRef = useRef(null);
  const requestRef = useRef(null);

  useEffect(()=>{
    // initialize three.js scene
    const mount = mountRef.current;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xefe9e2); // warm aula background
    const camera = new THREE.PerspectiveCamera(50, mount.clientWidth/mount.clientHeight, 0.1, 100);
    camera.position.set(0,4.8,9.2); camera.lookAt(0,0,0);
    cameraRef.current = camera;
    const renderer = new THREE.WebGLRenderer({antialias:true, alpha:false});
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.shadowMap.enabled = true;
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // lights
    const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.8); scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffffff,0.8); dir.position.set(5,10,5); dir.castShadow=true; scene.add(dir);

    // floor (wood)
    const floorGeo = new THREE.PlaneGeometry(40,40);
    const floor = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({color:0x8b6b4a, roughness:0.9, metalness:0.02}));
    floor.rotation.x = -Math.PI/2; floor.position.y = -0.6; floor.receiveShadow = true; scene.add(floor);

    // round board base
    const boardGeo = new THREE.CylinderGeometry(4.6,4.6,0.28,64);
    const board = new THREE.Mesh(boardGeo, createWoodMaterial()); board.position.y = -0.05; board.receiveShadow=true; scene.add(board);

    # cells around circle
    const cellGeo = new THREE.BoxGeometry(0.9,0.18,0.9);
    const cellColors = [0xf2efe9,0xe8f6f3,0xfff5e6,0xffe9ea];
    for(let i=0;i<positions.length;i++){
      const p = positions[i];
      const mat = createToonMaterial(cellColors[i%cellColors.length]);
      const m = new THREE.Mesh(cellGeo, mat);
      m.position.set(p.x,p.y+0.06,p.z);
      m.rotation.y = p.rot;
      m.castShadow=true; m.receiveShadow=true;
      scene.add(m);
      cellsRef.current.push(m);
      // label
      const canvas = document.createElement('canvas'); canvas.width=128; canvas.height=128;
      const ctx = canvas.getContext('2d'); ctx.fillStyle='rgba(0,0,0,0)'; ctx.fillRect(0,0,128,128);
      ctx.fillStyle = "#2b3b3a"; ctx.font='bold 48px Nunito, sans-serif'; ctx.textAlign='center'; ctx.fillText((i+1).toString(),64,78);
      const tex = new THREE.CanvasTexture(canvas); const sp = new THREE.Sprite(new THREE.SpriteMaterial({map:tex})); sp.scale.set(0.7,0.7,1); sp.position.set(0,0.19,0.46);
      m.add(sp);
    }

    // create realistic silhouette humans (simple low-poly proportions)
    function createSilhouette(color=0x4fb3ff){
      const g = new THREE.Group();
      const mat = createToonMaterial(color);
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28,0.5,4,8), mat); body.position.y = 0.35;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18,16,16), new THREE.MeshStandardMaterial({color:0xffe6cc}));
      head.position.y = 0.9;
      g.add(body, head);
      g.traverse(n=>{ if(n.isMesh){ n.castShadow=true; n.receiveShadow=true; } });
      return g;
    }

    const humanA = createSilhouette(0x3e8fcf); humanA.position.set(positions[0].x-0.15,0.05,positions[0].z-0.05); scene.add(humanA);
    const humanB = createSilhouette(0xffb86b); humanB.position.set(positions[0].x+0.15,0.05,positions[0].z+0.05); scene.add(humanB);
    tokensRef.current.A = humanA; tokensRef.current.B = humanB;

    // subtle camera movement and render loop
    let t=0;
    function animate(){
      t += 0.0035;
      camera.position.x = Math.sin(t)*0.6;
      camera.position.y = 4.6 + Math.sin(t*0.6)*0.08;
      camera.lookAt(0,0,0);
      renderer.render(scene, camera);
      requestRef.current = requestAnimationFrame(animate);
    }
    animate();

    function onResize(){ const w = mount.clientWidth, h = mount.clientHeight; renderer.setSize(w,h); camera.aspect = w/h; camera.updateProjectionMatrix(); }
    window.addEventListener('resize', onResize);

    return ()=>{ cancelAnimationFrame(requestRef.current); window.removeEventListener('resize', onResize); mount.removeChild(renderer.domElement); renderer.dispose(); };
  },[]);

  // move token with simple tween
  function moveToken(player,index){
    const token = tokensRef.current[player]; if(!token) return;
    const p = positions[index];
    const start = token.position.clone();
    const end = {x:p.x + (player==='B'?0.18:-0.18), y:0.05, z:p.z};
    const dur = 420; const startTime = performance.now();
    function frame(now){
      const tt = Math.min(1,(now-startTime)/dur);
      const et = 1 - Math.pow(1-tt,3);
      token.position.x = start.x + (end.x-start.x)*et;
      token.position.y = start.y + (end.y-start.y)*et + Math.sin(et*Math.PI)*0.15;
      token.position.z = start.z + (end.z-start.z)*et;
      if(tt<1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // fall animation for player (3 fails): fall and respawn
  function fallAndRespawn(player){
    const token = tokensRef.current[player]; if(!token) return;
    const start = token.position.clone();
    const dur = 900; const startTime = performance.now();
    function frame(now){
      const tt = Math.min(1,(now-startTime)/dur);
      // fall: rotate and descend, fade via scale
      token.rotation.x = tt*2.5;
      token.position.y = start.y - (tt*3.5);
      token.scale.setScalar(1-tt*0.85);
      if(tt<1) requestAnimationFrame(frame);
      else {
        // respawn at start
        token.scale.setScalar(1);
        const home = positions[0];
        token.position.set(home.x + (player==='B'?0.18:-0.18), 0.05, home.z);
        token.rotation.set(0,0,0);
      }
    }
    requestAnimationFrame(frame);
  }

  // handle answer logic including 3-fails rule
  function answer(choiceId){
    const player = turn;
    const correct = current.correct === choiceId;
    if(correct){
      sfx.ok();
      if(player==='A'){ setScoreA(v=>v+10); setPosA(v=>{ const nv=Math.min(19,v+1); moveToken('A',nv); return nv; }); setFailsA(0); }
    else{ setScoreB(v=>v+10); setPosB(v=>{ const nv=Math.min(19,v+1); moveToken('B',nv); return nv; }); setFailsB(0); }
      setMessage({type:'ok', text:'✅ Correcto'});
    } else {
      sfx.bad();
      if(player==='A'){ setFailsA(f=>f+1); setPosA(v=>{ const nv=Math.max(0,v-1); moveToken('A',nv); return nv; }); }
      else{ setFailsB(f=>f+1); setPosB(v=>{ const nv=Math.max(0,v-1); moveToken('B',nv); return nv; }); }
      setMessage({type:'bad', text:'❌ Incorrecto'});
      // check fall
      setTimeout(()=>{
        if(player==='A' && (failsA+1)>=3){ sfx.fall(); fallAndRespawn('A'); setPosA(0); setFailsA(0); setMessage({type:'bad', text:'💥 Has caído al vacío — vuelves al inicio'}); }
        if(player==='B' && (failsB+1)>=3){ sfx.fall(); fallAndRespawn('B'); setPosB(0); setFailsB(0); setMessage({type:'bad', text:'💥 Has caído al vacío — vuelves al inicio'}); }
      },350);
    }
    // next turn & new question
    setTimeout(()=>{ setTurn(t=> t==='A'?'B':'A'); setCurrent(questions[Math.floor(Math.random()*questions.length)]); setMessage(null); },900);
  }

  function startGame(){ setStarted(true); setShowInstructions(false); }
  function resetAll(){ setStarted(false); setTurn('A'); setPosA(0); setPosB(0); setScoreA(0); setScoreB(0); setFailsA(0); setFailsB(0); setCurrent(questions[Math.floor(Math.random()*questions.length)]); setMessage(null); }

  return (
    <div className="app">
      {!started && (
        <div className="start-screen">
          <h1>🎯 Caza el Material Correcto — Aula Natural</h1>
          <div className="start-buttons">
            <button className="play" onClick={startGame}>▶️ Jugar</button>
            <button onClick={()=>setShowInstructions(i=>!i)}>{showInstructions? '🔙 Ocultar instrucciones':'ℹ️ Instrucciones'}</button>
            <button onClick={resetAll}>🧭 Créditos / Reiniciar</button>
          </div>
          {showInstructions && (
            <div className="instructions">
              <h3>Instrucciones</h3>
              <ul>
                <li>Lee la pregunta y elige la opción correcta.</li>
                <li>Al acertar avanzas; al fallar retrocedes.</li>
                <li>Si un jugador falla 3 veces seguidas, cae al vacío y vuelve al inicio.</li>
                <li>Gana quien llegue primero a la última casilla.</li>
              </ul>
            </div>
          )}
        </div>
      )}

  (truncated to avoid exceeding message length)
