/**
 * Beacon Run — Real Photorealistic PBR Textures (Poly Haven CC0) & High-Detail GLB Asset Loader
 *
 * Loads:
 *   - Poly Haven photogrammetry PBR maps (wall, paving, cliff rock) + equirectangular sunset sky + PMREM IBL
 *   - Rigged Ancient Chinese Terracotta Warrior (with native Run / Idle skeletal animations)
 *   - HD Realistic Bengal Tiger pursuers
 *   - Imperial China Gate Tower, Hanging Silk Lantern, Guardian Lion & Twisted Cliffside Pine
 */

import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import * as SkeletonUtils from '../vendor/SkeletonUtils.js';

function loadTex(loader, url, repX = 1, repY = 1, isColor = true, maxAniso = 4) {
  return new Promise((resolve) => {
    loader.load(
      url,
      (tex) => {
        if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repX, repY);
        tex.anisotropy = maxAniso;
        resolve(tex);
      },
      undefined,
      () => resolve(null),
    );
  });
}

function loadGlb(loader, url) {
  return new Promise((resolve) => {
    loader.load(
      url,
      (gltf) => resolve(gltf),
      undefined,
      () => resolve(null),
    );
  });
}

/**
 * Normalizes a GLB scene so its bottom sits cleanly at y = 0, centered on X/Z,
 * scaled to `targetHeight` meters, with shadows enabled on every mesh.
 */
export function fitModelToHeight(sourceScene, targetHeight, rotY = 0, useSkeletonClone = false) {
  const clone = useSkeletonClone ? SkeletonUtils.clone(sourceScene) : sourceScene.clone(true);
  clone.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = size.y > 0.001 ? targetHeight / size.y : 1;
  clone.scale.setScalar(scale);
  clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

  clone.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;
      if (node.geometry) node.geometry.userData.shared = true;
      if (node.material) {
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        mats.forEach((m) => {
          m.userData = { ...(m.userData || {}), shared: true };
          if (m.isMeshStandardMaterial) {
            m.envMapIntensity = 1.15;
          }
        });
      }
    }
  });

  const wrapper = new THREE.Group();
  const rotHolder = new THREE.Group();
  rotHolder.rotation.y = rotY;
  rotHolder.add(clone);
  wrapper.add(rotHolder);
  return { wrapper, inner: clone, size: size.multiplyScalar(scale) };
}

export async function loadRealisticAssetBundle(renderer) {
  const texLoader = new THREE.TextureLoader();
  const gltfLoader = new GLTFLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 4);

  const [
    wallDiff, wallNor, wallRough,
    pavingDiff, pavingNor, pavingRough,
    cliffDiff, cliffNor, cliffRough,
    sunsetSky,
    warriorGltf,
    tigerGltf,
    gateTowerGltf,
    lanternGltf,
    lionGltf,
    pineGltf,
  ] = await Promise.all([
    loadTex(texLoader, './assets/pbr/wall_diff.jpg', 1.4, 1.4, true, maxAniso),
    loadTex(texLoader, './assets/pbr/wall_nor.jpg', 1.4, 1.4, false, maxAniso),
    loadTex(texLoader, './assets/pbr/wall_rough.jpg', 1.4, 1.4, false, maxAniso),

    loadTex(texLoader, './assets/pbr/paving_diff.jpg', 2.0, 2.0, true, maxAniso),
    loadTex(texLoader, './assets/pbr/paving_nor.jpg', 2.0, 2.0, false, maxAniso),
    loadTex(texLoader, './assets/pbr/paving_rough.jpg', 2.0, 2.0, false, maxAniso),

    loadTex(texLoader, './assets/pbr/cliff_diff.jpg', 28, 9, true, maxAniso),
    loadTex(texLoader, './assets/pbr/cliff_nor.jpg', 28, 9, false, maxAniso),
    loadTex(texLoader, './assets/pbr/cliff_rough.jpg', 28, 9, false, maxAniso),

    loadTex(texLoader, './assets/pbr/sunset_sky.jpg', 1, 1, true, 1),

    loadGlb(gltfLoader, './assets/models/terracotta.glb'),
    loadGlb(gltfLoader, './assets/models/tiger.glb'),
    loadGlb(gltfLoader, './assets/models/gate_tower.glb'),
    loadGlb(gltfLoader, './assets/models/lantern.glb'),
    loadGlb(gltfLoader, './assets/models/lion.glb'),
    loadGlb(gltfLoader, './assets/models/pine.glb'),
  ]);

  // Configure photorealistic equirectangular sunset sky + real PMREM IBL environment reflections!
  let envMap = null;
  if (sunsetSky) {
    sunsetSky.mapping = THREE.EquirectangularReflectionMapping;
    sunsetSky.wrapS = THREE.ClampToEdgeWrapping;
    sunsetSky.wrapT = THREE.ClampToEdgeWrapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    envMap = pmrem.fromEquirectangular(sunsetSky).texture;
    pmrem.dispose();
  }

  // Shared high-realism PBR materials reused across all wall segments (super fast 60fps!)
  const materials = {
    wallStone: new THREE.MeshStandardMaterial({
      map: wallDiff,
      normalMap: wallNor,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: wallRough,
      roughness: 0.9,
      metalness: 0.04,
      color: '#cec5b8',
    }),
    roadPaving: new THREE.MeshStandardMaterial({
      map: pavingDiff,
      normalMap: pavingNor,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: pavingRough,
      roughness: 0.86,
      metalness: 0.05,
      color: '#d8cfc2',
    }),
    cliffRock: new THREE.MeshStandardMaterial({
      map: cliffDiff,
      normalMap: cliffNor,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: cliffRough,
      roughness: 0.96,
      metalness: 0.02,
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
    copingStone: new THREE.MeshStandardMaterial({
      map: wallDiff,
      normalMap: wallNor,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.84,
      color: '#b8b0a3',
    }),
  };
  Object.values(materials).forEach((m) => {
    m.userData.shared = true;
  });

  return {
    sunsetSky,
    envMap,
    materials,
    models: {
      warrior: warriorGltf,
      tiger: tigerGltf,
      gateTower: gateTowerGltf,
      lantern: lanternGltf,
      lion: lionGltf,
      pine: pineGltf,
    },
  };
}
