import { useEffect, useRef } from "react";

import { aircraftService } from "../services/aircraft.service";
import { AirCraft, Point } from "../components/MapTiler/types/map.types";

type Props = {
  onAddAircraft: (aircraft: AirCraft) => void;
  onAddPoint: (aircraftId: string, point: Point) => void;
};

export function useAircraftSocket({ onAddAircraft, onAddPoint }: Props) {
  const callbacksRef = useRef({
    onAddAircraft,
    onAddPoint,
  });

  useEffect(() => {
    callbacksRef.current = {
      onAddAircraft,
      onAddPoint,
    };
  }, [onAddAircraft, onAddPoint]);

  useEffect(() => {
    aircraftService.connect((event) => {
      switch (event.type) {
        case "ADD_AIRCRAFT":
          callbacksRef.current.onAddAircraft(event.payload);
          break;

        case "ADD_POINT":
          callbacksRef.current.onAddPoint(
            event.payload.aircraftId,
            event.payload.point,
          );
          break;
      }
    });

    return () => {
      aircraftService.disconnect();
    };
  }, []);
}
