import { useEffect, useMemo, useRef, useState } from "react";
import { ThreeEvent, useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import gsap from "gsap";
import { LOWER_SEATS, SEAT_BY_ID, UPPER_SEATS, type SeatStatus } from "@/data/seats";
import { fetchBusModelBuffer, updateLoadStage } from "@/utils/loadProgress";

export type CutawayMode = "none" | "baja" | "superior";

const MODEL_URL = "./models/crucero_black.glb";

interface CruceroBusModelProps {
  doorOpen: boolean;
  isDriving: boolean;
  timeOfDay: "day" | "night";
  cutawayMode: CutawayMode;
  seatStatuses: Record<string, SeatStatus>;
  selectedSeatId: string | null;
  hoveredSeatId: string | null;
  seatedSeatId: string | null;
  isTransitioning: boolean;
  onHoverSeat: (seatId: string | null) => void;
  onSelectSeat: (seatId: string) => void;
  onModelReady?: () => void;
}

interface SeatMaterialRecord {
  material: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
  isAccentPart: boolean;
}

interface EmissiveMaterialRecord {
  material: THREE.MeshStandardMaterial;
  dayIntensity: number;
  nightIntensity: number;
}

const COLOR_CRUCERO_YELLOW = new THREE.Color("#FFB703");
const COLOR_OCCUPIED = new THREE.Color("#7f1d1d");
const COLOR_OCCUPIED_TINT = new THREE.Color("#48282a");

// Matches RutaLitoralEnvironment CRUISE_SPEED (20 m/s) and CDNrenderFinal tire radius (0.536 m)
const WHEEL_ANGULAR_SPEED = 20 / 0.536;

// Exact GLB node names exported from CDNrenderFinal.blend for surgical cutaway toggling
const ROOF_AND_RACKS_NODES = new Set([
  "Techo_Exterior",
  "Techo_Detalles",
  "Techo_Faros_Traseros",
  "Portaequipajes_Superiores",
  "Cortinas_Parabrisas_Sup",
]);

const UPPER_DECK_CUTAWAY_NODES = new Set([
  "Piso_Superior",
  "Carroceria_Piso_Superior",
  "Detalles_Piso_Superior",
  "Ventanillas_Piso_Superior",
  "Cortinas_Piso_Superior",
  "Rieles_Piso_Superior",
  "Sector_Servicio_Piso_Superior",
  "Franja_Diagonal_Pilar_A",
  "Techo_LED_Planta_Baja",
  ...UPPER_SEATS.map((s) => s.id),
]);

function matchesNodeGroup(name: string, group: Set<string>): boolean {
  if (group.has(name)) return true;
  // Blender glTF multi-material meshes can emit suffixed primitives like "Techo_Exterior_1"
  for (const base of group) {
    if (name.startsWith(`${base}_`) || name.startsWith(`${base}.`)) {
      return true;
    }
  }
  return false;
}

export function CruceroBusModel({
  doorOpen,
  isDriving,
  timeOfDay,
  cutawayMode,
  seatStatuses,
  selectedSeatId,
  hoveredSeatId,
  seatedSeatId,
  isTransitioning,
  onHoverSeat,
  onSelectSeat,
  onModelReady,
}: CruceroBusModelProps) {
  const [busScene, setBusScene] = useState<THREE.Group | null>(null);
  const doorRef = useRef<THREE.Object3D | null>(null);
  const doorBasePos = useRef<THREE.Vector3>(new THREE.Vector3(1.301, 1.29, -3.282));
  const wheelsRef = useRef<THREE.Object3D[]>([]);
  const seatMaterialsRef = useRef<Map<string, SeatMaterialRecord[]>>(new Map());
  const emissiveRecordsRef = useRef<EmissiveMaterialRecord[]>([]);
  const cutawayNodesRef = useRef<{
    roof: THREE.Object3D[];
    upperDeck: THREE.Object3D[];
  }>({ roof: [], upperDeck: [] });
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null);

  // Stream GLB with real XHR byte progress & decode Meshopt locally (zero external CDN calls)
  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const buffer = await fetchBusModelBuffer(MODEL_URL);
        if (cancelled) return;
        updateLoadStage("decoding", 89);

        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(
          typeof MeshoptDecoder === "function"
            ? (MeshoptDecoder as () => unknown)()
            : MeshoptDecoder
        );

        loader.parse(
          buffer,
          "./models/",
          (gltf) => {
            if (cancelled) return;
            setBusScene(gltf.scene);
            onModelReady?.();
          },
          (err) => {
            console.error("Error decoding GLB:", err);
            updateLoadStage("error", 0);
          }
        );
      } catch (err) {
        console.error("Error fetching GLB:", err);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [onModelReady]);

  // Configure photorealistic PBR materials, crystal-clear non-mirror glass, cutaway groups & seats
  useEffect(() => {
    if (!busScene) return;
    const seatMap = new Map<string, SeatMaterialRecord[]>();
    const emissiveRecords: EmissiveMaterialRecord[] = [];
    const seenEmissive = new Set<THREE.MeshStandardMaterial>();
    const wheels: THREE.Object3D[] = [];
    const roofNodes: THREE.Object3D[] = [];
    const upperDeckNodes: THREE.Object3D[] = [];

    const registerEmissive = (
      mat: THREE.MeshStandardMaterial,
      dayIntensity: number,
      nightIntensity: number
    ) => {
      if (seenEmissive.has(mat)) return;
      seenEmissive.add(mat);
      emissiveRecords.push({ material: mat, dayIntensity, nightIntensity });
    };

    busScene.traverse((obj) => {
      if (obj.name === "Puerta_Pasajeros_Der") {
        doorRef.current = obj;
        doorBasePos.current.copy(obj.position);
      }

      if (/^Rueda_Eje\d+_(Der|Izq)$/.test(obj.name)) {
        wheels.push(obj);
      }

      // Track top-level / named cutaway nodes cleanly
      if (obj.name && matchesNodeGroup(obj.name, ROOF_AND_RACKS_NODES)) {
        roofNodes.push(obj);
      } else if (obj.name && matchesNodeGroup(obj.name, UPPER_DECK_CUTAWAY_NODES)) {
        upperDeckNodes.push(obj);
      }

      if (!(obj instanceof THREE.Mesh)) return;

      // Identify if this mesh belongs to one of asiento_01 .. asiento_31
      let seatOwner: string | null = null;
      let cursor: THREE.Object3D | null = obj;
      while (cursor) {
        if (cursor.name && cursor.name in SEAT_BY_ID) {
          seatOwner = cursor.name;
          break;
        }
        cursor = cursor.parent;
      }

      const isWindowGlassMesh =
        obj.name.startsWith("Ventanillas_") ||
        obj.name === "Ventanillas_y_Parabrisas" ||
        obj.name.includes("Glass");

      const rawMats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const nextMats = rawMats.map((raw) => {
        if (!(raw instanceof THREE.MeshStandardMaterial)) return raw;

        const mat = seatOwner ? raw.clone() : raw;
        const mName = mat.name || "";

        // Glossy Crucero Black bodywork with refined reflections & high contrast
        if (
          mName === "Mat_Carroceria_Livery" ||
          mName === "Mat_Negro_Brillante" ||
          mName === "Mat_BodyBlack"
        ) {
          if (mName === "Mat_Negro_Brillante" || mName === "Mat_BodyBlack") {
            mat.color.set("#07080c");
          }
          mat.metalness = Math.max(mat.metalness, 0.28);
          mat.roughness = Math.min(mat.roughness, 0.12);
          mat.envMapIntensity = 1.25;
        } else if (mName === "Mat_Amarillo_Vivo" || mName === "Mat_BodyYellow") {
          mat.roughness = Math.min(mat.roughness, 0.2);
          mat.envMapIntensity = 1.15;
        } else if (
          mName === "Mat_Aluminio_Cepillado" ||
          mName === "Mat_Llanta_Aluminio" ||
          mName === "Mat_Faro_Cromo" ||
          mName === "Mat_Pasamanos_Metal" ||
          mName === "Mat_Acero_Inox" ||
          mName === "Mat_Espejo_Cristal" ||
          mName === "Mat_Chrome" ||
          mName === "Mat_AlumBrushed"
        ) {
          mat.envMapIntensity = 1.45;
        } else if (
          mName === "Mat_Vidrio_Polarizado" ||
          mName === "Mat_Parabrisas" ||
          mName === "Mat_GlassDark" ||
          mName === "Mat_GlassFront"
        ) {
          // Crystal-clear transparent glass with ZERO mirror effect (clear both inward & outward)
          mat.color.set("#15202b");
          mat.transparent = true;
          mat.opacity = 0.22;
          mat.depthWrite = false;
          mat.roughness = 0.08;
          mat.metalness = 0;
          mat.envMapIntensity = 0.14;
          mat.side = THREE.DoubleSide;
        } else if (mName === "Mat_Vidrio_Trasero_75") {
          mat.transparent = true;
          mat.opacity = 0.85;
          mat.depthWrite = false;
          mat.roughness = 0.08;
          mat.metalness = 0;
          mat.envMapIntensity = 0.16;
        } else if (
          mName === "Mat_LED_Azul_Cabina" ||
          mName === "Mat_LED_Azul_Escalera" ||
          mName === "Mat_LEDBlue"
        ) {
          mat.color.set("#3b82f6");
          mat.emissive.set("#2563eb");
          mat.emissiveIntensity = 2.8;
          mat.toneMapped = false;
          registerEmissive(mat, 2.8, 5.2);
        } else if (mName === "Mat_LED_Escalera_Sutil") {
          mat.color.set("#ffe6b0");
          mat.emissive.set("#ffb703");
          mat.emissiveIntensity = 1.6;
          mat.toneMapped = false;
          registerEmissive(mat, 1.6, 3.6);
        } else if (mName === "Mat_Spot_Pasillo_Calido" || mName === "Mat_LEDWarm") {
          mat.color.set("#fff5e0");
          mat.emissive.set("#ffd07a");
          mat.emissiveIntensity = 2.1;
          mat.toneMapped = false;
          registerEmissive(mat, 2.1, 4.4);
        } else if (mName === "Mat_LED_Blanco_DRL" || mName === "Mat_HeadlightWhite") {
          mat.emissive.set("#ffffff");
          mat.emissiveIntensity = 2.4;
          mat.toneMapped = false;
          registerEmissive(mat, 2.4, 5.5);
        } else if (mName === "Mat_LED_Rojo_Trasero" || mName === "Mat_TaillightRed") {
          mat.emissive.set("#ff1e1e");
          mat.emissiveIntensity = 2.0;
          mat.toneMapped = false;
          registerEmissive(mat, 2.0, 3.8);
        } else if (mName === "Mat_LED_Ambar" || mName === "Mat_AmberMarker") {
          mat.emissive.set("#ff9b1a");
          mat.emissiveIntensity = 1.8;
          registerEmissive(mat, 1.8, 3.2);
        } else if (mName === "Mat_LED_Posadas") {
          mat.emissive.set("#ffe6a8");
          mat.emissiveIntensity = 1.3;
          registerEmissive(mat, 1.3, 2.6);
        } else if (mName === "Mat_LED_Verde_WC") {
          mat.emissive.set("#22c55e");
          mat.emissiveIntensity = 1.8;
          registerEmissive(mat, 1.8, 3.0);
        } else if (mName === "Mat_Pantalla_OnDemand" || mName === "Mat_ScreenOnDemand") {
          mat.emissive.set("#ffffff");
          if (mat.map && !mat.emissiveMap) {
            mat.emissiveMap = mat.map;
          }
          mat.emissiveIntensity = 0.85;
          mat.roughness = 0.14;
          registerEmissive(mat, 0.85, 1.35);
        } else if (mName === "Mat_Madera_Pasillo" || mName === "Mat_Madera_Oscura") {
          mat.roughness = 0.36;
          mat.metalness = 0.04;
          mat.envMapIntensity = 0.72;
        }

        if (seatOwner) {
          const isScreen =
            mName === "Mat_Pantalla_OnDemand" ||
            mName === "Mat_Marco_Pantalla" ||
            mName === "Mat_ScreenOnDemand";
          if (!isScreen) {
            const isAccentPart =
              mName === "Mat_Funda_Crema_Amarillo" ||
              mName === "Mat_Cuero_Negro" ||
              mName === "Mat_Carcasa_Asiento" ||
              mName === "Mat_HeadrestYellow" ||
              mName === "Mat_PillowYellow" ||
              mName === "Mat_SeatShellGrey" ||
              mName === "Mat_LeatherBlack";
            const list = seatMap.get(seatOwner) ?? [];
            list.push({
              material: mat,
              baseColor: mat.color.clone(),
              baseEmissive: mat.emissive.clone(),
              baseEmissiveIntensity: mat.emissiveIntensity,
              isAccentPart,
            });
            seatMap.set(seatOwner, list);
          }
        }

        return mat;
      });

      obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
      obj.userData.seatId = seatOwner;

      // Windows do NOT cast shadows so sunlight & moonlight enter cleanly onto wood floor & seats
      obj.castShadow = !isWindowGlassMesh;
      obj.receiveShadow = !isWindowGlassMesh;
    });

    wheelsRef.current = wheels;
    seatMaterialsRef.current = seatMap;
    emissiveRecordsRef.current = emissiveRecords;
    cutawayNodesRef.current = { roof: roofNodes, upperDeck: upperDeckNodes };

    return () => {
      seatMap.forEach((records) => {
        records.forEach((r) => r.material.dispose());
      });
    };
  }, [busScene]);

  // Dynamically boost interior LEDs, stairs & headlights in Night mode
  useEffect(() => {
    const isNight = timeOfDay === "night";
    for (const rec of emissiveRecordsRef.current) {
      rec.material.emissiveIntensity = isNight ? rec.nightIntensity : rec.dayIntensity;
    }
  }, [timeOfDay]);

  // Apply precise floor-by-floor Cutaway visibility
  useEffect(() => {
    const { roof, upperDeck } = cutawayNodesRef.current;
    const hideRoof = cutawayMode === "baja" || cutawayMode === "superior";
    const hideUpperDeck = cutawayMode === "baja";

    for (const node of roof) {
      node.visible = !hideRoof;
    }
    for (const node of upperDeck) {
      node.visible = !hideUpperDeck;
    }
  }, [cutawayMode]);

  // Spin all 6 wheels physically in sync with the moving highway when "En ruta" is enabled
  useFrame((_, delta) => {
    if (!isDriving || wheelsRef.current.length === 0) return;
    const dt = Math.min(delta, 0.05);
    const angleStep = WHEEL_ANGULAR_SPEED * dt;
    for (const wheel of wheelsRef.current) {
      wheel.rotation.x -= angleStep;
    }
  });

  // Smooth GSAP pantographic swing animation for Puerta_Pasajeros_Der
  useEffect(() => {
    const door = doorRef.current;
    if (!door) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = prefersReduced ? 0.2 : 0.9;

    gsap.killTweensOf(door.rotation);
    gsap.killTweensOf(door.position);

    if (doorOpen) {
      gsap.to(door.rotation, {
        y: 1.44,
        duration,
        ease: "power2.inOut",
      });
      gsap.to(door.position, {
        x: doorBasePos.current.x + 0.06,
        z: doorBasePos.current.z - 0.02,
        duration,
        ease: "power2.inOut",
      });
    } else {
      gsap.to(door.rotation, {
        y: 0,
        duration,
        ease: "power2.inOut",
      });
      gsap.to(door.position, {
        x: doorBasePos.current.x,
        z: doorBasePos.current.z,
        duration,
        ease: "power2.inOut",
      });
    }
  }, [doorOpen]);

  // Update per-seat 3D mesh highlight (Hover & Selected -> Crucero Yellow #FFB703; Occupied -> muted red/gray)
  useEffect(() => {
    seatMaterialsRef.current.forEach((records, seatId) => {
      const status = seatStatuses[seatId] ?? "available";
      const isSelected = selectedSeatId === seatId || status === "reserved";
      const isHovered = hoveredSeatId === seatId;
      const isSeatedHere = seatedSeatId === seatId;

      records.forEach((rec) => {
        const { material, baseColor, baseEmissive, baseEmissiveIntensity, isAccentPart } = rec;

        material.color.copy(baseColor);
        material.emissive.copy(baseEmissive);
        material.emissiveIntensity = baseEmissiveIntensity;

        if (!isAccentPart) return;

        if (isSeatedHere) {
          material.emissive.copy(COLOR_CRUCERO_YELLOW);
          material.emissiveIntensity = 0.04;
        } else if (isSelected) {
          material.emissive.copy(COLOR_CRUCERO_YELLOW);
          material.emissiveIntensity = isHovered ? 0.45 : 0.34;
        } else if (status === "occupied") {
          material.color.lerp(COLOR_OCCUPIED_TINT, 0.48);
          material.emissive.copy(COLOR_OCCUPIED);
          material.emissiveIntensity = 0.14;
        } else if (isHovered) {
          material.emissive.copy(COLOR_CRUCERO_YELLOW);
          material.emissiveIntensity = 0.36;
        }
      });
    });
  }, [seatStatuses, selectedSeatId, hoveredSeatId, seatedSeatId]);

  // Pointer cursor feedback when hovering selectable 3D seats
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (!hoveredSeatId) {
      document.body.style.cursor = "auto";
      return;
    }
    const status = seatStatuses[hoveredSeatId] ?? "available";
    document.body.style.cursor = status === "occupied" ? "not-allowed" : "pointer";
    return () => {
      document.body.style.cursor = "auto";
    };
  }, [hoveredSeatId, seatStatuses]);

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownPos.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    if (cutawayMode === "none" && !seatedSeatId) return;
    const seatId = e.object.userData?.seatId as string | null | undefined;
    if (seatId && seatId !== seatedSeatId) {
      e.stopPropagation();
      onHoverSeat(seatId);
    }
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    const seatId = e.object.userData?.seatId as string | null | undefined;
    if (seatId && hoveredSeatId === seatId) {
      e.stopPropagation();
      onHoverSeat(null);
    }
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (cutawayMode === "none" && !seatedSeatId) return;
    const seatId = e.object.userData?.seatId as string | null | undefined;
    if (!seatId) return;

    // Ignore orbit/360° drags
    if (pointerDownPos.current) {
      const dx = e.clientX - pointerDownPos.current.x;
      const dy = e.clientY - pointerDownPos.current.y;
      if (Math.hypot(dx, dy) > 6) return;
    }

    // Occupied seats are strictly non-selectable
    const status = seatStatuses[seatId] ?? "available";
    if (status === "occupied") {
      e.stopPropagation();
      return;
    }

    e.stopPropagation();
    onSelectSeat(seatId);
  };

  // Floating seat indicators appear cleanly for the active floor in Cutaway mode only
  const cutawaySeats = useMemo(() => {
    if (cutawayMode === "baja") return LOWER_SEATS;
    if (cutawayMode === "superior") return UPPER_SEATS;
    return [];
  }, [cutawayMode]);

  if (!busScene) return null;

  return (
    <group>
      <primitive
        object={busScene}
        onPointerDown={handlePointerDown}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      />

      {/* Crisp, legible floating seat pills over each visible seat in Cutaway mode */}
      {!isTransitioning &&
        cutawaySeats.map((seat) => {
          const status = seatStatuses[seat.id] ?? "available";
          const isOccupied = status === "occupied";
          const isSelected = selectedSeatId === seat.id || status === "reserved";
          const isHovered = hoveredSeatId === seat.id;

          return (
            <Html
              key={seat.id}
              position={[
                seat.position[0],
                seat.position[1] + 1.28,
                seat.position[2],
              ]}
              center
              zIndexRange={isHovered ? [60, 40] : [18, 0]}
              style={{ pointerEvents: "auto" }}
            >
              <div className="relative flex flex-col items-center">
                {/* Hover tooltip with Number, Floor & Type */}
                {isHovered && (
                  <div
                    role="tooltip"
                    className="pointer-events-none absolute bottom-full mb-2 whitespace-nowrap rounded-xl border border-white/15 bg-zinc-950/92 px-3 py-1.5 text-[11px] shadow-[0_12px_32px_rgba(0,0,0,0.75)] backdrop-blur-md"
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-white">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          isSelected
                            ? "bg-[#FFB703]"
                            : isOccupied
                              ? "bg-red-500/80"
                              : "bg-emerald-400"
                        }`}
                      />
                      <span>Asiento {seat.label}</span>
                      <span className="text-zinc-500">·</span>
                      <span className="font-normal text-zinc-300">
                        {seat.deckLabel}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-zinc-400">
                      {seat.displayType} ·{" "}
                      <span
                        className={
                          isSelected
                            ? "font-semibold text-[#FFB703]"
                            : isOccupied
                              ? "text-red-400/90"
                              : "font-medium text-emerald-400"
                        }
                      >
                        {isSelected
                          ? status === "reserved"
                            ? "Reservado"
                            : "Seleccionado"
                          : isOccupied
                            ? "Ocupado"
                            : "Disponible · Clic para entrar"}
                      </span>
                    </div>
                  </div>
                )}

                {/* Crisp Seat Marker Pill */}
                <button
                  type="button"
                  disabled={isOccupied}
                  onMouseEnter={() => onHoverSeat(seat.id)}
                  onMouseLeave={() => onHoverSeat(null)}
                  onFocus={() => onHoverSeat(seat.id)}
                  onBlur={() => onHoverSeat(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isOccupied) onSelectSeat(seat.id);
                  }}
                  aria-label={`Asiento ${seat.label}, ${seat.deckLabel}, ${seat.displayType}, ${
                    isOccupied ? "Ocupado" : isSelected ? "Seleccionado" : "Disponible"
                  }`}
                  className={`flex h-7 min-w-[36px] items-center justify-center gap-1 rounded-full border px-2 text-[11px] font-bold tracking-tight tabular-nums transition-all duration-150 sm:h-6 sm:min-w-[32px] sm:px-1.5 sm:text-[10px] ${
                    isSelected
                      ? "seat-selected-pulse cursor-pointer border-[#FFB703] bg-[#FFB703] text-black shadow-[0_0_20px_rgba(255,183,3,0.75)]"
                      : isOccupied
                        ? "cursor-not-allowed border-red-500/30 bg-zinc-900/72 text-zinc-400/75 opacity-75"
                        : isHovered
                          ? "scale-110 cursor-pointer border-[#FFB703] bg-[#FFB703] text-black shadow-[0_0_20px_rgba(255,183,3,0.7)]"
                          : "cursor-pointer border-emerald-400/80 bg-zinc-950/82 text-white shadow-[0_4px_14px_rgba(0,0,0,0.55)] backdrop-blur-sm hover:scale-110 hover:border-[#FFB703] hover:bg-[#FFB703] hover:text-black"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      isSelected
                        ? "bg-black/80"
                        : isOccupied
                          ? "bg-red-500/65"
                          : isHovered
                            ? "bg-black/80"
                            : "bg-emerald-400"
                    }`}
                  />
                  <span>{seat.label}</span>
                </button>
              </div>
            </Html>
          );
        })}
    </group>
  );
}
