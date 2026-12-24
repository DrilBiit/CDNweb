export type DeckId = "superior" | "baja";

export type SeatColumn =
  | "left-single"
  | "right-aisle"
  | "right-window"
  | "left-window"
  | "left-aisle"
  | "right-single";

export type SeatStatus = "available" | "occupied" | "reserved";

export interface SeatDefinition {
  id: string; // Matches GLB node name: "asiento_01" .. "asiento_31"
  number: number; // 1 .. 31
  label: string; // "01" .. "31"
  deck: DeckId;
  deckLabel: string;
  row: number;
  column: SeatColumn;
  positionType: "Ventanilla" | "Pasillo" | "Individual";
  displayType: string;
  isPanoramic: boolean;
  /** Exact GLB node world translation [x, y, z] from CDNrenderFinal.blend */
  position: [number, number, number];
  /** Exact seated eye-level camera position [x, y, z] */
  eyePosition: [number, number, number];
  /** Default forward look-at target (On Demand screen or panoramic front view) */
  defaultLookAt: [number, number, number];
  initialStatus: "available" | "occupied";
  amenities: string[];
  highlightNote: string;
}

const COMMON_AMENITIES = [
  "Cama Total 180°",
  "Pantalla On Demand",
  "Wi-Fi Starlink",
  "Puertos USB-C y 220V",
  "Cortina de privacidad",
  "Kit almohada y manta Black",
];

// Realistic pre-occupied seats so the 3D cabin & mini-map show Disponible / Ocupado states clearly
const INITIAL_OCCUPIED = new Set<number>([2, 5, 8, 12, 15, 21, 24, 28, 30]);

function createUpperSeat(
  num: number,
  row: number,
  column: "left-single" | "right-aisle" | "right-window",
  x: number,
  z: number,
  frontScreenZ: number | null
): SeatDefinition {
  const y = 2.26;
  const label = String(num).padStart(2, "0");
  const isPanoramic = row === 1;
  const positionType =
    column === "left-single"
      ? "Individual"
      : column === "right-aisle"
        ? "Pasillo"
        : "Ventanilla";

  const displayType = isPanoramic
    ? `${positionType} · Panorámica`
    : column === "left-single"
      ? "Individual · Ventanilla"
      : positionType;

  // Eye height comfortably seated in front of headrest (headrest front is z + 0.166)
  const eyePosition: [number, number, number] = [x, y + 0.96, z - 0.04];

  // Row 1 & Row 3 right (behind staircase) look forward; other rows look at the front seat's On Demand LCD
  const defaultLookAt: [number, number, number] =
    frontScreenZ !== null
      ? [x, y + 0.866, frontScreenZ]
      : [x * 0.6, y + 0.88, z - 4.4];

  const amenities = isPanoramic
    ? ["Vista Panorámica Frontal", ...COMMON_AMENITIES]
    : [...COMMON_AMENITIES];

  const highlightNote = isPanoramic
    ? "Primera fila con visual abierta de 180° por el parabrisas panorámico superior hacia la ruta."
    : column === "left-single"
      ? "Butaca individual sin acompañante lateral, máxima privacidad junto a la ventanilla panorámica."
      : column === "right-window"
        ? "Ubicación ventanilla con cortina dorada, paisaje del litoral y pantalla táctil On Demand."
        : "Ubicación pasillo con acceso directo al corredor LED azul y pantalla On Demand.";

  return {
    id: `asiento_${label}`,
    number: num,
    label,
    deck: "superior",
    deckLabel: "Piso Superior",
    row,
    column,
    positionType,
    displayType,
    isPanoramic,
    position: [x, y, z],
    eyePosition,
    defaultLookAt,
    initialStatus: INITIAL_OCCUPIED.has(num) ? "occupied" : "available",
    amenities,
    highlightNote,
  };
}

function createLowerSeat(
  num: number,
  row: number,
  column: "left-window" | "left-aisle" | "right-single",
  x: number,
  z: number,
  frontScreenZ: number | null
): SeatDefinition {
  const y = 0.37;
  const label = String(num).padStart(2, "0");
  const positionType =
    column === "right-single"
      ? "Individual"
      : column === "left-aisle"
        ? "Pasillo"
        : "Ventanilla";

  const displayType =
    column === "right-single" ? "Individual · Ventanilla" : positionType;

  const eyePosition: [number, number, number] = [x, y + 0.96, z - 0.04];

  const defaultLookAt: [number, number, number] =
    frontScreenZ !== null
      ? [x, y + 0.866, frontScreenZ]
      : [x * 0.68, y + 0.9, z - 1.95];

  const highlightNote =
    column === "right-single"
      ? "Salón Planta Baja (12 butacas): asiento individual del lado puerta con vista despejada a nivel de ruta."
      : column === "left-window"
        ? "Salón Planta Baja (12 butacas): ventanilla izquierda a nivel de ruta con cortina dorada y acceso inmediato a cafetería y WC."
        : "Salón Planta Baja (12 butacas): pasillo izquierdo con acceso directo al corredor LED azul, cafetería y WC.";

  return {
    id: `asiento_${label}`,
    number: num,
    label,
    deck: "baja",
    deckLabel: "Planta Baja",
    row,
    column,
    positionType,
    displayType,
    isPanoramic: false,
    position: [x, y, z],
    eyePosition,
    defaultLookAt,
    initialStatus: INITIAL_OCCUPIED.has(num) ? "occupied" : "available",
    amenities: [...COMMON_AMENITIES, "Acceso inmediato a Cafetería y WC"],
    highlightNote,
  };
}

// Exact CDNrenderFinal.blend seat columns (aligned to Front = -Z, Right/Door = +X)
// Piso Superior (1 left + 2 right, aisle X = -0.13)
const X_UPPER_RIGHT_WIN = 0.94;
const X_UPPER_RIGHT_AISLE = 0.41;
const X_UPPER_LEFT_SINGLE = -0.79;

// Planta Baja (INVERTED: 2 left + 1 right, aisle X = +0.125)
const X_LOWER_LEFT_WIN = -0.94;
const X_LOWER_LEFT_AISLE = -0.41;
const X_LOWER_RIGHT_SINGLE = 0.79;

// Screen sits at z_seat + 0.40 on the backrest of the seat in front
const upperSeats: SeatDefinition[] = [
  // Row 1 (Panorámica, z = -5.32)
  createUpperSeat(1, 1, "right-window", X_UPPER_RIGHT_WIN, -5.32, null),
  createUpperSeat(2, 1, "right-aisle", X_UPPER_RIGHT_AISLE, -5.32, null),
  createUpperSeat(3, 1, "left-single", X_UPPER_LEFT_SINGLE, -5.32, null),
  // Row 2 (Left single opposite Escalera_L, z = -3.55)
  createUpperSeat(4, 2, "left-single", X_UPPER_LEFT_SINGLE, -3.55, -5.32 + 0.4),
  // Row 3 (z = -1.55)
  createUpperSeat(5, 3, "right-window", X_UPPER_RIGHT_WIN, -1.55, null),
  createUpperSeat(6, 3, "right-aisle", X_UPPER_RIGHT_AISLE, -1.55, null),
  createUpperSeat(7, 3, "left-single", X_UPPER_LEFT_SINGLE, -1.55, -3.55 + 0.4),
  // Row 4 (z = +0.07)
  createUpperSeat(8, 4, "right-window", X_UPPER_RIGHT_WIN, 0.07, -1.55 + 0.4),
  createUpperSeat(9, 4, "right-aisle", X_UPPER_RIGHT_AISLE, 0.07, -1.55 + 0.4),
  createUpperSeat(10, 4, "left-single", X_UPPER_LEFT_SINGLE, 0.07, -1.55 + 0.4),
  // Row 5 (z = +1.69)
  createUpperSeat(11, 5, "right-window", X_UPPER_RIGHT_WIN, 1.69, 0.07 + 0.4),
  createUpperSeat(12, 5, "right-aisle", X_UPPER_RIGHT_AISLE, 1.69, 0.07 + 0.4),
  createUpperSeat(13, 5, "left-single", X_UPPER_LEFT_SINGLE, 1.69, 0.07 + 0.4),
  // Row 6 (z = +3.31)
  createUpperSeat(14, 6, "right-window", X_UPPER_RIGHT_WIN, 3.31, 1.69 + 0.4),
  createUpperSeat(15, 6, "right-aisle", X_UPPER_RIGHT_AISLE, 3.31, 1.69 + 0.4),
  createUpperSeat(16, 6, "left-single", X_UPPER_LEFT_SINGLE, 3.31, 1.69 + 0.4),
  // Row 7 (z = +4.93)
  createUpperSeat(17, 7, "right-window", X_UPPER_RIGHT_WIN, 4.93, 3.31 + 0.4),
  createUpperSeat(18, 7, "right-aisle", X_UPPER_RIGHT_AISLE, 4.93, 3.31 + 0.4),
  createUpperSeat(19, 7, "left-single", X_UPPER_LEFT_SINGLE, 4.93, 3.31 + 0.4),
];

const lowerSeats: SeatDefinition[] = [
  // Row 1 (exact CDNrenderFinal.blend z = -1.77)
  createLowerSeat(20, 1, "left-window", X_LOWER_LEFT_WIN, -1.77, null),
  createLowerSeat(21, 1, "left-aisle", X_LOWER_LEFT_AISLE, -1.77, null),
  createLowerSeat(22, 1, "right-single", X_LOWER_RIGHT_SINGLE, -1.77, null),
  // Row 2 (exact CDNrenderFinal.blend z = -0.97)
  createLowerSeat(23, 2, "left-window", X_LOWER_LEFT_WIN, -0.97, -1.77 + 0.4),
  createLowerSeat(24, 2, "left-aisle", X_LOWER_LEFT_AISLE, -0.97, -1.77 + 0.4),
  createLowerSeat(25, 2, "right-single", X_LOWER_RIGHT_SINGLE, -0.97, -1.77 + 0.4),
  // Row 3 (exact CDNrenderFinal.blend z = -0.17)
  createLowerSeat(26, 3, "left-window", X_LOWER_LEFT_WIN, -0.17, -0.97 + 0.4),
  createLowerSeat(27, 3, "left-aisle", X_LOWER_LEFT_AISLE, -0.17, -0.97 + 0.4),
  createLowerSeat(28, 3, "right-single", X_LOWER_RIGHT_SINGLE, -0.17, -0.97 + 0.4),
  // Row 4 (exact CDNrenderFinal.blend z = +0.63)
  createLowerSeat(29, 4, "left-window", X_LOWER_LEFT_WIN, 0.63, -0.17 + 0.4),
  createLowerSeat(30, 4, "left-aisle", X_LOWER_LEFT_AISLE, 0.63, -0.17 + 0.4),
  createLowerSeat(31, 4, "right-single", X_LOWER_RIGHT_SINGLE, 0.63, -0.17 + 0.4),
];

export const ALL_SEATS: SeatDefinition[] = [...upperSeats, ...lowerSeats];

export const UPPER_SEATS = upperSeats;
export const LOWER_SEATS = lowerSeats;

export const SEAT_BY_ID: Record<string, SeatDefinition> = Object.fromEntries(
  ALL_SEATS.map((s) => [s.id, s])
);
