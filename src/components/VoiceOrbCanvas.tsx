import React, { useEffect, useRef } from 'react';
import type { VoiceSessionStatus } from '../hooks/useGeminiLiveVoice';

interface VoiceOrbCanvasProps {
  status: VoiceSessionStatus;
  inputLevelRef: React.MutableRefObject<number>;
  outputLevelRef: React.MutableRefObject<number>;
  size?: number;
}

export const VoiceOrbCanvas: React.FC<VoiceOrbCanvasProps> = ({
  status,
  inputLevelRef,
  outputLevelRef,
  size = 264,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const statusRef = useRef<VoiceSessionStatus>(status);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const canvasSize = size + 72; // Extra padding for subtle atmospheric aura
    canvas.width = canvasSize * dpr;
    canvas.height = canvasSize * dpr;
    canvas.style.width = `${canvasSize}px`;
    canvas.style.height = `${canvasSize}px`;
    ctx.scale(dpr, dpr);

    let rafId = 0;
    let phase = 0;
    let smoothLevel = 0;

    const cx = canvasSize / 2;
    const cy = canvasSize / 2;
    const baseRadius = size / 2;

    const render = () => {
      const st = statusRef.current;
      const inLvl = inputLevelRef.current || 0;
      const outLvl = outputLevelRef.current || 0;

      // Target energy depends on active speech state
      const targetEnergy =
        st === 'speaking'
          ? Math.max(0.32, outLvl * 1.2)
          : st === 'listening'
            ? Math.max(0.12, inLvl * 1.15)
            : st === 'thinking'
              ? 0.28 + Math.sin(phase * 1.6) * 0.08
              : st === 'connecting'
                ? 0.22
                : 0.05;

      smoothLevel += (targetEnergy - smoothLevel) * 0.12;
      const speed =
        st === 'speaking'
          ? 0.034 + smoothLevel * 0.04
          : st === 'thinking'
            ? 0.052
            : st === 'connecting'
              ? 0.04
              : 0.013 + smoothLevel * 0.025;
      phase += speed;

      ctx.clearRect(0, 0, canvasSize, canvasSize);

      // Gentle dynamic breathing radius
      const breath =
        Math.sin(phase * 0.9) * (st === 'speaking' ? 4.5 : 2.2) +
        smoothLevel * (st === 'speaking' ? 14 : 9);
      const radius = baseRadius + breath;

      // Subtle outer atmospheric halo (pure dark canvas glow)
      const aura = ctx.createRadialGradient(cx, cy, radius * 0.78, cx, cy, radius + 30);
      if (st === 'muted' || st === 'error') {
        aura.addColorStop(0, 'rgba(130, 148, 178, 0.16)');
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        aura.addColorStop(0, `rgba(128, 174, 255, ${0.14 + smoothLevel * 0.24})`);
        aura.addColorStop(0.55, `rgba(160, 200, 255, ${0.06 + smoothLevel * 0.12})`);
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 30, 0, Math.PI * 2);
      ctx.fill();

      // Clip cleanly to luminous sphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();

      // Sky-blue zenith base gradient (matching ChatGPT Voice sky-cloud sphere)
      const skyGrad = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
      if (st === 'muted') {
        skyGrad.addColorStop(0, '#5B76A8');
        skyGrad.addColorStop(0.45, '#9FB5D6');
        skyGrad.addColorStop(1, '#CED9EA');
      } else if (st === 'error') {
        skyGrad.addColorStop(0, '#7F5A52');
        skyGrad.addColorStop(0.5, '#C49A8E');
        skyGrad.addColorStop(1, '#EADAD5');
      } else {
        skyGrad.addColorStop(0, '#6B9BFF');
        skyGrad.addColorStop(0.32, '#99BEFF');
        skyGrad.addColorStop(0.68, '#D7E7FF');
        skyGrad.addColorStop(1, '#C5DBFF');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(cx - radius - 4, cy - radius - 4, radius * 2 + 8, radius * 2 + 8);

      // Deep azure swirling upper clouds
      const blobs = [
        {
          ox: Math.cos(phase * 0.7) * radius * 0.34,
          oy: -radius * 0.44 + Math.sin(phase * 0.55) * radius * 0.12,
          r: radius * (0.72 + smoothLevel * 0.14),
          color0: 'rgba(84, 134, 255, 0.78)',
          color1: 'rgba(84, 134, 255, 0)',
        },
        {
          ox: Math.sin(phase * 0.62 + 1.4) * radius * 0.42,
          oy: -radius * 0.3 + Math.cos(phase * 0.5) * radius * 0.14,
          r: radius * (0.64 + smoothLevel * 0.16),
          color0: 'rgba(118, 164, 255, 0.66)',
          color1: 'rgba(118, 164, 255, 0)',
        },
        // Billowing cloud-white center & lower mist layers
        {
          ox: Math.cos(phase * 0.82 + 0.5) * radius * 0.28,
          oy: radius * (0.04 - smoothLevel * 0.12) + Math.sin(phase * 0.7) * radius * 0.1,
          r: radius * (0.78 + smoothLevel * 0.18),
          color0: 'rgba(255, 255, 255, 0.94)',
          color1: 'rgba(240, 247, 255, 0)',
        },
        {
          ox: -Math.sin(phase * 0.68 + 2.1) * radius * 0.36,
          oy: radius * 0.24 + Math.cos(phase * 0.65) * radius * 0.1,
          r: radius * (0.74 + smoothLevel * 0.14),
          color0: 'rgba(246, 250, 255, 0.9)',
          color1: 'rgba(225, 238, 255, 0)',
        },
        {
          ox: Math.sin(phase * 1.05) * radius * 0.24,
          oy: radius * 0.46 + Math.cos(phase * 0.8) * radius * 0.08,
          r: radius * (0.66 + smoothLevel * 0.12),
          color0: 'rgba(210, 228, 255, 0.85)',
          color1: 'rgba(170, 204, 255, 0)',
        },
        // Warm luminous mist swirl when AI is speaking
        {
          ox: Math.cos(phase * 1.35) * radius * 0.3,
          oy: Math.sin(phase * 1.15) * radius * 0.22,
          r: radius * (0.48 + smoothLevel * 0.28),
          color0:
            st === 'speaking'
              ? 'rgba(255, 255, 255, 0.72)'
              : 'rgba(232, 244, 255, 0.42)',
          color1: 'rgba(255, 255, 255, 0)',
        },
      ];

      for (const b of blobs) {
        const g = ctx.createRadialGradient(
          cx + b.ox,
          cy + b.oy,
          b.r * 0.08,
          cx + b.ox,
          cy + b.oy,
          b.r
        );
        g.addColorStop(0, b.color0);
        g.addColorStop(1, b.color1);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx + b.ox, cy + b.oy, b.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft undulating acoustic wave sheen across the cloud horizon when speaking or listening
      if (smoothLevel > 0.06) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.beginPath();
        const waveY = cy - radius * 0.08;
        ctx.moveTo(cx - radius, cy + radius);
        for (let x = -radius; x <= radius; x += 6) {
          const norm = x / radius;
          const wave =
            Math.sin(norm * 3.4 + phase * 1.9) * (10 + smoothLevel * 24) +
            Math.cos(norm * 6.2 - phase * 1.4) * (4 + smoothLevel * 12);
          ctx.lineTo(cx + x, waveY + wave);
        }
        ctx.lineTo(cx + radius, cy + radius);
        ctx.closePath();

        const waveGrad = ctx.createLinearGradient(cx, waveY - 24, cx, cy + radius);
        waveGrad.addColorStop(0, `rgba(255, 255, 255, ${0.18 + smoothLevel * 0.26})`);
        waveGrad.addColorStop(0.5, `rgba(218, 234, 255, ${0.12 + smoothLevel * 0.14})`);
        waveGrad.addColorStop(1, 'rgba(180, 210, 255, 0.04)');
        ctx.fillStyle = waveGrad;
        ctx.fill();
        ctx.restore();
      }

      // Subtle inner edge depth for crisp spherical curvature
      const rim = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, radius);
      rim.addColorStop(0, 'rgba(255, 255, 255, 0)');
      rim.addColorStop(0.88, 'rgba(116, 158, 240, 0.12)');
      rim.addColorStop(1, 'rgba(72, 118, 224, 0.3)');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [inputLevelRef, outputLevelRef, size]);

  return (
    <canvas
      ref={canvasRef}
      className="select-none pointer-events-none"
      aria-hidden="true"
    />
  );
};
