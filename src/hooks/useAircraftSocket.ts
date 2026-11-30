import { useEffect, useRef } from "react";

import { aircraftService } from "../services/aircraft/aircraft.service";

import type { AircraftAction } from "../types/aircraft-event.type";

type Props = {
  userId: number | undefined;
  onAction: (action: AircraftAction) => void;
};

export function useAircraftSocket({ userId, onAction }: Props) {
  const onActionRef = useRef(onAction);

  useEffect(() => {
    onActionRef.current = onAction;
  }, [onAction]);

  useEffect(() => {
    // Chưa đăng nhập thì không kết nối
    if (userId == null) return;

    aircraftService.connect((event) => {
      // Chỉ cập nhật local state
      onActionRef.current(event);
    });

    return () => {
      aircraftService.disconnect();
    };
  }, [userId]);
}
