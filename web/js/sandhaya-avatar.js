import { SITUATION_BY_ID } from './situation-expressions.js';

/**
 * SandhayaAvatar — 3D-Articulated RGB Light-Dot Face & Hair Physics Engine (WebGL2)
 * Features:
 *  - Natural feminine 3D head turns (left/right yaw, up/down pitch, gentle roll)
 *    with 3D facial depth parallax + dynamic key/fill/rim light tracking
 *  - Spring-physics flowing hair curls with traveling light-sheen waves
 *  - Side-angle fill compensation & elevated shadow floor (zero black dots from any angle)
 *  - Light-dot eye blink, real-time gaze tracking, eyebrow motion & lip-sync
 */

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;

const vec2 POS[4] = vec2[4](
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0),
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0)
);

const vec2 UV[4] = vec2[4](
  vec2(0.0, 0.0),
  vec2(1.0, 0.0),
  vec2(0.0, 1.0),
  vec2(1.0, 1.0)
);

out vec2 v_screenUv;

void main() {
  gl_Position = vec4(POS[gl_VertexID], 0.0, 1.0);
  v_screenUv = UV[gl_VertexID];
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 v_screenUv;
out vec4 outColor;

uniform sampler2D u_tex;
uniform vec2 u_resolution;
uniform vec2 u_texSize;

uniform float u_time;
uniform float u_breath;       // -1..1
uniform float u_blinkL;       // 0..1
uniform float u_blinkR;       // 0..1
uniform vec2  u_gaze;         // -1..1
uniform float u_headTilt;     // roll radians
uniform float u_headYaw;      // -1..1 left/right 3D head turn
uniform float u_headPitch;    // -1..1 up/down 3D head pitch
uniform float u_headSway;     // -1..1
uniform vec2  u_hairSway;     // spring-physics hair displacement (x, y)
uniform float u_browRaise;    // -0.6..1.2
uniform float u_browAsym;     // -1..1 asymmetric curious/playful brow
uniform float u_browFurrow;   // 0..1 inner-brow knit for thoughtful/concerned/focused
uniform float u_smile;        // -0.8..1.0 (negative = relaxed/closed/concerned)
uniform float u_eyeOpen;      // -0.5..1.0 (positive = wide surprised, negative = soft squint)
uniform float u_cheekLift;    // 0..1 Duchenne cheek raise & warmth
uniform float u_lipPurse;     // 0..1 subtle horizontal lip pucker/focus purse

uniform float u_mouthOpen;    // 0..1
uniform float u_mouthWide;    // -1..1
uniform float u_mouthClose;   // 0..1
uniform float u_voiceGlow;    // 0..1
uniform float u_hudMesh;      // 0..1 subtle halo toggle
uniform float u_faceprint;    // 1.0 = True-Color RGB Dots, 0.0 = Blue Dots
uniform vec3  u_ledMoodColor; // Dynamic emotion LED accent hue
uniform float u_ledMoodMix;   // 0..1 emotion LED aura intensity
uniform float u_ledPulse;     // 0..1 transient reaction light wave

const float BASE_ASPECT = 1.095187; // 1024 / 935

float ellipseMask(vec2 p, vec2 center, vec2 radii, float feather) {
  vec2 d = (p - center) / radii;
  d.x *= BASE_ASPECT;
  float dist = length(d);
  return 1.0 - smoothstep(1.0 - feather, 1.0 + feather, dist);
}

float gauss2(vec2 p, vec2 c, vec2 r) {
  vec2 d = (p - c) / r;
  d.x *= BASE_ASPECT;
  return exp(-dot(d, d));
}

vec2 rotate2D(vec2 p, vec2 pivot, float angle) {
  vec2 d = p - pivot;
  d.x *= BASE_ASPECT;
  float c = cos(angle);
  float s = sin(angle);
  vec2 r = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  r.x /= BASE_ASPECT;
  return pivot + r;
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Smooth C2 3D facial height-field for genuine left/right & up/down head turn parallax
float facialDepth(vec2 uv) {
  float headDome = gauss2(uv, vec2(0.510, 0.480), vec2(0.23, 0.29)) * 0.58;
  float nose     = gauss2(uv, vec2(0.504, 0.485), vec2(0.036, 0.088)) * 0.46;
  float noseTip  = gauss2(uv, vec2(0.504, 0.532), vec2(0.030, 0.030)) * 0.26;
  float cheekL   = gauss2(uv, vec2(0.400, 0.515), vec2(0.068, 0.058)) * 0.22;
  float cheekR   = gauss2(uv, vec2(0.618, 0.505), vec2(0.068, 0.058)) * 0.22;
  float lips     = gauss2(uv, vec2(0.522, 0.620), vec2(0.062, 0.034)) * 0.22;
  float chin     = gauss2(uv, vec2(0.518, 0.715), vec2(0.062, 0.050)) * 0.22;
  float neckCol  = gauss2(uv, vec2(0.520, 0.810), vec2(0.130, 0.140)) * 0.25;
  return headDome + nose + noseTip + cheekL + cheekR + lips + chin + neckCol;
}

vec2 articulateFaceUv(vec2 baseUv, float hairMaskApprox) {
  vec2 uv = baseUv;

  float neckMask = smoothstep(0.72, 0.92, baseUv.y);
  uv.y += u_breath * 0.004 * neckMask;

  // 3D Head Yaw (left/right), Pitch (up/down) & graceful Roll around neck pivot
  float headMask = ellipseMask(baseUv, vec2(0.510, 0.455), vec2(0.42, 0.43), 0.50);
  vec2 headPivot = vec2(0.510, 0.780);
  uv = rotate2D(uv, headPivot, -u_headTilt * headMask);

  // 3D depth parallax shift: nose/lips/chin move more than sides/ears when turning left/right or up/down
  float depth = facialDepth(uv);
  float parallaxWeight = (depth - 0.34) * headMask;
  uv.x -= u_headYaw * (0.048 * parallaxWeight + 0.014 * headMask);
  uv.y -= u_headPitch * (0.042 * parallaxWeight + 0.012 * headMask);
  uv.x -= u_headSway * 0.004 * headMask;

  // Slight perspective foreshortening along turn direction so turned side curves smoothly
  float turnPinchX = 1.0 + u_headYaw * (uv.x - 0.510) * 0.22 * headMask;
  uv.x = 0.510 + (uv.x - 0.510) * turnPinchX;

  // Real-physics spring displacement on flowing hair strands (anchored near scalp, swaying at tips)
  float rootDist = smoothstep(0.18, 0.42, length((baseUv - vec2(0.510, 0.440)) * vec2(BASE_ASPECT, 1.0)));
  float strandWave = sin(baseUv.y * 22.0 - u_time * 2.2 + baseUv.x * 8.0) * 0.0045;
  uv.x -= (u_hairSway.x * 0.022 + strandWave) * rootDist * hairMaskApprox;
  uv.y -= (u_hairSway.y * 0.014) * rootDist * hairMaskApprox;

  // Protect ruby bindi & gold nose ring from brow/cheek/lip warps
  float bindiProtect = 1.0 - ellipseMask(uv, vec2(0.487, 0.371), vec2(0.024, 0.022), 0.55) * 0.92;
  float nathProtect = 1.0 - ellipseMask(uv, vec2(0.578, 0.560), vec2(0.050, 0.038), 0.60) * 0.88;

  // Responsive eyebrows (symmetric + asymmetric curious/playful + inner furrow)
  float browRaiseClamped = clamp(u_browRaise, -0.45, 0.95);
  float browFurrowClamped = clamp(u_browFurrow, 0.0, 0.85);
  float browL = ellipseMask(uv, vec2(0.392, 0.352), vec2(0.082, 0.036), 0.65) * bindiProtect;
  float browR = ellipseMask(uv, vec2(0.608, 0.344), vec2(0.082, 0.036), 0.65) * bindiProtect;
  uv.y += (browRaiseClamped + clamp(u_browAsym, -0.85, 0.85) * 0.52) * 0.015 * browL;
  uv.y += (browRaiseClamped - clamp(u_browAsym, -0.85, 0.85) * 0.52) * 0.015 * browR;

  float innerBrowL = ellipseMask(uv, vec2(0.435, 0.356), vec2(0.042, 0.026), 0.60) * bindiProtect;
  float innerBrowR = ellipseMask(uv, vec2(0.562, 0.350), vec2(0.042, 0.026), 0.60) * bindiProtect;
  uv.x -= browFurrowClamped * 0.0042 * innerBrowL;
  uv.x += browFurrowClamped * 0.0042 * innerBrowR;
  uv.y -= browFurrowClamped * 0.0062 * (innerBrowL + innerBrowR);

  // Upper & subtle lower eyelid lift for wide-eyed surprise/curiosity + cheek lift for genuine smiles
  float eyeOpenClamped = clamp(u_eyeOpen, -0.32, 0.88);
  float eyeLidTopL = ellipseMask(uv, vec2(0.408, 0.390), vec2(0.052, 0.022), 0.65);
  float eyeLidTopR = ellipseMask(uv, vec2(0.602, 0.378), vec2(0.052, 0.022), 0.65);
  float eyeLidBotL = ellipseMask(uv, vec2(0.408, 0.422), vec2(0.048, 0.014), 0.60);
  float eyeLidBotR = ellipseMask(uv, vec2(0.602, 0.410), vec2(0.048, 0.014), 0.60);
  uv.y += max(0.0, eyeOpenClamped) * 0.0110 * (eyeLidTopL + eyeLidTopR);
  uv.y -= max(0.0, eyeOpenClamped) * 0.0042 * (eyeLidBotL + eyeLidBotR);

  float cheekRaiseL = ellipseMask(uv, vec2(0.400, 0.515), vec2(0.075, 0.058), 0.65);
  float cheekRaiseR = ellipseMask(uv, vec2(0.618, 0.505), vec2(0.075, 0.058), 0.65) * nathProtect;
  uv.y += clamp(u_cheekLift, 0.0, 1.0) * 0.0058 * (cheekRaiseL + cheekRaiseR);

  // Dynamic smile / relaxed / downturned lip corners + optional lip purse
  float smileClamped = clamp(u_smile, -0.65, 0.92);
  float cornerL = ellipseMask(uv, vec2(0.440, 0.612), vec2(0.046, 0.036), 0.70);
  float cornerR = ellipseMask(uv, vec2(0.605, 0.606), vec2(0.046, 0.036), 0.70) * nathProtect;
  uv.y += smileClamped * 0.0092 * (cornerL + cornerR);
  uv.x -= smileClamped * 0.0052 * cornerL;
  uv.x += smileClamped * 0.0052 * cornerR;

  // Speaking mouth & jaw articulation + natural lip-seal when resting non-smiling
  vec2 mouthCenter = vec2(0.522, 0.620);

  float lipSpreadMask = ellipseMask(uv, mouthCenter, vec2(0.095, 0.048), 0.65) * nathProtect;
  float effWide = u_mouthWide - clamp(u_lipPurse, 0.0, 0.5) * 0.42;
  uv.x -= (uv.x - mouthCenter.x) * (effWide * 0.085) * lipSpreadMask;

  float jawMask = ellipseMask(uv, vec2(0.522, 0.655), vec2(0.095, 0.068), 0.60);
  float belowMouthLine = smoothstep(0.605, 0.630, uv.y);
  float jawDrop = u_mouthOpen * 0.036 * jawMask * belowMouthLine;

  float upperLipMask = ellipseMask(uv, vec2(0.522, 0.595), vec2(0.072, 0.022), 0.65) * nathProtect;
  float upperLift = u_mouthOpen * 0.0055 * upperLipMask;

  float lipSeal = clamp((0.14 - u_smile) * 2.4, 0.0, 1.0) * (1.0 - smoothstep(0.03, 0.14, u_mouthOpen));
  float sealLower = lipSeal * 0.0075 * ellipseMask(uv, vec2(0.522, 0.632), vec2(0.076, 0.024), 0.60);
  float sealUpper = lipSeal * 0.0055 * upperLipMask;

  float closeLower = u_mouthClose * 0.007 * ellipseMask(uv, vec2(0.522, 0.634), vec2(0.076, 0.024), 0.60);
  float closeUpper = u_mouthClose * 0.005 * upperLipMask;

  uv.y -= jawDrop;
  uv.y += upperLift;
  uv.y += closeLower + sealLower;
  uv.y -= closeUpper + sealUpper;

  return uv;
}

vec4 sampleInternalFaceField(vec2 uv) {
  float gazeMaskL = ellipseMask(uv, vec2(0.408, 0.406), vec2(0.034, 0.020), 0.35);
  float gazeMaskR = ellipseMask(uv, vec2(0.602, 0.394), vec2(0.034, 0.020), 0.35);
  vec2 gazeShift = vec2(-u_gaze.x * 0.009, -u_gaze.y * 0.005) * clamp(gazeMaskL + gazeMaskR, 0.0, 1.0);
  vec4 col = texture(u_tex, clamp(uv + gazeShift, 0.01, 0.99));

  // Softly seal the resting portrait teeth when in calm/thoughtful/concerned/neutral moods
  float lipSeal = clamp((0.14 - u_smile) * 2.4, 0.0, 1.0) * (1.0 - smoothstep(0.03, 0.14, u_mouthOpen));
  if (lipSeal > 0.02 && u_mouthOpen <= 0.06) {
    float restGap = ellipseMask(uv, vec2(0.522, 0.616), vec2(0.055, 0.011), 0.42);
    float brightTeeth = smoothstep(0.32, 0.65, luma(col.rgb));
    float seam = exp(-pow((uv.y - 0.617) / 0.0032, 2.0));
    vec3 closedLipCol = mix(vec3(0.70, 0.24, 0.34), vec3(0.38, 0.12, 0.18), seam * 0.72);
    col.rgb = mix(col.rgb, closedLipCol, restGap * brightTeeth * lipSeal * 0.92);
  }

  if (u_mouthOpen > 0.06) {
    float cavityHalfW = mix(0.055, 0.063, clamp(u_mouthWide * 0.5 + 0.5, 0.0, 1.0));
    float cavityTop = 0.614;
    float cavityBottom = 0.622 + u_mouthOpen * 0.024;
    float cavityCenterY = 0.5 * (cavityTop + cavityBottom);
    float cavityHalfH = max(0.002, 0.5 * (cavityBottom - cavityTop));

    float cavDx = (uv.x - 0.522) / cavityHalfW;
    float cavDy = (uv.y - cavityCenterY) / cavityHalfH;
    float archScale = sqrt(max(0.0, 1.0 - cavDx * cavDx));
    float effDy = cavDy / max(archScale, 0.001);
    float cavityDist = sqrt(cavDx * cavDx + effDy * effDy);
    float cavityAlpha = (1.0 - smoothstep(0.68, 1.02, cavityDist)) * smoothstep(0.06, 0.24, u_mouthOpen);
    if (cavityAlpha > 0.002) {
      float vInCav = clamp((uv.y - cavityTop) / max(cavityBottom - cavityTop, 0.001), 0.0, 1.0);
      vec3 deepMouth = vec3(0.10, 0.04, 0.06);
      vec3 teethHint = vec3(0.92, 0.92, 0.96);
      float teethBand = (1.0 - smoothstep(0.0, 0.24, vInCav)) * smoothstep(0.02, 0.14, vInCav);
      col.rgb = mix(col.rgb, mix(deepMouth, teethHint, teethBand * 0.85), cavityAlpha * 0.92);
    }
  }
  return col;
}

vec2 computeLightBlink(vec2 uv, vec2 center, vec2 radii, float blink) {
  if (blink <= 0.01) return vec2(0.0);
  float dx = (uv.x - center.x) / radii.x;
  if (abs(dx) > 1.05) return vec2(0.0);
  float arch = sqrt(max(0.0, 1.0 - dx * dx));
  float upperY = center.y - radii.y * (0.95 * arch + 0.05);
  float lowerY = center.y + radii.y * (0.85 * arch + 0.05);
  float lidEdgeY = mix(upperY, lowerY, clamp(blink, 0.0, 1.0));

  float horiz = 1.0 - smoothstep(0.75, 1.03, abs(dx));
  float insideTop = smoothstep(upperY - 0.005, upperY + 0.002, uv.y);
  float aboveEdge = 1.0 - smoothstep(lidEdgeY - 0.003, lidEdgeY + 0.002, uv.y);
  float lidCover = horiz * insideTop * aboveEdge * smoothstep(0.02, 0.16, blink);
  float lashArc = exp(-pow((uv.y - lidEdgeY) / 0.0032, 2.0)) * horiz * smoothstep(0.06, 0.25, blink);
  return vec2(lidCover, lashArc);
}

vec4 hexGrid(vec2 p) {
  const vec2 r = vec2(1.0, 1.7320508);
  const vec2 h = r * 0.5;
  vec2 a = mod(p, r) - h;
  vec2 b = mod(p - h, r) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  vec2 id = p - gv;
  return vec4(gv, id);
}

void main() {
  float canvasAspect = u_resolution.x / max(u_resolution.y, 1.0);
  float spanV = 0.88;
  float spanU = spanV * (canvasAspect / BASE_ASPECT);
  vec2 baseUv = vec2(0.510, 0.485) + (v_screenUv - 0.5) * vec2(spanU, spanV);

  vec3 obsidianBg = vec3(0.004, 0.009, 0.022);
  if (baseUv.x < 0.02 || baseUv.x > 0.98 || baseUv.y < 0.02 || baseUv.y > 0.98) {
    outColor = vec4(obsidianBg, 1.0);
    return;
  }

  // Calibrated 225-density crisp hexagonal LED lattice
  float dotDensity = 225.0;
  vec2 isoP = vec2((baseUv.x - 0.5) * BASE_ASPECT, baseUv.y - 0.5) * dotDensity;
  vec4 hex = hexGrid(isoP);
  vec2 localOffset = hex.xy;
  vec2 dotCenterIso = hex.zw / dotDensity;
  vec2 dotId = floor(hex.zw * 2.0 + 0.5);
  vec2 dotBaseUv = vec2(dotCenterIso.x / BASE_ASPECT + 0.5, dotCenterIso.y + 0.5);

  // Coarse hair approximation for spring physics before exact pixel sample
  float coarseSkin = max(
    ellipseMask(dotBaseUv, vec2(0.510, 0.490), vec2(0.215, 0.275), 0.34),
    ellipseMask(dotBaseUv, vec2(0.520, 0.790), vec2(0.210, 0.220), 0.36)
  );
  float hairWeight = 1.0 - coarseSkin;

  vec2 animDotUv = articulateFaceUv(dotBaseUv, hairWeight);
  vec4 faceSample = sampleInternalFaceField(animDotUv);
  vec3 rawCol = faceSample.rgb;
  float lum = luma(rawCol);

  float eps = 0.0018;
  float lL = luma(sampleInternalFaceField(articulateFaceUv(dotBaseUv - vec2(eps, 0.0), hairWeight)).rgb);
  float lR = luma(sampleInternalFaceField(articulateFaceUv(dotBaseUv + vec2(eps, 0.0), hairWeight)).rgb);
  float lU = luma(sampleInternalFaceField(articulateFaceUv(dotBaseUv - vec2(0.0, eps), hairWeight)).rgb);
  float lD = luma(sampleInternalFaceField(articulateFaceUv(dotBaseUv + vec2(0.0, eps), hairWeight)).rgb);
  float edge = clamp(length(vec2(lR - lL, lD - lU)) * 3.8, 0.0, 1.0);

  // 1) Ornament Detection (Gold Jhumkas, Nath Hoop & Chain, Ruby Bindi)
  float leftJhumkaZone  = ellipseMask(animDotUv, vec2(0.328, 0.625), vec2(0.044, 0.095), 0.32);
  float rightJhumkaZone = ellipseMask(animDotUv, vec2(0.748, 0.600), vec2(0.050, 0.105), 0.32);
  float nathHoopZone    = ellipseMask(animDotUv, vec2(0.578, 0.562), vec2(0.050, 0.046), 0.36);
  vec2 chainRot = rotate2D(animDotUv, vec2(0.675, 0.495), -0.68);
  float nathChainZone   = ellipseMask(chainRot, vec2(0.675, 0.495), vec2(0.088, 0.025), 0.36);

  float goldYellow = smoothstep(0.07, 0.22, (rawCol.r + rawCol.g) * 0.5 - rawCol.b);
  float jhumkaSpot = clamp(leftJhumkaZone + rightJhumkaZone, 0.0, 1.0) * goldYellow * smoothstep(0.14, 0.42, lum + edge * 0.55);
  float nathSpot   = clamp(nathHoopZone + nathChainZone, 0.0, 1.0) * smoothstep(0.14, 0.34, edge) * smoothstep(0.42, 0.68, lum + edge * 0.35);
  float ornamentSpot = clamp(max(jhumkaSpot, nathSpot), 0.0, 1.0);
  float bindiSpot = ellipseMask(animDotUv, vec2(0.487, 0.371), vec2(0.011, 0.011), 0.35);

  // 2) Foreground Extraction (using articulated UV so silhouette moves seamlessly with 3D head turns!)
  float upperFaceSkin = ellipseMask(animDotUv, vec2(0.510, 0.460), vec2(0.214, 0.268), 0.34);
  float jawCheekSkin  = ellipseMask(animDotUv, vec2(0.518, 0.575), vec2(0.216, 0.142), 0.34);
  float skinOval = clamp(max(upperFaceSkin, jawCheekSkin) * (1.0 - ornamentSpot), 0.0, 1.0);
  float neckCore = ellipseMask(dotBaseUv, vec2(0.520, 0.790), vec2(0.210, 0.220), 0.36);

  float hairCrown = ellipseMask(animDotUv, vec2(0.510, 0.440), vec2(0.440, 0.420), 0.45);
  float hairSides = ellipseMask(dotBaseUv, vec2(0.525, 0.680), vec2(0.475, 0.380), 0.48);
  float hairZone  = clamp(max(hairCrown, hairSides), 0.0, 1.0);
  float isBrownHairPixel = (1.0 - smoothstep(0.32, 0.54, lum)) * step(rawCol.b, rawCol.r + 0.03);
  float hairMask = clamp(hairZone * (1.0 - max(skinOval, neckCore)) * isBrownHairPixel * (1.0 - ornamentSpot), 0.0, 1.0);

  float edgeFadeX = 1.0 - smoothstep(0.41, 0.49, abs(dotBaseUv.x - 0.50));
  float edgeFadeY = 1.0 - smoothstep(0.42, 0.49, abs(dotBaseUv.y - 0.50));
  float frameAlpha = edgeFadeX * edgeFadeY;

  float silhouette = clamp(max(max(skinOval, neckCore), max(hairMask, ornamentSpot)), 0.0, 1.0) * frameAlpha;

  // 3) 3D Normal & Dynamic Studio Lighting (shifts naturally as face turns left/right/up/down!)
  float dX = facialDepth(animDotUv + vec2(0.006, 0.0)) - facialDepth(animDotUv - vec2(0.006, 0.0));
  float dY = facialDepth(animDotUv + vec2(0.0, 0.006)) - facialDepth(animDotUv - vec2(0.0, 0.006));
  vec3 surfNormal = normalize(vec3(-dX * 14.0 + u_headYaw * 0.45, -dY * 14.0 + u_headPitch * 0.38, 1.0));
  vec3 keyLightDir = normalize(vec3(-0.35 + u_headYaw * 0.55, -0.25 + u_headPitch * 0.40, 0.90));
  float diffuse3D = clamp(dot(surfNormal, keyLightDir), 0.25, 1.0);
  // Automatic bilateral fill light on receding cheek/jaw when turning left or right -> ZERO black dots!
  float turnSideFill = abs(u_headYaw) * 0.22 + abs(u_headPitch) * 0.16;

  // 4) Eyes, Gaze & Light-Curtain Blink
  float eyeZoneL = ellipseMask(animDotUv, vec2(0.408, 0.406), vec2(0.058, 0.028), 0.36);
  float eyeZoneR = ellipseMask(animDotUv, vec2(0.602, 0.394), vec2(0.058, 0.028), 0.36);
  float eyeZone = clamp(eyeZoneL + eyeZoneR, 0.0, 1.0);

  vec2 gazeOff = vec2(u_gaze.x * 0.011, u_gaze.y * 0.006);
  float irisL = ellipseMask(animDotUv, vec2(0.408, 0.406) + gazeOff, vec2(0.021, 0.018), 0.40);
  float irisR = ellipseMask(animDotUv, vec2(0.602, 0.394) + gazeOff, vec2(0.021, 0.018), 0.40);
  float irisZone = clamp(irisL + irisR, 0.0, 1.0);
  float scleraZone = clamp(eyeZone * (1.0 - irisZone), 0.0, 1.0);

  float pupilL = ellipseMask(animDotUv, vec2(0.408, 0.406) + gazeOff, vec2(0.007, 0.007), 0.35);
  float pupilR = ellipseMask(animDotUv, vec2(0.602, 0.394) + gazeOff, vec2(0.007, 0.007), 0.35);
  float pupilZone = clamp(pupilL + pupilR, 0.0, 1.0);

  float catchL = ellipseMask(animDotUv, vec2(0.403, 0.400) + gazeOff, vec2(0.0055, 0.0055), 0.35);
  float catchR = ellipseMask(animDotUv, vec2(0.597, 0.388) + gazeOff, vec2(0.0055, 0.0055), 0.35);
  float catchlight = clamp(catchL + catchR, 0.0, 1.0);

  vec2 blinkDataL = computeLightBlink(animDotUv, vec2(0.408, 0.406), vec2(0.058, 0.026), u_blinkL);
  vec2 blinkDataR = computeLightBlink(animDotUv, vec2(0.602, 0.394), vec2(0.058, 0.026), u_blinkR);
  float squintCover = max(0.0, -u_eyeOpen) * 0.55 * (
    ellipseMask(animDotUv, vec2(0.408, 0.422), vec2(0.056, 0.012), 0.50) +
    ellipseMask(animDotUv, vec2(0.602, 0.410), vec2(0.056, 0.012), 0.50)
  );
  float lidCover = clamp(blinkDataL.x + blinkDataR.x + squintCover, 0.0, 1.0);
  float lashArc  = clamp(blinkDataL.y + blinkDataR.y, 0.0, 1.0);

  float browZone = clamp(
    ellipseMask(animDotUv, vec2(0.392, 0.352), vec2(0.072, 0.022), 0.45) +
    ellipseMask(animDotUv, vec2(0.608, 0.344), vec2(0.072, 0.022), 0.45),
    0.0, 1.0
  );

  // Lips & Teeth (suppress resting teeth highlight when calm/thoughtful/concerned)
  float lipSealMask = clamp((0.14 - u_smile) * 2.4, 0.0, 1.0) * (1.0 - smoothstep(0.03, 0.14, u_mouthOpen));
  float mouthOuter = ellipseMask(animDotUv, vec2(0.522, 0.625), vec2(0.086, 0.038), 0.40);
  float teethGap = ellipseMask(animDotUv, vec2(0.522, 0.616), vec2(0.054, 0.011 + u_mouthOpen * 0.014), 0.35);
  float teethLight = teethGap * smoothstep(0.30, 0.62, lum) * (1.0 - lipSealMask * 0.94);
  float pinkLips = clamp(mouthOuter * (1.0 - teethLight), 0.0, 1.0);

  // 5) Zero-Black-Dot Energy Calibration + Dynamic 3D Lighting + Flowing Hair Light Sheen
  float shadowSideFill = ellipseMask(animDotUv, vec2(0.640, 0.590), vec2(0.115, 0.270), 0.58);
  float hairlineFill   = ellipseMask(animDotUv, vec2(0.510, 0.245), vec2(0.210, 0.085), 0.55);
  float studioFill     = clamp(max(shadowSideFill, hairlineFill) * max(skinOval, neckCore), 0.0, 1.0);

  float liftedLum = pow(clamp((lum - 0.02) / 0.88, 0.0, 1.0), 0.68);
  // Elevated minimum luminous floor (0.28) across skin & neck so NO black dots appear from any angle!
  float baseSkinEnergy = clamp(liftedLum * 0.72 + 0.24 * max(skinOval, neckCore) + edge * 0.20 + turnSideFill, 0.26, 0.96);
  baseSkinEnergy *= mix(0.86, 1.08, diffuse3D);
  baseSkinEnergy = mix(baseSkinEnergy, max(baseSkinEnergy, 0.48 + 0.20 * liftedLum), studioFill * 0.75);
  float featureEnergy = baseSkinEnergy;

  // Flowing Hair Physics + Traveling Silk Light-Sheen Waves!
  float curlWave = 0.5 + 0.5 * sin(animDotUv.y * 50.0 + sin(animDotUv.x * 22.0 + u_hairSway.x * 5.0) * 2.4 - u_time * 1.4);
  float sheenWave = exp(-pow((animDotUv.y - (0.36 + 0.28 * sin(u_time * 0.85 + animDotUv.x * 3.5 + u_hairSway.x * 4.0))) / 0.12, 2.0));
  float hairEnergy = clamp(pow(lum * 3.4, 0.70) * 0.62 + edge * 0.36 + curlWave * 0.22 + sheenWave * 0.24, 0.28, 0.88);
  featureEnergy = mix(featureEnergy, hairEnergy, hairMask);

  // Eye open vs closed light-dot control (rich dark brown irises + expressive catchlights)
  float openEyeEnergy = clamp(liftedLum * 0.98 + edge * 0.28 + 0.12, 0.24, 0.96);
  openEyeEnergy = mix(openEyeEnergy, 0.38, irisZone * 0.80);
  openEyeEnergy = mix(openEyeEnergy, 0.20, pupilZone * 0.85);
  float catchSpark = 0.96 + max(0.0, u_eyeOpen) * 0.22 + u_ledPulse * 0.14;
  openEyeEnergy = max(openEyeEnergy, catchlight * catchSpark);
  float closedLidEnergy = mix(0.46, 0.26, lashArc);
  float eyeEnergy = mix(openEyeEnergy, closedLidEnergy, lidCover);
  featureEnergy = mix(featureEnergy, eyeEnergy, eyeZone * 0.92);

  featureEnergy = mix(featureEnergy, clamp(liftedLum * 0.88 + edge * 0.25 + 0.18, 0.28, 0.82), browZone * 0.55);
  featureEnergy = max(featureEnergy, ornamentSpot * (0.60 + 0.38 * lum));
  featureEnergy = mix(featureEnergy, 0.48, bindiSpot * 0.92);
  featureEnergy = max(featureEnergy, teethLight * 0.95);
  featureEnergy = max(featureEnergy, pinkLips * max(0.46, liftedLum * 0.90));

  // Living LED emotional ripple wave across the dot matrix
  float radialDist = length((animDotUv - vec2(0.510, 0.480)) * vec2(BASE_ASPECT, 1.0));
  float ledBreathWave = 0.5 + 0.5 * sin(radialDist * 18.0 - u_time * 2.6);
  float reactionWave = exp(-pow((radialDist - fract(u_time * 0.65) * 0.65) / 0.14, 2.0)) * u_ledPulse;
  featureEnergy += (ledBreathWave * u_ledMoodMix * 0.055 + reactionWave * 0.14) * silhouette;

  float dotEnergy = clamp(featureEnergy * silhouette, 0.0, 1.0);

  // Emotion-reactive ambient outer LED constellation
  float idHash = hash21(dotId);
  float starThreshold = mix(0.978, 0.962, clamp(u_ledMoodMix * 0.7 + u_ledPulse * 0.4, 0.0, 1.0));
  float starSpeed = 1.6 + u_ledMoodMix * 1.4 + u_ledPulse * 2.0;
  float outerStar = (1.0 - silhouette) * frameAlpha * step(starThreshold, idHash)
    * (0.16 + 0.24 * (0.5 + 0.5 * sin(u_time * starSpeed + idHash * 29.0)) + u_ledPulse * 0.18);
  dotEnergy = max(dotEnergy, outerStar);

  // Crisp circular LED dots with elevated minimum dot radius (no tiny black dots!)
  float dist = length(localOffset);
  float dotRadius = mix(0.16, 0.44, dotEnergy);
  float coreDot = 1.0 - smoothstep(dotRadius * 0.65, dotRadius, dist);
  float tightEdgeGlow = exp(-pow(dist / max(0.11, dotRadius * 0.74), 2.0))
    * (0.07 + 0.08 * u_hudMesh + 0.06 * u_ledMoodMix + 0.10 * reactionWave);

  // 6) Clean Semantic Light Palette + Dynamic 3D Light Shift + Living Emotion LED Aura
  vec3 skinShadow = vec3(0.80, 0.50, 0.42);
  vec3 skinMid    = vec3(0.96, 0.68, 0.56);
  vec3 skinHigh   = vec3(1.00, 0.85, 0.74);
  vec3 skinLightColor = mix(skinShadow, skinMid, smoothstep(0.10, 0.50, lum + turnSideFill * 0.5));
  skinLightColor = mix(skinLightColor, skinHigh, smoothstep(0.50, 0.88, lum + diffuse3D * 0.14));

  float cheekBlush = clamp(
    ellipseMask(animDotUv, vec2(0.395, 0.525), vec2(0.080, 0.068), 0.65) +
    ellipseMask(animDotUv, vec2(0.625, 0.515), vec2(0.080, 0.068), 0.65),
    0.0, 1.0
  );
  skinLightColor = mix(skinLightColor, vec3(1.00, 0.46, 0.52), cheekBlush * (0.14 + u_cheekLift * 0.36));

  // Brownish hair lights with copper-amber traveling sheen
  vec3 brownDeep   = vec3(0.48, 0.25, 0.13);
  vec3 brownBronze = vec3(0.88, 0.52, 0.26);
  vec3 hairLightColor = mix(brownDeep, brownBronze, clamp(smoothstep(0.06, 0.30, lum + edge * 0.25) + sheenWave * 0.45, 0.0, 1.0));

  vec3 triadSpark = mod(dotId.x + dotId.y, 3.0) < 0.5
    ? vec3(1.04, 0.98, 0.98)
    : mod(dotId.x + dotId.y, 3.0) < 1.5
    ? vec3(0.98, 1.04, 0.98)
    : vec3(0.98, 0.98, 1.05);

  vec3 semanticColor = mix(skinLightColor, hairLightColor, hairMask) * triadSpark;

  // Living LED mood rim & aura light (distinct emotional color aura while keeping face crisp)
  float ledRimZone = clamp(edge * 0.44 + smoothstep(0.20, 0.44, radialDist) * 0.68, 0.0, 1.0);
  float ledAuraMix = ledRimZone * (u_ledMoodMix * 0.44 + reactionWave * 0.28) * (1.0 - eyeZone * 0.85);
  semanticColor = mix(semanticColor, u_ledMoodColor, clamp(ledAuraMix, 0.0, 0.68));

  // Eyes: deep dark brown irises + ivory sclera + white catchlight; closed eye -> warm skin lid + brow-lash line
  vec3 openEyeCol = semanticColor;
  openEyeCol = mix(openEyeCol, vec3(0.42, 0.18, 0.08), irisZone * 0.92);
  openEyeCol = mix(openEyeCol, vec3(0.98, 0.98, 1.00), scleraZone * smoothstep(0.18, 0.62, lum) * 0.90);
  openEyeCol = mix(openEyeCol, mix(vec3(1.0), u_ledMoodColor, u_ledMoodMix * 0.25), catchlight);
  vec3 closedEyeCol = mix(skinLightColor, vec3(0.44, 0.26, 0.24), lashArc);
  semanticColor = mix(semanticColor, mix(openEyeCol, closedEyeCol, lidCover), eyeZone);

  // Gold Ornaments, Complete Dark Red Bindi, Pink Lips, White Teeth
  vec3 goldOrnamentColor = mix(vec3(1.00, 0.74, 0.18), vec3(1.00, 0.94, 0.76), smoothstep(0.58, 0.88, lum));
  semanticColor = mix(semanticColor, goldOrnamentColor, ornamentSpot * 0.96);
  semanticColor = mix(semanticColor, vec3(0.68, 0.02, 0.03), bindiSpot * 0.98);
  vec3 lipTone = mix(vec3(0.92, 0.28, 0.50), vec3(1.00, 0.34, 0.60), clamp(u_smile * 0.5 + 0.5, 0.0, 1.0));
  semanticColor = mix(semanticColor, lipTone, pinkLips * 0.90);
  semanticColor = mix(semanticColor, vec3(1.00, 1.00, 1.00), teethLight * 0.98);

  // Outer ambient stars carry the live emotional LED hue
  vec3 starColor = mix(vec3(0.45, 0.82, 1.0), u_ledMoodColor, clamp(0.45 + u_ledMoodMix * 0.45, 0.0, 0.92));
  semanticColor = mix(starColor, semanticColor, silhouette);

  vec3 blueDotColor = mix(vec3(0.18, 0.45, 1.0), u_ledMoodColor, clamp(0.32 + u_ledMoodMix * 0.45, 0.0, 0.85));
  vec3 dotColor = mix(blueDotColor, semanticColor, u_faceprint);

  float mouthZone = ellipseMask(animDotUv, vec2(0.522, 0.625), vec2(0.11, 0.07), 0.65);
  float speakPulse = 1.0 + u_voiceGlow * mouthZone * 0.45;

  float lightIntensity = (coreDot * 1.12 + tightEdgeGlow) * dotEnergy * speakPulse;
  vec3 finalRgb = obsidianBg + dotColor * lightIntensity;

  outColor = vec4(finalRgb, 1.0);
}
`;

const EMOTION_PROFILES = {
  calm:       { smile: -0.22, browRaise: -0.04, browAsym:  0.00, browFurrow: 0.06, eyeOpen: -0.08, cheekLift: 0.00, tilt:  0.000, ledColor: [0.42, 0.80, 1.00], ledMix: 0.28 },
  warm:       { smile:  0.24, browRaise:  0.10, browAsym:  0.04, browFurrow: 0.00, eyeOpen:  0.04, cheekLift: 0.24, tilt:  0.014, ledColor: [1.00, 0.76, 0.42], ledMix: 0.36 },
  happy:      { smile:  0.80, browRaise:  0.30, browAsym:  0.05, browFurrow: 0.00, eyeOpen: -0.18, cheekLift: 0.85, tilt:  0.022, ledColor: [1.00, 0.64, 0.48], ledMix: 0.56 },
  playful:    { smile:  0.60, browRaise:  0.24, browAsym:  0.58, browFurrow: 0.00, eyeOpen:  0.12, cheekLift: 0.62, tilt:  0.036, ledColor: [1.00, 0.44, 0.78], ledMix: 0.58 },
  curious:    { smile: -0.06, browRaise:  0.46, browAsym:  0.65, browFurrow: 0.00, eyeOpen:  0.38, cheekLift: 0.05, tilt:  0.038, ledColor: [0.22, 0.94, 1.00], ledMix: 0.58 },
  thoughtful: { smile: -0.34, browRaise: -0.16, browAsym: -0.22, browFurrow: 0.48, eyeOpen: -0.12, cheekLift: 0.00, tilt: -0.026, ledColor: [0.52, 0.48, 1.00], ledMix: 0.52 },
  focused:    { smile: -0.40, browRaise: -0.18, browAsym:  0.00, browFurrow: 0.64, eyeOpen:  0.16, cheekLift: 0.00, tilt: -0.012, ledColor: [0.30, 0.68, 1.00], ledMix: 0.50 },
  empathetic: { smile: -0.14, browRaise:  0.22, browAsym:  0.12, browFurrow: 0.45, eyeOpen:  0.06, cheekLift: 0.12, tilt:  0.028, ledColor: [0.84, 0.56, 0.98], ledMix: 0.52 },
  concerned:  { smile: -0.58, browRaise:  0.10, browAsym: -0.15, browFurrow: 0.76, eyeOpen:  0.18, cheekLift: 0.00, tilt: -0.020, ledColor: [0.96, 0.52, 0.38], ledMix: 0.56 },
  surprised:  { smile: -0.10, browRaise:  0.86, browAsym:  0.10, browFurrow: 0.00, eyeOpen:  0.82, cheekLift: 0.10, tilt: -0.015, ledColor: [0.64, 0.98, 1.00], ledMix: 0.72 },
};

const IDLE_MOOD_POOL = [
  { emotion: 'calm', weight: 0.38, intensity: 0.75 },
  { emotion: 'thoughtful', weight: 0.24, intensity: 0.68 },
  { emotion: 'curious', weight: 0.20, intensity: 0.66 },
  { emotion: 'warm', weight: 0.12, intensity: 0.55 },
  { emotion: 'playful', weight: 0.06, intensity: 0.58 },
];

export class SandhayaAvatar {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.imageSrc = options.imageSrc || './assets/sandhaya-face.jpg';

    this.state = 'idle';
    this.emotion = 'calm';
    this.situationId = 'calm_neutral';
    this.situationLabel = 'Calm Presence';
    this.emotionIntensity = 0.75;
    this.expressiveness = 1.0;
    this.hudMeshEnabled = true;
    this.faceprintMode = true;
    this.autoEmotionEnabled = options.autoEmotion !== false;
    this._lastExternalEmotionAt = 0;

    this.analyser = null;
    this.freqData = null;

    this.syntheticOpen = 0;
    this.syntheticWide = 0;
    this.syntheticClose = 0;
    this.syntheticActive = false;
    this.userVoiceLevel = 0;

    // Interactive pointer tracking for natural head/eye look from any side
    this.pointerX = 0;
    this.pointerY = 0;
    this.pointerActive = false;
    this._pointerLastMoved = 0;

    this._anim = {
      breathPhase: 0,
      blinkL: 0,
      blinkR: 0,
      nextBlinkAt: 2.2,
      blinkTimer: 0,
      blinking: false,
      doubleBlinkPending: false,
      gazeX: 0,
      gazeY: 0,
      targetGazeX: 0,
      targetGazeY: 0,
      nextSaccadeAt: 1.1,
      headTilt: 0,
      headYaw: 0,
      headPitch: 0,
      targetYaw: 0,
      targetPitch: 0,
      nextPoseAt: 1.8,
      prevYaw: 0,
      prevPitch: 0,
      headSway: 0,
      // Spring-damper hair physics state
      hairX: 0,
      hairY: 0,
      hairVx: 0,
      hairVy: 0,
      browRaise: -0.04,
      browAsym: 0,
      browFurrow: 0.06,
      smile: -0.22,
      eyeOpen: -0.08,
      cheekLift: 0,
      lipPurse: 0,
      winkR: 0,
      ledR: 0.42,
      ledG: 0.80,
      ledB: 1.0,
      ledMix: 0.28,
      ledPulse: 0.25,
      surpriseBurst: 0,
      nextAutoMoodAt: 3.5,
      mouthOpen: 0,
      mouthWide: 0,
      mouthClose: 0,
      voiceGlow: 0,
      hudMesh: 1.0,
      faceprint: 1.0,
      nodPulse: 0,
      lastTime: performance.now(),
    };

    this._rafId = null;
    this._ready = false;
    this._texSize = [1024, 935];

    this._initGL();
    this._loadTexture(this.imageSrc);
    this._bindPointerLook();
  }

  _bindPointerLook() {
    this._onPointerMove = (ev) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      this.pointerX = Math.max(-1, Math.min(1, (ev.clientX / w - 0.5) * 2));
      this.pointerY = Math.max(-1, Math.min(1, (ev.clientY / h - 0.5) * 2));
      this.pointerActive = true;
      this._pointerLastMoved = performance.now();
    };
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
  }

  _initGL() {
    const gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('WebGL2 is required for SandhayaAvatar.');
    this.gl = gl;

    const vs = this._compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = this._compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('Shader link error: ' + gl.getProgramInfoLog(prog));
    }
    this.program = prog;
    gl.useProgram(prog);

    const names = [
      'u_tex', 'u_resolution', 'u_texSize',
      'u_time', 'u_breath', 'u_blinkL', 'u_blinkR',
      'u_gaze', 'u_headTilt', 'u_headYaw', 'u_headPitch', 'u_headSway',
      'u_hairSway', 'u_browRaise', 'u_browAsym', 'u_browFurrow',
      'u_smile', 'u_eyeOpen', 'u_cheekLift', 'u_lipPurse',
      'u_mouthOpen', 'u_mouthWide', 'u_mouthClose', 'u_voiceGlow',
      'u_hudMesh', 'u_faceprint', 'u_ledMoodColor', 'u_ledMoodMix', 'u_ledPulse',
    ];
    this.uniforms = {};
    for (const name of names) {
      this.uniforms[name] = gl.getUniformLocation(prog, name);
    }

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
  }

  _compileShader(type, src) {
    const gl = this.gl;
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error('Shader compile error: ' + log);
    }
    return shader;
  }

  _loadTexture(src) {
    const gl = this.gl;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      this._texSize = [img.naturalWidth || 1024, img.naturalHeight || 935];
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.texture = tex;
      this._ready = true;
      this.start();
    };
    img.src = src;
  }

  triggerScan() {}

  connectAudioNode(audioContext, sourceNode) {
    if (!audioContext || !sourceNode) return;
    if (!this.analyser || this.analyser.context !== audioContext) {
      this.analyser = audioContext.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.45;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
    }
    try { sourceNode.connect(this.analyser); } catch { /* ignore */ }
  }

  disconnectAudio() {
    this.analyser = null;
    this.freqData = null;
  }

  driveSpeechEnvelope(openness, wide = 0, close = 0, active = true) {
    this.syntheticOpen = Math.max(0, Math.min(1, openness));
    this.syntheticWide = Math.max(-1, Math.min(1, wide));
    this.syntheticClose = Math.max(0, Math.min(1, close));
    this.syntheticActive = active;
  }

  setState(nextState) {
    if (this.state === nextState) return;
    this.state = nextState;
    if (nextState === 'thinking') {
      this._anim.targetGazeX = 0.55;
      this._anim.targetGazeY = -0.35;
      this._anim.targetYaw = 0.36;
      this._anim.targetPitch = -0.22;
      this._triggerBlink();
      this._setInternalEmotion(Math.random() < 0.55 ? 'focused' : 'thoughtful', 0.78);
    } else if (nextState === 'listening') {
      this._anim.targetGazeX = 0;
      this._anim.targetGazeY = 0;
      this._anim.targetYaw = 0.14;
      this._anim.targetPitch = 0;
      this._setInternalEmotion('curious', 0.65);
    } else if (nextState === 'speaking') {
      this._anim.targetGazeX = 0;
      this._anim.targetGazeY = 0;
      this._anim.targetYaw = 0;
      this._anim.targetPitch = 0;
      this._anim.ledPulse = Math.max(this._anim.ledPulse, 0.55);
    } else if (nextState === 'idle') {
      this._anim.nextAutoMoodAt = performance.now() / 1000 + 2.8 + Math.random() * 2.5;
    }
  }

  _setInternalEmotion(emotion, intensity = 0.7) {
    const sit = SITUATION_BY_ID[emotion];
    if (sit) {
      const changed = this.situationId !== sit.id;
      this.situationId = sit.id;
      this.situationLabel = sit.label;
      this.emotion = sit.baseMood;
      this.emotionIntensity = Math.max(0, Math.min(1, intensity));
      if (changed) {
        this._anim.ledPulse = Math.max(this._anim.ledPulse, 0.80 * this.emotionIntensity);
        if (sit.mouthOpenRest > 0.02) {
          this._anim.surpriseBurst = Math.max(this._anim.surpriseBurst, sit.mouthOpenRest * this.emotionIntensity);
        }
      }
      return;
    }

    const key = EMOTION_PROFILES[emotion] ? emotion : 'calm';
    const moodDefault = {
      calm: 'calm_neutral', warm: 'warm_welcome', happy: 'proud_achievement',
      playful: 'playful_tease', curious: 'raised_brow_question', thoughtful: 'deep_philosophy',
      focused: 'deep_concentration', empathetic: 'vulnerable_listening',
      concerned: 'serious_bad_news', surprised: 'wow_shock',
    }[key] || 'calm_neutral';
    const changed = this.emotion !== key || this.situationId !== moodDefault;
    this.emotion = key;
    this.situationId = moodDefault;
    this.situationLabel = SITUATION_BY_ID[moodDefault]?.label || key;
    this.emotionIntensity = Math.max(0, Math.min(1, intensity));
    if (changed) {
      this._anim.ledPulse = Math.max(this._anim.ledPulse, 0.78 * this.emotionIntensity);
      if (key === 'surprised') {
        this._anim.surpriseBurst = 0.28 * this.emotionIntensity;
      }
    }
  }

  setEmotion(emotion, intensity = 0.7) {
    this._lastExternalEmotionAt = performance.now();
    this._setInternalEmotion(emotion, intensity);
  }

  setSituation(situationId, intensity = 0.85) {
    this.setEmotion(situationId, intensity);
  }

  /** Immediately snap expression physics & render one frame (useful for verification). */
  snapToSituation(situationId, intensity = 0.85) {
    this.setSituation(situationId, intensity);
    const prof = SITUATION_BY_ID[this.situationId] || EMOTION_PROFILES[this.emotion] || EMOTION_PROFILES.calm;
    const a = this._anim;
    const ei = this.emotionIntensity;
    a.smile = prof.smile * (prof.smile >= 0 ? ei : 0.55 + 0.45 * ei);
    a.browRaise = prof.browRaise * ei;
    a.browAsym = prof.browAsym * ei;
    a.browFurrow = prof.browFurrow * ei;
    a.eyeOpen = prof.eyeOpen * ei;
    a.cheekLift = prof.cheekLift * ei;
    a.lipPurse = (prof.lipPurse || 0) * ei;
    a.headTilt = prof.tilt * ei;
    a.headYaw = (prof.yaw || 0) * ei;
    a.headPitch = (prof.pitch || 0) * ei;
    a.mouthOpen = prof.mouthOpenRest || 0;
    a.mouthWide = prof.mouthWideRest || 0;
    a.winkR = (prof.wink || 0) * ei;
    a.blinking = false;
    a.nextBlinkAt = (performance.now() / 1000) + 10.0;
    a.blinkL = 0;
    a.blinkR = a.winkR;
    a.ledR = prof.ledColor[0];
    a.ledG = prof.ledColor[1];
    a.ledB = prof.ledColor[2];
    a.ledMix = prof.ledMix * (0.55 + 0.45 * ei);
    a.ledPulse = 0.75;
    if (this._ready) this._render(performance.now());
  }

  setExpressiveness(val) {
    this.expressiveness = Math.max(0.2, Math.min(1.6, Number(val) || 1.0));
  }

  setHudMesh(enabled) {
    this.hudMeshEnabled = Boolean(enabled);
  }

  setFaceprintMode(rgbDotsMode) {
    this.faceprintMode = Boolean(rgbDotsMode);
  }

  setUserVoiceLevel(level) {
    this.userVoiceLevel = Math.max(0, Math.min(1, level));
  }

  triggerNod(strength = 1.0) {
    this._anim.nodPulse = Math.max(this._anim.nodPulse, strength);
  }

  /** Programmatically turn Sandhaya's head left/right (-1..1) and up/down (-1..1). */
  setHeadAngle(yaw, pitch = 0) {
    this._anim.targetYaw = Math.max(-1, Math.min(1, yaw));
    this._anim.targetPitch = Math.max(-1, Math.min(1, pitch));
    this._anim.nextPoseAt = performance.now() / 1000 + 3.0;
  }

  getTelemetry() {
    return {
      mouthOpen: this._anim.mouthOpen,
      voiceGlow: this._anim.voiceGlow,
      blink: Math.max(this._anim.blinkL, this._anim.blinkR),
      state: this.state,
      emotion: this.emotion,
      situation: this.situationId,
      situationLabel: this.situationLabel,
    };
  }

  _triggerBlink(allowDouble = false) {
    this._anim.blinking = true;
    this._anim.blinkTimer = 0;
    this._anim.doubleBlinkPending = allowDouble && Math.random() < 0.25;
  }

  start() {
    if (this._rafId !== null) return;
    this._anim.lastTime = performance.now();
    const loop = (now) => {
      this._render(now);
      this._rafId = requestAnimationFrame(loop);
    };
    this._rafId = requestAnimationFrame(loop);
  }

  stop() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  _resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  _sampleAudioLipTargets() {
    if (!this.analyser || !this.freqData) return null;
    this.analyser.getByteFrequencyData(this.freqData);
    const sampleRate = this.analyser.context.sampleRate || 48000;
    const binHz = (sampleRate / 2) / this.freqData.length;

    let lowSum = 0, lowCount = 0;
    let midSum = 0, midCount = 0;
    let highSum = 0, highCount = 0;

    for (let i = 0; i < this.freqData.length; i++) {
      const hz = i * binHz;
      const v = this.freqData[i] / 255;
      if (hz >= 180 && hz <= 750) { lowSum += v; lowCount++; }
      else if (hz > 750 && hz <= 2600) { midSum += v; midCount++; }
      else if (hz > 2600 && hz <= 5500) { highSum += v; highCount++; }
    }

    const low = lowCount ? lowSum / lowCount : 0;
    const mid = midCount ? midSum / midCount : 0;
    const high = highCount ? highSum / highCount : 0;
    const energy = low * 0.65 + mid * 0.25 + high * 0.10;
    if (energy < 0.03) return { open: 0, wide: 0, close: 0, energy: 0 };

    const open = Math.min(1, Math.pow(Math.max(0, (low * 1.45 + mid * 0.55) - 0.04), 0.85));
    const wide = Math.max(-0.85, Math.min(0.9, (mid + high * 0.9 - low * 0.75) * 2.2));
    const close = energy < 0.085 ? 0.35 : 0;
    return { open, wide, close, energy };
  }

  _updatePhysics(now) {
    const a = this._anim;
    const dt = Math.min(0.05, Math.max(0.001, (now - a.lastTime) / 1000));
    a.lastTime = now;
    const t = now / 1000;
    const exp = this.expressiveness;

    a.breathPhase += dt * 1.45;
    const breath = Math.sin(a.breathPhase) * 0.75 + Math.sin(a.breathPhase * 0.5) * 0.25;

    // 1. Natural blinking
    if (!a.blinking && t >= a.nextBlinkAt) {
      this._triggerBlink(true);
      a.nextBlinkAt = t + 2.4 + Math.random() * 2.8;
    }
    if (a.blinking) {
      a.blinkTimer += dt;
      const p = a.blinkTimer / 0.18;
      if (p >= 1) {
        a.blinkL = 0; a.blinkR = 0; a.blinking = false;
        if (a.doubleBlinkPending) {
          a.doubleBlinkPending = false;
          a.nextBlinkAt = t + 0.10;
        }
      } else {
        const v = p < 0.38
          ? Math.sin((p / 0.38) * Math.PI * 0.5)
          : Math.cos(((p - 0.38) / 0.62) * Math.PI * 0.5);
        a.blinkL = v;
        a.blinkR = Math.min(1, v * 0.98);
      }
    }

    // 2. Natural feminine 3D head turns (left/right yaw & up/down pitch) + interactive pointer follow
    const pointerFresh = this.pointerActive && (now - this._pointerLastMoved < 3500);
    if (t >= a.nextPoseAt) {
      if (this.state === 'thinking') {
        a.targetYaw = (Math.random() > 0.4 ? 0.38 : -0.34);
        a.targetPitch = -0.24;
      } else if (this.state === 'speaking') {
        a.targetYaw = (Math.random() - 0.5) * 0.44;
        a.targetPitch = (Math.random() - 0.5) * 0.26;
      } else {
        a.targetYaw = (Math.random() - 0.5) * 0.56;
        a.targetPitch = (Math.random() - 0.5) * 0.32;
      }
      a.nextPoseAt = t + 1.8 + Math.random() * 2.4;
    }

    const desiredYaw = pointerFresh ? this.pointerX * 0.55 : a.targetYaw;
    const desiredPitch = pointerFresh ? this.pointerY * 0.36 : a.targetPitch;
    const headLerp = 1 - Math.exp(-3.2 * dt);
    a.prevYaw = a.headYaw;
    a.prevPitch = a.headPitch;
    a.headYaw += (desiredYaw * exp - a.headYaw) * headLerp;
    a.headPitch += (desiredPitch * exp - a.headPitch) * headLerp;

    // 3. Eye gaze follows pointer or performs natural saccades
    if (t >= a.nextSaccadeAt) {
      if (this.state === 'thinking') {
        a.targetGazeX = (Math.random() > 0.3 ? 0.55 : -0.45) + (Math.random() - 0.5) * 0.20;
        a.targetGazeY = -0.35 + (Math.random() - 0.5) * 0.18;
        a.nextSaccadeAt = t + 0.7 + Math.random() * 0.9;
      } else {
        a.targetGazeX = (Math.random() - 0.5) * 0.46;
        a.targetGazeY = (Math.random() - 0.5) * 0.28;
        a.nextSaccadeAt = t + 0.9 + Math.random() * 1.6;
      }
    }
    const gTargetX = pointerFresh ? this.pointerX * 0.65 : a.targetGazeX;
    const gTargetY = pointerFresh ? this.pointerY * 0.45 : a.targetGazeY;
    const gazeLerp = 1 - Math.exp(-10 * dt);
    a.gazeX += (gTargetX - a.gazeX) * gazeLerp;
    a.gazeY += (gTargetY - a.gazeY) * gazeLerp;

    // 4. Real spring-damper physics for flowing hair (reacts to head turn inertia + gentle breeze)
    const yawVel = (a.headYaw - a.prevYaw) / dt;
    const pitchVel = (a.headPitch - a.prevPitch) / dt;
    const breezeX = Math.sin(t * 1.15) * 0.24 + Math.sin(t * 2.35) * 0.10;
    const breezeY = Math.cos(t * 0.95) * 0.12;
    const kSpring = 22.0;
    const cDamp = 5.2;
    const ax = (breezeX - yawVel * 0.45 - a.hairX) * kSpring - a.hairVx * cDamp;
    const ay = (breezeY - pitchVel * 0.35 - a.hairY) * kSpring - a.hairVy * cDamp;
    a.hairVx += ax * dt;
    a.hairVy += ay * dt;
    a.hairX += a.hairVx * dt;
    a.hairY += a.hairVy * dt;

    // 5. Lip-sync + situation rest/surprise micro-mouth reaction
    const profSit = SITUATION_BY_ID[this.situationId] || EMOTION_PROFILES[this.emotion] || EMOTION_PROFILES.calm;
    const audioLip = this._sampleAudioLipTargets();
    let targetOpen = profSit.mouthOpenRest || 0;
    let targetWide = profSit.mouthWideRest || 0;
    let targetClose = 0;
    if (audioLip && audioLip.energy > 0.03) {
      targetOpen = audioLip.open;
      targetWide = audioLip.wide;
      targetClose = audioLip.close;
    } else if (this.syntheticActive) {
      targetOpen = this.syntheticOpen;
      targetWide = this.syntheticWide;
      targetClose = this.syntheticClose;
    } else if (a.surpriseBurst > 0.01) {
      targetOpen = Math.max(targetOpen, a.surpriseBurst);
      targetWide = -0.34;
      targetClose = 0;
    }
    a.surpriseBurst = Math.max(0, a.surpriseBurst - dt * 0.75);

    const lipAttack = targetOpen > a.mouthOpen ? 26 : 16;
    const lipLerp = 1 - Math.exp(-lipAttack * dt);
    a.mouthOpen += (targetOpen - a.mouthOpen) * lipLerp;
    a.mouthWide += (targetWide - a.mouthWide) * (1 - Math.exp(-14 * dt));
    a.mouthClose += (targetClose - a.mouthClose) * (1 - Math.exp(-18 * dt));

    // 6. Autonomous living emotion drift when idle + pointer micro-reactions
    const sinceExternal = (now - this._lastExternalEmotionAt) / 1000;
    if (this.autoEmotionEnabled && this.state === 'idle' && t >= a.nextAutoMoodAt && sinceExternal > 4.5) {
      if (pointerFresh && Math.random() < 0.55) {
        this._setInternalEmotion(Math.random() < 0.65 ? 'raised_brow_question' : 'playful_tease', 0.62);
      } else {
        let r = Math.random();
        let chosen = IDLE_MOOD_POOL[0];
        for (const item of IDLE_MOOD_POOL) {
          r -= item.weight;
          if (r <= 0) { chosen = item; break; }
        }
        this._setInternalEmotion(chosen.emotion, chosen.intensity);
      }
      a.nextAutoMoodAt = t + 4.8 + Math.random() * 5.2;
    }

    // 7. Expressive face geometry & living LED mood lighting
    const prof = profSit;
    const ei = this.emotionIntensity;
    const smileScale = prof.smile >= 0 ? ei : (0.55 + 0.45 * ei);
    let targetSmile = prof.smile * smileScale;
    let targetBrow = Math.sin(t * 0.9) * 0.10 - a.blinkL * 0.22 + prof.browRaise * ei;
    let targetBrowAsym = prof.browAsym * ei + Math.sin(t * 0.55) * 0.05;
    let targetBrowFurrow = prof.browFurrow * ei;
    let targetEyeOpen = prof.eyeOpen * ei;
    let targetCheekLift = prof.cheekLift * ei;
    let targetLipPurse = (prof.lipPurse || 0) * ei;
    let targetWinkR = (prof.wink || 0) * ei;
    let targetTilt = (Math.sin(t * 0.45) * 0.015 + prof.tilt * ei) * exp + a.headYaw * 0.032;
    let targetSway = Math.sin(t * 0.62 + 0.7) * 0.24 * exp;

    if (this.state === 'listening') {
      targetTilt += 0.020 * exp;
      targetBrow += 0.14 * exp;
      targetEyeOpen += 0.10 * exp;
      if (this.userVoiceLevel > 0.25 && Math.random() < dt * 1.1) this.triggerNod(0.6);
      if (this.userVoiceLevel > 0.18) a.ledPulse = Math.max(a.ledPulse, this.userVoiceLevel * 0.65);
    } else if (this.state === 'thinking') {
      targetBrow -= 0.08;
      targetBrowFurrow = Math.max(targetBrowFurrow, 0.52);
      targetTilt -= 0.018 * exp;
    } else if (this.state === 'speaking') {
      targetBrow += (a.mouthOpen * 0.56 + Math.sin(t * 3.1) * 0.14) * exp;
      targetTilt += Math.sin(t * 1.8) * 0.016 * (0.4 + a.mouthOpen) * exp;
      if (a.mouthOpen > 0.25) a.ledPulse = Math.max(a.ledPulse, a.mouthOpen * 0.45);
    }

    let nodOffset = 0;
    if (a.nodPulse > 0.001) {
      nodOffset = Math.sin(a.nodPulse * Math.PI) * 0.35 * exp;
      a.nodPulse = Math.max(0, a.nodPulse - dt * 2.2);
    }

    const poseLerp = 1 - Math.exp(-5.0 * dt);
    const exprLerp = 1 - Math.exp(-7.5 * dt);
    const ledLerp = 1 - Math.exp(-4.2 * dt);
    a.headTilt += (targetTilt - a.headTilt) * poseLerp;
    a.headSway += (targetSway - a.headSway) * poseLerp;
    a.browRaise += (targetBrow - a.browRaise) * exprLerp;
    a.browAsym += (targetBrowAsym - a.browAsym) * exprLerp;
    a.browFurrow += (targetBrowFurrow - a.browFurrow) * exprLerp;
    a.smile += (targetSmile - a.smile) * poseLerp;
    a.eyeOpen += (targetEyeOpen - a.eyeOpen) * exprLerp;
    a.cheekLift += (targetCheekLift - a.cheekLift) * poseLerp;
    a.lipPurse += (targetLipPurse - a.lipPurse) * exprLerp;
    a.winkR += (targetWinkR - a.winkR) * exprLerp;
    a.voiceGlow += (a.mouthOpen - a.voiceGlow) * (1 - Math.exp(-10 * dt));

    a.ledR += (prof.ledColor[0] - a.ledR) * ledLerp;
    a.ledG += (prof.ledColor[1] - a.ledG) * ledLerp;
    a.ledB += (prof.ledColor[2] - a.ledB) * ledLerp;
    const targetLedMix = prof.ledMix * (0.55 + 0.45 * ei);
    a.ledMix += (targetLedMix - a.ledMix) * ledLerp;
    a.ledPulse = Math.max(0.08 + 0.08 * Math.sin(t * 1.4), a.ledPulse - dt * 0.52);

    const targetMesh = this.hudMeshEnabled ? 1.0 : 0.0;
    const targetFp = this.faceprintMode ? 1.0 : 0.0;
    a.hudMesh += (targetMesh - a.hudMesh) * (1 - Math.exp(-6 * dt));
    a.faceprint += (targetFp - a.faceprint) * (1 - Math.exp(-6 * dt));

    return { t, breath, nodOffset };
  }

  _render(now) {
    if (!this._ready) return;
    this._resizeCanvas();
    const { t, breath, nodOffset } = this._updatePhysics(now);
    const gl = this.gl;
    const u = this.uniforms;
    const a = this._anim;

    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);

    gl.uniform1i(u.u_tex, 0);
    gl.uniform2f(u.u_resolution, this.canvas.width, this.canvas.height);
    gl.uniform2f(u.u_texSize, this._texSize[0], this._texSize[1]);

    gl.uniform1f(u.u_time, t);
    gl.uniform1f(u.u_breath, breath);
    gl.uniform1f(u.u_blinkL, a.blinkL);
    gl.uniform1f(u.u_blinkR, Math.max(a.blinkR, a.winkR || 0));
    gl.uniform2f(u.u_gaze, a.gazeX, a.gazeY);
    gl.uniform1f(u.u_headTilt, a.headTilt);
    gl.uniform1f(u.u_headYaw, a.headYaw);
    gl.uniform1f(u.u_headPitch, a.headPitch + nodOffset);
    gl.uniform1f(u.u_headSway, a.headSway);
    gl.uniform2f(u.u_hairSway, a.hairX, a.hairY);
    gl.uniform1f(u.u_browRaise, a.browRaise);
    gl.uniform1f(u.u_browAsym, a.browAsym);
    gl.uniform1f(u.u_browFurrow, a.browFurrow);
    gl.uniform1f(u.u_smile, a.smile);
    gl.uniform1f(u.u_eyeOpen, a.eyeOpen);
    gl.uniform1f(u.u_cheekLift, a.cheekLift);
    gl.uniform1f(u.u_lipPurse, a.lipPurse);
    gl.uniform1f(u.u_mouthOpen, a.mouthOpen);
    gl.uniform1f(u.u_mouthWide, a.mouthWide);
    gl.uniform1f(u.u_mouthClose, a.mouthClose);
    gl.uniform1f(u.u_voiceGlow, a.voiceGlow);
    gl.uniform1f(u.u_hudMesh, a.hudMesh);
    gl.uniform1f(u.u_faceprint, a.faceprint);
    gl.uniform3f(u.u_ledMoodColor, a.ledR, a.ledG, a.ledB);
    gl.uniform1f(u.u_ledMoodMix, a.ledMix);
    gl.uniform1f(u.u_ledPulse, a.ledPulse);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  destroy() {
    this.stop();
    this.disconnectAudio();
    if (this._onPointerMove) {
      window.removeEventListener('pointermove', this._onPointerMove);
    }
  }
}
