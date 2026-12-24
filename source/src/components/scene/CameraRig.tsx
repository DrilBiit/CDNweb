import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import gsap from "gsap";
import {
  buildPathToSeat,
  HERO_EXTERIOR_POSE,
  PISO_SUPERIOR_POSE,
  PLANTA_BAJA_POSE,
  type CameraMode,
  type CameraWaypoint,
} from "@/data/cameraPaths";
import { SEAT_BY_ID } from "@/data/seats";
import { getPerformanceProfile } from "@/utils/device";

export interface CameraCommand {
  id: number;
  type: "exterior" | "board" | "baja" | "superior" | "seat";
  seatId?: string;
}

interface CameraRigProps {
  command: CameraCommand | null;
  cameraMode: CameraMode;
  onTransitionStart: (label: string) => void;
  onTransitionEnd: (nextMode: CameraMode, seatedSeatId: string | null) => void;
  onDoorStateChange: (open: boolean) => void;
}

const TEMP_DIR = new THREE.Vector3();
const TEMP_EULER = new THREE.Euler(0, 0, 0, "YXZ");

export function CameraRig({
  command,
  cameraMode,
  onTransitionStart,
  onTransitionEnd,
  onDoorStateChange,
}: CameraRigProps) {
  const { camera, gl } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const isAnimatingRef = useRef(false);

  // Track logical mode & deck so subsequent seat clicks pick the ideal trajectory
  const logicalModeRef = useRef<CameraMode>("exterior");
  const logicalDeckRef = useRef<"exterior" | "baja" | "superior">("exterior");

  // Shared proxy object animated by GSAP for silky camera + lookAt + FOV interpolation
  const rigProxy = useRef({
    px: HERO_EXTERIOR_POSE.position[0],
    py: HERO_EXTERIOR_POSE.position[1],
    pz: HERO_EXTERIOR_POSE.position[2],
    tx: HERO_EXTERIOR_POSE.target[0],
    ty: HERO_EXTERIOR_POSE.target[1],
    tz: HERO_EXTERIOR_POSE.target[2],
    fov: HERO_EXTERIOR_POSE.fov ?? 38,
  });

  // 360° First-Person Seated Look-Around state (yaw & pitch with smooth damping)
  const seatedLook = useRef({
    active: false,
    dragging: false,
    lastX: 0,
    lastY: 0,
    targetYaw: 0,
    targetPitch: 0,
    currentYaw: 0,
    currentPitch: 0,
    targetFov: 58,
  });

  // Initial Hero camera setup on mount (slightly wider FOV on portrait phones so bus fits whole screen)
  useEffect(() => {
    const isPortraitPhone =
      typeof window !== "undefined" &&
      window.innerWidth < window.innerHeight &&
      window.innerWidth < 768;
    const basePos: [number, number, number] = isPortraitPhone
      ? [12.4, 3.25, -15.4]
      : HERO_EXTERIOR_POSE.position;
    const baseTarget: [number, number, number] = isPortraitPhone
      ? [-0.15, 1.55, -0.3]
      : HERO_EXTERIOR_POSE.target;
    const baseFov = isPortraitPhone
      ? 45
      : getPerformanceProfile().isMobile
        ? 42
        : HERO_EXTERIOR_POSE.fov ?? 38;

    camera.position.set(...basePos);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = baseFov;
      camera.near = 0.06;
      camera.far = getPerformanceProfile().isMobile ? 280 : 450;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(...baseTarget);
    if (controlsRef.current) {
      controlsRef.current.target.set(...baseTarget);
      controlsRef.current.update();
    }
  }, [camera]);

  // Pointer & touch pinch-zoom listeners for smooth 360° look when seated in a seat
  useEffect(() => {
    const dom = gl.domElement;
    const activePointers = new Map<number, { x: number; y: number }>();
    let lastPinchDist: number | null = null;

    const handlePointerDown = (e: PointerEvent) => {
      if (!seatedLook.current.active || isAnimatingRef.current) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size === 1) {
        seatedLook.current.dragging = true;
        seatedLook.current.lastX = e.clientX;
        seatedLook.current.lastY = e.clientY;
        lastPinchDist = null;
      } else if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        seatedLook.current.dragging = false;
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!seatedLook.current.active) return;
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (activePointers.size === 2 && lastPinchDist !== null) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const deltaDist = lastPinchDist - dist;
        lastPinchDist = dist;
        seatedLook.current.targetFov = THREE.MathUtils.clamp(
          seatedLook.current.targetFov + deltaDist * 0.08,
          40,
          72
        );
        return;
      }
      if (!seatedLook.current.dragging) return;
      const dx = e.clientX - seatedLook.current.lastX;
      const dy = e.clientY - seatedLook.current.lastY;
      seatedLook.current.lastX = e.clientX;
      seatedLook.current.lastY = e.clientY;

      const sensitivity = e.pointerType === "touch" ? 0.0056 : 0.0048;
      seatedLook.current.targetYaw += dx * sensitivity;
      seatedLook.current.targetPitch = THREE.MathUtils.clamp(
        seatedLook.current.targetPitch + dy * sensitivity * 0.82,
        -0.78,
        0.9
      );
    };

    const handlePointerUp = (e: PointerEvent) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) {
        lastPinchDist = null;
      }
      if (activePointers.size === 0) {
        seatedLook.current.dragging = false;
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (!seatedLook.current.active || isAnimatingRef.current) return;
      seatedLook.current.targetFov = THREE.MathUtils.clamp(
        seatedLook.current.targetFov + e.deltaY * 0.025,
        40,
        72
      );
    };

    dom.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    dom.addEventListener("wheel", handleWheel, { passive: true });

    return () => {
      dom.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      dom.removeEventListener("wheel", handleWheel);
    };
  }, [gl]);

  // Execute GSAP camera choreography whenever a new command arrives
  useEffect(() => {
    if (!command) return;

    if (timelineRef.current) {
      timelineRef.current.kill();
      timelineRef.current = null;
    }

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const speedScale = prefersReduced ? 0.35 : 1;

    // Sync proxy starting state from live camera & current look direction
    rigProxy.current.px = camera.position.x;
    rigProxy.current.py = camera.position.y;
    rigProxy.current.pz = camera.position.z;

    if (seatedLook.current.active) {
      camera.getWorldDirection(TEMP_DIR);
      rigProxy.current.tx = camera.position.x + TEMP_DIR.x * 2.5;
      rigProxy.current.ty = camera.position.y + TEMP_DIR.y * 2.5;
      rigProxy.current.tz = camera.position.z + TEMP_DIR.z * 2.5;
    } else if (controlsRef.current) {
      rigProxy.current.tx = controlsRef.current.target.x;
      rigProxy.current.ty = controlsRef.current.target.y;
      rigProxy.current.tz = controlsRef.current.target.z;
    }

    if (camera instanceof THREE.PerspectiveCamera) {
      rigProxy.current.fov = camera.fov;
    }

    seatedLook.current.active = false;
    seatedLook.current.dragging = false;
    isAnimatingRef.current = true;

    const runWaypoints = (
      waypoints: CameraWaypoint[],
      finalMode: CameraMode,
      finalDeck: "exterior" | "baja" | "superior",
      seatedSeatId: string | null,
      statusText: string,
      delayBeforeMove = 0
    ) => {
      if (controlsRef.current) {
        controlsRef.current.enabled = false;
      }
      onTransitionStart(statusText);

      const tl = gsap.timeline({
        delay: delayBeforeMove * speedScale,
        onUpdate: () => {
          const p = rigProxy.current;
          camera.position.set(p.px, p.py, p.pz);
          camera.lookAt(p.tx, p.ty, p.tz);
          if (camera instanceof THREE.PerspectiveCamera) {
            camera.fov = p.fov;
            camera.updateProjectionMatrix();
          }
          if (controlsRef.current) {
            controlsRef.current.target.set(p.tx, p.ty, p.tz);
          }
        },
        onComplete: () => {
          isAnimatingRef.current = false;
          logicalModeRef.current = finalMode;
          logicalDeckRef.current = finalDeck;

          if (finalMode === "seated") {
            // Capture exact orientation for seamless 360° first-person look-around inside the bus
            TEMP_EULER.setFromQuaternion(camera.quaternion, "YXZ");
            seatedLook.current.currentYaw = TEMP_EULER.y;
            seatedLook.current.targetYaw = TEMP_EULER.y;
            seatedLook.current.currentPitch = TEMP_EULER.x;
            seatedLook.current.targetPitch = TEMP_EULER.x;
            seatedLook.current.targetFov =
              camera instanceof THREE.PerspectiveCamera ? camera.fov : 58;
            seatedLook.current.active = true;
            if (controlsRef.current) {
              controlsRef.current.enabled = false;
            }
          } else if (controlsRef.current) {
            controlsRef.current.target.set(
              rigProxy.current.tx,
              rigProxy.current.ty,
              rigProxy.current.tz
            );
            controlsRef.current.enabled = true;
            controlsRef.current.update();
          }

          onTransitionEnd(finalMode, seatedSeatId);
        },
      });

      waypoints.forEach((wp) => {
        tl.to(rigProxy.current, {
          px: wp.position[0],
          py: wp.position[1],
          pz: wp.position[2],
          tx: wp.target[0],
          ty: wp.target[1],
          tz: wp.target[2],
          fov: wp.fov ?? rigProxy.current.fov,
          duration: Math.max(0.18, wp.duration * speedScale),
          ease: wp.ease ?? "power2.inOut",
        });
      });

      timelineRef.current = tl;
    };

    const isPortraitPhone = () =>
      typeof window !== "undefined" &&
      window.innerWidth < window.innerHeight &&
      window.innerWidth < 768;

    const adaptPoseForViewport = (pose: {
      position: [number, number, number];
      target: [number, number, number];
      fov?: number;
    }) => {
      if (!isPortraitPhone()) return pose;
      const dx = pose.position[0] - pose.target[0];
      const dy = pose.position[1] - pose.target[1];
      const dz = pose.position[2] - pose.target[2];
      return {
        position: [
          pose.target[0] + dx * 1.42,
          pose.target[1] + dy * 1.38,
          pose.target[2] + dz * 1.42,
        ] as [number, number, number],
        target: pose.target,
        fov: Math.min(54, (pose.fov ?? 42) + 8),
      };
    };

    if (command.type === "exterior") {
      onDoorStateChange(false);
      runWaypoints(
        [
          {
            ...adaptPoseForViewport(HERO_EXTERIOR_POSE),
            duration: 1.35,
            ease: "power3.inOut",
          },
        ],
        "exterior",
        "exterior",
        null,
        "Volviendo a la vista exterior..."
      );
      return;
    }

    if (command.type === "board" || command.type === "baja") {
      onDoorStateChange(true);
      runWaypoints(
        [
          {
            ...adaptPoseForViewport(PLANTA_BAJA_POSE),
            duration: 1.2,
            ease: "power3.inOut",
          },
        ],
        "baja",
        "baja",
        null,
        command.type === "board"
          ? "Abriendo vista cortada · Planta Baja..."
          : "Vista cortada · Planta Baja (12 butacas)..."
      );
      return;
    }

    if (command.type === "superior") {
      onDoorStateChange(false);
      runWaypoints(
        [
          {
            ...adaptPoseForViewport(PISO_SUPERIOR_POSE),
            duration: 1.2,
            ease: "power3.inOut",
          },
        ],
        "superior",
        "superior",
        null,
        "Vista cortada · Piso Superior (19 butacas)..."
      );
      return;
    }

    if (command.type === "seat" && command.seatId) {
      const seat = SEAT_BY_ID[command.seatId];
      if (!seat) return;

      const currentPos: [number, number, number] = [
        camera.position.x,
        camera.position.y,
        camera.position.z,
      ];
      const { waypoints, opensDoor } = buildPathToSeat(
        logicalModeRef.current,
        logicalDeckRef.current,
        currentPos,
        seat
      );

      if (opensDoor) {
        onDoorStateChange(true);
      }

      const label =
        logicalModeRef.current === "seated" &&
        seat.deck === "superior" &&
        logicalDeckRef.current !== "superior"
          ? `Subiendo por la escalera al Asiento ${seat.label}...`
          : `Ingresando al Asiento ${seat.label} (${seat.deckLabel})...`;

      runWaypoints(waypoints, "seated", seat.deck, seat.id, label, 0.08);
    }
  }, [command, camera, onDoorStateChange, onTransitionEnd, onTransitionStart]);

  // Smooth damped 360° seated camera frame loop
  useFrame((_, delta) => {
    if (!seatedLook.current.active || isAnimatingRef.current) return;

    const damp = 1 - Math.exp(-10 * delta);
    seatedLook.current.currentYaw = THREE.MathUtils.lerp(
      seatedLook.current.currentYaw,
      seatedLook.current.targetYaw,
      damp
    );
    seatedLook.current.currentPitch = THREE.MathUtils.lerp(
      seatedLook.current.currentPitch,
      seatedLook.current.targetPitch,
      damp
    );

    TEMP_EULER.set(
      seatedLook.current.currentPitch,
      seatedLook.current.currentYaw,
      0,
      "YXZ"
    );
    camera.quaternion.setFromEuler(TEMP_EULER);

    if (camera instanceof THREE.PerspectiveCamera) {
      const nextFov = THREE.MathUtils.lerp(
        camera.fov,
        seatedLook.current.targetFov,
        damp
      );
      if (Math.abs(nextFov - camera.fov) > 0.01) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
    }
  });

  const isOrbitView = cameraMode !== "seated";
  const isCutaway = cameraMode === "baja" || cameraMode === "superior";
  const orbitEnabled = isOrbitView && !isAnimatingRef.current;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={orbitEnabled}
      enableDamping
      dampingFactor={0.075}
      enablePan={false}
      minDistance={isCutaway ? 3.2 : 4.5}
      maxDistance={isCutaway ? 17 : 24}
      minPolarAngle={isCutaway ? 0.16 : 0.25}
      maxPolarAngle={isCutaway ? Math.PI * 0.46 : Math.PI * 0.488}
      rotateSpeed={0.68}
    />
  );
}
