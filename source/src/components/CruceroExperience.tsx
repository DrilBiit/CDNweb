import { lazy, Suspense, useCallback, useMemo, useRef, useState } from "react";
import {
  ALL_SEATS,
  LOWER_SEATS,
  SEAT_BY_ID,
  UPPER_SEATS,
  type DeckId,
  type SeatStatus,
} from "@/data/seats";
import type { CameraMode } from "@/data/cameraPaths";
import type { CameraCommand } from "@/components/scene/CameraRig";
import type { CutawayMode } from "@/components/scene/CruceroBusModel";
import { LoadingScreen } from "@/components/hud/LoadingScreen";
import { TopBar } from "@/components/hud/TopBar";
import { HeroOverlay } from "@/components/hud/HeroOverlay";
import { SeatMiniMap } from "@/components/hud/SeatMiniMap";
import { SeatDetailPanel } from "@/components/hud/SeatDetailPanel";
import { ReservationDialog } from "@/components/hud/ReservationDialog";

const BusSceneCanvas = lazy(() =>
  import("@/components/scene/BusSceneCanvas").then((mod) => ({
    default: mod.BusSceneCanvas,
  }))
);

function createInitialSeatStatuses(): Record<string, SeatStatus> {
  return Object.fromEntries(
    ALL_SEATS.map((seat) => [seat.id, seat.initialStatus])
  );
}

export function CruceroExperience() {
  const cmdCounter = useRef(0);
  const [command, setCommand] = useState<CameraCommand | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>("exterior");
  const [cutawayMode, setCutawayMode] = useState<CutawayMode>("none");
  const [doorOpen, setDoorOpen] = useState(false);
  const [isDriving, setIsDriving] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState<"day" | "night">("day");

  const [seatStatuses, setSeatStatuses] = useState<Record<string, SeatStatus>>(
    createInitialSeatStatuses
  );
  const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);
  const [seatedSeatId, setSeatedSeatId] = useState<string | null>(null);
  const [hoveredSeatId, setHoveredSeatId] = useState<string | null>(null);

  const [isTransitioning, setIsTransitioning] = useState(false);
  const [transitionLabel, setTransitionLabel] = useState("");
  const [reservationOpen, setReservationOpen] = useState(false);

  const dispatchCommand = useCallback(
    (type: CameraCommand["type"], seatId?: string) => {
      cmdCounter.current += 1;
      setCommand({ id: cmdCounter.current, type, seatId });
    },
    []
  );

  const handleEnterBus = useCallback(() => {
    setSelectedSeatId(null);
    setHoveredSeatId(null);
    setCutawayMode("baja");
    dispatchCommand("board");
  }, [dispatchCommand]);

  const handleSelectCamera = useCallback(
    (view: "exterior" | "baja" | "superior") => {
      setSelectedSeatId(null);
      setHoveredSeatId(null);
      setCutawayMode(view === "exterior" ? "none" : view);
      dispatchCommand(view);
    },
    [dispatchCommand]
  );

  const handleSelectSeat = useCallback(
    (seatId: string) => {
      if (!(seatId in SEAT_BY_ID)) return;
      if (seatStatuses[seatId] === "occupied") return;
      setSelectedSeatId(seatId);
      setHoveredSeatId(null);
      setCutawayMode("none");
      dispatchCommand("seat", seatId);
    },
    [dispatchCommand, seatStatuses]
  );

  const handleTransitionStart = useCallback((label: string) => {
    setIsTransitioning(true);
    setTransitionLabel(label);
  }, []);

  const handleTransitionEnd = useCallback(
    (nextMode: CameraMode, nextSeatedId: string | null) => {
      setIsTransitioning(false);
      setTransitionLabel("");
      setCameraMode(nextMode);
      setSeatedSeatId(nextSeatedId);
      if (nextMode === "baja" || nextMode === "superior") {
        setCutawayMode(nextMode);
      } else {
        setCutawayMode("none");
      }
    },
    []
  );

  const handleBackToCutaway = useCallback(() => {
    const active = selectedSeatId ? SEAT_BY_ID[selectedSeatId] : null;
    const targetDeck: "baja" | "superior" =
      active?.deck === "baja"
        ? "baja"
        : active?.deck === "superior"
          ? "superior"
          : cameraMode === "baja"
            ? "baja"
            : "superior";
    setSelectedSeatId(null);
    setHoveredSeatId(null);
    setCutawayMode(targetDeck);
    dispatchCommand(targetDeck);
  }, [cameraMode, dispatchCommand, selectedSeatId]);

  const handleConfirmReservation = useCallback((seatId: string) => {
    setSeatStatuses((prev) => ({
      ...prev,
      [seatId]: "reserved",
    }));
  }, []);

  const handleToggleDriving = useCallback(() => {
    setIsDriving((prev) => {
      const next = !prev;
      if (next) setDoorOpen(false);
      return next;
    });
  }, []);

  const handleToggleTimeOfDay = useCallback(() => {
    setTimeOfDay((prev) => (prev === "day" ? "night" : "day"));
  }, []);

  const selectedSeat = selectedSeatId ? SEAT_BY_ID[selectedSeatId] ?? null : null;

  const { availableTotal, availableLower, availableUpper } = useMemo(() => {
    const lower = LOWER_SEATS.filter(
      (s) => (seatStatuses[s.id] ?? "available") === "available"
    ).length;
    const upper = UPPER_SEATS.filter(
      (s) => (seatStatuses[s.id] ?? "available") === "available"
    ).length;
    return {
      availableTotal: lower + upper,
      availableLower: lower,
      availableUpper: upper,
    };
  }, [seatStatuses]);

  const activeDeckHint: DeckId = useMemo(() => {
    if (selectedSeat) return selectedSeat.deck;
    if (cutawayMode === "baja" || cameraMode === "baja") return "baja";
    return "superior";
  }, [cameraMode, cutawayMode, selectedSeat]);

  const showHero = cameraMode === "exterior" && !isTransitioning && !selectedSeat;
  const showMiniMap = cameraMode !== "exterior" || Boolean(selectedSeat);

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#05070c]">
      {/* Code-split 3D Canvas — mounts while LoadingScreen renders cole.png immediately */}
      <Suspense fallback={null}>
        <BusSceneCanvas
          command={command}
          cameraMode={cameraMode}
          cutawayMode={cutawayMode}
          doorOpen={doorOpen}
          isDriving={isDriving}
          timeOfDay={timeOfDay}
          seatStatuses={seatStatuses}
          selectedSeatId={selectedSeatId}
          hoveredSeatId={hoveredSeatId}
          seatedSeatId={seatedSeatId}
          isTransitioning={isTransitioning}
          onHoverSeat={setHoveredSeatId}
          onSelectSeat={handleSelectSeat}
          onTransitionStart={handleTransitionStart}
          onTransitionEnd={handleTransitionEnd}
          onDoorStateChange={setDoorOpen}
        />
      </Suspense>

      {/* Loading Screen with animated cole.png bus & logo.png */}
      <LoadingScreen />

      {/* Responsive Top HUD Bar */}
      <TopBar
        cameraMode={cameraMode}
        activeSeat={selectedSeat}
        isDriving={isDriving}
        timeOfDay={timeOfDay}
        isTransitioning={isTransitioning}
        transitionLabel={transitionLabel}
        availableCount={availableTotal}
        totalSeats={ALL_SEATS.length}
        onSelectCamera={handleSelectCamera}
        onBackToCutaway={handleBackToCutaway}
        onToggleDriving={handleToggleDriving}
        onToggleTimeOfDay={handleToggleTimeOfDay}
      />

      {/* Exterior Hero Card */}
      <HeroOverlay
        visible={showHero}
        timeOfDay={timeOfDay}
        availableCount={availableTotal}
        totalSeats={ALL_SEATS.length}
        onEnterBus={handleEnterBus}
        onSelectTimeOfDay={setTimeOfDay}
      />

      {/* Responsive Seat Selector (Left Sidebar on Desktop, Collapsible Drawer on Mobile) */}
      <SeatMiniMap
        visible={showMiniMap}
        cameraMode={cameraMode}
        activeDeckHint={activeDeckHint}
        timeOfDay={timeOfDay}
        availableLower={availableLower}
        availableUpper={availableUpper}
        availableTotal={availableTotal}
        seatStatuses={seatStatuses}
        selectedSeatId={selectedSeatId}
        hoveredSeatId={hoveredSeatId}
        onSelectDeck={handleSelectCamera}
        onBackToCutaway={handleBackToCutaway}
        onToggleTimeOfDay={handleToggleTimeOfDay}
        onHoverSeat={setHoveredSeatId}
        onSelectSeat={handleSelectSeat}
      />

      {/* Subtle desktop hint in Cutaway mode */}
      {!showHero && !isTransitioning && !selectedSeat && (
        <div className="pointer-events-none fixed bottom-5 left-1/2 z-20 hidden -translate-x-1/2 rounded-full border border-white/10 bg-zinc-950/65 px-4 py-1.5 text-[11px] text-zinc-300 backdrop-blur-md lg:block">
          Hacé clic en una butaca disponible para ingresar en vista 360° · Arrastrá para orbitar el corte
        </div>
      )}

      {/* Responsive Seat Detail (Right Panel on Desktop, Compact Bottom Sheet on Mobile) */}
      <SeatDetailPanel
        seat={selectedSeat}
        status={
          selectedSeat ? seatStatuses[selectedSeat.id] ?? "available" : "available"
        }
        isSeated={Boolean(selectedSeat && seatedSeatId === selectedSeat.id)}
        onClose={handleBackToCutaway}
        onBackToCutaway={handleBackToCutaway}
        onReserveClick={() => setReservationOpen(true)}
      />

      {/* Native <dialog> Booking Modal */}
      <ReservationDialog
        seat={selectedSeat}
        open={reservationOpen}
        onClose={() => setReservationOpen(false)}
        onConfirmReservation={handleConfirmReservation}
      />
    </main>
  );
}
