import * as THREE from 'three';

export interface ArchitecturalTexturePack {
  facadeMap: THREE.Texture;
  facadeRoughness: THREE.Texture;
  facadeEmissive: THREE.Texture;
  plazaMap: THREE.Texture;
  plazaBump: THREE.Texture;
  concreteMap: THREE.Texture;
  concreteBump: THREE.Texture;
  asphaltMap: THREE.Texture;
  asphaltBump: THREE.Texture;
  lawnMap: THREE.Texture;
  waterBump: THREE.Texture;
  duskSkyMap: THREE.Texture;
  dispose: () => void;
}

function makeFallbackTexture(r: number, g: number, b: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  options: {
    repeatX?: number;
    repeatY?: number;
    srgb?: boolean;
    clamp?: boolean;
  } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = options.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = options.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (options.repeatX !== undefined && options.repeatY !== undefined) {
    tex.repeat.set(options.repeatX, options.repeatY);
  }
  if (options.srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function nextRand(state: { seed: number }): number {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
  return state.seed / 4294967296;
}

/**
 * Sàn Terrazzo / đá mài kiến trúc cho nội thất 8 phòng ban.
 */
export function createOfficeFloorTexture(isLight: boolean): THREE.Texture {
  if (typeof document === 'undefined') {
    return makeFallbackTexture(isLight ? 215 : 22, isLight ? 225 : 32, isLight ? 238 : 48);
  }
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);
  if (ctx) {
    const rng = { seed: isLight ? 4109 : 8191 };
    ctx.fillStyle = isLight ? '#DCE5F1' : '#131C2B';
    ctx.fillRect(0, 0, size, size);

    const tile = 128;
    for (let y = 0; y < size; y += tile) {
      for (let x = 0; x < size; x += tile) {
        const shade = Math.round((nextRand(rng) - 0.5) * 12);
        const baseR = (isLight ? 218 : 20) + shade;
        const baseG = (isLight ? 227 : 29) + shade;
        const baseB = (isLight ? 238 : 45) + shade;
        ctx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
        ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      }
    }

    // Hạt đá Terrazzo siêu mịn
    for (let i = 0; i < 2400; i += 1) {
      const fx = nextRand(rng) * size;
      const fy = nextRand(rng) * size;
      const r = 0.6 + nextRand(rng) * 1.4;
      const bright = nextRand(rng) > 0.5;
      ctx.fillStyle = isLight
        ? bright
          ? 'rgba(255,255,255,0.45)'
          : 'rgba(148,163,184,0.32)'
        : bright
          ? 'rgba(148,163,184,0.14)'
          : 'rgba(6,11,22,0.45)';
      ctx.fillRect(fx, fy, r, r);
    }

    ctx.strokeStyle = isLight ? 'rgba(148, 163, 184, 0.35)' : 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= size; i += tile) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }

  return finalizeTexture(canvas, { repeatX: 6, repeatY: 5, srgb: true });
}

function buildFacadeTextures(isLight: boolean): {
  facadeMap: THREE.Texture;
  facadeRoughness: THREE.Texture;
  facadeEmissive: THREE.Texture;
} {
  const size = 512;
  const [cColor, ctxC] = makeCanvas(size, size);
  const [cRough, ctxR] = makeCanvas(size, size);
  const [cEmis, ctxE] = makeCanvas(size, size);
  const rng = { seed: isLight ? 1927 : 7413 };

  if (ctxC && ctxR && ctxE) {
    // Khung nhôm định hình & nền tối
    ctxC.fillStyle = isLight ? '#7B8A9C' : '#1E293B';
    ctxC.fillRect(0, 0, size, size);

    ctxR.fillStyle = '#7C7C7C'; // Khung nhôm nhám trung bình (~0.48)
    ctxR.fillRect(0, 0, size, size);

    ctxE.fillStyle = '#000000';
    ctxE.fillRect(0, 0, size, size);

    const rows = 4;
    const cols = 8;
    const cellW = size / cols;
    const cellH = size / rows;

    for (let row = 0; row < rows; row += 1) {
      const y0 = row * cellH;
      // Dải spandrel bê tông/nhôm giữa các tầng
      const spandrelH = 26;
      ctxC.fillStyle = isLight ? '#536273' : '#131D2D';
      ctxC.fillRect(0, y0, size, spandrelH);
      ctxC.fillStyle = isLight ? '#94A3B8' : '#334155';
      ctxC.fillRect(0, y0, size, 3);
      ctxC.fillRect(0, y0 + spandrelH - 3, size, 3);

      ctxR.fillStyle = '#6A6A6A';
      ctxR.fillRect(0, y0, size, spandrelH);

      for (let col = 0; col < cols; col += 1) {
        const x0 = col * cellW;
        const padX = 4;
        const winX = x0 + padX;
        const winY = y0 + spandrelH + 3;
        const winW = cellW - padX * 2;
        const winH = cellH - spandrelH - 7;

        const litRoll = nextRand(rng);
        const isLit = isLight ? litRoll > 0.65 : litRoll > 0.38;
        const isWarm = nextRand(rng) > 0.42;

        // Kính mặt đứng có độ sâu & phản chiếu bầu trời tự nhiên
        const grad = ctxC.createLinearGradient(winX, winY, winX + winW, winY + winH);
        if (isLight) {
          grad.addColorStop(0, isLit ? '#8FBCE0' : '#4E769E');
          grad.addColorStop(0.55, isLit ? '#6C9CC7' : '#2E4E6E');
          grad.addColorStop(1, '#203854');
        } else {
          if (isLit) {
            grad.addColorStop(0, isWarm ? '#7A6444' : '#3B668A');
            grad.addColorStop(0.5, isWarm ? '#5A4832' : '#264664');
            grad.addColorStop(1, '#122238');
          } else {
            grad.addColorStop(0, '#1D3352');
            grad.addColorStop(0.55, '#11223A');
            grad.addColorStop(1, '#091322');
          }
        }
        ctxC.fillStyle = grad;
        ctxC.fillRect(winX, winY, winW, winH);

        // Vệt phản xạ bầu trời chéo qua ô kính
        ctxC.fillStyle = isLight
          ? 'rgba(255, 255, 255, 0.14)'
          : 'rgba(186, 230, 253, 0.08)';
        ctxC.beginPath();
        ctxC.moveTo(winX, winY);
        ctxC.lineTo(winX + winW * 0.55, winY);
        ctxC.lineTo(winX, winY + winH * 0.65);
        ctxC.closePath();
        ctxC.fill();

        // Đường rèm / nội thất bên trong văn phòng
        if (nextRand(rng) > 0.48) {
          const blindH = winH * (0.18 + nextRand(rng) * 0.25);
          ctxC.fillStyle = 'rgba(10, 18, 30, 0.28)';
          ctxC.fillRect(winX, winY, winW, blindH);
        }

        // Độ nhám bề mặt kính cực mịn (~0.09)
        ctxR.fillStyle = '#171717';
        ctxR.fillRect(winX, winY, winW, winH);

        // Phát sáng nội thất cửa sổ (emissive map)
        if (isLit) {
          const strength = isLight ? 0.16 : 0.45 + nextRand(rng) * 0.45;
          const eGrad = ctxE.createLinearGradient(winX, winY, winX, winY + winH);
          if (isWarm) {
            eGrad.addColorStop(0, `rgba(253, 224, 138, ${(strength * 0.9).toFixed(2)})`);
            eGrad.addColorStop(0.5, `rgba(245, 179, 66, ${(strength * 0.65).toFixed(2)})`);
            eGrad.addColorStop(1, `rgba(120, 82, 32, ${(strength * 0.25).toFixed(2)})`);
          } else {
            eGrad.addColorStop(0, `rgba(186, 230, 253, ${(strength * 0.85).toFixed(2)})`);
            eGrad.addColorStop(0.5, `rgba(96, 165, 250, ${(strength * 0.52).toFixed(2)})`);
            eGrad.addColorStop(1, `rgba(30, 58, 95, ${(strength * 0.2).toFixed(2)})`);
          }
          ctxE.fillStyle = eGrad;
          ctxE.fillRect(winX, winY + 3, winW, winH - 5);

          // Trần đèn LED văn phòng hắt bên trong ô kính
          ctxE.fillStyle = isWarm
            ? `rgba(255, 244, 214, ${Math.min(0.95, strength + 0.15).toFixed(2)})`
            : `rgba(224, 242, 254, ${Math.min(0.95, strength + 0.12).toFixed(2)})`;
          ctxE.fillRect(winX + 4, winY + 4, winW - 8, 5);
        }

        // Khung đố nhôm sáng nhẹ dọc 2 mép
        ctxC.fillStyle = isLight ? 'rgba(255,255,255,0.22)' : 'rgba(148,163,184,0.2)';
        ctxC.fillRect(x0 + 1, y0, 2, cellH);
      }
    }
  }

  return {
    facadeMap: finalizeTexture(cColor, { repeatX: 2, repeatY: 3, srgb: true }),
    facadeRoughness: finalizeTexture(cRough, { repeatX: 2, repeatY: 3 }),
    facadeEmissive: finalizeTexture(cEmis, { repeatX: 2, repeatY: 3, srgb: true }),
  };
}

function buildPlazaTextures(isLight: boolean): {
  plazaMap: THREE.Texture;
  plazaBump: THREE.Texture;
} {
  const size = 512;
  const [cMap, ctxM] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const rng = { seed: isLight ? 5501 : 9901 };

  if (ctxM && ctxB) {
    ctxM.fillStyle = isLight ? '#94A3B8' : '#080F1B';
    ctxM.fillRect(0, 0, size, size);

    ctxB.fillStyle = '#202020';
    ctxB.fillRect(0, 0, size, size);

    const rows = 8;
    const cols = 4;
    const tileW = size / cols;
    const tileH = size / rows;

    for (let r = 0; r < rows; r += 1) {
      const shiftX = r % 2 === 1 ? tileW / 2 : 0;
      for (let c = -1; c <= cols; c += 1) {
        const x = c * tileW + shiftX;
        const y = r * tileH;
        const delta = Math.round((nextRand(rng) - 0.5) * 18);
        const base = isLight ? 214 : 26;
        ctxM.fillStyle = `rgb(${base + delta}, ${base + 7 + delta}, ${base + 16 + delta})`;
        ctxM.fillRect(x + 2, y + 2, tileW - 4, tileH - 4);

        const bumpVal = 195 + Math.round((nextRand(rng) - 0.5) * 32);
        ctxB.fillStyle = `rgb(${bumpVal}, ${bumpVal}, ${bumpVal})`;
        ctxB.fillRect(x + 2, y + 2, tileW - 4, tileH - 4);
      }
    }

    // Hạt khoáng granite tự nhiên
    for (let i = 0; i < 3200; i += 1) {
      const gx = nextRand(rng) * size;
      const gy = nextRand(rng) * size;
      const sz = 0.7 + nextRand(rng) * 1.4;
      const isBright = nextRand(rng) > 0.5;
      ctxM.fillStyle = isLight
        ? isBright
          ? 'rgba(255,255,255,0.28)'
          : 'rgba(100,116,139,0.24)'
        : isBright
          ? 'rgba(148,163,184,0.12)'
          : 'rgba(2,6,23,0.4)';
      ctxM.fillRect(gx, gy, sz, sz);

      ctxB.fillStyle = isBright ? 'rgba(255,255,255,0.16)' : 'rgba(40,40,40,0.16)';
      ctxB.fillRect(gx, gy, sz, sz);
    }
  }

  return {
    plazaMap: finalizeTexture(cMap, { repeatX: 7, repeatY: 6, srgb: true }),
    plazaBump: finalizeTexture(cBump, { repeatX: 7, repeatY: 6 }),
  };
}

function buildConcreteTextures(isLight: boolean): {
  concreteMap: THREE.Texture;
  concreteBump: THREE.Texture;
} {
  const size = 512;
  const [cMap, ctxM] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const rng = { seed: isLight ? 3137 : 6271 };

  if (ctxM && ctxB) {
    ctxM.fillStyle = isLight ? '#E2E8F0' : '#192335';
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#B8B8B8';
    ctxB.fillRect(0, 0, size, size);

    // Tấm bê tông kiến trúc + chấm ty khuôn
    const pw = 256;
    const ph = 128;
    for (let y = 0; y < size; y += ph) {
      for (let x = 0; x < size; x += pw) {
        const d = Math.round((nextRand(rng) - 0.5) * 8);
        const b = isLight ? 226 : 28;
        ctxM.fillStyle = `rgb(${b + d}, ${b + 5 + d}, ${b + 12 + d})`;
        ctxM.fillRect(x + 1, y + 1, pw - 2, ph - 2);

        // Chốt ty khuôn bê tông
        const pts = [
          [x + 18, y + 18],
          [x + pw - 18, y + 18],
          [x + 18, y + ph - 18],
          [x + pw - 18, y + ph - 18],
        ];
        for (const [px, py] of pts) {
          ctxM.fillStyle = isLight ? 'rgba(100,116,139,0.35)' : 'rgba(15,23,42,0.55)';
          ctxM.beginPath();
          ctxM.arc(px, py, 2.8, 0, Math.PI * 2);
          ctxM.fill();

          ctxB.fillStyle = '#404040';
          ctxB.beginPath();
          ctxB.arc(px, py, 3, 0, Math.PI * 2);
          ctxB.fill();
        }
      }
    }

    for (let i = 0; i < 2800; i += 1) {
      const gx = nextRand(rng) * size;
      const gy = nextRand(rng) * size;
      ctxM.fillStyle = isLight ? 'rgba(148,163,184,0.12)' : 'rgba(255,255,255,0.04)';
      ctxM.fillRect(gx, gy, 1.5, 1.5);
      ctxB.fillStyle = nextRand(rng) > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
      ctxB.fillRect(gx, gy, 1.5, 1.5);
    }

    ctxM.strokeStyle = isLight ? 'rgba(148,163,184,0.35)' : 'rgba(7,12,24,0.65)';
    ctxB.strokeStyle = '#383838';
    ctxM.lineWidth = 2;
    ctxB.lineWidth = 2;
    for (let y = 0; y <= size; y += ph) {
      ctxM.beginPath();
      ctxM.moveTo(0, y);
      ctxM.lineTo(size, y);
      ctxM.stroke();
      ctxB.beginPath();
      ctxB.moveTo(0, y);
      ctxB.lineTo(size, y);
      ctxB.stroke();
    }
    for (let x = 0; x <= size; x += pw) {
      ctxM.beginPath();
      ctxM.moveTo(x, 0);
      ctxM.lineTo(x, size);
      ctxM.stroke();
      ctxB.beginPath();
      ctxB.moveTo(x, 0);
      ctxB.lineTo(x, size);
      ctxB.stroke();
    }
  }

  return {
    concreteMap: finalizeTexture(cMap, { repeatX: 4, repeatY: 2, srgb: true }),
    concreteBump: finalizeTexture(cBump, { repeatX: 4, repeatY: 2 }),
  };
}

function buildAsphaltTextures(isLight: boolean): {
  asphaltMap: THREE.Texture;
  asphaltBump: THREE.Texture;
} {
  const size = 512;
  const [cMap, ctxM] = makeCanvas(size, size);
  const [cBump, ctxB] = makeCanvas(size, size);
  const rng = { seed: isLight ? 2468 : 4820 };

  if (ctxM && ctxB) {
    ctxM.fillStyle = isLight ? '#475569' : '#0F1828';
    ctxM.fillRect(0, 0, size, size);
    ctxB.fillStyle = '#808080';
    ctxB.fillRect(0, 0, size, size);

    for (let i = 0; i < 6500; i += 1) {
      const ax = nextRand(rng) * size;
      const ay = nextRand(rng) * size;
      const s = 0.8 + nextRand(rng) * 1.6;
      const hi = nextRand(rng) > 0.45;
      ctxM.fillStyle = isLight
        ? hi
          ? 'rgba(203, 213, 225, 0.16)'
          : 'rgba(15, 23, 42, 0.22)'
        : hi
          ? 'rgba(100, 116, 139, 0.14)'
          : 'rgba(2, 6, 16, 0.35)';
      ctxM.fillRect(ax, ay, s, s);
      ctxB.fillStyle = hi ? 'rgba(220,220,220,0.22)' : 'rgba(50,50,50,0.25)';
      ctxB.fillRect(ax, ay, s, s);
    }
  }

  return {
    asphaltMap: finalizeTexture(cMap, { repeatX: 16, repeatY: 1, srgb: true }),
    asphaltBump: finalizeTexture(cBump, { repeatX: 16, repeatY: 1 }),
  };
}

function buildLawnTexture(isLight: boolean): THREE.Texture {
  const size = 512;
  const [cLawn, ctx] = makeCanvas(size, size);
  const rng = { seed: isLight ? 1123 : 5589 };

  if (ctx) {
    ctx.fillStyle = isLight ? '#558B4E' : '#0B241E';
    ctx.fillRect(0, 0, size, size);

    // Dải cỏ cắt sân vườn tự nhiên
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle =
        i % 2 === 0
          ? isLight
            ? 'rgba(255,255,255,0.04)'
            : 'rgba(34, 197, 94, 0.035)'
          : 'rgba(0,0,0,0.05)';
      ctx.fillRect(i * 64, 0, 64, size);
    }

    for (let i = 0; i < 5500; i += 1) {
      const gx = nextRand(rng) * size;
      const gy = nextRand(rng) * size;
      const hi = nextRand(rng) > 0.5;
      ctx.fillStyle = isLight
        ? hi
          ? 'rgba(134, 239, 172, 0.16)'
          : 'rgba(20, 83, 45, 0.16)'
        : hi
          ? 'rgba(52, 211, 153, 0.08)'
          : 'rgba(2, 18, 14, 0.35)';
      ctx.fillRect(gx, gy, 1.5, 3);
    }
  }

  return finalizeTexture(cLawn, { repeatX: 22, repeatY: 22, srgb: true });
}

function buildWaterBumpTexture(): THREE.Texture {
  const size = 256;
  const [cWater, ctx] = makeCanvas(size, size);
  const rng = { seed: 3091 };

  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 70; i += 1) {
      const wx = nextRand(rng) * size;
      const wy = nextRand(rng) * size;
      const rx = 14 + nextRand(rng) * 34;
      const ry = 4 + nextRand(rng) * 10;
      const bright = nextRand(rng) > 0.5;
      ctx.strokeStyle = bright ? 'rgba(235,235,235,0.22)' : 'rgba(35,35,35,0.22)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(wx, wy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  return finalizeTexture(cWater, { repeatX: 3, repeatY: 2 });
}

export function createDuskSkyTexture(): THREE.Texture {
  if (typeof document === 'undefined') {
    return makeFallbackTexture(16, 28, 52);
  }
  const [cSky, ctx] = makeCanvas(512, 256);
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#040914');
    grad.addColorStop(0.32, '#0B1730');
    grad.addColorStop(0.5, '#193258');
    grad.addColorStop(0.58, '#2C3759');
    grad.addColorStop(0.64, '#3D2E46');
    grad.addColorStop(0.75, '#111C2E');
    grad.addColorStop(1.0, '#050A14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
  }
  return finalizeTexture(cSky, { srgb: true, clamp: true });
}

export function createArchitecturalTexturePack(
  isLight: boolean,
): ArchitecturalTexturePack {
  if (typeof document === 'undefined') {
    const facadeMap = makeFallbackTexture(40, 70, 110);
    const facadeRoughness = makeFallbackTexture(45, 45, 45);
    const facadeEmissive = makeFallbackTexture(20, 30, 45);
    const plazaMap = makeFallbackTexture(isLight ? 210 : 28, isLight ? 218 : 36, isLight ? 228 : 48);
    const plazaBump = makeFallbackTexture(180, 180, 180);
    const concreteMap = makeFallbackTexture(isLight ? 224 : 30, isLight ? 230 : 38, isLight ? 238 : 52);
    const concreteBump = makeFallbackTexture(180, 180, 180);
    const asphaltMap = makeFallbackTexture(35, 45, 60);
    const asphaltBump = makeFallbackTexture(128, 128, 128);
    const lawnMap = makeFallbackTexture(40, 95, 55);
    const waterBump = makeFallbackTexture(128, 128, 128);
    const duskSkyMap = makeFallbackTexture(16, 28, 52);
    return {
      facadeMap,
      facadeRoughness,
      facadeEmissive,
      plazaMap,
      plazaBump,
      concreteMap,
      concreteBump,
      asphaltMap,
      asphaltBump,
      lawnMap,
      waterBump,
      duskSkyMap,
      dispose: () => {
        facadeMap.dispose();
        facadeRoughness.dispose();
        facadeEmissive.dispose();
        plazaMap.dispose();
        plazaBump.dispose();
        concreteMap.dispose();
        concreteBump.dispose();
        asphaltMap.dispose();
        asphaltBump.dispose();
        lawnMap.dispose();
        waterBump.dispose();
        duskSkyMap.dispose();
      },
    };
  }

  const { facadeMap, facadeRoughness, facadeEmissive } = buildFacadeTextures(isLight);
  const { plazaMap, plazaBump } = buildPlazaTextures(isLight);
  const { concreteMap, concreteBump } = buildConcreteTextures(isLight);
  const { asphaltMap, asphaltBump } = buildAsphaltTextures(isLight);
  const lawnMap = buildLawnTexture(isLight);
  const waterBump = buildWaterBumpTexture();
  const duskSkyMap = createDuskSkyTexture();

  return {
    facadeMap,
    facadeRoughness,
    facadeEmissive,
    plazaMap,
    plazaBump,
    concreteMap,
    concreteBump,
    asphaltMap,
    asphaltBump,
    lawnMap,
    waterBump,
    duskSkyMap,
    dispose: () => {
      facadeMap.dispose();
      facadeRoughness.dispose();
      facadeEmissive.dispose();
      plazaMap.dispose();
      plazaBump.dispose();
      concreteMap.dispose();
      concreteBump.dispose();
      asphaltMap.dispose();
      asphaltBump.dispose();
      lawnMap.dispose();
      waterBump.dispose();
      duskSkyMap.dispose();
    },
  };
}
