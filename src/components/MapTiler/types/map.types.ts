import { AircraftStatus } from "../../../types/aircraft.type";

export type Point = {
  lng: number;
  lat: number;
  appearanceTime?: string;
  coordinateGridId?: string;
  azimuth?: string;
};

export type GridCell = {
  row: number;
  col: number;
};

export type AirCraft = {
  id: string;
  name?: string;
  color?: string;
  points: Point[];
  aircraftCode?: string;
  altitude?: string;
  appearanceTime?: string;
  speed?: number;
  createdBy: number;
  createdByUsername?: string;

  // Trạng thái theo dõi
  status?: AircraftStatus;
};
