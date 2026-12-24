import { ArrowRight, Hand, Moon, MousePointerClick, Sun } from "lucide-react";

interface HeroOverlayProps {
  visible: boolean;
  timeOfDay: "day" | "night";
  availableCount: number;
  totalSeats: number;
  onEnterBus: () => void;
  onSelectTimeOfDay: (mode: "day" | "night") => void;
}

export function HeroOverlay({
  visible,
  timeOfDay,
  availableCount,
  totalSeats,
  onEnterBus,
  onSelectTimeOfDay,
}: HeroOverlayProps) {
  if (!visible) return null;

  return (
    <section
      aria-label="Presentación Crucero Black"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex select-none items-end justify-between safe-x safe-bottom sm:px-7 sm:pb-7"
    >
      <div className="pointer-events-auto w-full max-w-md rounded-3xl border border-white/12 bg-zinc-950/76 p-4 shadow-[0_24px_80px_rgba(0,0,0,0.68)] backdrop-blur-xl sm:max-w-lg sm:p-6">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB703]/30 bg-[#FFB703]/12 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.16em] text-[#FFB703] uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FFB703]" />
            Interno 4040
          </span>
          <span className="rounded-full border border-emerald-400/25 bg-emerald-500/12 px-2.5 py-0.5 text-[10px] font-medium text-emerald-300 tabular-nums">
            {availableCount}/{totalSeats} libres
          </span>
        </div>

        <h1 className="text-xl font-bold tracking-tight text-white sm:text-3xl">
          Crucero <span className="text-[#FFB703]">Black</span> · Cama Suite 3D
        </h1>

        <p className="mt-1.5 text-xs leading-relaxed text-zinc-300 sm:mt-2 sm:text-sm">
          Explorá Planta Baja y Piso Superior en vista cortada y elegí tu butaca
          para vivir la vista real 360° a bordo.
        </p>

        <div className="mt-3.5 flex flex-wrap items-center gap-2.5 sm:mt-4 sm:gap-3">
          <button
            type="button"
            onClick={onEnterBus}
            className="group inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FFB703] px-5 py-3 text-sm font-bold text-black shadow-[0_0_28px_rgba(255,183,3,0.38)] hover:bg-[#ffc633] hover:shadow-[0_0_40px_rgba(255,183,3,0.55)] sm:flex-none"
          >
            <span>Ingresar al colectivo</span>
            <ArrowRight
              className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>

          {/* Segmented Day / Night selector */}
          <div
            role="group"
            aria-label="Modo de iluminación Día o Noche"
            className="inline-flex min-h-[44px] items-center rounded-2xl border border-white/12 bg-black/48 p-1 backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => onSelectTimeOfDay("day")}
              aria-pressed={timeOfDay === "day"}
              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium ${
                timeOfDay === "day"
                  ? "bg-[#FFB703]/22 text-[#FFB703]"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Día</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectTimeOfDay("night")}
              aria-pressed={timeOfDay === "night"}
              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium ${
                timeOfDay === "night"
                  ? "bg-indigo-500/25 text-indigo-200"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Noche</span>
            </button>
          </div>
        </div>

        <p className="mt-2.5 hidden items-center gap-1.5 text-[11px] text-zinc-400 sm:inline-flex">
          <MousePointerClick
            className="h-3.5 w-3.5 text-[#FFB703]/80"
            aria-hidden="true"
          />
          Arrastrá para rotar el exterior · Scroll para zoom
        </p>
        <p className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] text-zinc-400 sm:hidden">
          <Hand className="h-3.5 w-3.5 text-[#FFB703]/80" aria-hidden="true" />
          Deslizá para rotar · Pellizcá para acercar
        </p>
      </div>
    </section>
  );
}
