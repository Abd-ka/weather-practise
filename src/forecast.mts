// Часть 2 (урок 2). Данные о погоде: объекты и массивы.
import type {
  City,
  CityWeather,
  CurrentWeather,
  DayForecast,
  RawCurrent,
  RawForecast,
  RawForecastEntry,
} from "./types.mts";

export function cityLabel(city: City): string {
  return city.country ? `${city.name}, ${city.country}` : city.name;
}

export function sameCity(a: City, b: City): boolean {
  return a.latitude === b.latitude && a.longitude === b.longitude;
}

export function toCurrentWeather(raw: RawCurrent): CurrentWeather {
  const condition = raw.weather[0];
  return {
    temperature: raw.main.temp,
    feelsLike: raw.main.feels_like,
    humidity: raw.main.humidity,
    windSpeed: raw.wind.speed,
    windDegrees: raw.wind.deg ?? 0,
    conditionId: condition?.id ?? 0,
    description: condition?.description ?? "нет данных",
    precipitation: (raw.rain?.["1h"] ?? 0) + (raw.snow?.["1h"] ?? 0),
  };
}

export function localDate(unixSeconds: number, timezoneSeconds: number): string {
  return new Date((unixSeconds + timezoneSeconds) * 1000).toISOString().slice(0, 10);
}

export function mostFrequent(items: readonly string[]): string | undefined {
  const counts = items.reduce<Record<string, number>>((acc, item) => {
    acc[item] = (acc[item] ?? 0) + 1;
    return acc;
  }, {});
  let best: string | undefined;
  let bestCount = 0;
  for (const item of items) {
    const count = counts[item] ?? 0;
    if (count > bestCount) {
      best = item;
      bestCount = count;
    }
  }
  return best;
}

export function groupByDay(raw: RawForecast): DayForecast[] {
  const groups: Record<string, RawForecastEntry[]> = {};
  const order: string[] = [];
  for (const entry of raw.list) {
    const date = localDate(entry.dt, raw.city.timezone);
    let group = groups[date];
    if (group === undefined) {
      group = [];
      groups[date] = group;
      order.push(date);
    }
    group.push(entry);
  }

  return order.map((date) => {
    const entries = groups[date] ?? [];
    const temps = entries.map((entry) => entry.main.temp);
    const sum = entries.reduce(
      (total, entry) => total + (entry.rain?.["3h"] ?? 0) + (entry.snow?.["3h"] ?? 0),
      0,
    );
    const descriptions: string[] = [];
    for (const entry of entries) {
      const description = entry.weather[0]?.description;
      if (description !== undefined) {
        descriptions.push(description);
      }
    }
    return {
      date,
      min: Math.min(...temps),
      max: Math.max(...temps),
      precipitation: Math.round(sum * 10) / 10,
      description: mostFrequent(descriptions) ?? "нет данных",
    };
  });
}

export function warmestDay(days: readonly DayForecast[]): DayForecast | undefined {
  return days.reduce<DayForecast | undefined>(
    (best, day) => (best === undefined || day.max > best.max ? day : best),
    undefined,
  );
}

export interface WeekSummary {
  min: number;
  max: number;
  totalPrecipitation: number;
  rainyDays: number;
  warmestDate: string;
}

export function summarize(days: readonly DayForecast[]): WeekSummary | undefined {
  const warmest = warmestDay(days);
  if (warmest === undefined) {
    return undefined;
  }
  const total = days.reduce((sum, day) => sum + day.precipitation, 0);
  return {
    min: Math.min(...days.map((day) => day.min)),
    max: Math.max(...days.map((day) => day.max)),
    totalPrecipitation: Math.round(total * 10) / 10,
    rainyDays: days.filter((day) => day.precipitation >= 1).length,
    warmestDate: warmest.date,
  };
}

export function rankByTemperature(items: readonly CityWeather[]): CityWeather[] {
  return [...items].sort((a, b) => b.current.temperature - a.current.temperature);
}

export function addCity(cities: readonly City[], city: City): City[] {
  if (cities.some((existing) => sameCity(existing, city))) {
    return [...cities];
  }
  return [...cities, city];
}

export function removeCity(cities: readonly City[], name: string): City[] {
  const key = name.trim().toLowerCase();
  return cities.filter((city) => city.name.trim().toLowerCase() !== key);
}

export function serializeCities(cities: readonly City[]): string {
  return JSON.stringify(cities, null, 2);
}