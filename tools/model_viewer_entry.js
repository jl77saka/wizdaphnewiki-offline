import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const BG_COLOR = 0x1a1714;
const PIVOT_SIZE = 2.4; // normalized longest dimension in scene units
const VIEW_DIRS = {
  front: new THREE.Vector3(0, 0.06, 1),
  back: new THREE.Vector3(0, 0.06, -1),
  left: new THREE.Vector3(-1, 0.06, 0),
  right: new THREE.Vector3(1, 0.06, 0),
  top: new THREE.Vector3(0.0001, 1, 0.08),
  iso: new THREE.Vector3(0.62, 0.32, 1),
};

function makeEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return tex;
}

function addLights(scene) {
  const hemi = new THREE.HemisphereLight(0xfff4e6, 0x2a2420, 0.9);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff1dd, 1.85);
  key.position.set(3.2, 5.2, 4.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -2.6;
  key.shadow.camera.right = 2.6;
  key.shadow.camera.top = 2.8;
  key.shadow.camera.bottom = -1.6;
  key.shadow.camera.near = 0.2;
  key.shadow.camera.far = 16;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  scene.add(key.target);
  const fill = new THREE.DirectionalLight(0xbfd4ff, 0.6);
  fill.position.set(-4, 1.5, 2);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 0.85);
  rim.position.set(-1.5, 3.5, -4.5);
  scene.add(rim);
  return { hemi, key, fill, rim };
}

/* Normalize a loaded GLTF scene: center at origin, scale longest side to PIVOT_SIZE.
   Returns { pivot, size, box, stats }. */
function prepareModel(root) {
  root.updateMatrixWorld(true);
  let meshes = 0;
  let triangles = 0;
  const texSet = new Set();
  const mats = new Set();
  root.traverse(o => {
    if (!o.isMesh) return;
    meshes++;
    const g = o.geometry;
    if (g) {
      const count = g.index ? g.index.count : (g.attributes && g.attributes.position ? g.attributes.position.count : 0);
      triangles += Math.floor(count / 3);
    }
    const list = Array.isArray(o.material) ? o.material : [o.material];
    list.forEach(m => {
      if (!m) return;
      mats.add(m);
      if (m.map) texSet.add(m.map);
      if (m.normalMap) texSet.add(m.normalMap);
      if (m.roughnessMap) texSet.add(m.roughnessMap);
      if (m.metalnessMap) texSet.add(m.metalnessMap);
      if (m.emissiveMap) texSet.add(m.emissiveMap);
      if (m.aoMap) texSet.add(m.aoMap);
      if (m.side !== THREE.DoubleSide && (m.transparent || m.alphaTest > 0)) m.side = THREE.DoubleSide;
      if (m.map) m.map.anisotropy = 8;
    });
    o.castShadow = true;
    o.receiveShadow = true;
  });

  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scale = PIVOT_SIZE / maxDim;

  const pivot = new THREE.Group();
  root.position.sub(center);
  pivot.add(root);
  pivot.scale.setScalar(scale);
  pivot.updateMatrixWorld(true);

  const normSize = size.clone().multiplyScalar(scale);
  const normBox = new THREE.Box3().setFromObject(pivot);

  root.traverse(o => {
    if (!o.isMesh) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    list.forEach(m => { if (m && m.map) m.map.anisotropy = 8; });
  });

  return {
    pivot,
    size: normSize,
    box: normBox,
    stats: { meshes, triangles, materials: mats.size, textures: texSet.size },
  };
}

function fitDistance(radius, camera) {
  const vFov = (camera.fov * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(camera.aspect, 0.1));
  const fov = Math.min(vFov, hFov);
  return (radius / Math.sin(fov / 2)) * 1.05;
}

class Viewer {
  constructor(container, opts = {}) {
    this.container = container;
    this.opts = opts;
    this.onProgress = opts.onProgress || null;
    this._raf = null;
    this._disposed = false;
    this._wireframe = false;
    this._gridOn = true;
    this._autoRotate = false;
    this._model = null;
    this._env = null;
    this._modelUrl = null;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'mv-canvas';
    renderer.domElement.setAttribute('tabindex', '0');
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BG_COLOR);
    this._env = makeEnvironment(renderer);
    scene.environment = this._env;
    scene.environmentIntensity = 0.55;
    this.scene = scene;
    this.lights = addLights(scene);

    const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 200);
    camera.position.set(0.8, 0.6, 5);
    this.camera = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.85;
    controls.panSpeed = 0.8;
    controls.autoRotateSpeed = 2.2;
    controls.screenSpacePanning = true;
    controls.target.set(0, 0, 0);
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls = controls;

    this.gridHelper = null;
    this.groundMesh = null;
    this._radius = 1.6;

    this._resize = this._resize.bind(this);
    this._tick = this._tick.bind(this);
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(this._resize);
      this._ro.observe(container);
    } else {
      window.addEventListener('resize', this._resize);
    }
    this._resize();
    this._start();
  }

  _resize() {
    const w = this.container.clientWidth || 640;
    const h = this.container.clientHeight || 480;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _start() {
    if (this._raf) return;
    const loop = () => {
      this._raf = requestAnimationFrame(loop);
      this._tick();
    };
    this._raf = requestAnimationFrame(loop);
  }

  stop() { if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; } }
  start() { this._start(); }

  _tick() {
    if (this._disposed) return;
    if (this.opts.isActive && !this.opts.isActive()) return;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  _clearModel() {
    if (!this._model) return;
    const root = this._model.pivot;
    root.traverse(o => {
      if (!o.isMesh) return;
      if (o.geometry) o.geometry.dispose();
      const list = Array.isArray(o.material) ? o.material : [o.material];
      list.forEach(m => {
        if (!m) return;
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'specularMap', 'bumpMap']) {
          if (m[k] && m[k].dispose) m[k].dispose();
        }
        if (m.dispose) m.dispose();
      });
    });
    this.scene.remove(root);
    this._model = null;
  }

  load(url, meta = {}) {
    this._modelUrl = url;
    this._pendingMeta = meta;
    this._clearModel();
    const loader = new GLTFLoader();
    return new Promise((resolve, reject) => {
      loader.load(
        url,
        gltf => {
          if (this._disposed || this._modelUrl !== url) {
            // stale load
            return;
          }
          let prepared;
          try {
            prepared = prepareModel(gltf.scene || gltf.scenes[0]);
          } catch (e) {
            reject(e);
            return;
          }
          this._model = prepared;
          this.scene.add(prepared.pivot);
          this._setupStage(prepared);
          this.resetView('iso');
          const info = {
            ...prepared.stats,
            ...meta,
            animations: gltf.animations ? gltf.animations.length : 0,
          };
          resolve(info);
        },
        evt => {
          if (this.onProgress) {
            this.onProgress({ loaded: evt.loaded || 0, total: evt.total || 0 });
          }
        },
        err => reject(err || new Error('模型加载失败'))
      );
    });
  }

  _setupStage(prepared) {
    const box = prepared.box;
    const size = prepared.size;
    const bottom = box.min.y;
    const radius = Math.max(size.x, size.y, size.z) * 0.5 * 1.35;
    this._radius = radius;
    const floorY = bottom - 0.004;

    if (this.gridHelper) { this.scene.remove(this.gridHelper); this.gridHelper.geometry.dispose(); this.gridHelper.material.dispose(); }
    const gridSize = Math.max(size.x, size.z, size.y * 0.8, 1.2) * 2.4;
    const grid = new THREE.GridHelper(gridSize, 24, 0xb99a6b, 0x4a4038);
    grid.material.transparent = true;
    grid.material.opacity = 0.38;
    grid.material.depthWrite = false;
    grid.position.y = floorY;
    grid.visible = this._gridOn;
    this.scene.add(grid);
    this.gridHelper = grid;

    if (this.groundMesh) { this.scene.remove(this.groundMesh); this.groundMesh.geometry.dispose(); this.groundMesh.material.dispose(); }
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(gridSize * 1.2, gridSize * 1.2),
      new THREE.ShadowMaterial({ opacity: 0.32 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = floorY;
    ground.receiveShadow = true;
    ground.visible = this._gridOn;
    this.scene.add(ground);
    this.groundMesh = ground;

    // retarget shadow camera to scene bounds
    const key = this.lights.key;
    key.target.position.set(0, 0, 0);
    const s = Math.max(radius, 1.4) * 1.6;
    key.shadow.camera.left = -s;
    key.shadow.camera.right = s;
    key.shadow.camera.top = s;
    key.shadow.camera.bottom = -s;
    key.shadow.camera.updateProjectionMatrix();
  }

  resetView(preset = 'iso') {
    const dir = (VIEW_DIRS[preset] || VIEW_DIRS.iso).clone().normalize();
    const dist = fitDistance(this._radius, this.camera);
    this.camera.position.copy(dir.multiplyScalar(dist));
    this.camera.near = Math.max(dist / 200, 0.01);
    this.camera.far = dist * 40;
    this.camera.updateProjectionMatrix();
    this.controls.target.set(0, 0, 0);
    this.controls.minDistance = Math.max(this._radius * 0.18, 0.05);
    this.controls.maxDistance = dist * 8;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  setView(preset) { this.resetView(preset); }

  setWireframe(on) {
    this._wireframe = !!on;
    if (!this._model) return;
    this._model.pivot.traverse(o => {
      if (!o.isMesh) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      list.forEach(m => { if (m && 'wireframe' in m) m.wireframe = this._wireframe; });
    });
  }
  get wireframe() { return this._wireframe; }

  setGrid(on) {
    this._gridOn = !!on;
    if (this.gridHelper) this.gridHelper.visible = this._gridOn;
    if (this.groundMesh) this.groundMesh.visible = this._gridOn;
  }
  get grid() { return this._gridOn; }

  setAutoRotate(on) {
    this._autoRotate = !!on;
    this.controls.autoRotate = this._autoRotate;
  }
  get autoRotate() { return this._autoRotate; }

  screenshot() {
    return new Promise(resolve => {
      this.renderer.render(this.scene, this.camera);
      this.renderer.domElement.toBlob(blob => resolve(blob), 'image/png');
    });
  }

  dispose() {
    this._disposed = true;
    this.stop();
    this._clearModel();
    if (this._ro) this._ro.disconnect();
    else window.removeEventListener('resize', this._resize);
    if (this.gridHelper) { this.gridHelper.geometry.dispose(); this.gridHelper.material.dispose(); }
    if (this.groundMesh) { this.groundMesh.geometry.dispose(); this.groundMesh.material.dispose(); }
    if (this._env) this._env.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement && this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}

/* Offscreen thumbnail renderer: returns dataURL (image/png) */
async function makeThumbnail(url, size = 360, preset = 'iso') {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG_COLOR);
  const env = makeEnvironment(renderer);
  scene.environment = env;
  scene.environmentIntensity = 0.55;
  addLights(scene);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.01, 200);
  const loader = new GLTFLoader();
  const gltf = await new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
  const prepared = prepareModel(gltf.scene || gltf.scenes[0]);
  scene.add(prepared.pivot);

  // simple floor shadow
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.3 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = prepared.box.min.y - 0.004;
  ground.receiveShadow = true;
  scene.add(ground);

  const radius = Math.max(prepared.size.x, prepared.size.y, prepared.size.z) * 0.5 * 1.36;
  const dir = (VIEW_DIRS[preset] || VIEW_DIRS.iso).clone().normalize();
  const dist = fitDistance(radius, camera) * 0.9;
  camera.position.copy(dir.multiplyScalar(dist));
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
  const dataUrl = canvas.toDataURL('image/png');

  // cleanup
  scene.traverse(o => {
    if (o.isMesh) {
      if (o.geometry) o.geometry.dispose();
      const list = Array.isArray(o.material) ? o.material : [o.material];
      list.forEach(m => { if (m) { for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) if (m[k] && m[k].dispose) m[k].dispose(); if (m.dispose) m.dispose(); } });
    }
  });
  env.dispose();
  renderer.dispose();
  return dataUrl;
}

window.WizModelViewer = {
  Viewer,
  makeThumbnail,
  isSupported() {
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) { return false; }
  },
};
