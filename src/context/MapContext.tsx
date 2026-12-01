import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

import { useMap } from "../hooks/useMap";
import { MAP_CONFIG } from "../config/map.config";
import {
  getBaseCoordinates,
  setBaseCoordinates as saveBaseCoordinates,
} from "../utils/map.storage";
import { loadMapStyleId, type MapStyleId } from "../features/map/baseMaps";
import { Place } from "../features/places/place.types";

export type GridSType = {
  lat: number;
  lng: number;
  id: string;
};

type Coordinates = [lng: number, lat: number];

interface MapContextType {
  gridSelected: GridSType | undefined;
  commitGridSelected: (grid: GridSType) => void;
  placeSelected: Place | null;
  setPlaceSelected: (place: Place | null) => void;
  // Base map style
  mapStyleId: MapStyleId;
  setMapStyleId: (id: MapStyleId) => void;

  // Layer visibility
  showAzimuth: boolean;
  showPlace: boolean;
  setShowAzimuth: React.Dispatch<React.SetStateAction<boolean>>;
  toggleAzimuth: () => void;
  togglePlace: () => void;

  // Base coordinates
  setBaseCoordinates: (coordinates: Coordinates) => void;
  baseCoordinates: Coordinates;

  //range
  range: number;
  setRange: (range: number) => void;
}

const MapContext = createContext<MapContextType | undefined>(undefined);

export default function MapProvider({ children }: { children: ReactNode }) {
  const { gridSelected, commitGridSelected } = useMap();
  const [placeSelected, setPlaceSelected] = useState<Place | null>(null);
  // ================= BASE MAP =================
  // Khởi tạo từ localStorage (chưa có thì loadMapStyleId tự ghi giá trị mặc định)
  const [mapStyleId, setMapStyleIdState] = useState<MapStyleId>(loadMapStyleId);
  const [range, setRange] = useState<number>(MAP_CONFIG.RANGE_M_37);
  // ================= LAYER VISIBILITY =================
  const [showAzimuth, setShowAzimuth] = useState(true);
  const [showPlace, setShowPlace] = useState(true);

  // Đổi style và lưu vào localStorage
  const setMapStyleId = useCallback((id: MapStyleId) => {
    localStorage.setItem(MAP_CONFIG.STORAGE_KEY, id);
    setMapStyleIdState(id);
  }, []);
  // ================= BASE COORDINATES =================
  const [baseCoordinates, setBaseCoordinatesState] =
    useState<Coordinates>(getBaseCoordinates);
  // ================= UPDATE COORDINATES =================
  const setBaseCoordinates = useCallback((coordinates: Coordinates) => {
    const next: Coordinates = [...coordinates];

    setBaseCoordinatesState(next);
    saveBaseCoordinates(next);
  }, []);

  // ================= TOGGLE AZIMUTH =================
  const toggleAzimuth = useCallback(() => {
    setShowAzimuth((prev) => !prev);
  }, []);

  // ================= TOGGLE PLACE =================
  const togglePlace = useCallback(() => {
    setShowPlace((prev) => !prev);
  }, []);

  // ================= CONTEXT VALUE =================
  const value = useMemo<MapContextType>(
    () => ({
      gridSelected,
      commitGridSelected,

      range,
      setRange,

      placeSelected,
      setPlaceSelected,

      mapStyleId,
      setMapStyleId,

      showAzimuth,
      showPlace,
      setShowAzimuth,
      toggleAzimuth,
      togglePlace,

      baseCoordinates,
      setBaseCoordinates,
    }),
    [
      gridSelected,
      commitGridSelected,

      range,
      setRange,

      placeSelected,
      setPlaceSelected,

      mapStyleId,
      setMapStyleId,

      showAzimuth,
      showPlace,
      setShowAzimuth,
      toggleAzimuth,
      togglePlace,

      baseCoordinates,
      setBaseCoordinates,
    ],
  );
  return <MapContext.Provider value={value}>{children}</MapContext.Provider>;
}

export function useMapContext() {
  const context = useContext(MapContext);

  if (!context) {
    throw new Error("useMapContext must be used inside MapProvider");
  }

  return context;
}
