import type { AirCraft, Point } from "./aircraft.type";

export type AircraftAction =
  | {
      type: "ADD_AIRCRAFT";
      payload: AirCraft;
    }
  | {
      type: "ADD_POINT";
      payload: {
        aircraftId: string;
        point: Point;
        speed?: number;
      };
    }
  | {
      type: "UNDO_POINT";
      payload: {
        aircraftId: string;
        speed?: number;
      };
    }
  | {
      type: "DELETE_POINT";
      payload: {
        aircraftId: string;
        pointIndex: number;
        speed?: number;
      };
    }
  | {
      type: "CLEAR_POINTS";
      payload: {
        aircraftId: string;
        speed?: number;
      };
    }
  | {
      type: "DELETE_AIRCRAFT";
      payload: {
        aircraftId: string;
      };
    }
  | {
      type: "UPDATE_SPEED";
      payload: {
        aircraftId: string;
        speed: number;
      };
    };

export type AircraftEvent = AircraftAction & {
  userId: number;
  timestamp: number;
};
