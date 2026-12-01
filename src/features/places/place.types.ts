export interface Place {
  id: string;
  name: string;
  phone: string;
  lat: number;
  lng: number;
}

export type CreatePlaceRequest = Omit<Place, "id">;

export type PlaceAction =
  | {
      type: "ADD_PLACE";
      payload: Place;
    }
  | {
      type: "DELETE_PLACE";
      payload: {
        placeId: string;
      };
    };

export type PlaceEvent = PlaceAction & {
  userId: number;
  timestamp: number;
};
