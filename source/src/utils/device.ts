export interface PerformanceProfile {
  isMobile: boolean;
  isLowEnd: boolean;
  maxDpr: number;
  shadowMapSize: number;
  enableShadows: boolean;
  enableContactShadows: boolean;
  contactShadowRes: number;
  roadTextureSize: number;
  shoulderTextureSize: number;
  grassTextureSize: number;
  anisotropy: number;
  treeCount: number;
  bushCount: number;
  starCount: number;
  canopySegs: [number, number];
}

let cachedProfile: PerformanceProfile | null = null;

export function getPerformanceProfile(): PerformanceProfile {
  if (cachedProfile) return cachedProfile;

  if (typeof window === "undefined") {
    return {
      isMobile: false,
      isLowEnd: false,
      maxDpr: 2,
      shadowMapSize: 2048,
      enableShadows: true,
      enableContactShadows: true,
      contactShadowRes: 512,
      roadTextureSize: 1024,
      shoulderTextureSize: 1024,
      grassTextureSize: 512,
      anisotropy: 8,
      treeCount: 320,
      bushCount: 240,
      starCount: 2200,
      canopySegs: [14, 10],
    };
  }

  const ua = navigator.userAgent || "";
  const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;
  const isSmallScreen = Math.min(window.innerWidth, window.innerHeight) < 768;
  const isMobileUA = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua);
  const isMobile = isMobileUA || (isCoarsePointer && isSmallScreen);

  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const isLowEnd =
    isMobile &&
    (cores <= 4 || (typeof memory === "number" && memory <= 4));

  if (isLowEnd) {
    cachedProfile = {
      isMobile: true,
      isLowEnd: true,
      maxDpr: 1.25,
      shadowMapSize: 1024,
      enableShadows: true,
      enableContactShadows: false,
      contactShadowRes: 256,
      roadTextureSize: 512,
      shoulderTextureSize: 512,
      grassTextureSize: 256,
      anisotropy: 2,
      treeCount: 110,
      bushCount: 80,
      starCount: 700,
      canopySegs: [8, 6],
    };
  } else if (isMobile) {
    cachedProfile = {
      isMobile: true,
      isLowEnd: false,
      maxDpr: Math.min(window.devicePixelRatio || 1.5, 1.65),
      shadowMapSize: 1024,
      enableShadows: true,
      enableContactShadows: true,
      contactShadowRes: 256,
      roadTextureSize: 512,
      shoulderTextureSize: 512,
      grassTextureSize: 512,
      anisotropy: 4,
      treeCount: 165,
      bushCount: 120,
      starCount: 1100,
      canopySegs: [10, 7],
    };
  } else {
    cachedProfile = {
      isMobile: false,
      isLowEnd: false,
      maxDpr: Math.min(window.devicePixelRatio || 1.5, 2),
      shadowMapSize: 2048,
      enableShadows: true,
      enableContactShadows: true,
      contactShadowRes: 512,
      roadTextureSize: 1024,
      shoulderTextureSize: 1024,
      grassTextureSize: 512,
      anisotropy: 8,
      treeCount: 300,
      bushCount: 220,
      starCount: 2000,
      canopySegs: [12, 9],
    };
  }

  return cachedProfile;
}
