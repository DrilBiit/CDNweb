import type { SeatDefinition } from "./seats";

export type CameraMode = "exterior" | "baja" | "superior" | "seated";

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

export interface CameraWaypoint extends CameraPose {
  duration: number;
  ease?: string;
}

/**
 * Hero 3/4 front-right exterior shot of Crucero Black (Interno 4040, CDNrenderFinal.blend).
 * Front of bus is -Z, passenger boarding door is on +X at Z = -3.28..-2.50.
 */
export const HERO_EXTERIOR_POSE: CameraPose = {
  position: [10.4, 2.75, -12.8],
  target: [-0.25, 1.85, -0.3],
  fov: 38,
};

/** Center of Piso Superior aisle X coordinate (1 left single, 2 right seats) */
const UPPER_AISLE_X = -0.13;
/** Center of Planta Baja aisle X coordinate (INVERTED: 2 left seats, 1 right single) */
const LOWER_AISLE_X = 0.125;
/** Standing/walking eye height on Planta Baja (floor 0.37, ceiling 2.15) */
const LOWER_WALK_Y = 1.54;
/** Standing/walking eye height on Piso Superior (floor 2.26, ceiling 3.98) */
const UPPER_WALK_Y = 3.42;

/**
 * Planta Baja Cutaway (Corte Planta Baja):
 * Elevated 3/4 architectural cutaway revealing all 12 lower seats (asiento_20..asiento_31),
 * inverted aisle at X = +0.125, Escalera_L, Mamparo_Frontal_PB, Puerta_Cristal_PB & WC/Cafetería.
 */
export const PLANTA_BAJA_POSE: CameraPose = {
  position: [6.4, 6.2, -4.4],
  target: [-0.15, 0.95, -0.75],
  fov: 42,
};

/**
 * Piso Superior Cutaway (Corte Piso Superior):
 * Elevated 3/4 architectural cutaway revealing ALL 19 upper seats (asiento_01..asiento_19),
 * aisle at X = -0.13, and staircase opening with roof & luggage racks cleanly hidden.
 */
export const PISO_SUPERIOR_POSE: CameraPose = {
  position: [10.2, 9.8, -5.2],
  target: [-0.25, 2.6, -0.35],
  fov: 42,
};

/**
 * Climb internal L-staircase (Escalera_L) from Planta Baja vestibule up to Piso Superior landing.
 */
export const CLIMB_STAIRS_WAYPOINTS: CameraWaypoint[] = [
  {
    position: [0.55, 1.62, -2.78],
    target: [0.52, 2.75, -4.35],
    fov: 56,
    duration: 0.55,
    ease: "power2.inOut",
  },
  {
    position: [0.52, 2.52, -3.52],
    target: [0.35, 3.38, -4.85],
    fov: 56,
    duration: 0.78,
    ease: "none",
  },
  {
    position: [0.36, UPPER_WALK_Y, -4.42],
    target: [UPPER_AISLE_X, 3.24, -5.6],
    fov: 54,
    duration: 0.58,
    ease: "power1.inOut",
  },
  {
    position: [UPPER_AISLE_X, UPPER_WALK_Y, -4.58],
    target: [UPPER_AISLE_X, 3.22, -5.9],
    fov: 54,
    duration: 0.48,
    ease: "power2.out",
  },
];

/**
 * Descend internal L-staircase from Piso Superior landing down to Planta Baja aisle (X = +0.125).
 */
export const DESCEND_STAIRS_WAYPOINTS: CameraWaypoint[] = [
  {
    position: [0.36, UPPER_WALK_Y, -4.42],
    target: [0.52, 2.22, -3.2],
    fov: 56,
    duration: 0.55,
    ease: "power2.inOut",
  },
  {
    position: [0.52, 2.52, -3.52],
    target: [0.55, 1.48, -2.4],
    fov: 56,
    duration: 0.78,
    ease: "none",
  },
  {
    position: [LOWER_AISLE_X, LOWER_WALK_Y, -2.28],
    target: [LOWER_AISLE_X, 1.32, -0.4],
    fov: 56,
    duration: 0.58,
    ease: "power2.out",
  },
];

/**
 * Build a smooth GSAP camera walkthrough entering along the aisle to eye-level in any seat (asiento_01..asiento_31).
 */
export function buildPathToSeat(
  fromMode: CameraMode,
  fromDeck: "exterior" | "baja" | "superior",
  currentPos: [number, number, number],
  seat: SeatDefinition
): { waypoints: CameraWaypoint[]; opensDoor: boolean } {
  const waypoints: CameraWaypoint[] = [];
  let opensDoor = false;
  const [sx, , sz] = seat.position;

  // Case A: Entering directly from Exterior or Cutaway view into the complete enclosed cabin via the aisle!
  if (fromMode !== "seated") {
    opensDoor = true;

    if (seat.deck === "baja") {
      // Swoop smoothly into Planta Baja aisle (X = +0.125) just behind Puerta_Cristal_PB
      const entryZ = -2.26;
      waypoints.push({
        position: [LOWER_AISLE_X, LOWER_WALK_Y, entryZ],
        target: [sx * 0.35, 1.3, Math.max(sz + 0.3, -1.2)],
        fov: 56,
        duration: 0.95,
        ease: "power2.inOut",
      });

      const rowApproachZ = Math.max(-2.12, sz - 0.34);
      const walkDist = Math.abs(rowApproachZ - entryZ);
      if (walkDist > 0.25) {
        waypoints.push({
          position: [LOWER_AISLE_X, LOWER_WALK_Y, rowApproachZ],
          target: [sx * 0.55, 1.28, sz + 0.12],
          fov: 56,
          duration: Math.min(0.95, Math.max(0.48, walkDist * 0.28)),
          ease: "power1.inOut",
        });
      }
    } else {
      // Swoop smoothly into Piso Superior aisle (X = -0.13) and glide along the aisle to the target row
      const entryZ =
        seat.row === 1
          ? -4.45
          : Math.max(-4.55, Math.min(4.2, sz - 1.85));

      waypoints.push({
        position: [UPPER_AISLE_X, UPPER_WALK_Y, entryZ],
        target: [sx * 0.35, 3.16, sz + (seat.row === 1 ? -1.2 : 0.6)],
        fov: 55,
        duration: 0.95,
        ease: "power2.inOut",
      });

      const rowApproachZ = seat.row === 1 ? -4.94 : sz - 0.36;
      const walkDist = Math.abs(rowApproachZ - entryZ);
      if (walkDist > 0.28) {
        waypoints.push({
          position: [UPPER_AISLE_X, UPPER_WALK_Y, rowApproachZ],
          target: [sx * 0.55, 3.14, seat.row === 1 ? -6.2 : sz + 0.15],
          fov: 56,
          duration: Math.min(1.05, Math.max(0.48, walkDist * 0.26)),
          ease: "power1.inOut",
        });
      }
    }

    // Final glide into exact eye-level seated position facing On Demand screen / window
    waypoints.push({
      position: seat.eyePosition,
      target: seat.defaultLookAt,
      fov: 58,
      duration: 0.82,
      ease: "power3.out",
    });

    return { waypoints, opensDoor };
  }

  // Case B: Already seated in another seat — stand up into aisle, climb/descend stairs if needed, walk to target seat
  let logicalDeck: "baja" | "superior" = fromDeck === "exterior" ? "baja" : fromDeck;
  const currentAisleX = logicalDeck === "superior" ? UPPER_AISLE_X : LOWER_AISLE_X;

  if (Math.abs(currentPos[0] - currentAisleX) > 0.16) {
    const standY = logicalDeck === "superior" ? UPPER_WALK_Y : LOWER_WALK_Y;
    const standZ = currentPos[2] - 0.14;
    const lookDirZ =
      seat.deck !== logicalDeck
        ? logicalDeck === "superior"
          ? -4.55
          : -2.4
        : sz;
    waypoints.push({
      position: [currentAisleX, standY, standZ],
      target: [currentAisleX, standY - 0.18, lookDirZ],
      fov: 55,
      duration: 0.56,
      ease: "power2.inOut",
    });
  }

  if (logicalDeck === "baja" && seat.deck === "superior") {
    if (currentPos[2] > -2.1) {
      waypoints.push({
        position: [LOWER_AISLE_X, LOWER_WALK_Y, -2.3],
        target: [0.5, 2.5, -3.6],
        fov: 56,
        duration: 0.62,
        ease: "power1.inOut",
      });
    }
    waypoints.push(...CLIMB_STAIRS_WAYPOINTS);
    logicalDeck = "superior";
  } else if (logicalDeck === "superior" && seat.deck === "baja") {
    if (currentPos[2] > -4.1) {
      const dist = Math.abs(currentPos[2] - -4.55);
      waypoints.push({
        position: [UPPER_AISLE_X, UPPER_WALK_Y, -4.55],
        target: [0.36, 2.5, -3.5],
        fov: 56,
        duration: Math.min(1.2, Math.max(0.6, dist * 0.15)),
        ease: "power1.inOut",
      });
    }
    waypoints.push(...DESCEND_STAIRS_WAYPOINTS);
    logicalDeck = "baja";
  }

  const aisleY = seat.deck === "superior" ? UPPER_WALK_Y : LOWER_WALK_Y;
  const lastZ =
    waypoints.length > 0
      ? waypoints[waypoints.length - 1].position[2]
      : currentPos[2];

  if (seat.deck === "superior") {
    if (seat.row === 1) {
      waypoints.push({
        position: [UPPER_AISLE_X, UPPER_WALK_Y, -4.92],
        target: [sx * 0.55, 3.2, -6.3],
        fov: 56,
        duration: 0.52,
        ease: "power1.inOut",
      });
    } else {
      const rowApproachZ = sz - 0.34;
      const walkDist = Math.abs(rowApproachZ - lastZ);
      if (walkDist > 0.32) {
        const travelDir = rowApproachZ > lastZ ? 1.4 : -1.4;
        waypoints.push({
          position: [UPPER_AISLE_X, UPPER_WALK_Y, rowApproachZ],
          target: [sx * 0.45, 3.16, rowApproachZ + travelDir * 0.85],
          fov: 55,
          duration: Math.min(1.4, Math.max(0.56, walkDist * 0.18)),
          ease: "power1.inOut",
        });
      }
    }
  } else {
    const rowApproachZ = Math.max(-2.22, sz - 0.32);
    const walkDist = Math.abs(rowApproachZ - lastZ);
    if (walkDist > 0.2) {
      waypoints.push({
        position: [LOWER_AISLE_X, aisleY, rowApproachZ],
        target: [sx * 0.42, 1.3, sz + 0.15],
        fov: 56,
        duration: Math.min(0.95, Math.max(0.45, walkDist * 0.25)),
        ease: "power1.inOut",
      });
    }
  }

  waypoints.push({
    position: seat.eyePosition,
    target: seat.defaultLookAt,
    fov: 58,
    duration: 0.82,
    ease: "power3.out",
  });

  return { waypoints, opensDoor };
}
