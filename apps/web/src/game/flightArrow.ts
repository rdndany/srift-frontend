import * as THREE from 'three';

/**
 * The arrow that leaves a bow or a crossbow: a wooden shaft, a steel head and two crossed red vanes,
 * pointing along +z with its middle at the origin. One shape, shared, so the one on the string and the one in the air are the same.
 * `trail` is the faint streak behind a flying one; a nocked arrow has none.
 */
const shaftGeo = new THREE.BoxGeometry(0.035, 0.035, 0.8);
const headGeo = new THREE.ConeGeometry(0.075, 0.22, 4).rotateX(Math.PI / 2).translate(0, 0, 0.5);
const fletchGeo = new THREE.PlaneGeometry(0.2, 0.15).rotateY(Math.PI / 2).translate(0, 0, -0.3);
const trailGeo = new THREE.BoxGeometry(0.03, 0.03, 1).translate(0, 0, -0.5);

const shaftMat = new THREE.MeshBasicMaterial({ color: 0x9a6a36 });
const headMat = new THREE.MeshBasicMaterial({ color: 0xc9d1de });
const fletchMat = new THREE.MeshBasicMaterial({ color: 0xd8483a, side: THREE.DoubleSide });
const trailMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false });

function part(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.shared = true;
  return mesh;
}

export function makeFlightArrow(trail = true): THREE.Group {
  const g = new THREE.Group();
  g.add(part(shaftGeo, shaftMat), part(headGeo, headMat));
  const v1 = part(fletchGeo, fletchMat);
  const v2 = part(fletchGeo, fletchMat);
  v2.rotation.z = Math.PI / 2;
  g.add(v1, v2);
  const streak = part(trailGeo, trailMat);
  streak.position.z = -0.4;
  streak.visible = trail;
  g.add(streak);
  g.userData.trail = streak;
  g.scale.setScalar(0.8);
  return g;
}

/** Lets go of the shared arrow shape. Call once, when the game itself is going away. */
export function disposeFlightArrow(): void {
  shaftGeo.dispose();
  headGeo.dispose();
  fletchGeo.dispose();
  trailGeo.dispose();
  shaftMat.dispose();
  headMat.dispose();
  fletchMat.dispose();
  trailMat.dispose();
}
