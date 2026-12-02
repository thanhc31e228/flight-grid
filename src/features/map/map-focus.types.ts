export type MapFocusTarget =
  | {
      type: "focus";
      lat: number;
      lng: number;
      nonce: number;
      toggle?: boolean;
    }
  | {
      type: "restore";
      nonce: number;
    };
