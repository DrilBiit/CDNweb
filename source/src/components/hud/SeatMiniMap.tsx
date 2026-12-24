import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Coffee,
  Compass,
  DoorOpen,
  Moon,
  Sun,
  Undo2,
  X,
} from "lucide-react";
import type { CameraMode } from "@/data/cameraPaths";
import {
  LOWER_SEATS,
  UPPER_SEATS,
  type DeckId,
  type SeatDefinition,
  type SeatStatus,
} from "@/data/seats";

interface SeatMiniMapProps {
  visible: boolean;
  cameraMode: CameraMode;
  activeDeckHint: DeckId;
  timeOfDay: "day" | "night";
  availableLower: number;
  availableUpper: number;
  availableTotal: number;
  seatStatuses: Record<string, SeatStatus>;
  selectedSeatId: string | null;
  hoveredSeatId: string | null;
  onSelectDeck: (deck: "baja" | "superior") => void;
  onBackToCutaway: () => void;
  onToggleTimeOfDay: () => void;
  onHoverSeat: (seatId: string | null) => void;
  onSelectSeat: (seatId: string) => void;
}

export function SeatMiniMap({
  visible,
  cameraMode,
  activeDeckHint,
  timeOfDay,
  availableLower,
  availableUpper,
  availableTotal,
  seatStatuses,
  selectedSeatId,
  hoveredSeatId,
  onSelectDeck,
  onBackToCutaway,
  onToggleTimeOfDay,
  onHoverSeat,
  onSelectSeat,
}: SeatMiniMapProps) {
  const [deckTab, setDeckTab] = useState<DeckId>(activeDeckHint);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Sync tab when 3D deck or selected seat changes
  useEffect(() => {
    setDeckTab(activeDeckHint);
  }, [activeDeckHint]);

  // Auto-close mobile drawer when entering a seated view so 360° stays unobstructed
  useEffect(() => {
    if (cameraMode === "seated") {
      setMobileOpen(false);
    }
  }, [cameraMode]);

  if (!visible) return null;

  const handleTabSwitch = (nextDeck: DeckId) => {
    setDeckTab(nextDeck);
    onSelectDeck(nextDeck);
  };

  const upperRows = [1, 2, 3, 4, 5, 6, 7].map((row) => ({
    row,
    leftSingle: UPPER_SEATS.find(
      (s) => s.row === row && s.column === "left-single"
    ),
    rightAisle: UPPER_SEATS.find(
      (s) => s.row === row && s.column === "right-aisle"
    ),
    rightWindow: UPPER_SEATS.find(
      (s) => s.row === row && s.column === "right-window"
    ),
  }));

  const lowerRows = [1, 2, 3, 4].map((row) => ({
    row,
    leftWindow: LOWER_SEATS.find(
      (s) => s.row === row && s.column === "left-window"
    ),
    leftAisle: LOWER_SEATS.find(
      (s) => s.row === row && s.column === "left-aisle"
    ),
    rightSingle: LOWER_SEATS.find(
      (s) => s.row === row && s.column === "right-single"
    ),
  }));

  const renderSeatButton = (seat: SeatDefinition | undefined, touch = false) => {
    if (!seat) {
      return (
        <div
          className={touch ? "h-10 w-11" : "h-7 w-8"}
          aria-hidden="true"
        />
      );
    }

    const status = seatStatuses[seat.id] ?? "available";
    const isSelected = selectedSeatId === seat.id || status === "reserved";
    const isHovered = hoveredSeatId === seat.id;
    const isOccupied = status === "occupied";

    let styleClass =
      "border-emerald-400/45 bg-emerald-500/12 text-white hover:border-[#FFB703] hover:bg-[#FFB703] hover:text-black";
    if (isSelected) {
      styleClass =
        "seat-selected-pulse border-[#FFB703] bg-[#FFB703] text-black font-bold";
    } else if (isOccupied) {
      styleClass =
        "cursor-not-allowed border-red-500/25 bg-zinc-900/70 text-zinc-500 opacity-75";
    } else if (isHovered) {
      styleClass =
        "border-[#FFB703] bg-[#FFB703] text-black font-bold shadow-[0_0_14px_rgba(255,183,3,0.55)]";
    }

    const statusLabel = isSelected
      ? status === "reserved"
        ? "Reservado"
        : "Seleccionado"
      : isOccupied
        ? "Ocupado"
        : "Disponible";

    return (
      <button
        key={seat.id}
        type="button"
        disabled={isOccupied}
        onMouseEnter={() => onHoverSeat(seat.id)}
        onMouseLeave={() => onHoverSeat(null)}
        onFocus={() => onHoverSeat(seat.id)}
        onBlur={() => onHoverSeat(null)}
        onClick={() => {
          if (!isOccupied) {
            setMobileOpen(false);
            onSelectSeat(seat.id);
          }
        }}
        aria-label={`Asiento ${seat.label}, ${seat.deckLabel}, ${seat.displayType}, ${statusLabel}`}
        aria-pressed={selectedSeatId === seat.id}
        className={`relative flex flex-col items-center justify-center rounded-lg border font-semibold ${
          touch ? "h-10 w-11 text-xs" : "h-7 w-8 text-[11px]"
        } ${isOccupied ? "" : "cursor-pointer"} ${styleClass}`}
      >
        <span className="leading-none tabular-nums">{seat.label}</span>
        {seat.isPanoramic && (
          <span
            className={`mt-0.5 h-0.5 w-3 rounded-full ${
              isSelected || isHovered ? "bg-black/60" : "bg-[#FFB703]/85"
            }`}
            aria-hidden="true"
          />
        )}
      </button>
    );
  };

  const renderSchematicBody = (touch: boolean) => (
    <>
      {/* Floor Switcher Tabs */}
      <div
        role="tablist"
        aria-label="Seleccionar piso del colectivo"
        className="mb-2.5 grid grid-cols-2 gap-1 rounded-xl bg-black/40 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={deckTab === "baja"}
          onClick={() => handleTabSwitch("baja")}
          className={`cursor-pointer rounded-lg px-2 font-medium ${
            touch ? "min-h-[38px] text-xs" : "py-1.5 text-[10px]"
          } ${
            deckTab === "baja"
              ? "bg-[#FFB703] font-bold text-black shadow-sm"
              : "text-zinc-300 hover:text-white"
          }`}
        >
          Planta Baja (12)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={deckTab === "superior"}
          onClick={() => handleTabSwitch("superior")}
          className={`cursor-pointer rounded-lg px-2 font-medium ${
            touch ? "min-h-[38px] text-xs" : "py-1.5 text-[10px]"
          } ${
            deckTab === "superior"
              ? "bg-[#FFB703] font-bold text-black shadow-sm"
              : "text-zinc-300 hover:text-white"
          }`}
        >
          Piso Superior (19)
        </button>
      </div>

      {/* Bus Floor Schematic */}
      <div className="rounded-xl border border-white/8 bg-black/40 p-2.5">
        {deckTab === "superior" ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between rounded-md border border-[#FFB703]/20 bg-[#FFB703]/8 px-2 py-0.5 text-[9px] font-semibold tracking-wider text-[#FFB703] uppercase">
              <span>Frente</span>
              <span>Panorámica</span>
            </div>

            <div className={touch ? "space-y-1.5" : "space-y-1"}>
              {upperRows.map(({ row, leftSingle, rightAisle, rightWindow }) => (
                <div
                  key={row}
                  className={`grid items-center gap-1.5 ${
                    touch
                      ? "grid-cols-[2.75rem_1fr_2.75rem_2.75rem]"
                      : "grid-cols-[2rem_1fr_2rem_2rem]"
                  }`}
                >
                  {renderSeatButton(leftSingle, touch)}
                  <div className="flex justify-center">
                    <span
                      className={`${
                        touch ? "h-7" : "h-5"
                      } w-[2px] rounded-full bg-blue-500/45 shadow-[0_0_8px_rgba(59,130,246,0.6)]`}
                      aria-hidden="true"
                    />
                  </div>
                  {row === 2 ? (
                    <div
                      className={`col-span-2 flex items-center justify-center rounded-lg border border-blue-400/30 bg-blue-500/12 px-1.5 text-[9px] font-bold tracking-wider text-blue-300 uppercase ${
                        touch ? "h-10" : "h-7"
                      }`}
                    >
                      Escalera
                    </div>
                  ) : (
                    <>
                      {renderSeatButton(rightAisle, touch)}
                      {renderSeatButton(rightWindow, touch)}
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <div className="mb-2 grid grid-cols-[1fr_auto] gap-1 text-[9px] font-semibold uppercase">
              <div className="flex items-center justify-center rounded-md border border-blue-400/25 bg-blue-500/10 px-1.5 py-1 text-blue-300">
                Escalera L
              </div>
              <div className="flex items-center gap-1 rounded-md border border-[#FFB703]/30 bg-[#FFB703]/10 px-1.5 py-1 text-[#FFB703]">
                <DoorOpen className="h-3 w-3" aria-hidden="true" />
                <span>Puerta</span>
              </div>
            </div>

            <div className={touch ? "space-y-1.5" : "space-y-1"}>
              {lowerRows.map(({ row, leftWindow, leftAisle, rightSingle }) => (
                <div
                  key={row}
                  className={`grid items-center gap-1.5 ${
                    touch
                      ? "grid-cols-[2.75rem_2.75rem_1fr_2.75rem]"
                      : "grid-cols-[2rem_2rem_1fr_2rem]"
                  }`}
                >
                  {renderSeatButton(leftWindow, touch)}
                  {renderSeatButton(leftAisle, touch)}
                  <div className="flex justify-center">
                    <span
                      className={`${
                        touch ? "h-7" : "h-5"
                      } w-[2px] rounded-full bg-blue-500/45 shadow-[0_0_8px_rgba(59,130,246,0.6)]`}
                      aria-hidden="true"
                    />
                  </div>
                  {renderSeatButton(rightSingle, touch)}
                </div>
              ))}
            </div>

            <div className="mt-2 grid grid-cols-[0.85fr_1.35fr] gap-1 text-[9px] font-medium uppercase">
              <div className="flex items-center justify-center rounded-md border border-white/8 bg-white/5 px-2 py-1 text-zinc-400">
                WC
              </div>
              <div className="flex items-center justify-center gap-1 rounded-md border border-amber-400/20 bg-amber-400/8 px-2 py-1 text-amber-200/90">
                <Coffee className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Cafetería</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="mt-2 flex items-center justify-between px-0.5 text-[10px] text-zinc-400">
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Libre
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-red-500/70" />
          Ocupado
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#FFB703]" />
          Elegido
        </span>
      </div>

      {/* Quick Side Actions */}
      <div className="mt-2.5 flex items-center gap-1.5 border-t border-white/8 pt-2">
        {cameraMode === "seated" && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onBackToCutaway();
            }}
            className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#FFB703]/40 bg-[#FFB703]/15 px-2.5 font-semibold text-[#FFB703] hover:bg-[#FFB703]/25 ${
              touch ? "min-h-[40px] text-xs" : "py-1.5 text-[10px]"
            }`}
          >
            <Undo2 className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Volver a corte</span>
          </button>
        )}
        <button
          type="button"
          onClick={onToggleTimeOfDay}
          aria-pressed={timeOfDay === "night"}
          className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 font-medium ${
            touch ? "min-h-[40px] text-xs" : "py-1.5 text-[10px]"
          } ${cameraMode === "seated" ? "shrink-0" : "flex-1"} ${
            timeOfDay === "night"
              ? "border-indigo-400/35 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30"
              : "border-white/10 bg-white/5 text-zinc-200 hover:bg-white/10"
          }`}
        >
          {timeOfDay === "day" ? (
            <Sun className="h-3.5 w-3.5 text-[#FFB703]" aria-hidden="true" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
          )}
          <span>{timeOfDay === "day" ? "Día" : "Noche"}</span>
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* DESKTOP: Compact Left Glassmorphic Sidebar */}
      <aside
        aria-label="Selector de butacas por planta"
        className="pointer-events-auto fixed bottom-5 left-5 z-30 hidden w-[256px] select-none rounded-2xl border border-white/10 bg-zinc-950/72 shadow-[0_20px_60px_rgba(0,0,0,0.58)] backdrop-blur-xl lg:block"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
          <div className="flex items-center gap-2">
            <Compass className="h-3.5 w-3.5 text-[#FFB703]" aria-hidden="true" />
            <div>
              <h2 className="text-[11px] font-semibold tracking-wider text-white uppercase">
                Butacas
              </h2>
              <p className="text-[10px] text-zinc-400">
                <span className="font-semibold text-emerald-400 tabular-nums">
                  {deckTab === "baja" ? availableLower : availableUpper}
                </span>{" "}
                libres aquí · {availableTotal} total
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={
              collapsed
                ? "Expandir panel de butacas"
                : "Contraer panel de butacas"
            }
            className="cursor-pointer rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            {collapsed ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {!collapsed && <div className="p-2.5">{renderSchematicBody(false)}</div>}
      </aside>

      {/* MOBILE: Compact Floating Trigger Pill (keeps 3D cutaway wide open!) */}
      {cameraMode !== "seated" && !mobileOpen && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center safe-x safe-bottom lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="pointer-events-auto inline-flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-full border border-[#FFB703]/45 bg-zinc-950/86 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_14px_40px_rgba(0,0,0,0.68)] backdrop-blur-xl"
          >
            <Compass className="h-4 w-4 text-[#FFB703]" aria-hidden="true" />
            <span>Elegir butaca</span>
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300 tabular-nums">
              {deckTab === "baja" ? availableLower : availableUpper} libres
            </span>
          </button>
        </div>
      )}

      {/* MOBILE: Touch-Friendly Bottom Sheet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center lg:hidden">
          <div
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Selector móvil de butacas"
            className="hud-scroll relative z-10 max-h-[82dvh] w-full max-w-sm overflow-y-auto rounded-t-3xl border border-white/14 bg-zinc-950/95 p-4 safe-bottom shadow-[0_-20px_60px_rgba(0,0,0,0.78)]"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-[#FFB703]" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-bold text-white">
                    Mapa de butacas
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    <span className="font-semibold text-emerald-400 tabular-nums">
                      {deckTab === "baja" ? availableLower : availableUpper}
                    </span>{" "}
                    libres aquí · {availableTotal} total
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Cerrar mapa de butacas"
                className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-300"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {renderSchematicBody(true)}
          </aside>
        </div>
      )}
    </>
  );
}
