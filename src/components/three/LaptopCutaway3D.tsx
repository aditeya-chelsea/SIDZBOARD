import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { ChevronLeft, ChevronRight, Layers, Minus, Plus, RotateCcw } from "lucide-react";
import { formatBytes, formatBytesPerSec, formatTemp } from "../../lib/format";
import type { LiveTelemetrySnapshot, NavSection } from "../../types/telemetry";

export type HardwareBayId = "cpu" | "gpu" | "memory" | "storage" | "thermals" | "power";

interface BayDescriptor {
  id: HardwareBayId;
  code: string;
  title: string;
  metric: string;
  sub: string;
  level: "ok" | "warn" | "crit" | "neutral";
  targetSection: NavSection;
  localPos: THREE.Vector3;
}

interface ProjectedPin {
  bay: BayDescriptor;
  x: number;
  y: number;
  visible: boolean;
}

interface LaptopCutaway3DProps {
  snapshot: LiveTelemetrySnapshot;
  selectedBay: HardwareBayId;
  onSelectBay: (bay: HardwareBayId) => void;
  onNavigateModule: (section: NavSection) => void;
}

export const LaptopCutaway3D: React.FC<LaptopCutaway3DProps> = ({
  snapshot,
  selectedBay,
  onSelectBay,
  onNavigateModule,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cutawayOpen, setCutawayOpen] = useState(true);
  const [hoveredBay, setHoveredBay] = useState<HardwareBayId | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [pins, setPins] = useState<ProjectedPin[]>([]);

  // Live refs read by animation loop without recreating WebGL context
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const selectedRef = useRef(selectedBay);
  selectedRef.current = selectedBay;
  const hoveredRef = useRef(hoveredBay);
  hoveredRef.current = hoveredBay;
  const cutawayRef = useRef(cutawayOpen);
  cutawayRef.current = cutawayOpen;

  const orbitRef = useRef({
    theta: -0.62,
    phi: 0.92,
    distance: 6.4,
    targetTheta: -0.62,
    targetPhi: 0.92,
    targetDistance: 6.4,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  const bays: BayDescriptor[] = React.useMemo(() => {
    const cpuLevel =
      (snapshot.temperatures.cpuCelsius ?? 0) >= 85 || snapshot.cpu.usagePercent >= 88
        ? "crit"
        : (snapshot.temperatures.cpuCelsius ?? 0) >= 72 || snapshot.cpu.usagePercent >= 65
        ? "warn"
        : "ok";

    const gpuUtil = snapshot.gpu.primaryUtilizationPercent;
    const gpuTemp = snapshot.gpu.primaryTemperatureCelsius;
    const gpuLevel =
      gpuUtil === null
        ? "neutral"
        : (gpuTemp ?? 0) >= 84 || gpuUtil >= 88
        ? "crit"
        : (gpuTemp ?? 0) >= 72 || gpuUtil >= 65
        ? "warn"
        : "ok";

    const memLevel =
      snapshot.memory.usagePercent >= 88
        ? "crit"
        : snapshot.memory.usagePercent >= 75
        ? "warn"
        : "ok";

    const rootMount =
      snapshot.storage.mounts.find((m) => m.mountPoint === "/") ??
      snapshot.storage.mounts[0];
    const storagePct = rootMount?.usagePercent ?? 0;
    const storageLevel =
      storagePct >= 90 ? "crit" : storagePct >= 78 ? "warn" : "ok";

    const diskRate =
      snapshot.storage.totalReadBytesPerSec +
      snapshot.storage.totalWriteBytesPerSec;

    return [
      {
        id: "cpu",
        code: "CPU-DIE",
        title: "Processor",
        metric: `${snapshot.cpu.usagePercent.toFixed(1)}%`,
        sub: formatTemp(snapshot.temperatures.cpuCelsius),
        level: cpuLevel,
        targetSection: "performance",
        localPos: new THREE.Vector3(-0.62, 0.14, -0.32),
      },
      {
        id: "gpu",
        code: "GPU-CORE",
        title: "Graphics",
        metric:
          gpuUtil !== null ? `${gpuUtil.toFixed(0)}%` : "N/A",
        sub:
          gpuTemp !== null ? formatTemp(gpuTemp) : snapshot.gpu.source,
        level: gpuLevel,
        targetSection: "performance",
        localPos: new THREE.Vector3(0.62, 0.14, -0.32),
      },
      {
        id: "memory",
        code: "RAM-DIMM",
        title: "Memory",
        metric: `${snapshot.memory.usagePercent.toFixed(0)}%`,
        sub: formatBytes(snapshot.memory.usedBytes, 1),
        level: memLevel,
        targetSection: "performance",
        localPos: new THREE.Vector3(0.0, 0.13, 0.08),
      },
      {
        id: "storage",
        code: "NVME-0",
        title: "Storage",
        metric: rootMount ? `${rootMount.usagePercent.toFixed(0)}%` : "0%",
        sub: formatBytesPerSec(diskRate),
        level: storageLevel,
        targetSection: "storage",
        localPos: new THREE.Vector3(-0.92, 0.12, 0.42),
      },
      {
        id: "thermals",
        code: "THERM-SYS",
        title: "Cooling",
        metric: `${snapshot.temperatures.sensors.length} ch`,
        sub: formatTemp(snapshot.temperatures.cpuCelsius),
        level: cpuLevel,
        targetSection: "hardware",
        localPos: new THREE.Vector3(0.0, 0.16, -0.78),
      },
      {
        id: "power",
        code: "NET / IO",
        title: "Network",
        metric: `↓ ${formatBytesPerSec(snapshot.network.totalRxBytesPerSec)}`,
        sub: `↑ ${formatBytesPerSec(snapshot.network.totalTxBytesPerSec)}`,
        level: "ok",
        targetSection: "network",
        localPos: new THREE.Vector3(0.92, 0.12, 0.42),
      },
    ];
  }, [snapshot]);

  const baysRef = useRef(bays);
  baysRef.current = bays;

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
    } catch (err) {
      setWebglError("3D hardware acceleration unavailable in this WebView");
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      36,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      50
    );

    // Studio Lighting (dark anodized aluminum industrial look)
    const ambient = new THREE.AmbientLight(0xd8dcd6, 0.65);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
    keyLight.position.set(4.5, 6.5, 4.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x88b4ff, 1.15);
    rimLight.position.set(-5.0, 3.5, -4.5);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xd8f275, 0.45, 10);
    fillLight.position.set(0, 1.6, 2.5);
    scene.add(fillLight);

    // Subtle circular turntable ring on floor (inspired by the truck orbit ring)
    const ringGeo = new THREE.RingGeometry(2.38, 2.405, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = -0.18;
    scene.add(ringMesh);

    // Soft floor disc
    const floorGeo = new THREE.CircleGeometry(2.38, 64);
    const floorMat = new THREE.MeshBasicMaterial({
      color: 0x0b0c0b,
      transparent: true,
      opacity: 0.45,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.185;
    scene.add(floorMesh);

    // Root laptop assembly
    const laptopGroup = new THREE.Group();
    laptopGroup.position.y = 0.0;
    scene.add(laptopGroup);

    // Materials
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x222422,
      metalness: 0.72,
      roughness: 0.36,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x151615,
      metalness: 0.55,
      roughness: 0.5,
    });
    const pcbMat = new THREE.MeshStandardMaterial({
      color: 0x181c19,
      metalness: 0.2,
      roughness: 0.72,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xb86f46,
      metalness: 0.85,
      roughness: 0.28,
    });
    const smokedDeckMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b1d1b,
      metalness: 0.25,
      roughness: 0.35,
      transparent: true,
      opacity: 0.36,
    });

    // 1. Lower Unibody Tray
    const lowerBase = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.11, 2.2),
      chassisMat
    );
    lowerBase.position.y = -0.05;
    lowerBase.receiveShadow = true;
    lowerBase.castShadow = true;
    laptopGroup.add(lowerBase);

    // Inner motherboard PCB plane
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.02, 1.98), pcbMat);
    pcb.position.y = 0.02;
    laptopGroup.add(pcb);

    // Copper heatpipes connecting CPU & GPU to rear cooling fins
    const pipe1 = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.028, 0.065),
      copperMat
    );
    pipe1.position.set(0, 0.14, -0.34);
    laptopGroup.add(pipe1);

    const pipe2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.028, 0.55),
      copperMat
    );
    pipe2.position.set(-0.62, 0.14, -0.58);
    laptopGroup.add(pipe2);

    const pipe3 = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.028, 0.55),
      copperMat
    );
    pipe3.position.set(0.62, 0.14, -0.58);
    laptopGroup.add(pipe3);

    // Interactive Hardware Bays (Mesh registry for raycasting & highlighting)
    const bayMeshes = new Map<HardwareBayId, THREE.Mesh>();
    const bayMaterials = new Map<HardwareBayId, THREE.MeshStandardMaterial>();
    const bayOutlines = new Map<HardwareBayId, THREE.LineSegments>();

    const registerBay = (
      id: HardwareBayId,
      geo: THREE.BufferGeometry,
      pos: [number, number, number],
      baseColor: number
    ) => {
      const mat = new THREE.MeshStandardMaterial({
        color: baseColor,
        metalness: 0.55,
        roughness: 0.35,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0.4,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.userData = { bayId: id };
      mesh.castShadow = true;
      laptopGroup.add(mesh);

      const edges = new THREE.EdgesGeometry(geo);
      const lineMat = new THREE.LineBasicMaterial({
        color: 0xd8f275,
        transparent: true,
        opacity: 0.22,
      });
      const outline = new THREE.LineSegments(edges, lineMat);
      mesh.add(outline);

      bayMeshes.set(id, mesh);
      bayMaterials.set(id, mat);
      bayOutlines.set(id, outline);
      return mesh;
    };

    // CPU Die Package
    registerBay("cpu", new THREE.BoxGeometry(0.46, 0.09, 0.46), [-0.62, 0.08, -0.32], 0x2c302e);
    // GPU Die + VRAM Package
    registerBay("gpu", new THREE.BoxGeometry(0.56, 0.09, 0.48), [0.62, 0.08, -0.32], 0x2b2d30);
    // RAM SO-DIMM Bank
    registerBay("memory", new THREE.BoxGeometry(0.58, 0.06, 0.36), [0.0, 0.065, 0.08], 0x24332a);
    // NVMe M.2 SSD
    registerBay("storage", new THREE.BoxGeometry(0.76, 0.055, 0.24), [-0.92, 0.06, 0.42], 0x272b30);
    // Rear Cooling Module + Dual Fans
    const thermMesh = registerBay(
      "thermals",
      new THREE.BoxGeometry(1.75, 0.075, 0.28),
      [0.0, 0.075, -0.78],
      0x252725
    );
    // Dual Spinning Fan Rotors inside cooling module
    const fanGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.05, 16);
    const fanMat = new THREE.MeshStandardMaterial({
      color: 0x3b3e3b,
      metalness: 0.6,
      roughness: 0.4,
    });
    const fanLeft = new THREE.Mesh(fanGeo, fanMat);
    fanLeft.position.set(-0.56, 0.02, 0);
    // Fan blade crossbars so spin is visible
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.03), copperMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.055, 0.32), copperMat);
    fanLeft.add(blade1, blade2);
    const fanRight = fanLeft.clone();
    fanRight.position.set(0.56, 0.02, 0);
    thermMesh.add(fanLeft, fanRight);

    // Network / Power IO Module (Battery + Wi-Fi bay)
    registerBay("power", new THREE.BoxGeometry(0.84, 0.065, 0.42), [0.88, 0.065, 0.44], 0x2a2926);

    // Front Battery Pack visual bars (non-colliding structural realism)
    const frontBat = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.045, 0.34),
      darkTrimMat
    );
    frontBat.position.set(0.0, 0.05, 0.68);
    laptopGroup.add(frontBat);

    // 2. Floating Cutaway Top Deck (Keyboard + Trackpad translucent plane)
    const deckGroup = new THREE.Group();
    const topDeck = new THREE.Mesh(
      new THREE.BoxGeometry(3.16, 0.025, 2.16),
      smokedDeckMat
    );
    deckGroup.add(topDeck);

    // Subtle keycap grid on top deck
    const keyGrid = new THREE.Mesh(
      new THREE.BoxGeometry(2.65, 0.015, 0.96),
      new THREE.MeshStandardMaterial({
        color: 0x161716,
        transparent: true,
        opacity: 0.55,
        roughness: 0.6,
      })
    );
    keyGrid.position.set(0, 0.015, -0.22);
    deckGroup.add(keyGrid);

    // Glass trackpad outline
    const trackpad = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.012, 0.58),
      new THREE.MeshStandardMaterial({
        color: 0x242624,
        transparent: true,
        opacity: 0.65,
        roughness: 0.25,
      })
    );
    trackpad.position.set(0, 0.015, 0.66);
    deckGroup.add(trackpad);

    deckGroup.position.y = 0.48;
    laptopGroup.add(deckGroup);

    // 3. Hinged Display Lid
    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, 0.02, -1.08);
    lidGroup.rotation.x = -0.34; // Open ~110 degrees

    const lidBack = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 2.08, 0.055),
      chassisMat
    );
    lidBack.position.set(0, 1.05, -0.028);
    lidBack.castShadow = true;
    lidGroup.add(lidBack);

    // Live Canvas Texture on Laptop Screen!
    const screenCanvas = document.createElement("canvas");
    screenCanvas.width = 512;
    screenCanvas.height = 320;
    const screenCtx = screenCanvas.getContext("2d");
    const screenTex = new THREE.CanvasTexture(screenCanvas);
    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.98, 1.88),
      new THREE.MeshBasicMaterial({ map: screenTex })
    );
    screenMesh.position.set(0, 1.05, 0.004);
    lidGroup.add(screenMesh);

    laptopGroup.add(lidGroup);

    // Raycaster & pointer interaction
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const getHitBay = (clientX: number, clientY: number): HardwareBayId | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const meshes = Array.from(bayMeshes.values());
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        return (hits[0].object.userData?.bayId as HardwareBayId) ?? null;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      orbitRef.current.dragging = true;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      downPos = { x: e.clientX, y: e.clientY };
      renderer.domElement.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (orbitRef.current.dragging) {
        const dx = e.clientX - orbitRef.current.lastX;
        const dy = e.clientY - orbitRef.current.lastY;
        orbitRef.current.lastX = e.clientX;
        orbitRef.current.lastY = e.clientY;
        orbitRef.current.targetTheta -= dx * 0.0075;
        orbitRef.current.targetPhi = Math.max(
          0.35,
          Math.min(1.42, orbitRef.current.targetPhi - dy * 0.0065)
        );
      } else {
        const hit = getHitBay(e.clientX, e.clientY);
        setHoveredBay(hit);
        renderer.domElement.style.cursor = hit ? "pointer" : "grab";
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      orbitRef.current.dragging = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (dist < 5) {
        const hit = getHitBay(e.clientX, e.clientY);
        if (hit) {
          onSelectBay(hit);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbitRef.current.targetDistance = Math.max(
        4.2,
        Math.min(9.2, orbitRef.current.targetDistance + e.deltaY * 0.0035)
      );
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let lastScreenDraw = 0;
    let lastPinUpdate = 0;

    const animate = (now: number) => {
      frameId = requestAnimationFrame(animate);

      // Smooth orbit damping
      const o = orbitRef.current;
      o.theta += (o.targetTheta - o.theta) * 0.12;
      o.phi += (o.targetPhi - o.phi) * 0.12;
      o.distance += (o.targetDistance - o.distance) * 0.12;

      camera.position.set(
        o.distance * Math.sin(o.phi) * Math.sin(o.theta),
        o.distance * Math.cos(o.phi) + 0.42,
        o.distance * Math.sin(o.phi) * Math.cos(o.theta)
      );
      camera.lookAt(0, 0.38, -0.05);

      // Smooth cutaway deck lift
      const targetDeckY = cutawayRef.current ? 0.56 : 0.095;
      deckGroup.position.y += (targetDeckY - deckGroup.position.y) * 0.12;
      smokedDeckMat.opacity +=
        ((cutawayRef.current ? 0.24 : 0.85) - smokedDeckMat.opacity) * 0.12;

      // Spin fans proportional to CPU temp/load
      const snap = snapshotRef.current;
      const tempFactor = Math.max(
        0.04,
        ((snap.temperatures.cpuCelsius ?? 45) - 25) / 220
      );
      fanLeft.rotation.y += tempFactor;
      fanRight.rotation.y -= tempFactor;

      // Highlight selected & hovered hardware bays
      const activeSel = selectedRef.current;
      const activeHover = hoveredRef.current;

      for (const b of baysRef.current) {
        const mat = bayMaterials.get(b.id);
        const outline = bayOutlines.get(b.id);
        if (!mat || !outline) continue;

        const isSel = b.id === activeSel;
        const isHov = b.id === activeHover;

        const toneHex =
          b.level === "crit"
            ? 0xe06358
            : b.level === "warn"
            ? 0xe59a3c
            : b.level === "neutral"
            ? 0x70726c
            : 0xd8f275;

        const lineMat = outline.material as THREE.LineBasicMaterial;
        lineMat.color.setHex(isSel || isHov ? 0xf2c96d : toneHex);
        lineMat.opacity = isSel ? 0.95 : isHov ? 0.78 : 0.25;

        mat.emissive.setHex(isSel ? 0xe59a3c : toneHex);
        mat.emissiveIntensity = isSel ? 0.34 : isHov ? 0.22 : 0.06;
      }

      // Redraw live telemetry screen texture ~2x/sec
      if (screenCtx && now - lastScreenDraw > 500) {
        lastScreenDraw = now;
        const w = screenCanvas.width;
        const h = screenCanvas.height;
        screenCtx.fillStyle = "#111312";
        screenCtx.fillRect(0, 0, w, h);

        screenCtx.strokeStyle = "rgba(255,255,255,0.08)";
        screenCtx.lineWidth = 2;
        screenCtx.strokeRect(8, 8, w - 16, h - 16);

        screenCtx.fillStyle = "#D8F275";
        screenCtx.font = "bold 20px monospace";
        screenCtx.fillText("SIDZBOARD // TELEMETRY", 26, 44);

        screenCtx.fillStyle = "#6C6E68";
        screenCtx.font = "12px monospace";
        screenCtx.fillText("aditeya-chelsea", 374, 42);

        screenCtx.fillStyle = "#989A93";
        screenCtx.font = "15px monospace";
        screenCtx.fillText(
          `${snap.identity.hostname}  ·  ${snap.identity.distro}`,
          26,
          72
        );

        const metrics = [
          ["CPU LOAD", `${snap.cpu.usagePercent.toFixed(1)}%`],
          ["MEM USED", `${snap.memory.usagePercent.toFixed(1)}%`],
          [
            "GPU LOAD",
            snap.gpu.primaryUtilizationPercent !== null
              ? `${snap.gpu.primaryUtilizationPercent.toFixed(1)}%`
              : "N/A",
          ],
          [
            "CPU TEMP",
            snap.temperatures.cpuCelsius !== null
              ? `${snap.temperatures.cpuCelsius.toFixed(1)} C`
              : "N/A",
          ],
        ];

        metrics.forEach(([k, v], i) => {
          const x = 26 + (i % 2) * 236;
          const y = 122 + Math.floor(i / 2) * 86;
          screenCtx.fillStyle = "#1B1D1B";
          screenCtx.fillRect(x, y, 218, 68);
          screenCtx.strokeStyle = "rgba(255,255,255,0.07)";
          screenCtx.strokeRect(x, y, 218, 68);
          screenCtx.fillStyle = "#8B8D88";
          screenCtx.font = "12px monospace";
          screenCtx.fillText(k, x + 14, y + 24);
          screenCtx.fillStyle = "#F2F3EF";
          screenCtx.font = "bold 22px monospace";
          screenCtx.fillText(v, x + 14, y + 52);
        });

        screenTex.needsUpdate = true;
      }

      renderer.render(scene, camera);

      // Update projected 2D hardware badges at ~30fps
      if (now - lastPinUpdate > 32) {
        lastPinUpdate = now;
        const w = container.clientWidth;
        const h = container.clientHeight;
        const nextPins: ProjectedPin[] = baysRef.current.map((bay) => {
          const p = bay.localPos.clone().project(camera);
          const x = (p.x * 0.5 + 0.5) * w;
          const y = (-p.y * 0.5 + 0.5) * h;
          const visible = p.z < 1 && x > 28 && x < w - 28 && y > 24 && y < h - 24;
          return { bay, x, y, visible };
        });
        setPins(nextPins);
      }
    };

    frameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onSelectBay]);

  const activeBayDescriptor =
    bays.find((b) => b.id === selectedBay) ?? bays[0];

  const adjustZoom = (delta: number) => {
    orbitRef.current.targetDistance = Math.max(
      4.2,
      Math.min(9.2, orbitRef.current.targetDistance + delta)
    );
  };

  const rotateStep = (deltaTheta: number) => {
    orbitRef.current.targetTheta += deltaTheta;
  };

  const resetCamera = () => {
    orbitRef.current.targetTheta = -0.62;
    orbitRef.current.targetPhi = 0.92;
    orbitRef.current.targetDistance = 6.4;
  };

  return (
    <div className="relative w-full h-[355px] rounded-[12px] bg-[#151615] border border-line-subtle overflow-hidden select-none">
      {webglError ? (
        <div className="h-full flex items-center justify-center p-6 text-xs font-mono text-ink-muted">
          {webglError}
        </div>
      ) : (
        <div ref={containerRef} className="w-full h-full" />
      )}

      {/* Projected 3D Hardware Callout Tags (Truck cargo-slot style) */}
      {cutawayOpen &&
        pins.map(({ bay, x, y, visible }) => {
          if (!visible) return null;
          const isSelected = bay.id === selectedBay;
          const dotColor =
            bay.level === "crit"
              ? "bg-status-crit"
              : bay.level === "warn"
              ? "bg-status-warn"
              : bay.level === "neutral"
              ? "bg-ink-muted"
              : "bg-status-ok";
          return (
            <button
              key={bay.id}
              type="button"
              onClick={() => onSelectBay(bay.id)}
              onMouseEnter={() => setHoveredBay(bay.id)}
              onMouseLeave={() => setHoveredBay(null)}
              style={{
                transform: `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`,
              }}
              className={`absolute top-0 left-0 z-10 px-2 py-1 rounded-[7px] text-left transition-colors backdrop-blur-sm border ${
                isSelected
                  ? "bg-[#282319]/95 border-[#E59A3C] shadow-[0_0_0_1px_rgba(229,154,60,0.35)]"
                  : "bg-[#181918]/88 border-white/10 hover:border-white/25"
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                <span className="font-mono text-[9.5px] font-semibold text-ink-primary leading-none">
                  {bay.code}
                </span>
              </div>
              <div className="mt-0.5 font-mono text-[9px] text-ink-secondary tabular-nums leading-none">
                {bay.metric} · {bay.sub}
              </div>
            </button>
          );
        })}

      {/* Top-Left Cutaway Toggle */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setCutawayOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono transition-colors ${
            cutawayOpen
              ? "bg-accent-soft border-accent/35 text-accent"
              : "bg-[#1D1E1D]/90 border-white/10 text-ink-secondary hover:text-ink-primary"
          }`}
        >
          <Layers className="w-3 h-3" />
          {cutawayOpen ? "Cutaway" : "Assembled"}
        </button>
      </div>

      {/* Top-Right Zoom Controls (+ / - / Reset) */}
      <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => adjustZoom(-0.7)}
          title="Zoom in"
          className="w-7 h-7 rounded-full bg-[#222321]/90 border border-white/10 hover:border-white/25 flex items-center justify-center text-ink-primary transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => adjustZoom(0.7)}
          title="Zoom out"
          className="w-7 h-7 rounded-full bg-[#222321]/90 border border-white/10 hover:border-white/25 flex items-center justify-center text-ink-primary transition-colors"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={resetCamera}
          title="Reset orbit view"
          className="w-7 h-7 rounded-full bg-[#222321]/90 border border-white/10 hover:border-white/25 flex items-center justify-center text-ink-secondary hover:text-ink-primary transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>

      {/* Bottom-Left Active Bay Inspector Pill */}
      <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#1A1B1A]/92 border border-white/10">
        <span className="font-mono text-[10px] uppercase text-accent">
          {activeBayDescriptor.title}
        </span>
        <span className="font-mono text-[11px] font-semibold text-ink-primary tabular-nums">
          {activeBayDescriptor.metric}
        </span>
        <span className="font-mono text-[10px] text-ink-secondary">
          {activeBayDescriptor.sub}
        </span>
        <button
          type="button"
          onClick={() => onNavigateModule(activeBayDescriptor.targetSection)}
          className="ml-1 px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 font-mono text-[10px] text-ink-primary transition-colors"
        >
          Inspect →
        </button>
      </div>

      {/* Bottom-Center 360 Orbit Pill (< · >) matching reference */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#222321]/90 border border-white/10 text-ink-secondary">
        <button
          type="button"
          onClick={() => rotateStep(-0.45)}
          aria-label="Rotate left"
          className="hover:text-ink-primary p-0.5"
        >
          <ChevronLeft className="w-3 h-3" />
        </button>
        <span className="w-1 h-1 rounded-full bg-ink-muted" />
        <button
          type="button"
          onClick={() => rotateStep(0.45)}
          aria-label="Rotate right"
          className="hover:text-ink-primary p-0.5"
        >
          <ChevronRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};

