import type { Map as MapLibreMap } from "maplibre-gl";

import { CENTER } from "../../MapTiler/map.constants";
import type { AirCraft } from "../../MapTiler/types/map.types";
import type { LngLat } from "./constants";
import { createAnchorMarker, escapeHtml } from "./helpers";
import {
  applyHover,
  firstWaypointMarkers,
  hoverState,
  resetAppliedLabelHover,
  setHover,
  syncLabelHighlight,
} from "./index";
import {
  DEFAULT_TIME_OPTIONS,
  getExercisePointTime,
  WaypointTimeOptions,
} from "./waypoint-time";

const latestAircraftData = new Map<string, AirCraft>();

const TEXT_OUTLINE = `
  text-shadow:
    -1px -1px 0 #fff,
     1px -1px 0 #fff,
    -1px  1px 0 #fff,
     1px  1px 0 #fff,
     0px  2px 3px rgba(0, 0, 0, 0.15);
`;

export function buildFirstWaypointHtml(
  aircraft: AirCraft,
  firstPoint: AirCraft["points"][number],
  direction: "left" | "right",
  options: WaypointTimeOptions = DEFAULT_TIME_OPTIONS,
) {
  const displayTime =
    options.mode === "exercise"
      ? getExercisePointTime(aircraft.id, 0, options)
      : (firstPoint.appearanceTime ?? "");

  const color = escapeHtml(aircraft.color);
  const isRight = direction === "right";

  const boxSide = isRight ? "left:8px;" : "right:8px;";
  const timeSide = isRight ? "right:7px;" : "left:7px;";
  const flexDir = isRight ? "row-reverse" : "row";

  const bracket = isRight ? "(" : ")";

  const bracketMargin = isRight
    ? "margin-left:-8px; margin-right:-2px;"
    : "margin-left:-2px; margin-right:-8px;";

  const bracketHtml = `
    <span style="
      display:inline-block;
      font-size:27px;
      font-weight:400;
      line-height:0.8;
      ${bracketMargin}
    ">${bracket}</span>
  `;

  const idHtml = escapeHtml(aircraft.id);

  const idWithBracket = isRight
    ? `${bracketHtml}${idHtml}`
    : `${idHtml}${bracketHtml}`;

  return `
    <!-- LABEL CHÍNH -->
    <div data-hit style="
      position:absolute;
      ${boxSide}
      top:0;

      transform:translateY(-50%)
        scale(var(--label-scale, 1));

      transform-origin:${isRight ? "left" : "right"} center;

      display:flex;
      flex-direction:${flexDir};
      align-items:center;
      gap:6px;

      padding:4px 0;

      white-space:nowrap;
      pointer-events:auto;
      cursor:pointer;
      user-select:none;

      color:${color};

      font-family:Arial, sans-serif;
      font-variant-numeric:tabular-nums;

      ${TEXT_OUTLINE}
    ">

      <!-- SỐ TỐP -->
      <span style="
        display:inline-flex;
        align-items:center;
        flex-shrink:0;

        font-size:18px;
        font-weight:800;
        letter-spacing:0.5px;
        line-height:1;

        position:relative;
      ">
        ${idWithBracket}
      </span>

      <!-- SỐ LƯỢNG - KIỂU LOẠI / ĐỘ CAO -->
      <div style="
        display:grid;
        grid-template-rows:auto 2px auto;

        min-width:68px;

        align-items:center;
        text-align:center;

        font-size:14px;
        font-weight:700;
        line-height:1.2;
        letter-spacing:0.7px;

        gap:3px;
      ">

        <!-- SỐ LƯỢNG - KIỂU LOẠI -->
        <span style="
          padding:0 5px;
        ">
          ${escapeHtml(aircraft.aircraftCode)}
        </span>

        <!-- ĐƯỜNG PHÂN CÁCH -->
        <span style="
          display:block;
          width:100%;
          height:2px;

          background:${color};
          border-radius:1px;

          box-shadow:0 0 0 1px rgba(255,255,255,0.85);
        "></span>

        <!-- ĐỘ CAO -->
        <span style="
          padding:0 5px;
        ">
          ${escapeHtml(aircraft.altitude)}
        </span>

      </div>
    </div>

    <!-- THỜI GIAN XUẤT HIỆN -->
    <span data-hit style="
      position:absolute;
      ${timeSide}
      bottom:7px;

      transform:scale(var(--label-scale, 1));

      transform-origin:${isRight ? "right" : "left"} bottom;

      padding:2px 4px;

      white-space:nowrap;
      pointer-events:auto;
      cursor:pointer;
      user-select:none;

      color:${color};

      font-family:Arial, sans-serif;
      font-variant-numeric:tabular-nums;

      font-size:13px;
      font-weight:700;
      letter-spacing:0.5px;
      line-height:1;

      ${TEXT_OUTLINE}
    ">
      ${escapeHtml(displayTime)}
    </span>
  `;
}

/** Aircraft nằm bên phải tâm bản đồ thì label mở sang phải, ngược lại sang trái. */
export function getAircraftLabelDirection(
  aircraftLng: number,
): "left" | "right" {
  return aircraftLng >= CENTER[0] ? "right" : "left";
}

export function updateFirstWaypointLabels(
  map: MapLibreMap,
  aircrafts: AirCraft[],
  setAircraftSelected: (aircraftSelected: AirCraft | null) => void,
  options: WaypointTimeOptions = DEFAULT_TIME_OPTIONS,
) {
  aircrafts.forEach((aircraft) => {
    latestAircraftData.set(aircraft.id, aircraft);
  });

  const aircraftsWithPoints = aircrafts.filter(
    (aircraft) => aircraft.points.length > 0,
  );

  const activeIds = new Set(aircraftsWithPoints.map((aircraft) => aircraft.id));

  // Xóa label của aircraft không còn tồn tại
  firstWaypointMarkers.forEach((marker, id) => {
    if (activeIds.has(id)) return;

    marker.remove();
    firstWaypointMarkers.delete(id);
    latestAircraftData.delete(id);

    if (hoverState.pinned === id) {
      hoverState.pinned = null;
      applyHover(map);
    }
    if (hoverState.label === id) setHover(map, "label", null);
    if (hoverState.line === id) setHover(map, "line", null);
  });

  aircraftsWithPoints.forEach((aircraft) => {
    const firstPoint = aircraft.points[0];
    const lngLat: LngLat = [firstPoint.lng, firstPoint.lat];

    let marker = firstWaypointMarkers.get(aircraft.id);

    if (!marker) {
      marker = createAnchorMarker(map, lngLat);

      const element = marker.getElement();
      // thiết lập label hiển thị khi hover vào point
      element.addEventListener("mouseenter", () =>
        setHover(map, "label", aircraft.id),
      );
      element.addEventListener("mouseleave", () =>
        setHover(map, "label", null),
      );
      // Click vào first waypoint label
      element.addEventListener("click", (event) => {
        const target = event.target as HTMLElement;

        if (!target.closest("[data-hit]")) return;

        event.stopPropagation();

        const latestAircraft = latestAircraftData.get(aircraft.id);

        if (!latestAircraft) return;

        // togglePinned(map, aircraft.id);
        // sự kiện khi click vào cái label của point đầu tiên
        setAircraftSelected(aircraft);
        // handleFirstWaypointClick(latestAircraft);
      });
      firstWaypointMarkers.set(aircraft.id, marker);
    }

    marker.setLngLat(lngLat);

    const html = buildFirstWaypointHtml(
      aircraft,
      firstPoint,
      getAircraftLabelDirection(firstPoint.lng),
      options,
    );
    const element = marker.getElement();
    // Chỉ rebuild DOM khi nội dung label thay đổi.
    if (element.dataset.labelHtml !== html) {
      element.innerHTML = html;
      element.dataset.labelHtml = html;
    }
  });

  syncLabelHighlight(true);
}

export function clearFirstWaypointLabels() {
  firstWaypointMarkers.forEach((marker) => marker.remove());
  firstWaypointMarkers.clear();

  resetAppliedLabelHover();
}
