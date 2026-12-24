export type LoadStage = "downloading" | "decoding" | "preparing" | "ready" | "error";

export interface LoadState {
  progress: number; // 0..100
  loadedBytes: number;
  totalBytes: number;
  stage: LoadStage;
  errorMessage: string | null;
}

const ESTIMATED_GLB_BYTES = 751308; // Optimized Meshopt + WebP GLB size

type Listener = (state: LoadState) => void;

const listeners = new Set<Listener>();
let state: LoadState = {
  progress: 0,
  loadedBytes: 0,
  totalBytes: ESTIMATED_GLB_BYTES,
  stage: "downloading",
  errorMessage: null,
};

let bufferPromise: Promise<ArrayBuffer> | null = null;

function notify() {
  const snapshot = { ...state };
  listeners.forEach((fn) => fn(snapshot));
}

export function getLoadState(): LoadState {
  return { ...state };
}

export function subscribeLoadState(fn: Listener): () => void {
  listeners.add(fn);
  fn({ ...state });
  return () => listeners.delete(fn);
}

export function updateLoadStage(stage: LoadStage, minProgress: number) {
  state = {
    ...state,
    stage,
    progress: Math.max(state.progress, Math.min(100, minProgress)),
  };
  notify();
}

export function fetchBusModelBuffer(url: string): Promise<ArrayBuffer> {
  if (bufferPromise) return bufferPromise;

  bufferPromise = new Promise<ArrayBuffer>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", url, true);
    xhr.responseType = "arraybuffer";

    xhr.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const ratio = Math.min(1, event.loaded / event.total);
        // Download covers 0% -> 84% smoothly
        const nextProgress = Math.max(state.progress, Math.round(ratio * 84));
        state = {
          ...state,
          loadedBytes: event.loaded,
          totalBytes: event.total,
          stage: "downloading",
          progress: nextProgress,
        };
      } else {
        // Fallback when GitHub Pages compresses response without Content-Length
        const ratio = 1 - Math.exp(-event.loaded / (ESTIMATED_GLB_BYTES * 0.55));
        const nextProgress = Math.max(state.progress, Math.min(82, Math.round(ratio * 84)));
        state = {
          ...state,
          loadedBytes: event.loaded,
          totalBytes: Math.max(event.loaded, ESTIMATED_GLB_BYTES),
          stage: "downloading",
          progress: nextProgress,
        };
      }
      notify();
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300 && xhr.response) {
        const buf = xhr.response as ArrayBuffer;
        state = {
          ...state,
          loadedBytes: buf.byteLength,
          totalBytes: buf.byteLength,
          stage: "decoding",
          progress: Math.max(state.progress, 86),
        };
        notify();
        resolve(buf);
      } else {
        const msg = `No se pudo cargar el modelo 3D (HTTP ${xhr.status}).`;
        state = { ...state, stage: "error", errorMessage: msg };
        notify();
        bufferPromise = null;
        reject(new Error(msg));
      }
    };

    xhr.onerror = () => {
      const msg = "Error de red al descargar el modelo 3D. Verificá tu conexión.";
      state = { ...state, stage: "error", errorMessage: msg };
      notify();
      bufferPromise = null;
      reject(new Error(msg));
    };

    xhr.send();
  });

  return bufferPromise;
}
