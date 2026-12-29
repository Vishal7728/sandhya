import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SITUATION_EXPRESSIONS, SITUATION_BY_ID, matchSituationExpression } from './situation-expressions.js';

const MODEL_URL = '/vendor/3d/talkinghead/avatars/avaturn.glb';
const WALK_FBX_URL = '/vendor/3d/talkinghead/animations/walking.fbx';
const DANCE_FBX_URL = '/vendor/3d/talkinghead/animations/dance.fbx';

const EMOTION_PROFILES = {
    calm:       { baseMood: 'calm',       smile: -0.22, browRaise: -0.04, browAsym:  0.00, browFurrow: 0.06, eyeOpen: -0.06, cheekLift: 0.00, lipPurse: 0.00, wink: 0.0, mouthOpenRest: 0.00, mouthWideRest:  0.00, tilt:  0.000, yaw:  0.00, pitch:  0.00, ledColor: [0.42, 0.80, 1.00], ledMix: 0.34, ledSpeed: 0.75, ledPattern: 0 },
    warm:       { baseMood: 'warm',       smile:  0.30, browRaise:  0.14, browAsym:  0.04, browFurrow: 0.00, eyeOpen:  0.06, cheekLift: 0.30, lipPurse: 0.00, wink: 0.0, mouthOpenRest: 0.00, mouthWideRest:  0.00, tilt:  0.016, yaw:  0.00, pitch:  0.00, ledColor: [1.00, 0.76, 0.42], ledMix: 0.48, ledSpeed: 1.00, ledPattern: 0 },
    happy:      { baseMood: 'happy',      smile:  0.78, browRaise:  0.30, browAsym:  0.06, browFurrow: 0.00, eyeOpen: -0.16, cheekLift: 0.85, lipPurse: 0.00, wink: 0.0, mouthOpenRest: 0.00, mouthWideRest:  0.12, tilt:  0.024, yaw:  0.04, pitch: -0.02, ledColor: [1.00, 0.64, 0.44], ledMix: 0.64, ledSpeed: 1.35, ledPattern: 1 },
    playful:    { baseMood: 'playful',    smile:  0.58, browRaise:  0.24, browAsym:  0.58, browFurrow: 0.00, eyeOpen:  0.10, cheekLift: 0.60, lipPurse: 0.08, wink: 0.0, mouthOpenRest: 0.00, mouthWideRest:  0.06, tilt:  0.038, yaw:  0.10, pitch: -0.02, ledColor: [1.00, 0.40, 0.78], ledMix: 0.66, ledSpeed: 1.45, ledPattern: 1 },
    curious:    { baseMood: 'curious',    smile: -0.08, browRaise:  0.50, browAsym:  0.68, browFurrow: 0.00, eyeOpen:  0.42, cheekLift: 0.05, lipPurse: 0.06, wink: 0.0, mouthOpenRest: 0.00, mouthWideRest: -0.06, tilt:  0.040, yaw:  0.12, pitch: -0.04, ledColor: [0.18, 0.96, 1.00], ledMix: 0.66, ledSpeed: 1.25, ledPattern: 2 },
    thoughtful: { baseMood: 'thoughtful', smile: -0.34, browRaise: -0.14, browAsym: -0.24, browFurrow: 0.48, eyeOpen: -0.12, cheekLift: 0.00, lipPurse: 0.18, wink: 0.0, mouthOpenRest: 0.00, mouthWideRest: -0.10, tilt: -0.028, yaw:  0.22, pitch: -0.10, ledColor: [0.54, 0.46, 1.00], ledMix: 0.62, ledSpeed: 0.80, ledPattern: 0 },
    focused:    { baseMood: 'focused',    smile: -0.40, browRaise: -0.20, browAsym:  0.00, browFurrow: 0.64, eyeOpen:  0.16, cheekLift: 0.00, lipPurse: 0.14, wink: 0.0, mouthOpenRest: 0.00, mouthWideRest: -0.08, tilt: -0.014, yaw:  0.00, pitch:  0.03, ledColor: [0.24, 0.66, 1.00], ledMix: 0.60, ledSpeed: 0.95, ledPattern: 0 },
    empathetic: { baseMood: 'empathetic', smile: -0.18, browRaise:  0.24, browAsym:  0.12, browFurrow: 0.48, eyeOpen:  0.04, cheekLift: 0.10, lipPurse: 0.08, wink: 0.0, mouthOpenRest: 0.00, mouthWideRest: -0.05, tilt:  0.030, yaw: -0.06, pitch:  0.04, ledColor: [0.86, 0.52, 1.00], ledMix: 0.62, ledSpeed: 0.78, ledPattern: 0 },
    concerned:  { baseMood: 'concerned',  smile: -0.58, browRaise:  0.10, browAsym: -0.16, browFurrow: 0.76, eyeOpen:  0.20, cheekLift: 0.00, lipPurse: 0.22, wink: 0.0, mouthOpenRest: 0.00, mouthWideRest: -0.12, tilt: -0.022, yaw: -0.04, pitch:  0.04, ledColor: [1.00, 0.44, 0.34], ledMix: 0.66, ledSpeed: 1.30, ledPattern: 2 },
    surprised:  { baseMood: 'surprised',  smile: -0.10, browRaise:  0.86, browAsym:  0.10, browFurrow: 0.00, eyeOpen:  0.84, cheekLift: 0.10, lipPurse: 0.34, wink: 0.0, mouthOpenRest: 0.14, mouthWideRest: -0.36, tilt: -0.015, yaw:  0.00, pitch: -0.06, ledColor: [0.56, 0.98, 1.00], ledMix: 0.76, ledSpeed: 1.65, ledPattern: 2 },
};

const MOOD_DEFAULT_SITUATION = {
    calm: 'calm_neutral',
    warm: 'warm_welcome',
    happy: 'proud_achievement',
    playful: 'playful_tease',
    curious: 'raised_brow_question',
    thoughtful: 'deep_philosophy',
    focused: 'deep_concentration',
    empathetic: 'vulnerable_listening',
    concerned: 'serious_bad_news',
    surprised: 'wow_shock',
};

const IDLE_MOOD_POOL = [
    { id: 'calm_neutral', weight: 0.34, intensity: 0.76 },
    { id: 'deep_philosophy', weight: 0.20, intensity: 0.70 },
    { id: 'raised_brow_question', weight: 0.18, intensity: 0.68 },
    { id: 'attentive_waiting', weight: 0.14, intensity: 0.72 },
    { id: 'warm_welcome', weight: 0.09, intensity: 0.56 },
    { id: 'playful_tease', weight: 0.05, intensity: 0.58 },
];

function createSoftLedSpriteTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0.0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.78)');
    g.addColorStop(0.62, 'rgba(255,255,255,0.18)');
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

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

function smoothStep(x, edge0, edge1) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
}

function createWovenSilkTextures() {
    const size = 1024;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const ctx = colorCanvas.getContext('2d');

    // Deep rich matte-velvet crimson-maroon Banarasi silk
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#620713');
    grad.addColorStop(0.5, '#860c1d');
    grad.addColorStop(1, '#580611');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Fine handloom crepe/georgette weave texture (softens glare and reads like real cloth)
    for (let y = 0; y < size; y += 2) {
        ctx.fillStyle = (y % 4 === 0) ? 'rgba(255, 200, 145, 0.028)' : 'rgba(18, 0, 4, 0.055)';
        ctx.fillRect(0, y, size, 1);
    }
    for (let x = 0; x < size; x += 3) {
        ctx.fillStyle = 'rgba(255, 210, 165, 0.018)';
        ctx.fillRect(x, 0, 1, size);
    }

    // Subtle soft vertical shadow modulation for rich silk depth
    for (let x = 0; x < size; x += 64) {
        const gFold = ctx.createLinearGradient(x, 0, x + 64, 0);
        gFold.addColorStop(0, 'rgba(0,0,0,0.08)');
        gFold.addColorStop(0.5, 'rgba(255,190,140,0.03)');
        gFold.addColorStop(1, 'rgba(0,0,0,0.08)');
        ctx.fillStyle = gFold;
        ctx.fillRect(x, 0, 64, size);
    }

    // Delicate fine antique-gold butti dots
    ctx.fillStyle = 'rgba(222, 174, 78, 0.36)';
    for (let y = 52; y < size - 110; y += 76) {
        for (let x = 36; x < size; x += 76) {
            const ox = x + ((Math.round(y / 76)) % 2) * 38;
            ctx.beginPath();
            ctx.moveTo(ox, y - 6);
            ctx.lineTo(ox + 4, y);
            ctx.lineTo(ox, y + 6);
            ctx.lineTo(ox - 4, y);
            ctx.closePath();
            ctx.fill();
        }
    }

    // Refined slender Banarasi antique-gold zari ankle border (UV v = 0..0.075)
    const borderH = 74;
    const zGrad = ctx.createLinearGradient(0, size - borderH, 0, size);
    zGrad.addColorStop(0, '#78490e');
    zGrad.addColorStop(0.14, '#e4ba58');
    zGrad.addColorStop(0.32, '#9e6819');
    zGrad.addColorStop(0.65, '#edd07c');
    zGrad.addColorStop(0.88, '#8a5512');
    zGrad.addColorStop(1, '#683f0c');
    ctx.fillStyle = zGrad;
    ctx.fillRect(0, size - borderH, size, borderH);

    // Fine traditional temple & vine motif inside zari border
    ctx.strokeStyle = '#5a0712';
    ctx.lineWidth = 2.2;
    for (let x = 0; x < size; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x + 14, size - borderH + 12);
        ctx.lineTo(x + 25, size - borderH * 0.52);
        ctx.lineTo(x + 14, size - 12);
        ctx.lineTo(x + 3, size - borderH * 0.52);
        ctx.closePath();
        ctx.stroke();
    }

    // Matching Choli Blouse texture (deep crimson silk with delicate gold trim along v=0 hem/cuff)
    const choliCanvas = document.createElement('canvas');
    choliCanvas.width = 512;
    choliCanvas.height = 512;
    const cCtx = choliCanvas.getContext('2d');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 2) {
        cCtx.fillStyle = (y % 4 === 0) ? 'rgba(255, 200, 145, 0.03)' : 'rgba(18, 0, 4, 0.05)';
        cCtx.fillRect(0, y, 512, 1);
    }
    const trimH = 26;
    cCtx.fillStyle = '#d4a346';
    cCtx.fillRect(0, 512 - trimH, 512, trimH);
    cCtx.fillStyle = '#580611';
    cCtx.fillRect(0, 512 - trimH, 512, 4);

    // Soft silk Pallu texture (fine gold zari trim along BOTH edges)
    const palluCanvas = document.createElement('canvas');
    palluCanvas.width = 512;
    palluCanvas.height = 512;
    const pCtx = palluCanvas.getContext('2d');
    pCtx.fillStyle = grad;
    pCtx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 2) {
        pCtx.fillStyle = (y % 4 === 0) ? 'rgba(255, 200, 145, 0.025)' : 'rgba(18, 0, 4, 0.045)';
        pCtx.fillRect(0, y, 512, 1);
    }
    for (let y = 32; y < 512; y += 52) {
        for (let x = 84; x < 430; x += 64) {
            pCtx.fillStyle = 'rgba(222, 174, 78, 0.34)';
            pCtx.beginPath();
            pCtx.arc(x, y, 2.8, 0, Math.PI * 2);
            pCtx.fill();
        }
    }
    const edgeW = 34;
    const edgeGrad = pCtx.createLinearGradient(0, 0, edgeW, 0);
    edgeGrad.addColorStop(0, '#7c4c10');
    edgeGrad.addColorStop(0.5, '#e8bf60');
    edgeGrad.addColorStop(1, '#75470e');
    pCtx.fillStyle = edgeGrad;
    pCtx.fillRect(0, 0, edgeW, 512);
    pCtx.fillRect(512 - edgeW, 0, edgeW, 512);
    pCtx.fillRect(0, 512 - 42, 512, 42);

    // Woven silk micro-bump map
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = 512;
    bumpCanvas.height = 512;
    const bCtx = bumpCanvas.getContext('2d');
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 2) {
        bCtx.fillStyle = (y % 4 === 0) ? '#9e9e9e' : '#626262';
        bCtx.fillRect(0, y, 512, 1);
    }
    for (let x = 0; x < 512; x += 2) {
        bCtx.fillStyle = (x % 4 === 0) ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
        bCtx.fillRect(x, 0, 1, 512);
    }

    // Matte silk roughness map (high ~0.78 across silk, metallic satin ~0.38 on gold zari)
    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d');
    rCtx.fillStyle = '#c8c8c8';
    rCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#5c5c5c';
    rCtx.fillRect(0, size - borderH, size, borderH);

    const map = new THREE.CanvasTexture(colorCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 4;

    const choliMap = new THREE.CanvasTexture(choliCanvas);
    choliMap.colorSpace = THREE.SRGBColorSpace;
    choliMap.wrapS = THREE.RepeatWrapping;
    choliMap.wrapT = THREE.ClampToEdgeWrapping;
    choliMap.anisotropy = 4;

    const palluMap = new THREE.CanvasTexture(palluCanvas);
    palluMap.colorSpace = THREE.SRGBColorSpace;
    palluMap.wrapS = THREE.ClampToEdgeWrapping;
    palluMap.wrapT = THREE.ClampToEdgeWrapping;
    palluMap.anisotropy = 4;

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(4, 4);

    const roughnessMap = new THREE.CanvasTexture(roughCanvas);
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;

    return { map, choliMap, palluMap, bumpMap, roughnessMap };
}

class VerletClothRibbon {
    constructor({ cols, rows, width, length, material, stiffness = 5, damping = 0.96, gravity = -5.6 }) {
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
                this.pos[p + 1] = this._tmpA.y - r * this.dyRest * 0.9;
                this.pos[p + 2] = this._tmpA.z - r * 0.012;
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
            const wave = Math.sin(now * 2.5 + r * 0.65 + (i % this.cols) * 0.5) * 0.42;

            this.pos[p] = x + vx + (windVec.x + wave * 0.4) * rowFactor * dtSq;
            this.pos[p + 1] = y + vy + (this.gravity + windVec.y * rowFactor) * dtSq;
            this.pos[p + 2] = z + vz + (windVec.z + Math.cos(now * 2.1 + r * 0.5) * 0.3) * rowFactor * dtSq;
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

/**
 * Alpha-textured silky hair wisps anchored behind Avaturn's hair cards using its real strand alpha map.
 */
class VerletHairSystem {
    constructor(scene, headBone, bindHeadWorldQuatInv, hairCardTexture) {
        this.headBone = headBone;
        this.bindHeadWorldQuatInv = bindHeadWorldQuatInv || new THREE.Quaternion();
        this.strands = [];
        this.segments = 10;
        this.segLen = 0.042;

        const hairMat = new THREE.MeshStandardMaterial({
            color: '#2b1b14',
            map: hairCardTexture || null,
            alphaTest: hairCardTexture ? 0.25 : 0.0,
            transparent: Boolean(hairCardTexture),
            roughness: 0.52,
            metalness: 0.05,
            side: THREE.DoubleSide
        });

        const count = 14;
        for (let i = 0; i < count; i++) {
            const frac = (i / (count - 1)) * 2 - 1;
            const angle = frac * 0.92;
            const localRoot = new THREE.Vector3(
                Math.sin(angle) * 0.075,
                -0.02 - Math.abs(frac) * 0.02,
                -0.070 - Math.cos(angle) * 0.032
            );
            const width = 0.044 + (1 - Math.abs(frac)) * 0.018;
            const geom = new THREE.PlaneGeometry(width, this.segLen * (this.segments - 1), 1, this.segments - 1);
            // Sample clean center hair-card column from av_17.png if available
            if (hairCardTexture) {
                const uv = geom.attributes.uv;
                const uMin = 0.65;
                const uMax = 0.80;
                for (let vi = 0; vi < uv.count; vi++) {
                    uv.setXY(vi, lerp(uMin, uMax, uv.getX(vi)), uv.getY(vi) * 0.42 + 0.56);
                }
            }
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
            this._wSide.set(Math.cos(s.frac * 0.8), 0, -Math.sin(s.frac * 0.8) * 0.3)
                .applyQuaternion(this._headDeltaQuat)
                .normalize()
                .multiplyScalar(s.width * 0.5);

            if (!s.initialized) {
                for (let k = 0; k < this.segments; k++) {
                    const p = k * 3;
                    s.pts[p] = this._wRoot.x + s.frac * 0.012 * k;
                    s.pts[p + 1] = this._wRoot.y - k * this.segLen;
                    s.pts[p + 2] = this._wRoot.z - 0.01 * k;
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
                const vx = (x - s.prev[p]) * 0.95;
                const vy = (y - s.prev[p + 1]) * 0.95;
                const vz = (z - s.prev[p + 2]) * 0.95;
                s.prev[p] = x;
                s.prev[p + 1] = y;
                s.prev[p + 2] = z;

                const waveX = Math.sin(now * 2.2 + k * 0.65 + sIdx * 0.7) * 0.28;
                const waveZ = Math.cos(now * 1.9 + k * 0.55 + sIdx * 0.5) * 0.24;
                const tFrac = k / (this.segments - 1);
                s.pts[p] = x + vx + (windVec.x * tFrac + waveX * tFrac) * dtSq;
                s.pts[p + 1] = y + vy + (-6.8 + windVec.y * tFrac) * dtSq;
                s.pts[p + 2] = z + vz + (windVec.z * tFrac + waveZ * tFrac - 0.4) * dtSq;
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
                const taper = 1 - (k / (this.segments - 1)) * 0.55;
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

        this.autoIdx = -1;
        this.autoNextSwitchAt = 3.2;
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
        this.lotusBlend = 0;

        // Emotional & 100-Situation Expression State (starts in natural calm, NOT perpetual smile)
        this.autoEmotionEnabled = true;
        this.emotion = 'calm';
        this.situationId = 'calm_neutral';
        this.situationLabel = SITUATION_BY_ID.calm_neutral?.label || 'Calm Presence';
        this.emotionIntensity = 0.78;
        this._lastExternalEmotionAt = 0;
        this._nextAutoMoodAt = 5.2;
        this._cameraPreset = 'full';
        this._snapshotMode = false;
        this.expr = {
            smile: -0.22,
            browRaise: -0.04,
            browAsym: 0.0,
            browFurrow: 0.06,
            eyeOpen: -0.06,
            cheekLift: 0.0,
            lipPurse: 0.0,
            winkR: 0.0,
            mouthOpenRest: 0.0,
            mouthWideRest: 0.0,
            tilt: 0.0,
            yaw: 0.0,
            pitch: 0.0,
            ledR: 0.42,
            ledG: 0.80,
            ledB: 1.00,
            ledMix: 0.34,
            ledPulse: 0.16,
            ledSpeed: 0.75,
            ledPattern: 0,
        };
        this._ledColorTmp = new THREE.Color(0.42, 0.80, 1.00);
        this._lastCssLedUpdate = 0;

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
        const next = phase || 'idle';
        const changed = this.phase !== next;
        this.phase = next;
        if (this.phase !== 'idle' && this.activity === 'sleeping') {
            this.activity = 'idle';
        }
        if (changed) {
            if (next === 'listening') {
                this._setInternalEmotion('attentive_waiting', 0.74);
            } else if (next === 'hearing') {
                this._setInternalEmotion('raised_brow_question', 0.78);
            } else if (next === 'verifying') {
                this._setInternalEmotion('deep_concentration', 0.82);
            } else if (next === 'executing') {
                this._setInternalEmotion('confident_ready', 0.80);
            } else if (next === 'rejected') {
                this._setInternalEmotion('serious_bad_news', 0.90);
            } else if (next === 'speaking') {
                this.expr.ledPulse = Math.max(this.expr.ledPulse, 0.58);
            } else if (next === 'idle') {
                this._nextAutoMoodAt = this.elapsed + 3.2 + Math.random() * 2.5;
            }
        }
    }

    _getActiveProfile() {
        return SITUATION_BY_ID[this.situationId] || EMOTION_PROFILES[this.emotion] || EMOTION_PROFILES.calm;
    }

    _setInternalEmotion(emotionOrSituationId, intensity = 0.78) {
        const sit = SITUATION_BY_ID[emotionOrSituationId];
        if (sit) {
            const changed = this.situationId !== sit.id;
            this.situationId = sit.id;
            this.situationLabel = sit.label;
            this.emotion = sit.baseMood;
            this.emotionIntensity = clamp(intensity, 0, 1);
            if (changed) {
                this.expr.ledPulse = Math.max(this.expr.ledPulse, 0.88 * this.emotionIntensity);
                this._syncLedCssVars(true);
            }
            return sit;
        }
        const key = EMOTION_PROFILES[emotionOrSituationId] ? emotionOrSituationId : 'calm';
        const defaultId = MOOD_DEFAULT_SITUATION[key] || 'calm_neutral';
        const defaultSit = SITUATION_BY_ID[defaultId] || EMOTION_PROFILES[key];
        const changed = this.emotion !== key || this.situationId !== defaultId;
        this.emotion = key;
        this.situationId = defaultId;
        this.situationLabel = defaultSit?.label || key;
        this.emotionIntensity = clamp(intensity, 0, 1);
        if (changed) {
            this.expr.ledPulse = Math.max(this.expr.ledPulse, 0.84 * this.emotionIntensity);
            this._syncLedCssVars(true);
        }
        return defaultSit;
    }

    setEmotion(emotion, intensity = 0.78) {
        this._lastExternalEmotionAt = performance.now();
        return this._setInternalEmotion(emotion, intensity);
    }

    setSituation(situationId, intensity = 0.86) {
        return this.setEmotion(situationId, intensity);
    }

    reactToText(userText = '', replyText = '', fallbackMood = 'calm', intensity = 0.88) {
        const sit = matchSituationExpression(userText, replyText, fallbackMood);
        this.setSituation(sit.id, intensity);
        return sit;
    }

    matchSituationExpression(userText = '', replyText = '', fallbackMood = 'calm') {
        return matchSituationExpression(userText, replyText, fallbackMood);
    }

    getAllSituations() {
        return SITUATION_EXPRESSIONS;
    }

    setAutoEmotion(enabled) {
        this.autoEmotionEnabled = Boolean(enabled);
    }

    setCameraPreset(preset = 'full') {
        this._cameraPreset = preset;
        if (!this.camera) return;
        if (preset === 'closeup' && this.bones.Head) {
            const pHead = new THREE.Vector3();
            this.bones.Head.getWorldPosition(pHead);
            this.camera.fov = 28;
            this.camera.position.set(pHead.x, pHead.y + 0.04, pHead.z + 1.02);
            this.camera.lookAt(pHead.x, pHead.y - 0.05, pHead.z);
            this.camera.updateProjectionMatrix();
        } else {
            this.camera.fov = 33;
            this.camera.position.set(0, 0.92, 5.72);
            this.camera.lookAt(0, 0.68, 0);
            this.camera.updateProjectionMatrix();
        }
    }

    /** Immediately snap facial morphs, wink, LED lights & render one frame (used by verification suite). */
    snapToSituation(situationId, intensity = 0.88, options = {}) {
        this._snapshotMode = true;
        this.setSituation(situationId, intensity);
        const prof = this._getActiveProfile();
        const ei = this.emotionIntensity;
        const smileScale = prof.smile >= 0 ? ei : (0.62 + 0.38 * ei);
        const e = this.expr;

        e.smile = prof.smile * smileScale;
        e.browRaise = prof.browRaise * ei;
        e.browAsym = (prof.browAsym || 0) * ei;
        e.browFurrow = (prof.browFurrow || 0) * ei;
        e.eyeOpen = (prof.eyeOpen || 0) * ei;
        e.cheekLift = (prof.cheekLift || 0) * ei;
        e.lipPurse = (prof.lipPurse || 0) * ei;
        e.winkR = (prof.wink || 0) * ei;
        e.mouthOpenRest = (prof.mouthOpenRest || 0) * ei;
        e.mouthWideRest = (prof.mouthWideRest || 0) * ei;
        e.tilt = (prof.tilt || 0) * ei;
        e.yaw = (prof.yaw || 0) * ei;
        e.pitch = (prof.pitch || 0) * ei;
        e.ledR = prof.ledColor[0];
        e.ledG = prof.ledColor[1];
        e.ledB = prof.ledColor[2];
        e.ledMix = prof.ledMix * (0.58 + 0.42 * ei);
        e.ledSpeed = prof.ledSpeed || 1.0;
        e.ledPattern = prof.ledPattern || 0;
        e.ledPulse = 0.78;

        // Clear any random active blink so snapshot captures true expression eyes (preserving intentional wink!)
        this.blinkPhase = 0;
        this.blinkAmount = 0;
        this.blinkTimer = 10.0;

        // Optionally simulate speaking mouth openness during verification
        if (options.speakOpen && options.speakOpen > 0) {
            this.mouthSmooth.jawOpen = options.speakOpen;
            this.mouthSmooth.viseme_aa = options.speakOpen * 0.5;
            this.mouthSmooth.viseme_O = 0;
            this.mouthSmooth.viseme_E = 0;
            this.mouthSmooth.viseme_I = 0;
            this.mouthSmooth.viseme_U = 0;
            this.mouthSmooth.viseme_PP = 0;
        } else {
            this.mouthSmooth.jawOpen = 0;
            this.mouthSmooth.viseme_aa = 0;
            this.mouthSmooth.viseme_O = 0;
            this.mouthSmooth.viseme_E = 0;
            this.mouthSmooth.viseme_I = 0;
            this.mouthSmooth.viseme_U = 0;
            this.mouthSmooth.viseme_PP = 0;
        }

        if (this.ready) {
            // Reset root upright for clean face inspection
            if (this._cameraPreset === 'closeup' && this.avatarGroup) {
                this.rootPos.set(0, 0, 0);
                this.rootYaw = e.yaw * 0.35;
                this.avatarGroup.position.set(0, 0, 0);
                this.avatarGroup.rotation.y = this.rootYaw;
                if (this.bones.Neck) {
                    const b = this.bones.Neck;
                    const bind = this.bindQuats.Neck;
                    if (bind) b.quaternion.copy(bind);
                }
                if (this.bones.Head && this.bindQuats.Head) {
                    this._tempEuler.set(e.pitch * 0.9, e.yaw * 0.7, e.tilt * 1.6, 'XYZ');
                    this._tempQuat.setFromEuler(this._tempEuler);
                    this._targetQuat.copy(this.bindParentWorldQuatInvs.Head).multiply(this._tempQuat).multiply(this.bindWorldQuats.Head);
                    this.bones.Head.quaternion.copy(this._targetQuat);
                }
                this.avatarRoot.updateMatrixWorld(true);
                this.setCameraPreset('closeup');
            }
            this._applyExpressionMorphs();
            this._updateLedLighting(0.016, true);
            this.renderer.render(this.scene, this.camera);
        }
        this._snapshotMode = false;
    }

    getExpressionTelemetry() {
        const prof = this._getActiveProfile();
        return {
            emotion: this.emotion,
            situationId: this.situationId,
            label: this.situationLabel,
            intensity: this.emotionIntensity,
            smile: this.expr.smile,
            browRaise: this.expr.browRaise,
            browAsym: this.expr.browAsym,
            browFurrow: this.expr.browFurrow,
            eyeOpen: this.expr.eyeOpen,
            wink: this.expr.winkR,
            ledColor: [this.expr.ledR, this.expr.ledG, this.expr.ledB],
            ledMix: this.expr.ledMix,
            ledHex: this._ledRgbToHex(this.expr.ledR, this.expr.ledG, this.expr.ledB),
            category: prof.category || this.emotion,
        };
    }

    _ledRgbToHex(r, g, b) {
        const toH = (v) => clamp(Math.round(v * 255), 0, 255).toString(16).padStart(2, '0');
        return `#${toH(r)}${toH(g)}${toH(b)}`;
    }

    _syncLedCssVars(force = false) {
        const now = performance.now();
        if (!force && now - this._lastCssLedUpdate < 120) return;
        this._lastCssLedUpdate = now;
        const r = clamp(Math.round(this.expr.ledR * 255), 0, 255);
        const g = clamp(Math.round(this.expr.ledG * 255), 0, 255);
        const b = clamp(Math.round(this.expr.ledB * 255), 0, 255);
        const root = document.documentElement;
        if (root && root.style) {
            root.style.setProperty('--led-mood-rgb', `${r}, ${g}, ${b}`);
            root.style.setProperty('--led-mood-hex', this._ledRgbToHex(this.expr.ledR, this.expr.ledG, this.expr.ledB));
        }
    }

    setActivity(activity, fromVoiceCommand = false) {
        const next = String(activity || 'idle').trim().toLowerCase();
        if (!VALID_ACTIVITIES.has(next)) return false;
        this.activity = next;
        if (fromVoiceCommand) this.manualOverrideUntil = this.elapsed + 16.0;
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
        this.camera = new THREE.PerspectiveCamera(33, w / h, 0.1, 40);
        this.camera.position.set(0, 0.92, 5.72);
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
        this.renderer.toneMappingExposure = 1.02;
        this.renderer.domElement.className = 'sandhya-3d-canvas';

        this.container.innerHTML = '';
        this.container.appendChild(this.renderer.domElement);

        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.05).texture;
        this.scene.environment = envTex;
        this.scene.environmentIntensity = 0.42;
        pmrem.dispose();

        // Editorial soft portrait studio lighting (warm fill, delicate contrast, zero plastic glare)
        const hemi = new THREE.HemisphereLight('#fff8ee', '#1b1d2e', 0.68);
        this.scene.add(hemi);
        this.hemiLight = hemi;

        const keyLight = new THREE.DirectionalLight('#fff4e6', 1.18);
        keyLight.position.set(1.6, 2.8, 3.6);
        this.scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight('#d8e6f8', 0.48);
        fillLight.position.set(-2.4, 1.7, 2.8);
        this.scene.add(fillLight);
        this.fillLight = fillLight;

        // Living emotion-reactive LED rim lights + face aura light
        const rimLight = new THREE.DirectionalLight('#6ccbff', 1.05);
        rimLight.position.set(-0.8, 2.2, -2.5);
        this.scene.add(rimLight);
        this.ledRimLight = rimLight;

        const ledSideL = new THREE.PointLight('#6ccbff', 1.25, 4.5, 1.8);
        ledSideL.position.set(-0.85, 1.48, 0.35);
        this.scene.add(ledSideL);
        this.ledSideL = ledSideL;

        const ledSideR = new THREE.PointLight('#6ccbff', 1.25, 4.5, 1.8);
        ledSideR.position.set(0.85, 1.48, 0.35);
        this.scene.add(ledSideR);
        this.ledSideR = ledSideR;

        const ledHaloLight = new THREE.PointLight('#6ccbff', 0.55, 3.2, 1.6);
        ledHaloLight.position.set(0.0, 1.56, -0.55);
        this.scene.add(ledHaloLight);
        this.ledHaloLight = ledHaloLight;

        // Ambient 3D LED starfield / bokeh halo drifting behind & around Sandhya
        this._initLedParticles();

        this._resizeObserver = new ResizeObserver(() => this._handleResize());
        this._resizeObserver.observe(this.container);
    }

    _initLedParticles() {
        const count = 160;
        const positions = new Float32Array(count * 3);
        const seeds = new Float32Array(count);
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = 0.42 + Math.random() * 1.45;
            positions[i * 3] = Math.cos(angle) * radius;
            positions[i * 3 + 1] = 0.25 + Math.random() * 1.95;
            positions[i * 3 + 2] = -0.35 - Math.random() * 1.65;
            seeds[i] = Math.random() * Math.PI * 2;
        }
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        this._ledBasePos = new Float32Array(positions);
        this._ledSeeds = seeds;

        const mat = new THREE.PointsMaterial({
            color: new THREE.Color(0.42, 0.80, 1.00),
            size: 0.085,
            map: createSoftLedSpriteTexture(),
            transparent: true,
            opacity: 0.55,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            sizeAttenuation: true,
        });
        this.ledParticles = new THREE.Points(geom, mat);
        this.ledParticles.frustumCulled = false;
        this.scene.add(this.ledParticles);

        // Subtle LED glow ring behind head (diegetic halo echoing her living emotion)
        const haloGeom = new THREE.PlaneGeometry(0.92, 0.92);
        const haloMat = new THREE.MeshBasicMaterial({
            map: createSoftLedSpriteTexture(),
            color: new THREE.Color(0.42, 0.80, 1.00),
            transparent: true,
            opacity: 0.24,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
        });
        this.ledHaloDisc = new THREE.Mesh(haloGeom, haloMat);
        this.ledHaloDisc.position.set(0, 1.56, -0.38);
        this.scene.add(this.ledHaloDisc);
    }

    _updateLedLighting(dt, immediate = false) {
        const prof = this._getActiveProfile();
        const ei = this.emotionIntensity;
        const e = this.expr;
        const t = this.elapsed;

        if (!immediate) {
            const ledLerp = 1 - Math.exp(-4.5 * dt);
            e.ledR = lerp(e.ledR, prof.ledColor[0], ledLerp);
            e.ledG = lerp(e.ledG, prof.ledColor[1], ledLerp);
            e.ledB = lerp(e.ledB, prof.ledColor[2], ledLerp);
            const targetMix = prof.ledMix * (0.58 + 0.42 * ei);
            e.ledMix = lerp(e.ledMix, targetMix, ledLerp);
            e.ledSpeed = lerp(e.ledSpeed, prof.ledSpeed || 1.0, ledLerp);
            e.ledPattern = prof.ledPattern || 0;
            const idlePulse = 0.14 + 0.10 * Math.sin(t * (1.2 + e.ledSpeed * 0.9));
            e.ledPulse = Math.max(idlePulse, e.ledPulse - dt * 0.55);
        }

        const c = this._ledColorTmp.setRGB(e.ledR, e.ledG, e.ledB);
        const patternWave = e.ledPattern === 2
            ? 0.65 + 0.35 * Math.sin(t * (4.2 * e.ledSpeed))
            : (e.ledPattern === 1
                ? 0.78 + 0.22 * Math.sin(t * (2.6 * e.ledSpeed))
                : 0.85 + 0.15 * Math.sin(t * (1.5 * e.ledSpeed)));
        const boost = (0.45 + e.ledMix * 1.15 + e.ledPulse * 0.85) * patternWave;

        if (this.ledRimLight) {
            this.ledRimLight.color.copy(c);
            this.ledRimLight.intensity = 0.75 + boost * 1.35;
        }
        if (this.ledSideL) {
            this.ledSideL.color.copy(c);
            this.ledSideL.intensity = 0.45 + boost * 1.15;
            if (this.bones.Head) {
                const pH = new THREE.Vector3();
                this.bones.Head.getWorldPosition(pH);
                this.ledSideL.position.set(pH.x - 0.52, pH.y + 0.04, pH.z + 0.26);
                if (this.ledSideR) this.ledSideR.position.set(pH.x + 0.52, pH.y + 0.04, pH.z + 0.26);
                if (this.ledHaloLight) this.ledHaloLight.position.set(pH.x, pH.y + 0.02, pH.z - 0.42);
                if (this.ledHaloDisc) this.ledHaloDisc.position.set(pH.x, pH.y + 0.02, pH.z - 0.36);
            }
        }
        if (this.ledSideR) {
            this.ledSideR.color.copy(c);
            this.ledSideR.intensity = 0.45 + boost * 1.15;
        }
        if (this.ledHaloLight) {
            this.ledHaloLight.color.copy(c);
            this.ledHaloLight.intensity = 0.32 + boost * 0.72;
        }
        if (this.ledHaloDisc && this.ledHaloDisc.material) {
            this.ledHaloDisc.material.color.copy(c);
            this.ledHaloDisc.material.opacity = clamp(0.14 + e.ledMix * 0.30 + e.ledPulse * 0.16, 0.10, 0.62);
            const hs = 0.86 + e.ledPulse * 0.18 + Math.sin(t * 1.6) * 0.04;
            this.ledHaloDisc.scale.set(hs, hs, 1);
        }
        if (this.ledParticles && this.ledParticles.material) {
            this.ledParticles.material.color.copy(c);
            this.ledParticles.material.opacity = clamp(0.32 + e.ledMix * 0.38 + e.ledPulse * 0.22, 0.24, 0.90);
            if (!immediate && this._ledBasePos && this._ledSeeds) {
                const posAttr = this.ledParticles.geometry.attributes.position;
                const arr = posAttr.array;
                for (let i = 0; i < this._ledSeeds.length; i++) {
                    const sd = this._ledSeeds[i];
                    const b = i * 3;
                    arr[b] = this._ledBasePos[b] + Math.sin(t * 0.65 * e.ledSpeed + sd) * 0.08;
                    arr[b + 1] = this._ledBasePos[b + 1] + Math.cos(t * 0.48 * e.ledSpeed + sd * 1.3) * 0.07;
                }
                posAttr.needsUpdate = true;
            }
        }
        this._syncLedCssVars(immediate);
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
            this.hairCardTexture = null;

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
                    // Hide modern blazer/trousers/sneakers completely (we sculpt clean anatomical choli, skin arms, & saree)
                    if (obj.name === 'avaturn_look_0' || obj.name === 'avaturn_shoes_0') {
                        obj.visible = false;
                        if (obj.name === 'avaturn_look_0' && obj.isSkinnedMesh) {
                            this.lookSkinnedMesh = obj;
                        }
                    }
                    if (obj.name === 'avaturn_hair_1' && obj.material && obj.material.map) {
                        this.hairCardTexture = obj.material.map;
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
            this._buildSculptedIndianSareeOutfit();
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
            console.error('[Sandhya3D] Failed to initialize 3D avatar:', err);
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
        const tex = createWovenSilkTextures();
        this.silkTextures = tex;

        // Soft woven silk crepe: high roughness (0.76) prevents shiny plastic PVC tube highlights
        this.sareeSilkMaterial = new THREE.MeshPhysicalMaterial({
            map: tex.map,
            bumpMap: tex.bumpMap,
            bumpScale: 0.009,
            roughnessMap: tex.roughnessMap,
            roughness: 0.78,
            metalness: 0.04,
            sheen: 0.42,
            sheenRoughness: 0.78,
            sheenColor: new THREE.Color('#a42030'),
            side: THREE.FrontSide
        });

        this.blouseSilkMaterial = new THREE.MeshPhysicalMaterial({
            map: tex.choliMap,
            bumpMap: tex.bumpMap,
            bumpScale: 0.008,
            roughness: 0.74,
            metalness: 0.04,
            sheen: 0.38,
            sheenRoughness: 0.76,
            sheenColor: new THREE.Color('#ad2434'),
            side: THREE.DoubleSide
        });

        this.palluBorderMaterial = new THREE.MeshPhysicalMaterial({
            map: tex.palluMap,
            bumpMap: tex.bumpMap,
            bumpScale: 0.008,
            roughness: 0.74,
            metalness: 0.06,
            sheen: 0.42,
            sheenRoughness: 0.76,
            sheenColor: new THREE.Color('#b62838'),
            side: THREE.DoubleSide
        });

        this.skinBodyMaterial = new THREE.MeshStandardMaterial({
            color: '#cca086',
            roughness: 0.62,
            metalness: 0.0,
            envMapIntensity: 0.34,
            side: THREE.FrontSide
        });

        this.petticoatMaterial = new THREE.MeshStandardMaterial({
            color: '#520712',
            roughness: 0.90,
            metalness: 0.0,
            side: THREE.DoubleSide
        });

        this.avatarRoot.traverse((obj) => {
            if (!obj.isMesh || !obj.material) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((mat) => {
                if (obj.name === 'Head_Mesh' || obj.name === 'Body_Mesh') {
                    mat.roughness = Math.max(0.58, mat.roughness || 0.58);
                    mat.metalness = 0.0;
                    mat.envMapIntensity = 0.36;
                } else if (obj.name === 'avaturn_hair_0' || obj.name === 'avaturn_hair_1') {
                    mat.color.set('#382218');
                    mat.roughness = 0.55;
                    mat.metalness = 0.04;
                    mat.envMapIntensity = 0.48;
                } else if (obj.name === 'Eye_Mesh') {
                    mat.roughness = 0.08;
                    mat.metalness = 0.02;
                    mat.envMapIntensity = 0.85;
                }
            });
        });
    }

    /**
     * Builds a smooth anatomical female torso, choli blouse, midriff, sleeves, forearms,
     * contoured pleated Nivi saree skirt (with lotus-lap morphTarget), and draped chest pallu
     * welded seamlessly onto Avaturn's bone hierarchy without boxy blazer geometry.
     */
    _buildSculptedIndianSareeOutfit() {
        const refSkinned = this.lookSkinnedMesh || this.bodySkinnedMesh;
        if (!refSkinned || !refSkinned.skeleton) return;

        const skel = refSkinned.skeleton;
        const bones = skel.bones;
        const findIdx = (n) => bones.findIndex((b) => b.name === n);

        const idxMap = {
            Hips: findIdx('Hips'),
            Spine: findIdx('Spine'),
            Spine1: findIdx('Spine1'),
            Spine2: findIdx('Spine2'),
            Neck: findIdx('Neck'),
            LeftShoulder: findIdx('LeftShoulder'),
            LeftArm: findIdx('LeftArm'),
            LeftForeArm: findIdx('LeftForeArm'),
            LeftHand: findIdx('LeftHand'),
            RightShoulder: findIdx('RightShoulder'),
            RightArm: findIdx('RightArm'),
            RightForeArm: findIdx('RightForeArm'),
            RightHand: findIdx('RightHand'),
            LeftUpLeg: findIdx('LeftUpLeg'),
            LeftLeg: findIdx('LeftLeg'),
            RightUpLeg: findIdx('RightUpLeg'),
            RightLeg: findIdx('RightLeg')
        };

        const wp = (name) => {
            const v = new THREE.Vector3();
            if (this.bones[name]) this.bones[name].getWorldPosition(v);
            return v;
        };

        const pHips = wp('Hips');
        const pSpine = wp('Spine');
        const pSpine1 = wp('Spine1');
        const pSpine2 = wp('Spine2');
        const pNeck = wp('Neck');
        const pLSh = wp('LeftShoulder');
        const pLArm = wp('LeftArm');
        const pLFore = wp('LeftForeArm');
        const pLHand = wp('LeftHand');
        const pRSh = wp('RightShoulder');
        const pRArm = wp('RightArm');
        const pRFore = wp('RightForeArm');
        const pRHand = wp('RightHand');
        const pFoot = wp('LeftFoot');

        const parentGroup = refSkinned.parent || this.avatarRoot;

        // 1. Smooth Anatomical Midriff + Tailored Saree Choli Blouse Torso
        this._buildAnatomicalTorsoAndCholi(parentGroup, skel, refSkinned.bindMatrix, idxMap, pHips, pSpine, pSpine1, pSpine2, pNeck);

        // 2. Smooth Sculpted Elbow Saree Sleeves + Slender Bare Forearms (left & right)
        this._buildSmoothArmAndSleeve(parentGroup, skel, refSkinned.bindMatrix, idxMap, 'Left', pLSh, pLArm, pLFore, pLHand);
        this._buildSmoothArmAndSleeve(parentGroup, skel, refSkinned.bindMatrix, idxMap, 'Right', pRSh, pRArm, pRFore, pRHand);

        // 3. Sculpted Nivi Saree Skirt + 3D Front Kuchchu Pleats + Lotus Meditation Morph Target
        const waistY = pHips.y + 0.015;
        const ankleY = Math.max(0.082, pFoot.y);
        this._buildPleatedNiviSareeSkirt(parentGroup, skel, refSkinned.bindMatrix, idxMap, waistY, ankleY);

        // 4. Soft Pleated Diagonal Pallu across smooth bust & LeftShoulder
        this._buildSmoothChestPallu(parentGroup, skel, refSkinned.bindMatrix, idxMap, waistY, pSpine1, pSpine2, pLArm);
    }

    _buildAnatomicalTorsoAndCholi(parentGroup, skel, bindMatrix, idxMap, pHips, pSpine, pSpine1, pSpine2, pNeck) {
        // Vertical profile cross-sections [y, halfWidthX, frontDepthZ, backDepthZ]
        const hipY = pHips.y - 0.01;
        const waistY = lerp(pHips.y, pSpine1.y, 0.52);
        const midriffTopY = waistY + 0.065; // 6.5cm graceful saree waist midriff
        const underBustY = pSpine1.y + 0.03;
        const bustY = pSpine2.y - 0.025;
        const shoulderBaseY = pNeck.y - 0.055;
        const neckBaseY = pNeck.y + 0.012;

        // A. Exposed Natural Warm Waist Midriff + Neck Base (inset inside chest so skin never pokes through choli)
        const skinProfile = [
            [hipY, 0.142, 0.090, 0.092],
            [waistY, 0.122, 0.082, 0.078],
            [midriffTopY + 0.025, 0.124, 0.084, 0.078],
            [bustY, 0.125, 0.072, 0.068],
            [shoulderBaseY, 0.112, 0.056, 0.058],
            [neckBaseY, 0.054, 0.048, 0.050]
        ];
        const torsoSkin = this._loftTorsoProfile(skinProfile, 36, 20, idxMap, pHips, pSpine, pSpine1, pSpine2, pNeck, false);
        const skinMesh = new THREE.SkinnedMesh(torsoSkin, this.skinBodyMaterial);
        skinMesh.frustumCulled = false;
        skinMesh.bind(skel, bindMatrix);
        parentGroup.add(skinMesh);

        // B. Tailored Fitted Crimson Silk Choli Blouse (midriffTopY -> sculpted front/back neckline)
        const choliProfile = [
            [midriffTopY, 0.130, 0.090, 0.084],
            [underBustY, 0.142, 0.105, 0.088],
            [bustY, 0.160, 0.128, 0.098],
            [lerp(bustY, shoulderBaseY, 0.55), 0.162, 0.096, 0.094],
            [shoulderBaseY + 0.015, 0.144, 0.076, 0.082]
        ];
        const choliGeom = this._loftTorsoProfile(choliProfile, 40, 18, idxMap, pHips, pSpine, pSpine1, pSpine2, pNeck, true);
        const choliMesh = new THREE.SkinnedMesh(choliGeom, this.blouseSilkMaterial);
        choliMesh.frustumCulled = false;
        choliMesh.bind(skel, bindMatrix);
        parentGroup.add(choliMesh);
    }

    _loftTorsoProfile(profile, segU, segV, idxMap, pHips, pSpine, pSpine1, pSpine2, pNeck, scoopNeckline) {
        const vCount = (segV + 1) * (segU + 1);
        const positions = new Float32Array(vCount * 3);
        const uvs = new Float32Array(vCount * 2);
        const skinIndices = new Uint16Array(vCount * 4);
        const skinWeights = new Float32Array(vCount * 4);
        const indices = [];

        const sampleProfile = (t) => {
            const scaled = clamp(t, 0, 1) * (profile.length - 1);
            const i0 = Math.floor(scaled);
            const i1 = Math.min(profile.length - 1, i0 + 1);
            const f = scaled - i0;
            return [
                lerp(profile[i0][0], profile[i1][0], f),
                lerp(profile[i0][1], profile[i1][1], f),
                lerp(profile[i0][2], profile[i1][2], f),
                lerp(profile[i0][3], profile[i1][3], f)
            ];
        };

        const zCenter = pHips.z;

        for (let r = 0; r <= segV; r++) {
            const vFrac = r / segV; // 0 = bottom, 1 = top
            const [yBase, rx, fz, bz] = sampleProfile(vFrac);

            for (let c = 0; c <= segU; c++) {
                const uFrac = c / segU;
                const theta = Math.PI + uFrac * Math.PI * 2;
                const sinT = Math.sin(theta);
                const cosT = Math.cos(theta);

                let y = yBase;
                let depthZ = cosT >= 0 ? fz : bz;

                // Subtle anatomical bust contour around cosT > 0.3 at mid-choli
                if (cosT > 0.25 && vFrac > 0.25 && vFrac < 0.78) {
                    const bustEnv = Math.sin(((vFrac - 0.25) / 0.53) * Math.PI);
                    const dualCup = Math.pow(Math.sin(Math.abs(sinT) * Math.PI * 0.92), 1.3);
                    depthZ += bustEnv * dualCup * (scoopNeckline ? 0.018 : 0.012);
                }

                // Graceful curved Indian blouse neckline scoop (front & subtle U-back)
                if (scoopNeckline && vFrac > 0.65) {
                    const neckMask = smoothStep(vFrac, 0.65, 1.0);
                    if (cosT > 0.1 && Math.abs(sinT) < 0.62) {
                        const dip = (1 - Math.abs(sinT) / 0.62) * Math.pow(cosT, 1.2);
                        y -= dip * neckMask * 0.072;
                    } else if (cosT < -0.15 && Math.abs(sinT) < 0.55) {
                        const dipB = (1 - Math.abs(sinT) / 0.55) * Math.pow(-cosT, 1.2);
                        y -= dipB * neckMask * 0.082;
                    }
                }

                const x = sinT * rx;
                const z = cosT * depthZ + zCenter;

                const idx = r * (segU + 1) + c;
                positions[idx * 3] = x;
                positions[idx * 3 + 1] = y;
                positions[idx * 3 + 2] = z;

                uvs[idx * 2] = uFrac * 2.0;
                uvs[idx * 2 + 1] = vFrac;

                // Smooth vertical spine skinning
                const bY = [pHips.y, pSpine.y, pSpine1.y, pSpine2.y, pNeck.y];
                const bI = [idxMap.Hips, idxMap.Spine, idxMap.Spine1, idxMap.Spine2, idxMap.Neck];
                let seg = 0;
                while (seg < bY.length - 2 && y > bY[seg + 1]) seg++;
                const f = clamp((y - bY[seg]) / Math.max(0.02, bY[seg + 1] - bY[seg]), 0, 1);

                const k = idx * 4;
                skinIndices[k] = bI[seg] >= 0 ? bI[seg] : 0;
                skinIndices[k + 1] = bI[seg + 1] >= 0 ? bI[seg + 1] : 0;
                skinIndices[k + 2] = 0;
                skinIndices[k + 3] = 0;
                skinWeights[k] = 1 - f;
                skinWeights[k + 1] = f;
                skinWeights[k + 2] = 0;
                skinWeights[k + 3] = 0;
            }
        }

        for (let r = 0; r < segV; r++) {
            for (let c = 0; c < segU; c++) {
                const a = r * (segU + 1) + c;
                const b = a + 1;
                const d = (r + 1) * (segU + 1) + c;
                const e = d + 1;
                indices.push(a, b, d, b, e, d);
            }
        }

        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
        geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
        geom.setIndex(indices);
        geom.computeVertexNormals();
        return geom;
    }

    _buildSmoothArmAndSleeve(parentGroup, skel, bindMatrix, idxMap, side, pSh, pArm, pFore, pHand) {
        const iSh = idxMap[side + 'Shoulder'];
        const iArm = idxMap[side + 'Arm'];
        const iFore = idxMap[side + 'ForeArm'];
        const iHand = idxMap[side + 'Hand'];
        if (iArm < 0 || iFore < 0 || iHand < 0) return;

        const dirUpper = new THREE.Vector3().subVectors(pFore, pArm);
        const upperLen = dirUpper.length();
        dirUpper.normalize();
        const sleeveEndPos = pArm.clone().addScaledVector(dirUpper, upperLen * 0.78);

        // 1. Fitted Crimson Silk Blouse Sleeve (Shoulder joint -> 78% upper arm with gold cuff trim)
        const sleeveGeom = this._loftLimbTube(
            [
                { pos: pSh.clone().lerp(pArm, 0.55), r: 0.062, b0: iSh >= 0 ? iSh : iArm, b1: iArm, w1: 0.5 },
                { pos: pArm.clone(), r: 0.056, b0: iSh >= 0 ? iSh : iArm, b1: iArm, w1: 0.9 },
                { pos: pArm.clone().lerp(sleeveEndPos, 0.5), r: 0.049, b0: iArm, b1: iFore, w1: 0.08 },
                { pos: sleeveEndPos.clone(), r: 0.046, b0: iArm, b1: iFore, w1: 0.25 }
            ],
            22,
            true // gold trim at cuff (v=0)
        );
        const sleeveMesh = new THREE.SkinnedMesh(sleeveGeom, this.blouseSilkMaterial);
        sleeveMesh.frustumCulled = false;
        sleeveMesh.bind(skel, bindMatrix);
        parentGroup.add(sleeveMesh);

        // 2. Smooth Slender Bare Skin Arm (65% upper arm -> Elbow -> Wrist neatly inside Body_Mesh hand & bangles)
        const armSkinGeom = this._loftLimbTube(
            [
                { pos: pArm.clone().lerp(pFore, 0.65), r: 0.041, b0: iArm, b1: iFore, w1: 0.25 },
                { pos: pFore.clone(), r: 0.037, b0: iArm, b1: iFore, w1: 0.78 },
                { pos: pFore.clone().lerp(pHand, 0.5), r: 0.031, b0: iFore, b1: iHand, w1: 0.15 },
                { pos: pHand.clone().lerp(pFore, -0.04), r: 0.025, b0: iFore, b1: iHand, w1: 0.65 }
            ],
            22,
            false
        );
        const armSkinMesh = new THREE.SkinnedMesh(armSkinGeom, this.skinBodyMaterial);
        armSkinMesh.frustumCulled = false;
        armSkinMesh.bind(skel, bindMatrix);
        parentGroup.add(armSkinMesh);
    }

    _loftLimbTube(rings, segU, flipUvForCuff) {
        const segV = rings.length - 1;
        const vCount = (segV + 1) * (segU + 1);
        const positions = new Float32Array(vCount * 3);
        const uvs = new Float32Array(vCount * 2);
        const skinIndices = new Uint16Array(vCount * 4);
        const skinWeights = new Float32Array(vCount * 4);
        const indices = [];

        const axis = new THREE.Vector3().subVectors(rings[segV].pos, rings[0].pos).normalize();
        const upRef = new THREE.Vector3(0, 1, 0);
        const sideA = new THREE.Vector3().crossVectors(axis, upRef).normalize();
        if (sideA.lengthSq() < 0.01) sideA.set(0, 0, 1);
        const sideB = new THREE.Vector3().crossVectors(axis, sideA).normalize();

        for (let r = 0; r <= segV; r++) {
            const ring = rings[r];
            const vFrac = r / segV;
            const uvV = flipUvForCuff ? (1 - vFrac) : vFrac;

            for (let c = 0; c <= segU; c++) {
                const uFrac = c / segU;
                const theta = uFrac * Math.PI * 2;
                const ca = Math.cos(theta);
                const sa = Math.sin(theta);

                const vx = ring.pos.x + (sideA.x * ca + sideB.x * sa) * ring.r;
                const vy = ring.pos.y + (sideA.y * ca + sideB.y * sa) * ring.r;
                const vz = ring.pos.z + (sideA.z * ca + sideB.z * sa) * ring.r;

                const idx = r * (segU + 1) + c;
                positions[idx * 3] = vx;
                positions[idx * 3 + 1] = vy;
                positions[idx * 3 + 2] = vz;

                uvs[idx * 2] = uFrac;
                uvs[idx * 2 + 1] = uvV;

                const k = idx * 4;
                skinIndices[k] = ring.b0;
                skinIndices[k + 1] = ring.b1;
                skinIndices[k + 2] = 0;
                skinIndices[k + 3] = 0;
                skinWeights[k] = 1 - ring.w1;
                skinWeights[k + 1] = ring.w1;
                skinWeights[k + 2] = 0;
                skinWeights[k + 3] = 0;
            }
        }

        for (let r = 0; r < segV; r++) {
            for (let c = 0; c < segU; c++) {
                const a = r * (segU + 1) + c;
                const b = a + 1;
                const d = (r + 1) * (segU + 1) + c;
                const e = d + 1;
                indices.push(a, d, b, b, d, e);
            }
        }

        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
        geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
        geom.setIndex(indices);
        geom.computeVertexNormals();
        return geom;
    }

    _buildPleatedNiviSareeSkirt(parentGroup, skel, bindMatrix, idxMap, waistY, ankleY) {
        const iHips = idxMap.Hips;
        const iLUp = idxMap.LeftUpLeg;
        const iRUp = idxMap.RightUpLeg;
        const iLLeg = idxMap.LeftLeg;
        const iRLeg = idxMap.RightLeg;
        if (iHips < 0 || iLUp < 0 || iRUp < 0) return;

        // Inner dark matte silk underskirt petticoat wrapping thigh calves cleanly
        const pettiCols = 32;
        const pettiRows = 16;
        const cols = 72;
        const rows = 30;
        const bodyOriginZ = 0.019;

        const vCount = (rows + 1) * (cols + 1);
        const positions = new Float32Array(vCount * 3);
        const lotusPositions = new Float32Array(vCount * 3); // Morph target for natural seated Padmasana fold
        const uvs = new Float32Array(vCount * 2);
        const skinIndices = new Uint16Array(vCount * 4);
        const skinWeights = new Float32Array(vCount * 4);
        const indices = [];

        for (let r = 0; r <= rows; r++) {
            const vFrac = r / rows; // 0 = waist, 1 = ankle
            const y = lerp(waistY, ankleY, vFrac);
            const uvV = 1.0 - vFrac;

            // Feminine waist-to-hip flare -> sculpted knee/calf drape (natural inward drape at ankles!)
            let baseRx, baseRz;
            if (vFrac < 0.22) {
                const k = vFrac / 0.22;
                baseRx = lerp(0.132, 0.184, smoothStep(k, 0, 1));
                baseRz = lerp(0.094, 0.140, smoothStep(k, 0, 1));
            } else if (vFrac < 0.62) {
                const k = (vFrac - 0.22) / 0.40;
                baseRx = lerp(0.184, 0.168, k);
                baseRz = lerp(0.140, 0.132, k);
            } else {
                const k = (vFrac - 0.62) / 0.38;
                baseRx = lerp(0.168, 0.182, k * 0.7);
                baseRz = lerp(0.132, 0.148, k * 0.7);
            }

            for (let c = 0; c <= cols; c++) {
                const uFrac = c / cols;
                const theta = Math.PI + uFrac * Math.PI * 2; // seam behind (-Z)
                const dirX = Math.sin(theta);
                const dirZ = Math.cos(theta);

                let rx = baseRx;
                let rz = baseRz;

                // Asymmetric Nivi diagonal tension folds across left hip down toward right calf
                const diagCrease = Math.sin(theta * 3.0 + vFrac * 10.5) * 0.0055 * (1 - vFrac * 0.4);
                rx += diagCrease;
                rz += diagCrease;

                // Rich multi-layered front-center Kuchchu pleats (7 deep accordion folds cascading cleanly!)
                if (dirZ > 0.30 && Math.abs(dirX) < 0.46) {
                    const pleatEnv = (1 - Math.abs(dirX) / 0.46) * smoothStep(vFrac, 0.02, 0.22);
                    const pleats = (Math.sin(dirX * 52.0) * 0.015 + 0.014) * pleatEnv;
                    rz += pleats;
                    rx += pleats * 0.25;
                }

                // Soft organic scalloped drape along bottom ankle hem
                const hemDrop = dirZ > 0 && Math.abs(dirX) < 0.4 ? -0.012 * (1 - Math.abs(dirX) / 0.4) * smoothStep(vFrac, 0.7, 1.0) : 0;

                const vx = dirX * rx;
                const vy = y + hemDrop;
                const vz = dirZ * rz + bodyOriginZ;

                const idx = r * (cols + 1) + c;
                positions[idx * 3] = vx;
                positions[idx * 3 + 1] = vy;
                positions[idx * 3 + 2] = vz;

                // Morph target "lotusLap": gathers lower cloth softly downward & inward so seated lotus looks natural
                const lotusMask = smoothStep(vFrac, 0.18, 0.95);
                const lScale = lerp(1.0, 0.72, lotusMask);
                const lDrop = -0.22 * lotusMask + (dirZ > 0 ? -0.06 * lotusMask : 0.02 * lotusMask);
                lotusPositions[idx * 3] = vx * lScale;
                lotusPositions[idx * 3 + 1] = vy + lDrop;
                lotusPositions[idx * 3 + 2] = vz * lScale + 0.04 * lotusMask;

                uvs[idx * 2] = uFrac * 2.0;
                uvs[idx * 2 + 1] = uvV;

                const hipsW = vFrac < 0.14 ? 1.0 : Math.max(0, 0.34 * (1 - (vFrac - 0.14) / 0.45));
                const legTotal = Math.max(0, 1.0 - hipsW);
                const leftFrac = 1.0 / (1.0 + Math.exp(-vx / 0.055));
                const shinFrac = (iLLeg >= 0 && iRLeg >= 0 && vFrac > 0.52) ? clamp((vFrac - 0.52) / 0.48, 0, 1) * 0.36 : 0;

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
        skirtGeom.morphAttributes.position = [new THREE.BufferAttribute(lotusPositions, 3)];
        skirtGeom.computeVertexNormals();

        this.sareeSkirtMesh = new THREE.SkinnedMesh(skirtGeom, this.sareeSilkMaterial);
        this.sareeSkirtMesh.frustumCulled = false;
        this.sareeSkirtMesh.bind(skel, bindMatrix);
        parentGroup.add(this.sareeSkirtMesh);

        // Matching dark inner petticoat cylinder tucked softly inside so stride shadows stay rich
        const pettiGeom = new THREE.CylinderGeometry(0.118, 0.155, (waistY - ankleY) * 0.94, pettiCols, pettiRows, true);
        pettiGeom.translate(0, (waistY + ankleY) * 0.5 + 0.02, bodyOriginZ);
        const pCount = pettiGeom.attributes.position.count;
        const pSIdx = new Uint16Array(pCount * 4);
        const pSWgt = new Float32Array(pCount * 4);
        const pPos = pettiGeom.attributes.position;
        for (let i = 0; i < pCount; i++) {
            const py = pPos.getY(i);
            const px = pPos.getX(i);
            const t = clamp((waistY - py) / Math.max(0.5, waistY - ankleY), 0, 1);
            const hw = t < 0.16 ? 1 : Math.max(0, 0.35 * (1 - t));
            const lf = 1 / (1 + Math.exp(-px / 0.05));
            const k = i * 4;
            pSIdx[k] = iHips;
            pSIdx[k + 1] = iLUp;
            pSIdx[k + 2] = iRUp;
            pSWgt[k] = hw;
            pSWgt[k + 1] = (1 - hw) * lf;
            pSWgt[k + 2] = (1 - hw) * (1 - lf);
        }
        pettiGeom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(pSIdx, 4));
        pettiGeom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(pSWgt, 4));
        this.pettiMesh = new THREE.SkinnedMesh(pettiGeom, this.petticoatMaterial);
        this.pettiMesh.frustumCulled = false;
        this.pettiMesh.bind(skel, bindMatrix);
        parentGroup.add(this.pettiMesh);
    }

    _buildSmoothChestPallu(parentGroup, skel, bindMatrix, idxMap, waistY, pSpine1, pSpine2, pLArm) {
        const pCenter = new THREE.Vector3();
        const tangent = new THREE.Vector3();
        const sideDir = new THREE.Vector3();

        // Tuck lower pallu cleanly into saree waistband so there is no floating diagonal corner above belt
        const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-0.098, waistY - 0.025, 0.096),
            new THREE.Vector3(-0.045, lerp(waistY, pSpine2.y, 0.34), 0.128),
            new THREE.Vector3(0.042, lerp(waistY, pSpine2.y, 0.78), 0.136),
            new THREE.Vector3(Math.min(pLArm.x * 0.66, 0.112), pSpine2.y + 0.115, 0.035),
            new THREE.Vector3(0.088, pSpine2.y + 0.02, -0.095)
        ]);

        const cols = 14;
        const rows = 28;
        const vCount = (rows + 1) * (cols + 1);
        const positions = new Float32Array(vCount * 3);
        const uvs = new Float32Array(vCount * 2);
        const skinIndices = new Uint16Array(vCount * 4);
        const skinWeights = new Float32Array(vCount * 4);
        const indices = [];

        for (let r = 0; r <= rows; r++) {
            const v = r / rows;
            curve.getPoint(v, pCenter);
            curve.getTangent(v, tangent).normalize();
            const outNorm = new THREE.Vector3(pCenter.x * 0.7, 0.08, pCenter.z).normalize();
            sideDir.crossVectors(tangent, outNorm).normalize();

            // Fans gracefully wide across bust/midriff, neatly pleated/pinned over shoulder
            const halfW = lerp(0.115, 0.056, smoothStep(v, 0.35, 0.85));

            for (let c = 0; c <= cols; c++) {
                const u = c / cols;
                const sideOff = (u - 0.5) * 2 * halfW;
                const pleat = Math.sin(u * Math.PI * 7.0) * 0.0045 * (0.4 + 0.6 * smoothStep(v, 0.4, 0.9));

                const px = pCenter.x + sideDir.x * sideOff + outNorm.x * (0.006 + pleat);
                const py = pCenter.y + sideDir.y * sideOff + outNorm.y * (0.006 + pleat);
                const pz = pCenter.z + sideDir.z * sideOff + outNorm.z * (0.006 + pleat);

                const idx = r * (cols + 1) + c;
                positions[idx * 3] = px;
                positions[idx * 3 + 1] = py;
                positions[idx * 3 + 2] = pz;

                uvs[idx * 2] = u;
                uvs[idx * 2 + 1] = 1 - v;

                const wS2 = smoothStep(v, 0.25, 0.75);
                const wS1 = (1 - wS2) * smoothStep(v, 0.05, 0.45);
                const wH = Math.max(0, 1 - wS2 - wS1);

                const k = idx * 4;
                skinIndices[k] = idxMap.Hips >= 0 ? idxMap.Hips : 0;
                skinIndices[k + 1] = idxMap.Spine1 >= 0 ? idxMap.Spine1 : 0;
                skinIndices[k + 2] = idxMap.Spine2 >= 0 ? idxMap.Spine2 : 0;
                skinWeights[k] = wH;
                skinWeights[k + 1] = wS1;
                skinWeights[k + 2] = wS2;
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

        const palluGeom = new THREE.BufferGeometry();
        palluGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        palluGeom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        palluGeom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
        palluGeom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
        palluGeom.setIndex(indices);
        palluGeom.computeVertexNormals();

        this.chestPalluMesh = new THREE.SkinnedMesh(palluGeom, this.palluBorderMaterial);
        this.chestPalluMesh.frustumCulled = false;
        this.chestPalluMesh.bind(skel, bindMatrix);
        parentGroup.add(this.chestPalluMesh);
    }

    _attachSurfaceExactJewelry() {
        const goldMat = new THREE.MeshStandardMaterial({
            color: '#e6b84c',
            roughness: 0.28,
            metalness: 0.85
        });
        const rubyMat = new THREE.MeshStandardMaterial({
            color: '#940a1c',
            roughness: 0.22,
            metalness: 0.12,
            emissive: '#220106',
            emissiveIntensity: 0.22
        });

        // Subtle waist chain hugging the saree waist rim
        if (this.bones.Hips) {
            const belt = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.0042, 8, 36), goldMat);
            belt.rotation.x = Math.PI / 2;
            belt.scale.set(1.04, 0.76, 1);
            belt.position.set(0, 0.015, 0.002);
            this.bones.Hips.add(belt);
        }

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
                        bindiWorld.set(hx, hy, hz + 0.0018);
                    }
                }
            }

            const bindi = new THREE.Mesh(new THREE.SphereGeometry(0.0036, 12, 12), rubyMat);
            bindi.scale.set(1, 1.15, 0.42);
            bindi.position.copy(bindiWorld).sub(pHead);
            head.add(bindi);

            const earY = (pLEye.y + pREye.y) * 0.5 - pHead.y - 0.026;
            const earZ = pLEye.z - pHead.z - 0.068;
            this.leftJhumka = this._createJhumkaMesh(goldMat, rubyMat);
            this.leftJhumka.position.set(0.072, earY, earZ);
            head.add(this.leftJhumka);

            this.rightJhumka = this._createJhumkaMesh(goldMat, rubyMat);
            this.rightJhumka.position.set(-0.072, earY, earZ);
            head.add(this.rightJhumka);
        }

        if (this.bones.Neck) {
            const choker = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.0038, 8, 28), goldMat);
            choker.rotation.x = Math.PI / 2 + 0.24;
            choker.position.set(0, -0.028, 0.014);
            this.bones.Neck.add(choker);

            const pendant = new THREE.Mesh(new THREE.OctahedronGeometry(0.008, 0), rubyMat);
            pendant.scale.set(0.85, 1.35, 0.5);
            pendant.position.set(0, -0.044, 0.066);
            this.bones.Neck.add(pendant);
        }

        ['LeftForeArm', 'RightForeArm'].forEach((bName) => {
            const arm = this.bones[bName];
            if (!arm) return;
            for (let k = 0; k < 3; k++) {
                const bangle = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0024, 8, 20), goldMat);
                bangle.rotation.x = Math.PI / 2;
                bangle.position.set(0, 0.225 + k * 0.0075, 0);
                arm.add(bangle);
            }
        });

        ['LeftFoot', 'RightFoot'].forEach((fName) => {
            const foot = this.bones[fName];
            if (!foot) return;
            const payal = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.0024, 8, 24), goldMat);
            payal.rotation.x = Math.PI / 2;
            payal.position.set(0, 0.015, 0);
            foot.add(payal);
        });
    }

    _createJhumkaMesh(goldMat, rubyMat) {
        const g = new THREE.Group();
        const stud = new THREE.Mesh(new THREE.SphereGeometry(0.0038, 8, 8), rubyMat);
        const bell = new THREE.Mesh(new THREE.ConeGeometry(0.0085, 0.014, 12, 1, true), goldMat);
        bell.position.y = -0.011;
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 8), goldMat);
        bead.position.y = -0.019;
        g.add(stud, bell, bead);
        return g;
    }

    _attachMakeupAndEatingProps() {
        const goldMat = new THREE.MeshStandardMaterial({ color: '#e6b84c', roughness: 0.28, metalness: 0.85 });
        const glassMat = new THREE.MeshStandardMaterial({ color: '#dfeeff', roughness: 0.06, metalness: 0.94 });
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
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.034, 0.038, 18, 1, false), goldMat);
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
        this.palluSim = new VerletClothRibbon({
            cols: 9,
            rows: 15,
            width: 0.22,
            length: 0.78,
            material: this.palluBorderMaterial,
            stiffness: 5,
            damping: 0.96,
            gravity: -6.2
        });
        this.scene.add(this.palluSim.mesh);

        const headInv = this.bindWorldQuats.Head ? this.bindWorldQuats.Head.clone().invert() : new THREE.Quaternion();
        this.hairSim = new VerletHairSystem(this.scene, this.bones.Head, headInv, this.hairCardTexture);
    }

    _pickNextWalkTarget() {
        const aspect = this.camera ? this.camera.aspect : 1.6;
        // Stay cleanly within the open central stage between left and right HUD cards
        const maxX = clamp(aspect * 0.50, 0.55, 0.88);
        const nextX = (this.rootPos.x > 0 ? -1 : 1) * (0.35 + Math.random() * (maxX - 0.35));
        const nextZ = (Math.random() - 0.5) * 0.50;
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

    _updateNaturalFingers(dt) {
        // Gently curl fingers so palms look naturally relaxed instead of rigid T-pose planks
        const isMudra = this.activity === 'meditating';
        const isHold = this.activity === 'makeup' || this.activity === 'eating';
        const curlBase = isHold ? 0.55 : (isMudra ? 0.25 : 0.34);

        ['Left', 'Right'].forEach((side) => {
            const sgn = side === 'Left' ? 1 : -1;
            const fingers = [
                ['Thumb', isMudra ? 0.32 : 0.16],
                ['Index', isMudra ? 0.55 : curlBase * 0.85],
                ['Middle', isMudra ? 0.12 : curlBase],
                ['Ring', isMudra ? 0.12 : curlBase * 1.1],
                ['Pinky', isMudra ? 0.12 : curlBase * 1.15]
            ];
            fingers.forEach(([fname, amt]) => {
                for (let j = 1; j <= 3; j++) {
                    const b = this.bones[`${side}Hand${fname}${j}`];
                    const bind = this.bindQuats[`${side}Hand${fname}${j}`];
                    if (!b || !bind) continue;
                    // Curl fingers softly inward along local finger flexion axis
                    const curl = amt * (j === 1 ? 0.7 : 1.0);
                    if (fname === 'Thumb') {
                        this._tempEuler.set(curl * 0.5, 0, sgn * curl * 0.6, 'XYZ');
                    } else {
                        this._tempEuler.set(curl, 0, 0, 'XYZ');
                    }
                    this._tempQuat.setFromEuler(this._tempEuler);
                    this._targetQuat.copy(bind).multiply(this._tempQuat);
                    b.quaternion.slerp(this._targetQuat, 1 - Math.exp(-8 * dt));
                }
            });
        });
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
        if (this.phase !== 'idle') {
            if (this.activity !== 'idle') this.activity = 'idle';
            return;
        }
        if (this.elapsed < this.manualOverrideUntil) return;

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
        if (this.pettiMesh) this.pettiMesh.visible = (this.activity !== 'meditating');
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
            this.rootPos.y = expDamp(this.rootPos.y, 0.24 + Math.sin(t * 1.45) * 0.04, 5, dt);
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
            const driftX = this.phase === 'speaking' ? Math.sin(t * 0.55) * 0.04 : 0;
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

        // Smoothly drive lotus-lap morphTarget on saree skirt during meditation
        this.lotusBlend = expDamp(this.lotusBlend, this.activity === 'meditating' ? 1.0 : 0.0, 5.5, dt);
        if (this.sareeSkirtMesh && this.sareeSkirtMesh.morphTargetInfluences) {
            this.sareeSkirtMesh.morphTargetInfluences[0] = this.lotusBlend;
        }

        if (this.mixer && ((isWalking && this.walkAction) || (isDancing && this.danceAction))) {
            this.walkWeight = expDamp(this.walkWeight, isWalking && this.walkAction ? 1 : 0, 8.0, dt);
            this.danceWeight = expDamp(this.danceWeight, isDancing && this.danceAction ? 1 : 0, 7.0, dt);
            if (this.walkAction) this.walkAction.setEffectiveWeight(this.walkWeight);
            if (this.danceAction) this.danceAction.setEffectiveWeight(this.danceWeight);
            this.mixer.update(dt);
            this._setBoneOffset('Head', -this.pointer.y * 0.12, this.pointer.x * 0.18, 0, 0.45, 5, dt);
            this._updateNaturalFingers(dt);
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

            this._aimLimbChain('LeftUpLeg', 'LeftLeg', [0.58, -0.44, 0.68], [-0.82, -0.34, 0.46], 6.5, dt);
            this._aimLimbChain('RightUpLeg', 'RightLeg', [-0.58, -0.44, 0.68], [0.82, -0.34, 0.46], 6.5, dt);
            this._aimLimbChain('LeftArm', 'LeftForeArm', [0.36, -0.78, 0.50], [-0.08, -0.36, 0.92], 6.5, dt);
            this._aimLimbChain('RightArm', 'RightForeArm', [-0.36, -0.78, 0.50], [0.08, -0.36, 0.92], 6.5, dt);
            this._updateNaturalFingers(dt);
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
            this._updateNaturalFingers(dt);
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
            this._updateNaturalFingers(dt);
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
            this._updateNaturalFingers(dt);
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
            this._updateNaturalFingers(dt);
            return;
        }

        // Standing Idle / Listening / Speaking: poised feminine stance (arms closer & softly curved beside hips)
        const speakingEnergy = this.phase === 'speaking' ? clamp(vocal.level * 1.4, 0.2, 1.0) : 0;
        const listeningTilt = this.phase === 'listening' ? 0.06 : 0;
        const sway = Math.sin(t * 0.85) * 0.022;

        this._setBoneOffset('Hips', 0, Math.sin(t * 0.6) * 0.04, sway, 1, 6, dt);
        this._setBoneOffset('Spine', 0.02, 0, -sway * 0.4, 1, 6, dt);
        this._setBoneOffset('Spine1', 0.015 + breath * 0.014, 0, 0, 1, 6, dt);
        this._setBoneOffset('Spine2', 0.02 + breath * 0.018, 0, 0, 1, 6, dt);
        this._setBoneOffset('Neck', 0.02, this.pointer.x * 0.08, listeningTilt * 0.5, 1, 6, dt);

        const speakNod = speakingEnergy * Math.sin(t * 5.2) * 0.055;
        this._setBoneOffset(
            'Head',
            0.03 - this.pointer.y * 0.12 + speakNod + (this.expr.pitch || 0) * 0.85,
            this.pointer.x * 0.19 + Math.sin(t * 0.5) * 0.04 + (this.expr.yaw || 0) * 0.65,
            listeningTilt + Math.sin(t * 1.3) * speakingEnergy * 0.04 + (this.expr.tilt || 0) * 1.85,
            1,
            6.5,
            dt
        );

        this._aimLimbChain('LeftUpLeg', 'LeftLeg', [0.025, -0.99, 0.03], [0.02, -0.99, -0.04], 6, dt);
        this._aimLimbChain('RightUpLeg', 'RightLeg', [-0.025, -0.99, -0.02], [-0.02, -0.99, -0.04], 6, dt);

        const g1 = speakingEnergy * Math.sin(t * 3.1) * 0.28;
        const g2 = speakingEnergy * Math.cos(t * 2.4) * 0.24;
        this._aimLimbChain(
            'LeftArm',
            'LeftForeArm',
            [0.14, -0.97 + speakingEnergy * 0.25, 0.12 + speakingEnergy * 0.42],
            [0.06 - speakingEnergy * 0.38, -0.92 + speakingEnergy * 1.02 + g2 * 0.4, 0.32 + speakingEnergy * 0.45],
            6.5,
            dt
        );
        this._aimLimbChain(
            'RightArm',
            'RightForeArm',
            [-0.14, -0.97 + speakingEnergy * 0.25, 0.12 + speakingEnergy * 0.42],
            [-0.06 + speakingEnergy * 0.38, -0.92 + speakingEnergy * 1.02 + g1 * 0.4, 0.32 + speakingEnergy * 0.45],
            6.5,
            dt
        );
        this._updateNaturalFingers(dt);
    }

    _updateFaceEyesAndLipSync(dt, vocal) {
        const t = this.elapsed;

        // 1. Autonomous living emotional drift when idle (natural non-smiling poise, varied moods)
        const sinceExternal = (performance.now() - this._lastExternalEmotionAt) / 1000;
        if (this.autoEmotionEnabled && this.phase === 'idle' && t >= this._nextAutoMoodAt && sinceExternal > 4.5) {
            let r = Math.random();
            let chosen = IDLE_MOOD_POOL[0];
            for (const item of IDLE_MOOD_POOL) {
                r -= item.weight;
                if (r <= 0) { chosen = item; break; }
            }
            this._setInternalEmotion(chosen.id, chosen.intensity);
            this._nextAutoMoodAt = t + 4.8 + Math.random() * 5.2;
        }

        // 2. Smoothly blend active situation expression parameters
        const prof = this._getActiveProfile();
        const ei = this.emotionIntensity;
        const smileScale = prof.smile >= 0 ? ei : (0.62 + 0.38 * ei);
        const exprLerp = 1 - Math.exp(-7.2 * dt);
        const poseLerp = 1 - Math.exp(-5.0 * dt);
        const e = this.expr;

        let targetBrowRaise = prof.browRaise * ei + Math.sin(t * 0.9) * 0.06;
        if (this.phase === 'speaking') {
            targetBrowRaise += clamp((vocal.level || 0) * 0.34, 0, 0.28);
        }

        e.smile = lerp(e.smile, prof.smile * smileScale, poseLerp);
        e.browRaise = lerp(e.browRaise, targetBrowRaise, exprLerp);
        e.browAsym = lerp(e.browAsym, (prof.browAsym || 0) * ei + Math.sin(t * 0.55) * 0.03, exprLerp);
        e.browFurrow = lerp(e.browFurrow, (prof.browFurrow || 0) * ei, exprLerp);
        e.eyeOpen = lerp(e.eyeOpen, (prof.eyeOpen || 0) * ei, exprLerp);
        e.cheekLift = lerp(e.cheekLift, (prof.cheekLift || 0) * ei, poseLerp);
        e.lipPurse = lerp(e.lipPurse, (prof.lipPurse || 0) * ei, exprLerp);
        e.winkR = lerp(e.winkR, (prof.wink || 0) * ei, 1 - Math.exp(-10 * dt));
        e.mouthOpenRest = lerp(e.mouthOpenRest, (prof.mouthOpenRest || 0) * ei, exprLerp);
        e.mouthWideRest = lerp(e.mouthWideRest, (prof.mouthWideRest || 0) * ei, exprLerp);
        e.tilt = lerp(e.tilt, (prof.tilt || 0) * ei, poseLerp);
        e.yaw = lerp(e.yaw, (prof.yaw || 0) * ei, poseLerp);
        e.pitch = lerp(e.pitch, (prof.pitch || 0) * ei, poseLerp);

        // 3. Natural blinking (independent L/R so single-eye wink works cleanly!)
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

        const saccadeX = Math.sin(t * 1.9) * 0.016;
        const saccadeY = Math.cos(t * 2.7) * 0.010;
        const gazeX = (this.activity === 'sleeping' || this.activity === 'meditating') ? 0 : this.pointer.x * 0.14 + saccadeX + e.yaw * 0.08;
        const gazeY = (this.activity === 'sleeping' || this.activity === 'meditating') ? 0.08 : -this.pointer.y * 0.10 + saccadeY + e.pitch * 0.06;
        this._setBoneOffset('LeftEye', gazeY, gazeX, 0, 1, 12, dt);
        this._setBoneOffset('RightEye', gazeY, gazeX, 0, 1, 12, dt);

        this._setMorph('eyeLookInLeft', clamp(-gazeX * 1.8, 0, 0.5));
        this._setMorph('eyeLookOutLeft', clamp(gazeX * 1.8, 0, 0.5));
        this._setMorph('eyeLookOutRight', clamp(-gazeX * 1.8, 0, 0.5));
        this._setMorph('eyeLookInRight', clamp(gazeX * 1.8, 0, 0.5));

        // 4. Lip-sync targets (speaking, chewing, or resting expression mouth)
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

        this._applyExpressionMorphs();
    }

    _applyExpressionMorphs() {
        const e = this.expr;
        const s = clamp(e.smile, -0.75, 0.95);
        const browRaise = clamp(e.browRaise, -0.55, 1.0);
        const browAsym = clamp(e.browAsym, -0.9, 0.9);
        const browFurrow = clamp(e.browFurrow, 0, 0.95);
        const eyeOpen = clamp(e.eyeOpen, -0.4, 0.95);
        const cheekLift = clamp(e.cheekLift, 0, 1.0);
        const lipPurse = clamp(e.lipPurse, 0, 0.55);
        const winkR = clamp(e.winkR, 0, 1.0);
        const mouthOpenRest = clamp(e.mouthOpenRest, 0, 0.45);
        const mouthWideRest = clamp(e.mouthWideRest, -0.5, 0.35);

        // Eyes: independent Left/Right blink & wink + widening / squint
        const blinkL = clamp(this.blinkAmount, 0, 1);
        const blinkR = clamp(Math.max(this.blinkAmount, winkR), 0, 1);
        this._setMorph('eyeBlinkLeft', blinkL);
        this._setMorph('eyeBlinkRight', blinkR);
        this._setMorph('eyesClosed', Math.min(blinkL, blinkR));

        this._setMorph('eyeWideLeft', clamp(Math.max(0, eyeOpen) * 0.96, 0, 1));
        this._setMorph('eyeWideRight', clamp(Math.max(0, eyeOpen) * 0.96 * (1 - winkR), 0, 1));
        this._setMorph('eyeSquintLeft', clamp(Math.max(0, -eyeOpen) * 0.72 + cheekLift * 0.48, 0, 0.95));
        this._setMorph('eyeSquintRight', clamp(Math.max(0, -eyeOpen) * 0.72 + cheekLift * 0.48 + winkR * 0.58, 0, 0.95));

        // Eyebrows: symmetric + asymmetric curious/playful + inner knit furrow
        const bRaiseL = browRaise + browAsym * 0.65;
        const bRaiseR = browRaise - browAsym * 0.65;
        this._setMorph('browOuterUpLeft', clamp(bRaiseL * 0.92, 0, 1));
        this._setMorph('browOuterUpRight', clamp(bRaiseR * 0.92, 0, 1));
        this._setMorph('browInnerUp', clamp(browRaise * 0.85 + browFurrow * 0.34, 0, 1));
        this._setMorph('browDownLeft', clamp(browFurrow * 0.90 + Math.max(0, -bRaiseL) * 0.72, 0, 1));
        this._setMorph('browDownRight', clamp(browFurrow * 0.90 + Math.max(0, -bRaiseR) * 0.72, 0, 1));

        // Cheeks & nose crinkle
        this._setMorph('cheekSquintLeft', clamp(cheekLift * 0.82, 0, 0.95));
        this._setMorph('cheekSquintRight', clamp(cheekLift * 0.82 + winkR * 0.28, 0, 0.95));
        const sneer = clamp(Math.max(0, browFurrow - 0.45) * 0.34, 0, 0.26);
        this._setMorph('noseSneerLeft', sneer);
        this._setMorph('noseSneerRight', sneer);

        // Mouth: genuine smile OR relaxed neutral OR poised frown / soft lip press (ZERO duck-face, ZERO perpetual grin!)
        const posSmile = Math.max(0, s);
        const negSmile = Math.max(0, -s);
        const frownAmt = clamp(Math.max(0, negSmile - 0.16) * 0.82, 0, 0.52);
        const pressAmt = clamp(negSmile * 0.34, 0, 0.24);
        const shrugAmt = clamp(Math.max(0, negSmile - 0.32) * 0.28, 0, 0.14);
        const smirkAsym = clamp(Math.max(0, winkR - 0.2) * 0.28, 0, 0.24);

        this._setMorph('mouthSmile', clamp(posSmile * 0.88, 0, 0.95));
        this._setMorph('mouthSmileLeft', clamp(posSmile * 0.76 + smirkAsym, 0, 0.95));
        this._setMorph('mouthSmileRight', clamp(posSmile * 0.76, 0, 0.95));
        this._setMorph('mouthDimpleLeft', clamp(posSmile * 0.34 + smirkAsym * 0.38, 0, 0.45));
        this._setMorph('mouthDimpleRight', clamp(posSmile * 0.34, 0, 0.45));
        this._setMorph('mouthFrownLeft', frownAmt);
        this._setMorph('mouthFrownRight', frownAmt);
        this._setMorph('mouthPressLeft', pressAmt);
        this._setMorph('mouthPressRight', pressAmt);
        this._setMorph('mouthShrugLower', shrugAmt);

        const isOpenSurprise = mouthOpenRest > 0.04;
        const pucker = isOpenSurprise
            ? clamp(lipPurse * 0.38, 0, 0.22)
            : clamp(lipPurse * 0.34, 0, 0.18);
        const funnel = isOpenSurprise
            ? clamp(mouthOpenRest * 1.15 + Math.max(0, -mouthWideRest) * 0.45, 0, 0.38)
            : clamp(Math.max(0, -mouthWideRest) * 0.26, 0, 0.12);
        const stretch = clamp(Math.max(0, mouthWideRest) * 1.1 + Math.max(0, posSmile - 0.45) * 0.24, 0, 0.62);
        this._setMorph('mouthPucker', pucker);
        this._setMorph('mouthFunnel', funnel);
        this._setMorph('mouthStretchLeft', stretch);
        this._setMorph('mouthStretchRight', stretch);

        // Combine speaking jaw + resting surprise/gasp/laugh jaw open (keeps tongue tucked naturally)
        const combinedJaw = clamp(Math.max(this.mouthSmooth.jawOpen, mouthOpenRest * 1.12), 0, 0.68);
        const sealClose = combinedJaw < 0.04 ? clamp(negSmile * 0.35, 0, 0.28) : 0;
        this._setMorph('mouthClose', sealClose);
        this._setMorph('jawOpen', combinedJaw);
        this._setMorph('mouthOpen', combinedJaw * 0.56);
        this._setMorph('viseme_aa', this.mouthSmooth.viseme_aa);
        this._setMorph('viseme_O', Math.max(this.mouthSmooth.viseme_O, mouthOpenRest * 0.52));
        this._setMorph('viseme_E', this.mouthSmooth.viseme_E);
        this._setMorph('viseme_I', this.mouthSmooth.viseme_I);
        this._setMorph('viseme_U', this.mouthSmooth.viseme_U);
        this._setMorph('viseme_PP', this.mouthSmooth.viseme_PP);
    }

    _updateClothAndHair(dt) {
        if (!this.bones.Spine2 || !this.bones.Head || !this.bones.Hips) return;

        this._colliders[0].center.set(0, 0.05, 0).applyMatrix4(this.bones.Head.matrixWorld);
        this._colliders[1].center.set(0, 0.04, 0.01).applyMatrix4(this.bones.Spine2.matrixWorld);
        this._colliders[2].center.set(0, -0.02, 0).applyMatrix4(this.bones.Hips.matrixWorld);

        const breezeFactor = this.activity === 'flying' ? 2.2 : (this.activity === 'walking' ? 1.4 : 0.8);
        this._windVec.set(
            -this.rootVel.x * 5.0 + Math.sin(this.elapsed * 1.4) * 1.0 * breezeFactor,
            -this.rootVel.y * 2.5 + (this.activity === 'flying' ? 1.3 : 0.12),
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
                    const spread = (u - 0.5) * 0.20;
                    out.set(
                        this._tempVecA.x + cosY * spread - sinY * 0.075,
                        this._tempVecA.y + 0.025 - Math.abs(u - 0.5) * 0.02,
                        this._tempVecA.z - sinY * spread - cosY * 0.075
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
            this._updateLedLighting(dt, false);
            if (this.container) {
                this.container.dataset.ready = 'true';
                this.container.dataset.activity = this.activity;
                this.container.dataset.emotion = this.emotion;
                this.container.dataset.situation = this.situationId;
                this.container.dataset.posX = this.rootPos.x.toFixed(2);
                this.container.dataset.posY = this.rootPos.y.toFixed(2);
            }
        }

        if (!this._snapshotMode) {
            this.renderer.render(this.scene, this.camera);
        }
    }

    stop() {
        if (this._rafId) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
    }

    start() {
        if (!this._rafId && !this.disposed) {
            this.clock.getDelta();
            this._rafId = requestAnimationFrame(this._animate);
        }
    }

    dispose() {
        this.disposed = true;
        if (this._rafId) cancelAnimationFrame(this._rafId);
        if (this._resizeObserver) this._resizeObserver.disconnect();
        if (this.renderer) this.renderer.dispose();
    }
}

function initSandhya3D() {
    const stage = document.getElementById('sandhya3dStage');
    if (!stage || stage.dataset.manualInit === 'true') return;
    const engine = new Sandhya3DEngine(stage);
    window.Sandhya3D = engine;
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSandhya3D);
} else {
    initSandhya3D();
}
