import * as THREE from 'three';
import type { CharacterAppearance } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, anisotropy = 4): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createOfficeTileTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#d4d0ec';
  ctx.fillRect(0, 0, 256, 256);

  const size = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const alt = (x + y) % 2 === 0;
      ctx.fillStyle = alt ? '#e8e5fa' : '#d6d2ee';
      ctx.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
      ctx.fillStyle = alt ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.18)';
      ctx.fillRect(x * size + 3, y * size + 3, size - 6, 4);
    }
  }
  ctx.strokeStyle = '#bcb5df';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * size, 0);
    ctx.lineTo(i * size, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * size);
    ctx.lineTo(256, i * size);
    ctx.stroke();
  }
  return finalizeTexture(c, 5, 4, anisotropy);
}

export function createWoodFloorTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#d8a675';
  ctx.fillRect(0, 0, 256, 256);
  const plankH = 32;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#dfb080' : '#cfa06e';
    ctx.fillRect(0, i * plankH, 256, plankH - 1);
    ctx.fillStyle = 'rgba(120,70,30,0.16)';
    ctx.fillRect(0, i * plankH + plankH - 2, 256, 2);
    const seamX = (i * 97) % 256;
    ctx.fillRect(seamX, i * plankH, 2, plankH);
  }
  return finalizeTexture(c, 2, 2, anisotropy);
}

export function createRestroomTileTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#e0f2fe' : '#bae6fd';
      ctx.fillRect(x * 32, y * 32, 32, 32);
    }
  }
  ctx.strokeStyle = '#93c5fd';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 32, 0);
    ctx.lineTo(i * 32, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * 32);
    ctx.lineTo(128, i * 32);
    ctx.stroke();
  }
  return finalizeTexture(c, 2, 2, anisotropy);
}

export function createCityRoadTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#5c6b82';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#687890';
  for (let i = 0; i < 40; i++) {
    ctx.fillRect((i * 53) % 256, (i * 71) % 256, 4, 4);
  }
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 124, 96, 8);
  ctx.fillRect(148, 124, 96, 8);
  return finalizeTexture(c, 6, 1, anisotropy);
}

export function createBrandSignTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 192);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, 496, 176);

  // Geometric emblem badge
  ctx.fillStyle = '#6d28d9';
  ctx.beginPath();
  ctx.arc(82, 96, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(82, 62);
  ctx.lineTo(106, 98);
  ctx.lineTo(92, 98);
  ctx.lineTo(92, 122);
  ctx.lineTo(72, 122);
  ctx.lineTo(72, 98);
  ctx.lineTo(58, 98);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 42px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Universal', 148, 68);
  ctx.fillStyle = '#2563eb';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText('Business Empire', 148, 114);
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Build  •  Manage  •  Grow', 148, 152);
  return finalizeTexture(c, 1, 1, anisotropy);
}

export function createPosterTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  fgHex = '#ffffff',
  anisotropy = 4
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 232, 232);

  ctx.fillStyle = fgHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText(title, 128, 98);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(subtitle, 128, 156);
  return finalizeTexture(c, 1, 1, anisotropy);
}

export function createClockTexture(anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = '#1e3a8a';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = 43;
    ctx.beginPath();
    ctx.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, i % 3 === 0 ? 4 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64, 34);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(88, 72);
  ctx.stroke();
  return finalizeTexture(c, 1, 1, anisotropy);
}

export function createMonitorScreenTexture(variant: 'code' | 'charts' | 'pie' | 'doc', anisotropy = 4): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 80);
  if (variant === 'code') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 128, 80);
    const cols = ['#38bdf8', '#a78bfa', '#4ade80', '#facc15', '#fb7185'];
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = cols[i % cols.length];
      ctx.fillRect(10 + (i % 3) * 8, 10 + i * 8, 30 + ((i * 23) % 60), 4);
    }
  } else if (variant === 'charts') {
    ctx.fillStyle = '#eff6ff';
    ctx.fillRect(0, 0, 128, 80);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(0, 0, 128, 14);
    const heights = [22, 38, 30, 48, 42, 54];
    heights.forEach((h, i) => {
      ctx.fillStyle = i % 2 === 0 ? '#3b82f6' : '#22c55e';
      ctx.fillRect(14 + i * 17, 72 - h, 11, h);
    });
  } else if (variant === 'pie') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 128, 80);
    ctx.fillStyle = '#7c3aed';
    ctx.fillRect(0, 0, 128, 14);
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.moveTo(46, 46);
    ctx.arc(46, 46, 24, 0, Math.PI * 1.1);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(46, 46);
    ctx.arc(46, 46, 24, Math.PI * 1.1, Math.PI * 1.7);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(46, 46);
    ctx.arc(46, 46, 24, Math.PI * 1.7, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(82, 28, 34, 6);
    ctx.fillRect(82, 42, 28, 6);
    ctx.fillRect(82, 56, 36, 6);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 80);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(0, 0, 128, 16);
    ctx.fillStyle = '#bfdbfe';
    ctx.fillRect(12, 24, 104, 16);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(12, 46, 64, 6);
    ctx.fillRect(12, 58, 92, 6);
  }
  return finalizeTexture(c, 1, 1, anisotropy);
}

export function createFaceTexture(app: CharacterAppearance): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = app.skinColor;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle rosy cheeks
  ctx.fillStyle = 'rgba(244, 114, 182, 0.25)';
  ctx.beginPath();
  ctx.arc(28, 80, 11, 0, Math.PI * 2);
  ctx.arc(100, 80, 11, 0, Math.PI * 2);
  ctx.fill();

  // Eyebrows
  ctx.fillStyle = app.hairColor;
  ctx.fillRect(28, 42, 22, 7);
  ctx.fillRect(78, 42, 22, 7);

  // Crisp square cute eyes
  ctx.fillStyle = '#111827';
  ctx.fillRect(32, 56, 15, 19);
  ctx.fillRect(81, 56, 15, 19);
  // Eye sparkles
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(34, 58, 5, 5);
  ctx.fillRect(83, 58, 5, 5);

  if (app.glasses) {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 5;
    ctx.strokeRect(24, 50, 32, 30);
    ctx.strokeRect(72, 50, 32, 30);
    ctx.beginPath();
    ctx.moveTo(56, 63);
    ctx.lineTo(72, 63);
    ctx.stroke();
  }

  if (app.beard) {
    ctx.fillStyle = app.hairColor;
    ctx.fillRect(22, 92, 84, 34);
    ctx.fillRect(42, 84, 44, 12);
    // Warm smile
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(54, 96, 20, 6);
  } else {
    // Expressive smile
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(64, 86, 12, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  return finalizeTexture(c, 1, 1, 2);
}

export function createBuildingFacadeTexture(baseHex: string, windowHex: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = windowHex;
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 4; col++) {
      ctx.fillRect(12 + col * 28, 12 + row * 24, 18, 14);
    }
  }
  return finalizeTexture(c, 1, 1, 2);
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(30, 58, 138, 0.36)');
  g.addColorStop(0.6, 'rgba(30, 58, 138, 0.14)');
  g.addColorStop(1, 'rgba(30, 58, 138, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
