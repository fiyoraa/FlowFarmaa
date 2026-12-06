import { describe, expect, it } from 'vitest';
import {
  evaluateExcursionWindow,
  isTemperatureOutOfRange,
} from '../src/cold-chain/excursion-detector';

const base = new Date('2026-12-07T02:00:00.000Z');
const minsAgo = (minutes: number): Date => new Date(base.getTime() - minutes * 60_000);

describe('Phase 5 Cold-Chain Excursion Detector (unit)', () => {
  it('treats [minSafe, maxSafe] boundaries inclusively and detects out-of-range below/above', () => {
    expect(isTemperatureOutOfRange(2.0, 2.0, 8.0)).toBe(false);
    expect(isTemperatureOutOfRange(5.4, 2.0, 8.0)).toBe(false);
    expect(isTemperatureOutOfRange(8.0, 2.0, 8.0)).toBe(false);
    expect(isTemperatureOutOfRange(1.9, 2.0, 8.0)).toBe(true);
    expect(isTemperatureOutOfRange(8.1, 2.0, 8.0)).toBe(true);
  });

  it('returns non-triggered result when readings are empty', () => {
    const result = evaluateExcursionWindow({
      readings: [],
      minSafeCelsius: 2.0,
      maxSafeCelsius: 8.0,
      maxExcursionMinutes: 30,
      hasActiveExcursion: false,
    });

    expect(result).toEqual({
      shouldTrigger: false,
      isCurrentlyOutOfRange: false,
      continuousOutOfRangeMinutes: 0,
      streakStartedAt: null,
      latestRecordedAt: null,
      peakTemperatureCelsius: null,
      minTemperatureCelsius: null,
    });
  });

  it('does not trigger when continuous out-of-range duration is <= 30 minutes (inclusive boundary)', () => {
    const result = evaluateExcursionWindow({
      readings: [
        { temperatureCelsius: 5.0, recordedAt: minsAgo(40) },
        { temperatureCelsius: 9.5, recordedAt: minsAgo(30) },
        { temperatureCelsius: 10.2, recordedAt: minsAgo(15) },
        { temperatureCelsius: 11.0, recordedAt: minsAgo(0) },
      ],
      minSafeCelsius: 2.0,
      maxSafeCelsius: 8.0,
      maxExcursionMinutes: 30,
      hasActiveExcursion: false,
    });

    expect(result.isCurrentlyOutOfRange).toBe(true);
    expect(result.continuousOutOfRangeMinutes).toBe(30);
    expect(result.shouldTrigger).toBe(false);
  });

  it('triggers when continuous out-of-range duration exceeds maxExcursionMinutes (warm excursion)', () => {
    const result = evaluateExcursionWindow({
      readings: [
        { temperatureCelsius: 4.8, recordedAt: minsAgo(45) },
        { temperatureCelsius: 8.9, recordedAt: minsAgo(31) },
        { temperatureCelsius: 10.7, recordedAt: minsAgo(15) },
        { temperatureCelsius: 12.4, recordedAt: minsAgo(0) },
      ],
      minSafeCelsius: 2.0,
      maxSafeCelsius: 8.0,
      maxExcursionMinutes: 30,
      hasActiveExcursion: false,
    });

    expect(result.shouldTrigger).toBe(true);
    expect(result.isCurrentlyOutOfRange).toBe(true);
    expect(result.continuousOutOfRangeMinutes).toBe(31);
    expect(result.streakStartedAt).toEqual(minsAgo(31));
    expect(result.latestRecordedAt).toEqual(minsAgo(0));
    expect(result.peakTemperatureCelsius).toBe(12.4);
    expect(result.minTemperatureCelsius).toBe(8.9);
  });

  it('triggers on sub-zero / freezing excursion (< minSafeCelsius)', () => {
    const result = evaluateExcursionWindow({
      readings: [
        { temperatureCelsius: 3.0, recordedAt: minsAgo(50) },
        { temperatureCelsius: 1.2, recordedAt: minsAgo(35) },
        { temperatureCelsius: -0.4, recordedAt: minsAgo(0) },
      ],
      minSafeCelsius: 2.0,
      maxSafeCelsius: 8.0,
      maxExcursionMinutes: 30,
      hasActiveExcursion: false,
    });

    expect(result.shouldTrigger).toBe(true);
    expect(result.continuousOutOfRangeMinutes).toBe(35);
    expect(result.minTemperatureCelsius).toBe(-0.4);
    expect(result.peakTemperatureCelsius).toBe(1.2);
  });

  it('resets the excursion clock when a normal reading interrupts two out-of-range windows', () => {
    // 25 min bad -> normal 5.5C -> 18 min bad must NOT sum to 43 min
    const result = evaluateExcursionWindow({
      readings: [
        { temperatureCelsius: 10.5, recordedAt: minsAgo(60) },
        { temperatureCelsius: 11.0, recordedAt: minsAgo(35) },
        { temperatureCelsius: 5.5, recordedAt: minsAgo(25) },
        { temperatureCelsius: 9.8, recordedAt: minsAgo(18) },
        { temperatureCelsius: 10.1, recordedAt: minsAgo(0) },
      ],
      minSafeCelsius: 2.0,
      maxSafeCelsius: 8.0,
      maxExcursionMinutes: 30,
      hasActiveExcursion: false,
    });

    expect(result.isCurrentlyOutOfRange).toBe(true);
    expect(result.continuousOutOfRangeMinutes).toBe(18);
    expect(result.shouldTrigger).toBe(false);
    expect(result.streakStartedAt).toEqual(minsAgo(18));
  });

  it('sorts out-of-order input readings chronologically before evaluating', () => {
    const result = evaluateExcursionWindow({
      readings: [
        { temperatureCelsius: 11.2, recordedAt: minsAgo(0) },
        { temperatureCelsius: 4.5, recordedAt: minsAgo(50) },
        { temperatureCelsius: 9.6, recordedAt: minsAgo(32) },
        { temperatureCelsius: 10.4, recordedAt: minsAgo(16) },
      ],
      minSafeCelsius: 2.0,
      maxSafeCelsius: 8.0,
      maxExcursionMinutes: 30,
      hasActiveExcursion: false,
    });

    expect(result.shouldTrigger).toBe(true);
    expect(result.continuousOutOfRangeMinutes).toBe(32);
  });

  it('suppresses duplicate trigger when an ACTIVE excursion already exists', () => {
    const result = evaluateExcursionWindow({
      readings: [
        { temperatureCelsius: 9.5, recordedAt: minsAgo(40) },
        { temperatureCelsius: 13.8, recordedAt: minsAgo(0) },
      ],
      minSafeCelsius: 2.0,
      maxSafeCelsius: 8.0,
      maxExcursionMinutes: 30,
      hasActiveExcursion: true,
    });

    expect(result.isCurrentlyOutOfRange).toBe(true);
    expect(result.shouldTrigger).toBe(false);
    expect(result.peakTemperatureCelsius).toBe(13.8);
  });
});
