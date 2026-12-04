export interface Place {
  id: string;
  name: string;
  phone: string;
  lat: number;
  lng: number;
  locationName: string; //tên địa điểm
  commander: string; // người chỉ huy
}

// Thêm địa điểm: không truyền id

// Cập nhật địa điểm: không cho thay đổi id
export type UpdatePlaceRequest = Omit<Place, "id">;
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
