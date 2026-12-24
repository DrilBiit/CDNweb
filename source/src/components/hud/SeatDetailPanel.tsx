import { useState } from "react";
import {
  BedDouble,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  MonitorPlay,
  Move3d,
  Sparkles,
  Undo2,
  Wifi,
  X,
} from "lucide-react";
import type { SeatDefinition, SeatStatus } from "@/data/seats";

interface SeatDetailPanelProps {
  seat: SeatDefinition | null;
  status: SeatStatus;
  isSeated: boolean;
  onClose: () => void;
  onBackToCutaway: () => void;
  onReserveClick: () => void;
}

export function SeatDetailPanel({
  seat,
  status,
  isSeated,
  onClose,
  onBackToCutaway,
  onReserveClick,
}: SeatDetailPanelProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  if (!seat) return null;

  const isOccupied = status === "occupied";
  const isReserved = status === "reserved";

  const getAmenityIcon = (label: string) => {
    if (label.includes("Cama")) return BedDouble;
    if (label.includes("On Demand")) return MonitorPlay;
    if (label.includes("Starlink")) return Wifi;
    if (label.includes("Panorámica")) return Eye;
    return Sparkles;
  };

  return (
    <aside
      aria-label={`Detalle del Asiento ${seat.label}`}
      className="hud-scroll pointer-events-auto fixed right-0 bottom-0 left-0 z-30 flex max-h-[68dvh] select-none flex-col overflow-y-auto rounded-t-3xl border border-white/12 bg-zinc-950/88 p-4 safe-bottom shadow-[0_-20px_70px_rgba(0,0,0,0.72)] backdrop-blur-xl lg:top-20 lg:right-5 lg:bottom-5 lg:left-auto lg:max-h-none lg:w-[320px] lg:rounded-3xl lg:bg-zinc-950/76 lg:p-5 lg:shadow-[0_24px_80px_rgba(0,0,0,0.68)]"
    >
      {/* Top Row: Seat Number & Actions */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-semibold tracking-[0.18em] text-zinc-400 uppercase">
              {seat.deckLabel} · Fila {seat.row}
            </span>
            {seat.isPanoramic && (
              <span className="rounded-full border border-[#FFB703]/35 bg-[#FFB703]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FFB703]">
                Panorámica
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight text-white lg:text-2xl">
              Asiento <span className="text-[#FFB703]">{seat.label}</span>
            </h2>
            {isReserved ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB703]/45 bg-[#FFB703]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FFB703] lg:hidden">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Reservado
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 lg:hidden">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Libre
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMobileExpanded((v) => !v)}
            aria-expanded={mobileExpanded}
            aria-label={mobileExpanded ? "Mostrar menos" : "Ver detalles y comodidades"}
            className="flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-300 lg:hidden"
          >
            {mobileExpanded ? (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle y volver a vista cortada"
            className="flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-white lg:min-h-0 lg:min-w-0 lg:p-1.5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Desktop Status Badge */}
      <div className="mt-2.5 hidden lg:block">
        {isReserved ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB703]/45 bg-[#FFB703]/15 px-3 py-1 text-xs font-semibold text-[#FFB703]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Reservado por vos
          </span>
        ) : isOccupied ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/35 bg-red-500/15 px-3 py-1 text-xs font-semibold text-red-300">
            <span className="h-2 w-2 rounded-full bg-red-500" />
            Ocupado
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Disponible
          </span>
        )}
      </div>

      {/* Expanded Details (always shown on desktop, toggleable on mobile) */}
      <div className={`${mobileExpanded ? "block" : "hidden"} lg:block`}>
        <dl className="mt-3.5 grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-3 py-2">
            <dt className="text-[10px] font-medium tracking-wider text-zinc-400 uppercase">
              Piso / Fila
            </dt>
            <dd className="mt-0.5 text-xs font-semibold text-white">
              {seat.deck === "superior" ? "Superior" : "P. Baja"} · Fila{" "}
              {seat.row}
            </dd>
          </div>

          <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-3 py-2">
            <dt className="text-[10px] font-medium tracking-wider text-zinc-400 uppercase">
              Ubicación
            </dt>
            <dd className="mt-0.5 text-xs font-semibold text-white">
              {seat.displayType}
            </dd>
          </div>
        </dl>

        <p className="mt-3 text-xs leading-relaxed text-zinc-300">
          {seat.highlightNote}
        </p>

        {isSeated && (
          <div className="mt-3.5 flex items-start gap-2.5 rounded-2xl border border-blue-400/25 bg-blue-500/10 p-2.5 text-[11px] text-blue-100">
            <Move3d
              className="mt-0.5 h-4 w-4 shrink-0 text-blue-300"
              aria-hidden="true"
            />
            <p className="leading-snug">
              <strong className="font-semibold text-white">
                Vista 360° activa:
              </strong>{" "}
              deslizá para mirar las pantallas On Demand, la escalera y la ruta
              por la ventanilla.
            </p>
          </div>
        )}

        <div className="mt-4">
          <h3 className="text-[10px] font-semibold tracking-[0.18em] text-zinc-400 uppercase">
            Comodidades incluidas
          </h3>
          <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
            {seat.amenities.map((item) => {
              const Icon = getAmenityIcon(item);
              return (
                <li
                  key={item}
                  className="flex items-center gap-2 rounded-xl border border-white/6 bg-white/[0.025] px-2.5 py-1.5 text-xs text-zinc-200"
                >
                  <Icon
                    className="h-3.5 w-3.5 shrink-0 text-[#FFB703]"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Footer CTAs */}
      <div className="mt-3 flex items-center gap-2 lg:mt-auto lg:flex-col lg:pt-4">
        <button
          type="button"
          onClick={onReserveClick}
          disabled={isOccupied || isReserved}
          className={`min-h-[44px] flex-1 rounded-2xl px-4 py-2.5 text-sm font-bold lg:w-full lg:flex-none lg:py-3 ${
            isReserved
              ? "cursor-default border border-[#FFB703]/40 bg-[#FFB703]/15 text-[#FFB703]"
              : isOccupied
                ? "cursor-not-allowed border border-white/10 bg-zinc-900 text-zinc-500"
                : "cursor-pointer bg-[#FFB703] text-black shadow-[0_0_24px_rgba(255,183,3,0.34)] hover:bg-[#ffc633]"
          }`}
        >
          {isReserved
            ? "Asiento reservado"
            : isOccupied
              ? "Ocupado"
              : "Reservar este asiento"}
        </button>

        <button
          type="button"
          onClick={onBackToCutaway}
          className="flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-white/12 bg-white/6 px-3.5 py-2.5 text-xs font-medium text-zinc-200 hover:bg-white/12 hover:text-white lg:w-full"
        >
          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Volver a vista cortada</span>
          <span className="lg:hidden">Vista cortada</span>
        </button>
      </div>
    </aside>
  );
}
