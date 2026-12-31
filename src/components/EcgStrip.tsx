"use client";

import { useEffect, useRef, useState } from "react";

const PX_PER_MM = 6;

export interface EcgDisplay {
  sampleRate: number;
  samples: number[];
  pTimes?: number[];
  qrsTimes?: number[];
}

export function EcgStrip({
  strip,
  seconds,
  showLandmarks,
  calipers = false,
}: {
  strip: EcgDisplay;
  seconds: 3 | 5 | 10;
  showLandmarks: boolean;
  calipers?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [marks, setMarks] = useState<number[]>([]);
  const originX = 6 * PX_PER_MM;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const widthMm = seconds * 25 + 8;
    const heightMm = 42;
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
    ctx.fillStyle = "#fff7f5";
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    for (let mm = 0; mm <= widthMm; mm += 1) {
      const x = mm * PX_PER_MM;
      ctx.beginPath();
      ctx.strokeStyle = mm % 5 === 0 ? "#e08b86" : "#f4cdc8";
      ctx.lineWidth = mm % 5 === 0 ? 1 : 0.6;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, cssHeight);
      ctx.stroke();
    }
    for (let mm = 0; mm <= heightMm; mm += 1) {
      const y = mm * PX_PER_MM;
      ctx.beginPath();
      ctx.strokeStyle = mm % 5 === 0 ? "#e08b86" : "#f4cdc8";
      ctx.lineWidth = mm % 5 === 0 ? 1 : 0.6;
      ctx.moveTo(0, y);
      ctx.lineTo(cssWidth, y);
      ctx.stroke();
    }

    const baseline = 24 * PX_PER_MM;

    ctx.strokeStyle = "#1c2430";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(1.2 * PX_PER_MM, baseline);
    ctx.lineTo(1.2 * PX_PER_MM, baseline - 10 * PX_PER_MM);
    ctx.lineTo(3.2 * PX_PER_MM, baseline - 10 * PX_PER_MM);
    ctx.lineTo(3.2 * PX_PER_MM, baseline);
    ctx.stroke();

    ctx.beginPath();
    ctx.strokeStyle = "#1a1a1a";
    ctx.lineWidth = 1.7;
    ctx.lineJoin = "round";
    const sampleCount = Math.min(strip.samples.length, Math.floor(seconds * strip.sampleRate));
    for (let i = 0; i < sampleCount; i += 1) {
      const x = originX + (i / strip.sampleRate) * 25 * PX_PER_MM;
      const y = baseline - strip.samples[i] * 10 * PX_PER_MM;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    if (showLandmarks) {
      ctx.font = "11px sans-serif";
      for (const time of strip.pTimes ?? []) {
        if (time > seconds) continue;
        const x = originX + time * 25 * PX_PER_MM;
        ctx.fillStyle = "#0f6e6b";
        ctx.fillRect(x - 1, 8, 2, cssHeight - 16);
        ctx.fillText("P", x + 3, 18);
      }
      for (const time of strip.qrsTimes ?? []) {
        if (time > seconds) continue;
        const x = originX + time * 25 * PX_PER_MM;
        ctx.fillStyle = "#9b3a3a";
        ctx.fillRect(x - 1, 8, 2, cssHeight - 16);
        ctx.fillText("R", x + 3, 32);
      }
    }

    if (calipers) {
      ctx.strokeStyle = "#0f4c81";
      ctx.lineWidth = 1.4;
      for (const x of marks) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, cssHeight);
        ctx.stroke();
      }
    }

    ctx.fillStyle = "#6b4a48";
    ctx.font = "11px sans-serif";
    for (let second = 0; second <= seconds; second += 1) {
      const x = originX + second * 25 * PX_PER_MM;
      ctx.fillText(`${second}s`, x + 2, cssHeight - 6);
    }
  }, [strip, seconds, showLandmarks, calipers, marks, originX]);

  const intervalMs =
    marks.length === 2 ? Math.round((Math.abs(marks[1] - marks[0]) / (25 * PX_PER_MM)) * 1000) : null;

  return (
    <div>
      <div className="strip-scroll" role="img" aria-label={`Lead II rhythm strip, ${seconds} seconds`}>
        <canvas
          ref={canvasRef}
          onClick={(event) => {
            if (!calipers) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const x = event.clientX - rect.left;
            setMarks((current) => (current.length >= 2 ? [x] : [...current, x]));
          }}
        />
      </div>
      {calipers ? (
        <p className="hint">
          Calipers: click two points on the tracing.{" "}
          {intervalMs != null
            ? `Interval ${intervalMs} ms${intervalMs > 0 ? ` · about ${Math.round(60000 / intervalMs)}/min` : ""}.`
            : "No interval measured yet."}
        </p>
      ) : null}
    </div>
  );
}
