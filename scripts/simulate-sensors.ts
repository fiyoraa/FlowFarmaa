import { parseArgs } from 'node:util';

export const DEFAULT_SIMULATOR_SENSORS: Record<string, string> = {
  'FRIDGE-A1': 'ff_sensor_depota_01_demo',
  'FRIDGE-A2': 'ff_sensor_depota_02_demo',
  'FRIDGE-B1': 'ff_sensor_depotb_01_demo',
  'FRIDGE-B2': 'ff_sensor_depotb_02_demo',
};

export interface SimulatedReadingPayload {
  temperatureCelsius: number;
  recordedAt: string;
}

export interface SimulationTickResult {
  refrigeratorCode: string;
  ok: boolean;
  status: number;
  responseBody: unknown;
}

export function buildFailureReadingsBatch(
  now: Date = new Date(),
  options?: {
    spanMinutes?: number;
    temperatures?: number[];
  },
): SimulatedReadingPayload[] {
  const spanMinutes = options?.spanMinutes ?? 36;
  const temperatures = options?.temperatures ?? [9.2, 10.4, 11.8, 12.6];
  const count = temperatures.length;

  return temperatures.map((temp, index) => {
    const offsetMinutes =
      count <= 1 ? 0 : Math.round(spanMinutes * ((count - 1 - index) / (count - 1)));
    const recordedAt = new Date(now.getTime() - offsetMinutes * 60_000).toISOString();
    return {
      temperatureCelsius: temp,
      recordedAt,
    };
  });
}

export function buildNormalReading(now: Date = new Date()): SimulatedReadingPayload {
  // Steady midpoint within the 2.0-8.0 C safe range with slight deterministic-friendly jitter
  const temp = Number((4.5 + (Math.random() * 1.4 - 0.7)).toFixed(2));
  return {
    temperatureCelsius: temp,
    recordedAt: now.toISOString(),
  };
}

export async function runSimulationTick(params: {
  apiUrl: string;
  failCode?: string | null;
  sensorKeyOverride?: string | null;
  sensors?: Record<string, string>;
  now?: Date;
  fetchImpl?: typeof fetch;
}): Promise<SimulationTickResult[]> {
  const sensors = params.sensors ?? DEFAULT_SIMULATOR_SENSORS;
  const fetchFn = params.fetchImpl ?? fetch;
  const now = params.now ?? new Date();
  const baseUrl = params.apiUrl.replace(/\/+$/, '');
  const failTarget = params.failCode?.trim().toUpperCase() ?? null;

  const entries: Array<[string, string]> =
    failTarget && params.sensorKeyOverride
      ? [[failTarget, params.sensorKeyOverride]]
      : Object.entries(sensors);

  const results: SimulationTickResult[] = [];

  for (const [code, sensorKey] of entries) {
    const isFailTarget = failTarget === code.toUpperCase();
    const body = isFailTarget
      ? { readings: buildFailureReadingsBatch(now) }
      : buildNormalReading(now);

    const response = await fetchFn(`${baseUrl}/cold-chain/readings`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-sensor-key': sensorKey,
      },
      body: JSON.stringify(body),
    });

    const text = await response.text();
    let parsed: unknown = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      // Leave plain text fallback when body is not JSON
    }

    results.push({
      refrigeratorCode: code,
      ok: response.ok,
      status: response.status,
      responseBody: parsed,
    });
  }

  return results;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      'api-url': { type: 'string', default: process.env.API_BASE_URL ?? 'http://127.0.0.1:3000' },
      interval: { type: 'string', default: '5000' },
      ticks: { type: 'string' },
      fail: { type: 'string' },
      'sensor-key': { type: 'string' },
    },
    strict: true,
  });

  const apiUrl = values['api-url'];
  const intervalMs = Math.max(250, Number.parseInt(values.interval, 10) || 5000);
  const failCode = values.fail ?? null;
  const defaultTicks = failCode ? 1 : 0; // 0 = stream continuously until Ctrl+C
  const maxTicks = values.ticks ? Number.parseInt(values.ticks, 10) : defaultTicks;

  let tick = 0;
  while (maxTicks === 0 || tick < maxTicks) {
    tick += 1;
    const results = await runSimulationTick({
      apiUrl,
      failCode,
      sensorKeyOverride: values['sensor-key'] ?? null,
    });

    for (const item of results) {
      const statusTag = item.ok ? 'OK' : `ERR(${item.status})`;
      console.log(`[tick=${tick}] ${item.refrigeratorCode} -> ${statusTag}`, item.responseBody);
    }

    if (maxTicks !== 0 && tick >= maxTicks) {
      break;
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

const isEntrypoint = Boolean(
  process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/simulate-sensors.ts'),
);

if (isEntrypoint) {
  main().catch((err) => {
    console.error('Sensor simulator failed:', err);
    process.exitCode = 1;
  });
}
