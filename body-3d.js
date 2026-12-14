let THREE;

const canvas = document.getElementById("bodyCharacterCanvas");
const fallback = document.getElementById("bodyCharacterFallback");
const physiqueFactors = {
  average: { shoulder: 1, chest: 1, arms: 1, waist: 1, legs: 1 },
  lean: { shoulder: .97, chest: .93, arms: .88, waist: .91, legs: .94 },
  athletic: { shoulder: 1.08, chest: 1.07, arms: 1.08, waist: .94, legs: 1.04 },
  muscular: { shoulder: 1.14, chest: 1.13, arms: 1.17, waist: .98, legs: 1.1 },
  highlyMuscular: { shoulder: 1.2, chest: 1.19, arms: 1.27, waist: 1.02, legs: 1.16 }
};
const morphRanges = {
  volume: .22,
  shoulder: .22,
  chest: .2,
  arms: .28,
  waist: .28,
  legs: .22
};

let renderer;
let scene;
let camera;
let character;
let avatarRoot;
let bodyMesh;
let bones = new Map();
let mixer;
let resizeObserver;
let visibilityObserver;
let pageVisibilityObserver;
let animationFrame = 0;
let lastFrameTime = 0;
let visible = false;
let intersectsViewport = false;
let dragging = false;
let activePointerId = null;
let initializing = false;
let loadingStage = "module initialization";
let loadingStatus = "loading";
let loadingError = null;
let loadedAssetUrls = {};
let lastPointerX = 0;
let rotationVelocity = 0;
let targetShape = { volume: 1, shoulder: 1, chest: 1, arms: 1, waist: 1, legs: 1, height: 1 };
let currentShape = { ...targetShape };
let animationClock = 0;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const smoothStep = (start, end, value) => {
  const t = clamp((value - start) / (end - start), 0, 1);
  return t * t * (3 - 2 * t);
};

function profileShape(profile = {}) {
  const height = Number(profile.heightCm) || 175;
  const currentWeight = Number(profile.currentWeight) || Number(profile.startingWeight) || 72;
  const bmi = currentWeight / ((height / 100) ** 2);
  const physique = physiqueFactors[profile.physique] || physiqueFactors.average;
  const volume = clamp(1 + (bmi - 22) * .012, .88, 1.2);
  const start = Number(profile.startingWeight);
  const target = Number(profile.targetWeight);
  const direction = Number.isFinite(start) && Number.isFinite(target) && start !== target
    ? clamp((start - currentWeight) / (start - target), -1, 1)
    : 0;
  const progressInfluence = direction * .035;

  return {
    volume: clamp(volume + progressInfluence, .84, 1.24),
    shoulder: physique.shoulder,
    chest: physique.chest,
    arms: physique.arms,
    waist: clamp(physique.waist + (bmi - 22) * .017 - progressInfluence * .9, .8, 1.28),
    legs: physique.legs,
    height: clamp(height / 175, .88, 1.12)
  };
}

function updateProfile(profile) {
  targetShape = profileShape(profile);
}

function createMorphTarget(position, name, displacement) {
  const values = new Float32Array(position.count * 3);
  const range = morphRanges[name];
  for (let index = 0; index < position.count; index++) {
    const point = new THREE.Vector3().fromBufferAttribute(position, index);
    const delta = displacement(point, range);
    values[index * 3] = delta.x;
    values[index * 3 + 1] = delta.y;
    values[index * 3 + 2] = delta.z;
  }
  const attribute = new THREE.Float32BufferAttribute(values, 3);
  attribute.name = name;
  return attribute;
}

function addBodyMorphTargets(mesh) {
  const geometry = mesh.geometry.clone();
  const position = geometry.getAttribute("position");
  const torso = (y, low, high, fade = .12) =>
    smoothStep(low, low + fade, y) * (1 - smoothStep(high - fade, high, y));
  const targets = {
    volume(point, range) {
      const torsoWeight = torso(point.y, .52, 1.55, .22);
      const legWeight = torso(point.y, .05, .9, .18);
      const armWeight = torso(point.y, .78, 1.52, .2) * smoothStep(.31, .48, Math.abs(point.x));
      const weight = Math.max(torsoWeight, legWeight * .72, armWeight * .7);
      return new THREE.Vector3(point.x * range * weight, 0, point.z * range * weight);
    },
    shoulder(point, range) {
      const weight = torso(point.y, 1.3, 1.66, .16);
      return new THREE.Vector3(point.x * range * weight, 0, point.z * range * .48 * weight);
    },
    chest(point, range) {
      const weight = torso(point.y, 1.08, 1.48, .18);
      return new THREE.Vector3(point.x * range * .35 * weight, 0, point.z * range * 1.3 * weight);
    },
    arms(point, range) {
      const side = Math.sign(point.x);
      const weight = torso(point.y, .72, 1.55, .2) * smoothStep(.32, .48, Math.abs(point.x));
      return new THREE.Vector3(
        side * (Math.abs(point.x) - .42) * range * weight,
        0,
        point.z * range * .85 * weight
      );
    },
    waist(point, range) {
      const weight = torso(point.y, .78, 1.22, .18) * (1 - smoothStep(.34, .56, Math.abs(point.x)));
      return new THREE.Vector3(point.x * range * weight, 0, point.z * range * weight);
    },
    legs(point, range) {
      const weight = torso(point.y, .04, .92, .17) * (1 - smoothStep(.34, .52, Math.abs(point.x)));
      const centerX = Math.sign(point.x || 1) * .14;
      return new THREE.Vector3(
        (point.x - centerX) * range * weight,
        0,
        point.z * range * .8 * weight
      );
    }
  };

  geometry.morphAttributes.position = Object.entries(targets).map(([name, displacement]) =>
    createMorphTarget(position, name, displacement)
  );
  geometry.morphTargetsRelative = true;
  mesh.geometry = geometry;
  mesh.updateMorphTargets();
}

function makeLightsAndStage() {
  scene.add(new THREE.HemisphereLight("#f4f6ff", "#45564c", 1.7));

  const keyLight = new THREE.DirectionalLight("#fff1df", 3.1);
  keyLight.position.set(-3.2, 4.5, 4);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight("#c6e8ff", 1.65);
  fillLight.position.set(3.2, 2.2, 2.6);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight("#f6d5bd", 2);
  rimLight.position.set(0, 3.2, -3.4);
  scene.add(rimLight);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(1.05, 64),
    new THREE.MeshStandardMaterial({ color: "#486755", roughness: .88, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.015;
  ground.scale.set(1.25, .48, 1);
  scene.add(ground);
}

function buildSoftShadow() {
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const context = shadowCanvas.getContext("2d");
  const gradient = context.createRadialGradient(64, 64, 8, 64, 64, 62);
  gradient.addColorStop(0, "rgba(12, 27, 18, .38)");
  gradient.addColorStop(1, "rgba(12, 27, 18, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.1),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(shadowCanvas),
      transparent: true,
      depthWrite: false
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, -1.005, 0);
  scene.add(shadow);
}

function fitCharacter(model) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  if (!Number.isFinite(size.y) || size.y <= 0) {
    throw new Error(`Character model has invalid bounds: height=${size.y}`);
  }
  const scale = 2.3 / size.y;
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
}

function configureCharacter(gltf, hairGltf) {
  const model = gltf.scene;
  model.traverse(object => {
    if (object.isBone) bones.set(object.name, object);
    if (object.isSkinnedMesh) {
      object.frustumCulled = false;
      object.castShadow = false;
      object.receiveShadow = false;
      object.skeleton.pose();
      if (object.name === "SuperHero_Male") bodyMesh = object;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material?.isMeshStandardMaterial) {
          material.roughness = clamp(material.roughness || .6, .32, .88);
          material.metalness = 0;
          if (material.normalMap) material.normalScale.set(.72, .72);
          material.needsUpdate = true;
        }
      }
    }
  });
  if (!bodyMesh) throw new Error("У моделі не знайдено скінований меш персонажа.");

  const hairMesh = hairGltf.scene.getObjectByName("Hair_SimpleParted");
  if (!hairMesh?.isSkinnedMesh) throw new Error("У моделі не знайдено скінований меш волосся.");
  const armature = model.getObjectByName("Armature") || model;
  const hairBindMatrix = hairMesh.bindMatrix.clone();
  armature.add(hairMesh);
  hairMesh.bind(bodyMesh.skeleton, hairBindMatrix);
  hairMesh.frustumCulled = false;
  for (const material of Array.isArray(hairMesh.material) ? hairMesh.material : [hairMesh.material]) {
    if (material?.isMeshStandardMaterial) {
      material.roughness = .62;
      material.metalness = 0;
      if (material.normalMap) material.normalScale.set(.72, .72);
      material.needsUpdate = true;
    }
  }

  addBodyMorphTargets(bodyMesh);

  avatarRoot = new THREE.Group();
  fitCharacter(model);
  avatarRoot.add(model);
  character.add(avatarRoot);

  mixer = new THREE.AnimationMixer(model);
  const idle = gltf.animations.find(clip => clip.name === "Idle_Loop");
  if (!idle) throw new Error("У моделі не знайдено цикл анімації спокою.");
  mixer.clipAction(idle).setLoop(THREE.LoopRepeat, Infinity).play();
}

function resize() {
  if (!renderer || !canvas) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function updateVisibility() {
  visible = intersectsViewport && document.visibilityState === "visible";
  if (visible && !animationFrame) {
    lastFrameTime = 0;
    animationFrame = requestAnimationFrame(animate);
  } else if (!visible && animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }
}

function setIntersecting(nextVisible) {
  intersectsViewport = nextVisible;
  updateVisibility();
}

function updateViewportVisibility() {
  const bounds = canvas.getBoundingClientRect();
  setIntersecting(
    bounds.width > 0 &&
    bounds.height > 0 &&
    bounds.bottom > 0 &&
    bounds.top < window.innerHeight &&
    bounds.right > 0 &&
    bounds.left < window.innerWidth
  );
}

function applyIdlePose() {
  bodyMesh.morphTargetInfluences.forEach((value, index) => {
    const name = bodyMesh.geometry.morphAttributes.position[index].name;
    const range = morphRanges[name];
    const profileValue = (currentShape[name] - 1) / range;
    const breathing = name === "chest" ? Math.sin(animationClock * 2.05) * .025 : 0;
    bodyMesh.morphTargetInfluences[index] = profileValue + breathing;
  });
  avatarRoot.scale.y = currentShape.height;
  character.position.y = -1 + Math.sin(animationClock * 1.02) * .006;
}

function animate(timestamp) {
  animationFrame = 0;
  if (!visible || !renderer) return;
  if (timestamp - lastFrameTime >= 33) {
    const delta = lastFrameTime ? Math.min((timestamp - lastFrameTime) / 1000, .05) : .033;
    lastFrameTime = timestamp;
    animationClock += delta;
    mixer?.update(delta);
    const mix = 1 - Math.exp(-delta * 4.5);
    for (const key of Object.keys(currentShape)) {
      currentShape[key] += (targetShape[key] - currentShape[key]) * mix;
    }
    applyIdlePose();
    character.rotation.y += rotationVelocity;
    rotationVelocity *= Math.pow(.92, delta * 60);
    if (Math.abs(rotationVelocity) < .00008) rotationVelocity = 0;
    renderer.render(scene, camera);
  }
  animationFrame = requestAnimationFrame(animate);
}

function setRotationFromPointer(event) {
  const delta = event.clientX - lastPointerX;
  lastPointerX = event.clientX;
  if (Math.abs(delta) > 0) {
    const rotation = delta * .009;
    character.rotation.y += rotation;
    rotationVelocity = clamp(rotation * .08, -.06, .06);
  }
}

function attachControls() {
  canvas.addEventListener("pointerdown", event => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragging = true;
    activePointerId = event.pointerId;
    lastPointerX = event.clientX;
    rotationVelocity = 0;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    if (dragging && event.pointerId === activePointerId) setRotationFromPointer(event);
  });
  const finishDrag = event => {
    if (event.pointerId !== activePointerId) return;
    dragging = false;
    activePointerId = null;
  };
  canvas.addEventListener("pointerup", finishDrag);
  canvas.addEventListener("pointercancel", finishDrag);
  canvas.addEventListener("lostpointercapture", finishDrag);
  canvas.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      character.rotation.y += event.key === "ArrowLeft" ? -.15 : .15;
    }
  });
  document.getElementById("resetBodyRotation").addEventListener("click", () => {
    character.rotation.y = 0;
    rotationVelocity = 0;
  });
}

async function initialize() {
  if (!canvas || renderer || initializing) return;
  initializing = true;
  console.info("[BODY RPG 3D] Initialization started.", {
    moduleUrl: import.meta.url,
    userAgent: navigator.userAgent
  });
  try {
    loadingStage = "loading local Three.js modules";
    THREE = await import("./vendor/three.module.min.js");
    const { GLTFLoader } = await import("./vendor/jsm/loaders/GLTFLoader.js");

    loadingStage = "creating WebGL renderer";
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power"
    });
    if (!renderer.capabilities.isWebGL2) {
      throw new Error("Three.js requires WebGL 2, which is not available in this browser.");
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(31, 1, .1, 30);
    camera.position.set(0, .2, 5.15);
    camera.lookAt(0, .12, 0);
    character = new THREE.Group();
    scene.add(character);
    makeLightsAndStage();
    buildSoftShadow();
    const loader = new GLTFLoader();
    loadedAssetUrls = {
      character: new URL("./models/quaternius-superhero-male.glb", import.meta.url).href,
      hair: new URL("./models/quaternius-short-parted-hair.glb", import.meta.url).href
    };
    loadingStage = "loading character and hair GLB assets";
    const [gltf, hairGltf] = await Promise.all([
      loader.loadAsync(loadedAssetUrls.character),
      loader.loadAsync(loadedAssetUrls.hair)
    ]);
    loadingStage = "validating and instantiating the skinned character";
    configureCharacter(gltf, hairGltf);
    if (avatarRoot.parent !== character || bodyMesh.parent === null || !bodyMesh.visible) {
      throw new Error("Loaded character mesh was not attached to the visible scene.");
    }
    updateProfile(window.getBodyRpgProfile ? window.getBodyRpgProfile() : {});
    currentShape = { ...targetShape };
    resize();

    loadingStage = "registering resize and visibility handlers";
    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvas);
    } else {
      window.addEventListener("resize", resize, { passive: true });
    }

    if (typeof IntersectionObserver === "function") {
      visibilityObserver = new IntersectionObserver(entries => {
        setIntersecting(entries[0].isIntersecting);
      }, { threshold: .12 });
      visibilityObserver.observe(canvas);
    } else {
      window.addEventListener("resize", updateViewportVisibility, { passive: true });
      document.addEventListener("scroll", updateViewportVisibility, { passive: true, capture: true });
      const page = canvas.closest(".page");
      if (page && typeof MutationObserver === "function") {
        pageVisibilityObserver = new MutationObserver(updateViewportVisibility);
        pageVisibilityObserver.observe(page, { attributes: true, attributeFilter: ["class"] });
      }
      updateViewportVisibility();
    }
    document.addEventListener("visibilitychange", updateVisibility);
    attachControls();
    loadingStatus = "ready";
    loadingStage = "ready";
    console.info("[BODY RPG 3D] Character loaded and added to the scene.", {
      assets: loadedAssetUrls,
      renderer: `WebGL ${renderer.capabilities.isWebGL2 ? "2" : "1"}`,
      threeRevision: THREE.REVISION,
      mesh: bodyMesh.name,
      skeletonBones: bones.size,
      animation: gltf.animations.map(clip => clip.name),
      sceneAttached: avatarRoot.parent === character
    });
  } catch (error) {
    loadingStatus = "failed";
    loadingError = error;
    console.error("[BODY RPG 3D] Character initialization failed.", {
      stage: loadingStage,
      assets: loadedAssetUrls,
      secureContext: window.isSecureContext,
      webgl2ApiAvailable: typeof WebGL2RenderingContext !== "undefined",
      userAgent: navigator.userAgent,
      error
    });
    canvas.classList.add("hidden");
    if (fallback) {
      fallback.textContent = "Не вдалося завантажити 3D-персонажа. Деталі помилки записані в консоль браузера.";
      fallback.classList.remove("hidden");
    }
  } finally {
    initializing = false;
  }
}

window.bodyCharacterScene = {
  initialize,
  update: updateProfile,
  getState() {
    return {
      rotation: character ? character.rotation.y : 0,
      animationTime: animationClock,
      rendering: visible,
      model: bodyMesh ? bodyMesh.name : null,
      skeletonBones: bones.size,
      loadingStatus,
      loadingStage,
      loadingError: loadingError ? String(loadingError.message || loadingError) : null,
      assets: { ...loadedAssetUrls },
      attachedToScene: Boolean(avatarRoot && character && avatarRoot.parent === character),
      morph: {
        current: { ...currentShape },
        target: { ...targetShape }
      }
    };
  },
  reset() {
    if (character) character.rotation.y = 0;
    rotationVelocity = 0;
  }
};

initialize();
