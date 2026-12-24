import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RutaLitoralEnvironment } from "./RutaLitoralEnvironment";
import { CruceroBusModel, type CutawayMode } from "./CruceroBusModel";
import { CameraRig, type CameraCommand } from "./CameraRig";
import { HERO_EXTERIOR_POSE, type CameraMode } from "@/data/cameraPaths";
import type { SeatStatus } from "@/data/seats";
import { getPerformanceProfile } from "@/utils/device";
import { updateLoadStage } from "@/utils/loadProgress";

interface BusSceneCanvasProps {
  command: CameraCommand | null;
  cameraMode: CameraMode;
  cutawayMode: CutawayMode;
  doorOpen: boolean;
  isDriving: boolean;
  timeOfDay: "day" | "night";
  seatStatuses: Record<string, SeatStatus>;
  selectedSeatId: string | null;
  hoveredSeatId: string | null;
  seatedSeatId: string | null;
  isTransitioning: boolean;
  onHoverSeat: (seatId: string | null) => void;
  onSelectSeat: (seatId: string) => void;
  onTransitionStart: (label: string) => void;
  onTransitionEnd: (nextMode: CameraMode, seatedSeatId: string | null) => void;
  onDoorStateChange: (open: boolean) => void;
}

function ToneMappingController({ timeOfDay }: { timeOfDay: "day" | "night" }) {
  const { gl } = useThree();
  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = timeOfDay === "day" ? 1.05 : 1.06;
  }, [gl, timeOfDay]);
  return null;
}

function FirstFrameSignal({ modelReady }: { modelReady: boolean }) {
  const framesAfterReady = useRef(0);
  const doneRef = useRef(false);

  useFrame(() => {
    if (!modelReady || doneRef.current) return;
    framesAfterReady.current += 1;
    if (framesAfterReady.current >= 2) {
      doneRef.current = true;
      updateLoadStage("ready", 100);
    }
  });

  return null;
}

export function BusSceneCanvas({
  command,
  cameraMode,
  cutawayMode,
  doorOpen,
  isDriving,
  timeOfDay,
  seatStatuses,
  selectedSeatId,
  hoveredSeatId,
  seatedSeatId,
  isTransitioning,
  onHoverSeat,
  onSelectSeat,
  onTransitionStart,
  onTransitionEnd,
  onDoorStateChange,
}: BusSceneCanvasProps) {
  const profile = useMemo(() => getPerformanceProfile(), []);
  const [modelReady, setModelReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);

  const handleModelReady = useCallback(() => {
    setModelReady(true);
    updateLoadStage("preparing", 95);
  }, []);

  // Conserve mobile battery & GPU when tab/app is backgrounded
  useEffect(() => {
    const onVisibility = () => setPageVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  if (contextLost) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center bg-[#05070c] px-6 text-center">
        <p className="text-base font-semibold text-white">
          La vista 3D se pausó por memoria del dispositivo
        </p>
        <p className="mt-2 max-w-xs text-xs text-zinc-400">
          Tocá el botón para recargar la experiencia Crucero Black 4040.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 cursor-pointer rounded-xl bg-[#FFB703] px-5 py-2.5 text-sm font-bold text-black"
        >
          Recargar 3D
        </button>
      </div>
    );
  }

  return (
    <div
      className={`fixed inset-0 h-full w-full ${
        cameraMode === "seated" ? "cursor-grab active:cursor-grabbing" : ""
      }`}
    >
      <Canvas
        frameloop={pageVisible ? "always" : "never"}
        shadows={profile.enableShadows ? "percentage" : false}
        dpr={[1, profile.maxDpr]}
        camera={{
          position: HERO_EXTERIOR_POSE.position,
          fov: profile.isMobile ? 44 : HERO_EXTERIOR_POSE.fov ?? 38,
          near: 0.06,
          far: profile.isMobile ? 280 : 450,
        }}
        gl={{
          antialias: !profile.isLowEnd,
          powerPreference: "high-performance",
          stencil: false,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        onCreated={({ gl }) => {
          const canvas = gl.domElement;
          const handleLost = (e: Event) => {
            e.preventDefault();
            setContextLost(true);
          };
          const handleRestored = () => setContextLost(false);
          canvas.addEventListener("webglcontextlost", handleLost, false);
          canvas.addEventListener("webglcontextrestored", handleRestored, false);
        }}
      >
        <ToneMappingController timeOfDay={timeOfDay} />
        <FirstFrameSignal modelReady={modelReady} />
        <Suspense fallback={null}>
          <RutaLitoralEnvironment isDriving={isDriving} timeOfDay={timeOfDay} />
          <CruceroBusModel
            doorOpen={doorOpen}
            isDriving={isDriving}
            timeOfDay={timeOfDay}
            cutawayMode={cutawayMode}
            seatStatuses={seatStatuses}
            selectedSeatId={selectedSeatId}
            hoveredSeatId={hoveredSeatId}
            seatedSeatId={seatedSeatId}
            isTransitioning={isTransitioning}
            onHoverSeat={onHoverSeat}
            onSelectSeat={onSelectSeat}
            onModelReady={handleModelReady}
          />
          <CameraRig
            command={command}
            cameraMode={cameraMode}
            onTransitionStart={onTransitionStart}
            onTransitionEnd={onTransitionEnd}
            onDoorStateChange={onDoorStateChange}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
