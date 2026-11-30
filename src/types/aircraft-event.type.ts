import type { AirCraft, Point } from "../components/MapTiler/types/map.types";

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
      };
    }
  | {
      type: "UNDO_POINT";
      payload: {
        aircraftId: string;
      };
    }
  | {
      type: "CLEAR_POINTS";
      payload: {
        aircraftId: string;
      };
    }
  | {
      type: "REMOVE_AIRCRAFT";
      payload: {
        aircraftId: string;
      };
    }
  | {
      type: "UPDATE_AIRCRAFT";
      payload: {
        aircraftId: string;
        details: AirCraft;
      };
    }
  | {
      type: "UPDATE_SPEED";
      payload: {
        aircraftId: string;
        speed: number;
      };
    }
  | {
      type: "SET_ROUTE";
      payload: {
        aircraftId: string;
        points: Point[];
      };
    };

export type AircraftEvent = AircraftAction & {
  senderId: string;
};
