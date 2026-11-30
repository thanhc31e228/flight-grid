import { useMemo } from "react";
import { Plane, Lock } from "lucide-react";
import type { GridFeature } from "../../features/grid/grid.types";
import RouteControls from "./RouteControls";
import GridRouteInput from "./GridRouteInput";
import { useAirCraftContext } from "../../context/MakerContext";

import { useUser } from "../../context/UserContext";

type Props = { gridIndex: Map<string, GridFeature> };

export default function MapControlPanel({ gridIndex }: Props) {
  const { aircrafts, selectedAircraftId } = useAirCraftContext();
  const selectedAircraft = useMemo(
    () => aircrafts.find((item) => item.id === selectedAircraftId) ?? null,
    [aircrafts, selectedAircraftId],
  );
  const { user } = useUser();
  const isOwner = !!user && selectedAircraft?.createdBy === user.userId;
  const pointCount = selectedAircraft?.points.length ?? 0;
  return (
    <aside className="relative flex w-full flex-col bg-white">
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-gray-200 px-3">
        <Plane size={16} className="text-gray-600" />
        <h2 className="text-sm font-semibold text-gray-800">
          Điều khiển đường bay
        </h2>
      </header>
      <section className="shrink-0 space-y-2 border-b border-gray-200 p-3">
        <p className="text-xs text-gray-500">Tốp đang chọn</p>
        <div className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full bg-gray-300"
            style={{ backgroundColor: selectedAircraft?.color }}
          />
          <span className="min-w-0 flex-1 truncate text-base font-semibold text-gray-900">
            {selectedAircraft?.id ?? "Chưa chọn Tốp"}
          </span>
          <span className="shrink-0 text-xs tabular-nums text-gray-500">
            {pointCount} tọa độ
          </span>
        </div>
        {selectedAircraft && (
          <div className="flex items-center gap-1.5 text-xs text-gray-500">
            {!isOwner && <Lock size={12} />}
            <span className="min-w-0 truncate">
              {selectedAircraft.createdByUsername || "Không rõ người tạo"}
            </span>
            <span className="ml-auto shrink-0">
              {isOwner ? "Của tôi" : "Chỉ xem"}
            </span>
          </div>
        )}
        <RouteControls />
      </section>
      <GridRouteInput gridIndex={gridIndex} />
    </aside>
  );
}
