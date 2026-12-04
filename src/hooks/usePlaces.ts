import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type {
  Place,
  CreatePlaceRequest,
  UpdatePlaceRequest,
} from "../features/places/place.types";

import { useUser } from "../context/UserContext";
import { placeService } from "../services/places/place.service";

export function usePlaces() {
  const { user } = useUser();

  const userId = user?.userId;

  const [showPlace, setShowPlace] = useState(true);

  const [places, setPlaces] = useState<Place[]>([]);

  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(false);

  const [error, setError] = useState("");

  const requestVersion = useRef(0);

  // ==================== SELECTED PLACE ====================

  const placeSelected = useMemo(() => {
    return places.find((place) => place.id === selectedPlaceId) ?? null;
  }, [places, selectedPlaceId]);

  const setPlaceSelected = useCallback((place: Place | null) => {
    setSelectedPlaceId(place?.id ?? null);
  }, []);

  // ==================== LAYER VISIBILITY ====================

  const togglePlace = useCallback(() => {
    setShowPlace((prev) => !prev);
  }, []);

  // ==================== LOAD ====================

  const loadPlaces = useCallback(async () => {
    if (!userId) return;

    const version = ++requestVersion.current;

    setIsLoading(true);
    setError("");

    try {
      const result = await placeService.getAllPlaces();

      if (version !== requestVersion.current) return;

      setPlaces([...result].sort((a, b) => a.name.localeCompare(b.name, "vi")));

      setSelectedPlaceId((currentId) => {
        if (
          currentId &&
          !result.some((place: Place) => place.id === currentId)
        ) {
          return null;
        }

        return currentId;
      });
    } catch (error) {
      if (version !== requestVersion.current) return;

      setError(
        error instanceof Error
          ? error.message
          : "Không thể tải danh sách địa điểm",
      );
    } finally {
      if (version === requestVersion.current) {
        setIsLoading(false);
      }
    }
  }, [userId]);

  // ==================== INITIAL LOAD ====================

  useEffect(() => {
    setPlaces([]);
    setSelectedPlaceId(null);
    setError("");
    setIsLoading(false);

    if (userId) {
      void loadPlaces();
    }

    return () => {
      requestVersion.current++;
    };
  }, [userId, loadPlaces]);

  // ==================== ADD PLACE ====================

  const addPlace = useCallback(
    async (data: CreatePlaceRequest): Promise<Place> => {
      if (!userId) {
        throw new Error("Bạn chưa đăng nhập");
      }

      const place = await placeService.addPlace(data);

      setPlaces((previous) => {
        const next = previous.filter((item) => item.id !== place.id);

        return [...next, place].sort((a, b) =>
          a.name.localeCompare(b.name, "vi"),
        );
      });

      // Đồng bộ lại dữ liệu từ server
      void loadPlaces();

      return place;
    },
    [userId, loadPlaces],
  );

  // ==================== UPDATE PLACE ====================

  const updatePlace = useCallback(
    async (id: string, data: UpdatePlaceRequest): Promise<Place> => {
      if (!userId) {
        throw new Error("Bạn chưa đăng nhập");
      }

      if (!id) {
        throw new Error("ID địa điểm không hợp lệ");
      }

      // Gọi API cập nhật địa điểm
      const updatedPlace = await placeService.updatePlace(id, data);

      // Cập nhật trực tiếp vào state
      setPlaces((previous) =>
        previous
          .map((place) => (place.id === id ? updatedPlace : place))
          .sort((a, b) => a.name.localeCompare(b.name, "vi")),
      );

      // Đồng bộ lại dữ liệu từ server
      void loadPlaces();

      return updatedPlace;
    },
    [userId, loadPlaces],
  );

  // ==================== DELETE PLACE ====================

  const removePlace = useCallback(
    async (id: string): Promise<void> => {
      if (!userId) {
        throw new Error("Bạn chưa đăng nhập");
      }

      await placeService.deletePlace(id);

      setPlaces((previous) => previous.filter((place) => place.id !== id));

      setSelectedPlaceId((currentId) => (currentId === id ? null : currentId));

      void loadPlaces();
    },
    [userId, loadPlaces],
  );

  // ==================== GET BY ID ====================

  const getPlaceById = useCallback(
    (id: string) => {
      return places.find((place) => place.id === id);
    },
    [places],
  );

  // ==================== RETURN ====================

  return {
    places,
    placeSelected,
    selectedPlaceId,

    setPlaceSelected,
    setSelectedPlaceId,

    // CRUD
    addPlace,
    updatePlace,
    removePlace,
    getPlaceById,
    loadPlaces,

    // Layer visibility
    showPlace,
    setShowPlace,
    togglePlace,

    // Request state
    isLoading,
    error,
  };
}
