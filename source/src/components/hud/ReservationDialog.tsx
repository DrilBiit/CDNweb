import { useEffect, useId, useRef, useState } from "react";
import { CheckCircle2, Ticket, X } from "lucide-react";
import type { SeatDefinition } from "@/data/seats";

interface ReservationDialogProps {
  seat: SeatDefinition | null;
  open: boolean;
  onClose: () => void;
  onConfirmReservation: (seatId: string, passengerName: string) => void;
}

export function ReservationDialog({
  seat,
  open,
  onClose,
  onConfirmReservation,
}: ReservationDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const nameId = useId();
  const emailId = useId();

  const [passengerName, setPassengerName] = useState("");
  const [passengerEmail, setPassengerEmail] = useState("");
  const [confirmedCode, setConfirmedCode] = useState<string | null>(null);

  // Open / close native <dialog> via showModal() with clean focus return
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setConfirmedCode(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Progressive fallback for closedby="any" light-dismiss (Safari support per Modern Web Guidance)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };
    dialog.addEventListener("close", handleClose);

    if (!("closedBy" in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };
      const onDown = (e: PointerEvent) => {
        pressedOutside = isOutside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && isOutside(e)) dialog.close();
      };
      dialog.addEventListener("pointerdown", onDown);
      dialog.addEventListener("pointerup", onUp);

      return () => {
        dialog.removeEventListener("close", handleClose);
        dialog.removeEventListener("pointerdown", onDown);
        dialog.removeEventListener("pointerup", onUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
    };
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!seat) return;
    const trimmed = passengerName.trim() || "Pasajero Crucero Black";
    const code = `CDN-4040-${seat.label}-${Math.floor(100 + Math.random() * 900)}`;
    setConfirmedCode(code);
    onConfirmReservation(seat.id, trimmed);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="overflow-hidden rounded-3xl border border-white/15 bg-[#0a0d14] p-6 text-zinc-100 shadow-[0_32px_100px_rgba(0,0,0,0.85)]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-yellow-400/15 text-yellow-400">
              <Ticket className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-yellow-400 uppercase">
                Crucero del Norte · Interno 4040
              </p>
              <h1 id={titleId} className="text-lg font-bold text-white">
                {confirmedCode
                  ? "Reserva confirmada"
                  : `Reservar Asiento ${seat?.label ?? ""}`}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Cerrar ventana de reserva"
            className="cursor-pointer rounded-xl border border-white/10 bg-white/5 p-1.5 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {seat && (
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs">
            <div>
              <p className="font-semibold text-white">
                {seat.deckLabel} · Fila {seat.row}
              </p>
              <p className="text-zinc-400">
                {seat.displayType} · Cama Total 180°
              </p>
            </div>
            <span className="rounded-xl bg-yellow-400 px-3 py-1.5 font-mono text-sm font-bold text-black">
              #{seat.label}
            </span>
          </div>
        )}

        {confirmedCode ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">
              <CheckCircle2
                className="mx-auto h-8 w-8 text-emerald-400"
                aria-hidden="true"
              />
              <p className="mt-2 text-sm font-semibold text-white">
                Tu butaca Cama Suite quedó reservada
              </p>
              <p className="mt-1 font-mono text-xs tracking-wider text-yellow-300">
                Código: {confirmedCode}
              </p>
            </div>

            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="w-full cursor-pointer rounded-2xl bg-yellow-400 px-4 py-3 text-sm font-semibold text-black transition-colors hover:bg-yellow-300"
            >
              Seguir explorando en 3D
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor={nameId}
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Nombre y apellido del pasajero
              </label>
              <input
                id={nameId}
                type="text"
                required
                autoFocus
                autoComplete="name"
                value={passengerName}
                onChange={(e) => setPassengerName(e.target.value)}
                placeholder="Ej. Martín González"
                className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-base text-white placeholder:text-zinc-500 focus:border-yellow-400 focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor={emailId}
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Correo electrónico para el e-ticket
              </label>
              <input
                id={emailId}
                type="email"
                required
                autoComplete="email"
                value={passengerEmail}
                onChange={(e) => setPassengerEmail(e.target.value)}
                placeholder="nombre@ejemplo.com"
                className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-base text-white placeholder:text-zinc-500 focus:border-yellow-400 focus:outline-none sm:text-sm"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="cursor-pointer rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-yellow-400 px-5 py-2.5 text-xs font-semibold text-black shadow-[0_0_24px_rgba(250,204,21,0.3)] transition-colors hover:bg-yellow-300"
              >
                Confirmar reserva
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
