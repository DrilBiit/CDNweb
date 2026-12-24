import {
  ArrowUpFromLine,
  Bus,
  Layers,
  Moon,
  Play,
  Square,
  Sun,
  Undo2,
} from "lucide-react";
import type { CameraMode } from "@/data/cameraPaths";
import type { SeatDefinition } from "@/data/seats";

interface TopBarProps {
  cameraMode: CameraMode;
  activeSeat: SeatDefinition | null;
  isDriving: boolean;
  timeOfDay: "day" | "night";
  isTransitioning: boolean;
  transitionLabel: string;
  availableCount: number;
  totalSeats: number;
  onSelectCamera: (view: "exterior" | "baja" | "superior") => void;
  onBackToCutaway: () => void;
  onToggleDriving: () => void;
  onToggleTimeOfDay: () => void;
}

export function TopBar({
  cameraMode,
  activeSeat,
  isDriving,
  timeOfDay,
  isTransitioning,
  transitionLabel,
  availableCount,
  totalSeats,
  onSelectCamera,
  onBackToCutaway,
  onToggleDriving,
  onToggleTimeOfDay,
}: TopBarProps) {
  const navItems: {
    id: "exterior" | "baja" | "superior";
    label: string;
    shortLabel: string;
    icon: typeof Bus;
  }[] = [
    { id: "exterior", label: "Exterior", shortLabel: "Ext.", icon: Bus },
    { id: "baja", label: "Planta Baja (12)", shortLabel: "PB", icon: Layers },
    {
      id: "superior",
      label: "Piso Superior (19)",
      shortLabel: "PS",
      icon: ArrowUpFromLine,
    },
  ];

  return (
    <header className="pointer-events-none fixed top-0 right-0 left-0 z-30 flex select-none flex-col gap-2 safe-top safe-x">
      <div className="flex w-full items-center justify-between gap-2">
        {/* Official Company Logo & live availability */}
        <button
          type="button"
          onClick={() => onSelectCamera("exterior")}
          aria-label="Ir a vista exterior Crucero Black 4040"
          className="pointer-events-auto flex shrink-0 cursor-pointer items-center gap-2 rounded-2xl border border-white/12 bg-zinc-950/72 px-2.5 py-1.5 shadow-lg backdrop-blur-xl hover:border-[#FFB703]/45 sm:gap-2.5 sm:px-3"
        >
          <picture className="shrink-0">
            <source
              srcSet="./images/logo-128.webp 1x, ./images/logo-256.webp 2x"
              type="image/webp"
            />
            <img
              src="./images/logo-128.png"
              alt=""
              width={28}
              height={28}
              className="h-7 w-7 object-contain sm:h-8 sm:w-8"
            />
          </picture>
          <div className="text-left leading-tight whitespace-nowrap">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold tracking-tight text-white sm:text-sm">
                Crucero <span className="text-[#FFB703]">Black</span>
              </span>
            </div>
            <p className="text-[10px] text-zinc-400">
              <span className="font-semibold text-emerald-400 tabular-nums">
                {availableCount}
              </span>
              /{totalSeats} libres
            </p>
          </div>
        </button>

        {/* Desktop Centered Navigation Tabs */}
        <nav
          aria-label="Vistas del colectivo"
          className="pointer-events-auto hidden items-center gap-1 rounded-2xl border border-white/12 bg-zinc-950/72 p-1 shadow-xl backdrop-blur-xl md:flex"
        >
          {navItems.map(({ id, label, icon: Icon }) => {
            const isActive =
              cameraMode === id ||
              (cameraMode === "seated" &&
                activeSeat &&
                ((id === "superior" && activeSeat.deck === "superior") ||
                  (id === "baja" && activeSeat.deck === "baja")));
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectCamera(id)}
                aria-current={cameraMode === id ? "page" : undefined}
                className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  isActive
                    ? "bg-[#FFB703] font-semibold text-black shadow-[0_0_16px_rgba(255,183,3,0.35)]"
                    : "text-zinc-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Utility Controls */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          {cameraMode === "seated" && activeSeat && (
            <button
              type="button"
              onClick={onBackToCutaway}
              aria-label="Volver a vista cortada"
              className="flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#FFB703]/65 bg-zinc-950/88 px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-[#FFB703] shadow-lg backdrop-blur-xl hover:bg-[#FFB703] hover:text-black sm:min-h-0 sm:px-3"
            >
              <Undo2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">Volver a vista cortada</span>
              <span className="lg:hidden">Salir</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleTimeOfDay}
            aria-pressed={timeOfDay === "night"}
            aria-label={
              timeOfDay === "day" ? "Cambiar a modo Noche" : "Cambiar a modo Día"
            }
            className={`flex min-h-[38px] min-w-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shadow-lg backdrop-blur-xl sm:min-h-0 sm:min-w-0 sm:px-3 ${
              timeOfDay === "night"
                ? "border-indigo-400/50 bg-zinc-950/85 text-indigo-200 hover:bg-indigo-950/90"
                : "border-[#FFB703]/55 bg-zinc-950/85 text-[#FFB703] hover:bg-zinc-900/95"
            }`}
          >
            {timeOfDay === "day" ? (
              <Sun className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {timeOfDay === "day" ? "Día" : "Noche"}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleDriving}
            aria-pressed={isDriving}
            aria-label={isDriving ? "Detener recorrido" : "Poner en ruta"}
            className={`flex min-h-[38px] min-w-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shadow-lg backdrop-blur-xl sm:min-h-0 sm:min-w-0 ${
              isDriving
                ? "border-emerald-400/50 bg-zinc-950/85 text-emerald-300 hover:bg-emerald-950/85"
                : "border-white/15 bg-zinc-950/80 text-zinc-200 hover:bg-zinc-900/90 hover:text-white"
            }`}
          >
            {isDriving ? (
              <Square
                className="h-3 w-3 shrink-0 fill-current sm:h-2.5 sm:w-2.5"
                aria-hidden="true"
              />
            ) : (
              <Play
                className="h-3 w-3 shrink-0 fill-current sm:h-2.5 sm:w-2.5"
                aria-hidden="true"
              />
            )}
            <span className="hidden lg:inline">
              {isDriving ? "En ruta" : "Detenido"}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Secondary Segmented View Switcher (cleanly centered, zero clipping down to 320px) */}
      <div className="flex items-center justify-center md:hidden">
        <nav
          aria-label="Vistas del colectivo"
          className="pointer-events-auto grid w-full max-w-[340px] grid-cols-3 gap-1 rounded-2xl border border-white/12 bg-zinc-950/76 p-1 shadow-xl backdrop-blur-xl"
        >
          {navItems.map(({ id, shortLabel, icon: Icon }) => {
            const isActive =
              cameraMode === id ||
              (cameraMode === "seated" &&
                activeSeat &&
                ((id === "superior" && activeSeat.deck === "superior") ||
                  (id === "baja" && activeSeat.deck === "baja")));
            const badge = id === "baja" ? " (12)" : id === "superior" ? " (19)" : "";
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectCamera(id)}
                aria-current={cameraMode === id ? "page" : undefined}
                className={`flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                  isActive
                    ? "bg-[#FFB703] font-bold text-black shadow-[0_0_12px_rgba(255,183,3,0.3)]"
                    : "text-zinc-300 active:bg-white/10"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {shortLabel}
                  {badge}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Live Transition Status Chip */}
      {isTransitioning && transitionLabel && (
        <div className="flex justify-center">
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none flex items-center gap-2 rounded-full border border-[#FFB703]/40 bg-zinc-950/88 px-3 py-1 text-[11px] font-medium whitespace-nowrap text-[#FFB703] shadow-lg backdrop-blur-md"
          >
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-[#FFB703]" />
            <span>{transitionLabel}</span>
          </div>
        </div>
      )}
    </header>
  );
}
