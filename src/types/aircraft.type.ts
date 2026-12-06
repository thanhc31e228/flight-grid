export type Point = {
  lng: number;
  lat: number;
  appearanceTime?: string;
  coordinateGridId?: string;
};
export type AircraftStatus = "ACTIVE" | "LOST";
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
  status?: AircraftStatus;
  createdByUsername?: string;
};

export type CreateAircraftRequest = Omit<
  AirCraft,
  "createdBy" | "createdByUsername"
>;
