import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSun,
  Moon,
  Snowflake,
  Sun,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { WeatherMetric } from "../../shared/contracts";
import { api } from "../api";

const iconFor = (weather: WeatherMetric | null) => {
  if (!weather) return CloudSun;
  const code = weather.weatherCode;
  if (code === 0) return weather.isDay ? Sun : Moon;
  if (code <= 3) return weather.isDay ? CloudSun : CloudMoon;
  if (code === 45 || code === 48) return CloudFog;
  if (code <= 67 || (code >= 80 && code <= 82)) return CloudRain;
  if (code <= 77 || (code >= 85 && code <= 86)) return Snowflake;
  if (code >= 95) return CloudLightning;
  return Cloud;
};

export function WeatherBadge({
  enabled,
  location,
}: {
  enabled: boolean;
  location: string;
}) {
  const [weather, setWeather] = useState<WeatherMetric | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const refresh = () =>
      void api
        .weather()
        .then((value) => active && setWeather(value))
        .catch(() => active && setWeather(null));
    refresh();
    const timer = window.setInterval(refresh, 10 * 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [enabled, location]);

  if (!enabled) return null;
  const Icon = iconFor(weather);
  return (
    <span
      className={`weather-badge ${weather ? "ready" : "loading"}`}
      title={
        weather ? `${weather.summary} in ${weather.location}` : "Weer laden"
      }
      aria-label={
        weather
          ? `${Math.round(weather.temperatureC)} graden, ${weather.summary} in ${weather.location}`
          : "Weer laden"
      }
    >
      <Icon size={18} />
      <strong>
        {weather ? `${Math.round(weather.temperatureC)}°` : "--°"}
      </strong>
      <span>{weather?.location ?? location}</span>
    </span>
  );
}
