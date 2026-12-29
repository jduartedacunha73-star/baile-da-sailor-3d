  (async () => {
    // Para rodar no GitHub Pages ou local, mantenha './models'.
    // Para editar no AI Studio puxando os bonecos do seu GitHub Pages, troque por:
    // const MODELS_BASE_URL = 'https://SEU_USUARIO.github.io/SEU_REPO/models';
    const MODELS_BASE_URL = './models';
    const [PACK_1, PACK_2, PACK_3, PACK_4, PACK_5] = await Promise.all([
      fetch(`${MODELS_BASE_URL}/character_pack_1.json`).then(r => r.json()),
      fetch(`${MODELS_BASE_URL}/character_pack_2.json`).then(r => r.json()),
      fetch(`${MODELS_BASE_URL}/character_pack_3.json`).then(r => r.json()),
      fetch(`${MODELS_BASE_URL}/character_pack_4.json`).then(r => r.json()),
      fetch(`${MODELS_BASE_URL}/character_pack_5.json`).then(r => r.json()),
    ]);
    const BONE_NAMES = PACK_1.bones.map(b => b.name);
    const FOOT_CLEARANCE = 0.058;

    function b64ToUint8(b64) {
      const bin = atob(b64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    }

    // --- Renderer ---
    const canvas = document.getElementById('stage');
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setClearColor(0x121216, 1);

    const scene = new THREE.Scene();

    // --- Camera & Orbit ---
    const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.05, 50);
    const orbit = {
      target: new THREE.Vector3(0, 0.49, 0),
      theta: 0.44,
      phi: 1.38,
      radius: 2.75,
      targetTheta: 0.44,
      targetPhi: 1.38,
      targetRadius: 2.75,
      dragging: false,
      lastX: 0,
      lastY: 0,
    };

    function updateCamera(instant) {
      const k = instant ? 1 : 0.14;
      orbit.theta += (orbit.targetTheta - orbit.theta) * k;
      orbit.phi += (orbit.targetPhi - orbit.phi) * k;
      orbit.radius += (orbit.targetRadius - orbit.radius) * k;
      const sp = Math.sin(orbit.phi);
      camera.position.set(
        orbit.target.x + orbit.radius * sp * Math.sin(orbit.theta),
        orbit.target.y + orbit.radius * Math.cos(orbit.phi),
        orbit.target.z + orbit.radius * sp * Math.cos(orbit.theta)
      );
      camera.lookAt(orbit.target);
    }
    updateCamera(true);

    let camMode = 'manual'; // manual | auto | orbit | hero | handheld | pulse | drone
    let baseFov = 38;
    let camClock = 0;

    function setCamMode(mode) {
      camMode = (camMode === mode && mode !== 'manual') ? 'manual' : mode;
      document.querySelectorAll('.cammode-btn').forEach(btn => {
        const active = btn.dataset.cammode === camMode;
        btn.classList.toggle('bg-pink-500/30', active);
        btn.classList.toggle('text-pink-100', active);
        btn.classList.toggle('border', active);
        btn.classList.toggle('border-pink-400/50', active);
      });
    }

    let dragDist = 0;
    let activeAngleBtn = 'camThreeQuarter';
    function syncAngleBtns() {
      ['camFront', 'camThreeQuarter', 'camSide'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const active = id === activeAngleBtn;
        el.classList.toggle('bg-white/15', active);
        el.classList.toggle('text-white', active);
        el.classList.toggle('text-zinc-300', !active);
      });
    }

    canvas.addEventListener('pointerdown', (e) => {
      orbit.dragging = true;
      dragDist = 0;
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!orbit.dragging) return;
      const dx = e.clientX - orbit.lastX;
      const dy = e.clientY - orbit.lastY;
      dragDist += Math.hypot(dx, dy);
      // Só cancela modos automáticos de trajetória em arrasto real (>6px); mantém 'pulse' (Zoom Batida) ativo!
      if (dragDist > 6 && camMode !== 'manual' && camMode !== 'pulse') {
        setCamMode('manual');
      }
      orbit.lastX = e.clientX;
      orbit.lastY = e.clientY;
      orbit.targetTheta -= dx * 0.008;
      orbit.targetPhi = Math.max(0.28, Math.min(2.2, orbit.targetPhi - dy * 0.007));
    });
    canvas.addEventListener('pointerup', () => { orbit.dragging = false; });
    canvas.addEventListener('pointercancel', () => { orbit.dragging = false; });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      orbit.targetRadius = Math.max(1.0, Math.min(5.5, orbit.targetRadius + e.deltaY * 0.002));
    }, { passive: false });

    // --- Studio Lighting (palco limpo sem fundo) ---
    scene.add(new THREE.HemisphereLight(0xf8f8ff, 0x3b3544, 1.05));
    const keyLight = new THREE.DirectionalLight(0xfff4ea, 1.6);
    keyLight.position.set(2.4, 3.2, 3.0);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xf9a8d4, 0.78);
    rimLight.position.set(-2.6, 2.0, -2.2);
    scene.add(rimLight);
    const fillLight = new THREE.DirectionalLight(0xc7d2fe, 0.55);
    fillLight.position.set(-2.2, 1.1, 2.4);
    scene.add(fillLight);

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sctx = shadowCanvas.getContext('2d');
    const grad = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(0,0,0,0.48)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.18)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    // Grade minimalista de chão apenas para leitura de profundidade 3D (eixo X/Z), sem cenário/fundo
    const floorGrid = new THREE.GridHelper(3.4, 14, 0xec4899, 0x2e2e3a);
    floorGrid.material.opacity = 0.28;
    floorGrid.material.transparent = true;
    floorGrid.position.y = 0.001;
    scene.add(floorGrid);

    const texLoader = new THREE.TextureLoader();
    const _vL = new THREE.Vector3();
    const _vR = new THREE.Vector3();

    function buildCharacter(pack, xPos) {
      const posU16 = new Uint16Array(b64ToUint8(pack.pos).buffer);
      const uvU16 = new Uint16Array(b64ToUint8(pack.uv).buffer);
      const nrmI8 = new Int8Array(b64ToUint8(pack.nrm).buffer);
      const idxArr = pack.indexType === 'u32'
        ? new Uint32Array(b64ToUint8(pack.idx).buffer)
        : new Uint16Array(b64ToUint8(pack.idx).buffer);
      const skinIdxU8 = b64ToUint8(pack.skinIdx);
      const skinWgtU8 = b64ToUint8(pack.skinWgt);

      const vc = pack.vertexCount;
      const positions = new Float32Array(vc * 3);
      const uvs = new Float32Array(vc * 2);
      const normals = new Float32Array(vc * 3);
      const skinIndices = new Uint16Array(vc * 4);
      const skinWeights = new Float32Array(vc * 4);

      const [minX, minY, minZ] = pack.vmin;
      const [spanX, spanY, spanZ] = pack.vspan;

      for (let i = 0; i < vc; i++) {
        positions[i * 3]     = minX + (posU16[i * 3] / 65535) * spanX;
        positions[i * 3 + 1] = minY + (posU16[i * 3 + 1] / 65535) * spanY;
        positions[i * 3 + 2] = minZ + (posU16[i * 3 + 2] / 65535) * spanZ;
        uvs[i * 2]     = uvU16[i * 2] / 65535;
        uvs[i * 2 + 1] = uvU16[i * 2 + 1] / 65535;
        normals[i * 3]     = nrmI8[i * 3] / 127;
        normals[i * 3 + 1] = nrmI8[i * 3 + 1] / 127;
        normals[i * 3 + 2] = nrmI8[i * 3 + 2] / 127;
      }
      for (let i = 0; i < vc * 4; i++) {
        skinIndices[i] = skinIdxU8[i];
        skinWeights[i] = skinWgtU8[i] / 255;
      }

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
      geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
      geometry.setIndex(new THREE.BufferAttribute(idxArr, 1));
      geometry.computeBoundingSphere();

      const baseTex = texLoader.load(pack.basecolor);
      baseTex.encoding = THREE.sRGBEncoding;
      baseTex.flipY = true;
      const normalTex = texLoader.load(pack.normal);
      normalTex.flipY = true;

      const material = new THREE.MeshStandardMaterial({
        map: baseTex,
        normalMap: normalTex,
        normalScale: new THREE.Vector2(0.72, 0.72),
        roughness: 0.72,
        metalness: 0.08,
        skinning: true,
      });

      const boneList = [];
      const bonesByName = {};
      pack.bones.forEach((b) => {
        const bone = new THREE.Bone();
        bone.name = b.name;
        if (b.parent === -1) {
          bone.position.set(b.pos[0], b.pos[1], b.pos[2]);
        } else {
          const p = pack.bones[b.parent];
          bone.position.set(b.pos[0] - p.pos[0], b.pos[1] - p.pos[1], b.pos[2] - p.pos[2]);
          boneList[b.parent].add(bone);
        }
        boneList.push(bone);
        bonesByName[b.name] = bone;
      });

      const group = new THREE.Group();
      group.position.x = xPos;
      scene.add(group);

      const mesh = new THREE.SkinnedMesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.add(boneList[0]);
      mesh.bind(new THREE.Skeleton(boneList));
      group.add(mesh);

      const skelHelper = new THREE.SkeletonHelper(mesh);
      skelHelper.visible = false;
      skelHelper.material.depthTest = false;
      skelHelper.material.transparent = true;
      skelHelper.material.opacity = 0.85;
      scene.add(skelHelper);

      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9, 0.9),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.002;
      group.add(shadow);

      return {
        pack, group, mesh, bonesByName, skelHelper, shadow,
        hipRestY: pack.bones[0].pos[1],
        hipRestZ: pack.bones[0].pos[2],
      };
    }

    const char1 = buildCharacter(PACK_1, -0.95); char1.group.position.z = -0.45;
    const char2 = buildCharacter(PACK_2,  0.95); char2.group.position.z = -0.45;
    const char3 = buildCharacter(PACK_3, -0.48); char3.group.position.z =  0.00;
    const char4 = buildCharacter(PACK_4,  0.48); char4.group.position.z =  0.00;
    const char5 = buildCharacter(PACK_5,  0.00); char5.group.position.z =  0.46;
    const allChars = [char1, char2, char3, char4, char5];

    function applyPoseToChar(c, pose) {
      const hip = c.bonesByName['hips'];
      hip.position.set(
        pose.hipOffset[0],
        c.hipRestY + pose.hipOffset[1],
        c.hipRestZ + pose.hipOffset[2]
      );
      for (const n of BONE_NAMES) {
        const r = pose.rot[n];
        c.bonesByName[n].rotation.set(r[0], r[1], r[2], 'YXZ');
      }
      hip.updateMatrixWorld(true);
      c.bonesByName['ankle_L'].getWorldPosition(_vL);
      c.bonesByName['ankle_R'].getWorldPosition(_vR);
      const lowestFootY = Math.min(_vL.y, _vR.y);
      hip.position.y += (FOOT_CLEARANCE + (pose.airLift || 0)) - lowestFootY;

      c.shadow.position.x = hip.position.x * 0.65;
      const lift = Math.max(0, pose.airLift || 0);
      const s = Math.max(0.75, 1 - lift * 3.8);
      c.shadow.scale.set(s, s, 1);
      c.shadow.material.opacity = Math.max(0.45, 1 - lift * 12);
    }

    // --- Reusable Pose Helpers ---
    function createEmptyPose() {
      const rot = {};
      for (const n of BONE_NAMES) rot[n] = [0, 0, 0];
      return { hipOffset: [0, 0, 0], rot, airLift: 0 };
    }
    function addPose(p, name, rx, ry, rz) {
      p.rot[name][0] += rx;
      p.rot[name][1] += ry;
      p.rot[name][2] += rz;
    }
    function smoothstep(a, b, x) {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    }
    function easeInOut(t) {
      const c = Math.max(0, Math.min(1, t));
      return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
    }
    const TAU = Math.PI * 2;

    function lerpPose(a, b, t) {
      const out = createEmptyPose();
      for (let i = 0; i < 3; i++) out.hipOffset[i] = a.hipOffset[i] + (b.hipOffset[i] - a.hipOffset[i]) * t;
      for (const n of BONE_NAMES) {
        out.rot[n][0] = a.rot[n][0] + (b.rot[n][0] - a.rot[n][0]) * t;
        out.rot[n][1] = a.rot[n][1] + (b.rot[n][1] - a.rot[n][1]) * t;
        out.rot[n][2] = a.rot[n][2] + (b.rot[n][2] - a.rot[n][2]) * t;
      }
      out.airLift = (a.airLift || 0) + ((b.airLift || 0) - (a.airLift || 0)) * t;
      return out;
    }

    // Helper para montar uma coreografia fechada em blocos com crossfade automático
    function buildRoutine(blocks, totalBeats) {
      return function evalRoutine(beatTotal) {
        const b = ((beatTotal % totalBeats) + totalBeats) % totalBeats;
        let idx = 0;
        for (let i = 0; i < blocks.length; i++) {
          if (b >= blocks[i].start && b < blocks[i].end) {
            idx = i;
            break;
          }
        }
        const blk = blocks[idx];
        const local = b - blk.start;
        const len = blk.end - blk.start;
        let pose = blk.eval(local);
        const fade = Math.min(0.42, len * 0.14);
        if (local > len - fade) {
          const nextBlk = blocks[(idx + 1) % blocks.length];
          pose = lerpPose(pose, nextBlk.eval(0), smoothstep(len - fade, len, local));
        }
        return { pose, phaseIdx: idx };
      };
    }

    // =========================================================================
    // 1. THRILLER — Michael Jackson (48 batidas — Refrão completo baseado em NgMiS4jy3Sk 0:05–0:42!)
    // =========================================================================
    function thrillerPrepKnee(local) {
      // 0:05–0:08: Inclina de frente com braços abertos -> joelho direito alto -> base aberta com virada rápida de cabeça
      const p = createEmptyPose();
      const dip = Math.sin(clamp01(local / 2) * Math.PI);
      const kneeUp = smoothstep(1.3, 2.2, local) * (1 - smoothstep(3.0, 3.8, local));
      const snap = smoothstep(4.0, 4.4, local) * (1 - smoothstep(5.4, 6.0, local));

      p.hipOffset[1] = -0.06 * dip;
      p.hipOffset[2] = 0.05 * kneeUp;
      addPose(p, 'hips', 0.22 * dip + 0.08 * snap, -0.14 * dip + 0.16 * snap, 0.06 * kneeUp);
      addPose(p, 'spine', 0.20 * dip, 0.06 * snap, 0);
      addPose(p, 'chest', 0.14 * dip, -0.10 * snap, 0);
      addPose(p, 'head', -0.18 * snap, -0.45 * snap, 0.12 * snap);

      // Braços abertos pra trás no impulso -> solta na base aberta
      const armSpread = -0.82 + 0.25 * dip;
      addPose(p, 'shoulder_L', -0.25 * dip, -0.35 * dip, armSpread);
      addPose(p, 'elbow_L', 0, -0.25 - 0.15 * dip, 0.12);
      addPose(p, 'shoulder_R', -0.25 * dip,  0.35 * dip, -armSpread);
      addPose(p, 'elbow_R', 0,  0.25 + 0.15 * dip, -0.12);

      // Elevação de joelho direito (0:06)
      const kBase = 0.22 + 0.28 * dip;
      addPose(p, 'thigh_L', -kBase * 0.85, 0,  0.12 + 0.08 * snap);
      addPose(p, 'knee_L',   kBase * 1.45, 0,  0);
      addPose(p, 'ankle_L', -kBase * 0.55, 0,  0);
      addPose(p, 'thigh_R', -kBase * 0.85 - kneeUp * 1.15, 0, -0.12 - 0.08 * snap);
      addPose(p, 'knee_R',   kBase * 1.45 + kneeUp * 1.32, 0,  0);
      addPose(p, 'ankle_R', -kBase * 0.55 - kneeUp * 0.25, 0,  0);
      return p;
    }

    function thrillerSlideClap(local) {
      // 0:09–0:15: Slide lateral com ponta do pé -> duas palmas REAIS tocando em arco acima da cabeça!
      const p = createEmptyPose();
      const slide = smoothstep(0.0, 2.2, local) * (1 - 0.45 * smoothstep(3.4, 4.2, local));
      const shimmy = local < 4 ? Math.sin(local * TAU * 2.2) * 0.20 : 0;
      const up = local >= 3.8 ? smoothstep(3.8, 4.35, local) * (1 - 0.25 * smoothstep(7.4, 8.0, local)) : 0;
      const clapClosed = local >= 4.0 ? Math.pow(Math.max(0, Math.sin((local - 4.0) * Math.PI)), 0.55) : 0;
      const clapBeat = local >= 4.0 ? Math.abs(Math.sin((local - 4.0) * Math.PI)) : 0;

      p.hipOffset[0] = 0.14 * slide;
      p.hipOffset[2] = 0.08 * slide;
      addPose(p, 'hips', 0.10 + 0.08 * slide, 0.34 * slide, -0.09 * slide);
      addPose(p, 'spine', 0.08 - 0.10 * up, -0.14 * slide, shimmy * 0.32);
      addPose(p, 'chest', 0.06 - 0.10 * up, shimmy * 0.50 + 0.12 * slide, shimmy * 0.36);
      addPose(p, 'head', 0.04 - 0.14 * up, -0.22 * slide, 0.10 * slide);

      if (local < 3.8) {
        addPose(p, 'shoulder_L', -0.12 + shimmy * 0.22, -0.22 + shimmy * 0.38, -1.00 + shimmy * 0.30);
        addPose(p, 'elbow_L', 0, -0.45, 0.20);
        addPose(p, 'shoulder_R', -0.12 - shimmy * 0.22,  0.22 + shimmy * 0.38,  1.00 + shimmy * 0.30);
        addPose(p, 'elbow_R', 0,  0.45, -0.20);
      } else {
        // Cinemática verificada: shZ=±1.65, elZ=±0.70, shY=∓0.18 -> mãos se tocam acima da cabeça!
        const shZ = (1.18 + 0.47 * clapClosed) * up - 1.00 * (1 - up);
        const elZ = (0.28 + 0.42 * clapClosed) * up + 0.15 * (1 - up);
        addPose(p, 'shoulder_L', 0.0, -0.18 * up,  shZ);
        addPose(p, 'elbow_L',    0.0, -0.10 * (1 - clapClosed),  elZ);
        addPose(p, 'wrist_L',    0.0,  0.0, 0.15 * clapClosed);
        addPose(p, 'shoulder_R', 0.0,  0.18 * up, -shZ);
        addPose(p, 'elbow_R',    0.0,  0.10 * (1 - clapClosed), -elZ);
        addPose(p, 'wrist_R',    0.0,  0.0, -0.15 * clapClosed);
      }

      const k = 0.20 + 0.26 * slide + 0.12 * clapBeat;
      addPose(p, 'thigh_L', -k * 0.85,  0.08,  0.12 + 0.20 * slide);
      addPose(p, 'knee_L',   k * 1.48,  0, 0);
      addPose(p, 'ankle_L', -k * 0.58,  0, 0);
      addPose(p, 'thigh_R', -k * 0.85,  0.08, -0.14);
      addPose(p, 'knee_R',   k * 1.48,  0, 0);
      addPose(p, 'ankle_R', -k * 0.58,  0, 0);
      return p;
    }

    function thrillerStepOutProfile(local) {
      // 0:16–0:19: Passo com joelho levantado -> abertura -> giro de perfil 90° -> flexão à frente com garras
      const p = createEmptyPose();
      const stepKnee = smoothstep(0.0, 0.8, local) * (1 - smoothstep(1.1, 1.8, local));
      const profile = smoothstep(2.4, 3.4, local) * (1 - smoothstep(4.4, 5.2, local));
      const crouchFwd = smoothstep(4.4, 5.4, local);

      p.hipOffset[0] = -0.10 * profile;
      p.hipOffset[2] = 0.12 * smoothstep(0, 2, local);
      addPose(p, 'hips', 0.12 + 0.22 * crouchFwd, -1.25 * profile, 0.08 * profile);
      addPose(p, 'spine', 0.10 + 0.26 * crouchFwd, 0.20 * profile, 0);
      addPose(p, 'chest', 0.08 + 0.18 * crouchFwd, 0.28 * profile, 0);
      addPose(p, 'head', -0.10 * crouchFwd, 0.65 * profile, 0);

      // Braços abrem em oposição no perfil, depois fecham em garras à frente
      addPose(p, 'shoulder_L', -0.20 - 0.35 * crouchFwd, -0.85 * crouchFwd - 0.55 * profile, -0.92 + 0.55 * profile + 0.45 * crouchFwd);
      addPose(p, 'elbow_L', 0, -0.42 - 0.52 * crouchFwd, 0.24 * crouchFwd);
      addPose(p, 'wrist_L', 0.55 * crouchFwd, 0, 0);
      addPose(p, 'shoulder_R', -0.20 - 0.35 * crouchFwd,  0.85 * crouchFwd + 0.45 * profile,  0.92 - 0.45 * profile - 0.45 * crouchFwd);
      addPose(p, 'elbow_R', 0,  0.42 + 0.52 * crouchFwd, -0.24 * crouchFwd);
      addPose(p, 'wrist_R', 0.55 * crouchFwd, 0, 0);

      const k = 0.24 + 0.30 * crouchFwd + 0.18 * profile;
      addPose(p, 'thigh_L', -k * 0.85 - stepKnee * 0.90, 0,  0.14 + 0.08 * (1 - profile));
      addPose(p, 'knee_L',   k * 1.48 + stepKnee * 1.15, 0,  0);
      addPose(p, 'ankle_L', -k * 0.55 - stepKnee * 0.22, 0,  0);
      addPose(p, 'thigh_R', -k * 0.85, 0, -0.14 - 0.08 * (1 - profile));
      addPose(p, 'knee_R',   k * 1.48, 0,  0);
      addPose(p, 'ankle_R', -k * 0.55, 0,  0);
      return p;
    }

    function thrillerLungeClaws(local) {
      // 0:20–0:22: Avanço profundo (lunge) de perfil para a direita com garras -> afundo largo pra esquerda -> retorno centro
      const p = createEmptyPose();
      const lungeR = smoothstep(0.0, 0.9, local) * (1 - smoothstep(2.0, 2.8, local));
      const lungeL = smoothstep(2.2, 3.1, local) * (1 - smoothstep(4.2, 5.0, local));
      const dir = lungeR - lungeL;

      p.hipOffset[0] = -0.22 * dir;
      p.hipOffset[1] = -0.12 * (lungeR + lungeL);
      p.hipOffset[2] = 0.14 * lungeR + 0.05 * lungeL;

      addPose(p, 'hips', 0.28 * (lungeR + lungeL), -1.05 * lungeR + 0.82 * lungeL, -0.10 * dir);
      addPose(p, 'spine', 0.26 * (lungeR + lungeL), -0.18 * dir, 0.08 * dir);
      addPose(p, 'chest', 0.22 * (lungeR + lungeL), -0.22 * dir, 0.08 * dir);
      addPose(p, 'head', -0.22 * (lungeR + lungeL), 0.35 * dir, 0);

      // Garras estendidas bem pra frente no lunge
      addPose(p, 'shoulder_L', -0.35 - 0.30 * (lungeR + lungeL), -1.35 * lungeR - 0.95 * lungeL, -0.35 + 0.30 * lungeR);
      addPose(p, 'elbow_L', 0, -0.35 - 0.35 * (lungeR + lungeL), 0.22);
      addPose(p, 'wrist_L', 0.65 * (lungeR + lungeL), 0, 0);
      addPose(p, 'shoulder_R', -0.35 - 0.30 * (lungeR + lungeL),  1.35 * lungeL + 0.95 * lungeR,  0.35 - 0.30 * lungeL);
      addPose(p, 'elbow_R', 0,  0.35 + 0.35 * (lungeR + lungeL), -0.22);
      addPose(p, 'wrist_R', 0.65 * (lungeR + lungeL), 0, 0);

      // Afundo largo assimétrico
      const kL = 0.22 + 0.58 * lungeL + 0.22 * lungeR;
      const kR = 0.22 + 0.58 * lungeR + 0.22 * lungeL;
      addPose(p, 'thigh_L', -kL * 0.88 - 0.18 * lungeL, 0,  0.16 + 0.26 * lungeL);
      addPose(p, 'knee_L',   kL * 1.48, 0, 0);
      addPose(p, 'ankle_L', -kL * 0.55, 0, 0);
      addPose(p, 'thigh_R', -kR * 0.88 - 0.18 * lungeR, 0, -0.16 - 0.26 * lungeR);
      addPose(p, 'knee_R',   kR * 1.48, 0, 0);
      addPose(p, 'ankle_R', -kR * 0.55, 0, 0);
      return p;
    }

    function thrillerFloorToSky(local) {
      // 0:23–0:25: QUEDA TOTAL NO CHÃO (mãos quase tocando o solo!) -> Explosão pro céu na ponta dos pés!
      const p = createEmptyPose();
      const down = smoothstep(0.0, 0.8, local) * (1 - smoothstep(2.1, 2.9, local));
      const sky = smoothstep(3.2, 4.1, local) * (1 - smoothstep(5.4, 6.0, local));

      p.hipOffset[1] = -0.34 * down + 0.10 * sky;
      addPose(p, 'hips', 0.56 * down - 0.10 * sky, 0, 0);
      addPose(p, 'spine', 0.48 * down - 0.16 * sky, 0, 0);
      addPose(p, 'chest', 0.36 * down - 0.14 * sky, 0, 0);
      addPose(p, 'head', 0.25 * down - 0.32 * sky, 0, 0);

      // No chão: braços descem retos tocando o solo; no céu: dois braços esticados retos acima!
      if (sky > 0.05) {
        addPose(p, 'shoulder_L', -0.15 * (1 - sky), 0,  1.52 * sky - 1.15 * (1 - sky));
        addPose(p, 'elbow_L', 0, 0, 0.08 * sky);
        addPose(p, 'shoulder_R', -0.15 * (1 - sky), 0, -1.52 * sky + 1.15 * (1 - sky));
        addPose(p, 'elbow_R', 0, 0, -0.08 * sky);
      } else {
        addPose(p, 'shoulder_L', 0.22 * down, -0.35 * down, -1.25 - 0.12 * down);
        addPose(p, 'elbow_L', 0, -0.18 * down, 0.10);
        addPose(p, 'shoulder_R', 0.22 * down,  0.35 * down,  1.25 + 0.12 * down);
        addPose(p, 'elbow_R', 0,  0.18 * down, -0.10);
      }

      const k = 0.18 + 0.88 * down - 0.16 * sky;
      const tiptoe = 0.48 * sky;
      addPose(p, 'thigh_L', -k * 0.96, 0,  0.12 + 0.12 * down);
      addPose(p, 'knee_L',   k * 1.56, 0,  0);
      addPose(p, 'ankle_L', -k * 0.54 + tiptoe, 0, 0);
      addPose(p, 'thigh_R', -k * 0.96, 0, -0.12 - 0.12 * down);
      addPose(p, 'knee_R',   k * 1.56, 0,  0);
      addPose(p, 'ankle_R', -k * 0.54 + tiptoe, 0, 0);
      return p;
    }

    function thrillerZombieWalk(local) {
      // 0:26–0:29: Marcha zumbi com base aberta, balanço lateral e garras dobradas no peito
      const p = createEmptyPose();
      const sway = Math.sin(local * Math.PI);
      const hit = Math.abs(Math.sin(local * Math.PI));

      p.hipOffset[0] = 0.10 * sway;
      p.hipOffset[2] = 0.08 * (local / 4);
      addPose(p, 'hips', 0.18, 0.36 * sway, -0.08 * sway);
      addPose(p, 'spine', 0.16, -0.18 * sway, 0.10 * sway);
      addPose(p, 'chest', 0.18, 0.26 * sway, 0.12 * sway);
      addPose(p, 'head', -0.08, -0.24 * sway, -0.14 * sway);

      addPose(p, 'shoulder_L', -0.32, -1.18 + 0.20 * sway, -0.32 + 0.18 * hit);
      addPose(p, 'elbow_L', -0.22, -0.85, 0.52);
      addPose(p, 'wrist_L', 0.62, 0, 0);
      addPose(p, 'shoulder_R', -0.32,  1.18 + 0.20 * sway,  0.32 - 0.18 * hit);
      addPose(p, 'elbow_R',  0.22,  0.85, -0.52);
      addPose(p, 'wrist_R', 0.62, 0, 0);

      const k = 0.28 + 0.18 * hit;
      addPose(p, 'thigh_L', -k * 0.82 - Math.max(0, sway) * 0.26, 0,  0.16);
      addPose(p, 'knee_L',   k * 1.42 + Math.max(0, sway) * 0.32, 0,  0);
      addPose(p, 'ankle_L', -k * 0.54, 0, 0);
      addPose(p, 'thigh_R', -k * 0.82 - Math.max(0, -sway) * 0.26, 0, -0.16);
      addPose(p, 'knee_R',   k * 1.42 + Math.max(0, -sway) * 0.32, 0,  0);
      addPose(p, 'ankle_R', -k * 0.54, 0, 0);
      return p;
    }

    function thrillerProfileLeaps(local) {
      // 0:30–0:35: Saltos/chutes de perfil 90° com garras altas (esquerda -> direita -> esquerda)
      const p = createEmptyPose();
      const hop1 = smoothstep(0.0, 0.8, local) * (1 - smoothstep(1.6, 2.3, local));
      const hop2 = smoothstep(2.6, 3.4, local) * (1 - smoothstep(4.2, 5.0, local));
      const side = hop1 - hop2;

      p.hipOffset[0] = 0.16 * side;
      p.hipOffset[1] = 0.10 * (hop1 + hop2);
      addPose(p, 'hips', 0.12, 1.32 * side, -0.10 * side);
      addPose(p, 'spine', 0.08, -0.22 * side, 0.10 * side);
      addPose(p, 'chest', 0.06, -0.18 * side, 0.12 * side);
      addPose(p, 'head', -0.16 * (hop1 + hop2), -0.45 * side, 0.12 * side);

      // Dois braços em garras altas / retos pro alto nos saltos
      const armUp = hop1 + hop2;
      addPose(p, 'shoulder_L', -0.18 * armUp, -0.22 * armUp,  1.42 * armUp - 0.82 * (1 - armUp));
      addPose(p, 'elbow_L', 0, -0.28 * armUp, 0.32 * armUp);
      addPose(p, 'wrist_L', 0.55 * armUp, 0, 0);
      addPose(p, 'shoulder_R', -0.18 * armUp,  0.22 * armUp, -1.42 * armUp + 0.82 * (1 - armUp));
      addPose(p, 'elbow_R', 0,  0.28 * armUp, -0.32 * armUp);
      addPose(p, 'wrist_R', 0.55 * armUp, 0, 0);

      // Elevação de joelho/chute no ar
      const liftL = hop2;
      const liftR = hop1;
      const k = 0.24 + 0.16 * (1 - armUp);
      addPose(p, 'thigh_L', -k * 0.82 - liftL * 0.92, 0,  0.14 + 0.12 * hop1);
      addPose(p, 'knee_L',   k * 1.45 + liftL * 1.10, 0,  0);
      addPose(p, 'ankle_L', -k * 0.54 + 0.30 * hop1, 0, 0);
      addPose(p, 'thigh_R', -k * 0.82 - liftR * 0.92, 0, -0.14 - 0.12 * hop2);
      addPose(p, 'knee_R',   k * 1.45 + liftR * 1.10, 0,  0);
      addPose(p, 'ankle_R', -k * 0.54 + 0.30 * hop2, 0, 0);
      return p;
    }

    function thrillerWhipFinalLunge(local) {
      // 0:36–0:42: Agachamento mãos nos joelhos -> Chicote de cabeça -> Deslocamento -> Pose final em lunge baixo com garras!
      const p = createEmptyPose();
      const squat = smoothstep(0.0, 0.9, local) * (1 - smoothstep(1.8, 2.4, local));
      const whip = smoothstep(2.0, 2.7, local) * (1 - smoothstep(3.4, 4.0, local));
      const sumo = smoothstep(3.4, 4.1, local) * (1 - smoothstep(4.5, 5.0, local));
      const finalLunge = smoothstep(4.5, 5.3, local);

      p.hipOffset[0] = -0.14 * whip + 0.18 * finalLunge;
      p.hipOffset[1] = -0.16 * squat - 0.18 * sumo - 0.16 * finalLunge;
      p.hipOffset[2] = 0.16 * finalLunge;

      addPose(p, 'hips', 0.28 * squat + 0.32 * sumo + 0.34 * finalLunge, -0.35 * whip + 0.92 * finalLunge, -0.10 * whip);
      addPose(p, 'spine', 0.26 * squat + 0.30 * sumo + 0.28 * finalLunge, -0.25 * whip, 0.12 * whip);
      addPose(p, 'chest', 0.20 * squat + 0.24 * sumo + 0.22 * finalLunge, -0.32 * whip, 0.18 * whip);
      // Chicote forte de cabeça (0:39) -> olhar fixo na câmera no lunge final (0:42)
      addPose(p, 'head', -0.14 * squat - 0.28 * finalLunge, -0.78 * whip - 0.65 * finalLunge, -0.36 * whip);

      // Mãos nos joelhos -> garras abertas apontadas pra câmera no lunge final
      if (finalLunge > 0.15) {
        addPose(p, 'shoulder_L', -0.45 * finalLunge, -1.22 * finalLunge, -0.42 * finalLunge - 0.95 * (1 - finalLunge));
        addPose(p, 'elbow_L', 0, -0.58 * finalLunge, 0.25 * finalLunge);
        addPose(p, 'wrist_L', 0.68 * finalLunge, 0, 0);
        addPose(p, 'shoulder_R', -0.45 * finalLunge,  1.22 * finalLunge,  0.42 * finalLunge + 0.95 * (1 - finalLunge));
        addPose(p, 'elbow_R', 0,  0.58 * finalLunge, -0.25 * finalLunge);
        addPose(p, 'wrist_R', 0.68 * finalLunge, 0, 0);
      } else {
        const kneeHands = squat + sumo;
        addPose(p, 'shoulder_L', 0.14 * kneeHands, -0.26 * kneeHands, -1.08 - 0.18 * whip);
        addPose(p, 'elbow_L', 0, -0.35 * kneeHands, 0.22 * kneeHands);
        addPose(p, 'shoulder_R', 0.14 * kneeHands,  0.26 * kneeHands,  1.08 + 0.18 * whip);
        addPose(p, 'elbow_R', 0,  0.35 * kneeHands, -0.22 * kneeHands);
      }

      const kL = 0.20 + 0.56 * squat + 0.62 * sumo + 0.64 * finalLunge;
      const kR = 0.20 + 0.56 * squat + 0.62 * sumo + 0.26 * finalLunge;
      addPose(p, 'thigh_L', -kL * 0.90, 0,  0.18 + 0.24 * sumo + 0.20 * finalLunge);
      addPose(p, 'knee_L',   kL * 1.50, 0,  0);
      addPose(p, 'ankle_L', -kL * 0.56, 0,  0);
      addPose(p, 'thigh_R', -kR * 0.90, 0, -0.18 - 0.24 * sumo - 0.22 * finalLunge);
      addPose(p, 'knee_R',   kR * 1.50, 0,  0);
      addPose(p, 'ankle_R', -kR * 0.56, 0,  0);
      return p;
    }

    const thrillerRoutine = buildRoutine([
      { start: 0,  end: 6,  label: '0:05–0:08 · Prep Inclinado + Joelho Alto',        eval: thrillerPrepKnee },
      { start: 6,  end: 14, label: '0:09–0:15 · Slide Lateral + Palmas Acima',        eval: thrillerSlideClap },
      { start: 14, end: 20, label: '0:16–0:19 · Step-Out + Perfil Zumbi',             eval: thrillerStepOutProfile },
      { start: 20, end: 26, label: '0:20–0:22 · Afundo Lateral + Garras',             eval: thrillerLungeClaws },
      { start: 26, end: 32, label: '0:23–0:25 · Mãos no Chão → Explosão pro Céu',     eval: thrillerFloorToSky },
      { start: 32, end: 36, label: '0:26–0:29 · Marcha Zumbi com Garras',             eval: thrillerZombieWalk },
      { start: 36, end: 42, label: '0:30–0:35 · Saltos/Chutes Perfil + Garras',       eval: thrillerProfileLeaps },
      { start: 42, end: 48, label: '0:36–0:42 · Chicote + Lunge Zumbi Final',         eval: thrillerWhipFinalLunge },
    ], 48);

    // =========================================================================
    // 2. BATE COXA — FitDance (Pedro Sampaio, MC Marsha, MC Iguinho CT) — 48 batidas / 7 blocos REAIS!
    // Baseado na análise quadro a quadro (1 fps) de 0:10 a 1:12 de yjAKVc_odaU.
    // =========================================================================
    function bcArmsHighWave(local) {
      // 0:10–0:16: Base larga, braços alternando retos pro céu -> desce dobrando cotovelo e soltando o quadril
      const p = createEmptyPose();
      const sway = Math.sin(local * Math.PI * 0.5);
      const upR = smoothstep(0.0, 0.9, local) * (1 - smoothstep(1.8, 2.8, local));
      const upL = smoothstep(2.4, 3.2, local) * (1 - smoothstep(4.2, 5.2, local));
      const drop = smoothstep(4.2, 5.8, local);

      p.hipOffset[0] = 0.08 * sway;
      p.hipOffset[1] = -0.06 * drop;
      addPose(p, 'hips', 0.12 + 0.10 * drop, 0.24 * sway, -0.09 * sway);
      addPose(p, 'spine', 0.08 + 0.10 * drop, -0.10 * sway, 0.08 * sway);
      addPose(p, 'chest', 0.06, 0.14 * sway, 0.08 * sway);
      addPose(p, 'head', -0.10 * (upR + upL) + 0.08 * drop, -0.18 * sway, 0);

      addPose(p, 'shoulder_L', -0.12 * drop, -0.22 * drop,  1.52 * upL - 0.92 * (1 - upL));
      addPose(p, 'elbow_L', 0, -0.22 * (1 - upL), 0.18 * upL);
      addPose(p, 'shoulder_R', -0.12 * drop,  0.22 * drop, -1.52 * upR + 0.92 * (1 - upR));
      addPose(p, 'elbow_R', 0,  0.22 * (1 - upR), -0.18 * upR);

      const k = 0.24 + 0.22 * drop + 0.10 * Math.abs(sway);
      addPose(p, 'thigh_L', -k * 0.88, 0,  0.22);
      addPose(p, 'knee_L',   k * 1.48, 0,  0);
      addPose(p, 'ankle_L', -k * 0.56, 0,  0);
      addPose(p, 'thigh_R', -k * 0.88, 0, -0.22);
      addPose(p, 'knee_R',   k * 1.48, 0,  0);
      addPose(p, 'ankle_R', -k * 0.56, 0,  0);
      return p;
    }

    function bcDiagKneeSpin180(local) {
      // 0:17–0:24: Braço diagonal alto -> puxa à cabeça -> joelho alto -> giro de costas 180° erguendo braço e joelho!
      const p = createEmptyPose();
      const diag = smoothstep(0.0, 1.0, local) * (1 - smoothstep(2.4, 3.2, local));
      const kneeUp = smoothstep(3.0, 3.8, local) * (1 - smoothstep(4.6, 5.4, local));
      const spin180 = smoothstep(5.4, 6.8, local) * (1 - smoothstep(7.6, 8.0, local));

      p.hipOffset[0] = -0.12 * diag + 0.10 * kneeUp;
      addPose(p, 'hips', 0.10, -0.28 * diag + Math.PI * spin180, -0.08 * diag);
      addPose(p, 'spine', 0.08, 0.12 * diag, 0.06 * diag);
      addPose(p, 'chest', 0.06, 0.14 * diag, 0);
      addPose(p, 'head', -0.14 * (diag + spin180), 0.25 * diag, 0);

      // Braço esquerdo estica diagonal -> ambos abrem no joelho alto -> braço direito reto pro céu no giro 180°
      addPose(p, 'shoulder_L', -0.10, -0.20 * diag,  1.28 * diag - 0.55 * kneeUp - 0.85 * (1 - diag - kneeUp));
      addPose(p, 'elbow_L', 0, -0.25, 0.15 * diag);
      addPose(p, 'shoulder_R', -0.10,  0.18 * spin180, -1.52 * spin180 + 0.55 * kneeUp + 0.85 * (1 - spin180 - kneeUp));
      addPose(p, 'elbow_R', 0,  0.22 * (1 - spin180), -0.15 * spin180);

      const liftR = Math.max(kneeUp, spin180 * 0.85);
      const k = 0.24 + 0.16 * diag;
      addPose(p, 'thigh_L', -k * 0.86, 0,  0.20);
      addPose(p, 'knee_L',   k * 1.46, 0,  0);
      addPose(p, 'ankle_L', -k * 0.56, 0,  0);
      addPose(p, 'thigh_R', -k * 0.86 - liftR * 1.15, 0, -0.20);
      addPose(p, 'knee_R',   k * 1.46 + liftR * 1.32, 0,  0);
      addPose(p, 'ankle_R', -k * 0.56 - liftR * 0.25, 0,  0);
      return p;
    }

    function bcFloorArchDrop(local) {
      // 0:25–0:30 (4 fps + ajuste fino!):
      //   0:25.0–0:25.75: desce no sumô varrendo os braços pros lados
      //   0:26.0–0:27.0: NO CHÃO com arco/diamante acima da cabeça -> AS COXAS BATEM 3 VEZES (ABRE-FECHA x3)!
      //   0:27.25–0:27.5: chicote explosivo em 0.5s — pernas esticam largas, tronco dobra >90° e braços voam PRA TRÁS E PRO ALTO!
      const p = createEmptyPose();
      const holdLow = smoothstep(0.9, 1.5, local) * (1 - smoothstep(4.0, 4.45, local));
      const wideSweep = smoothstep(0.3, 1.0, local) * (1 - smoothstep(1.5, 2.0, local));
      const whipDrop = smoothstep(4.4, 4.85, local) * (1 - smoothstep(5.55, 6.1, local));
      const kneeUp = smoothstep(6.2, 6.9, local) * (1 - smoothstep(7.5, 8.0, local));

      // 3 batidas nítidas de coxa (abre-fecha-bate x3) enquanto agachado no chão com mãos acima da cabeça!
      let thighClap = 0;
      if (local >= 1.35 && local <= 4.15) {
        const u = (local - 1.35) / (4.15 - 1.35); // 0..1 ao longo do hold no chão
        const w = Math.cos(u * Math.PI * 6.0);    // 3 ciclos completos de fechar-e-abrir!
        thighClap = Math.pow(Math.max(0, -w), 0.72); // 1 = coxas fechando/BATENDO forte!
      }

      p.hipOffset[1] = -0.36 * holdLow - 0.14 * wideSweep - 0.10 * whipDrop - 0.03 * thighClap;
      p.hipOffset[2] = -0.10 * holdLow;

      addPose(p, 'hips', 0.24 * holdLow + 0.88 * whipDrop, 0, 0);
      addPose(p, 'spine', 0.12 * holdLow + 0.72 * whipDrop, 0, 0);
      addPose(p, 'chest', 0.06 * holdLow + 0.45 * whipDrop, 0, 0);
      addPose(p, 'head', -0.26 * holdLow + 0.52 * whipDrop - 0.10 * kneeUp, 0, 0);

      if (whipDrop > 0.15) {
        addPose(p, 'shoulder_L',  0.55 * whipDrop,  0.52 * whipDrop,  0.65 * whipDrop - 0.8 * (1 - whipDrop));
        addPose(p, 'elbow_L',     0, 0, 0.10);
        addPose(p, 'shoulder_R',  0.55 * whipDrop, -0.52 * whipDrop, -0.65 * whipDrop + 0.8 * (1 - whipDrop));
        addPose(p, 'elbow_R',     0, 0, -0.10);
      } else if (holdLow > 0.12) {
        const arc = holdLow;
        addPose(p, 'shoulder_L', 0, -0.18 * arc,  1.62 * arc);
        addPose(p, 'elbow_L',    0,  0,           0.70 * arc);
        addPose(p, 'shoulder_R', 0,  0.18 * arc, -1.62 * arc);
        addPose(p, 'elbow_R',    0,  0,          -0.70 * arc);
      } else {
        addPose(p, 'shoulder_L', -0.12, 0, -0.95 + 1.15 * wideSweep + 0.35 * kneeUp);
        addPose(p, 'elbow_L', 0, -0.18, 0.14);
        addPose(p, 'shoulder_R', -0.12, 0,  0.95 - 1.15 * wideSweep - 0.35 * kneeUp);
        addPose(p, 'elbow_R', 0,  0.18, -0.14);
      }

      // Abertura das coxas oscila forte pra DENTRO (-0.08 rad) e PRA FORA (+0.54 rad) nas 3 batidas!
      const k = 0.16 + 0.96 * holdLow + 0.30 * wideSweep - 0.08 * whipDrop;
      const spread = holdLow > 0.25
        ? (0.52 - 0.60 * thighClap)
        : (0.24 + 0.16 * whipDrop);
      const yawThigh = holdLow > 0.25 ? (0.28 - 0.42 * thighClap) : 0;

      addPose(p, 'thigh_L', -k * 0.96 - kneeUp * 1.08,  yawThigh,  spread);
      addPose(p, 'knee_L',   k * 1.68 + kneeUp * 1.26,  0,         0);
      addPose(p, 'ankle_L', -k * 0.70 - kneeUp * 0.22,  0,        -spread * 0.4);
      addPose(p, 'thigh_R', -k * 0.96,                 -yawThigh, -spread);
      addPose(p, 'knee_R',   k * 1.68,                  0,         0);
      addPose(p, 'ankle_R', -k * 0.70,                  0,         spread * 0.4);
      return p;
    }

    function bcProfileKick(local) {
      // 0:31–0:37: Giro de perfil 90° com braço reto pro céu -> volta de frente com chute/joelho alto à frente -> onda lateral
      const p = createEmptyPose();
      const prof = smoothstep(0.0, 1.0, local) * (1 - smoothstep(2.0, 2.8, local));
      const kick = smoothstep(2.2, 3.0, local) * (1 - smoothstep(3.8, 4.5, local));
      const wave = local >= 4.0 ? Math.sin((local - 4.0) * Math.PI * 1.5) : 0;

      p.hipOffset[0] = 0.12 * prof + 0.08 * wave;
      addPose(p, 'hips', 0.10, -1.32 * prof + 0.25 * wave, -0.08 * wave);
      addPose(p, 'spine', 0.08, 0.22 * prof, 0.08 * wave);
      addPose(p, 'chest', 0.06, 0.26 * prof, 0.08 * wave);
      addPose(p, 'head', -0.14 * prof, 0.45 * prof - 0.18 * wave, 0);

      addPose(p, 'shoulder_L', -0.10, -0.15 * prof,  1.52 * prof - 0.85 * (1 - prof) + 0.35 * wave);
      addPose(p, 'elbow_L', 0, -0.22 * (1 - prof), 0.18 * prof);
      addPose(p, 'shoulder_R', -0.10,  0.15 * prof, -1.52 * kick + 0.85 * (1 - kick) - 0.35 * wave);
      addPose(p, 'elbow_R', 0,  0.22 * (1 - kick), -0.18 * kick);

      const k = 0.22 + 0.14 * Math.abs(wave);
      addPose(p, 'thigh_L', -k * 0.86 - kick * 1.25, 0,  0.18);
      addPose(p, 'knee_L',   k * 1.46 + kick * 1.10, 0,  0);
      addPose(p, 'ankle_L', -k * 0.56 - kick * 0.22, 0,  0);
      addPose(p, 'thigh_R', -k * 0.86, 0, -0.18);
      addPose(p, 'knee_R',   k * 1.46, 0,  0);
      addPose(p, 'ankle_R', -k * 0.56, 0,  0);
      return p;
    }

    function bcPairBump(local) {
      // 0:39–0:45 (verificado em 4 fps!):
      //   PARCEIROS FRENTE A FRENTE segurando as mãos na altura do peito!
      //   Batem a COXA/JOELHO com snap rápido (~0.5–0.75s) + recuo agachado + duplo bate-coxa explosivo!
      const p = createEmptyPose();
      const turn = smoothstep(0.0, 0.55, local) * (1 - smoothstep(7.4, 8.0, local));

      // Picos exatos de impacto das coxas (0:39.25, 0:40.25, recuo agachado 0:41.75, duplo explosivo 0:43.25 + 0:44.0, recuo 0:44.75)
      const b1 = Math.exp(-Math.pow((local - 1.0) / 0.34, 2));
      const b2 = Math.exp(-Math.pow((local - 2.3) / 0.38, 2));
      const recoil1 = Math.exp(-Math.pow((local - 3.6) / 0.55, 2));
      const b3 = Math.exp(-Math.pow((local - 5.0) / 0.34, 2));
      const b4 = Math.exp(-Math.pow((local - 6.0) / 0.34, 2));
      const recoil2 = Math.exp(-Math.pow((local - 7.0) / 0.45, 2));
      const bump = Math.min(1, b1 * 0.78 + b2 * 1.0 + b3 * 1.05 + b4 * 0.92);
      const recoil = Math.min(1, recoil1 + recoil2);

      // Aproxima em direção ao parceiro no centro!
      p.hipOffset[0] = (0.31 + 0.06 * bump) * turn;
      p.hipOffset[1] = -0.09 * recoil;
      p.hipOffset[2] = 0.04 * bump - 0.05 * recoil;

      // Perfil completo virando UM DE FRENTE PRO OUTRO (espelhado em Boneco 2 no loop!)
      addPose(p, 'hips', 0.14 + 0.12 * recoil - 0.08 * bump, 1.50 * turn, -0.07 * bump);
      addPose(p, 'spine', 0.10 + 0.14 * recoil, -0.08 * turn, 0);
      addPose(p, 'chest', 0.10 + 0.12 * recoil, -0.10 * turn, 0);
      addPose(p, 'head', -0.08 - 0.08 * recoil, -0.10 * turn, 0);

      // Mãos estendidas à frente na altura do peito segurando as mãos do parceiro!
      addPose(p, 'shoulder_L', -0.22, -1.28 * turn, -0.18 + 0.10 * recoil);
      addPose(p, 'elbow_L',     0,    -0.68 * turn,  0.20);
      addPose(p, 'wrist_L',     0.18,  0,            0);
      addPose(p, 'shoulder_R', -0.22,  1.28 * turn,  0.18 - 0.10 * recoil);
      addPose(p, 'elbow_R',     0,     0.68 * turn, -0.20);
      addPose(p, 'wrist_R',     0.18,  0,            0);

      // Perna da frente (esq) dá o snap rápido de joelho ~90° batendo na coxa do parceiro!
      const kBase = 0.26 + 0.34 * recoil;
      addPose(p, 'thigh_L', -kBase * 0.85 - bump * 1.28,  0.08 * bump,  0.14);
      addPose(p, 'knee_L',   kBase * 1.48 + bump * 1.32,  0,            0);
      addPose(p, 'ankle_L', -kBase * 0.56 - bump * 0.24,  0,            0);
      addPose(p, 'thigh_R', -kBase * 0.88 + 0.14 * bump,  0,           -0.14);
      addPose(p, 'knee_R',   kBase * 1.48 - 0.12 * bump,  0,            0);
      addPose(p, 'ankle_R', -kBase * 0.56,                0,            0);
      return p;
    }

    function bcChorusWideArms(local) {
      // 0:49–1:01: Base super larga alternando braços retos pro céu no refrão -> cruza braços no agachamento
      const p = createEmptyPose();
      const alt = Math.sin(local * Math.PI * 1.0);
      const upR = Math.max(0, alt);
      const upL = Math.max(0, -alt);
      const cross = smoothstep(3.8, 4.6, local);

      p.hipOffset[0] = 0.10 * alt;
      p.hipOffset[1] = -0.12 * cross;
      addPose(p, 'hips', 0.12 + 0.16 * cross, 0.24 * alt, -0.09 * alt);
      addPose(p, 'spine', 0.08 + 0.14 * cross, -0.10 * alt, 0.08 * alt);
      addPose(p, 'chest', 0.06, 0.12 * alt, 0.08 * alt);
      addPose(p, 'head', -0.10 * (upR + upL), -0.14 * alt, 0);

      if (cross > 0.2) {
        addPose(p, 'shoulder_L', -0.25 * cross, -1.05 * cross, -0.45);
        addPose(p, 'elbow_L', 0, -0.65 * cross, 0.35);
        addPose(p, 'shoulder_R', -0.25 * cross,  1.05 * cross,  0.45);
        addPose(p, 'elbow_R', 0,  0.65 * cross, -0.35);
      } else {
        addPose(p, 'shoulder_L', 0, 0,  1.54 * upL - 0.88 * (1 - upL));
        addPose(p, 'elbow_L', 0, -0.16 * (1 - upL), 0.14 * upL);
        addPose(p, 'shoulder_R', 0, 0, -1.54 * upR + 0.88 * (1 - upR));
        addPose(p, 'elbow_R', 0,  0.16 * (1 - upR), -0.14 * upR);
      }

      const k = 0.28 + 0.34 * cross + 0.12 * Math.abs(alt);
      addPose(p, 'thigh_L', -k * 0.90, 0,  0.26);
      addPose(p, 'knee_L',   k * 1.52, 0,  0);
      addPose(p, 'ankle_L', -k * 0.58, 0,  0);
      addPose(p, 'thigh_R', -k * 0.90, 0, -0.26);
      addPose(p, 'knee_R',   k * 1.52, 0,  0);
      addPose(p, 'ankle_R', -k * 0.58, 0,  0);
      return p;
    }

    function bcPointSkySumo(local) {
      // 1:02–1:12: Base fechada apontando pro céu -> abre base -> chicote de cabeça pra baixo -> sumô mãos nos joelhos olhando câmera!
      const p = createEmptyPose();
      const sky = smoothstep(0.0, 0.8, local) * (1 - smoothstep(1.8, 2.5, local));
      const whip = smoothstep(2.4, 3.2, local) * (1 - smoothstep(4.0, 4.6, local));
      const sumo = smoothstep(4.2, 5.0, local);

      p.hipOffset[1] = 0.04 * sky - 0.14 * whip - 0.22 * sumo;
      addPose(p, 'hips', -0.06 * sky + 0.56 * whip + 0.42 * sumo, 0, 0);
      addPose(p, 'spine', -0.08 * sky + 0.46 * whip + 0.34 * sumo, 0, 0);
      addPose(p, 'chest', -0.08 * sky + 0.34 * whip + 0.26 * sumo, 0, 0);
      addPose(p, 'head', -0.24 * sky + 0.42 * whip - 0.38 * sumo, 0, 0);

      if (sky > 0.2) {
        addPose(p, 'shoulder_L', 0, -0.10 * sky,  1.52 * sky);
        addPose(p, 'elbow_L', 0, 0, 0.10 * sky);
        addPose(p, 'shoulder_R', 0,  0.10 * sky, -1.52 * sky);
        addPose(p, 'elbow_R', 0, 0, -0.10 * sky);
      } else {
        const kneeHold = Math.max(whip * 0.6, sumo);
        addPose(p, 'shoulder_L', 0.16 * kneeHold, -0.28 * kneeHold, -1.04);
        addPose(p, 'elbow_L', 0, -0.34 * kneeHold, 0.20 * kneeHold);
        addPose(p, 'shoulder_R', 0.16 * kneeHold,  0.28 * kneeHold,  1.04);
        addPose(p, 'elbow_R', 0,  0.34 * kneeHold, -0.20 * kneeHold);
      }

      const k = 0.16 + 0.36 * whip + 0.72 * sumo;
      const spread = 0.10 + 0.24 * whip + 0.32 * sumo;
      addPose(p, 'thigh_L', -k * 0.94, 0,  spread);
      addPose(p, 'knee_L',   k * 1.56, 0,  0);
      addPose(p, 'ankle_L', -k * 0.58, 0,  0);
      addPose(p, 'thigh_R', -k * 0.94, 0, -spread);
      addPose(p, 'knee_R',   k * 1.56, 0,  0);
      addPose(p, 'ankle_R', -k * 0.58, 0,  0);
      return p;
    }

    const bateCoxaRoutine = buildRoutine([
      { start: 0,  end: 6,  label: '0:10–0:16 · Braço Alto Alternado + Onda',        eval: bcArmsHighWave },
      { start: 6,  end: 14, label: '0:17–0:24 · Diagonal + Joelho + Giro 180°',      eval: bcDiagKneeSpin180 },
      { start: 14, end: 22, label: '0:25–0:30 · Sumô no Chão Arco + Chicote',        eval: bcFloorArchDrop },
      { start: 22, end: 28, label: '0:31–0:37 · Perfil 90° + Chute/Joelho Alto',     eval: bcProfileKick },
      { start: 28, end: 36, label: '0:38–0:48 · Bate Coxa Frente a Frente!',         eval: bcPairBump },
      { start: 36, end: 42, label: '0:49–1:01 · Base Larga + Braços pro Céu',        eval: bcChorusWideArms },
      { start: 42, end: 48, label: '1:02–1:12 · Aponta Céu + Chicote + Sumô',        eval: bcPointSkySumo },
    ], 48);

    // =========================================================================
    // 3. JET SKI — FitDance (Pedro Sampaio, Melody, MC Meno K) — 32 batidas / 6 blocos REAIS!
    // Baseado na análise quadro a quadro (1 fps) de 0:14 a 0:45 do vídeo oficial FitDance.
    // =========================================================================
    function jsCrossToV(local) {
      // 0:14.00–0:17.50 (4 fps!):
      //   0:14.00–0:14.50: Braços em X no rosto + troca rápida joelho esq → joelho dir!
      //   0:14.75: Abre T-pose com joelho alto!
      //   0:15.25–0:15.75: Braços retos pro céu → abre em V/estrela!
      //   0:16.00–0:17.50: 4 hits rápidos inclinando tronco e puxando cotovelo ao rosto!
      const p = createEmptyPose();
      const cross = 1 - smoothstep(0.95, 1.35, local);
      const tOpen = smoothstep(0.95, 1.30, local) * (1 - smoothstep(1.55, 1.90, local));
      const skyV = smoothstep(1.55, 2.00, local) * (1 - smoothstep(2.45, 2.85, local));
      const elbowWave = local >= 2.6 ? Math.sin((local - 2.6) * Math.PI * 2.8) : 0;

      // Alternância rápida joelho esq → joelho dir dentro de 0.5s!
      const kneeL = smoothstep(0.0, 0.25, local) * (1 - smoothstep(0.45, 0.70, local));
      const kneeR = smoothstep(0.60, 0.90, local) * (1 - smoothstep(1.30, 1.60, local));

      p.hipOffset[0] = 0.08 * elbowWave;
      p.hipOffset[1] = -0.06 * Math.abs(elbowWave);
      addPose(p, 'hips', 0.10 + 0.08 * Math.abs(elbowWave), 0.16 * elbowWave, -0.09 * elbowWave);
      addPose(p, 'spine', 0.08, -0.10 * elbowWave, 0.08 * elbowWave);
      addPose(p, 'chest', 0.06, -0.12 * elbowWave, 0.10 * elbowWave);
      addPose(p, 'head', -0.08 * skyV, -0.18 * elbowWave, -0.06 * elbowWave);

      if (cross > 0.25) {
        // X cruzado na frente do peito/rosto
        addPose(p, 'shoulder_L', -0.45, -1.35,  0.42);
        addPose(p, 'elbow_L',     0,    -1.25,  0.45);
        addPose(p, 'shoulder_R', -0.45,  1.35, -0.42);
        addPose(p, 'elbow_R',     0,     1.25, -0.45);
      } else if (tOpen > 0.25) {
        // 0:14.75: T-pose aberta
        addPose(p, 'shoulder_L', 0, 0,  0.08);
        addPose(p, 'elbow_L',    0, 0,  0.10);
        addPose(p, 'shoulder_R', 0, 0, -0.08);
        addPose(p, 'elbow_R',    0, 0, -0.10);
      } else if (skyV > 0.2) {
        // 0:15.25–0:15.75: retos pro céu → abre em V/estrela
        const vSpread = smoothstep(1.9, 2.5, local);
        addPose(p, 'shoulder_L', 0, 0,  1.52 - 0.82 * vSpread);
        addPose(p, 'elbow_L',    0, 0,  0.08);
        addPose(p, 'shoulder_R', 0, 0, -1.52 + 0.82 * vSpread);
        addPose(p, 'elbow_R',    0, 0, -0.08);
      } else {
        // 0:16.00–0:17.50: 4 hits rápidos de cotovelo
        const lUp = Math.max(0, elbowWave);
        const rUp = Math.max(0, -elbowWave);
        addPose(p, 'shoulder_L', -0.18, -0.25 * lUp,  0.55 * lUp - 0.72 * (1 - lUp));
        addPose(p, 'elbow_L',     0,    -0.55 * lUp,  0.85 * lUp);
        addPose(p, 'shoulder_R', -0.18,  0.25 * rUp, -0.55 * rUp + 0.72 * (1 - rUp));
        addPose(p, 'elbow_R',     0,     0.55 * rUp, -0.85 * rUp);
      }

      const k = 0.22 + 0.14 * Math.abs(elbowWave);
      addPose(p, 'thigh_L', -k * 0.85 - kneeL * 1.15, 0,  0.20);
      addPose(p, 'knee_L',   k * 1.48 + kneeL * 1.32, 0,  0);
      addPose(p, 'ankle_L', -k * 0.56 - kneeL * 0.22, 0,  0);
      addPose(p, 'thigh_R', -k * 0.85 - kneeR * 1.15, 0, -0.20);
      addPose(p, 'knee_R',   k * 1.48 + kneeR * 1.32, 0,  0);
      addPose(p, 'ankle_R', -k * 0.56 - kneeR * 0.22, 0,  0);
      return p;
    }

    function jsProfileMount(local) {
      // 0:17.75–0:21.00 (4 fps!):
      //   0:17.75–0:19.00: giro de perfil 90° com joelho alto no ar olhando sobre o ombro
      //   0:19.50–0:20.50: salta/monta no jet ski agachando fundo com mãos no guidão à frente
      //   0:20.75–0:21.00: puxa acelerador subindo o tronco e olhando pra câmera!
      const p = createEmptyPose();
      const turn = smoothstep(0.0, 1.0, local);
      const kneeHigh = smoothstep(0.4, 1.3, local) * (1 - smoothstep(2.4, 3.1, local));
      const rideLow = smoothstep(2.8, 3.6, local) * (1 - smoothstep(4.8, 5.5, local));
      const revUp = smoothstep(4.6, 5.5, local);

      p.hipOffset[0] = -0.10 * turn;
      p.hipOffset[1] = -0.24 * rideLow - 0.08 * revUp;
      addPose(p, 'hips', 0.22 * rideLow + 0.08 * revUp, -1.42 * turn, 0);
      addPose(p, 'spine', 0.24 * rideLow - 0.08 * revUp, 0.14 * turn, 0);
      addPose(p, 'chest', 0.18 * rideLow - 0.06 * revUp, 0.16 * turn, 0);
      addPose(p, 'head', -0.14 * rideLow, 0.85 * turn, 0);

      // Mãos estendidas no guidão e puxando o acelerador em revUp
      const pull = revUp * 0.35;
      addPose(p, 'shoulder_L', -0.22 + pull, -1.28 * turn, -0.24);
      addPose(p, 'elbow_L',     0,           -0.38 - pull,  0.14);
      addPose(p, 'shoulder_R', -0.22 + pull,  1.28 * turn,  0.24);
      addPose(p, 'elbow_R',     0,            0.38 + pull, -0.14);

      const k = 0.24 + 0.62 * rideLow + 0.22 * revUp;
      addPose(p, 'thigh_L', -k * 0.92 - kneeHigh * 1.15, 0,  0.16);
      addPose(p, 'knee_L',   k * 1.56 + kneeHigh * 1.32, 0,  0);
      addPose(p, 'ankle_L', -k * 0.60 - kneeHigh * 0.22, 0,  0);
      addPose(p, 'thigh_R', -k * 0.92, 0, -0.16);
      addPose(p, 'knee_R',   k * 1.56, 0,  0);
      addPose(p, 'ankle_R', -k * 0.60, 0,  0);
      return p;
    }

    function jsBackSumo(local) {
      // 0:21.25–0:23.75 (4 fps!):
      //   0:21.25–0:21.75: gira de costas 180° abrindo os cotovelos
      //   0:22.00–0:22.75: cai no SUMÔ PROFUNDO com mãos apoiadas nos joelhos!
      //   0:23.00–0:23.75: sobe passando as mãos pelos quadris/lombar!
      const p = createEmptyPose();
      const spin = smoothstep(0.0, 1.2, local);
      const sumo = smoothstep(1.4, 2.3, local) * (1 - smoothstep(3.8, 4.7, local));
      const rise = smoothstep(3.8, 5.2, local);

      p.hipOffset[1] = -0.34 * sumo - 0.08 * rise;
      addPose(p, 'hips', 0.42 * sumo - 0.08 * rise, -Math.PI * (0.5 + 0.5 * spin), 0);
      addPose(p, 'spine', 0.34 * sumo - 0.06 * rise, 0, 0);
      addPose(p, 'chest', 0.22 * sumo, 0, 0);
      addPose(p, 'head', -0.22 * sumo, 0, 0);

      // Mãos descem nos joelhos no sumô → sobem pro quadril na subida!
      addPose(p, 'shoulder_L', 0.14 * sumo, -0.26 * sumo, -1.04 + 0.28 * rise);
      addPose(p, 'elbow_L',    0,           -0.32 * sumo - 0.55 * rise, 0.24 * rise);
      addPose(p, 'shoulder_R', 0.14 * sumo,  0.26 * sumo,  1.04 - 0.28 * rise);
      addPose(p, 'elbow_R',    0,            0.32 * sumo + 0.55 * rise, -0.24 * rise);

      const k = 0.22 + 0.90 * sumo + 0.10 * rise;
      addPose(p, 'thigh_L', -k * 0.96, 0,  0.22 + 0.28 * sumo);
      addPose(p, 'knee_L',   k * 1.66, 0,  0);
      addPose(p, 'ankle_L', -k * 0.68, 0,  0);
      addPose(p, 'thigh_R', -k * 0.96, 0, -0.22 - 0.28 * sumo);
      addPose(p, 'knee_R',   k * 1.66, 0,  0);
      addPose(p, 'ankle_R', -k * 0.68, 0,  0);
      return p;
    }

    function jsPointAndFace(local) {
      // 0:24.00–0:25.75 (4 fps!):
      //   0:24.25–0:24.50: volta de frente apontando braço esquerdo pro céu
      //   0:24.75–0:25.00: troca RÁPIDA pro braço direito!
      //   0:25.25–0:25.75: duas mãos em moldura ao lado do rosto balançando tronco!
      const p = createEmptyPose();
      const leftUp = smoothstep(0.0, 0.8, local) * (1 - smoothstep(1.8, 2.3, local));
      const rightUp = smoothstep(1.9, 2.4, local) * (1 - smoothstep(3.2, 3.7, local));
      const frameFace = smoothstep(3.5, 4.2, local);
      const sway = Math.sin(local * Math.PI * 1.4);

      p.hipOffset[0] = 0.08 * sway;
      addPose(p, 'hips', 0.12, 0.18 * sway, -0.07 * sway);
      addPose(p, 'spine', 0.08, -0.10 * sway, 0.06 * sway);
      addPose(p, 'chest', 0.06, 0.10 * sway, 0.06 * sway);
      addPose(p, 'head', -0.10 * (leftUp + rightUp), -0.16 * sway, 0.10 * frameFace * sway);

      if (frameFace > 0.25) {
        addPose(p, 'shoulder_L', -0.25 * frameFace, -0.42 * frameFace,  0.65 * frameFace);
        addPose(p, 'elbow_L',     0,                -0.68 * frameFace,  0.98 * frameFace);
        addPose(p, 'shoulder_R', -0.25 * frameFace,  0.42 * frameFace, -0.65 * frameFace);
        addPose(p, 'elbow_R',     0,                 0.68 * frameFace, -0.98 * frameFace);
      } else {
        addPose(p, 'shoulder_L', 0, 0,  1.54 * leftUp - 0.85 * (1 - leftUp));
        addPose(p, 'elbow_L',    0, -0.18 * (1 - leftUp), 0.10 * leftUp);
        addPose(p, 'shoulder_R', 0, 0, -1.54 * rightUp + 0.85 * (1 - rightUp));
        addPose(p, 'elbow_R',    0,  0.18 * (1 - rightUp), -0.10 * rightUp);
      }

      const k = 0.24 + 0.16 * frameFace;
      addPose(p, 'thigh_L', -k * 0.86, 0,  0.22);
      addPose(p, 'knee_L',   k * 1.48, 0,  0);
      addPose(p, 'ankle_L', -k * 0.56, 0,  0);
      addPose(p, 'thigh_R', -k * 0.86, 0, -0.22);
      addPose(p, 'knee_R',   k * 1.48, 0,  0);
      addPose(p, 'ankle_R', -k * 0.56, 0,  0);
      return p;
    }

    function jsSweepAndSpin(local) {
      // 0:27-0:30 (batidas 22..28): Braços esticados varrendo ESQ (0:27) -> DIR (0:28) -> Giro costas c/ mãos na cabeça (0:29-0:30)!
      const p = createEmptyPose();
      if (local < 3.2) {
        const dir = local < 1.6 ? -1 : 1; // esq depois dir
        const s = smoothstep(0.0, 0.5, local % 1.6);
        p.hipOffset[0] = dir * 0.08 * s;
        addPose(p, 'hips', 0.14, dir * 0.28 * s, -dir * 0.10 * s);
        addPose(p, 'spine', 0.10, dir * 0.12 * s, -dir * 0.12 * s);
        addPose(p, 'chest', 0.08, dir * 0.18 * s, -dir * 0.10 * s);
        addPose(p, 'head', -0.04, dir * 0.22 * s, 0);

        // Os dois braços retos apontando pro mesmo lado (varrendo o guidão!)
        addPose(p, 'shoulder_L', 0, -1.25 - dir * 0.55, -0.18 + dir * 0.10);
        addPose(p, 'elbow_L', 0, -0.15, 0.08);
        addPose(p, 'shoulder_R', 0,  1.25 - dir * 0.55,  0.18 + dir * 0.10);
        addPose(p, 'elbow_R', 0,  0.15, -0.08);

        const k = 0.28 + 0.14 * s;
        addPose(p, 'thigh_L', -k * 0.85, 0.08, 0.24);
        addPose(p, 'knee_L', k * 1.48, 0, 0);
        addPose(p, 'thigh_R', -k * 0.85, -0.08, -0.24);
        addPose(p, 'knee_R', k * 1.48, 0, 0);
      } else {
        // Giro de costas com mãos passando acima da cabeça (0:29-0:30)!
        const t = smoothstep(3.2, 5.2, local);
        const yaw = t * Math.PI * 2; // giro completo voltando de frente pro final!
        p.airLift = Math.sin(t * Math.PI) * 0.022;
        addPose(p, 'hips', 0.08, yaw, 0);
        addPose(p, 'chest', 0.06, 0, 0);
        addPose(p, 'head', -0.06, 0, 0);

        // Mãos dobradas acima da cabeça/cabelo
        addPose(p, 'shoulder_L', -0.22, -0.35, 1.18);
        addPose(p, 'elbow_L', 0, -0.45, 0.95);
        addPose(p, 'shoulder_R', -0.22,  0.35, -1.18);
        addPose(p, 'elbow_R', 0,  0.45, -0.95);

        addPose(p, 'thigh_L', -0.22, 0, 0.14);
        addPose(p, 'knee_L', 0.42, 0, 0);
        addPose(p, 'thigh_R', -0.22, 0, -0.14);
        addPose(p, 'knee_R', 0.42, 0, 0);
      }
      return p;
    }

    function jsFinalLowSquat(local) {
      // 0:31-0:35 (batidas 28..32): Agachamento profundo de perfil segurando guidão -> retorna de frente
      const p = createEmptyPose();
      const dip = Math.sin(smoothstep(0.0, 4.0, local) * Math.PI);
      const yaw = -Math.PI * 0.48 * Math.sin(smoothstep(0.0, 4.0, local) * Math.PI);

      p.hipOffset[2] = -0.05 * dip;
      addPose(p, 'hips', 0.24 * dip, yaw, 0);
      addPose(p, 'spine', 0.18 * dip, 0, 0);
      addPose(p, 'chest', 0.12 * dip, 0.24 * dip, 0);
      addPose(p, 'head', -0.24 * dip, 0.65 * dip, 0);

      // Braços esticados no guidão
      addPose(p, 'shoulder_L', -0.06, -1.32, -0.26);
      addPose(p, 'elbow_L', 0, -0.24, 0.08);
      addPose(p, 'shoulder_R', -0.06,  1.32,  0.26);
      addPose(p, 'elbow_R', 0,  0.24, -0.08);

      const sq = 0.24 + 0.78 * dip;
      addPose(p, 'thigh_L', -sq * 0.96, 0.12, 0.22);
      addPose(p, 'knee_L',   sq * 1.72, 0, 0);
      addPose(p, 'ankle_L', -sq * 0.72, 0, 0);
      addPose(p, 'thigh_R', -sq * 0.96, -0.12, -0.22);
      addPose(p, 'knee_R',   sq * 1.72, 0, 0);
      addPose(p, 'ankle_R', -sq * 0.72, 0, 0);
      return p;
    }

    function jsBreakKneeCross(local) {
      // 1:51-1:59 (Break Final): Joelhos altos alternados com braço oposto cruzando o peito!
      const p = createEmptyPose();
      const step = Math.floor(local / 2); // 0, 1, 2
      const t = (local % 2) / 2;
      const side = (step % 2 === 0) ? 1 : -1;
      const lift = Math.sin(t * Math.PI);

      p.hipOffset[0] = side * 0.048 * lift;
      p.airLift = Math.pow(lift, 1.8) * 0.024;
      addPose(p, 'hips', 0.06, -side * 0.18 * lift, side * 0.06 * lift);
      addPose(p, 'spine', 0.05, side * 0.10 * lift, -side * 0.05 * lift);
      addPose(p, 'chest', 0.05, side * 0.14 * lift, -side * 0.05 * lift);
      addPose(p, 'head', -0.04, -side * 0.12 * lift, side * 0.06 * lift);

      // Braço oposto cruza à frente do peito, o outro estica diagonal para baixo/fora
      if (side > 0) {
        addPose(p, 'shoulder_L', -0.20, -1.18, -0.35);
        addPose(p, 'elbow_L', 0, -1.15, 0.35);
        addPose(p, 'shoulder_R', 0.05, 0.25, 0.72);
        addPose(p, 'elbow_R', 0, 0.15, -0.10);
        addPose(p, 'thigh_L', -1.05 * lift, -0.14 * lift, 0.16);
        addPose(p, 'knee_L',   1.52 * lift, 0, 0);
        addPose(p, 'thigh_R', -0.18, 0, -0.10);
        addPose(p, 'knee_R',   0.32, 0, 0);
      } else {
        addPose(p, 'shoulder_R', -0.20,  1.18,  0.35);
        addPose(p, 'elbow_R', 0,  1.15, -0.35);
        addPose(p, 'shoulder_L', 0.05, -0.25, -0.72);
        addPose(p, 'elbow_L', 0, -0.15, 0.10);
        addPose(p, 'thigh_R', -1.05 * lift,  0.14 * lift, -0.16);
        addPose(p, 'knee_R',   1.52 * lift, 0, 0);
        addPose(p, 'thigh_L', -0.18, 0,  0.10);
        addPose(p, 'knee_L',   0.32, 0, 0);
      }
      return p;
    }

    function jsLeanHandsKnees(local) {
      // 2:11: Base larga bem aberta, tronco inclinado reto pra frente com mãos apoiadas nos joelhos!
      const p = createEmptyPose();
      const dip = smoothstep(0.0, 0.8, local) * (1 - 0.15 * smoothstep(3.2, 4.0, local));
      const bounce = Math.abs(Math.sin(local * TAU * 0.75)) * 0.08;
      p.hipOffset[2] = -0.06 * dip;
      addPose(p, 'hips', 0.68 * dip, 0, 0);
      addPose(p, 'spine', 0.28 * dip, 0, 0);
      addPose(p, 'chest', 0.12 * dip, 0, 0);
      // Olha pra câmera lá de baixo!
      addPose(p, 'head', -0.82 * dip, 0, 0);

      // Mãos descem apoiando nas coxas/joelhos abertos
      addPose(p, 'shoulder_L', -0.45 * dip, -0.35 * dip, -0.95);
      addPose(p, 'elbow_L', 0, -0.35 * dip, 0.15);
      addPose(p, 'shoulder_R', -0.45 * dip,  0.35 * dip,  0.95);
      addPose(p, 'elbow_R', 0,  0.35 * dip, -0.15);

      const k = 0.28 + 0.18 * dip + bounce;
      addPose(p, 'thigh_L', -k * 0.9, 0.18, 0.34);
      addPose(p, 'knee_L',   k * 1.4, 0, 0);
      addPose(p, 'thigh_R', -k * 0.9, -0.18, -0.34);
      addPose(p, 'knee_R',   k * 1.4, 0, 0);
      return p;
    }

    function jsHandsUpPoint(local) {
      // 2:13-2:14: Dois braços retos pro céu -> aponta os dois retos pra câmera!
      const p = createEmptyPose();
      const up = local < 2.2 ? smoothstep(0.0, 0.6, local) : 1 - smoothstep(2.2, 2.8, local);
      const fwd = smoothstep(2.2, 2.8, local);

      addPose(p, 'hips', 0.06, 0, 0);
      addPose(p, 'chest', -0.10 * up + 0.08 * fwd, 0, 0);
      addPose(p, 'head', -0.16 * up + 0.06 * fwd, 0, 0);

      // Braços: retos pra cima (2:13) -> retos pra frente apontando pra câmera (2:14)
      addPose(p, 'shoulder_L', -0.05, -1.32 * fwd - 0.12 * up, 1.38 * up - 0.18 * fwd);
      addPose(p, 'elbow_L', 0, -0.12, 0.10);
      addPose(p, 'shoulder_R', -0.05,  1.32 * fwd + 0.12 * up, -1.38 * up + 0.18 * fwd);
      addPose(p, 'elbow_R', 0,  0.12, -0.10);

      const k = 0.20 + 0.18 * fwd;
      addPose(p, 'thigh_L', -k * 0.8, 0.08, 0.22);
      addPose(p, 'knee_L', k * 1.4, 0, 0);
      addPose(p, 'thigh_R', -k * 0.8, -0.08, -0.22);
      addPose(p, 'knee_R', k * 1.4, 0, 0);
      return p;
    }

    const jetSkiRoutine = buildRoutine([
      { start: 0,  end: 4,  label: '0:14–0:17 · X → V Explosivo + Onda',        eval: jsCrossToV },
      { start: 4,  end: 10, label: '0:18–0:20 · Perfil 90° + Monta no Jet Ski', eval: jsProfileMount },
      { start: 10, end: 16, label: '0:21–0:23 · Costas 180° + Sumô no Chão',    eval: jsBackSumo },
      { start: 16, end: 22, label: '0:24–0:26 · Aponta pro Céu + Rosto',        eval: jsPointAndFace },
      { start: 22, end: 28, label: '0:27–0:30 · Varredura Dupla + Giro 360°',   eval: jsSweepAndSpin },
      { start: 28, end: 34, label: '1:51–1:59 · Break Joelho Cruzado',          eval: jsBreakKneeCross },
      { start: 34, end: 38, label: '2:11 · Mãos nos Joelhos Inclinado',         eval: jsLeanHandsKnees },
      { start: 38, end: 42, label: '2:13–2:14 · Céu → Aponta pra Câmera',       eval: jsHandsUpPoint },
      { start: 42, end: 48, label: '2:15–2:19 · Agachamento Guidão Final',      eval: jsFinalLowSquat },
    ], 48);

    // =========================================================================
    // 4. CLUB PENGUIN — A Dancinha Clássica (16 batidas — bounce + nadadeiras + giro!)
    // =========================================================================
    function cpWaddleWave(local) {
      // 0–4 (mEKZgWsziTI 00:00.0–00:01.6): GIRO 360° rápido com as nadadeiras baixadas em A!
      const p = createEmptyPose();
      const spinT = smoothstep(0.4, 3.0, local);
      const bob = Math.abs(Math.sin(local * Math.PI));

      p.hipOffset[1] = -0.05 * bob;
      addPose(p, 'hips', 0.04, spinT * TAU, 0);
      addPose(p, 'chest', 0.04, 0, 0);
      addPose(p, 'head', -0.04, 0, 0);

      addPose(p, 'shoulder_L', 0, -0.06, -0.92);
      addPose(p, 'elbow_L',    0,  0,     0.12);
      addPose(p, 'shoulder_R', 0,  0.06,  0.92);
      addPose(p, 'elbow_R',    0,  0,    -0.12);

      addPose(p, 'thigh_L', -0.14 - 0.12 * bob, 0,  0.16);
      addPose(p, 'knee_L',   0.22 + 0.18 * bob, 0,  0);
      addPose(p, 'thigh_R', -0.14 - 0.12 * bob, 0, -0.16);
      addPose(p, 'knee_R',   0.22 + 0.18 * bob, 0,  0);
      return p;
    }

    function cpDoubleOverhead(local) {
      // 4–8 (mEKZgWsziTI 00:02.0–00:03.0): MÃOS JUNTAS À FRENTE + gingado diagonal!
      const p = createEmptyPose();
      const sway = Math.sin(local * Math.PI);
      const bounce = Math.abs(Math.sin(local * Math.PI * 2));

      p.hipOffset[0] = 0.08 * sway;
      p.hipOffset[1] = -0.08 * bounce;
      addPose(p, 'hips',  0.10,  0.12 * sway, -0.22 * sway);
      addPose(p, 'spine', 0.06, -0.08 * sway, -0.12 * sway);
      addPose(p, 'chest', 0.08,  0.06 * sway, -0.08 * sway);
      addPose(p, 'head', -0.08, -0.12 * sway,  0.16 * sway);

      addPose(p, 'shoulder_L', -0.14, -0.82, -0.62);
      addPose(p, 'elbow_L',     0,    -0.88,  0.22);
      addPose(p, 'shoulder_R', -0.14,  0.82,  0.62);
      addPose(p, 'elbow_R',     0,     0.88, -0.22);

      addPose(p, 'thigh_L', -0.22, 0,  0.18);
      addPose(p, 'knee_L',   0.36, 0,  0);
      addPose(p, 'thigh_R', -0.22, 0, -0.18);
      addPose(p, 'knee_R',   0.36, 0,  0);
      return p;
    }

    function cpCrossShuffle(local) {
      // 8–12 (mEKZgWsziTI 00:03.3–00:05.0): Chutinho de solas à frente!
      const p = createEmptyPose();
      const kick = Math.pow(Math.max(0, Math.sin(local * Math.PI * 2)), 0.9);

      p.hipOffset[1] = -0.14 * kick;
      addPose(p, 'hips', -0.16 * kick, 0, 0);
      addPose(p, 'spine', 0.12 * kick, 0, 0);
      addPose(p, 'head', -0.04, 0, 0);

      addPose(p, 'shoulder_L', 0, -0.08, -0.88 + 0.25 * kick);
      addPose(p, 'elbow_L',    0,  0,     0.12);
      addPose(p, 'shoulder_R', 0,  0.08,  0.88 - 0.25 * kick);
      addPose(p, 'elbow_R',    0,  0,    -0.12);

      addPose(p, 'thigh_L', -0.18 - 0.72 * kick, 0,  0.22 + 0.16 * kick);
      addPose(p, 'knee_L',   0.26 - 0.14 * kick, 0,  0);
      addPose(p, 'ankle_L', -0.35 * kick,        0,  0);

      addPose(p, 'thigh_R', -0.18 - 0.72 * kick, 0, -0.22 - 0.16 * kick);
      addPose(p, 'knee_R',   0.26 - 0.14 * kick, 0,  0);
      addPose(p, 'ankle_R', -0.35 * kick,        0,  0);
      return p;
    }

    function cpSpinJoy(local) {
      // 12–16 (mEKZgWsziTI 00:05.3–00:07.3): Aceno c/ 1 braço -> Reverência!
      const p = createEmptyPose();
      const wavePhase = local < 2.0 ? 1 : 0;
      const bow = local >= 2.0 ? Math.sin(((local - 2.0) / 2.0) * Math.PI) : 0;
      const flap = Math.sin(local * TAU * 1.5) * 0.28;

      p.airLift = 0;
      p.hipOffset[1] = -0.06 * bow;
      addPose(p, 'hips',  0.65 * bow, 0, -0.14 * wavePhase * (flap > 0 ? 1 : -1));
      addPose(p, 'spine', 0.35 * bow, 0,  0);
      addPose(p, 'head', -0.25 * bow, 0,  0);

      if (wavePhase) {
        addPose(p, 'shoulder_R', 0,  0.10, -1.28 - flap);
        addPose(p, 'elbow_R',    0,  0,    -0.24);
        addPose(p, 'shoulder_L', 0, -0.06, -0.96);
        addPose(p, 'elbow_L',    0,  0,     0.12);
      } else {
        addPose(p, 'shoulder_L', 0,  0.10, -0.82);
        addPose(p, 'elbow_L',    0,  0,     0.12);
        addPose(p, 'shoulder_R', 0, -0.10,  0.82);
        addPose(p, 'elbow_R',    0,  0,    -0.12);
      }

      addPose(p, 'thigh_L', -0.16 - 0.38 * bow, 0,  0.18);
      addPose(p, 'knee_L',   0.24 + 0.14 * bow, 0,  0);
      addPose(p, 'thigh_R', -0.16 - 0.38 * bow, 0, -0.18);
      addPose(p, 'knee_R',   0.24 + 0.14 * bow, 0,  0);
      return p;
    }

    const clubPenguinRoutine = buildRoutine([
      { start: 0,  end: 4,  label: '1/4 · Giro 360° (Nadadeiras em A)',    eval: cpWaddleWave },
      { start: 4,  end: 8,  label: '2/4 · Mãos Juntas + Gingado Diagonal', eval: cpDoubleOverhead },
      { start: 8,  end: 12, label: '3/4 · Chutinho de Solas à Frente',     eval: cpCrossShuffle },
      { start: 12, end: 16, label: '4/4 · Aceno 1 Braço → Reverência',     eval: cpSpinJoy },
    ], 16);

    // =========================================================================
    // 5. PASSINHO DO ROMANO (24 batidas — POLIDO c/ ref. 6jZH1y8yic0!)
    //    Mãozinha/Rabiscada rápida → Salto + Sarradinha → Mão Direita no Chão!
    // =========================================================================
    function romShuffle(local) {
      // Mapeado de mGbg8v6ECbA (00:20.0–00:26.5) + cgQL1QcDA7o (00:00.0–00:03.0):
      // 0–4: Pernada lateral + puxa calcanhar atrás c/ tronco inclinado e mãos baixas!
      // 4–8: Mão espalmada cobrindo rosto/boné + braço oposto atrás + joelhos BEM ALTOS!
      const p = createEmptyPose();
      const beat2 = local * Math.PI * 2;
      const stepL = Math.max(0, Math.sin(beat2));
      const stepR = Math.max(0, -Math.sin(beat2));
      const side = Math.sin(local * Math.PI);

      if (local < 4.0) {
        p.hipOffset[0] = 0.08 * side;
        p.hipOffset[1] = -0.10 - 0.04 * Math.abs(Math.sin(beat2));
        addPose(p, 'hips',  0.26,  0.34 * side, -0.10 * side);
        addPose(p, 'spine', 0.24, -0.18 * side,  0.08 * side);
        addPose(p, 'chest', 0.14, -0.14 * side,  0);
        addPose(p, 'head', -0.22, -0.16 * side,  0);

        addPose(p, 'shoulder_L', -0.16, -0.82, -0.78 + 0.18 * stepL);
        addPose(p, 'elbow_L',     0,    -0.42,  0.18);
        addPose(p, 'shoulder_R', -0.16,  0.82,  0.78 - 0.18 * stepR);
        addPose(p, 'elbow_R',     0,     0.42, -0.18);

        addPose(p, 'thigh_L', -0.34 - 0.28 * stepL - p.rot.hips[0] * 0.55, 0,  0.24);
        addPose(p, 'knee_L',   0.46 + 1.18 * stepL, 0, 0);
        addPose(p, 'thigh_R', -0.34 - 0.28 * stepR - p.rot.hips[0] * 0.55, 0, -0.24);
        addPose(p, 'knee_R',   0.46 + 1.18 * stepR, 0, 0);
      } else {
        p.hipOffset[0] = 0.06 * side;
        p.hipOffset[1] = -0.06 - 0.03 * Math.abs(Math.sin(beat2));
        addPose(p, 'hips',  0.14, -0.28 * side, -0.10 * side);
        addPose(p, 'spine', 0.10,  0.14 * side,  0.08 * side);
        addPose(p, 'head', -0.08,  0.22 * side, -0.08 * side);

        // Mão direita cobrindo o rosto/boné; esquerda aberta pra trás!
        addPose(p, 'shoulder_R', -0.18,  0.96, -0.92);
        addPose(p, 'elbow_R',     0,     1.12, -0.24);
        addPose(p, 'shoulder_L',  0.0,   0.42, -0.68);
        addPose(p, 'elbow_L',     0,     0.12,  0.18);

        addPose(p, 'thigh_L', -0.24 - 0.92 * stepL, 0,  0.18);
        addPose(p, 'knee_L',   0.36 + 1.24 * stepL, 0,  0);
        addPose(p, 'thigh_R', -0.24 - 0.92 * stepR, 0, -0.18);
        addPose(p, 'knee_R',   0.36 + 1.24 * stepR, 0,  0);
      }
      return p;
    }

    function romAirSarra(local) {
      // 8–16: PREPARA → SALTO ALTO REAL → SARRADINHA NO AR (pulso pélvico nítido!) → ATERRISSA!
      const p = createEmptyPose();
      const c = local % 4;
      const prep = smoothstep(0.0, 0.55, c) * (1 - smoothstep(0.55, 0.9, c));
      const air = Math.max(0, Math.sin(clamp01((c - 0.65) / 2.15) * Math.PI));
      const sarra = Math.sin(c * TAU * 1.65) * air;

      p.airLift = air * 0.15;
      p.hipOffset[1] = -0.20 * prep;
      p.hipOffset[2] = 0.12 * sarra;

      // Tronco joga forte para trás no ar enquanto o quadril pulsa para frente!
      addPose(p, 'hips', -0.44 * air - 0.26 * sarra + 0.20 * prep, 0.10 * Math.sin(local * Math.PI), 0);
      addPose(p, 'spine', -0.34 * air + 0.16 * prep, 0, 0);
      addPose(p, 'chest', -0.22 * air, 0, 0);
      addPose(p, 'head',  0.30 * air, 0, 0);

      // Braços abrem alto no salto
      addPose(p, 'shoulder_L', -0.18 * air, -0.22 * air,  1.22 * air - 0.85 * (1 - air));
      addPose(p, 'elbow_L',     0,           0,           0.22);
      addPose(p, 'shoulder_R', -0.18 * air,  0.22 * air, -1.22 * air + 0.85 * (1 - air));
      addPose(p, 'elbow_R',     0,           0,          -0.22);

      // Pernas recolhem no ar e dobram na aterrissagem
      const k = 0.22 + 0.62 * prep + 0.42 * air;
      addPose(p, 'thigh_L', -k * 0.92 - 0.48 * air, 0,  0.26);
      addPose(p, 'knee_L',   k * 1.56 + 0.52 * air, 0,  0);
      addPose(p, 'ankle_L', -k * 0.58 + 0.36 * air, 0,  0);
      addPose(p, 'thigh_R', -k * 0.92 - 0.48 * air, 0, -0.26);
      addPose(p, 'knee_R',   k * 1.56 + 0.52 * air, 0,  0);
      addPose(p, 'ankle_R', -k * 0.58 + 0.36 * air, 0,  0);
      return p;
    }

    function romHandFloorSarra(local) {
      // 16–24: VERDADEIRA SARRADA NO AR do Passinho do Romano!
      // Salta alto, joga o tronco pra trás, bate a pelve com força pra frente 2x no ar e aterrissa!
      const p = createEmptyPose();
      const c = local % 4;
      const prep = smoothstep(0.0, 0.55, c) * (1 - smoothstep(0.55, 0.90, c));
      const air  = Math.max(0, Math.sin(clamp01((c - 0.60) / 2.25) * Math.PI));
      const thrust = Math.pow(Math.max(0, Math.sin(c * TAU * 1.45)), 0.8) * air;

      p.airLift = air * 0.22;
      p.hipOffset[1] = -0.20 * prep;
      p.hipOffset[2] =  0.14 * thrust;

      // Tronco joga forte p/ trás no ar enquanto a pelve SARRA pra frente!
      addPose(p, 'hips', -0.42 * air - 0.34 * thrust + 0.24 * prep, 0.14 * Math.sin(local * Math.PI), 0);
      addPose(p, 'spine', -0.32 * air + 0.14 * prep, 0, 0);
      addPose(p, 'chest', -0.22 * air, 0, 0);
      addPose(p, 'head',   0.32 * air, 0, 0);

      // Braços jogam abertos para trás/lado no impacto da sarrada no ar!
      addPose(p, 'shoulder_L', -0.10 * air,  0.48 * air - 0.62 * prep, -0.32 * air - 0.78 * (1 - air));
      addPose(p, 'elbow_L',     0,           0.18 * air,                0.24);
      addPose(p, 'shoulder_R', -0.10 * air, -0.48 * air + 0.62 * prep,  0.32 * air + 0.78 * (1 - air));
      addPose(p, 'elbow_R',     0,          -0.18 * air,               -0.24);

      // Pernas dobram recolhidas no salto e amortecem na queda
      const k = 0.24 + 0.66 * prep + 0.36 * air;
      addPose(p, 'thigh_L', -k * 0.88 - 0.36 * air + 0.22 * thrust, 0,  0.24);
      addPose(p, 'knee_L',   k * 1.54 + 0.44 * air, 0, 0);
      addPose(p, 'ankle_L', -k * 0.56 + 0.42 * air, 0, 0);

      addPose(p, 'thigh_R', -k * 0.88 - 0.36 * air + 0.22 * thrust, 0, -0.24);
      addPose(p, 'knee_R',   k * 1.54 + 0.44 * air, 0, 0);
      addPose(p, 'ankle_R', -k * 0.56 + 0.42 * air, 0, 0);
      return p;
    }

    const passinhoRomanoRoutine = buildRoutine([
      { start: 0,  end: 8,  label: '1/3 · Rabiscada + Shuffle Rápido',             eval: romShuffle },
      { start: 8,  end: 16, label: '2/3 · Salto Alto + Sarradinha no Ar',          eval: romAirSarra },
      { start: 16, end: 24, label: '3/3 · Sarrada no Ar (Pulo Explosivo)',         eval: romHandFloorSarra },
    ], 24);

    // =========================================================================
    // 6. BREAKDANCE (24 batidas — POLIDO c/ ref. Baby Freeze zz32Lv6o1uY!)
    //    Toprock → Footwork 6-step baixo → Baby Freeze com cotovelo no joelho!
    // =========================================================================
    function bdToprock(local) {
      const p = createEmptyPose();
      const s = Math.sin(local * Math.PI);
      const hit = Math.abs(Math.sin(local * Math.PI));

      p.hipOffset[0] = 0.22 * s;
      p.hipOffset[1] = -0.06 * hit;
      addPose(p, 'hips', 0.12, -0.68 * s, -0.14 * s);
      addPose(p, 'spine', 0.10, 0.34 * s, 0.10 * s);
      addPose(p, 'chest', 0.10, 0.32 * s, 0.10 * s);
      addPose(p, 'head', -0.08, -0.42 * s, 0.10 * s);

      // Braços cruzam no peito e ABREM explosivos no hit!
      addPose(p, 'shoulder_L', -0.24, -0.82 * (1 - hit), -0.42 + 0.92 * hit);
      addPose(p, 'elbow_L',     0,    -0.78 * (1 - hit),  0.18);
      addPose(p, 'shoulder_R', -0.24,  0.82 * (1 - hit),  0.42 - 0.92 * hit);
      addPose(p, 'elbow_R',     0,     0.78 * (1 - hit), -0.18);

      const liftL = Math.max(0, s);
      const liftR = Math.max(0, -s);
      const k = 0.22 + 0.28 * hit;
      addPose(p, 'thigh_L', -k * 0.88 - liftL * 0.96,  0.28 * liftL,  0.22);
      addPose(p, 'knee_L',   k * 1.50 + liftL * 1.08,  0,             0);
      addPose(p, 'ankle_L', -k * 0.56,                 0,             0);
      addPose(p, 'thigh_R', -k * 0.88 - liftR * 0.96, -0.28 * liftR, -0.22);
      addPose(p, 'knee_R',   k * 1.50 + liftR * 1.08,  0,             0);
      addPose(p, 'ankle_R', -k * 0.56,                 0,             0);
      return p;
    }

    function bdFootwork(local) {
      // 6-step bem baixo com as mãos perto do chão girando 360°!
      const p = createEmptyPose();
      const spin = (local / 8) * TAU;
      const step = Math.sin(local * TAU * 1.25);

      p.hipOffset[1] = -0.38;
      p.hipOffset[0] = Math.cos(spin) * 0.16;
      p.hipOffset[2] = Math.sin(spin) * 0.16;

      addPose(p, 'hips', 0.58, spin, 0.10 * step);
      addPose(p, 'spine', 0.44, -0.16 * step, 0);
      addPose(p, 'chest', 0.30, -0.14 * step, 0);
      addPose(p, 'head', -0.32, 0.22 * step, 0);

      addPose(p, 'shoulder_L', 0.34, -0.45, -1.24);
      addPose(p, 'elbow_L',    0,    -0.18,  0.12);
      addPose(p, 'shoulder_R', 0.34,  0.45,  1.24);
      addPose(p, 'elbow_R',    0,     0.18, -0.12);

      const kickL = Math.max(0, step);
      const kickR = Math.max(0, -step);
      addPose(p, 'thigh_L', -1.04 + kickL * 0.52, 0,  0.28 + kickL * 0.34);
      addPose(p, 'knee_L',   1.66 - kickL * 1.02, 0,  0);
      addPose(p, 'ankle_L', -0.66,                0,  0);
      addPose(p, 'thigh_R', -1.04 + kickR * 0.52, 0, -0.28 - kickR * 0.34);
      addPose(p, 'knee_R',   1.66 - kickR * 1.02, 0,  0);
      addPose(p, 'ankle_R', -0.66,                0,  0);
      return p;
    }

    function bdBabyFreeze(local) {
      // 16–20: Baby Freeze (zz32Lv6o1uY 00:16.5–00:20.5)
      // 20–24: Lean-Back Sarrada (mão direita atrás/chão, esquerda pra frente/alto e rebolada!)
      const p = createEmptyPose();
      if (local < 4.0) {
        const enter = smoothstep(0.0, 0.9, local);
        const exit  = 1 - smoothstep(3.3, 4.0, local);
        const hold  = enter * exit;
        const breath = Math.sin(local * Math.PI * 1.5) * 0.03 * hold;

        p.hipOffset[0] = -0.06 * hold;
        p.hipOffset[1] = -0.44 * hold;
        p.hipOffset[2] =  0.04 * hold;

        addPose(p, 'hips',  0.72 * hold, -0.35 * hold, -0.48 * hold + breath);
        addPose(p, 'spine', 0.28 * hold,  0.12 * hold, -0.18 * hold);
        addPose(p, 'chest', 0.14 * hold,  0.10 * hold, -0.10 * hold);
        addPose(p, 'neck', -0.22 * hold,  0.22 * hold,  0.26 * hold);
        addPose(p, 'head', -0.28 * hold,  0.34 * hold,  0.28 * hold);

        addPose(p, 'shoulder_L', -0.18 * hold, -1.08 * hold, -0.22 * hold);
        addPose(p, 'elbow_L',     0.0,         -0.68 * hold,  0.22 * hold);
        addPose(p, 'wrist_L',    -0.55 * hold,  0.0,          0.0);

        addPose(p, 'shoulder_R', -0.18 * hold,  1.08 * hold,  0.52 * hold);
        addPose(p, 'elbow_R',     0.0,          0.74 * hold, -0.28 * hold);
        addPose(p, 'wrist_R',    -0.55 * hold,  0.0,          0.0);

        addPose(p, 'thigh_R', -0.96 * hold - p.rot.hips[0] * 0.45 * hold, 0, -0.34 * hold);
        addPose(p, 'knee_R',   1.62 * hold, 0, 0);
        addPose(p, 'ankle_R', -0.48 * hold, 0, 0);

        addPose(p, 'thigh_L', -1.24 * hold - p.rot.hips[0] * 0.35 * hold, 0,  0.38 * hold);
        addPose(p, 'knee_L',   1.72 * hold, 0, 0);
        addPose(p, 'ankle_L', -0.40 * hold, 0, 0);
      } else {
        const lt = local - 4.0;
        const dip = smoothstep(0.0, 0.85, lt) * (1 - smoothstep(3.2, 4.0, lt));
        const sarra = Math.sin(lt * TAU * 1.75) * dip;

        p.hipOffset[1] = -0.30 * dip;
        p.hipOffset[2] = -0.12 * dip + 0.12 * sarra;

        // Inclina para trás, rebola/sarra no ar com a pelve!
        addPose(p, 'hips', -0.74 * dip - 0.26 * sarra, -0.28 * dip, 0.22 * dip);
        addPose(p, 'spine', -0.38 * dip, 0.12 * dip, 0.14 * dip);
        addPose(p, 'chest', -0.24 * dip, 0.14 * dip, 0.10 * dip);
        addPose(p, 'head',  0.38 * dip, 0.26 * dip, -0.12 * dip);

        // Mão direita apoiando para trás/chão; esquerda projetada à frente/alto!
        addPose(p, 'shoulder_R', -0.10 * dip, -0.48 * dip,  1.15 * dip);
        addPose(p, 'elbow_R',     0,           0,          -0.10);
        addPose(p, 'shoulder_L', -0.16 * dip, -0.92 * dip,  0.72 * dip);
        addPose(p, 'elbow_L',     0,          -0.35 * dip,  0.16);

        const k = 0.28 + 0.72 * dip;
        addPose(p, 'thigh_L', -k * 0.94 - 0.20 * sarra, 0,  0.30);
        addPose(p, 'knee_L',   k * 1.60, 0, 0);
        addPose(p, 'ankle_L', -k * 0.62, 0, 0);
        addPose(p, 'thigh_R', -k * 0.94 - 0.20 * sarra, 0, -0.30);
        addPose(p, 'knee_R',   k * 1.60, 0, 0);
        addPose(p, 'ankle_R', -k * 0.62, 0, 0);
      }
      return p;
    }

    const breakdanceRoutine = buildRoutine([
      { start: 0,  end: 8,  label: '1/3 · Toprock Cruzado',                 eval: bdToprock },
      { start: 8,  end: 16, label: '2/3 · Footwork 6-step 360° no Chão',    eval: bdFootwork },
      { start: 16, end: 24, label: '3/3 · Baby Freeze → Lean-Back Sarra',   eval: bdBabyFreeze },
    ], 24);

    // =========================================================================
    // 7. VOGUE FEMME (24 batidas — Eixos reais corrigidos!)
    //    shoulder_L: rz > 0 SOBE | rz < 0 DESCE | ry < 0 FRENTE
    //    shoulder_R: rz < 0 SOBE | rz > 0 DESCE | ry > 0 FRENTE
    //    elbow_L: ry < 0 dobra p/ frente | elbow_R: ry > 0 dobra p/ frente
    // =========================================================================
    function vgCatwalk(local) {
      // Vogue Femme Catwalk — Referências: Gravity Jacobs (U1bMbHoI_Kc), Koppi Mizrahi (ijYRUB82pBk) + braços do usuário (22483/22485.mp4)
      // - Stance baixa ("eyes where your shoulder would be"), joelhos sempre flexionados
      // - Arqueamento lombar forte ("arch your back": hips.x +0.38, spine.x -0.28)
      // - Torção 3/4 do quadril (~±33°) para o lado da perna que pisa à frente, peito compensa olhando pra câmera
      // - Cintura quebra para o MESMO lado do passo (sem balançar as duas pernas juntas pro mesmo canto!)
      // - AMBOS os pés na ponta do pé (calcanhar alto): perna da frente dobrada/cruzando levemente, de trás dobrada atrás
      const p = createEmptyPose();
      const beatCycle = local % 2;
      const side = Math.sin(local * Math.PI * 0.5); // -1 dir .. +1 esq (braços em oposição!)
      const s = Math.sin(local * Math.PI * 1.0);    // +1 passo ESQ .. -1 passo DIR
      const pop = Math.sign(s) * Math.pow(Math.abs(s), 0.72);
      const stepL = Math.max(0, s);   // 0..1: ESQ pisa à frente
      const stepR = Math.max(0, -s);  // 0..1: DIR pisa à frente

      const rCross = smoothstep(-0.22, 0.30, side);
      const lCross = 1 - rCross;
      const highSweep = beatCycle < 0.65 ? (1 - smoothstep(0.28, 0.65, beatCycle)) : 0;
      const stay = 1 - highSweep;

      // Stance rebaixada + empurrão lateral forte do quadril pro lado do passo
      p.hipOffset[0] = 0.16 * pop;
      p.hipOffset[1] = -0.11 - 0.04 * (1 - Math.abs(s));
      p.hipOffset[2] = 0.04 * Math.sin(local * Math.PI * 2.0);

      // Arqueamento lombar + torção 3/4 do quadril + cintura quebrada pro lado da perna da frente
      addPose(p, 'hips',   0.38,  0.58 * pop, -0.34 * pop);
      addPose(p, 'spine', -0.28, -0.36 * pop,  0.26 * pop);
      addPose(p, 'chest', -0.14, -0.22 * pop,  0.12 * pop);
      addPose(p, 'neck',   0.04,  0.14 * pop, -0.06 * pop);
      addPose(p, 'head',   0.02,  0.12 * pop, -0.06 * pop);

      // Braço ESQUERDO — corte DIAGONAL à frente da outra mão, alternando esq/dir!
      // rCross=1: DIR cruza em diagonal à frente da ESQ (ESQ moldura perto do rosto/orelha)
      // lCross=1: ESQ cruza em diagonal à frente da DIR
      const shL_y = -1.16 * highSweep - 1.34 * lCross * stay - 1.04 * rCross * stay;
      const shL_z =  0.96 * highSweep + 0.44 * lCross * stay + 0.18 * rCross * stay;
      const elL_y = -0.52 * highSweep - 0.78 * lCross * stay - 1.48 * rCross * stay;
      const elL_z =  0.54 * highSweep + 0.58 * lCross * stay + 0.92 * rCross * stay;
      addPose(p, 'shoulder_L', -0.10, shL_y, shL_z);
      addPose(p, 'elbow_L',     0.0,  elL_y, elL_z);
      addPose(p, 'wrist_L',     0.58 * highSweep + 0.42 * lCross * stay + 0.28 * rCross * stay, 0.0, -0.35 * lCross * stay);

      // Braço DIREITO (espelhado exato — cruza na diagonal na frente da esquerda e depois alterna!)
      const shR_y =  1.16 * highSweep + 1.34 * rCross * stay + 1.04 * lCross * stay;
      const shR_z = -0.96 * highSweep - 0.44 * rCross * stay - 0.18 * lCross * stay;
      const elR_y =  0.52 * highSweep + 0.78 * rCross * stay + 1.48 * lCross * stay;
      const elR_z = -0.54 * highSweep - 0.58 * rCross * stay - 0.92 * lCross * stay;
      addPose(p, 'shoulder_R', -0.10, shR_y, shR_z);
      addPose(p, 'elbow_R',     0.0,  elR_y, elR_z);
      addPose(p, 'wrist_R',     0.58 * highSweep + 0.42 * rCross * stay + 0.28 * lCross * stay, 0.0,  0.35 * rCross * stay);

      // PERNAS (Koppi Mizrahi 00:40–00:48 + Gravity Jacobs 00:19–00:23):
      // Perna da frente avança dobrada com leve convergência pro centro; perna de trás fica dobrada atrás.
      // Ambas pisam na ponta do pé (calcanhares altos!).
      const thighRxL = -0.78 * stepL + 0.28 * stepR - 0.20;
      const kneeRxL  =  0.56 + 0.50 * stepL + 0.22 * stepR;
      const tipToeL  =  0.48 * stepL + 0.42 * stepR;
      addPose(p, 'thigh_L', thighRxL, 0.10 * pop, -0.15 * stepL);
      addPose(p, 'knee_L',  kneeRxL,  0, 0);
      addPose(p, 'ankle_L', -(p.rot.hips[0] + p.rot.thigh_L[0] + p.rot.knee_L[0]) * 0.45 + tipToeL, 0, 0);

      const thighRxR = -0.78 * stepR + 0.28 * stepL - 0.20;
      const kneeRxR  =  0.56 + 0.50 * stepR + 0.22 * stepL;
      const tipToeR  =  0.48 * stepR + 0.42 * stepL;
      addPose(p, 'thigh_R', thighRxR, 0.10 * pop,  0.15 * stepR);
      addPose(p, 'knee_R',  kneeRxR,  0, 0);
      addPose(p, 'ankle_R', -(p.rot.hips[0] + p.rot.thigh_R[0] + p.rot.knee_R[0]) * 0.45 + tipToeR, 0, 0);
      return p;
    }

    function vgDuckwalk(local) {
      // Mapeado em 3 FPS de 9TeefNpqSEg (00:04.0–00:08.6):
      // Mãos unidas na frente -> chutes alternados compactos -> abre braços e abre os joelhos!
      const p = createEmptyPose();
      const s = Math.sin(local * Math.PI * 1.5);
      const kickL = Math.pow(Math.max(0, s), 0.72);
      const kickR = Math.pow(Math.max(0, -s), 0.72);
      const wideEnd = smoothstep(5.8, 7.2, local);
      const stay = 1 - wideEnd;

      p.hipOffset[1] = -0.38 - 0.05 * Math.abs(s);
      addPose(p, 'hips',  0.22,  0.16 * s * stay, -0.18 * s);
      addPose(p, 'spine', 0.14, -0.10 * s * stay,  0.04 * s);
      addPose(p, 'chest', 0.08,  0.08 * s * stay,  0.04 * s);
      addPose(p, 'neck', -0.12, -0.06 * s, 0);
      addPose(p, 'head', -0.16, -0.08 * s, 0);

      // Mãozinhas de KUNG FU alternadas: 1 esticada pra frente, a OUTRA puxada pra trás (nunca as duas esticadas!)
      const pushL = 0.5 + 0.5 * s; // 1 = ESQ frente / DIR trás
      const pushR = 1 - pushL;     // 1 = DIR frente / ESQ trás
      const shL_y = (-1.45 * pushL + 0.42 * pushR) * stay - 0.25 * wideEnd;
      const shL_z = ( 0.08 * pushL - 0.18 * pushR) * stay + 0.58 * wideEnd;
      const elL_y = (-0.18 * pushL - 1.55 * pushR) * stay - 0.20 * wideEnd;
      addPose(p, 'shoulder_L', -0.10 * stay, shL_y, shL_z);
      addPose(p, 'elbow_L',     0,           elL_y, 0.18 * stay);
      addPose(p, 'wrist_L',    (0.55 * pushL + 0.22 * pushR) * stay, 0, -0.16 * pushL * stay);

      const shR_y = ( 1.45 * pushR - 0.42 * pushL) * stay + 0.25 * wideEnd;
      const shR_z = (-0.08 * pushR + 0.18 * pushL) * stay - 0.58 * wideEnd;
      const elR_y = ( 0.18 * pushR + 1.55 * pushL) * stay + 0.20 * wideEnd;
      addPose(p, 'shoulder_R', -0.10 * stay, shR_y, shR_z);
      addPose(p, 'elbow_R',     0,           elR_y, -0.18 * stay);
      addPose(p, 'wrist_R',    (0.55 * pushR + 0.22 * pushL) * stay, 0,  0.16 * pushR * stay);

      // Uma perna bem dobrada/aberta sob o corpo, a outra CHUTA inclinada à frente (ou abre largo no frog!)
      addPose(p, 'thigh_L', -1.18 - kickL * 0.28 * stay - p.rot.hips[0] * 0.60, -0.14 * wideEnd,  0.36 + 0.32 * wideEnd - 0.12 * s);
      addPose(p, 'knee_L',   1.78 - kickL * 1.58 * stay, 0, 0);
      addPose(p, 'ankle_L', -0.62 + kickL * 0.72 * stay, 0, -(p.rot.hips[2] + p.rot.thigh_L[2]) * 0.45);

      addPose(p, 'thigh_R', -1.18 - kickR * 0.28 * stay - p.rot.hips[0] * 0.60,  0.14 * wideEnd, -0.36 - 0.32 * wideEnd - 0.12 * s);
      addPose(p, 'knee_R',   1.78 - kickR * 1.58 * stay, 0, 0);
      addPose(p, 'ankle_R', -0.62 + kickR * 0.72 * stay, 0, -(p.rot.hips[2] + p.rot.thigh_R[2]) * 0.45);
      return p;
    }

    function vgSpinDip(local) {
      // Mapeado em 3 FPS de 9TeefNpqSEg (00:15.6–00:18.6):
      // Spin 360° em 1 perna c/ JOELHO ALTO e braços abertos -> DIP real c/ perna reta pro lado e tronco deitado!
      const p = createEmptyPose();
      const spinT = smoothstep(0.0, 2.8, local);
      const inSpin = smoothstep(0.0, 0.5, local) * (1 - smoothstep(2.6, 3.3, local));
      const dip = smoothstep(3.0, 4.1, local) * (1 - smoothstep(6.9, 7.9, local));

      p.hipOffset[1] = -0.46 * dip;
      p.hipOffset[2] = -0.14 * dip;

      addPose(p, 'hips', -1.12 * dip, spinT * TAU * (1 - dip * 0.80) - 0.34 * dip, -0.34 * dip);
      addPose(p, 'spine', -0.18 * dip, 0, -0.10 * dip);
      addPose(p, 'chest', -0.12 * dip, 0, 0);
      addPose(p, 'head',   0.36 * dip, 0.16 * dip, 0);

      // Spin: braços abertos em equilíbrio | Dip: esq alto, dir apoiado pro chão atrás!
      addPose(p, 'shoulder_L', -0.10 * dip, -0.18 * inSpin - 0.22 * dip,  0.14 * inSpin + 1.38 * dip);
      addPose(p, 'elbow_L',     0,          -0.18 * inSpin,                0.14);
      addPose(p, 'shoulder_R', -0.10 * dip,  0.18 * inSpin - 0.24 * dip, -0.14 * inSpin + 1.05 * dip);
      addPose(p, 'elbow_R',     0,           0.18 * inSpin + 0.18 * dip,  -0.14);

      // Spin: joelho esquerdo BEM ALTO e aberto | Dip: perna dir bem dobrada sob o corpo, esq estendida em diagonal forte!
      addPose(p, 'thigh_L', -1.24 * inSpin - 0.26 * dip - p.rot.hips[0] * 0.62 * dip, 0,  0.28 * inSpin + 0.58 * dip);
      addPose(p, 'knee_L',   1.55 * inSpin + 0.06 * dip, 0, 0);
      addPose(p, 'ankle_L',  0.30 * dip, 0, 0);

      addPose(p, 'thigh_R', -0.18 * inSpin - 1.16 * dip - p.rot.hips[0] * 0.42 * dip, 0, -0.18 * inSpin - 0.46 * dip);
      addPose(p, 'knee_R',   0.22 * inSpin + 1.88 * dip, 0, 0);
      addPose(p, 'ankle_R', -0.45 * dip, 0, 0);
      return p;
    }

    const vogueRoutine = buildRoutine([
      { start: 0,  end: 8,  label: '1/3 · Catwalk (Mão & Quebrada na Cintura)',  eval: vgCatwalk },
      { start: 8,  end: 16, label: '2/3 · Duckwalk Baixo c/ Chutes',             eval: vgDuckwalk },
      { start: 16, end: 24, label: '3/3 · Spin 360° → Dip Deitado no Chão',      eval: vgSpinDip },
    ], 24);

    // =========================================================================
    // INSUMOS REUTILIZÁVEIS (passos avulsos fora da tela principal)
    // =========================================================================
    function evalHatTip(b) {
      const p = createEmptyPose();
      const beatPulse = Math.pow(Math.abs(Math.sin(b * Math.PI)), 1.35);
      const sway = Math.sin(b * Math.PI * 0.5);
      const lift = smoothstep(0.05, 0.75, b) * (1 - 0.35 * smoothstep(3.0, 3.85, b));
      const exitLook = smoothstep(3.0, 3.85, b);
      p.hipOffset[0] = sway * 0.018;
      p.hipOffset[1] = -beatPulse * 0.018;
      addPose(p, 'hips', 0.02, sway * 0.11, -sway * 0.045);
      addPose(p, 'spine', 0.025, -sway * 0.05, sway * 0.045);
      addPose(p, 'chest', 0.03, -sway * 0.07, sway * 0.055);
      addPose(p, 'head', 0.22 * lift - 0.26 * exitLook, -0.10 * lift, 0.07 * sway);
      addPose(p, 'shoulder_R', -0.22 * lift, 0.68 * lift, 1.02 - 1.48 * lift);
      addPose(p, 'elbow_R', 0.12 * lift, 0.88 * lift, -1.52 * lift);
      addPose(p, 'shoulder_L', -0.04, -0.14 - 0.06 * sway, -1.16 + 0.06 * beatPulse);
      addPose(p, 'elbow_L', 0, -0.38, 0.12);
      const k = 0.08 + 0.13 * beatPulse;
      addPose(p, 'thigh_L', -k * 0.62, 0, 0.045); addPose(p, 'knee_L', k * 1.15, 0, 0);
      addPose(p, 'thigh_R', -k * 0.62, 0, -0.045); addPose(p, 'knee_R', k * 1.15, 0, 0);
      return p;
    }

    function evalCowboyLasso(b) {
      const p = createEmptyPose();
      const spin = b * TAU;
      const bounce = Math.pow(Math.abs(Math.sin(b * Math.PI)), 1.25);
      const side = Math.sin(b * Math.PI * 0.5);
      p.hipOffset[0] = side * 0.026;
      p.hipOffset[1] = -bounce * 0.026;
      addPose(p, 'hips', 0.03, side * 0.12, -side * 0.055);
      addPose(p, 'chest', 0.02, Math.sin(spin) * 0.08, Math.cos(spin) * 0.045);
      addPose(p, 'head', -0.04 + bounce * 0.04, -side * 0.08, Math.cos(spin) * 0.04);
      addPose(p, 'shoulder_R', -0.18 + Math.sin(spin) * 0.18, 0.25 + Math.cos(spin) * 0.20, -1.24 + Math.sin(spin) * 0.10);
      addPose(p, 'elbow_R', 0.18 * Math.cos(spin), 0.58 + Math.sin(spin) * 0.16, -0.52 + Math.cos(spin) * 0.18);
      addPose(p, 'shoulder_L', -0.08, -0.28 - 0.08 * side, -0.96 + 0.16 * bounce);
      addPose(p, 'elbow_L', 0, -0.72, 0.18);
      const k = 0.12 + bounce * 0.22;
      addPose(p, 'thigh_L', -k * 0.62, 0.04, 0.065); addPose(p, 'knee_L', k * 1.20, 0, 0);
      addPose(p, 'thigh_R', -k * 0.62, -0.04, -0.065); addPose(p, 'knee_R', k * 1.20, 0, 0);
      return p;
    }

    function evalRunningMan(b) {
      const p = createEmptyPose();
      const phase = b * Math.PI;
      const rawW = Math.sin(phase);
      const w = Math.sign(rawW) * Math.pow(Math.abs(rawW), 0.85);
      const hop = Math.pow(Math.abs(Math.sin(phase * 2)), 1.6);
      const liftL = Math.max(0, w);
      const liftR = Math.max(0, -w);
      p.airLift = hop * 0.022;
      addPose(p, 'hips', 0.08, w * 0.18, -w * 0.045);
      addPose(p, 'chest', 0.05, -w * 0.10, w * 0.03);
      addPose(p, 'head', -0.09 + hop * 0.05, w * 0.05, 0);
      addPose(p, 'thigh_L', -liftL * 0.86 + liftR * 0.46, 0, 0.04);
      addPose(p, 'knee_L',   liftL * 1.12 + liftR * 0.18 + 0.10, 0, 0);
      addPose(p, 'thigh_R', -liftR * 0.86 + liftL * 0.46, 0, -0.04);
      addPose(p, 'knee_R',   liftR * 1.12 + liftL * 0.18 + 0.10, 0, 0);
      addPose(p, 'shoulder_L', -0.06, -0.10 - w * 0.62, -1.06 + Math.abs(w) * 0.08);
      addPose(p, 'elbow_L', 0, -1.02 - liftR * 0.18, 0.15);
      addPose(p, 'shoulder_R', -0.06,  0.10 - w * 0.62,  1.06 - Math.abs(w) * 0.08);
      addPose(p, 'elbow_R', 0,  1.02 + liftL * 0.18, -0.15);
      return p;
    }

    function evalPassinhoJamal(b) {
      const p = createEmptyPose();
      const u = ((b % 4) + 4) % 4;
      let side = 0, pulse = 0, armLag = 0;
      if (u < 1) {
        const t = easeInOut(u);
        side = Math.sin(t * Math.PI); pulse = side; armLag = Math.sin(Math.max(0, t - 0.06) * Math.PI);
      } else if (u < 2) {
        const t = easeInOut(u - 1);
        side = -Math.sin(t * Math.PI); pulse = Math.abs(side); armLag = -Math.sin(Math.max(0, t - 0.06) * Math.PI);
      } else {
        const t = (u - 2) * 1.5;
        side = Math.sin(t * Math.PI); pulse = Math.abs(side); armLag = Math.sin((t - 0.08) * Math.PI);
      }
      p.hipOffset[0] = side * 0.056;
      p.hipOffset[1] = -pulse * 0.028;
      addPose(p, 'hips', 0.05, side * 0.20, -side * 0.075);
      addPose(p, 'chest', 0.05, -side * 0.14, side * 0.080);
      addPose(p, 'head', -0.05 + pulse * 0.08, side * 0.12, -side * 0.06);
      addPose(p, 'shoulder_L', -0.18 * pulse, -0.44 - armLag * 0.36, -0.98 + 0.26 * Math.max(0, armLag) + 0.14 * pulse);
      addPose(p, 'elbow_L', 0.16 * armLag, -1.08 + 0.22 * armLag, 0.42 + 0.18 * Math.max(0, armLag));
      addPose(p, 'shoulder_R', -0.18 * pulse,  0.44 - armLag * 0.36,  0.98 - 0.26 * Math.max(0, -armLag) - 0.14 * pulse);
      addPose(p, 'elbow_R', -0.16 * armLag,  1.08 + 0.22 * armLag, -0.42 - 0.18 * Math.max(0, -armLag));
      const stepL = Math.max(0, -side), stepR = Math.max(0, side);
      addPose(p, 'thigh_L', -0.14 - stepL * 0.42, 0, 0.10 + 0.12 * stepL);
      addPose(p, 'knee_L', 0.20 + stepL * 0.62, 0, 0);
      addPose(p, 'thigh_R', -0.14 - stepR * 0.42, 0, -0.10 - 0.12 * stepR);
      addPose(p, 'knee_R', 0.20 + stepR * 0.62, 0, 0);
      return p;
    }

    const mixV4Routine = buildRoutine([
      { start: 0,  end: 4,  label: '1/4 · Aba do chapéu',     eval: evalHatTip },
      { start: 4,  end: 8,  label: '2/4 · Laço de cowboy',    eval: evalCowboyLasso },
      { start: 8,  end: 12, label: '3/4 · Running man',       eval: evalRunningMan },
      { start: 12, end: 16, label: '4/4 · Passinho do Jamal', eval: evalPassinhoJamal },
    ], 16);


    // =========================================================================
    // TWERK (32 batidas · 130 BPM) — Eixos corretos do rig (zero clip de mão!)
    // Convenção verificada:
    //   shoulder_L: rz > 0 SOBE, rz < 0 DESCE, ry < 0 vai pra FRENTE
    //   shoulder_R: rz < 0 SOBE, rz > 0 DESCE, ry > 0 vai pra FRENTE
    //   elbow_L: ry < 0 dobra p/ frente | elbow_R: ry > 0 dobra p/ frente
    // =========================================================================
    function twerkRoutine(beat) {
      const b = ((beat % 32) + 32) % 32;
      const p = createEmptyPose();
      let phaseIdx = 0;

      if (b < 8) {
        // 1/4: Quadradinho de 8 + Rebolada c/ mãos na FRENTE dos joelhos (sem clipar!)
        phaseIdx = 0;
        const qPhase = (b * 2) % 4;
        const qIdx = Math.floor(qPhase);
        const qFrac = qPhase - qIdx;
        const snap = 1 - Math.pow(1 - Math.min(1, qFrac * 2.4), 3);
        const corners = [
          [ 1,  1], // frente-direita
          [ 1, -1], // trás-direita
          [-1, -1], // trás-esquerda
          [-1,  1], // frente-esquerda
        ];
        const prev = corners[(qIdx + 3) % 4];
        const curr = corners[qIdx];
        const cx = prev[0] + (curr[0] - prev[0]) * snap;
        const cz = prev[1] + (curr[1] - prev[1]) * snap;
        const twerkHit = Math.pow(0.5 + 0.5 * Math.sin(b * TAU * 2), 1.4);

        p.hipOffset[0] = cx * 0.068;
        p.hipOffset[1] = -0.11;
        p.hipOffset[2] = cz * 0.048;

        // Isolamento na cintura (quadril mexe, tronco/cabeça calmos!)
        addPose(p, 'hips', 0.56 - cz * 0.28 + 0.22 * twerkHit, cx * 0.16, -cx * 0.24);
        addPose(p, 'spine', -0.48 + cz * 0.22 - 0.24 * twerkHit, -cx * 0.10, cx * 0.16);
        addPose(p, 'chest', 0.26, cx * 0.06, 0);
        addPose(p, 'neck', -0.14, -cx * 0.04, 0);
        addPose(p, 'head', -0.10, cx * 0.04, -cx * 0.04);

        // Base aberta e agachada
        addPose(p, 'thigh_L', -0.70, 0,  0.34);
        addPose(p, 'knee_L',   0.98, 0,  0);
        addPose(p, 'ankle_L', -0.28, 0, -0.18);
        addPose(p, 'thigh_R', -0.70, 0, -0.34);
        addPose(p, 'knee_R',   0.98, 0,  0);
        addPose(p, 'ankle_R', -0.28, 0,  0.18);

        // Mãos à FRENTE e um pouco abertas (apoiando na frente dos joelhos sem atravessar!)
        addPose(p, 'shoulder_L', -0.18, -0.82, -0.88);
        addPose(p, 'elbow_L',     0.0,  -0.38,  0.14);
        addPose(p, 'shoulder_R', -0.18,  0.82,  0.88);
        addPose(p, 'elbow_R',     0.0,   0.38, -0.14);

      } else if (b < 16) {
        // 2/4: Mãos BEM PARA CIMA + Rebolada de COSTAS!
        phaseIdx = 1;
        const local = b - 8;
        const turnIn = Math.min(1, local / 0.65);
        const turnOut = local > 7.35 ? (local - 7.35) / 0.65 : 0;
        const yaw = Math.PI * (turnIn - turnOut);
        const sway = Math.sin(local * Math.PI);
        const reb = Math.sin(local * TAU);
        const pop = Math.pow(0.5 + 0.5 * Math.sin(local * TAU * 2), 1.35);

        p.hipOffset[0] = sway * 0.068;
        p.hipOffset[1] = -0.11;
        p.hipOffset[2] = reb * 0.044;

        addPose(p, 'hips', 0.58 + 0.34 * pop + 0.14 * reb, yaw + sway * 0.20, -sway * 0.26);
        addPose(p, 'spine', -0.52 - 0.30 * pop, -sway * 0.12, sway * 0.18);
        addPose(p, 'chest', 0.22, sway * 0.08, sway * 0.06);
        addPose(p, 'neck', -0.10, sway * 0.10, 0);
        addPose(p, 'head', -0.06, sway * 0.12, -sway * 0.04);

        addPose(p, 'thigh_L', -0.68, 0,  0.34);
        addPose(p, 'knee_L',   0.96, 0,  0);
        addPose(p, 'ankle_L', -0.28, 0, -0.18);
        addPose(p, 'thigh_R', -0.68, 0, -0.34);
        addPose(p, 'knee_R',   0.96, 0,  0);
        addPose(p, 'ankle_R', -0.28, 0,  0.18);

        // Braços PARA CIMA (rz positivo no L, rz negativo no R!)
        const armWave = Math.sin(local * TAU);
        addPose(p, 'shoulder_L', -0.08, -0.22,  1.32 + armWave * 0.18);
        addPose(p, 'elbow_L',     0.0,  -0.25,  0.22 - armWave * 0.12);
        addPose(p, 'shoulder_R', -0.08,  0.22, -1.32 + armWave * 0.18);
        addPose(p, 'elbow_R',     0.0,   0.25, -0.22 - armWave * 0.12);

      } else if (b < 24) {
        // 3/4: Minhoquinha com os braços à FRENTE/DIAGONAL (nada de T-pose!)
        phaseIdx = 2;
        const local = b - 16;
        const w = local * TAU * 0.95;
        const wWL = Math.sin(w);
        const wEL = Math.sin(w - 0.85);
        const wSL = Math.sin(w - 1.65);
        const wCH = Math.sin(w - 2.35);
        const wSR = Math.sin(w - 3.05);
        const wER = Math.sin(w - 3.85);
        const wWR = Math.sin(w - 4.65);
        const pop = Math.pow(0.5 + 0.5 * Math.sin(local * TAU * 2), 1.4);
        const sway = Math.sin(local * Math.PI);

        p.hipOffset[0] = sway * 0.058;
        p.hipOffset[1] = -0.10;
        p.hipOffset[2] = -0.036 * pop;

        addPose(p, 'hips', 0.52 + 0.28 * pop, sway * 0.18, -sway * 0.22);
        addPose(p, 'spine', -0.46 - 0.26 * pop, -sway * 0.10, wCH * 0.14);
        addPose(p, 'chest', 0.24 + wCH * 0.10, wCH * 0.12, wCH * 0.14);
        addPose(p, 'neck', -0.08, -wCH * 0.10, 0);
        addPose(p, 'head', -0.06, -wCH * 0.10, -wCH * 0.06);

        addPose(p, 'thigh_L', -0.64, 0,  0.32);
        addPose(p, 'knee_L',   0.90, 0,  0);
        addPose(p, 'ankle_L', -0.26, 0, -0.18);
        addPose(p, 'thigh_R', -0.64, 0, -0.32);
        addPose(p, 'knee_R',   0.90, 0,  0);
        addPose(p, 'ankle_R', -0.26, 0,  0.18);

        // Braços sempre um pouco à frente (ry -0.58 / +0.58) ondulando em cascata!
        addPose(p, 'shoulder_L', -0.14, -0.58 + wSL * 0.22, -0.22 + wSL * 0.52);
        addPose(p, 'elbow_L',     0.0,  -0.38 - wEL * 0.25,  0.18 + wEL * 0.42);
        addPose(p, 'wrist_L',     0.0,   0,                  wWL * 0.38);
        addPose(p, 'shoulder_R', -0.14,  0.58 + wSR * 0.22,  0.22 + wSR * 0.52);
        addPose(p, 'elbow_R',     0.0,   0.38 - wER * 0.25, -0.18 + wER * 0.42);
        addPose(p, 'wrist_R',     0.0,   0,                  wWR * 0.38);

      } else {
        // 4/4: Mão esq na frente do joelho esq + Braço dir "relógio" + Perna dir batendo -> Encosta e DESCE rebolando!
        phaseIdx = 3;
        const local = b - 24;
        const clockT = Math.min(1, local / 4.8);
        const dropT = local > 4.8 ? Math.min(1, (local - 4.8) / 2.2) : 0;
        const tap = local < 4.8 ? Math.max(0, Math.sin(local * TAU * 1.5)) : 0;
        const pop = Math.pow(0.5 + 0.5 * Math.sin(local * TAU * 2.2), 1.3);

        p.hipOffset[0] = -0.04 * clockT;
        p.hipOffset[1] = -0.09 - 0.13 * dropT;
        p.hipOffset[2] = -0.04 * pop;

        addPose(p, 'hips', 0.48 + 0.32 * dropT + 0.24 * pop, -0.18 * clockT, 0.14 * clockT - Math.sin(local * TAU) * 0.16 * dropT);
        addPose(p, 'spine', -0.42 - 0.32 * dropT - 0.24 * pop, 0.10 * clockT, -0.22 * clockT);
        addPose(p, 'chest', 0.24 + 0.14 * dropT, 0.10 * clockT, -0.16 * clockT);
        addPose(p, 'neck', -0.10, -0.08 * clockT, 0.08 * clockT);
        addPose(p, 'head', -0.08, -0.10 * clockT, 0.06 * clockT);

        // Perna esquerda firme
        addPose(p, 'thigh_L', -0.66 - 0.26 * dropT, 0,  0.32 + 0.06 * dropT);
        addPose(p, 'knee_L',   0.94 + 0.36 * dropT, 0,  0);
        addPose(p, 'ankle_L', -0.28 - 0.10 * dropT, 0, -0.18);

        // Perna direita batendo no tempo enquanto o relógio desce!
        addPose(p, 'thigh_R', -0.64 - 0.28 * dropT - 0.32 * tap, 0, -0.32 - 0.06 * dropT - 0.10 * tap);
        addPose(p, 'knee_R',   0.92 + 0.38 * dropT + 0.40 * tap, 0,  0);
        addPose(p, 'ankle_R', -0.26 - 0.10 * dropT + 0.22 * tap, 0,  0.18);

        // Mão esquerda à FRENTE do joelho esquerdo (ry -0.85, rz -0.88)
        addPose(p, 'shoulder_L', -0.18, -0.85, -0.88 - 0.06 * dropT);
        addPose(p, 'elbow_L',     0.0,  -0.40,  0.14);

        // Braço direito: ponteiro de relógio do ALTO (rz -1.42) varrendo pela FRENTE até descer pro joelho esq!
        const shRy = 0.20 + 0.92 * clockT;               // sai de cima e vai bem pra FRENTE (evita clipar!)
        const shRz = -1.42 * (1 - clockT) + 0.88 * clockT; // desce de 12h até 6h!
        addPose(p, 'shoulder_R', -0.14, shRy, shRz);
        addPose(p, 'elbow_R',     0.0,  0.22 + 0.30 * clockT, -0.16);
      }

      // Compensação pélvica (pés plantados!):
      // Como thigh_L/R são filhos de hips, quando hips.x aumenta para empinar a bunda,
      // as coxas precisam contra-rotacionar exatamente o excesso de hips.x para as pernas
      // e os pés NÃO irem para trás juntos!
      const hipTiltX = p.rot.hips[0];
      p.rot.thigh_L[0] -= hipTiltX * 0.92;
      p.rot.thigh_R[0] -= hipTiltX * 0.92;
      // Compensa levemente o tornozelo para a sola do pé continuar chapada no chão
      p.rot.ankle_L[0] = -(p.rot.hips[0] + p.rot.thigh_L[0] + p.rot.knee_L[0]);
      p.rot.ankle_R[0] = -(p.rot.hips[0] + p.rot.thigh_R[0] + p.rot.knee_R[0]);
      // Mantém o quadril centralizado sobre os pés enquanto empina
      p.hipOffset[2] = Math.min(p.hipOffset[2], -0.02);

      return { pose: p, phaseIdx };
    }


    // =========================================================================
    // DAME TU COSITA (32 batidas · 118 BPM) — Mapeado em 4 FPS do clipe oficial!
    // Ref.: FzG4uDgje3M (00:08.000–00:23.750)
    // Eixos verificados:
    //   shoulder_L: rz > 0 SOBE | rz < 0 DESCE | ry < 0 FRENTE | ry > 0 TRÁS
    //   shoulder_R: rz < 0 SOBE | rz > 0 DESCE | ry > 0 FRENTE | ry < 0 TRÁS
    // =========================================================================
    function dameTuCositaRoutine(beat) {
      const b = ((beat % 32) + 32) % 32;
      const p = createEmptyPose();
      let phaseIdx = 0;

      if (b < 8) {
        // 1/4 (00:08.0–00:10.75): Perfil 3/4 marchando um pé de cada vez + braços RETOS p/ trás c/ palmas p/ fora!
        phaseIdx = 0;
        const side = 1; // vira p/ direita igual ao clipe (olhando pra câmera no rosto!)
        const march = b * Math.PI * 2;
        const stepL = Math.max(0, Math.sin(march));
        const stepR = Math.max(0, -Math.sin(march));
        const bob = Math.abs(Math.sin(march));
        const lookCam = smoothstep(0.5, 2.0, b % 4) * (1 - smoothstep(2.6, 3.6, b % 4));

        p.hipOffset[1] = -0.09 - 0.04 * bob;
        p.hipOffset[2] = 0.02 * bob;

        // Tronco inclinado para frente, bunda para trás, cabeça vira p/ câmera!
        addPose(p, 'hips',  0.22 + 0.08 * bob,  1.05 * side, -0.06 * Math.sin(march));
        addPose(p, 'spine', 0.14 - 0.06 * bob, -0.22 * lookCam, 0);
        addPose(p, 'chest', 0.08,              -0.25 * lookCam, 0);
        addPose(p, 'neck', -0.10,              -0.42 * lookCam, 0);
        addPose(p, 'head', -0.12,              -0.55 * lookCam, 0);

        // Braços retos ATRÁS do corpo com punhos virados para fora (00:08.000–00:10.500)
        addPose(p, 'shoulder_L', 0.0,  0.62, -1.08);
        addPose(p, 'elbow_L',    0.0,  0.05,  0.06);
        addPose(p, 'wrist_L',   -0.78, 0.0,   0.0);
        addPose(p, 'shoulder_R', 0.0, -0.62,  1.08);
        addPose(p, 'elbow_R',    0.0, -0.05, -0.06);
        addPose(p, 'wrist_R',   -0.78, 0.0,   0.0);

        // Marcha alternando joelhos dobrados para frente (um pé levanta por vez!)
        addPose(p, 'thigh_L', -0.52 - 0.42 * stepL - p.rot.hips[0] * 0.65, 0,  0.14);
        addPose(p, 'knee_L',   0.78 + 0.56 * stepL, 0, 0);
        addPose(p, 'thigh_R', -0.52 - 0.42 * stepR - p.rot.hips[0] * 0.65, 0, -0.14);
        addPose(p, 'knee_R',   0.78 + 0.56 * stepR, 0, 0);

      } else if (b < 16) {
        // 2/4 (00:11.0–00:15.0): Mãos ATRÁS DA CABEÇA + Tronco TODO dobrado p/ TRÁS + marcha alternada!
        phaseIdx = 1;
        const local = b - 8;
        const march = local * Math.PI * 2;
        const stepL = Math.max(0, Math.sin(march));
        const stepR = Math.max(0, -Math.sin(march));
        const leanBack = smoothstep(0.4, 2.2, local);
        const turnSide = smoothstep(2.5, 6.5, local) * 0.85;

        p.hipOffset[1] = -0.06 - 0.03 * Math.abs(Math.sin(march));
        p.hipOffset[2] = 0.04 * leanBack;

        // Barriga/pelve p/ frente, tronco inteiro inclinado p/ TRÁS em arco (00:12.5–00:14.75!)
        addPose(p, 'hips', -0.32 * leanBack,  turnSide, -0.06 * Math.sin(march));
        addPose(p, 'spine', -0.22 * leanBack, -turnSide * 0.2, 0);
        addPose(p, 'chest', -0.18 * leanBack, -turnSide * 0.2, 0);
        addPose(p, 'neck',   0.18 * leanBack, -turnSide * 0.35, 0);
        addPose(p, 'head',  -0.16 * leanBack, -turnSide * 0.40, 0);

        // Mãos atrás da nuca/orelhas (braços altos, cotovelos bem dobrados!)
        addPose(p, 'shoulder_L', -0.10,  0.18,  1.28);
        addPose(p, 'elbow_L',     0.0,   0.0,   1.42);
        addPose(p, 'shoulder_R', -0.10, -0.18, -1.28);
        addPose(p, 'elbow_R',     0.0,   0.0,  -1.42);

        // Marcha alternada c/ joelhos altos!
        addPose(p, 'thigh_L', -0.34 - 0.44 * stepL - p.rot.hips[0] * 0.72, 0,  0.15);
        addPose(p, 'knee_L',   0.52 + 0.62 * stepL, 0, 0);
        addPose(p, 'thigh_R', -0.34 - 0.44 * stepR - p.rot.hips[0] * 0.72, 0, -0.15);
        addPose(p, 'knee_R',   0.52 + 0.62 * stepR, 0, 0);

      } else if (b < 24) {
        // 3/4 (00:15.25–00:18.75): Pose de parada rápida -> Zumbi Alien (braços altos à frente, punhos CAÍDOS!)
        phaseIdx = 2;
        const local = b - 16;
        const march = local * Math.PI * 2;
        const stepL = Math.max(0, Math.sin(march));
        const stepR = Math.max(0, -Math.sin(march));
        const stopHit = local < 1.2 ? 1 - smoothstep(0.6, 1.2, local) : 0;
        const yaw = 0.72 * (1 - smoothstep(4.5, 7.2, local));

        p.hipOffset[1] = -0.07 - 0.03 * Math.abs(Math.sin(march));

        // Tronco levemente inclinado para trás (00:16.0–00:18.5!)
        addPose(p, 'hips', -0.18,  yaw, -0.06 * Math.sin(march));
        addPose(p, 'spine', -0.12, -yaw * 0.25, 0);
        addPose(p, 'chest',  0.04, -yaw * 0.35, 0);
        addPose(p, 'neck',   0.06, -yaw * 0.45, 0);
        addPose(p, 'head',   0.08, -yaw * 0.55, 0);

        if (stopHit > 0.2) {
          // 00:15.25: pose rápida olhando reto pra câmera c/ mão esq aberta estendida!
          addPose(p, 'shoulder_L', -0.10, -1.32,  0.10);
          addPose(p, 'elbow_L',     0.0,  -0.15,  0.08);
          addPose(p, 'shoulder_R', -0.10,  0.42, -0.82);
          addPose(p, 'elbow_R',     0.0,   0.35, -0.25);
        } else {
          // Zumbi Alien real: ombros p/ frente, cotovelos 90°, punhos COMPLETAMENTE caídos!
          addPose(p, 'shoulder_L', -0.16, -1.16, -0.12);
          addPose(p, 'elbow_L',     0.0,  -0.68, -0.58);
          addPose(p, 'wrist_L',     0.98,  0.0,   0.0);
          addPose(p, 'shoulder_R', -0.16,  1.16,  0.12);
          addPose(p, 'elbow_R',     0.0,   0.68,  0.58);
          addPose(p, 'wrist_R',     0.98,  0.0,   0.0);
        }

        addPose(p, 'thigh_L', -0.44 - 0.36 * stepL - p.rot.hips[0] * 0.65, 0,  0.14);
        addPose(p, 'knee_L',   0.68 + 0.48 * stepL, 0, 0);
        addPose(p, 'thigh_R', -0.44 - 0.36 * stepR - p.rot.hips[0] * 0.65, 0, -0.14);
        addPose(p, 'knee_R',   0.68 + 0.48 * stepR, 0, 0);

      } else {
        // 4/4 (00:19.0–00:23.75): Tronco QUASE 90° em mesa c/ pernas RETAS + mãozinhas ao lado do rosto!
        // -> 00:22.0: gira diagonal "espiando de lado" com mãos assimétricas!
        phaseIdx = 3;
        const local = b - 24;
        const bendIn = smoothstep(0.0, 1.1, local);
        const peekT = smoothstep(4.5, 5.6, local);
        const sway = Math.sin(local * Math.PI * 1.5);

        p.hipOffset[0] = sway * 0.08 * (1 - peekT * 0.6);
        p.hipOffset[1] = -0.04 - 0.06 * peekT;
        p.hipOffset[2] = -0.04 * bendIn;

        // Mesa real (~72° de inclinação frontal c/ cabeça erguida olhando pra câmera!)
        addPose(p, 'hips',  0.62 * bendIn, -0.68 * peekT + sway * 0.12 * (1 - peekT), -sway * 0.18 * (1 - peekT));
        addPose(p, 'spine', 0.48 * bendIn,  0.18 * peekT,  sway * 0.12 * (1 - peekT));
        addPose(p, 'chest', 0.18 * bendIn,  0.16 * peekT,  0);
        addPose(p, 'neck', -0.46 * bendIn,  0.22 * peekT,  0);
        addPose(p, 'head', -0.56 * bendIn,  0.34 * peekT,  0);

        // PERNAS QUASE RETAS no trecho frontal (00:20.0–00:21.75), dobrando só no peek!
        const kBend = 0.08 + 0.42 * peekT;
        addPose(p, 'thigh_L', -p.rot.hips[0] * 0.92 - kBend * 0.65, 0,  0.12 + 0.08 * peekT);
        addPose(p, 'knee_L',   kBend, 0, 0);
        addPose(p, 'thigh_R', -p.rot.hips[0] * 0.92 - kBend * 0.65, 0, -0.12 - 0.08 * peekT);
        addPose(p, 'knee_R',   kBend, 0, 0);

        // Mãozinhas abertas ao lado do rosto ("ah, ah!") -> assimétricas no peek (00:22.25–00:23.75)!
        const wave = Math.sin(local * TAU * 1.5) * 0.18;
        addPose(p, 'shoulder_L', -0.14, -0.74,  0.38 + 0.28 * peekT + wave);
        addPose(p, 'elbow_L',     0.0,  -0.78,  0.24);
        addPose(p, 'wrist_L',    -0.25,  0.0,   wave * 0.8);

        addPose(p, 'shoulder_R', -0.14,  0.74 + 0.18 * peekT, -0.38 + 0.65 * peekT - wave);
        addPose(p, 'elbow_R',     0.0,   0.78, -0.24);
        addPose(p, 'wrist_R',    -0.25,  0.0,  -wave * 0.8);
      }

      // Mantém solas dos pés niveladas no chão
      p.rot.ankle_L[0] = -(p.rot.hips[0] + p.rot.thigh_L[0] + p.rot.knee_L[0]) * 0.90;
      p.rot.ankle_R[0] = -(p.rot.hips[0] + p.rot.thigh_R[0] + p.rot.knee_R[0]) * 0.90;
      return { pose: p, phaseIdx };
    }

    const DANCES = {
      thriller: {
        title: 'Thriller · Michael Jackson (Refrão 48)',
        beats: 48,
        bpm: 118,
        blocks: [
          { start: 0,  short: 'Prep + Joelho',   label: '0:05–0:08 · Prep Inclinado + Joelho Alto' },
          { start: 6,  short: 'Slide + Palmas',  label: '0:09–0:15 · Slide Lateral + Palmas Acima' },
          { start: 14, short: 'Walk Zumbi',      label: '0:16–0:19 · Step-Out + Perfil Zumbi' },
          { start: 20, short: 'Afundo Garras',   label: '0:20–0:22 · Afundo Lateral + Garras' },
          { start: 26, short: 'Chão → Céu',      label: '0:23–0:25 · Mãos no Chão → Explosão pro Céu' },
          { start: 32, short: 'Claws Walk',      label: '0:26–0:29 · Marcha Zumbi com Garras' },
          { start: 36, short: 'Saltos Perfil',   label: '0:30–0:35 · Saltos/Chutes Perfil + Garras' },
          { start: 42, short: 'Chicote → Lunge', label: '0:36–0:42 · Chicote + Lunge Zumbi Final' },
        ],
        eval: thrillerRoutine,
      },
      bate_coxa: {
        title: 'Bate Coxa · FitDance (Refrão 48)',
        beats: 48,
        bpm: 130,
        blocks: [
          { start: 0,  short: 'Braço Alto',        label: '0:10–0:16 · Braço Alto Alternado + Onda' },
          { start: 6,  short: 'Giro 180°',         label: '0:17–0:24 · Diagonal + Joelho + Giro 180°' },
          { start: 14, short: 'Chão Arco → Drop',  label: '0:25–0:30 · Sumô no Chão Arco + Chicote' },
          { start: 22, short: 'Perfil + Chute',    label: '0:31–0:37 · Perfil 90° + Chute/Joelho Alto' },
          { start: 28, short: 'Bate Coxa Dupla',   label: '0:38–0:48 · Bate Coxa Frente a Frente!' },
          { start: 36, short: 'Refrão Céu',        label: '0:49–1:01 · Base Larga + Braços pro Céu' },
          { start: 42, short: 'Aponta → Sumô',     label: '1:02–1:12 · Aponta Céu + Chicote + Sumô' },
        ],
        eval: bateCoxaRoutine,
      },
      jet_ski: {
        title: 'Jet Ski · FitDance (Refrões + Break 48)',
        beats: 48,
        bpm: 132,
        blocks: [
          { start: 0,  short: 'X → V',          label: '0:14–0:17 · X → V Explosivo + Onda' },
          { start: 4,  short: 'Perfil 90°',     label: '0:18–0:20 · Perfil 90° + Monta no Jet Ski' },
          { start: 10, short: 'Sumô Costas',    label: '0:21–0:23 · Costas 180° + Sumô no Chão' },
          { start: 16, short: 'Aponta + Rosto', label: '0:24–0:26 · Aponta pro Céu + Rosto' },
          { start: 22, short: 'Varredura 360°', label: '0:27–0:30 · Varredura Dupla + Giro 360°' },
          { start: 28, short: 'Break Joelho',   label: '1:51–1:59 · Break Joelho Cruzado' },
          { start: 34, short: 'Mãos Joelhos',   label: '2:11 · Mãos nos Joelhos Inclinado' },
          { start: 38, short: 'Céu → Câmera',   label: '2:13–2:14 · Céu → Aponta pra Câmera' },
          { start: 42, short: 'Guidão Final',   label: '2:15–2:19 · Agachamento Guidão Final' },
        ],
        eval: jetSkiRoutine,
      },
      club_penguin: {
        title: 'Club Penguin · Dança Clássica',
        beats: 16,
        bpm: 126,
        blocks: [
          { start: 0,  short: 'Waddle',      label: '1/4 · Waddle + Nadadeiras' },
          { start: 4,  short: 'Alto Bounce', label: '2/4 · Braços no Alto + Bounce' },
          { start: 8,  short: 'Cruza-Abre',  label: '3/4 · Cruza-Abre Alegre' },
          { start: 12, short: 'Giro 360°',   label: '4/4 · Giro 360° + Pulinho' },
        ],
        eval: clubPenguinRoutine,
      },
      passinho_romano: {
        title: 'Passinho do Romano · Sarradinha',
        beats: 24,
        bpm: 132,
        blocks: [
          { start: 0,  short: 'Rabiscada',    label: '1/3 · Rabiscada + Shuffle Rápido' },
          { start: 8,  short: 'Sarrada Ar',   label: '2/3 · Salto + Sarradinha no Ar' },
          { start: 16, short: 'Mão no Chão',  label: '3/3 · Mão Direita no Chão + Sarrada no Ar' },
        ],
        eval: passinhoRomanoRoutine,
      },
      breakdance: {
        title: 'Breakdance · B-Boy',
        beats: 24,
        bpm: 122,
        blocks: [
          { start: 0,  short: 'Toprock',      label: '1/3 · Toprock Cruzado' },
          { start: 8,  short: 'Footwork',     label: '2/3 · Footwork 360° no Chão' },
          { start: 16, short: 'Baby Freeze',  label: '3/3 · Baby Freeze Estilizado' },
        ],
        eval: breakdanceRoutine,
      },
      vogue: {
        title: 'Vogue · Runway & Dip',
        beats: 24,
        bpm: 124,
        blocks: [
          { start: 0,  short: 'Catwalk',      label: '1/3 · Catwalk (Mão & Quebrada na Cintura)' },
          { start: 8,  short: 'Duckwalk',     label: '2/3 · Duckwalk Baixo c/ Chutes' },
          { start: 16, short: 'Spin → Dip',   label: '3/3 · Spin 360° → Dip Deitado no Chão' },
        ],
        eval: vogueRoutine,
      },
      twerk: {
        title: 'Twerk · Baile Funk',
        beats: 32,
        bpm: 130,
        blocks: [
          { start: 0,  short: 'Quadradinho',   label: '1/4 · Quadradinho de 8 c/ Mãos no Joelho' },
          { start: 8,  short: 'Costas',        label: '2/4 · Mãos p/ Cima + Rebolada de Costas' },
          { start: 16, short: 'Minhoquinha',   label: '3/4 · Minhoquinha nos Braços + Rebolado' },
          { start: 24, short: 'Relógio',       label: '4/4 · Relógio + Perna Batendo → Desce' },
        ],
        eval: twerkRoutine,
      },
      dame_tu_cosita: {
        title: 'Dame Tu Cosita · Alien',
        beats: 32,
        bpm: 118,
        blocks: [
          { start: 0,  short: 'Marcha Trás',   label: '1/4 · Perfil Marchando (Braços p/ Trás)' },
          { start: 8,  short: 'Mãos Nuca',     label: '2/4 · Mãos na Nuca + Arco p/ Trás' },
          { start: 16, short: 'Zumbi Alien',   label: '3/4 · Zumbi Alien (Punhos Caídos)' },
          { start: 24, short: 'Mesa 90°',      label: '4/4 · Tronco em Mesa + Espiadinha' },
        ],
        eval: dameTuCositaRoutine,
      },
      mix_v4: {
        title: 'Insumo · Mix V4 (16 batidas)',
        beats: 16,
        bpm: 124,
        blocks: [
          { start: 0,  short: 'Aba',      label: '1/4 · Aba do chapéu' },
          { start: 4,  short: 'Laço',     label: '2/4 · Laço de cowboy' },
          { start: 8,  short: 'Running',  label: '3/4 · Running man' },
          { start: 12, short: 'Jamal',    label: '4/4 · Passinho do Jamal' },
        ],
        eval: mixV4Routine,
      },
      aba_chapeu:     { title: 'Insumo · Aba do chapéu',     beats: 4, bpm: 120, blocks: [{ start: 0, short: 'Loop', label: 'Passo avulso · Aba do chapéu' }],     eval: (b) => ({ pose: evalHatTip(b % 4), phaseIdx: 0 }) },
      laco_cowboy:    { title: 'Insumo · Laço de cowboy',    beats: 4, bpm: 120, blocks: [{ start: 0, short: 'Loop', label: 'Passo avulso · Laço de cowboy' }],    eval: (b) => ({ pose: evalCowboyLasso(b % 4), phaseIdx: 0 }) },
      running_man:    { title: 'Insumo · Running man',       beats: 4, bpm: 124, blocks: [{ start: 0, short: 'Loop', label: 'Passo avulso · Running man' }],       eval: (b) => ({ pose: evalRunningMan(b % 4), phaseIdx: 0 }) },
      passinho_jamal: { title: 'Insumo · Passinho do Jamal', beats: 4, bpm: 128, blocks: [{ start: 0, short: 'Loop', label: 'Passo avulso · Passinho do Jamal' }], eval: (b) => ({ pose: evalPassinhoJamal(b % 4), phaseIdx: 0 }) },
    };

    // --- UI ---
    const beatDotsEl = document.getElementById('beatDots');
    const dotEls = [];
    for (let i = 0; i < 4; i++) {
      const d = document.createElement('span');
      d.className = 'beat-dot w-2.5 h-2.5 rounded-full bg-white/15';
      beatDotsEl.appendChild(d);
      dotEls.push(d);
    }

    const activeDanceTitle = document.getElementById('activeDanceTitle');
    const activePhaseLabel = document.getElementById('activePhaseLabel');
    const phaseStrip = document.getElementById('phaseStrip');
    const beatNumber = document.getElementById('beatNumber');
    const playPauseBtn = document.getElementById('playPause');
    const bpmSlider = document.getElementById('bpmSlider');
    const bpmVal = document.getElementById('bpmVal');
    const toastEl = document.getElementById('toast');
    const extraStepsBar = document.getElementById('extraStepsBar');
    const toggleStepsBtn = document.getElementById('toggleStepsBtn');

    let toastTimer = null;
    function showToast(msg) {
      toastEl.textContent = msg;
      toastEl.style.opacity = '1';
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastEl.style.opacity = '0'; }, 2200);
    }

    let playing = true;
    let activeDanceId = 'thriller';
    let bpm = DANCES[activeDanceId].bpm;
    let cast = 'quintet';
    let showRig = false;
    let showShadow = true;
    let beatTime = 0;
    let lastTs = performance.now();
    let phasePillEls = [];

    function renderPhaseStrip(dance) {
      phaseStrip.innerHTML = '';
      phasePillEls = [];
      if (dance.blocks.length <= 1) return;
      dance.blocks.forEach((blk, i) => {
        const btn = document.createElement('button');
        btn.className = 'phase-pill glass px-2.5 py-1 rounded-full text-[11px] font-medium text-zinc-300 border border-white/10 hover:text-white';
        btn.textContent = `${i + 1}. ${blk.short}`;
        btn.addEventListener('click', () => { beatTime = blk.start; });
        phaseStrip.appendChild(btn);
        phasePillEls.push(btn);
      });
    }

    function selectDance(id) {
      if (!DANCES[id]) return;
      activeDanceId = id;
      const dance = DANCES[id];
      bpm = dance.bpm;
      bpmSlider.value = String(bpm);
      bpmVal.textContent = bpm + ' BPM';
      beatTime = 0;
      activeDanceTitle.textContent = dance.title;
      renderPhaseStrip(dance);
      document.querySelectorAll('[data-dance]').forEach(b => {
        b.classList.toggle('active', b.dataset.dance === id);
      });
    }

    document.querySelectorAll('[data-dance]').forEach(btn => {
      btn.addEventListener('click', () => selectDance(btn.dataset.dance));
    });

    toggleStepsBtn.addEventListener('click', () => {
      const hidden = extraStepsBar.classList.toggle('hidden');
      toggleStepsBtn.textContent = hidden ? 'Insumos ▾' : 'Insumos ▴';
    });

    function applyCast() {
      allChars.forEach(c => { c.group.visible = false; });
      if (cast === 'quintet') {
        allChars.forEach(c => { c.group.visible = true; });
        char1.group.position.set(-0.95, 0, -0.45);
        char2.group.position.set( 0.95, 0, -0.45);
        char3.group.position.set(-0.48, 0,  0.00);
        char4.group.position.set( 0.48, 0,  0.00);
        char5.group.position.set( 0.00, 0,  0.46);
        orbit.targetRadius = 3.85;
      } else if (cast === 'quartet') {
        char1.group.visible = true; char2.group.visible = true; char3.group.visible = true; char4.group.visible = true;
        char1.group.position.set(-0.78, 0, -0.28);
        char2.group.position.set( 0.78, 0, -0.28);
        char3.group.position.set(-0.32, 0,  0.34);
        char4.group.position.set( 0.32, 0,  0.34);
        orbit.targetRadius = 3.45;
      } else if (cast === 'trio') {
        char1.group.visible = true; char2.group.visible = true; char3.group.visible = true;
        char1.group.position.set(-0.56, 0, -0.22);
        char2.group.position.set( 0.56, 0, -0.22);
        char3.group.position.set( 0.00, 0,  0.34);
        orbit.targetRadius = 3.15;
      } else if (cast === 'both') {
        char1.group.visible = true; char2.group.visible = true;
        char1.group.position.set(-0.36, 0,  0.28);
        char2.group.position.set( 0.36, 0, -0.42);
        orbit.targetRadius = 2.85;
      } else if (cast === 'c1') {
        char1.group.visible = true; char1.group.position.set(0, 0, 0); orbit.targetRadius = 2.25;
      } else if (cast === 'c2') {
        char2.group.visible = true; char2.group.position.set(0, 0, 0); orbit.targetRadius = 2.25;
      } else if (cast === 'c3') {
        char3.group.visible = true; char3.group.position.set(0, 0, 0); orbit.targetRadius = 2.25;
      } else if (cast === 'c4') {
        char4.group.visible = true; char4.group.position.set(0, 0, 0); orbit.targetRadius = 2.25;
      } else {
        char5.group.visible = true; char5.group.position.set(0, 0, 0); orbit.targetRadius = 2.25;
      }
      allChars.forEach(c => {
        c.skelHelper.visible = showRig && c.group.visible;
        c.shadow.visible = showShadow && c.group.visible;
      });
    }

    document.querySelectorAll('.cast-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.cast-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        cast = btn.dataset.cast;
        applyCast();
      });
    });

    playPauseBtn.addEventListener('click', () => {
      playing = !playing;
      playPauseBtn.textContent = playing ? 'Pausar' : 'Tocar';
    });
    document.getElementById('restartBtn').addEventListener('click', () => { beatTime = 0; });
    bpmSlider.addEventListener('input', () => {
      bpm = Number(bpmSlider.value);
      bpmVal.textContent = bpm + ' BPM';
    });

    function pickStaticAngle(id, theta, phi) {
      activeAngleBtn = id;
      syncAngleBtns();
      // Mantém 'pulse' (Zoom Batida) ativo quando troca ângulo; só volta pra manual nos modos de órbita contínua
      if (camMode !== 'pulse' && camMode !== 'manual') setCamMode('manual');
      orbit.targetTheta = theta;
      orbit.targetPhi = phi;
    }
    document.getElementById('camFront').addEventListener('click', () => pickStaticAngle('camFront', 0, 1.48));
    document.getElementById('camThreeQuarter').addEventListener('click', () => pickStaticAngle('camThreeQuarter', 0.28, 1.45));
    document.getElementById('camSide').addEventListener('click', () => pickStaticAngle('camSide', Math.PI * 0.5, 1.48));
    document.getElementById('camReset').addEventListener('click', () => {
      setCamMode('manual');
      orbit.targetTheta = 0.22; orbit.targetPhi = 1.46;
      orbit.targetRadius = cast === 'both' ? 2.75 : 2.25;
      baseFov = 38;
      document.getElementById('fovSlider').value = '38';
      document.getElementById('fovVal').textContent = '38°';
      camera.fov = 38;
      camera.updateProjectionMatrix();
    });

    document.querySelectorAll('.cammode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        setCamMode(btn.dataset.cammode);
        const labels = {
          manual: 'Câmera livre (arraste)',
          auto: 'Clipe Auto · corta a cada bloco!',
          orbit: 'Órbita 360° contínua',
          hero: 'Ângulo baixo · Chão / Herói',
          handheld: 'Câmera na mão + balanço',
          pulse: 'Zoom na batida',
          drone: 'Drone aéreo · visão de cima',
        };
        if (typeof showToast === 'function') showToast(labels[camMode] || '');
      });
    });

    const fovSlider = document.getElementById('fovSlider');
    const fovVal = document.getElementById('fovVal');
    fovSlider.addEventListener('input', () => {
      baseFov = Number(fovSlider.value);
      fovVal.textContent = baseFov + '°';
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
    });

    const rigBtn = document.getElementById('toggleRig');
    rigBtn.addEventListener('click', () => {
      showRig = !showRig;
      allChars.forEach(c => { c.skelHelper.visible = showRig && c.group.visible; });
      rigBtn.classList.toggle('bg-white/10', showRig);
      rigBtn.classList.toggle('text-pink-200', showRig);
    });

    const shBtn = document.getElementById('toggleShadow');
    shBtn.addEventListener('click', () => {
      showShadow = !showShadow;
      allChars.forEach(c => { c.shadow.visible = showShadow; });
      shBtn.classList.toggle('bg-white/10', showShadow);
      shBtn.classList.toggle('text-pink-200', showShadow);
    });

    let showGrid = true;
    const gridBtn = document.getElementById('toggleGrid');
    gridBtn.addEventListener('click', () => {
      showGrid = !showGrid;
      floorGrid.visible = showGrid;
      gridBtn.classList.toggle('bg-white/10', showGrid);
      gridBtn.classList.toggle('text-pink-200', showGrid);
    });

    document.querySelectorAll('.bg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.bg-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const bg = btn.dataset.bg;
        document.body.classList.remove('bg-checker');
        if (bg === 'dark') {
          document.body.style.background = '#121216';
          renderer.setClearColor(0x121216, 1);
        } else if (bg === 'checker') {
          document.body.style.background = '';
          document.body.classList.add('bg-checker');
          renderer.setClearColor(0x000000, 0);
        } else if (bg === 'light') {
          document.body.style.background = '#f1f1f4';
          renderer.setClearColor(0xf1f1f4, 1);
        } else if (bg === 'chroma') {
          document.body.style.background = '#00b140';
          renderer.setClearColor(0x00b140, 1);
        }
      });
    });

    document.getElementById('exportJson').addEventListener('click', () => {
      const dance = DANCES[activeDanceId];
      const sampleRate = 8;
      const frames = [];
      for (let i = 0; i < dance.beats * sampleRate; i++) {
        const b = i / sampleRate;
        const { pose, phaseIdx } = dance.eval(b);
        const rotRounded = {};
        for (const n of BONE_NAMES) rotRounded[n] = pose.rot[n].map(v => Number(v.toFixed(4)));
        frames.push({
          beat: Number(b.toFixed(4)),
          timeSec: Number((b * 60 / bpm).toFixed(4)),
          block: dance.blocks[phaseIdx]?.short || '',
          hipOffset: pose.hipOffset.map(v => Number(v.toFixed(4))),
          airLift: Number((pose.airLift || 0).toFixed(4)),
          rotYXZ: rotRounded,
        });
      }
      const payload = {
        name: activeDanceId,
        title: dance.title,
        bpm,
        beats: dance.beats,
        blocks: dance.blocks,
        eulerOrder: 'YXZ',
        coordinateSystem: { up: '+Y', forward: '+Z', characterLeft: '+X' },
        restPose: 'T-pose',
        bones: BONE_NAMES,
        frames,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rig_${activeDanceId}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`JSON de "${dance.title}" exportado (${frames.length} keyframes)`);
    });

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Init
    // =========================================================================
    // PALCO VAPORWAVE OPCIONAL: Luzes Beat + Palmeiras Surreais + Criaturas 3D
    // =========================================================================
    let vaporLightsOn = false;
    let vaporPalmsOn = false;
    let vaporCreaturesOn = false;
    let vaporY2kOn = false;
    let vaporSignOn = false;
    let vaporPsyOn = false;
    let vaporRandomOn = false;
    let vaporRandTimer = 0;

    const vaporGroup = new THREE.Group();
    scene.add(vaporGroup);

    const spotMag = new THREE.PointLight(0xff2ea6, 0, 12, 1.4);
    spotMag.position.set(-1.6, 2.2, 1.2);
    const spotCyan = new THREE.PointLight(0x00f0ff, 0, 12, 1.4);
    spotCyan.position.set(1.6, 1.9, -0.8);
    const rimVapor = new THREE.PointLight(0xb84dff, 0, 10, 1.3);
    rimVapor.position.set(0, 1.6, -2.1);
    scene.add(spotMag, spotCyan, rimVapor);

    const vaporFog = new THREE.FogExp2(0x140826, 0.068);

    const palmsGroup = new THREE.Group();
    palmsGroup.visible = false;
    vaporGroup.add(palmsGroup);

    const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0xff3ea5, emissive: 0x450028, roughness: 0.35, metalness: 0.55 });
    const palmLeafMatA = new THREE.MeshStandardMaterial({ color: 0x00f5d4, emissive: 0x003d35, roughness: 0.3, metalness: 0.45, side: THREE.DoubleSide });
    const palmLeafMatB = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0x402a00, roughness: 0.3, metalness: 0.5, side: THREE.DoubleSide });

    function makeSurrealPalm(altColor) {
      const g = new THREE.Group();
      const segs = 6;
      let y = 0, x = 0;
      for (let i = 0; i < segs; i++) {
        const h = 0.28;
        const rTop = 0.042 * (1 - i * 0.09);
        const rBot = 0.052 * (1 - i * 0.09);
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 7), palmTrunkMat);
        cyl.position.set(x, y + h * 0.5, 0);
        const tilt = i * 0.085;
        cyl.rotation.z = -tilt;
        g.add(cyl);
        x += Math.sin(tilt) * h * 0.85;
        y += Math.cos(tilt) * h * 0.92;
      }
      const crown = new THREE.Group();
      crown.position.set(x, y, 0);
      const leafMat = altColor ? palmLeafMatB : palmLeafMatA;
      for (let j = 0; j < 7; j++) {
        const ang = (j / 7) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 4), leafMat);
        leaf.rotation.z = Math.PI * 0.42;
        leaf.scale.set(1, 1, 0.22);
        const pivot = new THREE.Group();
        pivot.rotation.y = ang;
        leaf.position.set(0.32, -0.05, 0);
        pivot.add(leaf);
        crown.add(pivot);
      }
      g.add(crown);
      return g;
    }

    const palmPairs = [];
    for (let i = 0; i < 6; i++) {
      const z = -10.5 + i * 2.3;
      const pL = makeSurrealPalm(i % 2 === 1);
      pL.position.set(-1.35, 0, z);
      pL.scale.setScalar(0.95 + (i % 3) * 0.14);
      const pR = makeSurrealPalm(i % 2 === 0);
      pR.position.set(1.35, 0, z);
      pR.rotation.y = Math.PI;
      pR.scale.setScalar(0.95 + ((i + 1) % 3) * 0.14);
      palmsGroup.add(pL, pR);
      palmPairs.push({ pL, pR, z });
    }

    const archMatA = new THREE.MeshBasicMaterial({ color: 0xff2ea6 });
    const archMatB = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const arches = [];
    for (let i = 0; i < 5; i++) {
      const z = -11.0 + i * 2.8;
      const ag = new THREE.Group();
      const mat = i % 2 === 0 ? archMatA : archMatB;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.045, 0.045), mat);
      topBar.position.set(0, 2.58, 0);
      const lBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.58, 0.045), mat);
      lBar.position.set(-1.54, 1.29, 0);
      const rBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 2.58, 0.045), mat);
      rBar.position.set(1.54, 1.29, 0);
      ag.add(topBar, lBar, rBar);
      ag.position.z = z;
      palmsGroup.add(ag);
      arches.push(ag);
    }

    const creaturesGroup = new THREE.Group();
    creaturesGroup.visible = false;
    vaporGroup.add(creaturesGroup);

    function makeUnicorn() {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xfff5ff, emissive: 0x2b1035, roughness: 0.28, metalness: 0.35 });
      const hornMat = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0x805500, roughness: 0.2, metalness: 0.85 });
      const maneMat = new THREE.MeshStandardMaterial({ color: 0xff4dd2, emissive: 0x4d003b, roughness: 0.35 });
      const cyanTailMat = new THREE.MeshStandardMaterial({ color: 0x00f5d4, emissive: 0x004d40, roughness: 0.35 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.20, 0.18), bodyMat);
      body.position.set(0, 0.34, 0);
      g.add(body);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.13), bodyMat);
      neck.position.set(0.24, 0.48, 0);
      neck.rotation.z = -0.35;
      g.add(neck);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.11, 0.12), bodyMat);
      head.position.set(0.36, 0.56, 0);
      head.rotation.z = -0.15;
      g.add(head);
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.22, 6), hornMat);
      horn.position.set(0.44, 0.68, 0);
      horn.rotation.z = -0.68;
      g.add(horn);
      const mane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.10), maneMat);
      mane.position.set(0.18, 0.53, 0);
      mane.rotation.z = -0.25;
      g.add(mane);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 6), cyanTailMat);
      tail.position.set(-0.30, 0.34, 0);
      tail.rotation.z = 1.15;
      g.add(tail);

      const legGeo = new THREE.BoxGeometry(0.055, 0.26, 0.055);
      const legCoords = [[0.16, 0.24, 0.055], [0.16, 0.24, -0.055], [-0.16, 0.24, 0.055], [-0.16, 0.24, -0.055]];
      const legs = legCoords.map(([lx, ly, lz]) => {
        const pivot = new THREE.Group();
        pivot.position.set(lx, ly, lz);
        const leg = new THREE.Mesh(legGeo, bodyMat);
        leg.position.y = -0.11;
        pivot.add(leg);
        g.add(pivot);
        return pivot;
      });
      g.userData.legs = legs;
      g.userData.tail = tail;
      return g;
    }

    const unicorn = makeUnicorn();
    unicorn.scale.setScalar(1.35);
    creaturesGroup.add(unicorn);
    let uniState = { active: false, x: -3.5, z: -2.2, dir: 1, timer: 1.0 };

    const skyWhale = new THREE.Group();
    const whaleMat = new THREE.MeshStandardMaterial({ color: 0x72efdd, emissive: 0x102840, roughness: 0.22, metalness: 0.78 });
    const wBody = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), whaleMat);
    wBody.scale.set(1.85, 0.72, 0.78);
    const wFin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.36, 4), whaleMat);
    wFin.position.set(-0.56, 0.02, 0);
    wFin.rotation.z = Math.PI * 0.5;
    wFin.scale.set(0.35, 1, 1.35);
    skyWhale.add(wBody, wFin);
    skyWhale.position.set(2.4, 2.05, -3.4);
    creaturesGroup.add(skyWhale);

    const gems = [];
    const gemMats = [
      new THREE.MeshStandardMaterial({ color: 0xff2ea6, emissive: 0x500030, roughness: 0.15, metalness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x004050, roughness: 0.15, metalness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0x453000, roughness: 0.15, metalness: 0.85 }),
    ];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 + (i % 3) * 0.03, 0), gemMats[i % 3]);
      m.position.set((i % 2 === 0 ? -1 : 1) * (0.95 + (i % 3) * 0.3), 1.15 + (i % 3) * 0.42, -1.5 - i * 1.1);
      creaturesGroup.add(m);
      gems.push(m);
    }


    // =========================================================================
    // BRASIL Y2K / FRUTIGER AERO / INTERNET ANTIGA (3D Props + Sprites)
    // =========================================================================
    const y2kGroup = new THREE.Group();
    y2kGroup.visible = false;
    vaporGroup.add(y2kGroup);

    function makeCanvasTex(w, h, drawFn) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      drawFn(ctx, w, h);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    }

    // 1. Estátua grega / Busto de mármore com óculos escuros
    function makeGreekBust() {
      const g = new THREE.Group();
      const marbleMat = new THREE.MeshStandardMaterial({
        color: 0xf1eef5, emissive: 0x1a1428, roughness: 0.42, metalness: 0.08
      });
      const darkPlinthMat = new THREE.MeshStandardMaterial({
        color: 0xe6e1ec, emissive: 0x181224, roughness: 0.55, metalness: 0.06
      });
      const shadeMat = new THREE.MeshStandardMaterial({
        color: 0x0b0b12, emissive: 0x060612, roughness: 0.08, metalness: 0.92
      });
      const glintMat = new THREE.MeshBasicMaterial({ color: 0x00f5ff });

      // Pedestal clássico
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.06, 12), darkPlinthMat);
      base.position.y = 0.03;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 0.09, 10), darkPlinthMat);
      stem.position.y = 0.105;
      // Ombros / peito drapeado
      const chest = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), marbleMat);
      chest.scale.set(1.38, 0.72, 0.75);
      chest.position.y = 0.24;
      // Pescoço
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.072, 0.11, 10), marbleMat);
      neck.position.y = 0.36;
      // Cabeça
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), marbleMat);
      head.scale.set(0.86, 1.12, 0.96);
      head.position.set(0, 0.50, 0.01);
      // Nariz grego
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.065, 5), marbleMat);
      nose.position.set(0, 0.485, 0.12);
      nose.rotation.x = Math.PI * 0.48;
      // Cachos clássicos (coroa de mármore)
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        const curl = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), marbleMat);
        curl.position.set(Math.sin(ang) * 0.085, 0.59 + Math.cos(ang * 2) * 0.018, Math.cos(ang) * 0.085 - 0.01);
        g.add(curl);
      }
      // Óculos escuros Y2K (armação preta + lentes espelhadas + reflexo ciano)
      const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.044, 0.02), shadeMat);
      lensL.position.set(-0.046, 0.515, 0.112);
      const lensR = lensL.clone(); lensR.position.x = 0.046;
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.014, 0.018), shadeMat);
      bridge.position.set(0, 0.522, 0.114);
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.12), shadeMat);
      armL.position.set(-0.088, 0.522, 0.055);
      const armR = armL.clone(); armR.position.x = 0.088;
      const glintL = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.008, 0.005), glintMat);
      glintL.position.set(-0.048, 0.526, 0.124); glintL.rotation.z = -0.35;
      const glintR = glintL.clone(); glintR.position.x = 0.044;

      g.add(base, stem, chest, neck, head, nose, lensL, lensR, bridge, armL, armR, glintL, glintR);
      return g;
    }

    const busts = [];
    [
      { x: -1.48, y: 1.05, z: -2.05, ry: 0.42, s: 1.18 },
      { x:  1.48, y: 1.18, z: -2.35, ry: -0.48, s: 1.08 },
    ].forEach((cfg, idx) => {
      const b = makeGreekBust();
      b.position.set(cfg.x, cfg.y, cfg.z);
      b.rotation.y = cfg.ry;
      b.scale.setScalar(cfg.s);
      b.userData = { baseY: cfg.y, baseRy: cfg.ry, phase: idx * 2.1 };
      y2kGroup.add(b);
      busts.push(b);
    });

    // 2. Copinho de vidro com cerveja (estilo copo americano + espuma!)
    function makeBeerCup() {
      const g = new THREE.Group();
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff, transparent: true, opacity: 0.30,
        roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false
      });
      const beerMat = new THREE.MeshStandardMaterial({
        color: 0xf4a900, emissive: 0x6b3e00, transparent: true, opacity: 0.88,
        roughness: 0.18, metalness: 0.12
      });
      const foamMat = new THREE.MeshStandardMaterial({
        color: 0xfffaf0, emissive: 0x2b2416, roughness: 0.72, metalness: 0.02
      });
      const rimMat = new THREE.MeshStandardMaterial({
        color: 0xe8f4ff, transparent: true, opacity: 0.52, roughness: 0.1, metalness: 0.4
      });

      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.060, 0.21, 14, 1, true), glassMat);
      glass.position.y = 0.105;
      const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.058, 0.018, 14), rimMat);
      bottom.position.y = 0.009;
      const beer = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.056, 0.145, 14), beerMat);
      beer.position.y = 0.088;
      // Caneluras típicas do copo americano
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0035, 0.16, 4), rimMat);
        rib.position.set(Math.cos(a) * 0.072, 0.10, Math.sin(a) * 0.072);
        rib.rotation.z = Math.cos(a) * 0.095;
        rib.rotation.x = -Math.sin(a) * 0.095;
        g.add(rib);
      }
      // Espuma cremosa no topo
      const foamBase = new THREE.Mesh(new THREE.CylinderGeometry(0.077, 0.075, 0.036, 14), foamMat);
      foamBase.position.y = 0.172;
      g.add(glass, bottom, beer, foamBase);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.028 + (i % 2) * 0.008, 8, 6), foamMat);
        puff.position.set(Math.cos(a) * 0.04, 0.194, Math.sin(a) * 0.04);
        g.add(puff);
      }
      const centerPuff = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), foamMat);
      centerPuff.position.y = 0.205;
      g.add(centerPuff);
      return g;
    }

    const beerCups = [];
    [
      { x: -1.12, y: 0.72, z: -0.95, s: 1.35 },
      { x:  1.15, y: 0.90, z: -1.25, s: 1.25 },
      { x: -0.45, y: 1.72, z: -2.65, s: 1.45 },
    ].forEach((cfg, idx) => {
      const cup = makeBeerCup();
      cup.position.set(cfg.x, cfg.y, cfg.z);
      cup.scale.setScalar(cfg.s);
      cup.userData = { baseY: cfg.y, phase: idx * 1.9, tilt: (idx % 2 === 0 ? 1 : -1) * 0.24 };
      y2kGroup.add(cup);
      beerCups.push(cup);
    });

    // 3. Bolhas de sabão iridescentes
    const bubbles = [];
    const bubbleTex = makeCanvasTex(128, 128, (ctx, w, h) => {
      const grd = ctx.createRadialGradient(w * 0.36, h * 0.34, 4, w * 0.5, h * 0.5, w * 0.46);
      grd.addColorStop(0, 'rgba(255,255,255,0.85)');
      grd.addColorStop(0.22, 'rgba(180,255,250,0.28)');
      grd.addColorStop(0.68, 'rgba(255,150,235,0.20)');
      grd.addColorStop(0.88, 'rgba(110,235,255,0.62)');
      grd.addColorStop(0.96, 'rgba(255,120,220,0.75)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(w/2, h/2, w*0.48, 0, Math.PI * 2); ctx.fill();
    });
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.SpriteMaterial({
        map: bubbleTex, transparent: true, opacity: 0.72 + Math.random() * 0.2, depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      const sz = 0.09 + Math.random() * 0.16;
      sp.scale.set(sz, sz, 1);
      sp.position.set(
        (Math.random() - 0.5) * 4.4,
        Math.random() * 2.7,
        -0.6 - Math.random() * 4.5
      );
      sp.userData = {
        baseX: sp.position.x,
        speed: 0.18 + Math.random() * 0.24,
        wobble: 0.12 + Math.random() * 0.16,
        phase: Math.random() * Math.PI * 2,
      };
      y2kGroup.add(sp);
      bubbles.push(sp);
    }

    // 4. Golfinhos cromados
    function makeChromeDolphin() {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: 0xdff6ff, emissive: 0x0a2540, roughness: 0.08, metalness: 0.96
      });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), mat);
      body.scale.set(2.35, 0.78, 0.68);
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 8), mat);
      snout.position.set(0.42, -0.02, 0); snout.rotation.z = -Math.PI * 0.5;
      const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 4), mat);
      dorsal.position.set(-0.04, 0.14, 0); dorsal.rotation.z = 0.42; dorsal.scale.set(1.2, 1, 0.35);
      const pecL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.15, 4), mat);
      pecL.position.set(0.08, -0.06, 0.11); pecL.rotation.set(0.9, 0.4, 0.6); pecL.scale.set(1, 1, 0.3);
      const pecR = pecL.clone(); pecR.position.z = -0.11; pecR.rotation.x = -0.9;
      const tailPivot = new THREE.Group(); tailPivot.position.set(-0.34, 0, 0);
      const flukeL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 4), mat);
      flukeL.position.set(-0.08, 0, 0.07); flukeL.rotation.set(1.25, 0, 1.35); flukeL.scale.set(0.8, 1, 0.28);
      const flukeR = flukeL.clone(); flukeR.position.z = -0.07; flukeR.rotation.x = -1.25;
      tailPivot.add(flukeL, flukeR);
      g.add(body, snout, dorsal, pecL, pecR, tailPivot);
      g.userData.tailPivot = tailPivot;
      return g;
    }

    const dolphins = [makeChromeDolphin(), makeChromeDolphin()];
    dolphins[0].scale.setScalar(0.95);
    dolphins[1].scale.setScalar(0.75);
    y2kGroup.add(dolphins[0], dolphins[1]);

    // 5. Águas-vivas translúcidas
    function makeJellyfish(colorHex, emHex) {
      const g = new THREE.Group();
      const bellMat = new THREE.MeshPhysicalMaterial({
        color: colorHex, emissive: emHex, transparent: true, opacity: 0.56,
        roughness: 0.12, metalness: 0.18, side: THREE.DoubleSide, depthWrite: false
      });
      const tentMat = new THREE.MeshBasicMaterial({
        color: colorHex, transparent: true, opacity: 0.52, depthWrite: false
      });
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), bellMat);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.38, depthWrite: false
      }));
      core.position.y = 0.04;
      const tentacles = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const tPivot = new THREE.Group();
        tPivot.position.set(Math.cos(a) * 0.08, 0.0, Math.sin(a) * 0.08);
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.002, 0.38 + (i % 2) * 0.12, 5), tentMat);
        t.position.y = -0.20;
        tPivot.add(t);
        g.add(tPivot);
        tentacles.push(tPivot);
      }
      g.add(bell, core);
      g.userData = { bell, tentacles };
      return g;
    }

    const jellyfishes = [
      { obj: makeJellyfish(0xff77e9, 0x550044), x: -1.65, y: 1.85, z: -2.6, phase: 0.0 },
      { obj: makeJellyfish(0x6bf7ff, 0x003f55), x:  1.72, y: 1.62, z: -3.1, phase: 2.2 },
      { obj: makeJellyfish(0xc99eff, 0x330066), x:  0.15, y: 2.15, z: -3.8, phase: 4.1 },
    ];
    jellyfishes.forEach(jf => {
      jf.obj.position.set(jf.x, jf.y, jf.z);
      y2kGroup.add(jf.obj);
    });

    // 6. Borboletas metálicas
    function makeMetalButterfly(colorHex) {
      const g = new THREE.Group();
      const wingMat = new THREE.MeshStandardMaterial({
        color: colorHex, emissive: colorHex, emissiveIntensity: 0.25,
        roughness: 0.12, metalness: 0.92, side: THREE.DoubleSide
      });
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e1b2e, roughness: 0.3, metalness: 0.85 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, 0.12, 6), bodyMat);
      body.rotation.x = Math.PI * 0.5;
      const wL = new THREE.Group();
      const wR = new THREE.Group();
      const foreGeo = new THREE.CircleGeometry(0.085, 6);
      foreGeo.scale(1.15, 0.85, 1);
      const hindGeo = new THREE.CircleGeometry(0.055, 6);
      const fL = new THREE.Mesh(foreGeo, wingMat); fL.position.set(-0.075, 0, 0.03); fL.rotation.x = -Math.PI * 0.5;
      const hL = new THREE.Mesh(hindGeo, wingMat); hL.position.set(-0.055, 0, -0.045); hL.rotation.x = -Math.PI * 0.5;
      const fR = new THREE.Mesh(foreGeo, wingMat); fR.position.set(0.075, 0, 0.03); fR.rotation.x = -Math.PI * 0.5;
      const hR = new THREE.Mesh(hindGeo, wingMat); hR.position.set(0.055, 0, -0.045); hR.rotation.x = -Math.PI * 0.5;
      wL.add(fL, hL); wR.add(fR, hR);
      g.add(body, wL, wR);
      g.userData = { wL, wR };
      return g;
    }

    const butterflies = [
      { obj: makeMetalButterfly(0xff52d9), r: 1.35, y: 1.38, speed: 0.65, phase: 0.4 },
      { obj: makeMetalButterfly(0x00f5ff), r: 1.75, y: 1.68, speed: -0.52, phase: 2.5 },
      { obj: makeMetalButterfly(0xdbeafe), r: 1.05, y: 1.95, speed: 0.78, phase: 4.3 },
    ];
    butterflies.forEach(bf => { bf.obj.scale.setScalar(1.25); y2kGroup.add(bf.obj); });

    // 7. Peixe-palhaço & 8. Peixinho dourado gigante
    function makeFish(bodyHex, stripeHex, scale) {
      const g = new THREE.Group();
      const bMat = new THREE.MeshStandardMaterial({ color: bodyHex, emissive: bodyHex, emissiveIntensity: 0.16, roughness: 0.25, metalness: 0.2 });
      const sMat = new THREE.MeshStandardMaterial({ color: stripeHex, roughness: 0.3 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), bMat);
      body.scale.set(1.55, 0.92, 0.46);
      const tailPivot = new THREE.Group(); tailPivot.position.set(-0.20, 0, 0);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 4), bMat);
      tail.position.set(-0.08, 0, 0); tail.rotation.z = -Math.PI * 0.5; tail.scale.set(1.0, 1.0, 0.22);
      tailPivot.add(tail);
      const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.11, 4), bMat);
      dorsal.position.set(-0.02, 0.13, 0); dorsal.scale.set(1.4, 1, 0.2);
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeMat); eyeL.position.set(0.14, 0.03, 0.048);
      const eyeR = eyeL.clone(); eyeR.position.z = -0.048;
      g.add(body, tailPivot, dorsal, eyeL, eyeR);
      if (stripeHex !== null) {
        [0.08, -0.05].forEach(sx => {
          const st = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.092, 0.045, 10), sMat);
          st.rotation.z = Math.PI * 0.5; st.position.set(sx, 0, 0); st.scale.set(1.18, 1, 0.62);
          g.add(st);
        });
      }
      g.scale.setScalar(scale);
      g.userData.tailPivot = tailPivot;
      return g;
    }

    const clownfishes = [
      { obj: makeFish(0xff6b1a, 0xffffff, 0.92), z: -1.75, y: 1.28, dir: 1, speed: 0.72, phase: 0.2 },
      { obj: makeFish(0xff5e00, 0xffffff, 0.76), z: -2.45, y: 0.92, dir: -1, speed: 0.58, phase: 2.1 },
    ];
    clownfishes.forEach(f => y2kGroup.add(f.obj));

    const giantGoldfish = makeFish(0xff9f1c, null, 2.35);
    giantGoldfish.position.set(-2.4, 1.55, -3.55);
    y2kGroup.add(giantGoldfish);

    // 9. Cursor de seta branca bem grandão
    const cursorTex = makeCanvasTex(160, 200, (ctx) => {
      ctx.lineJoin = 'round';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(24, 18);
      ctx.lineTo(24, 152);
      ctx.lineTo(58, 120);
      ctx.lineTo(84, 178);
      ctx.lineTo(106, 168);
      ctx.lineTo(80, 110);
      ctx.lineTo(126, 108);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
    const bigCursor = new THREE.Sprite(new THREE.SpriteMaterial({ map: cursorTex, transparent: true }));
    bigCursor.scale.set(0.56, 0.70, 1);
    bigCursor.position.set(1.22, 1.58, -1.65);
    y2kGroup.add(bigCursor);

    // 10. Ampulheta do Windows bem grandão (aparece de vez em quando)
    const hourglassTex = makeCanvasTex(140, 180, (ctx) => {
      ctx.fillStyle = '#000000';
      ctx.fillRect(20, 14, 100, 16);
      ctx.fillRect(20, 150, 100, 16);
      ctx.fillStyle = '#c0c0c0';
      ctx.fillRect(26, 18, 88, 8);
      ctx.fillRect(26, 154, 88, 8);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 8;
      ctx.fillStyle = '#e0f7ff';
      ctx.beginPath();
      ctx.moveTo(30, 30); ctx.lineTo(110, 30);
      ctx.lineTo(74, 90); ctx.lineTo(110, 150);
      ctx.lineTo(30, 150); ctx.lineTo(66, 90);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // Areia azul-acinzentada clássica Windows
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath();
      ctx.moveTo(46, 48); ctx.lineTo(94, 48); ctx.lineTo(70, 82); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(44, 146); ctx.lineTo(96, 146); ctx.lineTo(70, 114); ctx.closePath(); ctx.fill();
    });
    const bigHourglass = new THREE.Sprite(new THREE.SpriteMaterial({ map: hourglassTex, transparent: true }));
    bigHourglass.scale.set(0.58, 0.75, 1);
    bigHourglass.position.set(-1.38, 1.82, -2.05);
    y2kGroup.add(bigHourglass);
    let hgState = { active: true, timer: 4.5 };

    // 11. Janelinhas de erro clássicas Windows 98 / XP
    function makeErrorWindowTex(title, msg) {
      return makeCanvasTex(360, 170, (ctx, w, h) => {
        ctx.fillStyle = '#c0c0c0';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 4, h - 4);
        ctx.strokeStyle = '#404040'; ctx.lineWidth = 3; ctx.strokeRect(4, 4, w - 6, h - 6);
        // Title bar
        const g = ctx.createLinearGradient(8, 8, w - 8, 8);
        g.addColorStop(0, '#000080'); g.addColorStop(1, '#1084d0');
        ctx.fillStyle = g; ctx.fillRect(8, 8, w - 16, 30);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 16px monospace'; ctx.fillText(title, 16, 29);
        // Botão X
        ctx.fillStyle = '#c0c0c0'; ctx.fillRect(w - 36, 11, 24, 24);
        ctx.strokeStyle = '#404040'; ctx.lineWidth = 2; ctx.strokeRect(w - 36, 11, 24, 24);
        ctx.fillStyle = '#000000'; ctx.font = 'bold 16px sans-serif'; ctx.fillText('×', w - 29, 29);
        // Ícone de erro vermelho
        ctx.fillStyle = '#dc2626';
        ctx.beginPath(); ctx.arc(46, 86, 22, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(36, 76); ctx.lineTo(56, 96); ctx.moveTo(56, 76); ctx.lineTo(36, 96); ctx.stroke();
        // Mensagem
        ctx.fillStyle = '#000000'; ctx.font = 'bold 17px monospace'; ctx.fillText(msg, 84, 82);
        ctx.font = '13px monospace'; ctx.fillText('Clique OK para continuar.', 84, 104);
        // Botão OK
        ctx.fillStyle = '#c0c0c0'; ctx.fillRect(140, 122, 80, 30);
        ctx.strokeStyle = '#000000'; ctx.lineWidth = 2; ctx.strokeRect(140, 122, 80, 30);
        ctx.fillStyle = '#000000'; ctx.font = 'bold 14px monospace'; ctx.fillText('OK', 171, 142);
      });
    }

    const errWin1 = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 0.40),
      new THREE.MeshBasicMaterial({ map: makeErrorWindowTex('ERRO 404.EXE', 'MUITO MOLHO DETECTADO'), side: THREE.DoubleSide })
    );
    errWin1.position.set(-1.32, 1.52, -1.75); errWin1.rotation.y = 0.25;
    const errWin2 = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 0.36),
      new THREE.MeshBasicMaterial({ map: makeErrorWindowTex('SYSTEM32', 'PASSINHO TRAVADO!'), side: THREE.DoubleSide })
    );
    errWin2.position.set(1.38, 1.18, -2.05); errWin2.rotation.y = -0.32;
    y2kGroup.add(errWin1, errWin2);

    // 12. Bonequinhos do MSN (verde + azul)
    function makeMsnBuddy(colorHex) {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex, emissive: colorHex, emissiveIntensity: 0.18, roughness: 0.22, metalness: 0.28
      });
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), mat);
      head.position.y = 0.19;
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), mat);
      body.scale.set(1.18, 1.05, 0.85);
      body.position.y = 0.04;
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.65
      }));
      shine.position.set(-0.032, 0.22, 0.068);
      g.add(head, body, shine);
      return g;
    }

    const msnGreen = makeMsnBuddy(0x22c55e);
    msnGreen.position.set(-0.98, 1.58, -1.35); msnGreen.rotation.z = 0.12;
    const msnBlue = makeMsnBuddy(0x0ea5e9);
    msnBlue.position.set(-0.78, 1.48, -1.52); msnBlue.rotation.z = -0.10;
    y2kGroup.add(msnGreen, msnBlue);

    // 13. Estrelinhas de glitter (internet antiga!)
    const glitterTex = makeCanvasTex(96, 96, (ctx, w, h) => {
      const cx = w / 2, cy = h / 2;
      const grd = ctx.createRadialGradient(cx, cy, 1, cx, cy, 42);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.25, 'rgba(255,240,255,0.85)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? 44 : 8;
        const px = cx + Math.cos(ang) * r;
        const py = cy + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    });
    const glitterStars = [];
    const glitterColors = [0xffffff, 0xff77e9, 0x00f5ff, 0xffe066, 0xc4b5fd];
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.SpriteMaterial({
        map: glitterTex, color: glitterColors[i % glitterColors.length],
        transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(
        (Math.random() - 0.5) * 4.6,
        0.35 + Math.random() * 2.25,
        -0.5 - Math.random() * 4.2
      );
      sp.userData = {
        baseS: 0.14 + Math.random() * 0.22,
        speed: 2.2 + Math.random() * 4.2,
        phase: Math.random() * Math.PI * 2,
      };
      y2kGroup.add(sp);
      glitterStars.push(sp);
    }

    // 14. Hardware retrô flutuando (Monitor CRT + CD-ROM holográfico + Disquete 3.5")
    const crt = new THREE.Group();
    const beigeMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.58, metalness: 0.08 });
    const crtCase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.31, 0.30), beigeMat);
    const crtScreenTex = makeCanvasTex(160, 120, (ctx) => {
      ctx.fillStyle = '#008080'; ctx.fillRect(0, 0, 160, 120);
      ctx.fillStyle = '#c0c0c0'; ctx.fillRect(0, 102, 160, 18);
      ctx.fillStyle = '#00f5d4'; ctx.fillRect(16, 18, 22, 22);
      ctx.fillStyle = '#ff4dd2'; ctx.fillRect(16, 52, 22, 22);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 12px monospace'; ctx.fillText('BR Y2K', 54, 62);
    });
    const crtScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.31, 0.23), new THREE.MeshBasicMaterial({ map: crtScreenTex }));
    crtScreen.position.z = 0.152;
    const crtStand = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.04, 0.18), beigeMat);
    crtStand.position.y = -0.175;
    crt.add(crtCase, crtScreen, crtStand);
    crt.position.set(1.08, 1.98, -2.55);
    y2kGroup.add(crt);

    const cdTex = makeCanvasTex(160, 160, (ctx, w, h) => {
      const cx = w/2, cy = h/2;
      const g = ctx.createConicGradient(0, cx, cy);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.2, '#7dd3fc');
      g.addColorStop(0.4, '#f9a8d4'); g.addColorStop(0.6, '#fde68a');
      g.addColorStop(0.8, '#a7f3d0'); g.addColorStop(1, '#ffffff');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, 74, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI * 2); ctx.fill();
    });
    const cdDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.20, 28),
      new THREE.MeshBasicMaterial({ map: cdTex, transparent: true, side: THREE.DoubleSide })
    );
    cdDisc.position.set(-0.55, 2.02, -2.15);
    y2kGroup.add(cdDisc);

    const floppy = new THREE.Group();
    const fBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.23, 0.018), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.2 }));
    const fShutter = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.022), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.88 }));
    fShutter.position.set(0, 0.075, 0);
    const fLabel = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.022), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    fLabel.position.set(0, -0.055, 0);
    floppy.add(fBody, fShutter, fLabel);
    floppy.position.set(0.62, 1.88, -1.95);
    y2kGroup.add(floppy);

    function updateY2kStage(dt, tSec, beatPunch) {
      busts.forEach(b => {
        b.position.y = b.userData.baseY + Math.sin(tSec * 1.1 + b.userData.phase) * 0.06;
        b.rotation.y = b.userData.baseRy + Math.sin(tSec * 0.65 + b.userData.phase) * 0.14;
      });
      beerCups.forEach(c => {
        c.position.y = c.userData.baseY + Math.sin(tSec * 1.5 + c.userData.phase) * 0.07;
        c.rotation.z = c.userData.tilt + Math.sin(tSec * 1.2 + c.userData.phase) * 0.08;
        c.rotation.y += dt * 0.55;
      });
      bubbles.forEach(sp => {
        sp.position.y += sp.userData.speed * dt;
        sp.position.x = sp.userData.baseX + Math.sin(tSec * 1.4 + sp.userData.phase) * sp.userData.wobble;
        if (sp.position.y > 2.85) sp.position.y = -0.1;
      });
      // Golfinhos saltando em arco
      dolphins.forEach((d, idx) => {
        const speed = idx === 0 ? 0.42 : 0.34;
        const p = ((tSec * speed + idx * 0.5) % 1.0);
        const x = (idx === 0 ? -1 : 1) * (-3.4 + p * 6.8);
        const arc = Math.sin(p * Math.PI);
        d.position.set(x, 0.72 + arc * 1.45, -2.75 - idx * 0.85);
        d.rotation.y = idx === 0 ? 0 : Math.PI;
        d.rotation.z = (idx === 0 ? 1 : -1) * Math.cos(p * Math.PI) * 0.45;
        if (d.userData.tailPivot) d.userData.tailPivot.rotation.z = Math.sin(tSec * 10 + idx) * 0.25;
      });
      // Águas-vivas pulsando
      jellyfishes.forEach(jf => {
        const pulse = Math.sin(tSec * 2.2 + jf.phase);
        jf.obj.position.y = jf.y + pulse * 0.14;
        jf.obj.userData.bell.scale.set(1 + pulse * 0.09, 1 - pulse * 0.08, 1 + pulse * 0.09);
        jf.obj.userData.tentacles.forEach((tp, ti) => {
          tp.rotation.z = Math.sin(tSec * 2.8 + jf.phase + ti * 0.7) * 0.22;
        });
      });
      // Borboletas metálicas batendo asas
      butterflies.forEach(bf => {
        const a = tSec * bf.speed + bf.phase;
        bf.obj.position.set(Math.cos(a) * bf.r, bf.y + Math.sin(tSec * 2.4 + bf.phase) * 0.12, -1.6 + Math.sin(a) * 0.85);
        bf.obj.rotation.y = -a + (bf.speed > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
        const flap = Math.sin(tSec * 16 + bf.phase) * 0.85;
        bf.obj.userData.wL.rotation.z = flap;
        bf.obj.userData.wR.rotation.z = -flap;
      });
      // Peixes-palhaço & peixinho dourado gigante
      clownfishes.forEach(f => {
        const a = tSec * f.speed + f.phase;
        f.obj.position.x = Math.sin(a) * 1.8 * f.dir;
        f.obj.position.y = f.y + Math.cos(a * 2) * 0.14;
        f.obj.position.z = f.z + Math.cos(a) * 0.35;
        f.obj.rotation.y = Math.cos(a) * f.dir > 0 ? 0 : Math.PI;
        if (f.obj.userData.tailPivot) f.obj.userData.tailPivot.rotation.y = Math.sin(tSec * 12 + f.phase) * 0.32;
      });
      giantGoldfish.position.x += dt * 0.42;
      giantGoldfish.position.y = 1.55 + Math.sin(tSec * 1.1) * 0.16;
      if (giantGoldfish.position.x > 3.6) giantGoldfish.position.x = -3.6;
      if (giantGoldfish.userData.tailPivot) giantGoldfish.userData.tailPivot.rotation.y = Math.sin(tSec * 7.5) * 0.28;
      // Cursor clicando na batida
      const clickBounce = 1 - 0.16 * beatPunch;
      bigCursor.scale.set(0.56 * clickBounce, 0.70 * clickBounce, 1);
      bigCursor.position.y = 1.58 + Math.sin(tSec * 1.8) * 0.08;
      // Ampulheta aparecendo/sumindo + girando 180°
      hgState.timer -= dt;
      if (hgState.timer <= 0) {
        hgState.active = !hgState.active;
        hgState.timer = hgState.active ? 3.8 : 2.8;
      }
      bigHourglass.visible = hgState.active;
      if (hgState.active) {
        bigHourglass.material.rotation = Math.sin(tSec * 1.6) * 0.25 + Math.floor(tSec * 0.7) * Math.PI;
      }
      // Janelinhas de erro flutuando
      errWin1.position.y = 1.52 + Math.sin(tSec * 1.3) * 0.06;
      errWin2.position.y = 1.18 + Math.cos(tSec * 1.1) * 0.06;
      // Bonequinhos do MSN balançando fofos
      msnGreen.position.y = 1.58 + Math.sin(tSec * 2.4) * 0.05;
      msnBlue.position.y = 1.48 + Math.cos(tSec * 2.4) * 0.05;
      msnGreen.rotation.z = 0.12 + Math.sin(tSec * 3.0) * 0.08;
      msnBlue.rotation.z = -0.10 - Math.sin(tSec * 3.0) * 0.08;
      // Estrelinhas de glitter piscando
      glitterStars.forEach(sp => {
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(tSec * sp.userData.speed + sp.userData.phase));
        const sc = sp.userData.baseS * (0.6 + 0.8 * tw + 0.25 * beatPunch);
        sp.scale.set(sc, sc, 1);
        sp.material.opacity = tw;
      });
      // Hardware retrô girando
      crt.rotation.y = Math.sin(tSec * 0.7) * 0.45;
      crt.position.y = 1.98 + Math.sin(tSec * 1.2) * 0.06;
      cdDisc.rotation.y += dt * 1.6;
      cdDisc.rotation.z += dt * 0.8;
      floppy.rotation.y += dt * 0.9;
      floppy.rotation.x = Math.sin(tSec * 1.1) * 0.25;
    }


    // =========================================================================
    // LETREIRO 3D GIRANDO: "BAILE DA SAILOR" (aparece periodicamente!)
    // =========================================================================
    const signGroup = new THREE.Group();
    signGroup.visible = false;
    vaporGroup.add(signGroup);

    const signTex = makeCanvasTex(512, 160, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#160529');
      bg.addColorStop(0.5, '#2b0745');
      bg.addColorStop(1, '#0c1f3a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Borda neon dupla
      ctx.strokeStyle = '#ff3ea5';
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.strokeStyle = '#00f5ff';
      ctx.lineWidth = 3;
      ctx.strokeRect(18, 18, w - 36, h - 36);

      // Estrelinhas decorativas
      ctx.fillStyle = '#ffe066';
      [[42, 42], [470, 42], [42, 118], [470, 118]].forEach(([sx, sy]) => {
        ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
      });

      // Texto "BAILE DA SAILOR" com brilho neon
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 54px "Arial Black", Impact, sans-serif';
      ctx.shadowColor = '#ff2ea6';
      ctx.shadowBlur = 22;
      ctx.fillStyle = '#ff8fe0';
      ctx.fillText('BAILE DA SAILOR', w / 2, h / 2 - 4);
      ctx.shadowColor = '#00f5ff';
      ctx.shadowBlur = 10;
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffffff';
      ctx.strokeText('BAILE DA SAILOR', w / 2, h / 2 - 4);

      ctx.shadowBlur = 0;
      ctx.font = 'bold 16px monospace';
      ctx.fillStyle = '#72efdd';
      ctx.fillText('★ Y2K · CLUB · SP ★', w / 2, h - 30);
    });

    const signCore = new THREE.Mesh(
      new THREE.BoxGeometry(1.92, 0.60, 0.14),
      [
        new THREE.MeshStandardMaterial({ color: 0xff2ea6, emissive: 0x990055, roughness: 0.2, metalness: 0.8 }),
        new THREE.MeshStandardMaterial({ color: 0x00f5ff, emissive: 0x006680, roughness: 0.2, metalness: 0.8 }),
        new THREE.MeshStandardMaterial({ color: 0xff2ea6, emissive: 0x990055, roughness: 0.2, metalness: 0.8 }),
        new THREE.MeshStandardMaterial({ color: 0x00f5ff, emissive: 0x006680, roughness: 0.2, metalness: 0.8 }),
        new THREE.MeshBasicMaterial({ map: signTex }),
        new THREE.MeshBasicMaterial({ map: signTex }),
      ]
    );
    const signRimTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.02, 0.04, 0.18),
      new THREE.MeshBasicMaterial({ color: 0xff4dd2 })
    );
    signRimTop.position.y = 0.32;
    const signRimBot = new THREE.Mesh(
      new THREE.BoxGeometry(2.02, 0.04, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x00f5ff })
    );
    signRimBot.position.y = -0.32;
    signGroup.add(signCore, signRimTop, signRimBot);
    signGroup.position.set(0, 1.88, -2.55);
    let signState = { active: true, timer: 8.5 };

    // Overlays DOM para Luzes RGB e Psicodélico
    const stageCanvasEl = document.getElementById('stage');
    const rgbWashEl = document.getElementById('rgbWashOverlay');
    const rgbFlashEl = document.getElementById('rgbFlashOverlay');
    const psyOverlayEl = document.getElementById('psyOverlay');
    const psyTurbEl = document.getElementById('psyTurb');
    const psyDispEl = document.getElementById('psyDisp');
    const RGB_COLORS = ['#ff007f', '#00f0ff', '#a8ff00', '#ff6a00', '#7b2cff', '#ff2e63'];
    let lastRgbIdx = -1;
    let psyHueSeed = 0;

    function applyRandomStageCombo() {
      const pick = (p) => Math.random() < p;
      vaporPalmsOn = pick(0.58);
      vaporCreaturesOn = pick(0.55);
      vaporY2kOn = pick(0.65);
      vaporSignOn = pick(0.60);
      vaporLightsOn = pick(0.70);
      vaporPsyOn = pick(0.38);
      if (!vaporPalmsOn && !vaporCreaturesOn && !vaporY2kOn && !vaporSignOn) {
        vaporY2kOn = true;
      }
      if (vaporCreaturesOn) uniState.timer = 0.2;
      if (vaporSignOn) { signState.active = true; signState.timer = 6.5; }
      if (vaporY2kOn) { hgState.active = true; hgState.timer = 4.0; }
      syncSurrealBtns();
      if (typeof savePrefs === 'function') savePrefs();
    }

    function syncSurrealBtns() {
      [
        ['toggleBeatLights', vaporLightsOn],
        ['togglePalms', vaporPalmsOn],
        ['toggleCreatures', vaporCreaturesOn],
        ['toggleY2k', vaporY2kOn],
        ['toggleSign', vaporSignOn],
        ['togglePsy', vaporPsyOn],
      ].forEach(([id, on]) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.toggle('bg-pink-500/35', on);
        el.classList.toggle('border-pink-400/60', on);
        el.classList.toggle('text-pink-100', on);
        el.classList.toggle('bg-white/10', !on);
        el.classList.toggle('text-zinc-300', !on);
      });
      const rBtn = document.getElementById('vaporRandomBtn');
      if (rBtn) {
        rBtn.classList.toggle('text-cyan-100', vaporRandomOn);
        rBtn.classList.toggle('underline', vaporRandomOn);
        rBtn.textContent = vaporRandomOn ? 'Aleatório: ON' : 'Aleatório';
      }
      palmsGroup.visible = vaporPalmsOn;
      creaturesGroup.visible = vaporCreaturesOn;
      y2kGroup.visible = vaporY2kOn;
      signGroup.visible = vaporSignOn && signState.active;
      scene.fog = vaporLightsOn ? vaporFog : null;
      if (!vaporLightsOn) {
        spotMag.intensity = 0; spotCyan.intensity = 0; rimVapor.intensity = 0;
        if (rgbWashEl) rgbWashEl.style.opacity = '0';
        if (rgbFlashEl) rgbFlashEl.style.opacity = '0';
      }
      if (!vaporPsyOn) {
        if (psyOverlayEl) psyOverlayEl.style.opacity = '0';
        if (psyDispEl) psyDispEl.setAttribute('scale', '0');
        if (stageCanvasEl) stageCanvasEl.style.filter = '';
      }
    }

    document.getElementById('toggleBeatLights').addEventListener('click', () => {
      vaporLightsOn = !vaporLightsOn; syncSurrealBtns();
      if (typeof showToast === 'function') showToast(vaporLightsOn ? 'Luzes Vaporwave ligadas!' : 'Luzes padrão');
    });
    document.getElementById('togglePalms').addEventListener('click', () => {
      vaporPalmsOn = !vaporPalmsOn; syncSurrealBtns();
      if (typeof showToast === 'function') showToast(vaporPalmsOn ? 'Palmeiras surreais ligadas!' : 'Palmeiras ocultas');
    });
    document.getElementById('toggleCreatures').addEventListener('click', () => {
      vaporCreaturesOn = !vaporCreaturesOn;
      if (vaporCreaturesOn) uniState.timer = 0.15;
      syncSurrealBtns();
      if (typeof showToast === 'function') showToast(vaporCreaturesOn ? 'Unicórnio & criaturas ativados!' : 'Criaturas ocultas');
    });
    document.getElementById('toggleY2k').addEventListener('click', () => {
      vaporY2kOn = !vaporY2kOn;
      if (vaporY2kOn) { hgState.active = true; hgState.timer = 3.8; }
      syncSurrealBtns();
      if (typeof showToast === 'function') showToast(vaporY2kOn ? 'Brasil Y2K ativado!' : 'Brasil Y2K oculto');
    });
    document.getElementById('toggleSign').addEventListener('click', () => {
      vaporSignOn = !vaporSignOn;
      if (vaporSignOn) { signState.active = true; signState.timer = 8.5; }
      syncSurrealBtns();
      if (typeof showToast === 'function') showToast(vaporSignOn ? 'Letreiro Baile da Sailor ligado!' : 'Letreiro oculto');
    });
    document.getElementById('togglePsy').addEventListener('click', () => {
      vaporPsyOn = !vaporPsyOn;
      if (vaporPsyOn) psyHueSeed = Math.random() * 360;
      syncSurrealBtns();
      if (typeof showToast === 'function') showToast(vaporPsyOn ? 'Modo Psicodélico derretendo!' : 'Filtro psicodélico desligado');
    });
    document.getElementById('vaporRandomBtn').addEventListener('click', () => {
      vaporRandomOn = !vaporRandomOn;
      if (vaporRandomOn) {
        vaporRandTimer = 4.5;
        applyRandomStageCombo();
        if (typeof showToast === 'function') showToast('Palco Aleatório: trocando a cada ciclo!');
      } else {
        syncSurrealBtns();
        if (typeof showToast === 'function') showToast('Palco Aleatório pausado');
      }
    });
    document.getElementById('vaporPresetBtn').addEventListener('click', () => {
      const turnOn = !(vaporLightsOn && vaporPalmsOn && vaporCreaturesOn && vaporY2kOn && vaporSignOn && vaporPsyOn);
      vaporRandomOn = false;
      vaporLightsOn = turnOn; vaporPalmsOn = turnOn; vaporCreaturesOn = turnOn;
      vaporY2kOn = turnOn; vaporSignOn = turnOn; vaporPsyOn = turnOn;
      if (turnOn) {
        uniState.timer = 0.15;
        hgState.active = true; hgState.timer = 3.8;
        signState.active = true; signState.timer = 8.5;
      }
      syncSurrealBtns();
      if (typeof showToast === 'function') showToast(turnOn ? 'Baile da Sailor COMPLETO!' : 'Palco limpo restaurado');
    });

    function updateVaporStage(dt, tSec, beatPunch) {
      if (vaporRandomOn) {
        vaporRandTimer -= dt;
        if (vaporRandTimer <= 0) {
          vaporRandTimer = 4.2 + Math.random() * 2.8;
          applyRandomStageCombo();
        }
      }
      if (vaporLightsOn) {
        spotMag.intensity = 2.4 + 4.4 * beatPunch;
        spotCyan.intensity = 2.2 + 3.8 * beatPunch;
        rimVapor.intensity = 2.6 + 3.2 * beatPunch;
        spotMag.position.x = -1.6 + Math.sin(tSec * 1.4) * 0.7;
        spotMag.position.y = 2.0 + Math.cos(tSec * 1.0) * 0.48;
        spotCyan.position.x = 1.6 + Math.cos(tSec * 1.2) * 0.7;
        spotCyan.position.y = 1.9 + Math.sin(tSec * 1.3) * 0.45;

        // Filtro RGB real cobrindo TODA a tela e piscando na batida!
        const rgbIdx = Math.floor(tSec * 2.6 + (beatPunch > 0.65 ? 1 : 0)) % RGB_COLORS.length;
        const nextIdx = (rgbIdx + 2) % RGB_COLORS.length;
        if (rgbIdx !== lastRgbIdx) {
          lastRgbIdx = rgbIdx;
          const cA = new THREE.Color(RGB_COLORS[rgbIdx]);
          const cB = new THREE.Color(RGB_COLORS[nextIdx]);
          spotMag.color.copy(cA);
          spotCyan.color.copy(cB);
          if (rgbWashEl) {
            rgbWashEl.style.background = `linear-gradient(${(rgbIdx * 60) % 360}deg, ${RGB_COLORS[rgbIdx]}, ${RGB_COLORS[nextIdx]})`;
          }
          if (rgbFlashEl) {
            rgbFlashEl.style.background = `radial-gradient(circle at ${30 + (rgbIdx * 17) % 40}% ${30 + (rgbIdx * 23) % 40}%, ${RGB_COLORS[rgbIdx]}cc, transparent 70%)`;
          }
        }
        if (rgbWashEl) rgbWashEl.style.opacity = (0.28 + 0.34 * beatPunch).toFixed(3);
        if (rgbFlashEl) rgbFlashEl.style.opacity = (0.08 + 0.38 * Math.pow(beatPunch, 1.4)).toFixed(3);
      }
      if (vaporPsyOn) {
        const meltScale = (14 + 26 * beatPunch + Math.sin(tSec * 2.1) * 10).toFixed(1);
        const fX = (0.008 + Math.sin(tSec * 0.9) * 0.005).toFixed(4);
        const fY = (0.020 + Math.cos(tSec * 1.2) * 0.011).toFixed(4);
        if (psyTurbEl) psyTurbEl.setAttribute('baseFrequency', `${fX} ${fY}`);
        if (psyDispEl) psyDispEl.setAttribute('scale', meltScale);
        const hue = (psyHueSeed + tSec * 95 + beatPunch * 65) % 360;
        const sat = (1.75 + 0.95 * beatPunch).toFixed(2);
        const con = (1.12 + 0.28 * beatPunch).toFixed(2);
        if (stageCanvasEl) {
          stageCanvasEl.style.filter = `url(#psyMelt) hue-rotate(${hue.toFixed(0)}deg) saturate(${sat}) contrast(${con})`;
        }
        if (psyOverlayEl) {
          psyOverlayEl.style.background = `conic-gradient(from ${(tSec * 80) % 360}deg at 50% 50%, rgba(255,0,150,0.45), rgba(0,255,240,0.35), rgba(255,220,0,0.38), rgba(140,0,255,0.42), rgba(255,0,150,0.45))`;
          psyOverlayEl.style.opacity = (0.18 + 0.24 * beatPunch).toFixed(3);
        }
      }
      if (vaporSignOn) {
        signState.timer -= dt;
        if (signState.timer <= 0) {
          signState.active = !signState.active;
          signState.timer = signState.active ? 7.5 : 4.2;
        }
        signGroup.visible = signState.active;
        if (signState.active) {
          signGroup.rotation.y = tSec * 0.92;
          signGroup.rotation.z = Math.sin(tSec * 1.3) * 0.06;
          signGroup.position.y = 1.88 + Math.sin(tSec * 1.7) * 0.12;
          const sc = 1 + 0.10 * beatPunch;
          signGroup.scale.setScalar(sc);
        }
      }
      if (vaporPalmsOn) {
        const flow = (0.85 + gifScrollSpeed * 1.25) * dt;
        for (const pair of palmPairs) {
          pair.z += flow;
          if (pair.z > 3.2) pair.z -= 13.8;
          pair.pL.position.z = pair.z;
          pair.pR.position.z = pair.z;
          pair.pL.rotation.z = Math.sin(tSec * 1.4 + pair.z) * 0.04;
          pair.pR.rotation.z = -Math.sin(tSec * 1.4 + pair.z) * 0.04;
        }
        for (const ag of arches) {
          ag.position.z += flow * 1.2;
          if (ag.position.z > 3.2) ag.position.z -= 14.0;
        }
      }
      if (vaporCreaturesOn) {
        if (!uniState.active) {
          uniState.timer -= dt;
          unicorn.visible = false;
          if (uniState.timer <= 0) {
            uniState.active = true;
            uniState.dir = Math.random() > 0.5 ? 1 : -1;
            uniState.x = -uniState.dir * 3.4;
            uniState.z = -1.4 - Math.random() * 2.2;
            unicorn.rotation.y = uniState.dir > 0 ? 0 : Math.PI;
            unicorn.visible = true;
          }
        } else {
          uniState.x += uniState.dir * dt * 2.35;
          const gal = Math.sin(tSec * 14);
          unicorn.position.set(uniState.x, 0.02 + Math.abs(gal) * 0.16, uniState.z);
          unicorn.rotation.z = gal * 0.08 * uniState.dir;
          const legs = unicorn.userData.legs;
          if (legs) {
            legs[0].rotation.z =  gal * 0.72;
            legs[1].rotation.z = -gal * 0.58;
            legs[2].rotation.z = -gal * 0.72;
            legs[3].rotation.z =  gal * 0.58;
          }
          if (unicorn.userData.tail) unicorn.userData.tail.rotation.z = 1.15 + Math.sin(tSec * 10) * 0.25;
          if (Math.abs(uniState.x) > 3.8) {
            uniState.active = false;
            uniState.timer = 2.5 + Math.random() * 4.0;
          }
        }

        skyWhale.position.x -= dt * 0.55;
        skyWhale.position.y = 2.02 + Math.sin(tSec * 0.9) * 0.18;
        skyWhale.rotation.z = Math.sin(tSec * 1.1) * 0.09;
        if (skyWhale.position.x < -3.6) skyWhale.position.x = 3.6;

        gems.forEach((m, i) => {
          m.rotation.y += dt * (1.2 + i * 0.25);
          m.rotation.x += dt * 0.65;
          m.scale.setScalar(1 + 0.22 * beatPunch);
        });
      }
      if (vaporY2kOn) {
        updateY2kStage(dt, tSec, beatPunch);
      }
    }

    const PREF_KEY = 'dance_sim_prefs_v1';
    function savePrefs() {
      try {
        localStorage.setItem(PREF_KEY, JSON.stringify({
          camMode, baseFov, roomShape, gifRepeat,
          gifOpacity: Number(document.getElementById('gifOpacitySlider').value),
          gifScrollSpeed, wallState, cast, activeAngleBtn, vaporLightsOn, vaporPalmsOn, vaporCreaturesOn, vaporY2kOn, vaporSignOn, vaporPsyOn, vaporRandomOn,
        }));
      } catch (_) {}
    }
    function loadPrefs() {
      try {
        const raw = localStorage.getItem(PREF_KEY);
        if (!raw) return;
        const p = JSON.parse(raw);
        if (typeof p.baseFov === 'number') {
          baseFov = Math.max(22, Math.min(72, p.baseFov));
          camera.fov = baseFov; camera.updateProjectionMatrix();
          document.getElementById('fovSlider').value = String(baseFov);
          document.getElementById('fovVal').textContent = baseFov + '°';
        }
        if (p.camMode && typeof setCamMode === 'function') setCamMode(p.camMode);
        if (p.roomShape === 'cube' || p.roomShape === 'corridor') {
          buildRoomShape(p.roomShape);
          if (typeof updateRoomShapeBtns === 'function') updateRoomShapeBtns();
        }
        if (typeof p.gifRepeat === 'number') {
          gifRepeat = p.gifRepeat;
          document.getElementById('gifRepeatSlider').value = String(gifRepeat);
          document.getElementById('gifRepeatVal').textContent = gifRepeat + 'x';
        }
        if (typeof p.gifOpacity === 'number') {
          roomMat.opacity = p.gifOpacity / 100;
          document.getElementById('gifOpacitySlider').value = String(p.gifOpacity);
          document.getElementById('gifOpacityVal').textContent = p.gifOpacity + '%';
        }
        if (typeof p.gifScrollSpeed === 'number') {
          gifScrollSpeed = p.gifScrollSpeed;
          document.getElementById('gifScrollSlider').value = String(gifScrollSpeed);
          document.getElementById('gifScrollVal').textContent = gifScrollSpeed.toFixed(1);
        }
        if (p.wallState && typeof p.wallState === 'object') {
          Object.assign(wallState, p.wallState);
          document.querySelectorAll('.wall-btn').forEach(btn => {
            const on = !!wallState[btn.dataset.wall];
            btn.classList.toggle('bg-white/15', on);
            btn.classList.toggle('text-white', on);
            btn.classList.toggle('text-zinc-500', !on);
          });
          syncRoomWalls();
        }
        if (typeof p.vaporLightsOn === 'boolean') vaporLightsOn = p.vaporLightsOn;
        if (typeof p.vaporPalmsOn === 'boolean') vaporPalmsOn = p.vaporPalmsOn;
        if (typeof p.vaporCreaturesOn === 'boolean') vaporCreaturesOn = p.vaporCreaturesOn;
        if (typeof p.vaporY2kOn === 'boolean') vaporY2kOn = p.vaporY2kOn;
        if (typeof p.vaporSignOn === 'boolean') vaporSignOn = p.vaporSignOn;
        if (typeof p.vaporPsyOn === 'boolean') vaporPsyOn = p.vaporPsyOn;
        if (typeof p.vaporRandomOn === 'boolean') vaporRandomOn = p.vaporRandomOn;
        syncSurrealBtns();
        if (p.activeAngleBtn) {
          activeAngleBtn = p.activeAngleBtn;
          syncAngleBtns();
        }
      } catch (_) {}
    }

    selectDance('jet_ski');
    loadPrefs();
    window.addEventListener('change', savePrefs);
    window.addEventListener('input', savePrefs);
    window.addEventListener('click', (e) => {
      if (e.target && e.target.closest('button')) setTimeout(savePrefs, 0);
    });

    // =========================================================================
    // PALCO 3D TEXTURIZADO (5 faces: fundo, laterais, teto, chão) + GIF animado!
    // =========================================================================
    const roomGroup = new THREE.Group();
    roomGroup.visible = false;
    scene.add(roomGroup);

    function makePlaneUv(w, h, repX, repY) {
      const g = new THREE.PlaneGeometry(w, h);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * repX, uv.getY(i) * repY);
      }
      uv.needsUpdate = true;
      return g;
    }

    const roomMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: true,
    });

    let wallBack = null, wallFront = null, wallLeft = null, wallRight = null, wallTop = null, wallBottom = null;
    let roomShape = 'corridor'; // 'corridor' (túnel reto longo em perspectiva real!) | 'cube'
    let gifScrollSpeed = 0.6;
    const wallState = { back: true, sides: true, top: true, bottom: true };
    function syncRoomWalls() {
      if (!wallBack) return;
      wallBack.visible = wallState.back;
      if (wallFront) wallFront.visible = wallState.back;
      wallLeft.visible = wallState.sides;
      wallRight.visible = wallState.sides;
      wallTop.visible = wallState.top;
      wallBottom.visible = wallState.bottom;
    }

    function buildRoomShape(shape) {
      roomShape = shape;
      while (roomGroup.children.length > 0) {
        const ch = roomGroup.children[0];
        if (ch.geometry) ch.geometry.dispose();
        roomGroup.remove(ch);
      }

      if (shape === 'corridor') {
        // Túnel retangular longo em perspectiva real: chão 100% PLANO em y = -0.008 (pés SEMPRE acima do chão!)
        // e ZERO distorção diagonal de UV nos ladrilhos do GIF!
        const W = 3.2;       // largura interna
        const H = 2.65;      // altura interna
        const zF =  3.6;     // boca atrás da câmera
        const zB = -11.4;    // fundo distante -> afunila naturalmente até o ponto de fuga!
        const D = zF - zB;   // 15.0 m de profundidade
        const zC = (zF + zB) * 0.5;
        const y0 = -0.008;   // plano abaixo dos pés (y=0) e das sombras (y=0.001)
        const yC = y0 + H * 0.5;

        wallBack = new THREE.Mesh(makePlaneUv(W, H, 1, 1), roomMat);
        wallBack.position.set(0, yC, zB);

        wallFront = new THREE.Mesh(makePlaneUv(W, H, 1, 1), roomMat);
        wallFront.position.set(0, yC, zF);
        wallFront.rotation.y = Math.PI;

        wallLeft = new THREE.Mesh(makePlaneUv(D, H, 4, 1), roomMat);
        wallLeft.position.set(-W * 0.5, yC, zC);
        wallLeft.rotation.y = Math.PI * 0.5;

        wallRight = new THREE.Mesh(makePlaneUv(D, H, 4, 1), roomMat);
        wallRight.position.set(W * 0.5, yC, zC);
        wallRight.rotation.y = -Math.PI * 0.5;

        wallTop = new THREE.Mesh(makePlaneUv(W, D, 1, 4), roomMat);
        wallTop.position.set(0, y0 + H, zC);
        wallTop.rotation.x = Math.PI * 0.5;

        wallBottom = new THREE.Mesh(makePlaneUv(W, D, 1, 4), roomMat);
        wallBottom.position.set(0, y0, zC);
        wallBottom.rotation.x = -Math.PI * 0.5;
      } else {
        const ROOM_W = 5.4, ROOM_D = 5.2, ROOM_H = 3.6;
        const y0 = -0.008;
        wallBack = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_H), roomMat);
        wallBack.position.set(0, y0 + ROOM_H * 0.5, -ROOM_D * 0.5);
        wallFront = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_H), roomMat);
        wallFront.position.set(0, y0 + ROOM_H * 0.5, ROOM_D * 0.5);
        wallFront.rotation.y = Math.PI;
        wallLeft = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_D, ROOM_H), roomMat);
        wallLeft.position.set(-ROOM_W * 0.5, y0 + ROOM_H * 0.5, 0);
        wallLeft.rotation.y = Math.PI * 0.5;
        wallRight = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_D, ROOM_H), roomMat);
        wallRight.position.set(ROOM_W * 0.5, y0 + ROOM_H * 0.5, 0);
        wallRight.rotation.y = -Math.PI * 0.5;
        wallTop = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), roomMat);
        wallTop.position.set(0, y0 + ROOM_H, 0);
        wallTop.rotation.x = Math.PI * 0.5;
        wallBottom = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), roomMat);
        wallBottom.position.set(0, y0, 0);
        wallBottom.rotation.x = -Math.PI * 0.5;
      }

      roomGroup.add(wallBack, wallFront, wallLeft, wallRight, wallTop, wallBottom);
      syncRoomWalls();
    }
    buildRoomShape('corridor');



    let gifCanvas = document.createElement('canvas');
    gifCanvas.width = 512; gifCanvas.height = 512;
    let gifCtx = gifCanvas.getContext('2d');
    let gifTexture = null;
    let gifFrames = []; // [{ bitmap, durationMs }]
    let gifFrameIdx = 0;
    let gifTimerMs = 0;
    let gifVideo = null;
    let gifDemoNoise = false;
    let gifNoiseTick = 0;
    let gifRepeat = 1;

    function setRoomTexture(tex) {
      if (gifTexture && gifTexture !== tex) gifTexture.dispose();
      gifTexture = tex;
      gifTexture.wrapS = THREE.RepeatWrapping;
      gifTexture.wrapT = THREE.RepeatWrapping;
      gifTexture.repeat.set(gifRepeat, gifRepeat);
      gifTexture.colorSpace = THREE.SRGBColorSpace;
      roomMat.map = gifTexture;
      roomMat.needsUpdate = true;
      roomGroup.visible = true;
      syncRoomWalls();
    }

    function clearRoomTexture() {
      gifFrames.forEach(f => f.bitmap && f.bitmap.close && f.bitmap.close());
      gifFrames = [];
      gifFrameIdx = 0;
      gifTimerMs = 0;
      gifDemoNoise = false;
      if (gifVideo) {
        gifVideo.pause();
        if (gifVideo.src) URL.revokeObjectURL(gifVideo.src);
        gifVideo = null;
      }
      if (gifTexture) { gifTexture.dispose(); gifTexture = null; }
      roomMat.map = null;
      roomGroup.visible = false;
      document.getElementById('gifStatus').textContent = 'Nenhum arquivo carregado';
    }

    function updateGifTexture(dtMs) {
      if (!roomGroup.visible || !gifTexture) return;
      if (roomShape === 'corridor' && gifScrollSpeed > 0.01) {
        gifTexture.offset.x = (gifTexture.offset.x + (dtMs / 1000) * gifScrollSpeed * 0.35) % 1;
      }
      if (gifDemoNoise) {
        gifNoiseTick += dtMs;
        if (gifNoiseTick >= 65) {
          gifNoiseTick = 0;
          const w = 160, h = 160;
          if (gifCanvas.width !== w || gifCanvas.height !== h) { gifCanvas.width = w; gifCanvas.height = h; }
          const img = gifCtx.createImageData(w, h);
          const d = img.data;
          const scan = Math.floor(Math.random() * h);
          for (let y = 0; y < h; y++) {
            const band = Math.abs(y - scan) < 5 ? 45 : 0;
            for (let x = 0; x < w; x++) {
              const i = (y * w + x) * 4;
              const v = Math.random() * 145 + band;
              d[i] = Math.min(255, v * 0.92 + ((y % 4 === 0) ? 18 : 0));
              d[i + 1] = Math.min(255, v * 0.86);
              d[i + 2] = Math.min(255, v * 1.15);
              d[i + 3] = 255;
            }
          }
          gifCtx.putImageData(img, 0, 0);
          gifTexture.needsUpdate = true;
        }
      } else if (gifFrames.length > 0) {
        gifTimerMs += dtMs;
        const cur = gifFrames[gifFrameIdx];
        if (gifTimerMs >= cur.durationMs) {
          gifTimerMs = gifTimerMs % cur.durationMs;
          gifFrameIdx = (gifFrameIdx + 1) % gifFrames.length;
          const nxt = gifFrames[gifFrameIdx];
          gifCtx.clearRect(0, 0, gifCanvas.width, gifCanvas.height);
          gifCtx.drawImage(nxt.bitmap, 0, 0, gifCanvas.width, gifCanvas.height);
          gifTexture.needsUpdate = true;
        }
      }
    }

    async function loadRoomFile(file) {
      clearRoomTexture();
      const status = document.getElementById('gifStatus');
      status.textContent = 'Carregando ' + file.name + '...';

      if (file.type.startsWith('video/')) {
        const url = URL.createObjectURL(file);
        const video = document.createElement('video');
        video.src = url; video.loop = true; video.muted = true; video.playsInline = true;
        video.crossOrigin = 'anonymous';
        await video.play().catch(() => {});
        gifVideo = video;
        const tex = new THREE.VideoTexture(video);
        setRoomTexture(tex);
        status.textContent = 'Vídeo: ' + file.name;
        return;
      }

      if (file.type === 'image/gif' && 'ImageDecoder' in window) {
        try {
          const buf = await file.arrayBuffer();
          const decoder = new ImageDecoder({ data: buf, type: 'image/gif' });
          await decoder.tracks.ready;
          const count = decoder.tracks.selectedTrack.frameCount || 1;
          const frames = [];
          const maxFrames = Math.min(count, 120);
          for (let i = 0; i < maxFrames; i++) {
            const res = await decoder.decode({ frameIndex: i });
            const bmp = await createImageBitmap(res.image);
            const durMs = Math.max(20, (res.image.duration || 80000) / 1000);
            res.image.close();
            frames.push({ bitmap: bmp, durationMs: durMs });
          }
          if (frames.length > 0) {
            gifFrames = frames;
            gifCanvas.width = Math.min(1024, frames[0].bitmap.width);
            gifCanvas.height = Math.min(1024, frames[0].bitmap.height);
            gifCtx.drawImage(frames[0].bitmap, 0, 0, gifCanvas.width, gifCanvas.height);
            setRoomTexture(new THREE.CanvasTexture(gifCanvas));
            status.textContent = `GIF: ${file.name} (${frames.length} quadros)`;
            return;
          }
        } catch (err) {
          console.warn('ImageDecoder fallback:', err);
        }
      }

      // Fallback universal para PNG/JPG/WebP ou GIF sem ImageDecoder
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        gifCanvas.width = Math.min(1024, img.naturalWidth || 512);
        gifCanvas.height = Math.min(1024, img.naturalHeight || 512);
        gifCtx.drawImage(img, 0, 0, gifCanvas.width, gifCanvas.height);
        setRoomTexture(new THREE.CanvasTexture(gifCanvas));
        status.textContent = file.name;
        URL.revokeObjectURL(url);
      };
      img.src = url;
    }

    const gifPanel = document.getElementById('gifPanel');
    const camPanel = document.getElementById('camPanel');
    const toggleCamPanelBtn = document.getElementById('toggleCamPanel');
    const toggleStagePanelBtn = document.getElementById('toggleStagePanel');

    toggleCamPanelBtn.addEventListener('click', () => {
      const willShow = camPanel.classList.contains('hidden');
      camPanel.classList.toggle('hidden', !willShow);
      gifPanel.classList.add('hidden');
      toggleCamPanelBtn.textContent = willShow ? 'Câmera ▴' : 'Câmera ▾';
      toggleStagePanelBtn.textContent = 'Palco ▾';
    });
    toggleStagePanelBtn.addEventListener('click', () => {
      const willShow = gifPanel.classList.contains('hidden');
      gifPanel.classList.toggle('hidden', !willShow);
      camPanel.classList.add('hidden');
      toggleStagePanelBtn.textContent = willShow ? 'Palco ▴' : 'Palco ▾';
      toggleCamPanelBtn.textContent = 'Câmera ▾';
    });

    const gifFileInput = document.getElementById('gifFileInput');
    document.getElementById('uploadGifBtn').addEventListener('click', () => gifFileInput.click());
    gifFileInput.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) loadRoomFile(f);
      gifFileInput.value = '';
    });

    document.getElementById('demoNoiseBtn').addEventListener('click', () => {
      clearRoomTexture();
      gifDemoNoise = true;
      gifCanvas.width = 160; gifCanvas.height = 160;
      const tex = new THREE.CanvasTexture(gifCanvas);
      tex.magFilter = THREE.NearestFilter;
      setRoomTexture(tex);
      document.getElementById('gifStatus').textContent = 'Ruído CRT animado (teste)';
    });

    document.getElementById('clearGifBtn').addEventListener('click', clearRoomTexture);

    document.querySelectorAll('.wall-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const w = btn.dataset.wall;
        wallState[w] = !wallState[w];
        btn.classList.toggle('bg-white/15', wallState[w]);
        btn.classList.toggle('text-white', wallState[w]);
        btn.classList.toggle('text-zinc-500', !wallState[w]);
        syncRoomWalls();
      });
    });

    const gifRepeatSlider = document.getElementById('gifRepeatSlider');
    const gifRepeatVal = document.getElementById('gifRepeatVal');
    gifRepeatSlider.addEventListener('input', () => {
      gifRepeat = Number(gifRepeatSlider.value);
      gifRepeatVal.textContent = gifRepeat + 'x';
      if (gifTexture) {
        gifTexture.repeat.set(gifRepeat, gifRepeat);
        gifTexture.needsUpdate = true;
      }
    });

    const gifOpacitySlider = document.getElementById('gifOpacitySlider');
    const gifOpacityVal = document.getElementById('gifOpacityVal');
    gifOpacitySlider.addEventListener('input', () => {
      const pct = Number(gifOpacitySlider.value);
      gifOpacityVal.textContent = pct + '%';
      roomMat.opacity = pct / 100;
    });

    const gifScrollSlider = document.getElementById('gifScrollSlider');
    const gifScrollVal = document.getElementById('gifScrollVal');
    gifScrollSlider.addEventListener('input', () => {
      gifScrollSpeed = Number(gifScrollSlider.value);
      gifScrollVal.textContent = gifScrollSpeed.toFixed(1);
    });

    const roomCorridorBtn = document.getElementById('roomCorridorBtn');
    const roomCubeBtn = document.getElementById('roomCubeBtn');
    function updateRoomShapeBtns() {
      const isCorr = roomShape === 'corridor';
      roomCorridorBtn.classList.toggle('bg-pink-500/30', isCorr);
      roomCorridorBtn.classList.toggle('border-pink-400/50', isCorr);
      roomCorridorBtn.classList.toggle('text-pink-100', isCorr);
      roomCorridorBtn.classList.toggle('bg-white/10', !isCorr);
      roomCorridorBtn.classList.toggle('text-zinc-300', !isCorr);

      roomCubeBtn.classList.toggle('bg-pink-500/30', !isCorr);
      roomCubeBtn.classList.toggle('border-pink-400/50', !isCorr);
      roomCubeBtn.classList.toggle('text-pink-100', !isCorr);
      roomCubeBtn.classList.toggle('bg-white/10', isCorr);
      roomCubeBtn.classList.toggle('text-zinc-300', isCorr);
    }
    roomCorridorBtn.addEventListener('click', () => {
      buildRoomShape('corridor');
      updateRoomShapeBtns();
      if (typeof showToast === 'function') showToast('Corredor afunilado ativado');
    });
    roomCubeBtn.addEventListener('click', () => {
      buildRoomShape('cube');
      updateRoomShapeBtns();
      if (typeof showToast === 'function') showToast('Cubo 5 faces ativado');
    });

    // =========================================================================
    // TELA CHEIA / MODO LIMPO (esconde toda a UI para ver só bonecos + fundo)
    // =========================================================================
    let cleanMode = false;
    const exitCleanBtn = document.getElementById('exitCleanBtn');
    function setCleanMode(on) {
      cleanMode = on;
      document.querySelectorAll('header, aside, footer, #gifPanel, #camPanel').forEach(el => {
        if (on) {
          el.dataset.prevDisplay = el.style.display || '';
          el.style.display = 'none';
        } else {
          el.style.display = el.dataset.prevDisplay || '';
        }
      });
      exitCleanBtn.classList.toggle('hidden', !on);
      if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else if (!on && document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    }
    document.getElementById('fullscreenBtn').addEventListener('click', () => setCleanMode(true));
    exitCleanBtn.addEventListener('click', () => setCleanMode(false));
    window.addEventListener('keydown', (e) => {
      if (e.key === 'h' || e.key === 'H') setCleanMode(!cleanMode);
      if (e.key === 'Escape' && cleanMode) setCleanMode(false);
    });

    // =========================================================================
    // MODO ALEATÓRIO (alterna coreografias fechadas intercalando passos soltos!)
    // =========================================================================
    let shuffleMode = false;
    let shuffleStepIsBridge = false;
    let shuffleLastMain = 'jet_ski';
    const MAIN_DANCES = ['thriller', 'bate_coxa', 'jet_ski', 'club_penguin', 'passinho_romano', 'breakdance', 'vogue', 'twerk', 'dame_tu_cosita'];
    const BRIDGE_STEPS = ['hat_tip', 'cowboy_lasso', 'running_man', 'passinho_jamal'];
    const shuffleBtn = document.getElementById('shuffleModeBtn');

    function setShuffleMode(on) {
      shuffleMode = on;
      shuffleBtn.classList.toggle('bg-pink-500/35', on);
      shuffleBtn.classList.toggle('text-white', on);
      shuffleBtn.classList.toggle('border-pink-400', on);
      if (on) {
        shuffleStepIsBridge = false;
        if (typeof showToast === 'function') showToast('Aleatório: alternando coreografias + passos!');
      }
    }
    shuffleBtn.addEventListener('click', () => setShuffleMode(!shuffleMode));

    function advanceShuffle() {
      if (!shuffleStepIsBridge) {
        // Insere um passo de insumo aleatório como ponte entre coreografias!
        const step = BRIDGE_STEPS[Math.floor(Math.random() * BRIDGE_STEPS.length)];
        shuffleStepIsBridge = true;
        selectDance(step);
        if (typeof showToast === 'function') showToast('Ponte: ' + DANCES[step].title);
      } else {
        // Pula para uma das outras coreografias principais!
        const pool = MAIN_DANCES.filter(id => id !== shuffleLastMain);
        const nextMain = pool[Math.floor(Math.random() * pool.length)];
        shuffleLastMain = nextMain;
        shuffleStepIsBridge = false;
        selectDance(nextMain);
        if (typeof showToast === 'function') showToast('Próxima: ' + DANCES[nextMain].title);
      }
      beatTime = 0;
    }

    let smoothPose = null;
    function animate(now) {
      requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (playing) {
        beatTime += dt * (bpm / 60);
        if (shuffleMode && beatTime >= DANCES[activeDanceId].beats) {
          advanceShuffle();
        }
      }

      const dance = DANCES[activeDanceId];
      const wrapped = ((beatTime % dance.beats) + dance.beats) % dance.beats;
      const { pose: rawPose, phaseIdx } = dance.eval(wrapped);
      // =====================================================================
      // CAMADA DE GROOVE VIVO (elimina efeito de "pose congelada / mecânica"!)
      // Adiciona onda contínua atrasada (quadril → coluna → peito → pescoço → cabeça),
      // bounce elástico nos joelhos e micro-swing orgânico em ombros/punhos/mãos!
      // =====================================================================
      const tBeat = wrapped;
      const g1 = Math.sin(tBeat * Math.PI);              // balanço lateral (1/2 tempo)
      const g2 = Math.abs(Math.sin(tBeat * Math.PI));    // bounce vivo em cada batida
      const g2s = Math.sin(tBeat * TAU);                 // onda rápida (cada batida)
      const wSpine = Math.sin(tBeat * Math.PI - 0.35);   // atraso natural na coluna
      const wChest = Math.sin(tBeat * Math.PI - 0.72);   // atraso natural no peito
      const wHead  = Math.sin(tBeat * Math.PI - 1.12);   // atraso natural na cabeça
      const isZombie = activeDanceId === 'thriller';
      const isPairBumpNow = activeDanceId === 'bate_coxa' && phaseIdx === 4 && cast === 'both';

      // Peso/bounce suave e natural (sem pular o corpo inteiro!)
      const isFloorFreeze = Math.abs(rawPose.rot.hips[0]) > 0.95;
      const gAmp = isPairBumpNow ? 0.35 : (isZombie ? 1.08 : 0.88);
      const waistOnly = isFloorFreeze ? 0.12 : (activeDanceId === 'twerk' ? 0.22 : 1.0);

      // Quadril: balanço isolado na cintura (sem bounce exagerado no corpo todo!)
      rawPose.hipOffset[0] += g1 * 0.028 * gAmp * waistOnly;
      rawPose.hipOffset[1] -= g2 * 0.014 * gAmp * waistOnly;
      rawPose.hipOffset[2] += Math.sin(tBeat * TAU * 0.5) * 0.016 * gAmp * waistOnly;
      addPose(
        rawPose,
        'hips',
        g2 * 0.038 * gAmp * waistOnly,
        g1 * 0.105 * gAmp * waistOnly,
        -g1 * 0.088 * gAmp * waistOnly
      );

      // Onda em cascata com contra-balanço para manter tronco e cabeça firmes
      addPose(
        rawPose,
        'spine',
        -g2 * 0.032 * gAmp * waistOnly,
        -wSpine * 0.08 * gAmp * waistOnly,
        wSpine * 0.068 * gAmp * waistOnly
      );
      addPose(rawPose, 'chest', g2s * 0.052 * gAmp,  wChest * 0.095 * gAmp, wChest * 0.052 * gAmp);
      addPose(rawPose, 'neck', -g2s * 0.032 * gAmp, -wHead * 0.075 * gAmp,  wHead * 0.040 * gAmp);
      addPose(rawPose, 'head',  g2 * 0.048 * gAmp + (isZombie ? Math.sin(tBeat * TAU * 2) * 0.035 : 0),
                                wHead * 0.115 * gAmp,
                               -wHead * 0.072 * gAmp);

      // Ombros, cotovelos e punhos sempre respirando (com leve atraso de fase!)
      const armLag = Math.sin(tBeat * TAU - 0.55) * 0.085 * gAmp;
      const wristLag = Math.sin(tBeat * TAU - 1.05) * 0.125 * gAmp;
      addPose(rawPose, 'shoulder_L', armLag * 0.7,  g1 * 0.075 * gAmp,  armLag * 0.65);
      addPose(rawPose, 'shoulder_R', -armLag * 0.7, g1 * 0.075 * gAmp, -armLag * 0.65);
      addPose(rawPose, 'elbow_L', 0, -g2 * 0.08 * gAmp,  wristLag * 0.6);
      addPose(rawPose, 'elbow_R', 0,  g2 * 0.08 * gAmp, -wristLag * 0.6);
      addPose(rawPose, 'wrist_L', wristLag * 0.8, 0,  g1 * 0.10 * gAmp);
      addPose(rawPose, 'wrist_R', wristLag * 0.8, 0, -g1 * 0.10 * gAmp);

      // Joelhos elásticos (nunca travados!)
      const kBounce = g2 * 0.075 * gAmp;
      addPose(rawPose, 'thigh_L', -kBounce * 0.75, 0, 0);
      addPose(rawPose, 'knee_L',   kBounce * 1.45, 0, 0);
      addPose(rawPose, 'ankle_L', -kBounce * 0.55, 0, 0);
      addPose(rawPose, 'thigh_R', -kBounce * 0.75, 0, 0);
      addPose(rawPose, 'knee_R',   kBounce * 1.45, 0, 0);
      addPose(rawPose, 'ankle_R', -kBounce * 0.55, 0, 0);

      const dampRate = (activeDanceId === 'bate_coxa' || activeDanceId === 'jet_ski') ? 22 : 16;
      if (!smoothPose) {
        smoothPose = rawPose;
      } else {
        smoothPose = lerpPose(smoothPose, rawPose, 1 - Math.exp(-dt * dampRate));
      }

      const isPairBump = activeDanceId === 'bate_coxa' && phaseIdx === 4 && cast === 'both';
      // Deslocamento real pelo palco (os personagens ANDAM de lado, avançam e recuam conforme a dança!)
      // Personagens firmes na base (sem voar de um lado pro outro no palco!)
      let stageX = 0, stageZ = 0;
      const pk = 1 - Math.exp(-dt * 6.5);
      // Mede velocidade real no chão para gerar passada natural (zero patinação!)
      const prevStageX = window._prevStageX ?? stageX;
      const prevStageZ = window._prevStageZ ?? stageZ;
      const vX = dt > 0.0001 ? (stageX - prevStageX) / dt : 0;
      const vZ = dt > 0.0001 ? (stageZ - prevStageZ) / dt : 0;
      window._prevStageX = stageX;
      window._prevStageZ = stageZ;
      const floorSpeed = Math.min(1.0, Math.hypot(vX, vZ) / 0.65);

      if (cast === 'quintet') {
        char1.group.position.x += ((-0.95 + stageX) - char1.group.position.x) * pk;
        char1.group.position.z += ((-0.45 + stageZ) - char1.group.position.z) * pk;
        char2.group.position.x += (( 0.95 + stageX) - char2.group.position.x) * pk;
        char2.group.position.z += ((-0.45 + stageZ) - char2.group.position.z) * pk;
        char3.group.position.x += ((isPairBump ? -0.42 : -0.48 + stageX) - char3.group.position.x) * pk;
        char3.group.position.z += (( 0.00 + stageZ) - char3.group.position.z) * pk;
        char4.group.position.x += ((isPairBump ?  0.42 :  0.48 + stageX) - char4.group.position.x) * pk;
        char4.group.position.z += (( 0.00 + stageZ) - char4.group.position.z) * pk;
        char5.group.position.x += (( 0.00 + stageX) - char5.group.position.x) * pk;
        char5.group.position.z += (( 0.46 + stageZ) - char5.group.position.z) * pk;
      } else if (cast === 'quartet') {
        char1.group.position.x += ((isPairBump ? -0.68 : -0.78 + stageX) - char1.group.position.x) * pk;
        char1.group.position.z += ((isPairBump ? -0.28 : -0.28 + stageZ) - char1.group.position.z) * pk;
        char2.group.position.x += ((isPairBump ?  0.68 :  0.78 + stageX) - char2.group.position.x) * pk;
        char2.group.position.z += ((isPairBump ? -0.28 : -0.28 + stageZ) - char2.group.position.z) * pk;
        char3.group.position.x += ((isPairBump ? -0.38 : -0.32 + stageX) - char3.group.position.x) * pk;
        char3.group.position.z += ((isPairBump ?  0.10 :  0.34 + stageZ) - char3.group.position.z) * pk;
        char4.group.position.x += ((isPairBump ?  0.38 :  0.32 + stageX) - char4.group.position.x) * pk;
        char4.group.position.z += ((isPairBump ?  0.10 :  0.34 + stageZ) - char4.group.position.z) * pk;
      } else if (cast === 'trio') {
        const tgtX1 = isPairBump ? -0.52 : -0.56 + stageX;
        const tgtZ1 = isPairBump ?  0.00 : -0.22 + stageZ;
        const tgtX2 = isPairBump ?  0.52 :  0.56 + stageX;
        const tgtZ2 = isPairBump ?  0.00 : -0.22 + stageZ;
        const tgtX3 =  0.00 + stageX;
        const tgtZ3 = isPairBump ? -0.42 :  0.34 + stageZ;
        char1.group.position.x += (tgtX1 - char1.group.position.x) * pk;
        char1.group.position.z += (tgtZ1 - char1.group.position.z) * pk;
        char2.group.position.x += (tgtX2 - char2.group.position.x) * pk;
        char2.group.position.z += (tgtZ2 - char2.group.position.z) * pk;
        char3.group.position.x += (tgtX3 - char3.group.position.x) * pk;
        char3.group.position.z += (tgtZ3 - char3.group.position.z) * pk;
      } else if (cast === 'both') {
        const tgtZ1 = isPairBump ? 0.0 :  0.28 + stageZ;
        const tgtZ2 = isPairBump ? 0.0 : -0.42 + stageZ;
        const tgtX1 = isPairBump ? -0.40 : -0.36 + stageX;
        const tgtX2 = isPairBump ?  0.40 :  0.36 + stageX;
        char1.group.position.z += (tgtZ1 - char1.group.position.z) * pk;
        char2.group.position.z += (tgtZ2 - char2.group.position.z) * pk;
        char1.group.position.x += (tgtX1 - char1.group.position.x) * pk;
        char2.group.position.x += (tgtX2 - char2.group.position.x) * pk;
      } else {
        const activeChar = cast === 'c1' ? char1 : cast === 'c2' ? char2 : cast === 'c3' ? char3 : cast === 'c4' ? char4 : char5;
        activeChar.group.position.x += (stageX - activeChar.group.position.x) * pk;
        activeChar.group.position.z += (stageZ - activeChar.group.position.z) * pk;
      }

      // Copia smoothPose para renderPose (corrige bug que zerava hipOffset!)
      const renderPose = createEmptyPose();
      renderPose.hipOffset[0] = smoothPose.hipOffset[0];
      renderPose.hipOffset[1] = smoothPose.hipOffset[1];
      renderPose.hipOffset[2] = smoothPose.hipOffset[2];
      renderPose.airLift = smoothPose.airLift;
      for (const n of BONE_NAMES) {
        renderPose.rot[n][0] = smoothPose.rot[n][0];
        renderPose.rot[n][1] = smoothPose.rot[n][1];
        renderPose.rot[n][2] = smoothPose.rot[n][2];
      }

      // Passada real sincronizada com a velocidade no chão (evita efeito de deslizar parado!)
      const wantsWalkStride = (activeDanceId === 'dame_tu_cosita' || (activeDanceId === 'vogue' && phaseIdx === 0));
      if (!isPairBump && wantsWalkStride && floorSpeed > 0.08 && Math.abs(renderPose.rot.hips[0]) < 0.85) {
        window._walkPhase = (window._walkPhase || 0) + dt * (4.5 + floorSpeed * 5.0);
        const wp = window._walkPhase;
        const sideDir = Math.sign(vX || 1);
        const latRatio = Math.min(1, Math.abs(vX) / (Math.hypot(vX, vZ) + 0.001));
        const fwdRatio = Math.min(1, Math.abs(vZ) / (Math.hypot(vX, vZ) + 0.001));
        const stepL = Math.max(0, Math.sin(wp));
        const stepR = Math.max(0, -Math.sin(wp));
        const swing = Math.sin(wp) * floorSpeed;

        // Eleva e avança a perna da vez + ARTICULAÇÃO REAL DE TORNOZELO (calcanhar -> ponta do pé!)
        renderPose.rot.thigh_L[0] += (-stepL * 0.18 * fwdRatio - swing * 0.12 * fwdRatio) * floorSpeed;
        renderPose.rot.knee_L[0]  +=  (stepL * 0.24) * floorSpeed;
        renderPose.rot.thigh_L[2] +=  (stepL * 0.24 * latRatio * sideDir) * floorSpeed;
        // Tornozelo esquerdo: ponta do pé aponta ao levantar, estabiliza ao pisar!
        const heelToeL = Math.cos(wp) * 0.28 * fwdRatio;
        renderPose.rot.ankle_L[0] += (stepL * 0.36 + heelToeL) * floorSpeed;
        renderPose.rot.ankle_L[2] += (-stepL * 0.18 * latRatio * sideDir) * floorSpeed;

        renderPose.rot.thigh_R[0] += (-stepR * 0.18 * fwdRatio + swing * 0.12 * fwdRatio) * floorSpeed;
        renderPose.rot.knee_R[0]  +=  (stepR * 0.24) * floorSpeed;
        renderPose.rot.thigh_R[2] += (-stepR * 0.24 * latRatio * sideDir) * floorSpeed;
        // Tornozelo direito espelhado: nunca soldado na panturrilha!
        const heelToeR = -Math.cos(wp) * 0.28 * fwdRatio;
        renderPose.rot.ankle_R[0] += (stepR * 0.36 + heelToeR) * floorSpeed;
        renderPose.rot.ankle_R[2] += ( stepR * 0.18 * latRatio * sideDir) * floorSpeed;
      }

      // Quebra global das articulações de extremidade (tornozelos nivelados + punhos expressivos!)
      if (!isPairBump && Math.abs(renderPose.rot.hips[0]) < 0.90) {
        const wPulse = Math.sin(wrapped * TAU);
        const wLag = Math.sin(wrapped * TAU - 0.65);

        // Punhos quebram no ritmo em todas as danças (zero mão de tábua!)
        renderPose.rot.wrist_L[0] += wPulse * 0.22;
        renderPose.rot.wrist_L[2] += wLag * 0.26;
        renderPose.rot.wrist_R[0] -= wPulse * 0.22;
        renderPose.rot.wrist_R[2] -= wLag * 0.26;

        // Tornozelos sempre articulam contra a inclinação de quadril+coxa+joelho para manter sola viva no chão
        const chainLX = renderPose.rot.hips[0] + renderPose.rot.thigh_L[0] + renderPose.rot.knee_L[0];
        const chainRX = renderPose.rot.hips[0] + renderPose.rot.thigh_R[0] + renderPose.rot.knee_R[0];
        renderPose.rot.ankle_L[0] = renderPose.rot.ankle_L[0] * 0.45 + (-chainLX * 0.55);
        renderPose.rot.ankle_R[0] = renderPose.rot.ankle_R[0] * 0.45 + (-chainRX * 0.55);
        renderPose.rot.ankle_L[2] += -renderPose.rot.thigh_L[2] * 0.45;
        renderPose.rot.ankle_R[2] += -renderPose.rot.thigh_R[2] * 0.45;
      }

      // Articulação independente do PESCOÇO + CABEÇA (vira esq/dir, cima/baixo e olha p/ câmera!)
      if (!isPairBump && Math.abs(renderPose.rot.hips[0]) < 0.90) {
        const bodyYaw = renderPose.rot.hips[1] + renderPose.rot.spine[1] + renderPose.rot.chest[1];
        const lookBack = Math.max(-0.85, Math.min(0.85, -bodyYaw * 0.55));
        const neckNod = Math.sin(wrapped * Math.PI * 0.5) * 0.18;
        const neckTilt = Math.sin(wrapped * Math.PI * 0.25) * 0.14;
        const headLead = Math.sin(wrapped * Math.PI * 0.5 + 0.45) * 0.16;

        // Pescoço gira de verdade (esquerda/direita, cima/baixo e inclinação lateral)
        renderPose.rot.neck[0] += neckNod * 0.85;
        renderPose.rot.neck[1] += lookBack * 0.52 + Math.sin(wrapped * Math.PI * 0.35) * 0.22;
        renderPose.rot.neck[2] += neckTilt * 0.65;

        // Cabeça acompanha com leve atraso orgânico para leitura clara da articulação
        renderPose.rot.head[0] += headLead * 0.70;
        renderPose.rot.head[1] += lookBack * 0.48 + Math.sin(wrapped * Math.PI * 0.35 + 0.35) * 0.24;
        renderPose.rot.head[2] -= neckTilt * 0.35;
      }
      if (isPairBump) {
        // Espelha Boneco 2 para virar de frente pro Boneco 1, dar as mãos e bater coxa sincronizado!
        const p2 = createEmptyPose();
        p2.hipOffset[0] = -renderPose.hipOffset[0];
        p2.hipOffset[1] =  renderPose.hipOffset[1];
        p2.hipOffset[2] =  renderPose.hipOffset[2];
        p2.airLift = renderPose.airLift;
        for (const n of BONE_NAMES) {
          const r = smoothPose.rot[n];
          let target = n;
          if (n.endsWith('_L')) target = n.slice(0, -2) + '_R';
          else if (n.endsWith('_R')) target = n.slice(0, -2) + '_L';
          p2.rot[target][0] =  r[0];
          p2.rot[target][1] = -r[1];
          p2.rot[target][2] = -r[2];
        }
        applyPoseToChar(char1, renderPose);
        applyPoseToChar(char2, p2);
        if (char3.group.visible) applyPoseToChar(char3, renderPose);
        if (char4.group.visible) applyPoseToChar(char4, p2);
        if (char5.group.visible) applyPoseToChar(char5, renderPose);
      } else {
        const makeHumanPose = (phaseShift, amp) => {
          const pv = createEmptyPose();
          pv.hipOffset[0] = renderPose.hipOffset[0];
          pv.hipOffset[1] = renderPose.hipOffset[1];
          pv.hipOffset[2] = renderPose.hipOffset[2];
          pv.airLift = renderPose.airLift;
          const human = Math.sin(wrapped * Math.PI + phaseShift) * amp;
          for (const n of BONE_NAMES) {
            const r = renderPose.rot[n];
            pv.rot[n][0] = r[0];
            pv.rot[n][1] = r[1];
            pv.rot[n][2] = r[2];
          }
          pv.rot.head[1]  += human * 1.4;
          pv.rot.head[2]  -= human * 0.9;
          pv.rot.chest[1] -= human * 0.8;
          pv.rot.shoulder_L[2] += human * 0.6;
          pv.rot.shoulder_R[2] -= human * 0.6;
          return pv;
        };
        if (char1.group.visible) applyPoseToChar(char1, renderPose);
        if (char2.group.visible) applyPoseToChar(char2, makeHumanPose(-0.5, 0.045));
        if (char3.group.visible) applyPoseToChar(char3, makeHumanPose( 0.7, 0.04));
        if (char4.group.visible) applyPoseToChar(char4, makeHumanPose( 1.9, 0.045));
        if (char5.group.visible) applyPoseToChar(char5, makeHumanPose( 1.1, 0.05));
      }

      const blk = dance.blocks[phaseIdx];
      if (blk) activePhaseLabel.textContent = blk.label;
      phasePillEls.forEach((el, i) => el.classList.toggle('active', i === phaseIdx));

      const curBeat = Math.floor(wrapped);
      const dotIdx = curBeat % 4;
      dotEls.forEach((d, i) => {
        const active = i === dotIdx;
        d.classList.toggle('active', active);
        d.style.backgroundColor = active ? '#ec4899' : 'rgba(255,255,255,0.16)';
      });
      beatNumber.textContent = `${curBeat + 1}/${dance.beats}`;

      camClock += dt;
      const baseDist = cast === 'both' ? 2.75 : 2.25;
      const beatFrac = wrapped % 1;
      const beatPunch = Math.exp(-beatFrac * 5.2); // pico rápido no exato início de cada batida!
      let targetFov = baseFov;

      let targetY = 0.50;

      if (camMode === 'orbit') {
        orbit.targetTheta += dt * 0.52;
        orbit.targetPhi = 1.40 + Math.sin(camClock * 0.65) * 0.14;
        orbit.targetRadius = baseDist * (0.98 - 0.07 * beatPunch);
        targetY = 0.52;
      } else if (camMode === 'hero') {
        // Contra-plongée dramático: câmera bem baixa olhando PRA CIMA (piso some automaticamente!)
        orbit.targetTheta = Math.sin(camClock * 0.42) * 0.36;
        orbit.targetPhi = 2.04;
        orbit.targetRadius = baseDist * 0.88 - 0.08 * beatPunch;
        targetY = 0.58;
        targetFov = Math.min(72, baseFov + 14);
      } else if (camMode === 'handheld') {
        orbit.targetTheta = 0.16 + Math.sin(camClock * 1.15) * 0.16 + Math.sin(camClock * 2.7) * 0.035;
        orbit.targetPhi = 1.44 + Math.cos(camClock * 1.55) * 0.06 + Math.sin(camClock * 3.1) * 0.02;
        orbit.targetRadius = baseDist * 0.94 - 0.14 * beatPunch;
        targetY = 0.52;
        targetFov = baseFov - 3 * beatPunch;
      } else if (camMode === 'pulse') {
        orbit.targetRadius = baseDist * (1.02 - 0.20 * beatPunch);
        targetY = 0.50;
        targetFov = baseFov - 6 * beatPunch;
      } else if (camMode === 'drone') {
        orbit.targetTheta += dt * 0.36;
        orbit.targetPhi = 0.56 + Math.sin(camClock * 0.48) * 0.10;
        orbit.targetRadius = baseDist * 1.16;
        targetY = 0.36;
      } else if (camMode === 'auto') {
        // Diretor de clipe travado no TORSO REAL (world position do spine/quadril) no hemisfério frontal!
        // Zero cortes de costas/parede/subsolo — sempre enquadra o personagem!
        const shots = [
          { theta:  0.26, phi: 1.18, r: 1.16, yOff: 0.00, fov: 44, roll:  0.03, drift:  0.10, zoom: -0.05, focus: 'pair' }, // 0: aberto alto diagonal
          { theta: -0.18, phi: 1.56, r: 0.96, yOff: 0.02, fov: 46, roll: -0.04, drift:  0.08, zoom: -0.06, focus: 'main' }, // 1: baixo herói esquerdo
          { theta:  0.46, phi: 1.38, r: 0.92, yOff: 0.04, fov: 42, roll:  0.03, drift: -0.08, zoom: -0.05, focus: 'main' }, // 2: médio 3/4 direito
          { theta: -0.48, phi: 1.06, r: 1.12, yOff: 0.00, fov: 46, roll: -0.06, drift:  0.10, zoom: -0.04, focus: 'pair' }, // 3: grua alta holandês
          { theta:  0.14, phi: 1.44, r: 0.80, yOff: 0.12, fov: 39, roll:  0.04, drift: -0.06, zoom: -0.04, focus: 'main' }, // 4: close médio peito/rosto
          { theta: -0.78, phi: 1.40, r: 1.02, yOff: 0.02, fov: 43, roll:  0.00, drift:  0.12, zoom: -0.04, focus: 'main' }, // 5: 3/4 lateral esquerdo (sem parede!)
          { theta:  0.00, phi: 1.62, r: 1.04, yOff: 0.02, fov: 48, roll:  0.00, drift:  0.05, zoom: -0.06, focus: 'pair' }, // 6: chão herói frontal seguro
          { theta:  0.76, phi: 1.38, r: 1.00, yOff: 0.02, fov: 43, roll: -0.03, drift: -0.12, zoom: -0.04, focus: 'alt'  }, // 7: 3/4 lateral direito (outro boneco!)
          { theta:  0.02, phi: 1.36, r: 1.12, yOff: 0.00, fov: 41, roll:  0.00, drift: -0.04, zoom: -0.04, focus: 'pair' }, // 8: frontal épico limpo
          { theta:  0.28, phi: 1.54, r: 0.94, yOff: 0.04, fov: 45, roll:  0.05, drift: -0.08, zoom: -0.05, focus: 'alt'  }, // 9: baixo herói direito
          { theta: -0.62, phi: 1.24, r: 1.06, yOff: 0.02, fov: 44, roll: -0.03, drift:  0.10, zoom: -0.05, focus: 'pair' }, // 10: diagonal ampla frontal
          { theta: -0.22, phi: 1.46, r: 0.84, yOff: 0.10, fov: 40, roll: -0.04, drift:  0.08, zoom: -0.05, focus: 'main' }, // 11: médio fechado dinâmico
        ];
        const cutIdx = Math.floor(wrapped / 2) % shots.length;
        const cutLocal = (wrapped % 2) / 2;
        const s = shots[cutIdx];
        const isNewCut = window._lastAutoCutIdx !== cutIdx;
        window._lastAutoCutIdx = cutIdx;

        // Lê a posição mundial REAL do torso (bone spine / índice 1) para acompanhar agachamentos, dips e pulos!
        const getCharFocus = (ch) => {
          const wp = new THREE.Vector3();
          const bone = ch.bones && (ch.bones[1] || ch.bones[0]);
          if (bone) {
            bone.getWorldPosition(wp);
            return wp;
          }
          return ch.group.position.clone().add(new THREE.Vector3(0, 0.50, 0));
        };

        let targetVec;
        if (cast === 'c1') {
          targetVec = getCharFocus(char1);
        } else if (cast === 'c2') {
          targetVec = getCharFocus(char2);
        } else if (cast === 'c3') {
          targetVec = getCharFocus(char3);
        } else if (cast === 'c4') {
          targetVec = getCharFocus(char4);
        } else if (cast === 'c5') {
          targetVec = getCharFocus(char5);
        } else if (cast === 'quintet') {
          if (s.focus === 'main') targetVec = getCharFocus(char5);
          else if (s.focus === 'alt') targetVec = getCharFocus([char1, char2, char3, char4][cutIdx % 4]);
          else targetVec = allChars.reduce((acc, c) => acc.add(getCharFocus(c)), new THREE.Vector3()).multiplyScalar(1 / 5);
        } else if (cast === 'quartet') {
          if (s.focus === 'main') targetVec = [char3, char4][cutIdx % 2] ? getCharFocus([char3, char4][cutIdx % 2]) : getCharFocus(char3);
          else if (s.focus === 'alt') targetVec = getCharFocus([char1, char2][cutIdx % 2]);
          else targetVec = getCharFocus(char1).add(getCharFocus(char2)).add(getCharFocus(char3)).add(getCharFocus(char4)).multiplyScalar(0.25);
        } else if (cast === 'trio') {
          if (s.focus === 'main') targetVec = getCharFocus(char3);
          else if (s.focus === 'alt') targetVec = (cutIdx % 2 === 0 ? getCharFocus(char1) : getCharFocus(char2));
          else targetVec = getCharFocus(char1).add(getCharFocus(char2)).add(getCharFocus(char3)).multiplyScalar(1 / 3);
        } else if (s.focus === 'main') {
          targetVec = getCharFocus(char1);
        } else if (s.focus === 'alt') {
          targetVec = getCharFocus(char2);
        } else {
          targetVec = getCharFocus(char1).add(getCharFocus(char2)).multiplyScalar(0.5);
        }
        const tx = targetVec.x;
        const tz = targetVec.z;
        const ty = Math.max(0.28, Math.min(0.76, targetVec.y + s.yOff));
        const soloScale = (cast === 'quintet' && s.focus === 'pair') ? 1.38 : (cast === 'quartet' && s.focus === 'pair') ? 1.24 : (cast === 'trio' && s.focus === 'pair') ? 1.12 : (cast === 'both' && s.focus === 'pair') ? 1.0 : 0.86;

        orbit.targetTheta = s.theta + s.drift * cutLocal;
        orbit.targetPhi = s.phi;
        orbit.targetRadius = Math.max(1.18, baseDist * soloScale * (s.r + s.zoom * cutLocal) - 0.05 * beatPunch);
        targetY = ty;
        targetFov = s.fov - 2.0 * beatPunch;
        window._targetCamRoll = s.roll;

        if (isNewCut) {
          orbit.theta = orbit.targetTheta;
          orbit.phi = orbit.targetPhi;
          orbit.radius = orbit.targetRadius;
          orbit.target.x = tx;
          orbit.target.z = tz;
          orbit.target.y = targetY;
          camera.fov = targetFov;
          camera.updateProjectionMatrix();
        } else {
          orbit.target.x += (tx - orbit.target.x) * 0.28;
          orbit.target.z += (tz - orbit.target.z) * 0.28;
        }
      }

      if (camMode !== 'auto') {
        window._targetCamRoll = 0;
        const resetX = cast === 'c1' ? char1.group.position.x : cast === 'c2' ? char2.group.position.x : cast === 'c3' ? char3.group.position.x : cast === 'c4' ? char4.group.position.x : cast === 'c5' ? char5.group.position.x : 0;
        const resetZ = cast === 'c1' ? char1.group.position.z : cast === 'c2' ? char2.group.position.z : cast === 'c3' ? char3.group.position.z : cast === 'c4' ? char4.group.position.z : cast === 'c5' ? char5.group.position.z : 0;
        orbit.target.x += (resetX - orbit.target.x) * 0.12;
        orbit.target.z += (resetZ - orbit.target.z) * 0.12;
      }

      orbit.target.y += (targetY - orbit.target.y) * (camMode === 'auto' ? 0.35 : 0.12);

      updateVaporStage(dt, camClock, beatPunch);

      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * 0.18;
        camera.updateProjectionMatrix();
      }

      updateCamera(false);

      // Inclinação holandesa sutil (Dutch-angle) no modo Clipe Auto!
      window._curCamRoll = (window._curCamRoll || 0) + (((window._targetCamRoll || 0) - (window._curCamRoll || 0)) * 0.22);
      if (Math.abs(window._curCamRoll) > 0.001) {
        camera.rotateZ(window._curCamRoll);
      }

      // Regra da 4ª parede: oculta automaticamente QUALQUER parede, teto ou piso que fique entre a câmera e os personagens!
      const underFloor = camera.position.y < 0.04;
      const wallMargin = 0.14;
      if (wallBottom) wallBottom.visible = wallState.bottom && !underFloor;
      if (wallTop)    wallTop.visible    = wallState.top    && (camera.position.y < wallTop.position.y - wallMargin);
      if (wallLeft)   wallLeft.visible   = wallState.sides  && (camera.position.x > wallLeft.position.x + wallMargin);
      if (wallRight)  wallRight.visible  = wallState.sides  && (camera.position.x < wallRight.position.x - wallMargin);
      if (wallBack)   wallBack.visible   = wallState.back   && (camera.position.z > wallBack.position.z + wallMargin);
      if (wallFront)  wallFront.visible  = wallState.back   && (camera.position.z < wallFront.position.z - wallMargin);
      if (floorGrid) floorGrid.visible = showGrid && !underFloor;
      for (const c of allChars) {
        c.shadow.visible = showShadow && c.group.visible && !underFloor;
      }
      updateGifTexture(dt * 1000);
      renderer.render(scene, camera);
    }
    requestAnimationFrame(animate);
  })();
