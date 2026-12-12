import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { AudioMetrics } from "../services/voiceService";
import type { AppState } from "../types";

interface VisualizerProps {
  state: AppState;
  getAudioMetrics?: () => AudioMetrics;
  onOrbClick?: () => void;
}

const STATE_HEX: Record<AppState, number> = {
  idle: 0x06b6d4,
  listening: 0x8b5cf6,
  processing: 0x38bdf8,
  speaking: 0xec4899,
};

const STATE_CSS_GLOW: Record<AppState, string> = {
  idle: "rgba(6, 182, 212, 0.35)",
  listening: "rgba(139, 92, 246, 0.48)",
  processing: "rgba(56, 189, 248, 0.48)",
  speaking: "rgba(236, 72, 153, 0.52)",
};

// Pre-allocated scratch math objects (zero GC inside render loop)
const _targetColor = new THREE.Color();
const _dummy = new THREE.Object3D();

function createParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255, 255, 255, 1)");
    grad.addColorStop(0.35, "rgba(255, 255, 255, 0.7)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export default function Visualizer({
  state,
  getAudioMetrics,
  onOrbClick,
}: VisualizerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<AppState>(state);
  const metricsFnRef = useRef(getAudioMetrics);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  stateRef.current = state;
  metricsFnRef.current = getAudioMetrics;

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (window.innerWidth === 0 || window.innerHeight === 0) return;
      pointerRef.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointerRef.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", onPointerMove);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setClearColor(0x000000, 0);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const handleContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);
    renderer.domElement.addEventListener("webglcontextrestored", handleContextRestored);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.1, 6.2);
    camera.lookAt(0, 0, 0);

    // Studio environment map for crisp metallic and glass reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Three-point + core lighting rig
    const hemiLight = new THREE.HemisphereLight(0x9be7ff, 0x090d16, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.45);
    keyLight.position.set(3.5, 4.5, 4.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
    rimLight.position.set(-4.0, -2.5, -3.0);
    scene.add(rimLight);

    const coreLight = new THREE.PointLight(STATE_HEX.idle, 4.0, 12);
    coreLight.position.set(0, 0, 0);
    scene.add(coreLight);

    // Composite holographic orb assembly
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Inner faceted energy nucleus
    const coreGeom = new THREE.IcosahedronGeometry(0.92, 2);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a1c28,
      emissive: STATE_HEX.idle,
      emissiveIntensity: 0.72,
      roughness: 0.16,
      metalness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
      iridescence: 0.85,
      iridescenceIOR: 1.4,
    });
    const coreMesh = new THREE.Mesh(coreGeom, coreMat);
    rootGroup.add(coreMesh);

    // 2. Neural wireframe lattice shell
    const latticeBaseGeom = new THREE.IcosahedronGeometry(1.24, 1);
    const latticeEdgesGeom = new THREE.EdgesGeometry(latticeBaseGeom);
    const latticeMat = new THREE.LineBasicMaterial({
      color: STATE_HEX.idle,
      transparent: true,
      opacity: 0.65,
    });
    const latticeLines = new THREE.LineSegments(latticeEdgesGeom, latticeMat);
    rootGroup.add(latticeLines);

    // 3. Three layered gyroscopic metallic rings (varied roughness & metalness)
    const ring1Geom = new THREE.TorusGeometry(1.56, 0.022, 16, 96);
    const ring1Mat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: STATE_HEX.idle,
      emissiveIntensity: 0.55,
      metalness: 0.88,
      roughness: 0.2,
    });
    const ring1 = new THREE.Mesh(ring1Geom, ring1Mat);
    ring1.rotation.x = Math.PI * 0.36;
    rootGroup.add(ring1);

    const ring2Geom = new THREE.TorusGeometry(1.88, 0.016, 14, 110);
    const ring2Mat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: STATE_HEX.idle,
      emissiveIntensity: 0.35,
      metalness: 0.6,
      roughness: 0.45,
    });
    const ring2 = new THREE.Mesh(ring2Geom, ring2Mat);
    ring2.rotation.y = Math.PI * 0.32;
    ring2.rotation.x = -Math.PI * 0.22;
    rootGroup.add(ring2);

    const ring3Geom = new THREE.TorusGeometry(2.18, 0.011, 12, 120);
    const ring3Mat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: STATE_HEX.idle,
      emissiveIntensity: 0.4,
      metalness: 0.92,
      roughness: 0.14,
    });
    const ring3 = new THREE.Mesh(ring3Geom, ring3Mat);
    ring3.rotation.x = Math.PI * 0.48;
    ring3.rotation.y = Math.PI * 0.14;
    rootGroup.add(ring3);

    // 4. Radial frequency analyzer bars via InstancedMesh (36 spokes)
    const spokeCount = 36;
    const spokeGeom = new THREE.BoxGeometry(0.032, 0.22, 0.032);
    const spokeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: STATE_HEX.idle,
      emissiveIntensity: 0.9,
      roughness: 0.3,
      metalness: 0.5,
    });
    const spokeInstanced = new THREE.InstancedMesh(spokeGeom, spokeMat, spokeCount);
    spokeInstanced.frustumCulled = false;
    const spokeGroup = new THREE.Group();
    spokeGroup.add(spokeInstanced);
    rootGroup.add(spokeGroup);

    const smoothedBands = new Float32Array(spokeCount);
    for (let i = 0; i < spokeCount; i++) {
      const angle = (i / spokeCount) * Math.PI * 2;
      _dummy.position.set(Math.cos(angle) * 1.4, Math.sin(angle) * 1.4, 0);
      _dummy.rotation.set(0, 0, angle - Math.PI / 2);
      _dummy.scale.set(1, 0.4, 1);
      _dummy.updateMatrix();
      spokeInstanced.setMatrixAt(i, _dummy.matrix);
    }
    spokeInstanced.instanceMatrix.needsUpdate = true;
    spokeInstanced.computeBoundingSphere();

    // 5. Audio-reactive holographic particle halo
    const particleCount = 160;
    const basePositions = new Float32Array(particleCount * 3);
    const currentPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / particleCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const radius = 1.65 + (i % 5) * 0.18;
      const x = radius * Math.sin(phi) * Math.cos(theta);
      const y = radius * Math.sin(phi) * Math.sin(theta);
      const z = radius * Math.cos(phi);
      basePositions[i * 3] = x;
      basePositions[i * 3 + 1] = y;
      basePositions[i * 3 + 2] = z;
      currentPositions[i * 3] = x;
      currentPositions[i * 3 + 1] = y;
      currentPositions[i * 3 + 2] = z;
    }
    const particleGeom = new THREE.BufferGeometry();
    particleGeom.setAttribute(
      "position",
      new THREE.BufferAttribute(currentPositions, 3)
    );
    const particleTex = createParticleTexture();
    const particleMat = new THREE.PointsMaterial({
      color: STATE_HEX.idle,
      size: 0.095,
      map: particleTex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const particles = new THREE.Points(particleGeom, particleMat);
    rootGroup.add(particles);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      // Scale distance gently on narrow mobile screens so the orb never clips
      camera.position.z = w < 640 ? 7.4 : 6.2;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    handleResize();
    window.addEventListener("resize", handleResize);

    const clock = new THREE.Clock();
    const currentColor = new THREE.Color(STATE_HEX.idle);
    let smoothedLevel = 0;
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== "function") {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;

      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const activeState = stateRef.current;
      const isReactive = activeState === "listening" || activeState === "speaking";
      const metrics = isReactive && metricsFnRef.current ? metricsFnRef.current() : null;
      const rawLevel = metrics ? metrics.level : 0;

      smoothedLevel = THREE.MathUtils.damp(smoothedLevel, rawLevel, 10, delta);

      // Smooth color transition toward active state
      _targetColor.setHex(STATE_HEX[activeState]);
      currentColor.lerp(_targetColor, 1 - Math.exp(-6 * delta));

      coreMat.emissive.copy(currentColor);
      latticeMat.color.copy(currentColor);
      ring1Mat.emissive.copy(currentColor);
      ring2Mat.emissive.copy(currentColor);
      ring3Mat.emissive.copy(currentColor);
      spokeMat.emissive.copy(currentColor);
      particleMat.color.copy(currentColor);
      coreLight.color.copy(currentColor);

      const speedMult =
        prefersReducedMotion
          ? 0.15
          : activeState === "processing"
          ? 2.4
          : activeState === "speaking"
          ? 1.7 + smoothedLevel * 1.8
          : activeState === "listening"
          ? 1.3 + smoothedLevel * 1.5
          : 0.45;

      // Pointer parallax tilt on root assembly
      const targetTiltY = prefersReducedMotion ? 0 : pointerRef.current.x * 0.24;
      const targetTiltX = prefersReducedMotion ? 0 : pointerRef.current.y * 0.18;
      rootGroup.rotation.y = THREE.MathUtils.damp(rootGroup.rotation.y, targetTiltY, 5, delta);
      rootGroup.rotation.x = THREE.MathUtils.damp(rootGroup.rotation.x, targetTiltX, 5, delta);

      // Core scale & luminescence pulse
      const corePulse = prefersReducedMotion
        ? 1
        : isReactive
        ? 1 + smoothedLevel * 0.24 + Math.sin(elapsed * 5) * 0.02
        : activeState === "processing"
        ? 1 + Math.sin(elapsed * 6) * 0.05
        : 1 + Math.sin(elapsed * 1.8) * 0.025;
      coreMesh.scale.setScalar(corePulse);
      coreMesh.rotation.y += delta * 0.35 * speedMult;
      coreMesh.rotation.x += delta * 0.18 * speedMult;
      coreMat.emissiveIntensity = 0.62 + smoothedLevel * 0.95 + (activeState === "processing" ? 0.35 : 0);
      coreLight.intensity = 3.2 + smoothedLevel * 4.5;

      // Neural lattice counter-rotation
      const latticeScale = 1 + smoothedLevel * 0.18;
      latticeLines.scale.setScalar(latticeScale);
      latticeLines.rotation.y -= delta * 0.28 * speedMult;
      latticeLines.rotation.z += delta * 0.14 * speedMult;

      // Gyroscopic orbital energy rings
      ring1.rotation.z += delta * 0.55 * speedMult;
      ring1.rotation.y += delta * 0.22 * speedMult;
      ring2.rotation.z -= delta * 0.42 * speedMult;
      ring2.rotation.x += delta * 0.28 * speedMult;
      ring3.rotation.y += delta * 0.32 * speedMult;
      ring3.rotation.z -= delta * 0.19 * speedMult;
      const ringScale = 1 + smoothedLevel * 0.12;
      ring1.scale.setScalar(ringScale);
      ring2.scale.setScalar(1 + smoothedLevel * 0.09);

      // Equatorial audio-reactive frequency spokes
      spokeGroup.rotation.z += delta * (isReactive ? 0.25 : 0.08);
      for (let i = 0; i < spokeCount; i++) {
        const angle = (i / spokeCount) * Math.PI * 2;
        let targetVal = 0.25;
        if (metrics && isReactive) {
          const bandIdx = Math.floor((i % (spokeCount / 2)) / (spokeCount / 2 / 16)) % 16;
          targetVal = 0.28 + (metrics.bands[bandIdx] ?? 0) * 1.9;
        } else if (activeState === "processing") {
          targetVal = 0.45 + Math.abs(Math.sin(elapsed * 4.5 + i * 0.4)) * 0.75;
        } else {
          targetVal = 0.25 + Math.sin(elapsed * 1.8 + i * 0.3) * 0.1;
        }
        smoothedBands[i] = THREE.MathUtils.damp(smoothedBands[i], targetVal, 12, delta);
        const r = 1.4 + smoothedBands[i] * 0.14;
        _dummy.position.set(Math.cos(angle) * r, Math.sin(angle) * r, 0);
        _dummy.rotation.set(0, 0, angle - Math.PI / 2);
        _dummy.scale.set(1, smoothedBands[i], 1);
        _dummy.updateMatrix();
        spokeInstanced.setMatrixAt(i, _dummy.matrix);
      }
      spokeInstanced.instanceMatrix.needsUpdate = true;

      // Particle halo radial expansion
      const posAttr = particleGeom.getAttribute("position") as THREE.BufferAttribute;
      const expand = 1 + smoothedLevel * 0.3 + (activeState === "processing" ? Math.sin(elapsed * 3) * 0.06 : 0);
      for (let i = 0; i < particleCount; i++) {
        const idx = i * 3;
        const wobble = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.5 + i) * 0.04;
        posAttr.array[idx] = basePositions[idx] * (expand + wobble);
        posAttr.array[idx + 1] = basePositions[idx + 1] * (expand + wobble);
        posAttr.array[idx + 2] = basePositions[idx + 2] * (expand + wobble);
      }
      posAttr.needsUpdate = true;
      particles.rotation.y += delta * 0.14 * speedMult;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener("resize", handleResize);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", handleContextRestored);

      coreGeom.dispose();
      coreMat.dispose();
      latticeBaseGeom.dispose();
      latticeEdgesGeom.dispose();
      latticeMat.dispose();
      ring1Geom.dispose();
      ring1Mat.dispose();
      ring2Geom.dispose();
      ring2Mat.dispose();
      ring3Geom.dispose();
      ring3Mat.dispose();
      spokeGeom.dispose();
      spokeMat.dispose();
      particleGeom.dispose();
      particleMat.dispose();
      particleTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
      <div
        className="absolute w-[min(65vw,65vh)] aspect-square rounded-full pointer-events-none transition-colors duration-300"
        style={{
          background: `radial-gradient(circle, ${STATE_CSS_GLOW[state]} 0%, rgba(2, 8, 11, 0) 68%)`,
        }}
      />

      {webglUnavailable ? (
        <div
          onClick={onOrbClick}
          className="relative z-10 w-56 h-56 rounded-full border border-cyan-400/40 bg-[#051018] flex items-center justify-center cursor-pointer shadow-2xl"
        >
          <span className="font-bold tracking-[0.3em] text-2xl text-white select-none">
            NIPA
          </span>
        </div>
      ) : (
        <div
          ref={mountRef}
          onClick={onOrbClick}
          title={
            state === "speaking"
              ? "Click to interrupt Nipa"
              : state === "idle"
              ? "Click orb to talk to Nipa"
              : undefined
          }
          className="w-full h-full cursor-pointer"
        />
      )}

      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span
          className="font-bold tracking-[0.32em] text-lg md:text-2xl text-white/95 select-none drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]"
        >
          NIPA
        </span>
      </div>
    </div>
  );
}
