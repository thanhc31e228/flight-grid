const STORAGE_KEY = "flight-grid.server-host";

export const DEFAULT_SERVER_HOST = "127.0.0.1";

export function isValidIPv4(value: string): boolean {
  const parts = value.trim().split(".");

  return (
    parts.length === 4 &&
    parts.every(
      (part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255,
    )
  );
}

export function getServerHost(): string {
  const saved = localStorage.getItem(STORAGE_KEY);

  return saved && isValidIPv4(saved) ? saved : DEFAULT_SERVER_HOST;
}

export function setServerHost(host: string): void {
  const value = host.trim();

  if (!isValidIPv4(value)) {
    throw new Error("Địa chỉ IPv4 không hợp lệ");
  }

  localStorage.setItem(STORAGE_KEY, value);
}

export function getBackendUrl(): string {
  return `http://${getServerHost()}:8080`;
}

export function getMapServerUrl(): string {
  return `http://${getServerHost()}:8081`;
}

export function getWebSocketUrl(): string {
  return `${getBackendUrl()}/ws`;
}
