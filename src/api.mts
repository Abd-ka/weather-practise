// Часть 3 (урок 3). Работа с сетью: fetch, промисы, проверка данных.
import { HttpError } from "./errors.mts";
import { groupByDay, toCurrentWeather } from "./forecast.mts";
import type {
  City,
  CurrentWeather,
  DayForecast,
  LoadResult,
  RawAmount,
  RawCondition,
  RawCurrent,
  RawForecast,
} from "./types.mts";

export const GEOCODING_URL = "https://api.openweathermap.org/geo/1.0/direct";
export const CURRENT_URL = "https://api.openweathermap.org/data/2.5/weather";
export const FORECAST_URL = "https://api.openweathermap.org/data/2.5/forecast";

// ───────────── Готовые помощники ─────────────

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isConditions(value: unknown): value is RawCondition[] {
  return (
    Array.isArray(value) &&
    value.every((item) => isRecord(item) && typeof item.id === "number" && typeof item.description === "string")
  );
}

export function isOptionalAmount(value: unknown): value is RawAmount | undefined {
  if (value === undefined) return true;
  return (
    isRecord(value) &&
    (value["1h"] === undefined || typeof value["1h"] === "number") &&
    (value["3h"] === undefined || typeof value["3h"] === "number")
  );
}

// ───────────── Ваш код ─────────────

export async function fetchJson(url: URL): Promise<unknown> {
  const response = await fetch(url);
  if (!response.ok) {
    // Адрес без параметров: ключ (appid) не должен попасть в текст ошибки.
    throw new Error(`Ошибка HTTP ${response.status}: ${url.origin}${url.pathname}`);
  }
  const data: unknown = await response.json();
  return data;
}

export function isCity(value: unknown): value is City {
  return (
    isRecord(value) &&
    typeof value.name === "string" &&
    typeof value.latitude === "number" &&
    typeof value.longitude === "number" &&
    (value.country === undefined || typeof value.country === "string") &&
    (value.state === undefined || typeof value.state === "string")
  );
}

export function isRawCurrent(value: unknown): value is RawCurrent {
  if (!isRecord(value)) {
    return false;
  }
  const { main, wind } = value;
  return (
    isConditions(value.weather) &&
    isRecord(main) &&
    typeof main.temp === "number" &&
    typeof main.feels_like === "number" &&
    typeof main.humidity === "number" &&
    isRecord(wind) &&
    typeof wind.speed === "number" &&
    (wind.deg === undefined || typeof wind.deg === "number") &&
    isOptionalAmount(value.rain) &&
    isOptionalAmount(value.snow)
  );
}

export function isRawForecast(value: unknown): value is RawForecast {
  if (!isRecord(value)) {
    return false;
  }
  const { city, list } = value;
  return (
    isRecord(city) &&
    typeof city.timezone === "number" &&
    Array.isArray(list) &&
    list.every(
      (entry: unknown) =>
        isRecord(entry) &&
        typeof entry.dt === "number" &&
        isRecord(entry.main) &&
        typeof entry.main.temp === "number" &&
        isConditions(entry.weather) &&
        isOptionalAmount(entry.rain) &&
        isOptionalAmount(entry.snow),
    )
  );
}

export function parseCities(json: string): City[] {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) {
    return [];
  }
  return data.filter(isCity);
}

export async function searchCity(name: string, apiKey: string): Promise<City | undefined> {
  const url = new URL(GEOCODING_URL);
  url.searchParams.set("q", name);
  url.searchParams.set("limit", "1");
  url.searchParams.set("appid", apiKey);

  const data = await fetchJson(url);
  if (!Array.isArray(data)) {
    return undefined;
  }
  const first: unknown = data[0];
  if (!isRecord(first)) {
    return undefined;
  }
  const { name: foundName, lat, lon, country, state, local_names: localNames } = first;
  if (typeof foundName !== "string" || typeof lat !== "number" || typeof lon !== "number") {
    return undefined;
  }
  const russianName =
    isRecord(localNames) && typeof localNames.ru === "string" ? localNames.ru : undefined;

  return {
    name: russianName ?? foundName,
    ...(typeof country === "string" ? { country } : {}),
    ...(typeof state === "string" ? { state } : {}),
    latitude: lat,
    longitude: lon,
  };
}

export function weatherUrl(base: string, city: City, apiKey: string): URL {
  const url = new URL(base);
  url.searchParams.set("lat", String(city.latitude));
  url.searchParams.set("lon", String(city.longitude));
  url.searchParams.set("appid", apiKey);
  url.searchParams.set("units", "metric");
  url.searchParams.set("lang", "ru");
  return url;
}

export async function fetchCurrent(city: City, apiKey: string): Promise<CurrentWeather> {
  const data = await fetchJson(weatherUrl(CURRENT_URL, city, apiKey));
  if (!isRawCurrent(data)) {
    throw new Error("Неожиданный формат ответа");
  }
  return toCurrentWeather(data);
}

export async function fetchForecast(city: City, apiKey: string): Promise<DayForecast[]> {
  const data = await fetchJson(weatherUrl(FORECAST_URL, city, apiKey));
  if (!isRawForecast(data)) {
    throw new Error("Неожиданный формат ответа");
  }
  return groupByDay(data);
}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Превышено время ожидания")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function loadMany<T>(
  cities: readonly City[],
  load: (city: City) => Promise<T>,
): Promise<LoadResult<T>[]> {
  const settled = await Promise.allSettled(cities.map(async (city) => load(city)));
  return settled.map((result, index): LoadResult<T> => {
    const city = cities[index] as City;
    if (result.status === "fulfilled") {
      return { status: "ok", city, value: result.value };
    }
    return { status: "error", city, error: result.reason };
  });
}