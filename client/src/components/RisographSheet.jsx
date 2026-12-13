import { useEffect, useRef } from 'react';

function mulberry32(seed) {
  let state = seed;
  return function nextRandom() {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildPaperGrain(ctx, isDark) {
  const size = 192;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  const rng = mulberry32(4207);
  const img = tctx.createImageData(size, size);
  const data = img.data;

  for (let i = 0; i < data.length; i += 4) {
    const n = rng();
    if (isDark) {
      data[i] = 244;
      data[i + 1] = 245;
      data[i + 2] = 247;
      data[i + 3] = n > 0.54 ? Math.floor((n - 0.54) * 24) : 0;
    } else {
      data[i] = 41;
      data[i + 1] = 45;
      data[i + 2] = 53;
      data[i + 3] = n > 0.52 ? Math.floor((n - 0.52) * 28) : 0;
    }
  }
  tctx.putImageData(img, 0, 0);

  // Subtle cotton-linen fibers + delicate Coral pulp specks distributed evenly across the sheet
  for (let f = 0; f < 52; f++) {
    const x = rng() * size;
    const y = rng() * size;
    const angle = rng() * Math.PI;
    const length = 3 + rng() * 8;
    const isCoralSpeck = f % 9 === 0;
    tctx.beginPath();
    tctx.moveTo(x, y);
    tctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    if (isCoralSpeck) {
      tctx.strokeStyle = isDark ? 'rgba(255, 193, 184, 0.045)' : 'rgba(200, 69, 57, 0.055)';
    } else {
      tctx.strokeStyle = isDark ? 'rgba(244, 245, 247, 0.036)' : 'rgba(41, 45, 53, 0.042)';
    }
    tctx.lineWidth = 0.75;
    tctx.stroke();
  }

  return ctx.createPattern(tile, 'repeat');
}

function drawSmoothStroke(ctx, pts) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let s = 1; s < pts.length - 1; s++) {
    const mx = (pts[s].x + pts[s + 1].x) * 0.5;
    const my = (pts[s].y + pts[s + 1].y) * 0.5;
    ctx.quadraticCurveTo(pts[s].x, pts[s].y, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function drawHandLine(ctx, x1, y1, x2, y2, rng, wobble = 0.85) {
  const steps = 20;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push({
      x: x1 + (x2 - x1) * t + (rng() - 0.5) * wobble,
      y: y1 + (y2 - y1) * t + (rng() - 0.5) * wobble,
    });
  }
  drawSmoothStroke(ctx, pts);
}

function drawOvalSeal(ctx, cx, cy, rx, ry, rng, strokePrimary, strokeSecondary) {
  for (let ring = 0; ring < 2; ring++) {
    const pts = [];
    const steps = 44;
    for (let a = 0; a <= steps; a++) {
      const ang = (a / steps) * Math.PI * 2;
      const rrx = rx + ring * 5.5 + (rng() - 0.5) * 1.8;
      const rry = ry + ring * 3.8 + (rng() - 0.5) * 1.5;
      pts.push({
        x: cx + Math.cos(ang - 0.14) * rrx,
        y: cy + Math.sin(ang - 0.14) * rry,
      });
    }
    ctx.strokeStyle = ring === 0 ? strokePrimary : strokeSecondary;
    ctx.lineWidth = ring === 0 ? 1.1 : 0.85;
    drawSmoothStroke(ctx, pts);
  }
}

/**
 * Full-page tactile pressed-cotton paper & Coral dry-brush lithograph sheet.
 * Counterbalances left-margin studio registration marks, Coral counter-strokes,
 * and hand-inked seal marks with the sweeping right-side brush composition.
 */
export default function RisographSheet({ isDark = false }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const themeRef = useRef(isDark);

  useEffect(() => {
    themeRef.current = isDark;
    window.dispatchEvent(new Event('ff-risograph-redraw'));
  }, [isDark]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let cachedGrain = null;
    let cachedGrainDark = null;

    const startTs = performance.now();
    let prevTs = startTs;
    let sweepProgress = reducedMotion ? 1 : 0.12;
    const parallax = { x: 0, y: 0, tx: 0, ty: 0 };

    const updateCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(0, Math.floor(rect.width));
      height = Math.max(0, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };

    const draw = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTs) * 0.001));
      prevTs = now;

      let needsMoreFrames = false;

      if (width > 0 && height > 0) {
        if (!reducedMotion && sweepProgress < 0.999) {
          sweepProgress += (1 - sweepProgress) * (1 - Math.exp(-dt * 4.2));
          if (sweepProgress > 0.998) sweepProgress = 1;
          else needsMoreFrames = true;
        }

        const pEase = 1 - Math.exp(-dt * 4.8);
        const dxDiff = Math.abs(parallax.tx - parallax.x);
        const dyDiff = Math.abs(parallax.ty - parallax.y);
        if (!reducedMotion && (dxDiff > 0.05 || dyDiff > 0.05)) {
          parallax.x += (parallax.tx - parallax.x) * pEase;
          parallax.y += (parallax.ty - parallax.y) * pEase;
          needsMoreFrames = true;
        }

        const dark = themeRef.current;
        if (!cachedGrain || cachedGrainDark !== dark) {
          cachedGrainDark = dark;
          cachedGrain = buildPaperGrain(ctx, dark);
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);

        // 1. Two-corner warm paper washes so both left and right sides feel printed
        const leftWash = ctx.createRadialGradient(
          width * 0.06,
          height * 0.78,
          0,
          width * 0.06,
          height * 0.78,
          Math.max(width, height) * 0.56
        );
        leftWash.addColorStop(
          0,
          dark ? 'rgba(255, 120, 107, 0.085)' : 'rgba(255, 193, 184, 0.22)'
        );
        leftWash.addColorStop(
          0.55,
          dark ? 'rgba(255, 193, 184, 0.025)' : 'rgba(255, 193, 184, 0.07)'
        );
        leftWash.addColorStop(1, 'rgba(255, 120, 107, 0)');
        ctx.fillStyle = leftWash;
        ctx.fillRect(0, 0, width, height);

        const rightWash = ctx.createRadialGradient(
          width * 0.92,
          height * 0.24,
          0,
          width * 0.92,
          height * 0.24,
          Math.max(width, height) * 0.52
        );
        rightWash.addColorStop(
          0,
          dark ? 'rgba(255, 120, 107, 0.08)' : 'rgba(255, 193, 184, 0.2)'
        );
        rightWash.addColorStop(1, 'rgba(255, 120, 107, 0)');
        ctx.fillStyle = rightWash;
        ctx.fillRect(0, 0, width, height);

        const rng = mulberry32(31415);
        const isNarrow = width < 640;
        const maxSeg = Math.max(2, Math.round(36 * sweepProgress));

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // 2. Left-side sweeping Coral dry-brush counter-ribbon (framing lower/left paper edge)
        const leftBristles = isNarrow ? 10 : 16;
        const leftSpanFrac = isNarrow ? 0.36 : 0.34;
        for (let b = 0; b < leftBristles; b++) {
          const offset = (b - leftBristles * 0.5) * (isNarrow ? 2.2 : 3.2);
          const pts = [];
          for (let s = 0; s <= maxSeg; s++) {
            const t = s / 36;
            const px =
              -width * 0.04 +
              t * (width * leftSpanFrac) +
              offset * 0.5 +
              parallax.x * 0.32;
            const py =
              height * 0.94 -
              Math.pow(t, 0.92) * height * 0.72 +
              offset +
              (rng() - 0.5) * 2.0 +
              parallax.y * 0.32;
            pts.push({ x: px, y: py });
          }
          for (let skip = maxSeg + 1; skip <= 36; skip++) rng();

          const radialWeight = 1 - Math.abs(offset) / (isNarrow ? 24 : 38);
          const alpha = (0.032 + rng() * 0.068) * Math.max(0.18, radialWeight);
          ctx.strokeStyle = dark
            ? `rgba(255, 120, 107, ${(alpha * 1.35).toFixed(3)})`
            : `rgba(255, 120, 107, ${(alpha * 1.45).toFixed(3)})`;
          ctx.lineWidth = (isNarrow ? 1.1 : 1.4) + rng() * 2.1;
          drawSmoothStroke(ctx, pts);
        }

        // 3. Hand-inked left-edge studio folio margin & registration ticks
        const marginX = isNarrow ? 14 : Math.max(26, Math.round(width * 0.026));
        const marginInk = dark ? 'rgba(182, 188, 200, 0.14)' : 'rgba(41, 45, 53, 0.12)';
        const marginCoral = dark ? 'rgba(255, 120, 107, 0.28)' : 'rgba(200, 69, 57, 0.24)';

        ctx.lineWidth = 0.9;
        ctx.strokeStyle = marginCoral;
        drawHandLine(ctx, marginX, 78, marginX, height - 42, rng, 0.7);
        ctx.lineWidth = 0.65;
        ctx.strokeStyle = marginInk;
        drawHandLine(ctx, marginX + 5, 104, marginX + 5, height - 68, rng, 0.65);

        // Delicate left margin calibration tick marks + corner crosshair
        drawHandLine(ctx, marginX - 6, 92, marginX + 10, 92, rng, 0.35);
        for (let ty = 132; ty < height - 80; ty += 44) {
          const tickLen = (ty / 44) % 3 === 0 ? 9 : 4.5;
          ctx.strokeStyle = tickLen > 6 ? marginCoral : marginInk;
          ctx.lineWidth = 0.8;
          drawHandLine(ctx, marginX - tickLen, ty, marginX, ty, rng, 0.3);
        }

        // 4. Right-side sweeping Coral dry-brush stroke
        const startXFrac = isNarrow ? 0.56 : 0.66;
        const rightBristles = 18;
        for (let b = 0; b < rightBristles; b++) {
          const offset = (b - rightBristles * 0.5) * (isNarrow ? 2.2 : 3.4);
          const pts = [];
          for (let s = 0; s <= maxSeg; s++) {
            const t = s / 36;
            const px =
              width * startXFrac +
              t * (width * (1 - startXFrac + 0.04)) +
              offset * 0.45 +
              parallax.x * 0.42;
            const py =
              height * 0.9 -
              Math.pow(t, 0.86) * height * 0.82 +
              offset +
              (rng() - 0.5) * 2.1 +
              parallax.y * 0.42;
            pts.push({ x: px, y: py });
          }
          for (let skip = maxSeg + 1; skip <= 36; skip++) rng();

          const radialWeight = 1 - Math.abs(offset) / (isNarrow ? 28 : 42);
          const alpha = (0.04 + rng() * 0.08) * Math.max(0.15, radialWeight);
          ctx.strokeStyle = dark
            ? `rgba(255, 120, 107, ${(alpha * 1.4).toFixed(3)})`
            : `rgba(255, 120, 107, ${(alpha * 1.5).toFixed(3)})`;
          ctx.lineWidth = (isNarrow ? 1.2 : 1.6) + rng() * 2.2;
          drawSmoothStroke(ctx, pts);
        }

        // 5. Balanced hand-sketched studio seals: lower-left counter-seal & upper-right main seal
        const sealPrimary = dark ? 'rgba(255, 193, 184, 0.22)' : 'rgba(41, 45, 53, 0.16)';
        const sealSecondary = dark ? 'rgba(255, 193, 184, 0.12)' : 'rgba(41, 45, 53, 0.095)';

        drawOvalSeal(
          ctx,
          (isNarrow ? width * 0.14 : Math.max(92, width * 0.095)) + parallax.x * 0.2,
          (isNarrow ? height * 0.88 : height * 0.82) + parallax.y * 0.2,
          isNarrow ? 30 : 48,
          isNarrow ? 18 : 28,
          rng,
          dark ? 'rgba(255, 120, 107, 0.24)' : 'rgba(200, 69, 57, 0.2)',
          sealSecondary
        );

        drawOvalSeal(
          ctx,
          (isNarrow ? width * 0.84 : width * 0.88) + parallax.x * 0.25,
          (isNarrow ? height * 0.2 : height * 0.28) + parallax.y * 0.25,
          isNarrow ? 36 : 62,
          isNarrow ? 20 : 34,
          rng,
          sealPrimary,
          sealSecondary
        );

        // 6. Full-sheet crisp pressed-cotton grain overlay
        if (cachedGrain) {
          ctx.fillStyle = cachedGrain;
          ctx.fillRect(0, 0, width, height);
        }
      }

      if (needsMoreFrames) {
        rafId = window.requestAnimationFrame(draw);
      } else {
        rafId = 0;
      }
    };

    const scheduleFrame = () => {
      if (!rafId) {
        prevTs = performance.now();
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const handlePointerMove = (e) => {
      if (reducedMotion || width === 0 || height === 0) return;
      const rect = container.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / width - 0.5;
      const ny = (e.clientY - rect.top) / height - 0.5;
      parallax.tx = Math.max(-8, Math.min(8, nx * 12));
      parallax.ty = Math.max(-6, Math.min(6, ny * 9));
      scheduleFrame();
    };

    const handlePointerLeave = () => {
      if (reducedMotion) return;
      parallax.tx = 0;
      parallax.ty = 0;
      scheduleFrame();
    };

    const handleRedraw = () => scheduleFrame();

    updateCanvasSize();
    scheduleFrame();

    let resizeObserver = null;
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => {
        updateCanvasSize();
        scheduleFrame();
      });
      resizeObserver.observe(container);
    }

    window.addEventListener('resize', handleRedraw, { passive: true });
    window.addEventListener('ff-risograph-redraw', handleRedraw);
    if (!reducedMotion) {
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
      window.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', handleRedraw);
      window.removeEventListener('ff-risograph-redraw', handleRedraw);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="w-full h-full relative overflow-hidden pointer-events-none select-none"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}
