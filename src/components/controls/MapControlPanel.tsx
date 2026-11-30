import type { GridFeature } from "../../features/grid/grid.types";
import GridRouteInput from "./GridRouteInput";

type Props = { gridIndex: Map<string, GridFeature> };

export default function MapControlPanel({ gridIndex }: Props) {
  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-white">
      <GridRouteInput gridIndex={gridIndex} />
    </div>
  );
}
