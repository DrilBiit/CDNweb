import { useEffect, useState } from "react";
import { RotateCw } from "lucide-react";
import {
  subscribeLoadState,
  type LoadState,
} from "@/utils/loadProgress";

const WHEEL_CENTERS = [
  { left: "19.22%", top: "86.98%" },
  { left: "28.86%", top: "86.98%" },
  { left: "78.03%", top: "86.98%" },
];

export function LoadingScreen() {
  const [loadState, setLoadState] = useState<LoadState>({
    progress: 0,
    loadedBytes: 0,
    totalBytes: 751308,
    stage: "downloading",
    errorMessage: null,
  });
  const [visualProgress, setVisualProgress] = useState(0);
  const [fading, setFading] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    return subscribeLoadState(setLoadState);
  }, []);

  // Smoothly interpolate the bus position so motion stays silky even if chunks arrive in bursts
  useEffect(() => {
    let rafId = 0;
    const step = () => {
      setVisualProgress((prev) => {
        const target = loadState.stage === "ready" ? 100 : loadState.progress;
        const diff = target - prev;
        if (Math.abs(diff) < 0.25) return target;
        return prev + diff * Math.min(0.22, 0.08 + Math.abs(diff) * 0.008);
      });
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [loadState.progress, loadState.stage]);

  // Dismiss cleanly once the 3D scene is ready and the bus reaches 100%
  useEffect(() => {
    if (loadState.stage !== "ready") return;
    const t1 = window.setTimeout(() => setFading(true), 360);
    const t2 = window.setTimeout(() => setDismissed(true), 900);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [loadState.stage]);

  if (dismissed) return null;

  const pct = Math.min(100, Math.round(visualProgress));
  const stageLabel =
    loadState.stage === "error"
      ? loadState.errorMessage || "Error al cargar el modelo"
      : loadState.stage === "ready"
        ? "¡Listo para viajar!"
        : loadState.stage === "preparing"
          ? "Preparando escena 3D..."
          : loadState.stage === "decoding"
            ? "Optimizando modelo..."
            : "Cargando modelo 3D...";

  const loadedKb = Math.round(loadState.loadedBytes / 1024);
  const totalKb = Math.max(loadedKb, Math.round(loadState.totalBytes / 1024));

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#05070c] px-5 transition-opacity duration-500 safe-top safe-bottom ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      style={{
        backgroundImage:
          "radial-gradient(ellipse 80% 50% at 50% 62%, rgba(255, 183, 3, 0.11), transparent 72%)",
      }}
      aria-live="polite"
    >
      <div className="flex w-full max-w-xl flex-col items-center">
        {/* Official Company Logo */}
        <div className="mb-4 flex flex-col items-center gap-2.5 sm:mb-6">
          <picture>
            <source
              srcSet="./images/logo-128.webp 1x, ./images/logo-256.webp 2x"
              type="image/webp"
            />
            <img
              src="./images/logo-128.png"
              alt="Logo Crucero del Norte"
              width={72}
              height={72}
              fetchPriority="high"
              decoding="sync"
              className="h-16 w-16 object-contain drop-shadow-[0_8px_28px_rgba(255,183,3,0.32)] sm:h-[76px] sm:w-[76px]"
            />
          </picture>
          <div className="text-center">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              Crucero <span className="text-[#FFB703]">Black</span>
            </h1>
            <p className="mt-0.5 text-[10px] font-semibold tracking-[0.22em] text-zinc-400 uppercase sm:text-[11px]">
              Crucero del Norte · Interno 4040
            </p>
          </div>
        </div>

        {/* Highway Stage: cole.png bus drives from 0% -> 100% */}
        <div className="relative mt-2 w-full select-none pt-6 sm:mt-4 sm:pt-8">
          {/* Distance markers / route endpoints */}
          <div className="mb-1 flex items-center justify-between px-1 text-[9px] font-semibold tracking-[0.18em] text-zinc-500 uppercase sm:text-[10px]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/80" />
              Origen
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#FFB703]/85">
              Cama Suite 3D
              <span className="h-1.5 w-1.5 rounded-full bg-[#FFB703]" />
            </span>
          </div>

          {/* Bus Track Container */}
          <div className="relative h-[86px] w-full overflow-hidden rounded-t-2xl sm:h-[112px]">
            {/* Moving Bus anchored along track width based on visualProgress */}
            <div
              className="absolute bottom-[6px] left-0 w-[148px] will-change-transform sm:w-[210px]"
              style={{
                left: `calc(${visualProgress}% - ${visualProgress * 0.01} * var(--bus-w, 148px))`,
                ["--bus-w" as string]: "clamp(148px, 38vw, 210px)",
                width: "var(--bus-w)",
              }}
            >
              {/* Soft warm headlight beam projecting forward */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-[-46px] bottom-[8px] h-[22px] w-[54px] origin-left sm:right-[-68px] sm:bottom-[10px] sm:h-[30px] sm:w-[78px]"
                style={{
                  background:
                    "linear-gradient(90deg, rgba(255, 244, 200, 0.52) 0%, rgba(255, 195, 50, 0.14) 55%, rgba(255, 195, 50, 0) 100%)",
                  clipPath: "polygon(0 45%, 100% 0, 100% 100%, 0 72%)",
                }}
              />

              {/* Subtle exhaust puff while advancing */}
              {loadState.stage !== "ready" && loadState.stage !== "error" && (
                <>
                  <span
                    aria-hidden="true"
                    className="bus-exhaust-puff pointer-events-none absolute bottom-[6px] left-[-2px] h-2 w-2 rounded-full bg-zinc-300/35 sm:h-2.5 sm:w-2.5"
                  />
                  <span
                    aria-hidden="true"
                    className="bus-exhaust-puff pointer-events-none absolute bottom-[7px] left-[-6px] h-1.5 w-1.5 rounded-full bg-zinc-200/25 sm:h-2 sm:w-2"
                    style={{ animationDelay: "0.45s" }}
                  />
                </>
              )}

              {/* Grounded contact shadow beneath the bus */}
              <div
                aria-hidden="true"
                className="absolute right-[2%] bottom-[-3px] left-[2%] h-[6px] rounded-full bg-black/75 blur-[3px]"
              />

              {/* Suspension bounce wrapper */}
              <div
                className={`relative w-full ${
                  loadState.stage === "ready" || loadState.stage === "error"
                    ? ""
                    : "bus-suspension"
                }`}
              >
                <picture>
                  <source
                    srcSet="./images/cole-640.webp 640w, ./images/cole-1024.webp 1024w"
                    sizes="(max-width: 640px) 156px, 210px"
                    type="image/webp"
                  />
                  <img
                    src="./images/cole-800.png"
                    alt="Colectivo Crucero del Norte avanzando"
                    width={1024}
                    height={322}
                    fetchPriority="high"
                    decoding="sync"
                    className="block h-auto w-full select-none drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
                    draggable={false}
                  />
                </picture>

                {/* Subtle spinning lug-ring overlays synced to exact wheel centers of cole.png */}
                {loadState.stage !== "ready" &&
                  loadState.stage !== "error" &&
                  WHEEL_CENTERS.map((pos, idx) => (
                    <span
                      key={idx}
                      aria-hidden="true"
                      className="bus-wheel-spin pointer-events-none absolute block -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#fde047]/65"
                      style={{
                        left: pos.left,
                        top: pos.top,
                        width: "4.6%",
                        aspectRatio: "1 / 1",
                      }}
                    />
                  ))}
              </div>
            </div>
          </div>

          {/* Highway Asphalt Strip + Moving Dashed Centerline */}
          <div className="relative overflow-hidden rounded-xl border border-white/10 bg-zinc-900/90 px-3 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.6)]">
            {/* Subtle golden highway trail following behind the bus */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-[#FFB703]/5 via-[#FFB703]/16 to-[#FFB703]/28 transition-[width] duration-150 ease-out"
              style={{ width: `${Math.max(4, pct)}%` }}
            />
            <div
              aria-hidden="true"
              className={`relative mb-2 h-[2px] w-full opacity-65 ${
                loadState.stage === "ready" || loadState.stage === "error"
                  ? ""
                  : "road-dash-scroll"
              }`}
              style={{
                backgroundImage:
                  "repeating-linear-gradient(90deg, #FFB703 0px, #FFB703 24px, transparent 24px, transparent 56px)",
              }}
            />

            {/* Styled Native <progress> Bar */}
            <progress
              className="cdn-road-progress relative block"
              value={pct}
              max={100}
              aria-label="Progreso de carga del modelo 3D Crucero Black"
            />
          </div>

          {/* Status & Percentage Row */}
          <div className="mt-3 flex items-center justify-between gap-3 px-1 text-xs">
            <span
              className={`font-medium ${
                loadState.stage === "error" ? "text-red-400" : "text-zinc-300"
              }`}
            >
              {stageLabel}
            </span>
            <div className="flex items-center gap-2 whitespace-nowrap">
              {loadState.stage === "downloading" && loadedKb > 0 && (
                <span className="hidden font-mono text-[11px] text-zinc-500 tabular-nums sm:inline">
                  {loadedKb} / {totalKb} KB
                </span>
              )}
              <span className="font-mono text-sm font-bold text-[#FFB703] tabular-nums">
                {pct}%
              </span>
            </div>
          </div>

          {/* Retry button if network fails */}
          {loadState.stage === "error" && (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#FFB703] px-5 py-2.5 text-sm font-semibold text-black hover:bg-[#ffc633]"
              >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
                <span>Reintentar</span>
              </button>
            </div>
          )}
        </div>

        <p className="mt-6 text-center text-[11px] text-zinc-500">
          31 Butacas Cama Suite · Vista cortada y recorrido 360° interactivo
        </p>
      </div>
    </div>
  );
}
