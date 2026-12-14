let THREE;
let cloneSkinnedScene;

const canvas = document.getElementById("familySceneCanvas");
const fallback = document.getElementById("familySceneFallback");
const assets = {
  male: "./models/quaternius-superhero-male.glb",
  maleHair: "./models/quaternius-short-parted-hair.glb",
  maleShirt: "./models/family/Male_Short_Sleeve_Sweatshirt.glb",
  malePants: "./models/family/Male_Baggy_Cargo_Pants.glb",
  maleShoes: "./models/family/Male_Running_Shoes.glb",
  female: "./models/family/Superhero_Female.glb",
  femaleHair: "./models/family/Female_Long_Wavy_Hair.glb",
  femaleShirt: "./models/family/Female_Collared_Shirt.glb",
  femalePants: "./models/family/Female_Palazzo_Pants.glb",
  cat: "./models/family/Quaternius_Cat.glb"
};
const physiqueFactors = {
  average: { shoulder: 1, chest: 1, arms: 1, waist: 1, legs: 1 },
  lean: { shoulder: .97, chest: .93, arms: .88, waist: .91, legs: .94 },
  athletic: { shoulder: 1.08, chest: 1.07, arms: 1.08, waist: .94, legs: 1.04 },
  muscular: { shoulder: 1.14, chest: 1.13, arms: 1.17, waist: .98, legs: 1.1 },
  highlyMuscular: { shoulder: 1.2, chest: 1.19, arms: 1.27, waist: 1.02, legs: 1.16 }
};

let renderer;
let scene;
let camera;
let familyRotation;
let maleModel;
let femaleModel;
let heldCatModel;
let maleBaseScaleY = 1;
let femaleArmBones = new Map();
let femaleHoldPose = { inward: .45, forward: .35 };
let catMixers = [];
let humanMixers = [];
let morphMeshes = [];
let resizeObserver;
let intersectionObserver;
let pageObserver;
let animationFrame = 0;
let lastFrameTime = 0;
let animationTime = 0;
let renderedFrames = 0;
let renderLoopActive = false;
let intersecting = false;
let dragging = false;
let activePointerId = null;
let lastPointerX = 0;
let rotationVelocity = 0;
let currentShape = { volume: 1, shoulder: 1, chest: 1, arms: 1, waist: 1, legs: 1, height: 1 };
let targetShape = { ...currentShape };
let loadingStage = "module initialization";
let loadingStatus = "loading";
let loadingError = null;
let loadedAssetUrls = {};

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

function setSkinMaterial(mesh, tone) {
  for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
    if (!material?.isMeshStandardMaterial) continue;
    material.map = null;
    material.normalMap = null;
    material.roughnessMap = null;
    material.color.set(tone);
    material.vertexColors = false;
    material.roughness = .78;
    material.metalness = 0;
    material.needsUpdate = true;
  }
}

function paintTortoiseshell(mesh) {
  const position = mesh.geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const bounds = new THREE.Box3().setFromBufferAttribute(position);
  const size = bounds.getSize(new THREE.Vector3());
  const cellSize = Math.max(size.y / 7.5, size.x / 6.5, .09);
  const palette = ["#171619", "#171619", "#171619", "#171619", "#3c241d", "#7d3b24", "#b85b2a", "#d27a34", "#e49a4b"];
  const hash = (x, y, z) => {
    let value = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647);
    value = Math.imul(value ^ value >>> 13, 1274126177);
    return ((value ^ value >>> 16) >>> 0) / 4294967295;
  };
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    let nearest = Infinity;
    let patchSeed = 0;
    let nearest2 = Infinity;
    let patchSeed2 = 0;
    const cellX = Math.floor(x / cellSize);
    const cellY = Math.floor(y / cellSize);
    const cellZ = Math.floor(z / cellSize);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const cx = cellX + dx;
          const cy = cellY + dy;
          const cz = cellZ + dz;
          const seed = hash(cx, cy, cz);
          const px = (cx + .12 + hash(cx + 7, cy, cz) * .76) * cellSize;
          const py = (cy + .12 + hash(cx, cy + 7, cz) * .76) * cellSize;
          const pz = (cz + .12 + hash(cx, cy, cz + 7) * .76) * cellSize;
          const distance = (x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2;
          if (distance < nearest) {
            nearest2 = nearest;
            patchSeed2 = patchSeed;
            nearest = distance;
            patchSeed = seed;
          } else if (distance < nearest2) {
            nearest2 = distance;
            patchSeed2 = seed;
          }
        }
      }
    }
    const warp = Math.sin(x * 13 + z * 9 + y * 5) * .12 +
      Math.sin(y * 17 - z * 7) * .08;
    const patchMix = Math.sqrt(nearest) / Math.max(cellSize * .72, .001);
    const warmChance = clamp(patchSeed * .58 + patchSeed2 * .42 + warp, 0, 1);
    let patch = warmChance > .62
      ? (patchMix > .72 ? 7 : 6)
      : (warmChance > .46 ? 4 : 2);
    if (patchSeed + patchSeed2 > 1.38) patch = 8;
    const color = new THREE.Color(palette[patch]);
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }
  mesh.geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
}

function setPartMaterial(mesh, material) {
  mesh.material = material;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
}

function loosenGarment(mesh, amount = {}) {
  const position = mesh.geometry.getAttribute("position");
  const scaleX = Number(amount.x) || 1;
  const scaleZ = Number(amount.z) || 1;
  for (let index = 0; index < position.count; index++) {
    position.setX(index, position.getX(index) * scaleX);
    position.setZ(index, position.getZ(index) * scaleZ);
  }
  position.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

function findSkinnedMesh(root, exactName) {
  let found = exactName ? root.getObjectByName(exactName) : null;
  if (!found?.isSkinnedMesh) {
    found = null;
    root.traverse(object => {
      if (!found && object.isSkinnedMesh) found = object;
    });
  }
  if (!found?.isSkinnedMesh) throw new Error(`Skinned mesh "${exactName || "unknown"}" was not found.`);
  found.frustumCulled = false;
  return found;
}

function attachSkinnedPart(armature, bodyMesh, partGltf, material, morph = false, loosen = null) {
  const part = findSkinnedMesh(partGltf.scene);
  const bindMatrix = part.bindMatrix.clone();
  const bodyBones = new Map(bodyMesh.skeleton.bones.map(bone => [bone.name, bone]));
  const bones = part.skeleton.bones.map(bone => {
    const matched = bodyBones.get(bone.name);
    if (!matched) throw new Error(`The body rig is missing garment bone "${bone.name}".`);
    return matched;
  });
  const skeleton = new THREE.Skeleton(
    bones,
    part.skeleton.boneInverses.map(matrix => matrix.clone())
  );
  armature.add(part);
  part.bind(skeleton, bindMatrix);
  setPartMaterial(part, material);
  if (loosen) loosenGarment(part, loosen);
  if (morph) addBodyMorphTargets(part);
  return part;
}

function attachHair(armature, bodyMesh, hairGltf, tint, lengthFactor = 1) {
  const hair = findSkinnedMesh(hairGltf.scene);
  const bindMatrix = hair.bindMatrix.clone();
  const bodyBones = new Map(bodyMesh.skeleton.bones.map(bone => [bone.name, bone]));
  const bones = hair.skeleton.bones.map(bone => {
    const matched = bodyBones.get(bone.name);
    if (!matched) throw new Error(`The body rig is missing hair bone "${bone.name}".`);
    return matched;
  });
  const skeleton = new THREE.Skeleton(
    bones,
    hair.skeleton.boneInverses.map(matrix => matrix.clone())
  );
  armature.add(hair);
  hair.bind(skeleton, bindMatrix);
  if (lengthFactor !== 1) {
    const position = hair.geometry.getAttribute("position");
    const pivot = 1.63;
    for (let index = 0; index < position.count; index++) {
      const y = position.getY(index);
      if (y < pivot) position.setY(index, pivot + (y - pivot) * lengthFactor);
    }
    position.needsUpdate = true;
    hair.geometry.computeVertexNormals();
  }
  hair.frustumCulled = false;
  for (const material of Array.isArray(hair.material) ? hair.material : [hair.material]) {
    if (material?.isMeshStandardMaterial) {
      material.map = null;
      material.color.set(tint);
      material.roughness = .66;
      material.metalness = 0;
      material.needsUpdate = true;
    }
  }
  return hair;
}

function addBodyMorphTargets(mesh) {
  const geometry = mesh.geometry.clone();
  const position = geometry.getAttribute("position");
  const smooth = (value, low, high, fade = .14) =>
    smoothStep(low, low + fade, value) * (1 - smoothStep(high - fade, high, value));
  const targets = {
    volume(point, range) {
      const torso = smooth(point.y, .52, 1.55, .22);
      const legs = smooth(point.y, .05, .9, .18);
      const arms = smooth(point.y, .78, 1.52, .2) * smoothStep(.31, .48, Math.abs(point.x));
      const weight = Math.max(torso, legs * .72, arms * .7);
      return new THREE.Vector3(point.x * range * weight, 0, point.z * range * weight);
    },
    shoulder(point, range) {
      const weight = smooth(point.y, 1.3, 1.66, .16);
      return new THREE.Vector3(point.x * range * weight, 0, point.z * range * .48 * weight);
    },
    chest(point, range) {
      const weight = smooth(point.y, 1.08, 1.48, .18);
      return new THREE.Vector3(point.x * range * .35 * weight, 0, point.z * range * 1.3 * weight);
    },
    arms(point, range) {
      const weight = smooth(point.y, .72, 1.55, .2) * smoothStep(.32, .48, Math.abs(point.x));
      return new THREE.Vector3(Math.sign(point.x) * (Math.abs(point.x) - .42) * range * weight, 0, point.z * range * .85 * weight);
    },
    waist(point, range) {
      const weight = smooth(point.y, .78, 1.22, .18) * (1 - smoothStep(.34, .56, Math.abs(point.x)));
      return new THREE.Vector3(point.x * range * weight, 0, point.z * range * weight);
    },
    legs(point, range) {
      const weight = smooth(point.y, .04, .92, .17) * (1 - smoothStep(.34, .52, Math.abs(point.x)));
      const centerX = Math.sign(point.x || 1) * .14;
      return new THREE.Vector3((point.x - centerX) * range * weight, 0, point.z * range * .8 * weight);
    }
  };
  const ranges = { volume: .22, shoulder: .22, chest: .2, arms: .28, waist: .28, legs: .22 };
  geometry.morphAttributes.position = Object.entries(targets).map(([name, displacement]) => {
    const values = new Float32Array(position.count * 3);
    for (let index = 0; index < position.count; index++) {
      const point = new THREE.Vector3().fromBufferAttribute(position, index);
      const delta = displacement(point, ranges[name]);
      values[index * 3] = delta.x;
      values[index * 3 + 1] = delta.y;
      values[index * 3 + 2] = delta.z;
    }
    const attribute = new THREE.Float32BufferAttribute(values, 3);
    attribute.name = name;
    return attribute;
  });
  geometry.morphTargetsRelative = true;
  mesh.geometry = geometry;
  mesh.updateMorphTargets();
  morphMeshes.push(mesh);
}

function fitModel(model, height) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  if (!Number.isFinite(size.y) || size.y <= 0) throw new Error(`Invalid character bounds: ${size.y}`);
  const scale = height / size.y;
  model.scale.setScalar(scale);
  model.position.set(-bounds.getCenter(new THREE.Vector3()).x * scale, -bounds.min.y * scale, -bounds.getCenter(new THREE.Vector3()).z * scale);
}

function makePlaidMaterial(baseColor, warmColor, fineColor) {
  const material = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: .91, metalness: 0 });
  const base = new THREE.Color(baseColor);
  const warm = new THREE.Color(warmColor);
  const fine = new THREE.Color(fineColor);
  const glsl = color => `vec3(${color.r.toFixed(5)}, ${color.g.toFixed(5)}, ${color.b.toFixed(5)})`;
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFamilyPatternPosition;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFamilyPatternPosition = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vFamilyPatternPosition;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 familyGrid = vFamilyPatternPosition * 7.0;
        float familyX = min(fract(familyGrid.x), 1.0 - fract(familyGrid.x));
        float familyY = min(fract(familyGrid.y), 1.0 - fract(familyGrid.y));
        float familyBroad = max(1.0 - smoothstep(0.10, 0.22, familyX), 1.0 - smoothstep(0.10, 0.22, familyY));
        float familyThread = max(1.0 - smoothstep(0.025, 0.055, familyX), 1.0 - smoothstep(0.025, 0.055, familyY));
        vec3 familyFabric = mix(${glsl(base)}, ${glsl(warm)}, familyBroad * 0.72);
        familyFabric = mix(familyFabric, ${glsl(fine)}, familyThread * 0.72);
        diffuseColor.rgb = familyFabric;`);
  };
  material.customProgramCacheKey = () => `life-rpg-plaid-${baseColor}-${warmColor}-${fineColor}`;
  material.needsUpdate = true;
  return material;
}

function createHuman(gltf, clothing, hairGltf, options) {
  const model = gltf.scene;
  const bodyMesh = findSkinnedMesh(model, options.bodyMesh);
  bodyMesh.skeleton.pose();
  setSkinMaterial(bodyMesh, options.skin);
  const armature = model.getObjectByName("Armature") || model;
  const bodyMorph = options.bodyMorph;
  if (bodyMorph) addBodyMorphTargets(bodyMesh);
  attachHair(armature, bodyMesh, hairGltf, options.hairTint, options.hairLengthFactor);
  for (const item of clothing) {
    attachSkinnedPart(
      armature,
      bodyMesh,
      item.gltf,
      item.material,
      bodyMorph && item.morph !== false,
      item.loosen
    );
  }
  fitModel(model, options.height);
  return { model, bodyMesh };
}

function createCatModel(catGltf, material, targetHeight, catName, useSitAnimation) {
  const model = cloneSkinnedScene(catGltf.scene);
  const mesh = findSkinnedMesh(model, "CatBody");
  mesh.material = material;
  mesh.frustumCulled = false;
  fitModel(model, targetHeight);
  const mixer = new THREE.AnimationMixer(model);
  const clipName = useSitAnimation ? "Sit-loop" : "Loaf-loop";
  const clip = catGltf.animations.find(item => item.name === clipName) ||
    catGltf.animations.find(item => /idle/i.test(item.name));
  if (!clip) throw new Error(`No idle animation found for ${catName}.`);
  mixer.clipAction(clip).setLoop(THREE.LoopRepeat, Infinity).play();
  catMixers.push(mixer);
  return model;
}

function addSoftShadow(x, width, depth) {
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const context = shadowCanvas.getContext("2d");
  const gradient = context.createRadialGradient(64, 64, 8, 64, 64, 62);
  gradient.addColorStop(0, "rgba(36, 24, 19, .28)");
  gradient.addColorStop(1, "rgba(36, 24, 19, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(shadowCanvas),
      transparent: true,
      depthWrite: false
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(x, .008, 0);
  scene.add(shadow);
}

function createStage() {
  scene.add(new THREE.HemisphereLight("#fff4e8", "#625448", 2.15));
  const key = new THREE.DirectionalLight("#fff1df", 3.2);
  key.position.set(-3.2, 5, 4);
  scene.add(key);
  const fill = new THREE.DirectionalLight("#d8e6ff", 1.1);
  fill.position.set(3.2, 2.5, 2.6);
  scene.add(fill);
  const rim = new THREE.DirectionalLight("#f4cba9", 2);
  rim.position.set(0, 3.5, -3.4);
  scene.add(rim);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(1.75, 64),
    new THREE.MeshStandardMaterial({ color: "#b99e86", roughness: .94, metalness: 0 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.012;
  floor.scale.set(1.4, .58, 1);
  scene.add(floor);
  addSoftShadow(-.63, 1.2, .8);
  addSoftShadow(.65, 1.25, .8);
  addSoftShadow(-1.15, .55, .43);
}

function setBodyProfile(profile) {
  targetShape = profileShape(profile);
  if (maleModel) maleModel.scale.y = maleBaseScaleY * targetShape.height;
}

function updateMorphs(delta) {
  for (const key of Object.keys(currentShape)) {
    currentShape[key] += (targetShape[key] - currentShape[key]) * Math.min(1, delta * 4);
  }
  for (const mesh of morphMeshes) {
    const dictionary = mesh.morphTargetDictionary || {};
    for (const name of ["volume", "shoulder", "chest", "arms", "waist", "legs"]) {
      const index = dictionary[name];
      if (index !== undefined) {
        mesh.morphTargetInfluences[index] = clamp((currentShape[name] - 1) * 2.5, -1, 1);
      }
    }
  }
}

function poseFemaleArms() {
  const leftUpper = femaleArmBones.get("upperarm_l");
  const rightUpper = femaleArmBones.get("upperarm_r");
  for (const [bone, sign] of [[leftUpper, -1], [rightUpper, 1]]) {
    if (!bone) continue;
    bone.rotateZ(femaleHoldPose.inward * sign);
    bone.rotateX(femaleHoldPose.forward);
  }
  for (const name of ["lowerarm_l", "lowerarm_r"]) {
    femaleArmBones.get(name)?.rotateX(femaleHoldPose.forward * .7);
  }
}

function resize() {
  if (!renderer || !canvas) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

function isFamilyTabVisible() {
  const page = canvas?.closest(".page");
  return Boolean(page && !page.classList.contains("hidden"));
}

function updateRenderState() {
  const shouldRender = intersecting && isFamilyTabVisible() && document.visibilityState === "visible";
  if (shouldRender) {
    if (!renderLoopActive) {
      lastFrameTime = 0;
      renderLoopActive = true;
    }
    if (!animationFrame) animationFrame = requestAnimationFrame(animate);
  } else if (!shouldRender && animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    renderLoopActive = false;
  } else {
    renderLoopActive = false;
  }
}

function animate(now) {
  animationFrame = 0;
  const delta = lastFrameTime ? Math.min((now - lastFrameTime) / 1000, .05) : 0;
  lastFrameTime = now;
  animationTime += delta;
  renderedFrames++;
  if (dragging) rotationVelocity = 0;
  familyRotation.rotation.y += rotationVelocity;
  rotationVelocity *= Math.pow(.92, delta * 60);
  if (Math.abs(rotationVelocity) < .00004) rotationVelocity = 0;
  updateMorphs(delta);
  for (const mixer of humanMixers) mixer.update(delta);
  for (const mixer of catMixers) mixer.update(delta);
  poseFemaleArms();
  if (maleModel) maleModel.position.y = Math.sin(animationTime * 1.2) * .008;
  if (femaleModel) femaleModel.position.y = Math.sin(animationTime * 1.05 + .8) * .007;
  renderer.render(scene, camera);
  updateRenderState();
}

function attachControls() {
  canvas.addEventListener("pointerdown", event => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragging = true;
    activePointerId = event.pointerId;
    lastPointerX = event.clientX;
    rotationVelocity = 0;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch (error) {
      console.debug("[Family 3D] Pointer capture is unavailable for this pointer.", error);
    }
  });
  canvas.addEventListener("pointermove", event => {
    if (!dragging || event.pointerId !== activePointerId) return;
    const delta = event.clientX - lastPointerX;
    familyRotation.rotation.y += delta * .009;
    rotationVelocity = clamp(delta * .0018, -.045, .045);
    lastPointerX = event.clientX;
  });
  const finishDrag = event => {
    if (activePointerId !== null && event.pointerId !== activePointerId) return;
    dragging = false;
    activePointerId = null;
  };
  canvas.addEventListener("pointerup", finishDrag);
  canvas.addEventListener("pointercancel", finishDrag);
  canvas.addEventListener("lostpointercapture", finishDrag);
  canvas.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      familyRotation.rotation.y += event.key === "ArrowLeft" ? -.15 : .15;
    }
  });
  document.getElementById("resetFamilyScene").addEventListener("click", () => {
    familyRotation.rotation.y = 0;
    rotationVelocity = 0;
  });
}

async function initialize() {
  if (!canvas || renderer) return;
  console.info("[Family 3D] Loading locally packaged family models.", {
    moduleUrl: import.meta.url,
    assets
  });
  try {
    loadingStage = "loading local Three.js modules";
    THREE = await import("./vendor/three.module.min.js");
    const [{ GLTFLoader }, SkeletonUtils] = await Promise.all([
      import("./vendor/jsm/loaders/GLTFLoader.js"),
      import("./vendor/jsm/utils/SkeletonUtils.js")
    ]);
    cloneSkinnedScene = SkeletonUtils.clone;
    loadingStage = "creating WebGL renderer";
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power"
    });
    if (!renderer.capabilities.isWebGL2) throw new Error("WebGL 2 is unavailable in this browser.");
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(33, 1, .1, 40);
    camera.position.set(0, 1.22, 6.35);
    camera.lookAt(0, 1.12, 0);
    familyRotation = new THREE.Group();
    scene.add(familyRotation);
    createStage();

    const loader = new GLTFLoader();
    loadedAssetUrls = Object.fromEntries(Object.entries(assets).map(([name, path]) => [
      name,
      new URL(path, import.meta.url).href
    ]));
    loadingStage = "loading locally bundled GLB models";
    const gltfs = await Promise.all(Object.entries(loadedAssetUrls).map(async ([name, url]) => [
      name,
      await loader.loadAsync(url)
    ]));
    const models = Object.fromEntries(gltfs);

    loadingStage = "constructing the rigged family";
    const maleClothing = [
      {
        gltf: models.maleShirt,
        material: new THREE.MeshStandardMaterial({ color: "#111317", roughness: .92, metalness: 0 }),
        morph: true,
        loosen: { x: 1.12, z: 1.14 }
      },
      { gltf: models.malePants, material: makePlaidMaterial("#10213a", "#243d61", "#9aa9bc"), morph: true, loosen: { x: 1.12, z: 1.1 } },
      {
        gltf: models.maleShoes,
        material: new THREE.MeshStandardMaterial({ color: "#e5e0d8", roughness: .78, metalness: 0, vertexColors: true }),
        morph: false
      }
    ];
    const femaleClothing = [
      { gltf: models.femaleShirt, material: makePlaidMaterial("#42101f", "#792437", "#d79582"), morph: false, loosen: { x: 1.18, z: 1.15 } },
      { gltf: models.femalePants, material: makePlaidMaterial("#42101f", "#792437", "#d79582"), morph: false, loosen: { x: 1.14, z: 1.12 } }
    ];
    const male = createHuman(models.male, maleClothing, models.maleHair, {
      bodyMesh: "SuperHero_Male",
      skin: "#c99272",
      hairTint: "#21130f",
      height: 2.3,
      bodyMorph: true
    });
    maleModel = male.model;
    maleBaseScaleY = maleModel.scale.y;
    maleModel.position.x = -.62;
    familyRotation.add(maleModel);
    const female = createHuman(models.female, femaleClothing, models.femaleHair, {
      bodyMesh: "Superhero_Female",
      skin: "#d0a082",
      hairTint: "#241711",
      hairLengthFactor: 1.7,
      height: 2.3 * (160 / 180),
      bodyMorph: false
    });
    femaleModel = female.model;
    femaleModel.position.x = .62;
    familyRotation.add(femaleModel);
    femaleModel.traverse(object => {
      if (object.isBone && ["upperarm_l", "lowerarm_l", "hand_l", "upperarm_r", "lowerarm_r", "hand_r"].includes(object.name)) {
        femaleArmBones.set(object.name, object);
      }
    });

    const idle = models.male.animations.find(clip => clip.name === "Idle_Loop");
    if (!idle) throw new Error("The shared humanoid idle animation is missing.");
    for (const model of [male.model, female.model]) {
      const mixer = new THREE.AnimationMixer(model);
      mixer.clipAction(idle).setLoop(THREE.LoopRepeat, Infinity).play();
      humanMixers.push(mixer);
    }
    const blackCatMaterial = new THREE.MeshStandardMaterial({
      color: "#25282b",
      roughness: .86,
      metalness: 0,
      vertexColors: true
    });
    const tortieMaterial = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: .88, metalness: 0, vertexColors: true });
    const blackCat = createCatModel(models.cat, blackCatMaterial, .52, "black cat", true);
    blackCat.position.set(-1.2, 0, .08);
    familyRotation.add(blackCat);
    const heldCat = createCatModel(models.cat, tortieMaterial, .72, "tortoiseshell cat", true);
    heldCat.traverse(object => {
      if (object.isSkinnedMesh) paintTortoiseshell(object);
    });
    heldCatModel = heldCat;
    heldCat.position.set(.62, 1.09, .46);
    heldCat.rotation.set(-.08, 0, -.04);
    familyRotation.add(heldCat);
    addSoftShadow(.56, .48, .34);

    const profile = window.familyBodyProfile ? window.familyBodyProfile() : {};
    setBodyProfile(profile);
    resize();
    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(canvas);
    } else {
      window.addEventListener("resize", resize, { passive: true });
    }
    if (typeof IntersectionObserver === "function") {
      intersectionObserver = new IntersectionObserver(entries => {
        intersecting = entries[0].isIntersecting;
        updateRenderState();
      }, { threshold: .08 });
      intersectionObserver.observe(canvas);
    } else {
      intersecting = true;
      window.addEventListener("resize", updateRenderState, { passive: true });
      document.addEventListener("scroll", updateRenderState, { passive: true, capture: true });
    }
    const page = canvas.closest(".page");
    if (page && typeof MutationObserver === "function") {
      pageObserver = new MutationObserver(() => {
        resize();
        updateRenderState();
      });
      pageObserver.observe(page, { attributes: true, attributeFilter: ["class"] });
    }
    document.addEventListener("visibilitychange", updateRenderState);
    attachControls();
    loadingStatus = "ready";
    loadingStage = "ready";
    if (fallback) fallback.classList.add("hidden");
    console.info("[Family 3D] Rigged characters, clothing and animated cats loaded.", {
      assets: loadedAssetUrls,
      renderer: `WebGL ${renderer.capabilities.isWebGL2 ? "2" : "1"}`,
      threeRevision: THREE.REVISION,
      models: [male.bodyMesh.name, female.bodyMesh.name, "CatBody × 2"],
      maleHeightCm: 180,
      femaleHeightCm: 160,
      animation: idle.name,
      sceneAttached: [maleModel.parent === familyRotation, femaleModel.parent === familyRotation]
    });
    updateRenderState();
  } catch (error) {
    loadingStatus = "failed";
    loadingError = error;
    console.error("[Family 3D] Family scene failed to initialize.", {
      stage: loadingStage,
      assets: loadedAssetUrls,
      secureContext: window.isSecureContext,
      webgl2ApiAvailable: typeof WebGL2RenderingContext !== "undefined",
      userAgent: navigator.userAgent,
      error
    });
    if (fallback) {
      fallback.textContent = "Не вдалося завантажити 3D-сцену родини. Деталі помилки записані в консоль браузера.";
      fallback.classList.remove("hidden");
    }
  }
}

window.familyScene = {
  update: setBodyProfile,
  getState() {
    const describeMeshes = root => {
      const meshes = [];
      root?.traverse(object => {
        if (!object.isSkinnedMesh) return;
        const materialList = Array.isArray(object.material) ? object.material : [object.material];
        meshes.push({
          name: object.name,
          bones: object.skeleton.bones.length,
          materials: materialList.map(material => ({
            name: material.name,
            color: material.color?.getHexString(),
            map: Boolean(material.map),
            vertexColors: material.vertexColors
          }))
        });
      });
      return meshes;
    };
    return {
      loadingStatus,
      loadingStage,
      loadingError: loadingError ? String(loadingError.message || loadingError) : null,
      assets: { ...loadedAssetUrls },
      renderer: renderer?.capabilities?.isWebGL2 ? "WebGL 2" : null,
      visible: Boolean(animationFrame),
      animationTime,
      renderedFrames,
      rotation: familyRotation ? familyRotation.rotation.y : 0,
      sceneAttached: Boolean(familyRotation && maleModel?.parent === familyRotation && femaleModel?.parent === familyRotation),
      models: {
        male: maleModel?.name || null,
        female: femaleModel?.name || null,
        heldCat: heldCatModel ? {
          position: heldCatModel.position.toArray(),
          rotation: heldCatModel.rotation.toArray(),
          height: .72
        } : null
      },
      femaleArmBones: Object.fromEntries([...femaleArmBones].map(([name, bone]) => {
        const worldPosition = bone.getWorldPosition(new THREE.Vector3());
        return [name, { rotation: bone.rotation.toArray(), worldPosition: worldPosition.toArray() }];
      })),
      meshes: { male: describeMeshes(maleModel), female: describeMeshes(femaleModel) },
      bodyShape: { current: { ...currentShape }, target: { ...targetShape } }
    };
  },
  reset() {
    if (familyRotation) familyRotation.rotation.y = 0;
    rotationVelocity = 0;
  },
  rotate(radians) {
    if (familyRotation) familyRotation.rotation.y += Number(radians) || 0;
  }
};

initialize();
