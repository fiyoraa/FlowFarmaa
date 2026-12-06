/**
 * Pure cold-chain excursion detector with zero database dependencies.
 * Determines whether the most recent uninterrupted out-of-range streak
 * has exceeded the refrigerator's configurable tolerance window.
 */

export interface ExcursionWindowReading {
  temperatureCelsius: number;
  recordedAt: Date;
}

export interface EvaluateExcursionInput {
  readings: ExcursionWindowReading[];
  minSafeCelsius: number;
  maxSafeCelsius: number;
  maxExcursionMinutes: number;
  hasActiveExcursion: boolean;
}

export interface ExcursionEvaluationResult {
  shouldTrigger: boolean;
  isCurrentlyOutOfRange: boolean;
  continuousOutOfRangeMinutes: number;
  streakStartedAt: Date | null;
  latestRecordedAt: Date | null;
  peakTemperatureCelsius: number | null;
  minTemperatureCelsius: number | null;
}

export function isTemperatureOutOfRange(
  temperatureCelsius: number,
  minSafeCelsius: number,
  maxSafeCelsius: number,
): boolean {
  return temperatureCelsius < minSafeCelsius || temperatureCelsius > maxSafeCelsius;
}

export function evaluateExcursionWindow(input: EvaluateExcursionInput): ExcursionEvaluationResult {
  if (input.readings.length === 0) {
    return {
      shouldTrigger: false,
      isCurrentlyOutOfRange: false,
      continuousOutOfRangeMinutes: 0,
      streakStartedAt: null,
      latestRecordedAt: null,
      peakTemperatureCelsius: null,
      minTemperatureCelsius: null,
    };
  }

  const sorted = [...input.readings].sort(
    (a, b) => a.recordedAt.getTime() - b.recordedAt.getTime(),
  );
  const latest = sorted[sorted.length - 1]!;

  if (
    !isTemperatureOutOfRange(latest.temperatureCelsius, input.minSafeCelsius, input.maxSafeCelsius)
  ) {
    return {
      shouldTrigger: false,
      isCurrentlyOutOfRange: false,
      continuousOutOfRangeMinutes: 0,
      streakStartedAt: null,
      latestRecordedAt: latest.recordedAt,
      peakTemperatureCelsius: null,
      minTemperatureCelsius: null,
    };
  }

  let streakStartIndex = sorted.length - 1;
  let peakTemperatureCelsius = latest.temperatureCelsius;
  let minTemperatureCelsius = latest.temperatureCelsius;

  for (let i = sorted.length - 2; i >= 0; i -= 1) {
    const reading = sorted[i]!;
    if (
      !isTemperatureOutOfRange(
        reading.temperatureCelsius,
        input.minSafeCelsius,
        input.maxSafeCelsius,
      )
    ) {
      break;
    }
    streakStartIndex = i;
    if (reading.temperatureCelsius > peakTemperatureCelsius) {
      peakTemperatureCelsius = reading.temperatureCelsius;
    }
    if (reading.temperatureCelsius < minTemperatureCelsius) {
      minTemperatureCelsius = reading.temperatureCelsius;
    }
  }

  const streakStartedAt = sorted[streakStartIndex]!.recordedAt;
  const continuousOutOfRangeMinutes =
    (latest.recordedAt.getTime() - streakStartedAt.getTime()) / 60_000;

  // Strictly longer than maxExcursionMinutes (e.g., > 30 min at default config)
  const exceededThreshold = continuousOutOfRangeMinutes > input.maxExcursionMinutes;
  const shouldTrigger = exceededThreshold && !input.hasActiveExcursion;

  return {
    shouldTrigger,
    isCurrentlyOutOfRange: true,
    continuousOutOfRangeMinutes: Number(continuousOutOfRangeMinutes.toFixed(2)),
    streakStartedAt,
    latestRecordedAt: latest.recordedAt,
    peakTemperatureCelsius,
    minTemperatureCelsius,
  };
}
