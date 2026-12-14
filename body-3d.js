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

let renderer;
let scene;
let camera;
let character;
let body;
let headModel;
let shirtUpdater;
let armGroups = [];
let legGroups = [];
let resizeObserver;
let animationFrame = 0;
let lastFrameTime = 0;
let visible = false;
let intersectsViewport = false;
let dragging = false;
let activePointerId = null;
let initializing = false;
let lastPointerX = 0;
let rotationVelocity = 0;
let targetShape = { volume: 1, shoulder: 1, chest: 1, arms: 1, waist: 1, legs: 1, height: 1 };
let currentShape = { ...targetShape };
let animationClock = 0;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function material(color, roughness = .72, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function createTorsoGeometry(extra = 0) {
  const controls = [
    { y: 0, width: .31, depth: .23, shape: "volume" },
    { y: .12, width: .35, depth: .25, shape: "volume" },
    { y: .27, width: .31, depth: .23, shape: "waist" },
    { y: .47, width: .33, depth: .235, shape: "waist" },
    { y: .7, width: .41, depth: .25, shape: "chest" },
    { y: .91, width: .47, depth: .255, shape: "shoulder" },
    { y: 1, width: .37, depth: .21, shape: "shoulder" },
    { y: 1.055, width: .14, depth: .13, shape: "shoulder" }
  ];
  const subdivisions = 5;
  const rows = [];
  const catmull = (p0, p1, p2, p3, t) =>
    .5 * ((2 * p1) + (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  for (let index = 0; index < controls.length - 1; index++) {
    const previous = controls[Math.max(0, index - 1)];
    const start = controls[index];
    const end = controls[index + 1];
    const next = controls[Math.min(controls.length - 1, index + 2)];
    for (let step = 0; step < subdivisions; step++) {
      const t = step / subdivisions;
      const interpolate = key => catmull(previous[key], start[key], end[key], next[key], t);
      rows.push({
        y: start.y + (end.y - start.y) * t,
        width: interpolate("width"),
        depth: interpolate("depth"),
        shape: t < .5 ? start.shape : end.shape
      });
    }
  }
  rows.push(controls[controls.length - 1]);
  const radialSegments = 24;
  const positions = new Float32Array(rows.length * (radialSegments + 1) * 3);
  const indices = [];

  rows.forEach((row, rowIndex) => {
    for (let segment = 0; segment <= radialSegments; segment++) {
      const angle = segment / radialSegments * Math.PI * 2;
      const offset = (rowIndex * (radialSegments + 1) + segment) * 3;
      positions[offset] = Math.cos(angle) * (row.width + extra);
      positions[offset + 1] = row.y;
      positions[offset + 2] = Math.sin(angle) * (row.depth + extra);
    }
  });

  for (let row = 0; row < rows.length - 1; row++) {
    for (let segment = 0; segment < radialSegments; segment++) {
      const a = row * (radialSegments + 1) + segment;
      const b = a + radialSegments + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return {
    geometry,
    update(shape, breathing = 0) {
      rows.forEach((row, rowIndex) => {
        const widthFactor = shape[row.shape] || shape.volume;
        const depthFactor = row.shape === "waist" ? shape.waist
          : row.shape === "shoulder" || row.shape === "chest" ? shape.chest
            : shape.volume;
        for (let segment = 0; segment <= radialSegments; segment++) {
          const angle = segment / radialSegments * Math.PI * 2;
          const offset = (rowIndex * (radialSegments + 1) + segment) * 3;
          const breath = row.shape === "chest" || row.shape === "shoulder" ? breathing : 0;
          positions[offset] = Math.cos(angle) * (row.width * widthFactor + extra);
          positions[offset + 1] = row.y;
          positions[offset + 2] = Math.sin(angle) * (row.depth * depthFactor + extra + breath);
        }
      });
      geometry.attributes.position.needsUpdate = true;
      geometry.computeVertexNormals();
    }
  };
}

function addMesh(parent, geometry, meshMaterial, position, scale) {
  const mesh = new THREE.Mesh(geometry, meshMaterial);
  mesh.position.set(...position);
  if (scale) mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

function makeCharacter() {
  const skin = material("#c99573");
  const skinLight = material("#d8aa89");
  const hair = material("#302820");
  const shirt = material("#547e67");
  const shirtTrim = material("#b5d5c1", .55);
  const pants = material("#283a35");
  const shoes = material("#e4e6df", .64);
  const eyes = material("#30251e", .38);
  const backdrop = material("#456b57", .8);

  scene.add(new THREE.HemisphereLight("#edf5ee", "#34463d", 2.15));
  const keyLight = new THREE.DirectionalLight("#fff5e7", 3.2);
  keyLight.position.set(-3.2, 5, 4);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight("#c9e8d5", 1.45);
  fillLight.position.set(3, 2.5, 3);
  scene.add(fillLight);
  const rimLight = new THREE.DirectionalLight("#fff1dd", 1.2);
  rimLight.position.set(0, 3, -4);
  scene.add(rimLight);

  const floor = new THREE.Mesh(new THREE.CircleGeometry(.82, 48), backdrop);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.03;
  floor.scale.set(1.45, .55, 1);
  scene.add(floor);
  const groundRing = new THREE.Mesh(
    new THREE.TorusGeometry(.78, .008, 5, 56),
    material("#94b6a0", .48, .08)
  );
  groundRing.rotation.x = Math.PI / 2;
  groundRing.position.y = -1.015;
  groundRing.scale.set(1.45, .55, 1);
  scene.add(groundRing);

  character = new THREE.Group();
  character.position.y = -.83;
  scene.add(character);
  body = new THREE.Group();
  character.add(body);

  const pelvis = addMesh(body, new THREE.SphereGeometry(1, 20, 16), pants, [0, .91, 0], [.35, .22, .25]);
  pelvis.name = "pelvis";
  const shirtGeometry = createTorsoGeometry(.012);
  shirtUpdater = shirtGeometry.update;
  addMesh(body, shirtGeometry.geometry, shirt, [0, .98, 0]);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(.115, .018, 6, 20), shirtTrim);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.97, .01);
  body.add(collar);
  addMesh(body, new THREE.CylinderGeometry(.085, .105, .18, 14), skin, [0, 2.02, 0]);

  headModel = new THREE.Group();
  headModel.position.set(0, 2.19, 0);
  body.add(headModel);
  addMesh(headModel, new THREE.SphereGeometry(.18, 24, 20), skinLight, [0, 0, 0], [.82, 1.05, .78]);
  addMesh(headModel, new THREE.SphereGeometry(.145, 18, 14), hair, [0, .115, -.012], [1.01, .68, .9]);
  addMesh(headModel, new THREE.SphereGeometry(.055, 14, 12), hair, [-.122, .018, -.01], [.7, 1.3, .9]);
  addMesh(headModel, new THREE.SphereGeometry(.055, 14, 12), hair, [.122, .018, -.01], [.7, 1.3, .9]);
  for (const side of [-1, 1]) {
    addMesh(headModel, new THREE.SphereGeometry(.035, 12, 10), skin, [side * .147, -.015, 0], [.56, 1.05, .58]);
    addMesh(headModel, new THREE.SphereGeometry(.014, 10, 8), eyes, [side * .058, .012, .134], [1, .72, .42]);
    const brow = addMesh(headModel, new THREE.BoxGeometry(.044, .009, .012), hair, [side * .058, .044, .132]);
    brow.rotation.z = side * -.08;
  }
  addMesh(headModel, new THREE.SphereGeometry(.022, 10, 8), skin, [0, -.024, .142], [.7, .85, .55]);
  addMesh(headModel, new THREE.SphereGeometry(.045, 12, 10), skin, [0, -.073, .12], [.8, .35, .48]);

  const sleeveGeometry = new THREE.CapsuleGeometry(.105, .31, 4, 10);
  const forearmGeometry = new THREE.CapsuleGeometry(.075, .33, 4, 10);
  const handGeometry = new THREE.SphereGeometry(.075, 12, 10);
  armGroups = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * .43, 1.81, 0);
    arm.rotation.z = side * -.1;
    body.add(arm);
    addMesh(arm, sleeveGeometry, shirt, [side * .018, -.22, 0]);
    const sleeveEdge = new THREE.Mesh(new THREE.TorusGeometry(.079, .008, 5, 16), shirtTrim);
    sleeveEdge.rotation.x = Math.PI / 2;
    sleeveEdge.position.set(side * .034, -.38, 0);
    arm.add(sleeveEdge);
    const forearm = addMesh(arm, forearmGeometry, skin, [side * .045, -.57, 0]);
    const hand = addMesh(arm, handGeometry, skinLight, [side * .055, -.82, .005], [.7, 1.18, .8]);
    armGroups.push({ group: arm, forearm, hand, side });
  }

  const thighGeometry = new THREE.CapsuleGeometry(.145, .36, 4, 10);
  const shinGeometry = new THREE.CapsuleGeometry(.105, .4, 4, 10);
  const shoeGeometry = new THREE.BoxGeometry(.2, .105, .33);
  legGroups = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * .17, .82, 0);
    body.add(leg);
    const thigh = addMesh(leg, thighGeometry, pants, [0, -.29, 0]);
    const shin = addMesh(leg, shinGeometry, pants, [0, -.67, .005]);
    addMesh(leg, shoeGeometry, shoes, [0, -.96, .07]);
    legGroups.push({ group: leg, thigh, shin, side });
  }

  const belt = new THREE.Mesh(new THREE.TorusGeometry(.3, .018, 6, 28), material("#b8a27a", .52, .12));
  belt.rotation.x = Math.PI / 2;
  belt.position.set(0, .99, 0);
  belt.scale.set(1, .76, 1);
  body.add(belt);

  const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(.055, 0), shirtTrim);
  emblem.position.set(0, 1.57, .235);
  body.add(emblem);

  currentShape = { ...targetShape };
}

function profileShape(profile = {}) {
  const height = Number(profile.heightCm) || 175;
  const currentWeight = Number(profile.currentWeight) || Number(profile.startingWeight) || 72;
  const bmi = currentWeight / ((height / 100) ** 2);
  const factor = physiqueFactors[profile.physique] || physiqueFactors.average;
  const volume = clamp(1 + (bmi - 22) * .012, .88, 1.2);
  const start = Number(profile.startingWeight);
  const target = Number(profile.targetWeight);
  const direction = Number.isFinite(start) && Number.isFinite(target) && start !== target
    ? clamp((start - currentWeight) / (start - target), -1, 1)
    : 0;
  const progressInfluence = direction * .035;

  return {
    volume: clamp(volume + progressInfluence, .84, 1.24),
    shoulder: factor.shoulder,
    chest: factor.chest,
    arms: factor.arms,
    waist: clamp(factor.waist + (bmi - 22) * .017 - progressInfluence * .9, .8, 1.28),
    legs: factor.legs,
    height: clamp(height / 175, .88, 1.12)
  };
}

function updateProfile(profile) {
  targetShape = profileShape(profile);
}

function resize() {
  if (!renderer || !canvas) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(pixelRatio);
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

function animate(timestamp) {
  animationFrame = 0;
  if (!visible || !renderer) return;
  if (timestamp - lastFrameTime >= 33) {
    const delta = lastFrameTime ? Math.min((timestamp - lastFrameTime) / 1000, .05) : .033;
    lastFrameTime = timestamp;
    animationClock += delta;
    const mix = 1 - Math.exp(-delta * 5);
    for (const key of Object.keys(currentShape)) {
      currentShape[key] += (targetShape[key] - currentShape[key]) * mix;
    }
    const breathing = Math.sin(animationClock * 2.1) * .006;
    shirtUpdater(currentShape, breathing);
    body.scale.y = currentShape.height;
    body.rotation.z = Math.sin(animationClock * .56) * .008;
    body.position.y = Math.sin(animationClock * 1.05) * .006;
    headModel.rotation.z = Math.sin(animationClock * .72) * .008;
    character.rotation.y += rotationVelocity;
    rotationVelocity *= Math.pow(.92, delta * 60);
    if (Math.abs(rotationVelocity) < .00008) rotationVelocity = 0;
    armGroups.forEach(({ group, forearm, side }) => {
      group.rotation.z = side * (-.1 + Math.sin(animationClock * 1.05 + side) * .012);
      forearm.scale.x = currentShape.arms;
    });
    legGroups.forEach(({ thigh, shin }) => {
      thigh.scale.x = currentShape.legs * currentShape.volume;
      shin.scale.x = currentShape.legs * currentShape.volume;
    });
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

async function initialize() {
  if (!canvas || renderer || initializing) return;
  initializing = true;
  try {
    THREE = await import("./vendor/three.module.min.js");
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      powerPreference: "low-power"
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(33, 1, .1, 30);
    camera.position.set(0, .6, 6);
    camera.lookAt(0, .1, 0);
    makeCharacter();
    updateProfile(window.getBodyRpgProfile ? window.getBodyRpgProfile() : {});
    resize();

    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const visibilityObserver = new IntersectionObserver(entries => {
      setIntersecting(entries[0].isIntersecting);
    }, { threshold: .12 });
    visibilityObserver.observe(canvas);
    document.addEventListener("visibilitychange", updateVisibility);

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
  } catch (error) {
    console.error("Не вдалося запустити 3D-персонажа:", error);
    canvas.classList.add("hidden");
    fallback.classList.remove("hidden");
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
