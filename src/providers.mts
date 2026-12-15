// Часть 4 (урок 4). Источники данных о погоде.
import { fetchCurrent, fetchForecast, searchCity, withTimeout } from "./api.mts";
import { CityNotFoundError } from "./errors.mts";
import { groupByDay, sameCity, toCurrentWeather } from "./forecast.mts";
import type { SampleEntry } from "./sample.mts";
import type { City, CurrentWeather, DayForecast, WeatherProvider } from "./types.mts";

export class OpenWeatherProvider implements WeatherProvider {
  constructor(
    private readonly apiKey: string,
    private readonly timeoutMs: number = 8000,
  ) {}

  async findCity(name: string): Promise<City> {
    const city = await withTimeout(searchCity(name, this.apiKey), this.timeoutMs);
    if (city === undefined) {
      throw new CityNotFoundError(name);
    }
    return city;
  }

  getCurrent(city: City): Promise<CurrentWeather> {
    return withTimeout(fetchCurrent(city, this.apiKey), this.timeoutMs);
  }

  getForecast(city: City): Promise<DayForecast[]> {
    return withTimeout(fetchForecast(city, this.apiKey), this.timeoutMs);
  }
}

export class FixtureProvider implements WeatherProvider {
  constructor(private readonly entries: readonly SampleEntry[]) {}

  async findCity(name: string): Promise<City> {
    const key = name.trim().toLowerCase();
    const entry = this.entries.find((item) => item.city.name.trim().toLowerCase() === key);
    if (entry === undefined) {
      throw new CityNotFoundError(name);
    }
    return entry.city;
  }

  async getCurrent(city: City): Promise<CurrentWeather> {
    return toCurrentWeather(this.entryFor(city).current);
  }

  async getForecast(city: City): Promise<DayForecast[]> {
    return groupByDay(this.entryFor(city).forecast);
  }

  private entryFor(city: City): SampleEntry {
    const entry = this.entries.find((item) => sameCity(item.city, city));
    if (entry === undefined) {
      throw new Error("Нет данных для этого города");
    }
    return entry;
  }
}

export class CachedProvider implements WeatherProvider {
  private readonly cities = new Map<string, Promise<City>>();
  private readonly currents = new Map<string, Promise<CurrentWeather>>();
  private readonly forecasts = new Map<string, Promise<DayForecast[]>>();

  constructor(private readonly inner: WeatherProvider) {}

  findCity(name: string): Promise<City> {
    return this.cached(this.cities, name.trim().toLowerCase(), () => this.inner.findCity(name));
  }

  getCurrent(city: City): Promise<CurrentWeather> {
    return this.cached(this.currents, this.key(city), () => this.inner.getCurrent(city));
  }

  getForecast(city: City): Promise<DayForecast[]> {
    return this.cached(this.forecasts, this.key(city), () => this.inner.getForecast(city));
  }

  private key(city: City): string {
    return `${city.latitude},${city.longitude}`;
  }

  private cached<T>(store: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
    const existing = store.get(key);
    if (existing !== undefined) {
      return existing;
    }
    // new Promise ловит и синхронную ошибку load: она станет отказом промиса.
    const promise = new Promise<T>((resolve) => resolve(load()));
    store.set(key, promise);
    // Ошибки не кэшируем: следующий вызов попробует снова.
    promise.catch(() => {
      if (store.get(key) === promise) {
        store.delete(key);
      }
    });
    return promise;
  }
}