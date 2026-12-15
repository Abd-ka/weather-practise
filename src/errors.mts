// Часть 4 (урок 4). Свои классы ошибок.

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
  ) {
    super(`HTTP ${status}`);
    this.name = "HttpError";
  }
}

export class CityNotFoundError extends Error {
  constructor(readonly query: string) {
    super(`Город «${query}» не найден`);
    this.name = "CityNotFoundError";
  }
}

export function describeError(error: unknown): string {
  if (error instanceof CityNotFoundError) {
    return error.message;
  }
  if (error instanceof HttpError) {
    if (error.status === 401) {
      return "API-ключ неверный или ещё не активирован (401)";
    }
    if (error.status === 429) {
      return "Превышен лимит запросов (429)";
    }
    if (error.status >= 500 && error.status <= 599) {
      return `Сервис погоды недоступен (${error.status})`;
    }
    return `Запрос отклонён (${error.status})`;
  }
  if (error instanceof TypeError) {
    return "Нет соединения с сервисом погоды";
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}