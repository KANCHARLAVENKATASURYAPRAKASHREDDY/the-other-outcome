// Shared AAA architectural and period-prop 3D builders for THE OTHER OUTCOME.
// Designed for zero-placeholder museum craft and Iris Xe / mobile efficiency.

import * as THREE from 'three';
import type { PbrTextureSet } from './textures';

/** Recursively disposes geometries, materials, texture maps (incl. ShaderMaterial uniforms), and lights (frees shadow targets). */
export function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const lights = new Set<THREE.Light>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Light) {
      lights.add(obj);
    }
    const anyObj = obj as {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };
    if (anyObj.geometry) {
      geometries.add(anyObj.geometry);
    }
    if (anyObj.material) {
      const list = Array.isArray(anyObj.material) ? anyObj.material : [anyObj.material];
      for (const m of list) {
        materials.add(m);
        for (const val of Object.values(m)) {
          if (val instanceof THREE.Texture) {
            textures.add(val);
          }
        }
        if (m instanceof THREE.ShaderMaterial && m.uniforms) {
          for (const uniform of Object.values(m.uniforms)) {
            const uv = uniform?.value;
            if (uv instanceof THREE.Texture) {
              textures.add(uv);
            } else if (Array.isArray(uv)) {
              for (const item of uv) {
                if (item instanceof THREE.Texture) {
                  textures.add(item);
                }
              }
            }
          }
        }
      }
    }
  });

  for (const l of lights) {
    if (typeof l.dispose === 'function') {
      l.dispose();
    }
  }
  for (const t of textures) t.dispose();
  for (const m of materials) m.dispose();
  for (const g of geometries) g.dispose();
}

function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Soft grounded ambient-occlusion shadow blob for furniture and Low preset. */
export function createSoftContactShadow(
  width: number,
  depth: number,
  opacity: number,
  shadowTex: THREE.Texture,
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.004;
  return mesh;
}

export interface StudyRoomOptions {
  width?: number;
  depth?: number;
  height?: number;
  parquet: PbrTextureSet;
  walnut: PbrTextureSet;
  plaster: PbrTextureSet;
  rainGlass: THREE.Texture;
  windowWall?: 'right' | 'back';
  windowZ?: number;
  rainDropsEnabled?: boolean;
}

export interface StudyRoomHandle {
  group: THREE.Group;
  windowPosition: THREE.Vector3;
  updateRain: (dt: number, elapsed: number, enabled: boolean) => void;
}

/** 1930s European physics study shell: parquet, wainscoting, molding, beams, leaded rain window. */
export function buildStudyRoom(opts: StudyRoomOptions): StudyRoomHandle {
  const W = opts.width ?? 7.2;
  const D = opts.depth ?? 5.8;
  const H = opts.height ?? 3.45;
  const winZ = opts.windowZ ?? -0.45;
  const group = new THREE.Group();
  group.name = 'study-room';

  const floorMat = new THREE.MeshStandardMaterial({
    map: opts.parquet.map,
    bumpMap: opts.parquet.bumpMap,
    bumpScale: 0.015,
    roughnessMap: opts.parquet.roughnessMap,
    roughness: 0.68,
    metalness: 0.05,
  });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Subtle woven dark study rug centered under the desk area.
  const rugGeo = new THREE.BoxGeometry(3.4, 0.012, 2.5);
  const rugMat = new THREE.MeshStandardMaterial({
    color: '#4e332b',
    roughness: 0.94,
    metalness: 0.0,
  });
  const rug = new THREE.Mesh(rugGeo, rugMat);
  rug.position.set(0, 0.006, -0.35);
  rug.receiveShadow = true;
  group.add(rug);

  const rugTrim = new THREE.Mesh(
    new THREE.BoxGeometry(3.16, 0.014, 2.26),
    new THREE.MeshStandardMaterial({ color: '#6d4c34', roughness: 0.9 }),
  );
  rugTrim.position.set(0, 0.0065, -0.35);
  rugTrim.receiveShadow = true;
  group.add(rugTrim);

  const rugInner = new THREE.Mesh(
    new THREE.BoxGeometry(2.96, 0.015, 2.06),
    new THREE.MeshStandardMaterial({ color: '#3d2822', roughness: 0.95 }),
  );
  rugInner.position.set(0, 0.007, -0.35);
  rugInner.receiveShadow = true;
  group.add(rugInner);

  const plasterMat = new THREE.MeshStandardMaterial({
    map: opts.plaster.map,
    bumpMap: opts.plaster.bumpMap,
    bumpScale: 0.018,
    roughnessMap: opts.plaster.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    map: opts.walnut.map,
    bumpMap: opts.walnut.bumpMap,
    bumpScale: 0.012,
    roughnessMap: opts.walnut.roughnessMap,
    roughness: 0.56,
    metalness: 0.06,
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: '#3a3129',
    roughness: 0.95,
    metalness: 0.0,
  });

  // Ceiling + dark timber beams.
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  group.add(ceiling);

  for (const bz of [-1.85, 0, 1.85]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, 0.2), woodMat);
    beam.position.set(0, H - 0.08, bz);
    group.add(beam);
  }

  // Four walls + wainscoting helper (splits wainscoting & dado rail around window opening).
  const wainscotH = 1.15;
  const winW = 1.88;
  const winH = 2.08;
  const winY = 2.02;
  const winSillBottomY = winY - winH / 2 - 0.075; // 0.905m (under sill bar)
  const winGapHalf = winW / 2 + 0.02;

  const addWall = (
    length: number,
    px: number,
    pz: number,
    rotY: number,
    skipWindow = false,
  ): void => {
    const wallGroup = new THREE.Group();
    wallGroup.position.set(px, 0, pz);
    wallGroup.rotation.y = rotY;

    const plasterWall = new THREE.Mesh(new THREE.PlaneGeometry(length, H), plasterMat);
    plasterWall.position.y = H / 2;
    plasterWall.receiveShadow = true;
    wallGroup.add(plasterWall);

    const addSegmentedBar = (
      barY: number,
      barH: number,
      barDepth: number,
      barZ: number,
      receiveShadow = false,
    ): void => {
      if (!skipWindow) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(length, barH, barDepth), woodMat);
        mesh.position.set(0, barY, barZ);
        mesh.receiveShadow = receiveShadow;
        wallGroup.add(mesh);
        return;
      }
      const leftStart = -length / 2;
      const leftEnd = winZ - winGapHalf;
      const rightStart = winZ + winGapHalf;
      const rightEnd = length / 2;
      if (leftEnd - leftStart > 0.02) {
        const segW = leftEnd - leftStart;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(segW, barH, barDepth), woodMat);
        mesh.position.set(leftStart + segW / 2, barY, barZ);
        mesh.receiveShadow = receiveShadow;
        wallGroup.add(mesh);
      }
      if (rightEnd - rightStart > 0.02) {
        const segW = rightEnd - rightStart;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(segW, barH, barDepth), woodMat);
        mesh.position.set(rightStart + segW / 2, barY, barZ);
        mesh.receiveShadow = receiveShadow;
        wallGroup.add(mesh);
      }
    };

    // Lower paneled wainscoting backing (split around window pane, continuous below sill).
    addSegmentedBar(wainscotH / 2, wainscotH, 0.04, 0.02, true);
    if (skipWindow && winSillBottomY > 0.05) {
      const underSill = new THREE.Mesh(
        new THREE.BoxGeometry(winGapHalf * 2, winSillBottomY, 0.04),
        woodMat,
      );
      underSill.position.set(winZ, winSillBottomY / 2, 0.02);
      underSill.receiveShadow = true;
      wallGroup.add(underSill);
    }

    // Raised panel vertical stiles along wainscoting.
    const panelCount = Math.max(3, Math.round(length / 0.85));
    const step = length / panelCount;
    for (let i = 0; i <= panelCount; i += 1) {
      const x = -length / 2 + i * step;
      if (skipWindow && Math.abs(x - winZ) < winGapHalf + 0.04) continue;
      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.08, wainscotH - 0.16, 0.024), woodMat);
      stile.position.set(x, wainscotH / 2, 0.048);
      wallGroup.add(stile);
    }

    // Dado chair rail (split cleanly around window), baseboard, and crown molding.
    addSegmentedBar(wainscotH + 0.02, 0.07, 0.08, 0.04, false);

    const base = new THREE.Mesh(new THREE.BoxGeometry(length, 0.14, 0.065), woodMat);
    base.position.set(0, 0.07, 0.032);
    wallGroup.add(base);

    const crown = new THREE.Mesh(new THREE.BoxGeometry(length, 0.12, 0.09), woodMat);
    crown.position.set(0, H - 0.06, 0.045);
    wallGroup.add(crown);

    group.add(wallGroup);
  };

  addWall(W, 0, -D / 2, 0, false); // back wall
  addWall(W, 0, D / 2, Math.PI, false); // front wall
  addWall(D, -W / 2, 0, Math.PI / 2, false); // left wall
  addWall(D, W / 2, 0, -Math.PI / 2, true); // right wall (window)

  // Recessed mullioned leaded rain window on the right wall.
  const winGroup = new THREE.Group();
  winGroup.position.set(W / 2 - 0.015, winY, winZ);
  winGroup.rotation.y = -Math.PI / 2;

  const glassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(winW, winH),
    new THREE.MeshBasicMaterial({ map: opts.rainGlass }),
  );
  glassPane.position.z = 0.01;
  winGroup.add(glassPane);

  // Subtle wet glass sheen layer in front.
  const sheen = new THREE.Mesh(
    new THREE.PlaneGeometry(winW, winH),
    new THREE.MeshPhysicalMaterial({
      color: '#a8bfd2',
      transparent: true,
      opacity: 0.14,
      roughness: 0.12,
      metalness: 0.05,
    }),
  );
  sheen.position.z = 0.05;
  winGroup.add(sheen);

  // Animated rain streak lines inside window frame.
  const streakCount = 48;
  const streakPos = new Float32Array(streakCount * 6);
  const streakSpeeds: number[] = [];
  const rng = makeRng(771);
  for (let i = 0; i < streakCount; i += 1) {
    const x = (rng() - 0.5) * (winW - 0.14);
    const y = (rng() - 0.5) * (winH - 0.14);
    const len = 0.09 + rng() * 0.16;
    streakSpeeds.push(1.25 + rng() * 1.15);
    const o = i * 6;
    streakPos[o] = x;
    streakPos[o + 1] = y;
    streakPos[o + 2] = 0.025;
    streakPos[o + 3] = x - len * 0.07;
    streakPos[o + 4] = y - len;
    streakPos[o + 5] = 0.025;
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
  const rainLines = new THREE.LineSegments(
    streakGeo,
    new THREE.LineBasicMaterial({
      color: '#c4d8e8',
      transparent: true,
      opacity: 0.44,
    }),
  );
  rainLines.visible = opts.rainDropsEnabled ?? true;
  winGroup.add(rainLines);

  // Deep walnut window frame & mullions.
  const addBar = (bw: number, bh: number, bd: number, bx: number, by: number, bz: number) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), woodMat);
    bar.position.set(bx, by, bz);
    bar.castShadow = true;
    winGroup.add(bar);
  };
  addBar(winW + 0.22, 0.12, 0.14, 0, winH / 2 + 0.04, 0.07); // header
  addBar(winW + 0.28, 0.09, 0.24, 0, -winH / 2 - 0.03, 0.11); // sill
  addBar(0.11, winH + 0.14, 0.14, -winW / 2 - 0.04, 0, 0.07);
  addBar(0.11, winH + 0.14, 0.14, winW / 2 + 0.04, 0, 0.07);
  // Inner mullions (3×3 leaded grid).
  addBar(0.035, winH, 0.06, -winW / 6, 0, 0.06);
  addBar(0.035, winH, 0.06, winW / 6, 0, 0.06);
  addBar(winW, 0.035, 0.06, 0, winH / 6, 0.06);
  addBar(winW, 0.035, 0.06, 0, -winH / 6, 0.06);

  // Dark linen side drapery panels framing window.
  const drapeMat = new THREE.MeshStandardMaterial({
    color: '#343a36',
    roughness: 0.92,
  });
  for (const dx of [-winW / 2 - 0.24, winW / 2 + 0.24]) {
    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.32, winH + 0.28, 0.1), drapeMat);
    drape.position.set(dx, 0.02, 0.14);
    winGroup.add(drape);
  }

  group.add(winGroup);

  return {
    group,
    windowPosition: new THREE.Vector3(W / 2 - 0.15, winY, winZ),
    updateRain(dt: number, _elapsed: number, enabled: boolean): void {
      rainLines.visible = enabled;
      if (!enabled) return;
      const arr = streakGeo.attributes.position.array as Float32Array;
      const halfH = winH / 2 - 0.06;
      for (let i = 0; i < streakCount; i += 1) {
        const o = i * 6;
        const dy = streakSpeeds[i] * dt;
        const len = arr[o + 1] - arr[o + 4];
        arr[o + 1] -= dy;
        arr[o + 4] -= dy;
        if (arr[o + 1] < -halfH) {
          const resetY = halfH + len * 0.4;
          arr[o + 1] = resetY;
          arr[o + 4] = resetY - len;
        }
      }
      streakGeo.attributes.position.needsUpdate = true;
    },
  };
}

/** Oiled walnut laboratory/study desk with brass ferrules, drawers, and green-slate inlaid blotter. */
export function buildWalnutDesk(
  width: number,
  depth: number,
  height: number,
  walnut: PbrTextureSet,
  brass: PbrTextureSet,
  shadowTex?: THREE.Texture,
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'walnut-desk';

  const woodMat = new THREE.MeshStandardMaterial({
    map: walnut.map,
    bumpMap: walnut.bumpMap,
    bumpScale: 0.012,
    roughnessMap: walnut.roughnessMap,
    roughness: 0.48,
    metalness: 0.06,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    map: brass.map,
    bumpMap: brass.bumpMap,
    bumpScale: 0.004,
    roughnessMap: brass.roughnessMap,
    roughness: 0.34,
    metalness: 0.86,
  });

  const topThick = 0.055;
  const top = new THREE.Mesh(new THREE.BoxGeometry(width, topThick, depth), woodMat);
  top.position.y = height - topThick / 2;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  // Subtle inlaid slate-green leather desk blotter.
  const blotter = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.56, 0.008, depth * 0.66),
    new THREE.MeshStandardMaterial({ color: '#1f3028', roughness: 0.82, metalness: 0.04 }),
  );
  blotter.position.set(0.02, height + 0.002, 0.03);
  blotter.receiveShadow = true;
  g.add(blotter);

  // Side drawer pedestals.
  const apronH = 0.14;
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.16, apronH, depth - 0.14),
    woodMat,
  );
  apron.position.y = height - topThick - apronH / 2;
  apron.castShadow = true;
  g.add(apron);

  const pedW = 0.36;
  const pedH = height - topThick - apronH - 0.12;
  for (const sx of [-1, 1]) {
    const px = sx * (width / 2 - pedW / 2 - 0.07);
    const ped = new THREE.Mesh(new THREE.BoxGeometry(pedW, pedH, depth - 0.16), woodMat);
    ped.position.set(px, 0.12 + pedH / 2, 0);
    ped.castShadow = true;
    ped.receiveShadow = true;
    g.add(ped);

    // Three drawer faces & brass pulls facing player (+Z).
    for (let d = 0; d < 3; d += 1) {
      const dy = 0.22 + d * (pedH / 3.1);
      const face = new THREE.Mesh(
        new THREE.BoxGeometry(pedW - 0.04, pedH / 3.6, 0.02),
        woodMat,
      );
      face.position.set(px, dy, (depth - 0.16) / 2 + 0.01);
      g.add(face);

      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.016, 0.028), brassMat);
      pull.position.set(px, dy, (depth - 0.16) / 2 + 0.03);
      g.add(pull);
    }

    // Four short turned feet with brass ferrules per pedestal.
    for (const fx of [-pedW / 2 + 0.05, pedW / 2 - 0.05]) {
      for (const fz of [-(depth - 0.24) / 2, (depth - 0.24) / 2]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.12, 10), woodMat);
        foot.position.set(px + fx, 0.06, fz);
        g.add(foot);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.035, 10), brassMat);
        cap.position.set(px + fx, 0.018, fz);
        g.add(cap);
      }
    }
  }

  // Center apron brass drawer pull.
  const midPull = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.016, 0.028), brassMat);
  midPull.position.set(0, height - topThick - apronH / 2, (depth - 0.14) / 2 + 0.022);
  g.add(midPull);

  if (shadowTex) {
    g.add(createSoftContactShadow(width + 0.55, depth + 0.55, 0.56, shadowTex));
  }

  return g;
}

/** Multi-shelf walnut bookcase filled with varied cloth-bound academic volumes. */
export function buildBookshelf(
  width: number,
  height: number,
  depth: number,
  walnut: PbrTextureSet,
  seed = 1927,
): THREE.Group {
  const g = new THREE.Group();
  const rng = makeRng(seed);
  const woodMat = new THREE.MeshStandardMaterial({
    map: walnut.map,
    bumpMap: walnut.bumpMap,
    bumpScale: 0.01,
    roughnessMap: walnut.roughnessMap,
    roughness: 0.58,
  });

  // Back panel + side uprights + crown.
  const back = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.028), woodMat);
  back.position.set(0, height / 2, -depth / 2 + 0.014);
  g.add(back);

  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.045, height, depth), woodMat);
    side.position.set(sx * (width / 2 - 0.0225), height / 2, 0);
    side.castShadow = true;
    side.receiveShadow = true;
    g.add(side);
  }

  const crown = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.08, depth + 0.06), woodMat);
  crown.position.set(0, height + 0.03, 0.02);
  g.add(crown);

  const bookColors = ['#5c2d27', '#2b4034', '#313d4f', '#6b5031', '#4a3830', '#77654c', '#3c343d'];
  const goldMat = new THREE.MeshStandardMaterial({ color: '#c4a05c', metalness: 0.72, roughness: 0.38 });
  const shelfCount = 5;
  const shelfSpacing = (height - 0.22) / shelfCount;

  const bookMatrices: THREE.Matrix4[] = [];
  const bookColorValues: THREE.Color[] = [];
  const bandMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let s = 0; s <= shelfCount; s += 1) {
    const sy = 0.14 + s * shelfSpacing;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.06, 0.032, depth - 0.02), woodMat);
    shelf.position.set(0, sy, 0);
    shelf.receiveShadow = true;
    g.add(shelf);

    if (s === shelfCount) continue;

    // Collect cloth-bound books & gilded spine band transforms for instancing.
    let cursorX = -width / 2 + 0.065;
    const limitX = width / 2 - 0.09;
    while (cursorX < limitX) {
      if (rng() < 0.09) {
        cursorX += 0.06 + rng() * 0.08;
        continue;
      }
      const bw = 0.032 + rng() * 0.036;
      const bh = shelfSpacing * (0.64 + rng() * 0.24);
      const bd = depth * (0.64 + rng() * 0.18);
      if (cursorX + bw > limitX) break;

      const colorHex = bookColors[Math.floor(rng() * bookColors.length)];
      const tilt = rng() < 0.08 ? (rng() - 0.5) * 0.14 : 0;

      dummy.position.set(cursorX + bw / 2, sy + 0.016 + bh / 2, -depth / 2 + 0.04 + bd / 2);
      dummy.rotation.set(0, 0, tilt);
      dummy.scale.set(bw, bh, bd);
      dummy.updateMatrix();
      bookMatrices.push(dummy.matrix.clone());
      bookColorValues.push(new THREE.Color(colorHex));

      if (rng() > 0.35) {
        dummy.position.set(cursorX + bw / 2, sy + bh * 0.72, -depth / 2 + 0.04 + bd + 0.001);
        dummy.rotation.set(0, 0, tilt);
        dummy.scale.set(bw + 0.002, 0.012, 0.006);
        dummy.updateMatrix();
        bandMatrices.push(dummy.matrix.clone());
      }

      cursorX += bw + 0.006;
    }
  }

  if (bookMatrices.length > 0) {
    const unitGeo = new THREE.BoxGeometry(1, 1, 1);
    const sharedBookMat = new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.02 });
    const booksInst = new THREE.InstancedMesh(unitGeo, sharedBookMat, bookMatrices.length);
    for (let i = 0; i < bookMatrices.length; i += 1) {
      booksInst.setMatrixAt(i, bookMatrices[i]);
      booksInst.setColorAt(i, bookColorValues[i]);
    }
    booksInst.instanceMatrix.needsUpdate = true;
    if (booksInst.instanceColor) booksInst.instanceColor.needsUpdate = true;
    booksInst.receiveShadow = true;
    g.add(booksInst);
  }

  if (bandMatrices.length > 0) {
    const bandGeo = new THREE.BoxGeometry(1, 1, 1);
    const bandsInst = new THREE.InstancedMesh(bandGeo, goldMat, bandMatrices.length);
    for (let i = 0; i < bandMatrices.length; i += 1) {
      bandsInst.setMatrixAt(i, bandMatrices[i]);
    }
    bandsInst.instanceMatrix.needsUpdate = true;
    g.add(bandsInst);
  } else {
    goldMat.dispose();
  }

  return g;
}

/** Subtle volumetric tungsten shaft shader cone (zero harsh edges). */
export function createVolumetricCone(
  height: number,
  topRadius: number,
  bottomRadius: number,
  colorHex = '#ffd29a',
  opacity = 0.11,
): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(topRadius, bottomRadius, height, 24, 1, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float verticalFade = smoothstep(0.0, 0.78, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
        float edge = pow(abs(dot(vNormal, vViewDir)), 1.65);
        float alpha = uOpacity * verticalFade * edge;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 4;
  return mesh;
}

export interface BankersLampHandle {
  group: THREE.Group;
  bulbLight: THREE.SpotLight;
  bounceLight: THREE.PointLight;
  shadeMat: THREE.MeshPhysicalMaterial;
  bulbMat: THREE.MeshStandardMaterial;
  cone: THREE.Mesh;
  setBrightness: (factor: number, volumetricEnabled?: boolean) => void;
}

/** Iconic 1930s brass banker's lamp with warm fluted amber-emerald glass shade and light cone. */
export function buildBankersLamp(brass: PbrTextureSet): BankersLampHandle {
  const group = new THREE.Group();
  group.name = 'bankers-lamp';

  const brassMat = new THREE.MeshStandardMaterial({
    map: brass.map,
    bumpMap: brass.bumpMap,
    bumpScale: 0.004,
    roughnessMap: brass.roughnessMap,
    roughness: 0.28,
    metalness: 0.88,
  });

  // Stepped weighted brass base.
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.025, 24), brassMat);
  base1.position.y = 0.0125;
  base1.castShadow = true;
  group.add(base1);

  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.082, 0.028, 24), brassMat);
  base2.position.y = 0.036;
  group.add(base2);

  // Curved brass upright stem.
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.045, 0),
    new THREE.Vector3(-0.02, 0.16, -0.02),
    new THREE.Vector3(-0.015, 0.30, -0.015),
    new THREE.Vector3(0, 0.36, 0.01),
  ]);
  const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.011, 10, false), brassMat);
  stem.castShadow = true;
  group.add(stem);

  // Classic arched green-emerald outer glass shade with warm tungsten inner glow.
  const shadeMat = new THREE.MeshPhysicalMaterial({
    color: '#20593d',
    emissive: '#386f49',
    emissiveIntensity: 0.65,
    roughness: 0.18,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const shadeGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.24, 20, 1, true, 0, Math.PI);
  const shade = new THREE.Mesh(shadeGeo, shadeMat);
  shade.rotation.z = Math.PI / 2;
  shade.rotation.x = -Math.PI * 0.08;
  shade.position.set(0, 0.345, 0.03);
  shade.castShadow = true;
  group.add(shade);

  // Brass side arm caps holding shade.
  for (const sx of [-0.125, 0.125]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.016, 12), brassMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(sx, 0.345, 0.03);
    group.add(cap);
  }

  // Warm tungsten bulb inside shade.
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#fff1d4',
    emissive: '#ffcf86',
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), bulbMat);
  bulb.position.set(0, 0.348, 0.018);
  group.add(bulb);

  // Brass pull chain.
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.11, 6), brassMat);
  chain.position.set(0.08, 0.27, 0.03);
  group.add(chain);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), brassMat);
  bead.position.set(0.08, 0.215, 0.03);
  group.add(bead);

  const bulbLight = new THREE.SpotLight('#ffd08a', 5.2, 6.2, Math.PI * 0.34, 0.72, 1.5);
  bulbLight.position.set(0, 0.33, 0.06);
  bulbLight.target.position.set(-0.18, -0.05, 0.14);
  bulbLight.castShadow = true;
  bulbLight.shadow.mapSize.set(1024, 1024);
  bulbLight.shadow.bias = -0.001;
  bulbLight.shadow.camera.near = 0.08;
  bulbLight.shadow.camera.far = 4.5;
  group.add(bulbLight, bulbLight.target);

  const bounceLight = new THREE.PointLight('#ffcf8a', 1.15, 3.6, 2.0);
  bounceLight.position.set(-0.08, 0.24, 0.16);
  group.add(bounceLight);

  const cone = createVolumetricCone(0.62, 0.11, 0.48, '#ffd29a', 0.065);
  cone.position.set(0, 0.14, 0.05);
  cone.scale.set(1, 0.48, 1);
  group.add(cone);

  const setBrightness = (factor: number, volumetricEnabled = true): void => {
    const f = Math.max(0, factor);
    bulbLight.intensity = 5.4 * f;
    bounceLight.intensity = 1.15 * f;
    shadeMat.emissiveIntensity = 0.06 + 0.72 * f;
    bulbMat.emissiveIntensity = 0.08 + 2.4 * f;
    const mat = cone.material as THREE.ShaderMaterial;
    mat.uniforms.uOpacity.value = 0.072 * f;
    cone.visible = volumetricEnabled && f > 0.06;
  };

  return { group, bulbLight, bounceLight, shadeMat, bulbMat, cone, setBrightness };
}

export interface PendulumClockHandle {
  group: THREE.Group;
  update: (elapsed: number, rateMultiplier?: number) => void;
}

/** Wall-mounted Vienna regulator pendulum clock with Roman enamel dial and swinging brass bob. */
export function buildPendulumClock(
  walnut: PbrTextureSet,
  brass: PbrTextureSet,
  dialTex: THREE.Texture,
): PendulumClockHandle {
  const group = new THREE.Group();
  group.name = 'pendulum-clock';

  const woodMat = new THREE.MeshStandardMaterial({
    map: walnut.map,
    bumpMap: walnut.bumpMap,
    bumpScale: 0.01,
    roughnessMap: walnut.roughnessMap,
    roughness: 0.45,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    map: brass.map,
    roughnessMap: brass.roughnessMap,
    roughness: 0.3,
    metalness: 0.88,
  });
  const darkBackMat = new THREE.MeshStandardMaterial({ color: '#1b130e', roughness: 0.85 });

  // Outer walnut case.
  const caseBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.02, 0.16), woodMat);
  caseBody.castShadow = true;
  caseBody.receiveShadow = true;
  group.add(caseBody);

  // Recessed interior dark cavity behind pendulum.
  const cavity = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.50), darkBackMat);
  cavity.position.set(0, -0.18, 0.082);
  group.add(cavity);

  // Top pediment crown.
  const crown = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.21), woodMat);
  crown.position.set(0, 0.53, 0.02);
  group.add(crown);
  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.036, 0.08, 12), brassMat);
  finial.position.set(0, 0.60, 0.02);
  group.add(finial);

  // Enamel Roman dial + brass bezel.
  const dial = new THREE.Mesh(
    new THREE.CircleGeometry(0.165, 32),
    new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.38 }),
  );
  dial.position.set(0, 0.24, 0.086);
  group.add(dial);

  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.014, 10, 32), brassMat);
  bezel.position.set(0, 0.24, 0.088);
  group.add(bezel);

  // Clock hands pivoted at dial center (showing ~10:10 moody evening).
  const handMat = new THREE.MeshStandardMaterial({ color: '#1d1b18', roughness: 0.4, metalness: 0.5 });
  const hourHand = new THREE.Group();
  hourHand.position.set(0, 0.24, 0.094);
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.085, 0.004), handMat);
  hBar.position.y = 0.038;
  hourHand.add(hBar);
  hourHand.rotation.z = 0.88;
  group.add(hourHand);

  const minHand = new THREE.Group();
  minHand.position.set(0, 0.24, 0.098);
  const mBar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.125, 0.004), handMat);
  mBar.position.y = 0.056;
  minHand.add(mBar);
  minHand.rotation.z = -0.98;
  group.add(minHand);

  const secHand = new THREE.Group();
  secHand.position.set(0, 0.24, 0.102);
  const sBar = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.135, 0.003), brassMat);
  sBar.position.y = 0.06;
  secHand.add(sBar);
  group.add(secHand);

  // Swinging brass pendulum.
  const pendPivot = new THREE.Group();
  pendPivot.position.set(0, 0.05, 0.095);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.36, 8), brassMat);
  rod.position.y = -0.18;
  pendPivot.add(rod);
  const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.022, 24), brassMat);
  bob.rotation.x = Math.PI / 2;
  bob.position.y = -0.36;
  pendPivot.add(bob);
  group.add(pendPivot);

  return {
    group,
    update(elapsed: number, rateMultiplier = 1.0): void {
      pendPivot.rotation.z = Math.sin(elapsed * Math.PI * rateMultiplier) * 0.22;
      const tickStep = Math.floor(elapsed * rateMultiplier);
      secHand.rotation.z = -(tickStep % 60) * ((Math.PI * 2) / 60);
      minHand.rotation.z = -0.98 - elapsed * 0.0017;
    },
  };
}

/** Vintage brass-bezel galvanometer instrument on a beveled walnut plinth. */
export function buildBrassGalvanometer(
  walnut: PbrTextureSet,
  brass: PbrTextureSet,
  dialTex: THREE.Texture,
): { group: THREE.Group; setNeedle: (norm: number) => void } {
  const group = new THREE.Group();
  group.name = 'brass-galvanometer';

  const woodMat = new THREE.MeshStandardMaterial({
    map: walnut.map,
    roughnessMap: walnut.roughnessMap,
    roughness: 0.5,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    map: brass.map,
    roughnessMap: brass.roughnessMap,
    roughness: 0.3,
    metalness: 0.88,
  });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.16), woodMat);
  plinth.position.y = 0.02;
  plinth.castShadow = true;
  group.add(plinth);

  // Angled instrument body.
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.15, 0.10), woodMat);
  body.position.set(0, 0.105, -0.01);
  body.rotation.x = -0.18;
  body.castShadow = true;
  group.add(body);

  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, 0.105),
    new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.42 }),
  );
  face.position.set(0, 0.112, 0.044);
  face.rotation.x = -0.18;
  group.add(face);

  // Brass bezel frame around dial.
  const bezelFrame = new THREE.Mesh(new THREE.BoxGeometry(0.176, 0.12, 0.008), brassMat);
  bezelFrame.position.set(0, 0.112, 0.039);
  bezelFrame.rotation.x = -0.18;
  group.add(bezelFrame);

  // Pivoted needle.
  const needlePivot = new THREE.Group();
  needlePivot.position.set(0, 0.072, 0.056);
  needlePivot.rotation.x = -0.18;
  const needle = new THREE.Mesh(
    new THREE.BoxGeometry(0.003, 0.072, 0.003),
    new THREE.MeshStandardMaterial({ color: '#8a3228', roughness: 0.4 }),
  );
  needle.position.y = 0.036;
  needlePivot.add(needle);
  group.add(needlePivot);

  // Two knurled brass binding posts on front lip.
  for (const bx of [-0.068, 0.068]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.028, 12), brassMat);
    post.position.set(bx, 0.052, 0.056);
    group.add(post);
  }

  return {
    group,
    setNeedle(norm: number): void {
      needlePivot.rotation.z = -Math.max(-1, Math.min(1, norm)) * 0.65;
    },
  };
}

/** Stacked parchment papers & linen folder. */
export function buildPaperStack(paperTex: THREE.Texture, count = 6, seed = 42): THREE.Group {
  const g = new THREE.Group();
  const rng = makeRng(seed);
  const mat = new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.88 });
  for (let i = 0; i < count; i += 1) {
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.0028, 0.28), mat);
    sheet.position.set((rng() - 0.5) * 0.014, 0.0014 + i * 0.003, (rng() - 0.5) * 0.014);
    sheet.rotation.y = (rng() - 0.5) * 0.14;
    sheet.castShadow = true;
    sheet.receiveShadow = true;
    g.add(sheet);
  }
  return g;
}

/** Glass inkwell with brass lid and curved cream quill. */
export function buildInkwellAndQuill(brass: PbrTextureSet): THREE.Group {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.032, 0.044, 12),
    new THREE.MeshPhysicalMaterial({ color: '#1b2024', roughness: 0.14, metalness: 0.08 }),
  );
  glass.position.y = 0.022;
  glass.castShadow = true;
  g.add(glass);

  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.02, 0.012, 12),
    new THREE.MeshStandardMaterial({ map: brass.map, metalness: 0.86, roughness: 0.32 }),
  );
  collar.position.y = 0.046;
  g.add(collar);

  // Tapered feather shaft angled neatly from inkwell.
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.002, 0.0045, 0.22, 8),
    new THREE.MeshStandardMaterial({ color: '#ede4d3', roughness: 0.72 }),
  );
  shaft.position.set(0.038, 0.11, -0.02);
  shaft.rotation.z = -0.34;
  shaft.rotation.x = -0.2;
  g.add(shaft);

  const vane = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.10, 0.002),
    new THREE.MeshStandardMaterial({ color: '#e6dcc8', roughness: 0.85 }),
  );
  vane.position.set(0.056, 0.165, -0.032);
  vane.rotation.z = -0.34;
  vane.rotation.x = -0.2;
  g.add(vane);

  return g;
}

/** Walnut-framed leather banker's chair pushed gracefully behind desk. */
export function buildLeatherChair(walnut: PbrTextureSet): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: walnut.map, roughness: 0.5 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#3b241d', roughness: 0.65 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.48), leatherMat);
  seat.position.y = 0.48;
  seat.castShadow = true;
  g.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.52, 0.065), leatherMat);
  back.position.set(0, 0.76, -0.21);
  back.rotation.x = -0.08;
  back.castShadow = true;
  g.add(back);

  for (const sx of [-0.22, 0.22]) {
    for (const sz of [-0.20, 0.20]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.46, 8), woodMat);
      leg.position.set(sx, 0.23, sz);
      leg.castShadow = true;
      g.add(leg);
    }
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 0.40), woodMat);
    arm.position.set(sx * 1.06, 0.68, -0.02);
    g.add(arm);
    const armPost = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.20, 8), woodMat);
    armPost.position.set(sx * 1.06, 0.58, 0.14);
    g.add(armPost);
  }

  return g;
}

export interface DustMotesHandle {
  points: THREE.Points;
  update: (elapsed: number, densityScale: number) => void;
}

/** Floating illuminated dust motes drifting softly through tungsten light pools. */
export function createDustMotes(
  maxCount: number,
  bounds: { min: THREE.Vector3; max: THREE.Vector3 },
  spriteTex: THREE.Texture,
  colorHex = '#ffdca8',
): DustMotesHandle {
  const rng = makeRng(2026);
  const base = new Float32Array(maxCount * 3);
  const pos = new Float32Array(maxCount * 3);
  const phase = new Float32Array(maxCount);

  for (let i = 0; i < maxCount; i += 1) {
    const x = THREE.MathUtils.lerp(bounds.min.x, bounds.max.x, rng());
    const y = THREE.MathUtils.lerp(bounds.min.y, bounds.max.y, rng());
    const z = THREE.MathUtils.lerp(bounds.min.z, bounds.max.z, rng());
    base[i * 3] = x;
    base[i * 3 + 1] = y;
    base[i * 3 + 2] = z;
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    phase[i] = rng() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: spriteTex,
    color: colorHex,
    size: 0.021,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'dust-motes';

  return {
    points,
    update(elapsed: number, densityScale: number): void {
      const activeCount = Math.max(12, Math.floor(maxCount * Math.max(0.15, Math.min(1, densityScale))));
      geo.setDrawRange(0, activeCount);
      const arr = geo.attributes.position.array as Float32Array;
      for (let i = 0; i < activeCount; i += 1) {
        const p = phase[i];
        arr[i * 3] = base[i * 3] + Math.sin(elapsed * 0.24 + p) * 0.08;
        arr[i * 3 + 1] = base[i * 3 + 1] + Math.cos(elapsed * 0.18 + p * 1.3) * 0.06;
        arr[i * 3 + 2] = base[i * 3 + 2] + Math.sin(elapsed * 0.21 + p * 0.7) * 0.07;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
