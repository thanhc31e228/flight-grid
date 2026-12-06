export interface NetworkInterface {
  name: string;
  address: string;
}

declare global {
  interface Window {
    flightGridNetwork?: {
      getLocalIPv4: () => Promise<NetworkInterface[]>;
    };
  }
}

export {};
