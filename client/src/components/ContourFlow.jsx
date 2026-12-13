import { useEffect, useRef } from 'react';

const LINE_COUNT = 22;
const SAMPLE_STEPS = 96;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function rgba(r, g, b, a) {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a.toFixed(3)})`;
}

/**
 * Computes C-infinity continuous elevation at normalized coordinates (nx, lineNorm).
 * Replaces step sign reversals with a smooth rational curve so lines part without kinks.
 */
function sampleRibbonY(nx, lineNorm, time, pointer) {
  const base = 0.08 + lineNorm * 0.92;
  const sweep = (nx - 0.5) * 0.2;
  const wavePrimary = Math.sin(nx * 3.8 + lineNorm * 4.6 + time * 0.28) * 0.052;
  const waveSecondary = Math.cos(nx * 6.4 - lineNorm * 3.1 + time * 0.19) * 0.022;
  const waveTail = Math.sin(nx * 2.1 - lineNorm * 2.4 - time * 0.14) * 0.016;

  let deflection = 0;
  if (pointer.strength > 0.001) {
    const dx = nx - pointer.nx;
    const dy = base + sweep - pointer.ny;
    const distSq = dx * dx + dy * dy;
    const falloff = Math.exp(-distSq * 6.2) * pointer.strength;
    // Continuous smooth sign transitions smoothly through dy === 0 with zero snap
    const smoothDir = dy / Math.sqrt(dy * dy + 0.024);
    deflection = smoothDir * falloff * 0.056;
  }

  return base + sweep + wavePrimary + waveSecondary + waveTail + deflection;
}

/**
 * Interactive Cloud x Graphite x Coral architectural contour field.
 * Uses midpoint quadratic Bezier smoothing, frame-rate-independent damping,
 * and smooth Light/Dark color interpolation.
 */
export default function ContourFlow({ isDark = false }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const themeRef = useRef(isDark);

  useEffect(() => {
    themeRef.current = isDark;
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
    const startTs = performance.now();
    let prevTs = startTs;
    let themeMix = themeRef.current ? 1 : 0;

    const pointer = {
      targetNx: 0.72,
      targetNy: 0.48,
      nx: 0.72,
      ny: 0.48,
      targetStrength: 0,
      strength: 0,
    };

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

    const drawGlowPocket = (cx, cy, radius, innerColor, midColor) => {
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      grad.addColorStop(0, innerColor);
      grad.addColorStop(0.55, midColor);
      grad.addColorStop(1, 'rgba(255, 120, 107, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawSmoothPath = (pts) => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let s = 1; s < pts.length - 1; s++) {
        const midX = (pts[s].x + pts[s + 1].x) * 0.5;
        const midY = (pts[s].y + pts[s + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[s].x, pts[s].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
    };

    const renderFrame = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTs) * 0.001));
      prevTs = now;

      if (width > 0 && height > 0) {
        const elapsed = reducedMotion ? 2.8 : (now - startTs) * 0.001;
        const posEase = 1 - Math.exp(-dt * 4.5);
        const strengthEase = 1 - Math.exp(-dt * 3.8);
        const themeEase = reducedMotion ? 1 : 1 - Math.exp(-dt * 7.5);

        pointer.nx += (pointer.targetNx - pointer.nx) * posEase;
        pointer.ny += (pointer.targetNy - pointer.ny) * posEase;
        pointer.strength += (pointer.targetStrength - pointer.strength) * strengthEase;
        themeMix += ((themeRef.current ? 1 : 0) - themeMix) * themeEase;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);

        // 1. Slow drifting atmospheric pockets behind the hero and login card
        const driftX = Math.sin(elapsed * 0.16) * width * 0.025;
        const driftY = Math.cos(elapsed * 0.13) * height * 0.025;

        drawGlowPocket(
          width * 0.76 + driftX,
          height * 0.42 + driftY,
          Math.max(width, height) * 0.52,
          rgba(255, 120, 107, lerp(0.14, 0.13, themeMix)),
          rgba(255, 193, 184, lerp(0.08, 0.045, themeMix))
        );
        drawGlowPocket(
          width * 0.2 - driftX * 0.5,
          height * 0.86 - driftY * 0.5,
          Math.max(width, height) * 0.38,
          rgba(255, lerp(193, 120, themeMix), lerp(184, 107, themeMix), lerp(0.16, 0.075, themeMix)),
          rgba(255, 120, 107, lerp(0.03, 0.02, themeMix))
        );

        if (pointer.strength > 0.005) {
          drawGlowPocket(
            pointer.nx * width,
            pointer.ny * height,
            Math.min(width, height) * 0.38,
            rgba(255, 120, 107, 0.095 * pointer.strength),
            rgba(255, 193, 184, 0.02 * pointer.strength)
          );
        }

        // 2. Smooth C1 quadratic-spline contour curves
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const coralColor = rgba(
          lerp(200, 255, themeMix),
          lerp(69, 120, themeMix),
          lerp(57, 107, themeMix),
          lerp(0.18, 0.25, themeMix)
        );
        const peachColor = rgba(
          lerp(242, 255, themeMix),
          lerp(102, 193, themeMix),
          lerp(88, 184, themeMix),
          lerp(0.12, 0.14, themeMix)
        );
        const neutralColor = rgba(
          lerp(41, 182, themeMix),
          lerp(45, 188, themeMix),
          lerp(53, 200, themeMix),
          lerp(0.065, 0.085, themeMix)
        );
        const ribbonFill = rgba(255, 120, 107, lerp(0.02, 0.015, themeMix));
        const nodeColor = rgba(
          lerp(200, 255, themeMix),
          lerp(69, 193, themeMix),
          lerp(57, 184, themeMix),
          lerp(0.3, 0.45, themeMix)
        );

        for (let i = 0; i < LINE_COUNT; i++) {
          const lineNorm = i / (LINE_COUNT - 1);
          const isCoralThread = i % 4 === 1;
          const isPeachThread = i % 6 === 3;

          const pts = [];
          for (let s = 0; s <= SAMPLE_STEPS; s++) {
            const nx = s / SAMPLE_STEPS;
            pts.push({
              x: nx * width,
              y: sampleRibbonY(nx, lineNorm, elapsed, pointer) * height,
            });
          }

          drawSmoothPath(pts);

          if (isCoralThread) {
            ctx.strokeStyle = coralColor;
            ctx.lineWidth = 1.2;
          } else if (isPeachThread) {
            ctx.strokeStyle = peachColor;
            ctx.lineWidth = 1;
          } else {
            ctx.strokeStyle = neutralColor;
            ctx.lineWidth = 0.85;
          }
          ctx.stroke();

          if (i % 7 === 2) {
            ctx.lineTo(width, height);
            ctx.lineTo(0, height);
            ctx.closePath();
            ctx.fillStyle = ribbonFill;
            ctx.fill();
          }

          if (isCoralThread) {
            const nodePt = pts[Math.floor(SAMPLE_STEPS * (0.66 + (i % 5) * 0.04))];
            ctx.beginPath();
            ctx.arc(nodePt.x, nodePt.y, 2, 0, Math.PI * 2);
            ctx.fillStyle = nodeColor;
            ctx.fill();
          }
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const handlePointerMove = (e) => {
      if (reducedMotion || width === 0 || height === 0) return;
      const rect = container.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / width;
      const ny = (e.clientY - rect.top) / height;
      if (nx >= -0.05 && nx <= 1.05 && ny >= -0.05 && ny <= 1.05) {
        pointer.targetNx = Math.max(0, Math.min(1, nx));
        pointer.targetNy = Math.max(0, Math.min(1, ny));
        pointer.targetStrength = 1;
      } else {
        pointer.targetStrength = 0;
      }
    };

    const handlePointerLeave = () => {
      pointer.targetStrength = 0;
    };

    updateCanvasSize();

    let resizeObserver = null;
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => {
        updateCanvasSize();
        if (reducedMotion) renderFrame(performance.now());
      });
      resizeObserver.observe(container);
    }

    const handleWindowResize = () => {
      updateCanvasSize();
      if (reducedMotion) renderFrame(performance.now());
    };

    window.addEventListener('resize', handleWindowResize, { passive: true });
    if (!reducedMotion) {
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
      window.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    }

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', handleWindowResize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, []);

  useEffect(() => {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    window.dispatchEvent(new Event('resize'));
  }, [isDark]);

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
