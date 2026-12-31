"use client";

import { useEffect, useRef } from "react";
import type { GeneratedEeg } from "@/lib/eeg/generate";

const PX_PER_MM = 3.4;
const PAPER_SPEED = 30;

export function EegStrip({
  record,
  seconds,
  sensitivity,
}: {
  record: GeneratedEeg;
  seconds: 10 | 15 | 30;
  sensitivity: 5 | 7 | 10 | 15;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const labelMm = 22;
    const widthMm = labelMm + seconds * PAPER_SPEED + 8;
    const rowMm = 18;
    const heightMm = record.channels.length * rowMm + 22;
    const cssWidth = widthMm * PX_PER_MM;
    const cssHeight = heightMm * PX_PER_MM;
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(cssWidth * ratio);
    canvas.height = Math.round(cssHeight * ratio);
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = "#fbfaf6";
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    ctx.strokeStyle = "#ece4d4";
    ctx.lineWidth = 1;
    for (let second = 0; second <= seconds; second += 1) {
      const x = (labelMm + second * PAPER_SPEED) * PX_PER_MM;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, cssHeight);
      ctx.stroke();
    }

    const originX = labelMm * PX_PER_MM;
    const uvPerPx = sensitivity / PX_PER_MM;

    record.channels.forEach((channel, index) => {
      const baseline = (12 + index * rowMm) * PX_PER_MM;
      ctx.fillStyle = "#3d4a46";
      ctx.font = "11px sans-serif";
      ctx.fillText(channel.label, 6, baseline + 3);

      ctx.strokeStyle = "#d9d0c0";
      ctx.beginPath();
      ctx.moveTo(originX, baseline);
      ctx.lineTo(cssWidth, baseline);
      ctx.stroke();

      ctx.strokeStyle = "#1c2430";
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      const sampleCount = Math.min(channel.samples.length, Math.floor(seconds * record.sampleRate));
      for (let i = 0; i < sampleCount; i += 1) {
        const x = originX + (i / record.sampleRate) * PAPER_SPEED * PX_PER_MM;
        const y = baseline - channel.samples[i] / uvPerPx;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });

    const calX = 8 * PX_PER_MM;
    const calBase = (heightMm - 4) * PX_PER_MM;
    const calHeight = (50 / sensitivity) * PX_PER_MM;
    ctx.strokeStyle = "#0f6e6b";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(calX, calBase);
    ctx.lineTo(calX, calBase - calHeight);
    ctx.stroke();
    ctx.fillStyle = "#0f6e6b";
    ctx.font = "10px sans-serif";
    ctx.fillText("50 µV", calX + 4, calBase - 2);

    ctx.fillStyle = "#6b6458";
    for (let second = 0; second <= seconds; second += 5) {
      const x = originX + second * PAPER_SPEED * PX_PER_MM;
      ctx.fillText(`${second}s`, x + 2, cssHeight - 4);
    }
  }, [record, seconds, sensitivity]);

  return (
    <div
      className="strip-scroll eeg-scroll"
      role="img"
      aria-label={`Bipolar EEG, ${seconds} seconds, ${sensitivity} microvolts per millimeter`}
    >
      <canvas ref={canvasRef} />
    </div>
  );
}
