// Часть 4 (урок 4). Оформление: функция для текущей погоды, абстрактный класс и наследники для прогноза.
import { ART_WIDTH, WEATHER_ART } from "./art.mts";
import { cityLabel, summarize } from "./forecast.mts";
import type { City, CityForecast, CurrentWeather, DayForecast, TemperatureUnit } from "./types.mts";
import { conditionIcon, formatPrecipitation, formatTemperature, formatWind } from "./units.mts";

export function formatCurrent(current: CurrentWeather, unit: TemperatureUnit = "celsius"): string {
  const parts = [
    `${conditionIcon(current.conditionId)} ${formatTemperature(current.temperature, unit)} (ощущается ${formatTemperature(current.feelsLike, unit)})`,
    current.description,
    `ветер ${formatWind(current.windSpeed, current.windDegrees)}`,
    `влажность ${current.humidity} %`,
  ];
  if (current.precipitation > 0) {
    parts.push(`осадки за час: ${formatPrecipitation(current.precipitation)}`);
  }
  return parts.join(", ");
}

export function weatherArt(id: number): readonly string[] {
  if (id === 800) {
    return WEATHER_ART.clear;
  }
  switch (Math.floor(id / 100)) {
    case 2:
      return WEATHER_ART.storm;
    case 3:
      return WEATHER_ART.drizzle;
    case 5:
      return WEATHER_ART.rain;
    case 6:
      return WEATHER_ART.snow;
    case 7:
      return WEATHER_ART.fog;
    case 8:
      return WEATHER_ART.clouds;
    default:
      return WEATHER_ART.unknown;
  }
}

export function besideArt(art: readonly string[], lines: readonly string[]): string {
  const rows = Math.max(art.length, lines.length);
  const result: string[] = [];
  for (let i = 0; i < rows; i++) {
    const left = (art[i] ?? "").padEnd(ART_WIDTH);
    result.push(`${left}  ${lines[i] ?? ""}`.trimEnd());
  }
  return result.join("\n");
}

export function formatCard(city: City, current: CurrentWeather, unit: TemperatureUnit = "celsius"): string {
  const lines = [
    cityLabel(city),
    `${formatTemperature(current.temperature, unit)} (ощущается ${formatTemperature(current.feelsLike, unit)})`,
    current.description,
    `ветер ${formatWind(current.windSpeed, current.windDegrees)}`,
    `влажность ${current.humidity} %`,
  ];
  if (current.precipitation > 0) {
    lines.push(`осадки за час: ${formatPrecipitation(current.precipitation)}`);
  }
  return besideArt(weatherArt(current.conditionId), lines);
}

export abstract class ForecastFormatter {
  constructor(protected readonly unit: TemperatureUnit = "celsius") {}

  protected abstract formatDay(day: DayForecast): string;

  format(forecast: CityForecast): string {
    const lines = [cityLabel(forecast.city), ...forecast.days.map((day) => this.formatDay(day))];
    return lines.join("\n");
  }
}

export class CompactFormatter extends ForecastFormatter {
  protected formatDay(day: DayForecast): string {
    const range = `${formatTemperature(day.min, this.unit)} … ${formatTemperature(day.max, this.unit)}`;
    return `${day.date.slice(5)}  ${range}  ${day.description}`;
  }
}

export class DetailedFormatter extends ForecastFormatter {
  protected formatDay(day: DayForecast): string {
    const range = `${formatTemperature(day.min, this.unit)} … ${formatTemperature(day.max, this.unit)}`;
    return `${day.date}: ${day.description}, ${range}, осадки: ${formatPrecipitation(day.precipitation)}`;
  }

  override format(forecast: CityForecast): string {
    const text = super.format(forecast);
    const summary = summarize(forecast.days);
    if (summary === undefined) {
      return text;
    }
    const total =
      `Итого: от ${formatTemperature(summary.min, this.unit)} до ${formatTemperature(summary.max, this.unit)}` +
      `, осадки: ${formatPrecipitation(summary.totalPrecipitation)}` +
      `, дождливых дней: ${summary.rainyDays}` +
      `, теплее всего ${summary.warmestDate.slice(5)}`;
    return `${text}\n${total}`;
  }
}