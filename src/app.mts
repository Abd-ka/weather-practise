// Часть 5. Консольное приложение: разбор команд и их выполнение.
import { loadMany } from "./api.mts";
import { describeError } from "./errors.mts";
import { addCity, cityLabel, rankByTemperature, removeCity, sameCity } from "./forecast.mts";
import { CompactFormatter, DetailedFormatter, formatCard, formatCurrent } from "./formatters.mts";
import type { City, CityWeather, Command, TemperatureUnit, WeatherProvider } from "./types.mts";
import { assertNever, formatTemperature, parseCoordinates } from "./units.mts";

export const DEFAULT_DAYS = 3;
export const MAX_DAYS = 5;

export const EMPTY_LIST_TEXT = "Список пуст. Добавьте город: add Москва";

export const HELP_TEXT = [
  "Команды:",
  "  add <город>       добавить город в список",
  "  remove <город>    убрать город из списка",
  "  list              показать список городов",
  "  show              погода сейчас во всех городах списка",
  "  top               рейтинг городов списка: где сейчас теплее",
  "  forecast [дней]   краткий прогноз по всем городам (1–5 дней, по умолчанию 3)",
  "  city <город>      погода сейчас и подробный прогноз для любого города",
  "  at <шир> <долг>   то же по координатам",
  "  units c|f         градусы Цельсия или Фаренгейта",
  "  help              эта справка",
  "  exit              выход",
].join("\n");

export function parseCommand(line: string): Command {
  const trimmed = line.trim();
  if (trimmed === "") {
    return { type: "empty" };
  }
  const [first = "", ...args] = trimmed.split(/\s+/);
  const name = first.toLowerCase();
  const argument = args.join(" ");

  switch (name) {
    case "add":
    case "remove":
    case "city":
      if (argument === "") {
        return { type: "invalid", message: `Укажите название города: ${name} Москва` };
      }
      return { type: name, name: argument };
    case "list":
      return { type: "list" };
    case "show":
      return { type: "show" };
    case "top":
      return { type: "top" };
    case "help":
      return { type: "help" };
    case "exit":
      return { type: "exit" };
    case "forecast": {
      if (args.length === 0) {
        return { type: "forecast", days: DEFAULT_DAYS };
      }
      const raw = args[0] ?? "";
      const days = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
      if (!(days >= 1 && days <= MAX_DAYS)) {
        return { type: "invalid", message: `Число дней — целое от 1 до ${MAX_DAYS}: forecast 3` };
      }
      return { type: "forecast", days };
    }
    case "units": {
      const unit = (args[0] ?? "").toLowerCase();
      if (unit === "c" || unit === "celsius") {
        return { type: "units", unit: "celsius" };
      }
      if (unit === "f" || unit === "fahrenheit") {
        return { type: "units", unit: "fahrenheit" };
      }
      return { type: "invalid", message: "Укажите единицы: units c (Цельсий) или units f (Фаренгейт)" };
    }
    case "at": {
      const coordinates = parseCoordinates(args[0] ?? "", args[1] ?? "");
      if (coordinates === undefined) {
        return {
          type: "invalid",
          message: "Укажите координаты: at <широта> <долгота>, например at 55.75 37.62 (широта −90…90, долгота −180…180)",
        };
      }
      return { type: "at", coordinates };
    }
    default:
      return { type: "unknown", input: trimmed };
  }
}

export class WeatherApp {
  private list: City[];
  private temperatureUnit: TemperatureUnit = "celsius";

  constructor(
    private readonly provider: WeatherProvider,
    cities: readonly City[] = [],
  ) {
    this.list = [...cities];
  }

  get cities(): City[] {
    return [...this.list];
  }

  get unit(): TemperatureUnit {
    return this.temperatureUnit;
  }

  async execute(command: Command): Promise<string> {
    try {
      switch (command.type) {
        case "add":
          return await this.add(command.name);
        case "remove":
          return this.remove(command.name);
        case "list":
          return this.showList();
        case "show":
          return await this.show();
        case "top":
          return await this.top();
        case "forecast":
          return await this.forecast(command.days);
        case "city":
          return await this.report(await this.provider.findCity(command.name));
        case "at": {
          const [latitude, longitude] = command.coordinates;
          return await this.report({ name: `${latitude}, ${longitude}`, latitude, longitude });
        }
        case "units":
          return this.setUnit(command.unit);
        case "help":
          return HELP_TEXT;
        case "exit":
          return "До встречи!";
        case "empty":
          return "";
        case "invalid":
          return command.message;
        case "unknown":
          return `Неизвестная команда: ${command.input}. Список команд: help`;
        default:
          return assertNever(command);
      }
    } catch (error) {
      return describeError(error);
    }
  }

  private async add(name: string): Promise<string> {
    const city = await this.provider.findCity(name);
    if (this.list.some((item) => sameCity(item, city))) {
      return `Уже в списке: ${cityLabel(city)}`;
    }
    this.list = addCity(this.list, city);
    return `Добавлен: ${cityLabel(city)}`;
  }

  private remove(name: string): string {
    const key = name.trim().toLowerCase();
    const found = this.list.find((item) => item.name.trim().toLowerCase() === key);
    if (found === undefined) {
      return `Нет в списке: ${name}`;
    }
    this.list = removeCity(this.list, name);
    return `Удалён: ${found.name}`;
  }

  private showList(): string {
    if (this.list.length === 0) {
      return EMPTY_LIST_TEXT;
    }
    return this.list.map((city, index) => `${index + 1}. ${cityLabel(city)}`).join("\n");
  }

  private async show(): Promise<string> {
    if (this.list.length === 0) {
      return EMPTY_LIST_TEXT;
    }
    const results = await loadMany(this.list, (city) => this.provider.getCurrent(city));
    return results
      .map((result) =>
        result.status === "ok"
          ? `${cityLabel(result.city)}: ${formatCurrent(result.value, this.temperatureUnit)}`
          : `${cityLabel(result.city)}: ${describeError(result.error)}`,
      )
      .join("\n");
  }

  private async top(): Promise<string> {
    if (this.list.length === 0) {
      return EMPTY_LIST_TEXT;
    }
    const results = await loadMany(this.list, (city) => this.provider.getCurrent(city));
    const loaded: CityWeather[] = [];
    const failed: string[] = [];
    for (const result of results) {
      if (result.status === "ok") {
        loaded.push({ city: result.city, current: result.value });
      } else {
        failed.push(`${result.city.name}: ${describeError(result.error)}`);
      }
    }
    const ranking = rankByTemperature(loaded).map(
      (item, index) =>
        `${index + 1}. ${item.city.name}  ${formatTemperature(item.current.temperature, this.temperatureUnit)}`,
    );
    return [...ranking, ...failed].join("\n");
  }

  private async forecast(days: number): Promise<string> {
    if (this.list.length === 0) {
      return EMPTY_LIST_TEXT;
    }
    const results = await loadMany(this.list, (city) => this.provider.getForecast(city));
    const formatter = new CompactFormatter(this.temperatureUnit);
    return results
      .map((result) =>
        result.status === "ok"
          ? formatter.format({ city: result.city, days: result.value.slice(0, days) })
          : `${cityLabel(result.city)}: ${describeError(result.error)}`,
      )
      .join("\n\n");
  }

  private async report(city: City): Promise<string> {
    const [current, days] = await Promise.all([this.provider.getCurrent(city), this.provider.getForecast(city)]);
    const card = formatCard(city, current, this.temperatureUnit);
    const forecast = new DetailedFormatter(this.temperatureUnit).format({ city, days });
    return `${card}\n\n${forecast}`;
  }

  private setUnit(unit: TemperatureUnit): string {
    this.temperatureUnit = unit;
    return `Единицы: ${unit === "celsius" ? "°C" : "°F"}`;
  }
}