import type { WeatherMetric } from "../shared/contracts.js";
import { fetchBoundedJson } from "./http.js";

interface OpenMeteoResponse {
  current?: {
    temperature_2m?: number;
    weather_code?: number;
    is_day?: number;
    time?: string;
  };
}

const weatherSummary = (code: number) => {
  if (code === 0) return "Helder";
  if (code <= 3) return "Bewolkt";
  if (code === 45 || code === 48) return "Mist";
  if (code <= 67 || (code >= 80 && code <= 82)) return "Regen";
  if (code <= 77 || (code >= 85 && code <= 86)) return "Sneeuw";
  if (code >= 95) return "Onweer";
  return "Wisselvallig";
};

export class WeatherService {
  private cache = new Map<
    string,
    { expiresAt: number; value: WeatherMetric }
  >();

  constructor(private readonly fetcher: typeof fetch = fetch) {}

  async current(
    location: string,
    latitude: number,
    longitude: number,
  ): Promise<WeatherMetric> {
    const key = `${location}:${latitude}:${longitude}`;
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: "temperature_2m,weather_code,is_day",
      timezone: "Europe/Brussels",
      forecast_days: "1",
    });
    const payload = await fetchBoundedJson<OpenMeteoResponse>(
      `https://api.open-meteo.com/v1/forecast?${params}`,
      {},
      5_000,
      256 * 1024,
      this.fetcher,
    );
    const temperature = payload.current?.temperature_2m;
    const code = payload.current?.weather_code;
    if (!Number.isFinite(temperature) || !Number.isFinite(code))
      throw new Error("Weather response was incomplete");
    const value: WeatherMetric = {
      location,
      temperatureC: Number(temperature),
      weatherCode: Number(code),
      isDay: payload.current?.is_day !== 0,
      summary: weatherSummary(Number(code)),
      updatedAt: payload.current?.time ?? new Date().toISOString(),
    };
    this.cache.set(key, { value, expiresAt: Date.now() + 10 * 60_000 });
    return value;
  }
}
