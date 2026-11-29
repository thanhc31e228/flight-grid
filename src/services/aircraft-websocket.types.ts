import { Point } from "maplibre-gl";
import { AirCraft } from "../components/MapTiler/types/map.types";

export type AircraftWebSocketEvent =
  | {
      type: "AIRCRAFT_CREATED";
      aircraft: AirCraft;
      userId?: string;
    }
  | {
      type: "WAYPOINT_ADDED";
      aircraftId: string;
      point: Point;
      userId?: string;
    }
  | {
      type: "ROUTE_UPDATED";
      aircraftId: string;
      points: Point[];
      userId?: string;
    }
  | {
      type: "AIRCRAFT_DELETED";
      aircraftId: string;
      userId?: string;
    };
