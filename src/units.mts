// Часть 1 (урок 1). Единицы измерения и разбор ввода.
import type { Compass, Coordinates, TemperatureUnit } from "./types.mts";

export function assertNever(value: never): never {
  throw new Error(`Необработанное значение: ${String(value)}`);
}

export function convertTemperature(celsius: number, unit: TemperatureUnit): number {
  switch (unit) {
    case "celsius":
      return celsius;
    case "fahrenheit":
      return (celsius * 9) / 5 + 32;
    default:
      return assertNever(unit);
  }
}

export function formatTemperature(celsius: number, unit: TemperatureUnit = "celsius"): string {
  if (Number.isNaN(celsius)) {
    return "нет данных";
  }
  const rounded = Math.round(convertTemperature(celsius, unit));
  const value = rounded === 0 ? 0 : rounded; // убираем «минус ноль»
  const sign = value > 0 ? "+" : "";
  const symbol = unit === "celsius" ? "°C" : "°F";
  return `${sign}${value} ${symbol}`;
}

export function formatPrecipitation(mm: number | null | undefined): string {
  if (mm === null || mm === undefined || Number.isNaN(mm)) {
    return "нет данных";
  }
  if (mm === 0) {
    return "без осадков";
  }
  return `${mm} мм`;
}

export function windDirection(degrees: number): Compass {
  const directions: Compass[] = ["С", "СВ", "В", "ЮВ", "Ю", "ЮЗ", "З", "СЗ"];
  const angle = ((degrees % 360) + 360) % 360;
  const sector = Math.round(angle / 45) % 8;
  return directions[sector] as Compass;
}

export function formatWind(speed: number, degrees: number): string {
  const rounded = Math.round(speed);
  if (rounded === 0) {
    return "штиль";
  }
  return `${rounded} м/с, ${windDirection(degrees)}`;
}

export function conditionIcon(id: number): string {
  if (id === 800) {
    return "☀";
  }
  switch (Math.floor(id / 100)) {
    case 2:
      return "⚡";
    case 3:
      return "💧";
    case 5:
      return "☔";
    case 6:
      return "❄";
    case 7:
      return "🌫";
    case 8:
      return "☁";
    default:
      return "?";
  }
}

export function parseCoordinate(input: string, kind: "latitude" | "longitude"): number | undefined {
  const text = input.trim().replace(",", ".");
  if (text === "") {
    return undefined;
  }
  const value = Number(text);
  if (Number.isNaN(value)) {
    return undefined;
  }
  const limit = kind === "latitude" ? 90 : 180;
  if (value < -limit || value > limit) {
    return undefined;
  }
  return value;
}

export function parseCoordinates(latitude: string, longitude: string): Coordinates | undefined {
  const lat = parseCoordinate(latitude, "latitude");
  const lon = parseCoordinate(longitude, "longitude");
  if (lat === undefined || lon === undefined) {
    return undefined;
  }
  return [lat, lon];
}