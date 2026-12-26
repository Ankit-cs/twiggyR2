"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

interface SafeGigHero3DProps {
  paused?: boolean;
}

function createCardTexture(
  eyebrow: string,
  title: string,
  line1: string,
  badgeText: string,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 200;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#252522";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "rgba(216,203,179,0.22)";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

    ctx.fillStyle = "#9C9281";
    ctx.font = "bold 12px monospace";
    ctx.fillText(eyebrow, 20, 32);

    ctx.fillStyle = accentHex;
    ctx.fillRect(20, 48, 112, 24);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 12px monospace";
    ctx.fillText(badgeText, 28, 64);

    ctx.fillStyle = "#EFE7D8";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText(title, 20, 106);

    ctx.fillStyle = "#D8CBB3";
    ctx.font = "14px sans-serif";
    ctx.fillText(line1, 20, 134);

    ctx.fillStyle = "rgba(216,203,179,0.16)";
    ctx.fillRect(20, 156, 260, 6);
    ctx.fillRect(20, 172, 190, 6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function SafeGigHero3D({ paused = false }: SafeGigHero3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef(paused);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 360;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    camera.position.set(0, 1.85, 5.7);
    camera.lookAt(0, 0.48, 0);

    const keyLight = new THREE.DirectionalLight(0xefe7d8, 1.3);
    keyLight.position.set(4, 7, 5);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x2f6bff, 0.75);
    fillLight.position.set(-5, 3, -3);
    scene.add(fillLight);

    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const charcoalMat = new THREE.MeshStandardMaterial({
      color: 0x252522,
      roughness: 0.35,
      metalness: 0.2,
    });
    const sandMat = new THREE.MeshStandardMaterial({
      color: 0xd8cbb3,
      roughness: 0.4,
      metalness: 0.15,
    });
    const electricMat = new THREE.MeshStandardMaterial({
      color: 0x2f6bff,
      emissive: 0x2f6bff,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });

    const baseSlab = new THREE.Mesh(
      new RoundedBoxGeometry(3.2, 0.16, 2.2, 4, 0.06),
      charcoalMat
    );
    baseSlab.position.y = -0.15;
    stageGroup.add(baseSlab);

    const innerPad = new THREE.Mesh(
      new RoundedBoxGeometry(2.1, 0.08, 1.4, 3, 0.04),
      sandMat
    );
    innerPad.position.y = -0.02;
    stageGroup.add(innerPad);

    const orbitRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.05, 0.02, 12, 72),
      electricMat
    );
    orbitRing.rotation.x = Math.PI / 2;
    orbitRing.position.y = 0.06;
    stageGroup.add(orbitRing);

    const layers = [
      {
        eyebrow: "01 · RAW REQUEST",
        title: "4 pages + booking",
        line1: "Quoted verbatim [42..61]",
        badge: "CONFIRMED",
        color: "#22C55E",
        pos: new THREE.Vector3(-0.95, 0.74, 0.35),
        rotY: 0.22,
      },
      {
        eyebrow: "02 · AMBIGUITY CHECK",
        title: "\"Modern & ASAP\"",
        line1: "Flagged: no date / style ref",
        badge: "UNCLEAR",
        color: "#F59E0B",
        pos: new THREE.Vector3(0.05, 1.08, -0.15),
        rotY: 0.0,
      },
      {
        eyebrow: "03 · SCOPE GUARD",
        title: "Content Ownership",
        line1: "Locked: To be confirmed",
        badge: "ELECTRIC GUARD",
        color: "#2F6BFF",
        pos: new THREE.Vector3(1.05, 0.7, 0.35),
        rotY: -0.22,
      },
    ];

    const cardMeshes = layers.map((l) => {
      const tex = createCardTexture(l.eyebrow, l.title, l.line1, l.badge, l.color);
      const card = new THREE.Mesh(
        new RoundedBoxGeometry(1.42, 0.9, 0.04, 2, 0.02),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 })
      );
      card.position.copy(l.pos);
      card.rotation.y = l.rotY;
      stageGroup.add(card);
      return { card, basePos: l.pos.clone() };
    });

    let targetRotY = 0;
    let targetRotX = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      targetRotY = nx * 0.22;
      targetRotX = ny * 0.07;
    };
    window.addEventListener("pointermove", onPointerMove);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 560;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let frameId = 0;
    let elapsed = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      frameId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!pausedRef.current) {
        elapsed += dt;
        stageGroup.rotation.y +=
          (targetRotY + Math.sin(elapsed * 0.3) * 0.08 - stageGroup.rotation.y) * 0.06;
        stageGroup.rotation.x += (targetRotX - stageGroup.rotation.x) * 0.06;

        cardMeshes.forEach(({ card, basePos }, idx) => {
          card.position.y = basePos.y + Math.sin(elapsed * 1.5 + idx * 1.3) * 0.055;
        });
      }

      renderer.render(scene, camera);
    };
    frameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="w-full h-[320px] rounded-xl border border-[#D8CBB3]/14 bg-[#252522] flex items-center justify-center p-6 text-center">
        <p className="font-mono text-xs text-[#D8CBB3]">
          SAFEGIG LOCAL PIPELINE · EVIDENCE X-RAY READY
        </p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-[320px] sm:h-[360px] relative select-none"
      aria-label="Interactive 3D SafeGig Brief Verification Stage"
    />
  );
}
