import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const MODEL_URL = '/vendor/3d/talkinghead/avatars/avaturn.glb';
const WALK_FBX_URL = '/vendor/3d/talkinghead/animations/walking.fbx';
const DANCE_FBX_URL = '/vendor/3d/talkinghead/animations/dance.fbx';

const VALID_ACTIVITIES = new Set([
    'idle',
    'listening',
    'speaking',
    'walking',
    'meditating',
    'flying',
    'sleeping',
    'makeup',
    'eating',
    'dancing'
]);

const AUTONOMOUS_SEQUENCE = [
    { activity: 'walking', minSec: 6.5, maxSec: 9.5 },
    { activity: 'idle', minSec: 3.5, maxSec: 5.5 },
    { activity: 'meditating', minSec: 7.5, maxSec: 11.0 },
    { activity: 'makeup', minSec: 6.0, maxSec: 8.5 },
    { activity: 'walking', minSec: 5.5, maxSec: 8.5 },
    { activity: 'flying', minSec: 7.0, maxSec: 10.0 },
    { activity: 'eating', minSec: 7.0, maxSec: 9.5 },
    { activity: 'dancing', minSec: 6.5, maxSec: 9.0 },
    { activity: 'sleeping', minSec: 7.5, maxSec: 10.5 }
];

function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function expDamp(current, target, lambda, dt) {
    return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

function createBenarasiSilkTextures() {
    const size = 1024;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const ctx = colorCanvas.getContext('2d');

    // Deep rich Benarasi crimson-ruby silk base
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#6e0714');
    grad.addColorStop(0.5, '#990f22');
    grad.addColorStop(1, '#630611');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Fine handloom silk micro-slub threads
    for (let y = 0; y < size; y += 3) {
        ctx.fillStyle = (y % 6 === 0) ? 'rgba(255, 196, 130, 0.035)' : 'rgba(20, 0, 4, 0.07)';
        ctx.fillRect(0, y, size, 1);
    }
    for (let x = 0; x < size; x += 6) {
        ctx.fillStyle = 'rgba(255, 220, 160, 0.02)';
        ctx.fillRect(x, 0, 1, size);
    }

    // Intricate antique gold zari butti motifs woven across silk
    ctx.fillStyle = 'rgba(236, 186, 82, 0.45)';
    for (let y = 48; y < size - 150; y += 84) {
        for (let x = 36; x < size; x += 84) {
            const ox = x + ((Math.round(y / 84)) % 2) * 42;
            ctx.beginPath();
            ctx.moveTo(ox, y - 9);
            ctx.lineTo(ox + 6, y);
            ctx.lineTo(ox, y + 9);
            ctx.lineTo(ox - 6, y);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = 'rgba(130, 14, 28, 0.7)';
            ctx.beginPath();
            ctx.arc(ox, y, 2.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(236, 186, 82, 0.45)';
        }
    }

    // Ornate Benarasi Gold Zari Border along bottom edge (UV v = 0..0.13)
    const borderH = 128;
    const zGrad = ctx.createLinearGradient(0, size - borderH, 0, size);
    zGrad.addColorStop(0, '#8e5712');
    zGrad.addColorStop(0.16, '#eec664');
    zGrad.addColorStop(0.45, '#c98a22');
    zGrad.addColorStop(0.82, '#f6d884');
    zGrad.addColorStop(1, '#945b14');
    ctx.fillStyle = zGrad;
    ctx.fillRect(0, size - borderH, size, borderH);

    // Temple & lotus filigree inside gold zari border
    ctx.strokeStyle = '#620712';
    ctx.lineWidth = 3;
    for (let x = 0; x < size; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x + 20, size - borderH + 18);
        ctx.lineTo(x + 36, size - borderH * 0.52);
        ctx.lineTo(x + 20, size - 18);
        ctx.lineTo(x + 4, size - borderH * 0.52);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = '#7c0a18';
        ctx.beginPath();
        ctx.arc(x + 20, size - borderH * 0.52, 4.5, 0, Math.PI * 2);
        ctx.fill();
    }

    // Secondary choli damask (pure crimson silk with gold piping edge)
    const choliCanvas = document.createElement('canvas');
    choliCanvas.width = 512;
    choliCanvas.height = 512;
    const cCtx = choliCanvas.getContext('2d');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 3) {
        cCtx.fillStyle = (y % 6 === 0) ? 'rgba(255, 200, 140, 0.04)' : 'rgba(20, 0, 5, 0.06)';
        cCtx.fillRect(0, y, 512, 1);
    }

    // Diagonal Pallu ribbon texture (gold zari border along BOTH edges u=0 and u=1)
    const palluCanvas = document.createElement('canvas');
    palluCanvas.width = 512;
    palluCanvas.height = 512;
    const pCtx = palluCanvas.getContext('2d');
    pCtx.fillStyle = grad;
    pCtx.fillRect(0, 0, 512, 512);
    for (let y = 28; y < 512; y += 56) {
        for (let x = 96; x < 420; x += 64) {
            pCtx.fillStyle = 'rgba(238, 190, 90, 0.44)';
            pCtx.beginPath();
            pCtx.arc(x, y, 3.5, 0, Math.PI * 2);
            pCtx.fill();
        }
    }
    const edgeW = 54;
    const edgeGradL = pCtx.createLinearGradient(0, 0, edgeW, 0);
    edgeGradL.addColorStop(0, '#965e14');
    edgeGradL.addColorStop(0.5, '#f4cf6a');
    edgeGradL.addColorStop(1, '#8c5512');
    pCtx.fillStyle = edgeGradL;
    pCtx.fillRect(0, 0, edgeW, 512);
    pCtx.fillRect(512 - edgeW, 0, edgeW, 512);
    // Trailing gold pallu end hem
    pCtx.fillRect(0, 512 - 72, 512, 72);

    // Subtle fabric bump map for crisp silk weave shading
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = 512;
    bumpCanvas.height = 512;
    const bCtx = bumpCanvas.getContext('2d');
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 2) {
        bCtx.fillStyle = (y % 4 === 0) ? '#949494' : '#6c6c6c';
        bCtx.fillRect(0, y, 512, 1);
    }

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d');
    rCtx.fillStyle = '#888888';
    rCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#383838';
    rCtx.fillRect(0, size - borderH, size, borderH);

    const map = new THREE.CanvasTexture(colorCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;

    const choliMap = new THREE.CanvasTexture(choliCanvas);
    choliMap.colorSpace = THREE.SRGBColorSpace;
    choliMap.wrapS = THREE.RepeatWrapping;
    choliMap.wrapT = THREE.RepeatWrapping;

    const palluMap = new THREE.CanvasTexture(palluCanvas);
    palluMap.colorSpace = THREE.SRGBColorSpace;
    palluMap.wrapS = THREE.ClampToEdgeWrapping;
    palluMap.wrapT = THREE.ClampToEdgeWrapping;
    palluMap.anisotropy = 4;

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(3, 3);

    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;

    return { map, choliMap, palluMap, bumpMap, roughnessMap };
}

class VerletClothRibbon {
    constructor({ cols, rows, width, length, material, stiffness = 5, damping = 0.962, gravity = -5.2 }) {
        this.cols = cols;
        this.rows = rows;
        this.width = width;
        this.length = length;
        this.stiffness = stiffness;
        this.damping = damping;
        this.gravity = gravity;

        const count = cols * rows;
        this.pos = new Float32Array(count * 3);
        this.prev = new Float32Array(count * 3);
        this.pinned = new Uint8Array(count);

        this.dxRest = width / Math.max(1, cols - 1);
        this.dyRest = length / Math.max(1, rows - 1);
        this.diagRest = Math.hypot(this.dxRest, this.dyRest);

        this.geometry = new THREE.PlaneGeometry(width, length, cols - 1, rows - 1);
        this.mesh = new THREE.Mesh(this.geometry, material);
        this.mesh.frustumCulled = false;

        this.initialized = false;
        this._tmpA = new THREE.Vector3();
        this._anchorTargets = Array.from({ length: cols }, () => new THREE.Vector3());
    }

    initAtWorldAnchors(anchorFn) {
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                const idx = r * this.cols + c;
                const u = this.cols === 1 ? 0.5 : c / (this.cols - 1);
                anchorFn(u, r, this._tmpA);
                const p = idx * 3;
                this.pos[p] = this._tmpA.x;
                this.pos[p + 1] = this._tmpA.y - r * this.dyRest * 0.85;
                this.pos[p + 2] = this._tmpA.z - r * 0.015;
                this.prev[p] = this.pos[p];
                this.prev[p + 1] = this.pos[p + 1];
                this.prev[p + 2] = this.pos[p + 2];
                this.pinned[idx] = r === 0 ? 1 : 0;
            }
        }
        this.initialized = true;
    }

    step(dt, anchorFn, windVec, sphereColliders) {
        if (!this.initialized) this.initAtWorldAnchors(anchorFn);
        const safeDt = clamp(dt, 0.004, 0.033);
        const dtSq = safeDt * safeDt;
        const count = this.cols * this.rows;

        for (let c = 0; c < this.cols; c++) {
            const u = this.cols === 1 ? 0.5 : c / (this.cols - 1);
            anchorFn(u, 0, this._anchorTargets[c]);
            const p = c * 3;
            this.pos[p] = this._anchorTargets[c].x;
            this.pos[p + 1] = this._anchorTargets[c].y;
            this.pos[p + 2] = this._anchorTargets[c].z;
            this.prev[p] = this._anchorTargets[c].x;
            this.prev[p + 1] = this._anchorTargets[c].y;
            this.prev[p + 2] = this._anchorTargets[c].z;
        }

        const now = performance.now() * 0.001;
        for (let i = this.cols; i < count; i++) {
            const p = i * 3;
            const x = this.pos[p];
            const y = this.pos[p + 1];
            const z = this.pos[p + 2];

            const vx = (x - this.prev[p]) * this.damping;
            const vy = (y - this.prev[p + 1]) * this.damping;
            const vz = (z - this.prev[p + 2]) * this.damping;

            this.prev[p] = x;
            this.prev[p + 1] = y;
            this.prev[p + 2] = z;

            const r = Math.floor(i / this.cols);
            const rowFactor = r / Math.max(1, this.rows - 1);
            const wave = Math.sin(now * 2.6 + r * 0.65 + (i % this.cols) * 0.5) * 0.5;

            this.pos[p] = x + vx + (windVec.x + wave * 0.45) * rowFactor * dtSq;
            this.pos[p + 1] = y + vy + (this.gravity + windVec.y * rowFactor) * dtSq;
            this.pos[p + 2] = z + vz + (windVec.z + Math.cos(now * 2.2 + r * 0.5) * 0.35) * rowFactor * dtSq;
        }

        for (let iter = 0; iter < this.stiffness; iter++) {
            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    const idx = r * this.cols + c;
                    if (c + 1 < this.cols) this._solvePair(idx, idx + 1, this.dxRest);
                    if (r + 1 < this.rows) this._solvePair(idx, idx + this.cols, this.dyRest);
                    if (r + 1 < this.rows && c + 1 < this.cols) this._solvePair(idx, idx + this.cols + 1, this.diagRest);
                    if (r + 1 < this.rows && c - 1 >= 0) this._solvePair(idx, idx + this.cols - 1, this.diagRest);
                }
            }

            if (sphereColliders && sphereColliders.length > 0) {
                for (let i = this.cols; i < count; i++) {
                    const p = i * 3;
                    for (let s = 0; s < sphereColliders.length; s++) {
                        const col = sphereColliders[s];
                        const dx = this.pos[p] - col.center.x;
                        const dy = this.pos[p + 1] - col.center.y;
                        const dz = this.pos[p + 2] - col.center.z;
                        const d2 = dx * dx + dy * dy + dz * dz;
                        if (d2 < col.r2 && d2 > 1e-8) {
                            const d = Math.sqrt(d2);
                            const push = (col.r - d) / d;
                            this.pos[p] += dx * push;
                            this.pos[p + 1] += dy * push;
                            this.pos[p + 2] += dz * push;
                        }
                    }
                }
            }
        }

        const attr = this.geometry.attributes.position;
        attr.array.set(this.pos);
        attr.needsUpdate = true;
        this.geometry.computeVertexNormals();
    }

    _solvePair(aIdx, bIdx, restLen) {
        const aP = aIdx * 3;
        const bP = bIdx * 3;
        const dx = this.pos[bP] - this.pos[aP];
        const dy = this.pos[bP + 1] - this.pos[aP + 1];
        const dz = this.pos[bP + 2] - this.pos[aP + 2];
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
        const diff = (dist - restLen) / dist;

        const aPin = this.pinned[aIdx] === 1;
        const bPin = this.pinned[bIdx] === 1;
        if (aPin && bPin) return;

        if (aPin) {
            this.pos[bP] -= dx * diff;
            this.pos[bP + 1] -= dy * diff;
            this.pos[bP + 2] -= dz * diff;
        } else if (bPin) {
            this.pos[aP] += dx * diff;
            this.pos[aP + 1] += dy * diff;
            this.pos[aP + 2] += dz * diff;
        } else {
            const half = diff * 0.5;
            this.pos[aP] += dx * half;
            this.pos[aP + 1] += dy * half;
            this.pos[aP + 2] += dz * half;
            this.pos[bP] -= dx * half;
            this.pos[bP + 1] -= dy * half;
            this.pos[bP + 2] -= dz * half;
        }
    }
}

class VerletHairSystem {
    constructor(scene, headBone, bindHeadWorldQuatInv) {
        this.headBone = headBone;
        this.bindHeadWorldQuatInv = bindHeadWorldQuatInv || new THREE.Quaternion();
        this.strands = [];
        this.segments = 11;
        this.segLen = 0.044;

        // Tapered natural glossy espresso-black strands blending behind Avaturn layered hair
        const hairMat = new THREE.MeshStandardMaterial({
            color: '#19100c',
            roughness: 0.45,
            metalness: 0.05,
            side: THREE.DoubleSide
        });

        const count = 20;
        for (let i = 0; i < count; i++) {
            const frac = (i / (count - 1)) * 2 - 1;
            const angle = frac * 1.05;
            const localRoot = new THREE.Vector3(
                Math.sin(angle) * 0.088,
                -0.015 - Math.abs(frac) * 0.02,
                -0.068 - Math.cos(angle) * 0.036
            );
            const width = 0.028 + (1 - Math.abs(frac)) * 0.014;
            const geom = new THREE.PlaneGeometry(width, this.segLen * (this.segments - 1), 1, this.segments - 1);
            const mesh = new THREE.Mesh(geom, hairMat);
            mesh.frustumCulled = false;
            scene.add(mesh);

            const pts = new Float32Array(this.segments * 3);
            const prev = new Float32Array(this.segments * 3);
            this.strands.push({
                frac,
                localRoot,
                width,
                geom,
                mesh,
                pts,
                prev,
                initialized: false
            });
        }

        this._wRoot = new THREE.Vector3();
        this._wSide = new THREE.Vector3();
        this._headPos = new THREE.Vector3();
        this._headQuat = new THREE.Quaternion();
        this._headDeltaQuat = new THREE.Quaternion();
    }

    step(dt, windVec, colliders) {
        if (!this.headBone) return;
        const safeDt = clamp(dt, 0.004, 0.033);
        const dtSq = safeDt * safeDt;
        const now = performance.now() * 0.001;

        this.headBone.getWorldPosition(this._headPos);
        this.headBone.getWorldQuaternion(this._headQuat);
        this._headDeltaQuat.copy(this._headQuat).multiply(this.bindHeadWorldQuatInv);

        for (let sIdx = 0; sIdx < this.strands.length; sIdx++) {
            const s = this.strands[sIdx];
            this._wRoot.copy(s.localRoot).applyQuaternion(this._headDeltaQuat).add(this._headPos);
            this._wSide.set(Math.cos(s.frac * 0.9), 0, -Math.sin(s.frac * 0.9) * 0.35)
                .applyQuaternion(this._headDeltaQuat)
                .normalize()
                .multiplyScalar(s.width * 0.5);

            if (!s.initialized) {
                for (let k = 0; k < this.segments; k++) {
                    const p = k * 3;
                    s.pts[p] = this._wRoot.x + s.frac * 0.016 * k;
                    s.pts[p + 1] = this._wRoot.y - k * this.segLen;
                    s.pts[p + 2] = this._wRoot.z - 0.012 * k;
                    s.prev[p] = s.pts[p];
                    s.prev[p + 1] = s.pts[p + 1];
                    s.prev[p + 2] = s.pts[p + 2];
                }
                s.initialized = true;
            }

            s.pts[0] = this._wRoot.x;
            s.pts[1] = this._wRoot.y;
            s.pts[2] = this._wRoot.z;
            s.prev[0] = this._wRoot.x;
            s.prev[1] = this._wRoot.y;
            s.prev[2] = this._wRoot.z;

            for (let k = 1; k < this.segments; k++) {
                const p = k * 3;
                const x = s.pts[p];
                const y = s.pts[p + 1];
                const z = s.pts[p + 2];
                const vx = (x - s.prev[p]) * 0.955;
                const vy = (y - s.prev[p + 1]) * 0.955;
                const vz = (z - s.prev[p + 2]) * 0.955;
                s.prev[p] = x;
                s.prev[p + 1] = y;
                s.prev[p + 2] = z;

                const waveX = Math.sin(now * 2.4 + k * 0.7 + sIdx * 0.7) * 0.35;
                const waveZ = Math.cos(now * 2.0 + k * 0.6 + sIdx * 0.5) * 0.32;
                const tFrac = k / (this.segments - 1);
                s.pts[p] = x + vx + (windVec.x * tFrac + waveX * tFrac) * dtSq;
                s.pts[p + 1] = y + vy + (-6.0 + windVec.y * tFrac) * dtSq;
                s.pts[p + 2] = z + vz + (windVec.z * tFrac + waveZ * tFrac - 0.55) * dtSq;
            }

            for (let iter = 0; iter < 4; iter++) {
                for (let k = 0; k < this.segments - 1; k++) {
                    const a = k * 3;
                    const b = (k + 1) * 3;
                    const dx = s.pts[b] - s.pts[a];
                    const dy = s.pts[b + 1] - s.pts[a + 1];
                    const dz = s.pts[b + 2] - s.pts[a + 2];
                    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
                    const diff = (dist - this.segLen) / dist;
                    if (k === 0) {
                        s.pts[b] -= dx * diff;
                        s.pts[b + 1] -= dy * diff;
                        s.pts[b + 2] -= dz * diff;
                    } else {
                        const half = diff * 0.5;
                        s.pts[a] += dx * half;
                        s.pts[a + 1] += dy * half;
                        s.pts[a + 2] += dz * half;
                        s.pts[b] -= dx * half;
                        s.pts[b + 1] -= dy * half;
                        s.pts[b + 2] -= dz * half;
                    }
                }

                if (colliders) {
                    for (let k = 1; k < this.segments; k++) {
                        const p = k * 3;
                        for (let c = 0; c < colliders.length; c++) {
                            const col = colliders[c];
                            const dx = s.pts[p] - col.center.x;
                            const dy = s.pts[p + 1] - col.center.y;
                            const dz = s.pts[p + 2] - col.center.z;
                            const d2 = dx * dx + dy * dy + dz * dz;
                            if (d2 < col.r2 && d2 > 1e-8) {
                                const d = Math.sqrt(d2);
                                const push = (col.r - d) / d;
                                s.pts[p] += dx * push;
                                s.pts[p + 1] += dy * push;
                                s.pts[p + 2] += dz * push;
                            }
                        }
                    }
                }
            }

            const attr = s.geom.attributes.position.array;
            for (let k = 0; k < this.segments; k++) {
                const p = k * 3;
                const taper = 1 - (k / (this.segments - 1)) * 0.78;
                const sx = this._wSide.x * taper;
                const sy = this._wSide.y * taper;
                const sz = this._wSide.z * taper;

                const vLeft = k * 6;
                const vRight = k * 6 + 3;
                attr[vLeft] = s.pts[p] - sx;
                attr[vLeft + 1] = s.pts[p + 1] - sy;
                attr[vLeft + 2] = s.pts[p + 2] - sz;

                attr[vRight] = s.pts[p] + sx;
                attr[vRight + 1] = s.pts[p + 1] + sy;
                attr[vRight + 2] = s.pts[p + 2] + sz;
            }
            s.geom.attributes.position.needsUpdate = true;
            s.geom.computeVertexNormals();
        }
    }
}

export class Sandhya3DEngine {
    constructor(containerEl) {
        this.container = containerEl;
        this.phase = 'idle';
        this.activity = 'idle';
        this.pointer = { x: 0, y: 0 };

        this.ready = false;
        this.disposed = false;
        this.onReadyCallbacks = [];

        this.bones = {};
        this.bindQuats = {};
        this.bindWorldQuats = {};
        this.bindParentWorldQuatInvs = {};
        this.bindAxisDirs = {};
        this.bindPositions = {};
        this.morphMeshes = [];
        this.morphValues = {};

        // Autonomous life cycle scheduler (woman decides her own living actions)
        this.autoIdx = -1;
        this.autoNextSwitchAt = 3.0;
        this.manualOverrideUntil = 0;

        this.rootPos = new THREE.Vector3(0, 0, 0);
        this.prevRootPos = new THREE.Vector3(0, 0, 0);
        this.rootVel = new THREE.Vector3(0, 0, 0);
        this.rootYaw = 0;
        this.walkTarget = new THREE.Vector3(0.95, 0, 0.10);
        this.walkPauseTimer = 0;
        this.flyAngle = 0;

        this.blinkTimer = 2.0;
        this.blinkAmount = 0;
        this.blinkPhase = 0;

        this.mouthSmooth = {
            jawOpen: 0,
            viseme_aa: 0,
            viseme_O: 0,
            viseme_E: 0,
            viseme_I: 0,
            viseme_U: 0,
            viseme_PP: 0
        };
        this.clock = new THREE.Clock();
        this.elapsed = 0;

        this.walkAction = null;
        this.danceAction = null;
        this.mixer = null;
        this.walkWeight = 0;
        this.danceWeight = 0;

        this._tempEuler = new THREE.Euler(0, 0, 0, 'XYZ');
        this._tempQuat = new THREE.Quaternion();
        this._targetQuat = new THREE.Quaternion();
        this._tempVecA = new THREE.Vector3();
        this._tempVecB = new THREE.Vector3();
        this._tempVecC = new THREE.Vector3();
        this._windVec = new THREE.Vector3();
        this._colliders = [
            { center: new THREE.Vector3(), r: 0.145, r2: 0.145 * 0.145 },
            { center: new THREE.Vector3(), r: 0.185, r2: 0.185 * 0.185 },
            { center: new THREE.Vector3(), r: 0.195, r2: 0.195 * 0.195 }
        ];

        this._initScene();
        this._loadAssets();
        this._animate = this._animate.bind(this);
        this._rafId = requestAnimationFrame(this._animate);
    }

    onReady(cb) {
        if (this.ready) cb();
        else this.onReadyCallbacks.push(cb);
    }

    setPhase(phase) {
        this.phase = phase || 'idle';
        // Immediately wake & engage naturally when user talks or Sandhya responds
        if (this.phase !== 'idle' && this.activity === 'sleeping') {
            this.activity = 'idle';
        }
    }

    setActivity(activity, fromVoiceCommand = false) {
        const next = String(activity || 'idle').trim().toLowerCase();
        if (!VALID_ACTIVITIES.has(next)) return false;
        this.activity = next;
        if (fromVoiceCommand) {
            this.manualOverrideUntil = this.elapsed + 16.0;
        }
        if (next === 'walking') {
            this.walkPauseTimer = 0;
            this._pickNextWalkTarget();
        }
        return true;
    }

    getActivity() {
        return this.activity;
    }

    setPointerNormalized(nx, ny) {
        this.pointer.x = clamp(nx, -1, 1);
        this.pointer.y = clamp(ny, -1, 1);
    }

    triggerBlinkNow() {
        if (this.blinkPhase === 0) this.blinkPhase = 1;
    }

    hitTestAvatar(clientX, clientY) {
        if (!this.avatarGroup || !this.camera || !this.renderer) return false;
        const rect = this.renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        const ndc = new THREE.Vector2(
            ((clientX - rect.left) / rect.width) * 2 - 1,
            -((clientY - rect.top) / rect.height) * 2 + 1
        );
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(ndc, this.camera);
        return raycaster.intersectObject(this.avatarGroup, true).length > 0;
    }

    _initScene() {
        const w = this.container.clientWidth || window.innerWidth || 1280;
        const h = this.container.clientHeight || window.innerHeight || 720;

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 40);
        // Frame 1.87m Avaturn human figure cleanly from head to bare feet above bottom HUD
        this.camera.position.set(0, 0.90, 5.65);
        this.camera.lookAt(0, 0.68, 0);

        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance'
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.setSize(w, h);
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.04;
        this.renderer.domElement.className = 'sandhya-3d-canvas';

        this.container.innerHTML = '';
        this.container.appendChild(this.renderer.domElement);

        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        this.scene.environment = envTex;
        this.scene.environmentIntensity = 0.52;
        pmrem.dispose();

        // Warm devotional portrait lighting with controlled highlights and a soft gold rim.
        const hemi = new THREE.HemisphereLight('#fff4e8', '#241411', 0.78);
        this.scene.add(hemi);

        const keyLight = new THREE.DirectionalLight('#ffe3c7', 1.65);
        keyLight.position.set(1.7, 3.6, 4.0);
        this.scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight('#f3d9cc', 0.48);
        fillLight.position.set(-2.8, 1.6, 2.8);
        this.scene.add(fillLight);

        const rimLight = new THREE.DirectionalLight('#ffd27a', 0.72);
        rimLight.position.set(-0.8, 2.8, -3.0);
        this.scene.add(rimLight);

        this._resizeObserver = new ResizeObserver(() => this._handleResize());
        this._resizeObserver.observe(this.container);
    }

    _handleResize() {
        if (!this.renderer || !this.camera || !this.container) return;
        const w = this.container.clientWidth || window.innerWidth;
        const h = this.container.clientHeight || window.innerHeight;
        if (w <= 0 || h <= 0) return;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
    }

    async _loadAssets() {
        try {
            const gltfLoader = new GLTFLoader();
            const gltf = await gltfLoader.loadAsync(MODEL_URL);
            if (this.disposed) return;

            this.avatarGroup = new THREE.Group();
            this.avatarRoot = gltf.scene;
            this.avatarGroup.add(this.avatarRoot);
            this.scene.add(this.avatarGroup);
            this.avatarRoot.updateMatrixWorld(true);

            this.bodySkinnedMesh = null;
            this.headSkinnedMesh = null;
            this.lookSkinnedMesh = null;

            this.avatarRoot.traverse((obj) => {
                if (obj.isBone) {
                    this.bones[obj.name] = obj;
                    this.bindQuats[obj.name] = obj.quaternion.clone();
                    this.bindPositions[obj.name] = obj.position.clone();
                    const wq = new THREE.Quaternion();
                    obj.getWorldQuaternion(wq);
                    this.bindWorldQuats[obj.name] = wq;
                    const pwq = new THREE.Quaternion();
                    if (obj.parent) obj.parent.getWorldQuaternion(pwq);
                    this.bindParentWorldQuatInvs[obj.name] = pwq.invert();
                }
                if (obj.isMesh) {
                    obj.frustumCulled = false;
                    if (obj.name === 'avaturn_look_0') {
                        obj.visible = false;
                        if (obj.isSkinnedMesh) this.lookSkinnedMesh = obj;
                    }
                    if (obj.name === 'avaturn_shoes_0') {
                        obj.visible = false;
                    }
                    if (obj.name === 'Body_Mesh' && obj.isSkinnedMesh) {
                        this.bodySkinnedMesh = obj;
                    }
                    if (obj.name === 'Head_Mesh' && obj.isSkinnedMesh) {
                        this.headSkinnedMesh = obj;
                    }
                    if (obj.morphTargetDictionary && obj.morphTargetInfluences) {
                        this.morphMeshes.push(obj);
                    }
                }
            });

            const limbPairs = [
                ['LeftArm', 'LeftForeArm'],
                ['LeftForeArm', 'LeftHand'],
                ['RightArm', 'RightForeArm'],
                ['RightForeArm', 'RightHand'],
                ['LeftUpLeg', 'LeftLeg'],
                ['LeftLeg', 'LeftFoot'],
                ['RightUpLeg', 'RightLeg'],
                ['RightLeg', 'RightFoot']
            ];
            limbPairs.forEach(([bName, childName]) => {
                const b = this.bones[bName];
                const c = this.bones[childName];
                if (!b || !c) return;
                const pB = new THREE.Vector3();
                const pC = new THREE.Vector3();
                b.getWorldPosition(pB);
                c.getWorldPosition(pC);
                this.bindAxisDirs[bName] = pC.sub(pB).normalize();
            });

            this._refinePhotorealisticMaterials();
            this._buildAvaturnSareeOutfit();
            this._attachSurfaceExactJewelry();
            this._attachMakeupAndEatingProps();
            this._setupClothAndHairPhysics();
            this.avatarRoot.updateMatrixWorld(true);
            this._updateClothAndHair(0.016);

            this.mixer = new THREE.AnimationMixer(this.avatarRoot);
            await Promise.allSettled([
                this._loadFbxClip(WALK_FBX_URL, 'walk'),
                this._loadFbxClip(DANCE_FBX_URL, 'dance')
            ]);

            this.ready = true;
            this.onReadyCallbacks.forEach((cb) => cb());
            this.onReadyCallbacks.length = 0;
        } catch (err) {
            console.error('[Sandhya3D] Failed to initialize photorealistic 3D woman:', err);
        }
    }

    async _loadFbxClip(url, slotName) {
        try {
            const loader = new FBXLoader();
            const fbx = await loader.loadAsync(url);
            if (!fbx.animations || fbx.animations.length === 0) return;
            const rawClip = fbx.animations[0];
            const tracks = [];

            for (const track of rawClip.tracks) {
                const dotIdx = track.name.indexOf('.');
                if (dotIdx < 0) continue;
                let boneName = track.name.slice(0, dotIdx);
                const prop = track.name.slice(dotIdx + 1);
                if (boneName.startsWith('mixamorig')) {
                    boneName = boneName.slice('mixamorig'.length);
                }
                if (!this.bones[boneName]) continue;

                if (prop === 'quaternion') {
                    const cloned = track.clone();
                    cloned.name = `${boneName}.quaternion`;
                    tracks.push(cloned);
                } else if (prop === 'position' && boneName === 'Hips') {
                    const cloned = track.clone();
                    cloned.name = 'Hips.position';
                    const bindY = this.bindPositions.Hips ? this.bindPositions.Hips.y : 1.01;
                    for (let i = 0; i < cloned.values.length; i += 3) {
                        cloned.values[i] = 0;
                        cloned.values[i + 1] = bindY + (cloned.values[i + 1] * 0.01 - bindY) * 0.55;
                        cloned.values[i + 2] = 0;
                    }
                    tracks.push(cloned);
                }
            }

            if (tracks.length > 0) {
                const clip = new THREE.AnimationClip(slotName, rawClip.duration, tracks);
                const action = this.mixer.clipAction(clip);
                action.enabled = true;
                action.setEffectiveWeight(0);
                action.play();
                if (slotName === 'walk') this.walkAction = action;
                if (slotName === 'dance') this.danceAction = action;
            }
        } catch (e) {
            console.warn(`[Sandhya3D] Optional FBX load failed (${url}):`, e);
        }
    }

    _refinePhotorealisticMaterials() {
        const tex = createBenarasiSilkTextures();
        this.silkTextures = tex;

        this.sareeSilkMaterial = new THREE.MeshPhysicalMaterial({
            map: tex.map,
            bumpMap: tex.bumpMap,
            bumpScale: 0.006,
            roughnessMap: tex.roughnessMap,
            roughness: 0.50,
            metalness: 0.06,
            sheen: 0.16,
            sheenRoughness: 0.62,
            sheenColor: new THREE.Color('#8c101e'),
            side: THREE.DoubleSide
        });

        const lookNormalMap = this.lookSkinnedMesh && this.lookSkinnedMesh.material
            ? this.lookSkinnedMesh.material.normalMap || null
            : null;

        this.blouseSilkMaterial = new THREE.MeshPhysicalMaterial({
            color: '#910d1e',
            normalMap: lookNormalMap,
            normalScale: new THREE.Vector2(0.85, 0.85),
            roughness: 0.44,
            metalness: 0.06,
            sheen: 0.24,
            sheenRoughness: 0.54,
            sheenColor: new THREE.Color('#a61628'),
            side: THREE.DoubleSide
        });

        // Warm medium-brown complexion with a soft, natural satin response.
        this.forearmSkinMaterial = new THREE.MeshPhysicalMaterial({
            color: '#b97858',
            roughness: 0.72,
            metalness: 0.0,
            sheen: 0.12,
            sheenRoughness: 0.88,
            sheenColor: new THREE.Color('#d99a78'),
            envMapIntensity: 0.28
        });

        this.petticoatMaterial = new THREE.MeshStandardMaterial({
            color: '#6b0916',
            roughness: 0.84,
            metalness: 0.0,
            side: THREE.DoubleSide
        });

        this.palluBorderMaterial = new THREE.MeshPhysicalMaterial({
            map: tex.palluMap,
            bumpMap: tex.bumpMap,
            bumpScale: 0.006,
            roughness: 0.44,
            metalness: 0.10,
            sheen: 0.34,
            sheenRoughness: 0.48,
            sheenColor: new THREE.Color('#c22436'),
            side: THREE.DoubleSide
        });

        this.avatarRoot.traverse((obj) => {
            if (!obj.isMesh || !obj.material) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((mat) => {
                if (obj.name === 'Head_Mesh' || obj.name === 'Body_Mesh') {
                    // Retain facial/base maps while warming the complexion and softening highlights.
                    mat.color.set('#b97858');
                    mat.roughness = 0.70;
                    mat.metalness = 0.0;
                    mat.envMapIntensity = 0.30;
                    if ('sheen' in mat) {
                        mat.sheen = 0.10;
                        mat.sheenRoughness = 0.9;
                        mat.sheenColor = new THREE.Color('#d99a78');
                    }
                    mat.needsUpdate = true;
                } else if (obj.name === 'avaturn_hair_0' || obj.name === 'avaturn_hair_1') {
                    mat.color.set('#211511');
                    mat.roughness = 0.58;
                    mat.metalness = 0.0;
                    mat.envMapIntensity = 0.38;
                } else if (obj.name === 'Eye_Mesh') {
                    mat.roughness = 0.12;
                    mat.metalness = 0.0;
                    mat.envMapIntensity = 0.55;
                }
            });
        });
    }

    _buildAvaturnSareeOutfit() {
        const refMesh = this.lookSkinnedMesh || this.bodySkinnedMesh;
        if (!refMesh || !refMesh.geometry || !refMesh.skeleton) return;

        const pHips = new THREE.Vector3();
        const pNeck = new THREE.Vector3();
        const pLShoulder = new THREE.Vector3();
        const pLArm = new THREE.Vector3();
        const pLForeArm = new THREE.Vector3();
        const pLHand = new THREE.Vector3();
        const pFoot = new THREE.Vector3();

        this.bones.Hips.getWorldPosition(pHips);
        this.bones.Neck.getWorldPosition(pNeck);
        this.bones.LeftShoulder.getWorldPosition(pLShoulder);
        this.bones.LeftArm.getWorldPosition(pLArm);
        this.bones.LeftForeArm.getWorldPosition(pLForeArm);
        (this.bones.LeftHand || this.bones.LeftForeArm).getWorldPosition(pLHand);
        (this.bones.LeftFoot || this.bones.LeftLeg).getWorldPosition(pFoot);

        const waistY = pHips.y + 0.025;
        const midriffBottomY = waistY + 0.005; // Tucked neatly into gold kamarbandh waist belt with zero seam gap
        const collarY = pNeck.y + 0.015;
        const ankleY = Math.max(0.085, pFoot.y);
        const sleeveCutoffX = lerp(Math.abs(pLArm.x), Math.abs(pLForeArm.x), 0.88);
        const wristCutoffX = Math.abs(pLHand.x) + 0.02;

        // 1. Split avaturn_look_0 seamlessly into:
        //    (a) Tailored Crimson Silk Choli Blouse (torso + fitted elbow-to-3/4 sleeves with cloth wrinkles)
        //    (b) Warm Skin Forearms connecting sleeves cleanly to Body_Mesh hands & bangles
        //    (c) Matte Dark Ruby Petticoat underneath saree skirt
        this._buildSegmentedLookGarments(refMesh, waistY, midriffBottomY, collarY, sleeveCutoffX, wristCutoffX);

        // 2. Build Silhouette-Hugging Draped Saree Skirt measured directly against avaturn_look_0 curves
        this._buildContouredSareeSkirt(refMesh, waistY, ankleY);

        // 3. Build Torso-Hugging Diagonal Chest Pallu snapped cleanly to avaturn_look_0 normals
        this._buildTorsoHuggingPallu(refMesh, waistY, pLShoulder.y, pLArm.x);
    }

    _buildSegmentedLookGarments(srcMesh, waistY, choliBottomY, collarY, sleeveMaxX, wristMaxX) {
        const geom = srcMesh.geometry;
        const pos = geom.attributes.position;
        const norm = geom.attributes.normal;
        const uv = geom.attributes.uv;
        const sIdx = geom.attributes.skinIndex;
        const sWgt = geom.attributes.skinWeight;
        const index = geom.index;
        if (!pos || !norm || !sIdx || !sWgt || !index) return;

        const buildSubMesh = (triFilter, material, inflateOffset) => {
            const kept = new Map();
            const outPos = [];
            const outUv = [];
            const outSIdx = [];
            const outSWgt = [];
            const outIndices = [];

            const copyV = (vi) => {
                if (kept.has(vi)) return kept.get(vi);
                const idx = outPos.length / 3;
                kept.set(vi, idx);
                outPos.push(
                    pos.getX(vi) + norm.getX(vi) * inflateOffset,
                    pos.getY(vi) + norm.getY(vi) * inflateOffset,
                    pos.getZ(vi) + norm.getZ(vi) * inflateOffset
                );
                outUv.push(uv ? uv.getX(vi) : 0, uv ? uv.getY(vi) : 0);
                outSIdx.push(sIdx.getX(vi), sIdx.getY(vi), sIdx.getZ(vi), sIdx.getW(vi));
                outSWgt.push(sWgt.getX(vi), sWgt.getY(vi), sWgt.getZ(vi), sWgt.getW(vi));
                return idx;
            };

            const arr = index.array;
            for (let t = 0; t < arr.length; t += 3) {
                const a = arr[t], b = arr[t + 1], c = arr[t + 2];
                const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
                const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
                const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
                if (!triFilter(cx, cy, cz)) continue;
                outIndices.push(copyV(a), copyV(b), copyV(c));
            }
            if (outIndices.length === 0) return null;

            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
            g.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
            g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(outSIdx, 4));
            g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(outSWgt, 4));
            g.setIndex(outIndices);
            g.computeVertexNormals();
            const m = new THREE.SkinnedMesh(g, material);
            m.frustumCulled = false;
            m.bind(srcMesh.skeleton, srcMesh.bindMatrix);
            (srcMesh.parent || this.avatarRoot).add(m);
            return m;
        };

        // Choli Blouse (torso + fitted elbow/3/4 sleeves with gentle neckline cutout)
        this.choliMesh = buildSubMesh((cx, cy, cz) => {
            if (cy < choliBottomY || cy > collarY) return false;
            if (Math.abs(cx) > sleeveMaxX) return false;
            if (cy > collarY - 0.085 && Math.abs(cx) < 0.072 && cz > 0.025) return false;
            return true;
        }, this.blouseSilkMaterial, 0.002);

        // Exposed Slim Forearms between sleeve cuff and wrist bangles
        this.forearmMesh = buildSubMesh((cx, cy) => {
            return cy >= choliBottomY - 0.05 && Math.abs(cx) > sleeveMaxX * 0.96 && Math.abs(cx) <= wristMaxX;
        }, this.forearmSkinMaterial, -0.007);

        // Midriff & inner petticoat legs underneath saree skirt (deflated -10mm so jacket hem never pokes through silk)
        this.petticoatMesh = buildSubMesh((_cx, cy) => {
            return cy < choliBottomY + 0.02;
        }, this.petticoatMaterial, -0.010);
    }

    _buildContouredSareeSkirt(body, waistY, ankleY) {
        const skel = body.skeleton;
        const bones = skel.bones;
        const findIdx = (name) => bones.findIndex((b) => b.name === name);
        const iHips = findIdx('Hips');
        const iLUp = findIdx('LeftUpLeg');
        const iRUp = findIdx('RightUpLeg');
        const iLLeg = findIdx('LeftLeg');
        const iRLeg = findIdx('RightLeg');
        if (iHips < 0 || iLUp < 0 || iRUp < 0) return;

        // Sample actual Body_Mesh cross-section radii across height & angle so saree hugs body organically
        const bPos = body.geometry.attributes.position;
        const cols = 64;
        const rows = 28;
        const height = Math.max(0.65, waistY - ankleY);
        const bodyOriginZ = 0.018;

        const sampledRadii = new Float32Array((rows + 1) * cols);
        for (let r = 0; r <= rows; r++) {
            const vFrac = r / rows; // 0 = waist top, 1 = ankle hem
            const y = lerp(waistY, ankleY, vFrac);
            const yBand = height / rows * 1.45;

            for (let c = 0; c < cols; c++) {
                const theta = Math.PI + (c / cols) * Math.PI * 2; // seam placed at back (-Z)
                const dirX = Math.sin(theta);
                const dirZ = Math.cos(theta);

                let maxProj = 0.115;
                for (let vi = 0; vi < bPos.count; vi++) {
                    const vy = bPos.getY(vi);
                    if (Math.abs(vy - y) > yBand) continue;
                    const vx = bPos.getX(vi);
                    const vz = bPos.getZ(vi) - bodyOriginZ;
                    const radialDist = Math.hypot(vx, vz);
                    if (radialDist < 0.02) continue;
                    const dot = (vx * dirX + vz * dirZ) / radialDist;
                    if (dot > 0.72) {
                        const proj = vx * dirX + vz * dirZ;
                        if (proj > maxProj) maxProj = proj;
                    }
                }
                // Taper neatly toward ankles below knee while hugging hips/thighs smoothly
                const tailMinR = vFrac < 0.35
                    ? lerp(0.152, 0.180, vFrac / 0.35)
                    : lerp(0.180, 0.146, (vFrac - 0.35) / 0.65);
                const clearMargin = vFrac < 0.45 ? 0.018 : 0.012;
                sampledRadii[r * cols + c] = Math.max(maxProj + clearMargin, tailMinR);
            }
        }

        // Smooth azimuthally so cloth tension spans across thighs cleanly instead of hugging inner thigh crease
        const smoothRadii = new Float32Array(sampledRadii.length);
        for (let r = 0; r <= rows; r++) {
            for (let c = 0; c < cols; c++) {
                let acc = 0;
                for (let k = -3; k <= 3; k++) {
                    const idx = (c + k + cols) % cols;
                    acc += sampledRadii[r * cols + idx];
                }
                smoothRadii[r * cols + c] = acc / 7;
            }
        }

        const vCount = (rows + 1) * (cols + 1);
        const positions = new Float32Array(vCount * 3);
        const uvs = new Float32Array(vCount * 2);
        const skinIndices = new Uint16Array(vCount * 4);
        const skinWeights = new Float32Array(vCount * 4);
        const indices = [];

        for (let r = 0; r <= rows; r++) {
            const vFrac = r / rows;
            const y = lerp(waistY, ankleY, vFrac);
            const uvV = 1.0 - vFrac; // uvV = 0 at ankle hem where gold zari border lives

            for (let c = 0; c <= cols; c++) {
                const cWrap = c % cols;
                const theta = Math.PI + (cWrap / cols) * Math.PI * 2;
                const dirX = Math.sin(theta);
                const dirZ = Math.cos(theta);

                let rad = smoothRadii[r * cols + cWrap];

                // Diagonal Nivi hip-drape fold lines wrapping diagonally down across thighs
                const wrapRipple = Math.sin(theta * 2.0 + vFrac * 8.5) * 0.0055 * (1 - vFrac * 0.5);
                rad += wrapRipple;

                // Overlapping crisp front center saree pleats (kuchchu)
                if (dirZ > 0.35 && Math.abs(dirX) < 0.52) {
                    const pleatZone = (1 - Math.abs(dirX) / 0.52) * clamp(vFrac * 4.5, 0, 1);
                    const accordion = Math.sin(dirX * 36.0) * 0.012 + 0.009;
                    rad += accordion * pleatZone;
                }

                const vx = dirX * rad;
                const vz = dirZ * rad + bodyOriginZ;

                const idx = r * (cols + 1) + c;
                positions[idx * 3] = vx;
                positions[idx * 3 + 1] = y;
                positions[idx * 3 + 2] = vz;

                uvs[idx * 2] = c / cols * 2.0;
                uvs[idx * 2 + 1] = uvV;

                // Weight top to Hips, smoothly handing over to Left/Right legs below pelvis
                const hipsW = vFrac < 0.14 ? 1.0 : Math.max(0, 0.32 * (1 - (vFrac - 0.14) / 0.45));
                const legTotal = Math.max(0, 1.0 - hipsW);
                const leftFrac = 1.0 / (1.0 + Math.exp(-vx / 0.055));
                const shinFrac = (iLLeg >= 0 && iRLeg >= 0 && vFrac > 0.52) ? clamp((vFrac - 0.52) / 0.48, 0, 1) * 0.38 : 0;

                const wH = hipsW;
                const wLUp = legTotal * leftFrac * (1 - shinFrac);
                const wRUp = legTotal * (1 - leftFrac) * (1 - shinFrac);
                const wShin = legTotal * shinFrac;
                const shinIdx = vx >= 0 ? (iLLeg >= 0 ? iLLeg : iLUp) : (iRLeg >= 0 ? iRLeg : iRUp);

                const sum = wH + wLUp + wRUp + wShin || 1;
                const k = idx * 4;
                skinIndices[k] = iHips;
                skinIndices[k + 1] = iLUp;
                skinIndices[k + 2] = iRUp;
                skinIndices[k + 3] = shinIdx;

                skinWeights[k] = wH / sum;
                skinWeights[k + 1] = wLUp / sum;
                skinWeights[k + 2] = wRUp / sum;
                skinWeights[k + 3] = wShin / sum;
            }
        }

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const a = r * (cols + 1) + c;
                const b = a + 1;
                const d = (r + 1) * (cols + 1) + c;
                const e = d + 1;
                indices.push(a, d, b, b, d, e);
            }
        }

        const skirtGeom = new THREE.BufferGeometry();
        skirtGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        skirtGeom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        skirtGeom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
        skirtGeom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
        skirtGeom.setIndex(indices);
        skirtGeom.computeVertexNormals();

        this.sareeSkirtMesh = new THREE.SkinnedMesh(skirtGeom, this.sareeSilkMaterial);
        this.sareeSkirtMesh.frustumCulled = false;
        this.sareeSkirtMesh.bind(skel, body.bindMatrix);
        (body.parent || this.avatarRoot).add(this.sareeSkirtMesh);
    }

    _buildTorsoHuggingPallu(body, waistY, shoulderY, leftArmX) {
        const bPos = body.geometry.attributes.position;
        const bNorm = body.geometry.attributes.normal;
        const bSIdx = body.geometry.attributes.skinIndex;
        const bSWgt = body.geometry.attributes.skinWeight;
        if (!bPos || !bNorm || !bSIdx || !bSWgt) return;

        // Curve from right hip/waist diagonally up across bust & over LeftShoulder to upper back
        const spineCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.115, waistY - 0.01, 0.105),
            new THREE.Vector3(-0.045, lerp(waistY, shoulderY, 0.34), 0.138),
            new THREE.Vector3(0.042, lerp(waistY, shoulderY, 0.68), 0.125),
            new THREE.Vector3(Math.min(leftArmX * 0.72, 0.125), shoulderY + 0.032, 0.035),
            new THREE.Vector3(0.095, shoulderY - 0.08, -0.095)
        ]);

        const cols = 12; // across pallu width (~18cm)
        const rows = 26; // along diagonal drape
        const vCount = (rows + 1) * (cols + 1);
        const positions = new Float32Array(vCount * 3);
        const uvs = new Float32Array(vCount * 2);
        const skinIndices = new Uint16Array(vCount * 4);
        const skinWeights = new Float32Array(vCount * 4);
        const indices = [];

        const pCenter = new THREE.Vector3();
        const tangent = new THREE.Vector3();
        const sideDir = new THREE.Vector3();
        const probe = new THREE.Vector3();

        for (let r = 0; r <= rows; r++) {
            const v = r / rows;
            spineCurve.getPoint(v, pCenter);
            spineCurve.getTangent(v, tangent).normalize();
            const outwardRef = new THREE.Vector3(pCenter.x, 0.1, pCenter.z).normalize();
            sideDir.crossVectors(tangent, outwardRef).normalize();

            // Pallu fans gracefully wide across bust, narrows neatly over shoulder pin
            const halfWidth = lerp(0.085, 0.052, smoothStep(v, 0.45, 0.85));

            for (let c = 0; c <= cols; c++) {
                const u = c / cols; // 0..1 across width (edges have gold zari!)
                const offsetSide = (u - 0.5) * 2 * halfWidth;
                probe.copy(pCenter).addScaledVector(sideDir, offsetSide);

                // Snap cleanly onto nearest Body_Mesh torso vertex + outward cloth thickness + micro pleats
                let bestIdx = 0;
                let bestDist2 = Infinity;
                for (let vi = 0; vi < bPos.count; vi++) {
                    const vx = bPos.getX(vi);
                    const vy = bPos.getY(vi);
                    if (Math.abs(vx) > 0.24 || vy < waistY - 0.08 || vy > shoulderY + 0.12) continue;
                    const dx = vx - probe.x;
                    const dy = vy - probe.y;
                    const dz = bPos.getZ(vi) - probe.z;
                    const d2 = dx * dx + dy * dy + dz * dz;
                    if (d2 < bestDist2) {
                        bestDist2 = d2;
                        bestIdx = vi;
                    }
                }

                const snapX = bPos.getX(bestIdx);
                const snapY = bPos.getY(bestIdx);
                const snapZ = bPos.getZ(bestIdx);
                const nx = bNorm.getX(bestIdx);
                const ny = bNorm.getY(bestIdx);
                const nz = bNorm.getZ(bestIdx);

                const pleatFold = Math.sin(u * Math.PI * 6.0) * 0.0035;
                const offset = 0.015 + pleatFold;

                const idx = r * (cols + 1) + c;
                positions[idx * 3] = snapX + nx * offset;
                positions[idx * 3 + 1] = snapY + ny * offset;
                positions[idx * 3 + 2] = snapZ + nz * offset;

                uvs[idx * 2] = u;
                uvs[idx * 2 + 1] = 1 - v;

                skinIndices[idx * 4] = bSIdx.getX(bestIdx);
                skinIndices[idx * 4 + 1] = bSIdx.getY(bestIdx);
                skinIndices[idx * 4 + 2] = bSIdx.getZ(bestIdx);
                skinIndices[idx * 4 + 3] = bSIdx.getW(bestIdx);

                skinWeights[idx * 4] = bSWgt.getX(bestIdx);
                skinWeights[idx * 4 + 1] = bSWgt.getY(bestIdx);
                skinWeights[idx * 4 + 2] = bSWgt.getZ(bestIdx);
                skinWeights[idx * 4 + 3] = bSWgt.getW(bestIdx);
            }
        }

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const a = r * (cols + 1) + c;
                const b = a + 1;
                const d = (r + 1) * (cols + 1) + c;
                const e = d + 1;
                indices.push(a, d, b, b, d, e);
            }
        }

        // Smooth snapped chest pallu vertices cleanly (eliminating jacket lapel triangle jaggedness)
        const smoothed = new Float32Array(positions.length);
        for (let pass = 0; pass < 3; pass++) {
            smoothed.set(positions);
            for (let r = 1; r < rows; r++) {
                for (let c = 1; c < cols; c++) {
                    const idx = (r * (cols + 1) + c) * 3;
                    const up = ((r - 1) * (cols + 1) + c) * 3;
                    const dn = ((r + 1) * (cols + 1) + c) * 3;
                    const lt = (r * (cols + 1) + (c - 1)) * 3;
                    const rt = (r * (cols + 1) + (c + 1)) * 3;
                    for (let k = 0; k < 3; k++) {
                        smoothed[idx + k] = (positions[up + k] + positions[dn + k] + positions[lt + k] + positions[rt + k]) * 0.25;
                    }
                }
            }
            positions.set(smoothed);
        }

        const palluGeom = new THREE.BufferGeometry();
        palluGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        palluGeom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        palluGeom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
        palluGeom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
        palluGeom.setIndex(indices);
        palluGeom.computeVertexNormals();

        this.chestPalluMesh = new THREE.SkinnedMesh(palluGeom, this.palluBorderMaterial);
        this.chestPalluMesh.frustumCulled = false;
        this.chestPalluMesh.bind(body.skeleton, body.bindMatrix);
        (body.parent || this.avatarRoot).add(this.chestPalluMesh);
    }

    _attachSurfaceExactJewelry() {
        const goldMat = new THREE.MeshStandardMaterial({
            color: '#ecc054',
            roughness: 0.25,
            metalness: 0.88
        });
        const rubyMat = new THREE.MeshStandardMaterial({
            color: '#9e0a1e',
            roughness: 0.18,
            metalness: 0.15,
            emissive: '#280107',
            emissiveIntensity: 0.28
        });

        // 1. Delicate Gold Kamarbandh waist chain at Hips
        if (this.bones.Hips) {
            const belt = new THREE.Mesh(
                new THREE.TorusGeometry(0.152, 0.005, 8, 36),
                goldMat
            );
            belt.rotation.x = Math.PI / 2;
            belt.scale.set(1.04, 0.82, 1);
            belt.position.set(0, 0.036, 0.012);
            this.bones.Hips.add(belt);
        }

        // 2. Surface-snapped Ruby Bindi + Gold Jhumkas on Head_Mesh
        const head = this.bones.Head;
        if (head && this.bones.LeftEye && this.bones.RightEye) {
            const pHead = new THREE.Vector3();
            const pLEye = new THREE.Vector3();
            const pREye = new THREE.Vector3();
            head.getWorldPosition(pHead);
            this.bones.LeftEye.getWorldPosition(pLEye);
            this.bones.RightEye.getWorldPosition(pREye);

            const browY = (pLEye.y + pREye.y) * 0.5 + 0.022;
            let bindiWorld = new THREE.Vector3(0, browY, pLEye.z + 0.02);

            if (this.headSkinnedMesh && this.headSkinnedMesh.geometry) {
                const hPos = this.headSkinnedMesh.geometry.attributes.position;
                let bestZ = -Infinity;
                for (let i = 0; i < hPos.count; i++) {
                    const hx = hPos.getX(i);
                    const hy = hPos.getY(i);
                    const hz = hPos.getZ(i);
                    if (Math.abs(hx) < 0.008 && Math.abs(hy - browY) < 0.008 && hz > bestZ) {
                        bestZ = hz;
                        bindiWorld.set(hx, hy, hz + 0.002);
                    }
                }
            }

            const bindi = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 12, 12), rubyMat);
            bindi.scale.set(1, 1.15, 0.42);
            bindi.position.copy(bindiWorld).sub(pHead);
            head.add(bindi);

            // Jhumka earrings tucked neatly beside realistic Avaturn earlobes
            const earY = (pLEye.y + pREye.y) * 0.5 - pHead.y - 0.026;
            const earZ = pLEye.z - pHead.z - 0.068;
            this.leftJhumka = this._createJhumkaMesh(goldMat, rubyMat);
            this.leftJhumka.position.set(0.073, earY, earZ);
            head.add(this.leftJhumka);

            this.rightJhumka = this._createJhumkaMesh(goldMat, rubyMat);
            this.rightJhumka.position.set(-0.073, earY, earZ);
            head.add(this.rightJhumka);
        }

        // 3. Delicate Gold Necklace on Neck / Collarbone
        if (this.bones.Neck) {
            const choker = new THREE.Mesh(
                new THREE.TorusGeometry(0.056, 0.0042, 8, 28),
                goldMat
            );
            choker.rotation.x = Math.PI / 2 + 0.24;
            choker.position.set(0, -0.028, 0.016);
            this.bones.Neck.add(choker);

            const pendant = new THREE.Mesh(new THREE.OctahedronGeometry(0.009, 0), rubyMat);
            pendant.scale.set(0.85, 1.35, 0.5);
            pendant.position.set(0, -0.044, 0.068);
            this.bones.Neck.add(pendant);
        }

        // 4. Delicate Gold Bangles near Left & Right Wrists
        ['LeftForeArm', 'RightForeArm'].forEach((bName) => {
            const arm = this.bones[bName];
            if (!arm) return;
            for (let k = 0; k < 3; k++) {
                const bangle = new THREE.Mesh(
                    new THREE.TorusGeometry(0.028, 0.0026, 8, 20),
                    goldMat
                );
                bangle.rotation.x = Math.PI / 2;
                bangle.position.set(0, 0.225 + k * 0.008, 0);
                arm.add(bangle);
            }
        });

        // 5. Delicate Gold Anklets (Payal) above barefoot Avaturn ankles
        ['LeftFoot', 'RightFoot'].forEach((fName) => {
            const foot = this.bones[fName];
            if (!foot) return;
            const payal = new THREE.Mesh(
                new THREE.TorusGeometry(0.042, 0.0028, 8, 24),
                goldMat
            );
            payal.rotation.x = Math.PI / 2;
            payal.position.set(0, 0.015, 0);
            foot.add(payal);
        });
    }

    _createJhumkaMesh(goldMat, rubyMat) {
        const g = new THREE.Group();
        const stud = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 8), rubyMat);
        const bell = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.015, 12, 1, true), goldMat);
        bell.position.y = -0.012;
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.003, 8, 8), goldMat);
        bead.position.y = -0.020;
        g.add(stud, bell, bead);
        return g;
    }

    _attachMakeupAndEatingProps() {
        const goldMat = new THREE.MeshStandardMaterial({ color: '#eec45a', roughness: 0.25, metalness: 0.85 });
        const glassMat = new THREE.MeshStandardMaterial({ color: '#dfeeff', roughness: 0.05, metalness: 0.96 });
        const woodMat = new THREE.MeshStandardMaterial({ color: '#5c1922', roughness: 0.45, metalness: 0.2 });

        this.makeupMirror = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.007, 20), goldMat);
        frame.rotation.x = Math.PI / 2;
        const glass = new THREE.Mesh(new THREE.CircleGeometry(0.046, 20), glassMat);
        glass.position.z = 0.004;
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.0045, 0.075, 10), goldMat);
        handle.position.y = -0.08;
        this.makeupMirror.add(frame, glass, handle);
        this.makeupMirror.position.set(0.01, 0.07, 0.022);
        this.makeupMirror.rotation.set(0.2, 0.4, 0.15);
        this.makeupMirror.visible = false;
        if (this.bones.LeftHand) this.bones.LeftHand.add(this.makeupMirror);

        this.makeupBrush = new THREE.Group();
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0036, 0.0028, 0.125, 10), woodMat);
        const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.0042, 0.022, 10), goldMat);
        ferrule.position.y = 0.07;
        const tip = new THREE.Mesh(
            new THREE.SphereGeometry(0.011, 10, 10),
            new THREE.MeshStandardMaterial({ color: '#cf7486', roughness: 0.8 })
        );
        tip.scale.set(1, 1.35, 1);
        tip.position.y = 0.088;
        this.makeupBrush.add(stem, ferrule, tip);
        this.makeupBrush.position.set(0, 0.055, 0.02);
        this.makeupBrush.rotation.set(-0.6, 0, 0.2);
        this.makeupBrush.visible = false;
        if (this.bones.RightHand) this.bones.RightHand.add(this.makeupBrush);

        this.eatBowl = new THREE.Group();
        const bowl = new THREE.Mesh(
            new THREE.CylinderGeometry(0.052, 0.034, 0.038, 18, 1, false),
            goldMat
        );
        const food = new THREE.Mesh(
            new THREE.SphereGeometry(0.044, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
            new THREE.MeshStandardMaterial({ color: '#e6a346', roughness: 0.65 })
        );
        food.position.y = 0.005;
        this.eatBowl.add(bowl, food);
        this.eatBowl.position.set(0.015, 0.052, 0.028);
        this.eatBowl.rotation.set(0.45, 0, -0.25);
        this.eatBowl.visible = false;
        if (this.bones.LeftHand) this.bones.LeftHand.add(this.eatBowl);

        this.eatSpoon = new THREE.Group();
        const spoonHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0024, 0.135, 8), goldMat);
        const spoonScoop = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), goldMat);
        spoonScoop.scale.set(0.85, 1.3, 0.42);
        spoonScoop.position.y = 0.072;
        this.eatSpoon.add(spoonHandle, spoonScoop);
        this.eatSpoon.position.set(0, 0.052, 0.02);
        this.eatSpoon.rotation.set(-0.7, 0, 0.1);
        this.eatSpoon.visible = false;
        if (this.bones.RightHand) this.bones.RightHand.add(this.eatSpoon);
    }

    _setupClothAndHairPhysics() {
        // Real Verlet cloth trailing pallu continuing seamlessly from behind LeftShoulder
        this.palluSim = new VerletClothRibbon({
            cols: 9,
            rows: 15,
            width: 0.24,
            length: 0.82,
            material: this.palluBorderMaterial,
            stiffness: 5,
            damping: 0.964,
            gravity: -5.6
        });
        this.scene.add(this.palluSim.mesh);

        const headInv = this.bindWorldQuats.Head ? this.bindWorldQuats.Head.clone().invert() : new THREE.Quaternion();
        this.hairSim = new VerletHairSystem(this.scene, this.bones.Head, headInv);
    }

    _pickNextWalkTarget() {
        const aspect = this.camera ? this.camera.aspect : 1.6;
        const maxX = clamp(aspect * 0.92, 1.15, 1.85);
        const nextX = (this.rootPos.x > 0 ? -1 : 1) * (0.55 + Math.random() * (maxX - 0.55));
        const nextZ = (Math.random() - 0.5) * 0.60;
        this.walkTarget.set(nextX, 0, nextZ);
    }

    _setBoneOffset(boneName, rx, ry, rz, blend = 1.0, rate = 7.5, dt = 0.016) {
        const bone = this.bones[boneName];
        const bind = this.bindQuats[boneName];
        const wq = this.bindWorldQuats[boneName];
        const pwInv = this.bindParentWorldQuatInvs[boneName];
        if (!bone || !bind || !wq || !pwInv) return;

        this._tempEuler.set(rx, ry, rz, 'XYZ');
        this._tempQuat.setFromEuler(this._tempEuler);
        this._targetQuat.copy(pwInv).multiply(this._tempQuat).multiply(wq);
        if (blend < 1) this._targetQuat.slerp(bone.quaternion, 1 - blend);
        const alpha = 1 - Math.exp(-rate * dt);
        bone.quaternion.slerp(this._targetQuat, alpha);
    }

    _aimLimbChain(upperName, lowerName, uDirArr, lDirArr, rate = 7.0, dt = 0.016) {
        const uBone = this.bones[upperName];
        const lBone = this.bones[lowerName];
        const uAxis = this.bindAxisDirs[upperName];
        const lAxis = this.bindAxisDirs[lowerName];
        const uWq = this.bindWorldQuats[upperName];
        const lWq = this.bindWorldQuats[lowerName];
        const uPwInv = this.bindParentWorldQuatInvs[upperName];
        if (!uBone || !uAxis || !uWq || !uPwInv) return;

        const alpha = 1 - Math.exp(-rate * dt);
        this._tempVecA.set(uDirArr[0], uDirArr[1], uDirArr[2]).normalize();
        const qDeltaU = new THREE.Quaternion().setFromUnitVectors(uAxis, this._tempVecA);
        const wUDesired = qDeltaU.multiply(uWq);
        const localU = this._targetQuat.copy(uPwInv).multiply(wUDesired);
        uBone.quaternion.slerp(localU, alpha);

        if (lBone && lAxis && lWq) {
            this._tempVecB.set(lDirArr[0], lDirArr[1], lDirArr[2]).normalize();
            const qDeltaL = new THREE.Quaternion().setFromUnitVectors(lAxis, this._tempVecB);
            const wLDesired = qDeltaL.multiply(lWq);
            const wUInv = wUDesired.clone().invert();
            const localL = this._tempQuat.copy(wUInv).multiply(wLDesired);
            lBone.quaternion.slerp(localL, alpha);
        }
    }

    _setMorph(name, value) {
        this.morphValues[name] = value;
        for (let i = 0; i < this.morphMeshes.length; i++) {
            const mesh = this.morphMeshes[i];
            const idx = mesh.morphTargetDictionary[name];
            if (idx !== undefined) {
                mesh.morphTargetInfluences[idx] = value;
            }
        }
    }

    _updateAutonomousLife(dt) {
        // When interacting with user (listening/thinking/speaking/executing), pause roaming & attend gracefully
        if (this.phase !== 'idle') {
            if (this.activity !== 'idle') {
                this.activity = 'idle';
            }
            return;
        }
        // Respect explicit spoken action requests for ~16 seconds before resuming autonomous habits
        if (this.elapsed < this.manualOverrideUntil) {
            return;
        }

        if (this.elapsed >= this.autoNextSwitchAt) {
            this.autoIdx = (this.autoIdx + 1) % AUTONOMOUS_SEQUENCE.length;
            const slot = AUTONOMOUS_SEQUENCE[this.autoIdx];
            this.setActivity(slot.activity, false);
            const span = slot.maxSec - slot.minSec;
            this.autoNextSwitchAt = this.elapsed + slot.minSec + Math.random() * span;
        }
    }

    _updatePropsVisibility() {
        const isMakeup = this.activity === 'makeup';
        const isEating = this.activity === 'eating';
        if (this.makeupMirror) this.makeupMirror.visible = isMakeup;
        if (this.makeupBrush) this.makeupBrush.visible = isMakeup;
        if (this.eatBowl) this.eatBowl.visible = isEating;
        if (this.eatSpoon) this.eatSpoon.visible = isEating;
    }

    _updateLocomotionAndRoot(dt) {
        const t = this.elapsed;
        this.prevRootPos.copy(this.rootPos);

        const aspect = this.camera ? this.camera.aspect : 1.6;
        const spanX = clamp(aspect * 0.96, 1.15, 1.9);

        if (this.activity === 'walking') {
            if (this.walkPauseTimer > 0) {
                this.walkPauseTimer -= dt;
                if (this.walkPauseTimer <= 0) this._pickNextWalkTarget();
            } else {
                const dx = this.walkTarget.x - this.rootPos.x;
                const dz = this.walkTarget.z - this.rootPos.z;
                const dist = Math.hypot(dx, dz);
                if (dist < 0.08) {
                    this.walkPauseTimer = 0.65;
                } else {
                    const speed = 0.68;
                    this.rootPos.x += (dx / dist) * speed * dt;
                    this.rootPos.z += (dz / dist) * speed * dt;
                    const desiredYaw = Math.atan2(dx, Math.max(0.25, dz + 0.65));
                    this.rootYaw = expDamp(this.rootYaw, desiredYaw * 0.85, 5.5, dt);
                }
            }
            this.rootPos.y = expDamp(this.rootPos.y, 0, 8, dt);
        } else if (this.activity === 'flying') {
            this.flyAngle += dt * 0.72;
            const tx = Math.sin(this.flyAngle) * spanX * 0.84;
            const ty = 0.14 + Math.sin(this.flyAngle * 2) * 0.16;
            const tz = Math.cos(this.flyAngle) * 0.34;
            const vx = tx - this.rootPos.x;
            this.rootPos.x = expDamp(this.rootPos.x, tx, 3.2, dt);
            this.rootPos.y = expDamp(this.rootPos.y, ty, 3.2, dt);
            this.rootPos.z = expDamp(this.rootPos.z, tz, 3.2, dt);
            this.rootYaw = expDamp(this.rootYaw, clamp(vx * 3.8, -0.62, 0.62), 4.5, dt);
        } else if (this.activity === 'meditating') {
            this.rootPos.x = expDamp(this.rootPos.x, 0, 4, dt);
            this.rootPos.y = expDamp(this.rootPos.y, 0.24 + Math.sin(t * 1.45) * 0.045, 5, dt);
            this.rootPos.z = expDamp(this.rootPos.z, 0.14, 4, dt);
            this.rootYaw = expDamp(this.rootYaw, 0, 5, dt);
        } else if (this.activity === 'sleeping') {
            this.rootPos.x = expDamp(this.rootPos.x, -0.32, 4, dt);
            this.rootPos.y = expDamp(this.rootPos.y, 0.74 + Math.sin(t * 1.1) * 0.02, 4, dt);
            this.rootPos.z = expDamp(this.rootPos.z, 0.14, 4, dt);
            this.rootYaw = expDamp(this.rootYaw, 0.08, 4, dt);
        } else if (this.activity === 'dancing') {
            const swayX = Math.sin(t * 1.9) * 0.42;
            this.rootPos.x = expDamp(this.rootPos.x, swayX, 4.5, dt);
            this.rootPos.y = expDamp(this.rootPos.y, Math.abs(Math.sin(t * 3.8)) * 0.035, 7, dt);
            this.rootPos.z = expDamp(this.rootPos.z, 0.08, 4, dt);
            this.rootYaw = expDamp(this.rootYaw, Math.sin(t * 1.9) * 0.32, 5, dt);
        } else {
            const driftX = this.phase === 'speaking' ? Math.sin(t * 0.55) * 0.05 : 0;
            this.rootPos.x = expDamp(this.rootPos.x, driftX, 3.5, dt);
            this.rootPos.y = expDamp(this.rootPos.y, 0, 5, dt);
            this.rootPos.z = expDamp(this.rootPos.z, 0.1, 4, dt);
            this.rootYaw = expDamp(this.rootYaw, this.pointer.x * 0.12, 4, dt);
        }

        if (this.avatarGroup) {
            this.avatarGroup.position.copy(this.rootPos);
            this.avatarGroup.rotation.y = this.rootYaw;
        }

        const safeDt = Math.max(dt, 0.001);
        this.rootVel.subVectors(this.rootPos, this.prevRootPos).divideScalar(safeDt);
    }

    _updateBodyPoses(dt, vocal) {
        const t = this.elapsed;
        const isWalking = this.activity === 'walking' && this.walkPauseTimer <= 0;
        const isDancing = this.activity === 'dancing';

        if (this.mixer && ((isWalking && this.walkAction) || (isDancing && this.danceAction))) {
            this.walkWeight = expDamp(this.walkWeight, isWalking && this.walkAction ? 1 : 0, 8.0, dt);
            this.danceWeight = expDamp(this.danceWeight, isDancing && this.danceAction ? 1 : 0, 7.0, dt);
            if (this.walkAction) this.walkAction.setEffectiveWeight(this.walkWeight);
            if (this.danceAction) this.danceAction.setEffectiveWeight(this.danceWeight);
            this.mixer.update(dt);
            this._setBoneOffset('Head', -this.pointer.y * 0.12, this.pointer.x * 0.18, 0, 0.45, 5, dt);
            return;
        }

        this.walkWeight = 0;
        this.danceWeight = 0;
        if (this.bones.Hips && this.bindPositions.Hips) {
            this.bones.Hips.position.lerp(this.bindPositions.Hips, 1 - Math.exp(-8 * dt));
        }

        const breath = Math.sin(t * 2.1);

        if (this.activity === 'meditating') {
            this._setBoneOffset('Hips', -0.04, 0, 0, 1, 6, dt);
            this._setBoneOffset('Spine', 0.04, 0, 0, 1, 6, dt);
            this._setBoneOffset('Spine1', 0.02 + breath * 0.015, 0, 0, 1, 6, dt);
            this._setBoneOffset('Spine2', 0.02 + breath * 0.018, 0, 0, 1, 6, dt);
            this._setBoneOffset('Neck', 0.04, 0, 0, 1, 6, dt);
            this._setBoneOffset('Head', 0.08, Math.sin(t * 0.45) * 0.04, 0, 1, 5, dt);

            // Downward-sloped seated Padmasana thighs so the saree drapes over her lap without opening upward
            this._aimLimbChain('LeftUpLeg', 'LeftLeg', [0.64, -0.34, 0.68], [-0.82, -0.30, 0.48], 6.5, dt);
            this._aimLimbChain('RightUpLeg', 'RightLeg', [-0.64, -0.34, 0.68], [0.82, -0.30, 0.48], 6.5, dt);
            this._aimLimbChain('LeftArm', 'LeftForeArm', [0.42, -0.74, 0.52], [-0.10, -0.32, 0.94], 6.5, dt);
            this._aimLimbChain('RightArm', 'RightForeArm', [-0.42, -0.74, 0.52], [0.10, -0.32, 0.94], 6.5, dt);
            return;
        }

        if (this.activity === 'flying') {
            const bank = clamp(-this.rootVel.x * 0.24, -0.36, 0.36);
            this._setBoneOffset('Hips', 0.64, 0, bank, 1, 6, dt);
            this._setBoneOffset('Spine', -0.18, 0, 0, 1, 6, dt);
            this._setBoneOffset('Spine1', -0.16, 0, 0, 1, 6, dt);
            this._setBoneOffset('Spine2', -0.14 + breath * 0.02, 0, 0, 1, 6, dt);
            this._setBoneOffset('Neck', -0.26, 0, 0, 1, 6, dt);
            this._setBoneOffset('Head', -0.32, this.pointer.x * 0.2, -bank * 0.5, 1, 6, dt);

            const legWave = Math.sin(t * 2.4) * 0.08;
            this._aimLimbChain('LeftUpLeg', 'LeftLeg', [0.06, -0.94, -0.30 + legWave], [0.04, -0.88, -0.46 + legWave], 6.5, dt);
            this._aimLimbChain('RightUpLeg', 'RightLeg', [-0.06, -0.92, -0.36 - legWave], [-0.04, -0.84, -0.52 - legWave], 6.5, dt);

            const flap = Math.sin(t * 2.8) * 0.10;
            this._aimLimbChain('LeftArm', 'LeftForeArm', [0.68, -0.52 + flap, -0.50], [0.58, -0.48 + flap, -0.65], 6.5, dt);
            this._aimLimbChain('RightArm', 'RightForeArm', [-0.68, -0.52 - flap, -0.50], [-0.58, -0.48 - flap, -0.65], 6.5, dt);
            return;
        }

        if (this.activity === 'sleeping') {
            const slowBreath = Math.sin(t * 1.15);
            this._setBoneOffset('Hips', -0.04, 0, 1.48, 1, 5, dt);
            this._setBoneOffset('Spine', 0.08, 0.05, 0.04, 1, 5, dt);
            this._setBoneOffset('Spine1', 0.06 + slowBreath * 0.025, 0, 0, 1, 5, dt);
            this._setBoneOffset('Spine2', 0.05 + slowBreath * 0.028, 0, 0, 1, 5, dt);
            this._setBoneOffset('Neck', 0.10, 0.05, -0.1, 1, 5, dt);
            this._setBoneOffset('Head', 0.14, 0.14, -0.14, 1, 5, dt);

            this._aimLimbChain('LeftUpLeg', 'LeftLeg', [0.08, -0.86, 0.48], [0.04, -0.86, -0.48], 5.5, dt);
            this._aimLimbChain('RightUpLeg', 'RightLeg', [-0.05, -0.94, 0.32], [-0.02, -0.94, -0.32], 5.5, dt);
            this._aimLimbChain('LeftArm', 'LeftForeArm', [0.22, -0.88, 0.42], [-0.45, 0.32, 0.82], 5.5, dt);
            this._aimLimbChain('RightArm', 'RightForeArm', [-0.25, -0.90, 0.34], [0.22, -0.52, 0.82], 5.5, dt);
            return;
        }

        if (this.activity === 'makeup') {
            const lookCycle = Math.sin(t * 0.95);
            const dab = Math.sin(t * 3.8) * 0.10;
            this._setBoneOffset('Hips', 0, lookCycle * 0.05, 0.02, 1, 6, dt);
            this._setBoneOffset('Spine', 0.02, 0, 0, 1, 6, dt);
            this._setBoneOffset('Spine2', 0.02 + breath * 0.012, lookCycle * 0.06, 0, 1, 6, dt);
            this._setBoneOffset('Neck', 0.03, lookCycle * 0.08, 0, 1, 6, dt);
            this._setBoneOffset('Head', 0.06, 0.10 + lookCycle * 0.16, lookCycle * 0.05, 1, 6, dt);

            this._aimLimbChain('LeftUpLeg', 'LeftLeg', [0.03, -0.99, 0.04], [0.02, -0.99, -0.05], 6, dt);
            this._aimLimbChain('RightUpLeg', 'RightLeg', [-0.03, -0.99, -0.02], [-0.02, -0.99, -0.04], 6, dt);

            this._aimLimbChain('LeftArm', 'LeftForeArm', [0.28, -0.52, 0.80], [-0.14, 0.86, 0.48], 7.5, dt);
            this._aimLimbChain('RightArm', 'RightForeArm', [-0.28, -0.48, 0.82], [0.18 + dab, 0.88 + Math.abs(dab) * 0.3, 0.42], 7.5, dt);
            return;
        }

        if (this.activity === 'eating') {
            const phaseT = t % 3.6;
            const lift = phaseT < 1.1 ? phaseT / 1.1 : (phaseT < 2.2 ? 1.0 : Math.max(0, 1 - (phaseT - 2.2) / 0.7));
            this._eatPhaseLift = lift;
            this._isChewing = phaseT >= 1.9 && phaseT < 3.4;

            this._setBoneOffset('Hips', 0, 0, 0.02, 1, 6, dt);
            this._setBoneOffset('Spine', 0.03, 0, 0, 1, 6, dt);
            this._setBoneOffset('Spine2', 0.04 + breath * 0.012, 0, 0, 1, 6, dt);
            this._setBoneOffset('Head', 0.12 - lift * 0.1, 0.04, 0, 1, 6, dt);

            this._aimLimbChain('LeftUpLeg', 'LeftLeg', [0.03, -0.99, 0.03], [0.02, -0.99, -0.04], 6, dt);
            this._aimLimbChain('RightUpLeg', 'RightLeg', [-0.03, -0.99, 0.02], [-0.02, -0.99, -0.04], 6, dt);

            this._aimLimbChain('LeftArm', 'LeftForeArm', [0.24, -0.66, 0.70], [-0.42, 0.38, 0.82], 7.5, dt);
            this._aimLimbChain(
                'RightArm',
                'RightForeArm',
                [-0.24, -0.62 + lift * 0.16, 0.74],
                [lerp(0.42, 0.24, lift), lerp(0.32, 0.84, lift), lerp(0.84, 0.48, lift)],
                8.0,
                dt
            );
            return;
        }

        const speakingEnergy = this.phase === 'speaking' ? clamp(vocal.level * 1.4, 0.2, 1.0) : 0;
        const listeningTilt = this.phase === 'listening' ? 0.07 : 0;
        const sway = Math.sin(t * 0.85) * 0.025;

        this._setBoneOffset('Hips', 0, Math.sin(t * 0.6) * 0.04, sway, 1, 6, dt);
        this._setBoneOffset('Spine', 0.02, 0, -sway * 0.4, 1, 6, dt);
        this._setBoneOffset('Spine1', 0.015 + breath * 0.014, 0, 0, 1, 6, dt);
        this._setBoneOffset('Spine2', 0.02 + breath * 0.018, 0, 0, 1, 6, dt);
        this._setBoneOffset('Neck', 0.02, this.pointer.x * 0.08, listeningTilt * 0.5, 1, 6, dt);

        const speakNod = speakingEnergy * Math.sin(t * 5.2) * 0.055;
        this._setBoneOffset(
            'Head',
            0.03 - this.pointer.y * 0.13 + speakNod,
            this.pointer.x * 0.20 + Math.sin(t * 0.5) * 0.04,
            listeningTilt + Math.sin(t * 1.3) * speakingEnergy * 0.04,
            1,
            6.5,
            dt
        );

        this._aimLimbChain('LeftUpLeg', 'LeftLeg', [0.03, -0.99, 0.03], [0.02, -0.99, -0.04], 6, dt);
        this._aimLimbChain('RightUpLeg', 'RightLeg', [-0.03, -0.99, -0.02], [-0.02, -0.99, -0.04], 6, dt);

        const g1 = speakingEnergy * Math.sin(t * 3.1) * 0.28;
        const g2 = speakingEnergy * Math.cos(t * 2.4) * 0.24;
        this._aimLimbChain(
            'LeftArm',
            'LeftForeArm',
            [0.24, -0.94 + speakingEnergy * 0.22, 0.16 + speakingEnergy * 0.38],
            [0.12 - speakingEnergy * 0.36, -0.82 + speakingEnergy * 0.92 + g2 * 0.4, 0.52 + speakingEnergy * 0.4],
            6.5,
            dt
        );
        this._aimLimbChain(
            'RightArm',
            'RightForeArm',
            [-0.24, -0.94 + speakingEnergy * 0.22, 0.16 + speakingEnergy * 0.38],
            [-0.12 + speakingEnergy * 0.36, -0.82 + speakingEnergy * 0.92 + g1 * 0.4, 0.52 + speakingEnergy * 0.4],
            6.5,
            dt
        );
    }

    _updateFaceEyesAndLipSync(dt, vocal) {
        const t = this.elapsed;

        if (this.activity === 'sleeping') {
            this.blinkAmount = expDamp(this.blinkAmount, 0.98, 6, dt);
        } else if (this.activity === 'meditating') {
            this.blinkAmount = expDamp(this.blinkAmount, 0.68, 5, dt);
        } else {
            this.blinkTimer -= dt;
            if (this.blinkTimer <= 0 && this.blinkPhase === 0) {
                this.blinkPhase = 1;
                this.blinkTimer = 2.6 + Math.random() * 2.9;
            }
            if (this.blinkPhase === 1) {
                this.blinkAmount = Math.min(1, this.blinkAmount + dt * 13);
                if (this.blinkAmount >= 0.99) this.blinkPhase = 2;
            } else if (this.blinkPhase === 2) {
                this.blinkAmount = Math.max(0, this.blinkAmount - dt * 9.5);
                if (this.blinkAmount <= 0.01) this.blinkPhase = 0;
            } else {
                this.blinkAmount = expDamp(this.blinkAmount, 0, 10, dt);
            }
        }

        // Drive Head_Mesh, EyeAO_Mesh, Eyelash_Mesh, AND Eye_Mesh cleanly in unison
        this._setMorph('eyeBlinkLeft', this.blinkAmount);
        this._setMorph('eyeBlinkRight', this.blinkAmount);
        this._setMorph('eyesClosed', this.blinkAmount);

        const saccadeX = Math.sin(t * 1.9) * 0.018;
        const saccadeY = Math.cos(t * 2.7) * 0.012;
        const gazeX = (this.activity === 'sleeping' || this.activity === 'meditating') ? 0 : this.pointer.x * 0.14 + saccadeX;
        const gazeY = (this.activity === 'sleeping' || this.activity === 'meditating') ? 0.08 : -this.pointer.y * 0.10 + saccadeY;
        this._setBoneOffset('LeftEye', gazeY, gazeX, 0, 1, 12, dt);
        this._setBoneOffset('RightEye', gazeY, gazeX, 0, 1, 12, dt);

        // Also update Avaturn Eye_Mesh gaze morphs subtly for sharp iris parallax
        this._setMorph('eyeLookInLeft', clamp(-gazeX * 1.8, 0, 0.5));
        this._setMorph('eyeLookOutLeft', clamp(gazeX * 1.8, 0, 0.5));
        this._setMorph('eyeLookOutRight', clamp(-gazeX * 1.8, 0, 0.5));
        this._setMorph('eyeLookInRight', clamp(gazeX * 1.8, 0, 0.5));

        let targetJaw = 0;
        let vAA = 0;
        let vO = 0;
        let vE = 0;
        let vI = 0;
        let vU = 0;
        let vPP = 0;

        if (this.phase === 'speaking') {
            const level = clamp(vocal.level || 0, 0, 1);
            const open = clamp(vocal.open || level, 0, 1);
            const width = clamp(vocal.width || 0.5, 0, 1);
            const syll = (Math.sin(t * 14.5) + 1) * 0.5;
            targetJaw = clamp(open * 0.58, 0.02, 0.68);
            if (level < 0.08) {
                vPP = 0.42;
            } else if (width > 0.62) {
                vE = open * (0.42 + 0.32 * syll);
                vI = open * 0.32;
            } else if (width < 0.36) {
                vO = open * 0.52;
                vU = open * 0.30;
            } else {
                vAA = open * (0.52 + 0.28 * syll);
                vO = open * 0.22 * (1 - syll);
            }
        } else if (this.activity === 'eating' && this._isChewing) {
            const chew = (Math.sin(t * 7.8) + 1) * 0.5;
            targetJaw = chew * 0.28;
            vAA = chew * 0.16;
            vPP = (1 - chew) * 0.32;
        }

        const rate = 22;
        this.mouthSmooth.jawOpen = expDamp(this.mouthSmooth.jawOpen, targetJaw, rate, dt);
        this.mouthSmooth.viseme_aa = expDamp(this.mouthSmooth.viseme_aa, vAA, rate, dt);
        this.mouthSmooth.viseme_O = expDamp(this.mouthSmooth.viseme_O, vO, rate, dt);
        this.mouthSmooth.viseme_E = expDamp(this.mouthSmooth.viseme_E, vE, rate, dt);
        this.mouthSmooth.viseme_I = expDamp(this.mouthSmooth.viseme_I, vI, rate, dt);
        this.mouthSmooth.viseme_U = expDamp(this.mouthSmooth.viseme_U, vU, rate, dt);
        this.mouthSmooth.viseme_PP = expDamp(this.mouthSmooth.viseme_PP, vPP, rate, dt);

        this._setMorph('jawOpen', this.mouthSmooth.jawOpen);
        this._setMorph('mouthOpen', this.mouthSmooth.jawOpen * 0.72);
        this._setMorph('viseme_aa', this.mouthSmooth.viseme_aa);
        this._setMorph('viseme_O', this.mouthSmooth.viseme_O);
        this._setMorph('viseme_E', this.mouthSmooth.viseme_E);
        this._setMorph('viseme_I', this.mouthSmooth.viseme_I);
        this._setMorph('viseme_U', this.mouthSmooth.viseme_U);
        this._setMorph('viseme_PP', this.mouthSmooth.viseme_PP);

        const smileTarget = this.activity === 'sleeping'
            ? 0.20
            : (this.activity === 'meditating' ? 0.32 : (this.phase === 'speaking' ? 0.26 : 0.22));
        const browTarget = this.phase === 'listening'
            ? 0.20
            : (this.phase === 'speaking' ? clamp((vocal.level || 0) * 0.42, 0, 0.34) : 0.03);

        this._setMorph('mouthSmile', expDamp(this.morphValues.mouthSmile || 0, smileTarget, 5, dt));
        this._setMorph('mouthSmileLeft', expDamp(this.morphValues.mouthSmileLeft || 0, smileTarget * 0.7, 5, dt));
        this._setMorph('mouthSmileRight', expDamp(this.morphValues.mouthSmileRight || 0, smileTarget * 0.7, 5, dt));
        this._setMorph('browInnerUp', expDamp(this.morphValues.browInnerUp || 0, browTarget, 7, dt));
    }

    _updateClothAndHair(dt) {
        if (!this.bones.Spine2 || !this.bones.Head || !this.bones.Hips) return;

        this._colliders[0].center.set(0, 0.05, 0).applyMatrix4(this.bones.Head.matrixWorld);
        this._colliders[1].center.set(0, 0.04, 0.01).applyMatrix4(this.bones.Spine2.matrixWorld);
        this._colliders[2].center.set(0, -0.02, 0).applyMatrix4(this.bones.Hips.matrixWorld);

        const breezeFactor = this.activity === 'flying' ? 2.2 : (this.activity === 'walking' ? 1.4 : 0.8);
        this._windVec.set(
            -this.rootVel.x * 5.0 + Math.sin(this.elapsed * 1.4) * 1.1 * breezeFactor,
            -this.rootVel.y * 2.5 + (this.activity === 'flying' ? 1.3 : 0.15),
            -this.rootVel.z * 5.0 - (this.activity === 'flying' ? 3.0 : 0.85) * breezeFactor
        );

        const shBone = this.bones.LeftShoulder || this.bones.Spine2;
        if (this.palluSim && shBone) {
            this._tempVecA.setFromMatrixPosition(shBone.matrixWorld);
            const sinY = Math.sin(this.rootYaw);
            const cosY = Math.cos(this.rootYaw);
            this.palluSim.step(
                dt,
                (u, _r, out) => {
                    const spread = (u - 0.5) * 0.22;
                    out.set(
                        this._tempVecA.x + cosY * spread - sinY * 0.07,
                        this._tempVecA.y + 0.028 - Math.abs(u - 0.5) * 0.025,
                        this._tempVecA.z - sinY * spread - cosY * 0.07
                    );
                },
                this._windVec,
                this._colliders
            );
        }

        if (this.hairSim) {
            this.hairSim.step(dt, this._windVec, this._colliders);
        }

        if (this.leftJhumka && this.rightJhumka) {
            const swingZ = clamp(-this.rootVel.x * 0.32 + Math.sin(this.elapsed * 2.4) * 0.04, -0.35, 0.35);
            const swingX = clamp(this.rootVel.z * 0.32, -0.3, 0.3);
            this.leftJhumka.rotation.set(swingX, 0, swingZ);
            this.rightJhumka.rotation.set(swingX, 0, swingZ);
        }
    }

    _animate() {
        if (this.disposed) return;
        this._rafId = requestAnimationFrame(this._animate);

        const dt = Math.min(this.clock.getDelta(), 0.05);
        this.elapsed += dt;

        if (this.ready) {
            const vocal = window.SandhyaVoice && typeof window.SandhyaVoice.getVocalArticulation === 'function'
                ? window.SandhyaVoice.getVocalArticulation()
                : { level: 0, open: 0, width: 0.5 };

            this._updateAutonomousLife(dt);
            this._updatePropsVisibility();
            this._updateLocomotionAndRoot(dt);
            this._updateBodyPoses(dt, vocal);
            this._updateFaceEyesAndLipSync(dt, vocal);
            this.avatarRoot.updateMatrixWorld(true);
            this._updateClothAndHair(dt);
            if (this.container) {
                this.container.dataset.ready = 'true';
                this.container.dataset.activity = this.activity;
                this.container.dataset.posX = this.rootPos.x.toFixed(2);
                this.container.dataset.posY = this.rootPos.y.toFixed(2);
            }
        }

        this.renderer.render(this.scene, this.camera);
    }

    dispose() {
        this.disposed = true;
        if (this._rafId) cancelAnimationFrame(this._rafId);
        if (this._resizeObserver) this._resizeObserver.disconnect();
        if (this.renderer) this.renderer.dispose();
    }
}

function smoothStep(x, edge0, edge1) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
}

function initSandhya3D() {
    const stage = document.getElementById('sandhya3dStage');
    if (!stage) return;
    const engine = new Sandhya3DEngine(stage);
    window.Sandhya3D = engine;
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSandhya3D);
} else {
    initSandhya3D();
}
