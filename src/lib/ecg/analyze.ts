export function findPeaks(
  samples: number[],
  sampleRate: number,
  options?: { threshold?: number; refractorySec?: number },
): number[] {
  const threshold = options?.threshold ?? 0.45;
  const refractory = Math.round((options?.refractorySec ?? 0.22) * sampleRate);
  const peaks: number[] = [];
  let last = -refractory;
  for (let i = 2; i < samples.length - 2; i += 1) {
    const value = samples[i];
    if (value < threshold) continue;
    if (value >= samples[i - 1] && value >= samples[i + 1] && value >= samples[i - 2]) {
      if (i - last >= refractory) {
        peaks.push(i / sampleRate);
        last = i;
      } else if (peaks.length > 0 && value > samples[Math.round(peaks[peaks.length - 1] * sampleRate)]) {
        peaks[peaks.length - 1] = i / sampleRate;
        last = i;
      }
    }
  }
  return peaks;
}

export function intervals(times: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < times.length; i += 1) out.push(times[i] - times[i - 1]);
  return out;
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function cv(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  if (avg === 0) return 0;
  const variance = values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / values.length;
  return Math.sqrt(variance) / avg;
}

export function sampleAt(samples: number[], sampleRate: number, time: number): number {
  const index = Math.max(0, Math.min(samples.length - 1, Math.round(time * sampleRate)));
  return samples[index] ?? 0;
}

export function windowMean(
  samples: number[],
  sampleRate: number,
  start: number,
  end: number,
): number {
  const from = Math.max(0, Math.floor(start * sampleRate));
  const to = Math.min(samples.length - 1, Math.ceil(end * sampleRate));
  if (to <= from) return 0;
  let sum = 0;
  for (let i = from; i <= to; i += 1) sum += samples[i] ?? 0;
  return sum / (to - from + 1);
}

export function windowMax(
  samples: number[],
  sampleRate: number,
  start: number,
  end: number,
): number {
  const from = Math.max(0, Math.floor(start * sampleRate));
  const to = Math.min(samples.length - 1, Math.ceil(end * sampleRate));
  let max = -Infinity;
  for (let i = from; i <= to; i += 1) max = Math.max(max, samples[i] ?? 0);
  return max;
}

export function windowMin(
  samples: number[],
  sampleRate: number,
  start: number,
  end: number,
): number {
  const from = Math.max(0, Math.floor(start * sampleRate));
  const to = Math.min(samples.length - 1, Math.ceil(end * sampleRate));
  let min = Infinity;
  for (let i = from; i <= to; i += 1) min = Math.min(min, samples[i] ?? 0);
  return min;
}
