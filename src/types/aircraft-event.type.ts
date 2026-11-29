import { AirCraft, Point } from "../components/MapTiler/types/map.types";

export type AircraftEvent =
  | {
      type: "ADD_AIRCRAFT";
      senderId: string;
      payload: AirCraft;
    }
  | {
      type: "ADD_POINT";
      senderId: string;
      payload: {
        aircraftId: string;
        point: Point;
      };
    };
