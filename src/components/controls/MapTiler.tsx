import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import MapView from "../map/MapView";
import MapControlPanel from "./MapControlPanel";

import { createLevel3Index } from "../../features/grid/grid.index";

// import "../styles/map.css";

import type { GridCell } from "../MapTiler/types/map.types";
import { useActiveAircrafts } from "../../hooks/useActiveAircrafts";
import { useExerciseContext } from "../../context/ExerciseContext";
import ModeTabs from "./ModeTabs";
import MeasurementBar from "./MeasurementBar";
import { setPick, usePick } from "../MapTiler/utils/pick.store";
import { SIDE_CONFIG, type AircraftSide } from "./factory/aircraft.factory";
import NewAircraftForm from "./NewAircraftForm";
import { Place } from "../../features/places/place.types";
import SettingsPage from "../settings/SettingsPage";
import { usePlaceContext } from "../../context/PlaceContext";
import LayerToggleMenu, { LayerVisibility } from "../map/MapLayersMenu";
import MapTools, { FocusMode } from "./MapTools";
import SystemOverview from "./SystemOverview";
import { useMapContext } from "../../context/MapContext";
import PlaceInfoPanel from "./PlaceInfoPanel";
import { MapFocusTarget } from "../../features/map/map-focus.types";
import { AppMode, useAppMode } from "../AppModeContext";
import ExerciseWatermark from "./ExerciseWatermark";

export default function MapTiler() {
  const {
    aircrafts,
    selectedAircraftId,
    setSelectedAircraftId,
    undoPoint,
    aircraftSelected,
  } = useActiveAircrafts();
  const { appMode, setAppMode } = useAppMode();
  const { isRecording } = useExerciseContext();
  // Máy bay đang được chọn
  // Danh sách tọa độ mặc định
  // Danh sách địa điểm
  // const { places, placeSelected } = usePlaceContext();
  const { baseCoordinates } = useMapContext();

  // Đóng/mở panel địa điểm

  // Yêu cầu bay tới 1 địa điểm. nonce đổi mỗi lần bấm để bấm lại cùng 1 chỗ vẫn chạy
  const [focusTarget, setFocusTarget] = useState<MapFocusTarget | null>(null);

  const [focusMode, setFocusMode] = useState<FocusMode>(null);
  const restoreFocus = () => {
    setFocusMode(null);

    setFocusTarget({
      type: "restore",
      nonce: Date.now(),
    });
  };
  const handleFocusPlace = useCallback((place: Place) => {
    setFocusMode(null);

    setFocusTarget({
      type: "focus",
      lat: place.lat,
      lng: place.lng,
      nonce: Date.now(),
      toggle: false,
    });
  }, []);
  const DEFAULT_GRID_LABELS = [
    "47",
    "46",
    "48",
    "42",
    "41",
    "44",
    "40",
    "49",
    "45",
    "43",
    "17",
    "16",
    "18",
    "12",
    "11",
    "14",
    "10",
    "19",
    "15",
    "13",
    "97",
    "96",
    "98",
    "92",
    "91",
    "94",
    "90",
    "99",
    "95",
    "93",
    "37",
    "36",
    "38",
    "35",
    "31",
    "34",
    "30",
    "39",
    "354",
    "33",
    "67",
    "66",
    "68",
    "62",
    "61",
    "64",
    "60",
    "69",
    "65",
    "63",
    "07",
    "06",
    "08",
    "02",
    "01",
    "04",
    "00",
    "09",
    "05",
    "03",
    "87",
    "86",
    "88",
    "82",
    "81",
    "84",
    "80",
    "89",
    "83",
    "85",
    "27",
    "26",
    "28",
    "22",
    "21",
    "24",
    "20",
    "29",
    "23",
    "25",
    "57",
    "56",
    "58",
    "52",
    "51",
    "54",
    "50",
    "59",
    "55",
    "53",
    "5gk5",
    "h5jy",
    "t4",
    "545",
    "h52343",
    "k4",
    "rtg",
    "35t",
    "12312",
    "123",
  ];
  const [labelInput, setLabelInput] = useState(DEFAULT_GRID_LABELS.join(" "));
  const { placeSelected } = usePlaceContext();
  // Tự động chọn máy bay đầu tiên khi có danh sách
  useEffect(() => {
    if (aircrafts.length === 0) {
      setSelectedAircraftId(null);
      return;
    }

    const selectedExists = aircrafts.some(
      (aircraft) => aircraft.id === selectedAircraftId,
    );
    if (!selectedExists) {
      setSelectedAircraftId(aircrafts[0].id);
    }
  }, [aircrafts, selectedAircraftId, setSelectedAircraftId]);

  // Danh sách labels
  const gridLabels = useMemo(() => {
    return labelInput.trim().split(/\s+/).filter(Boolean);
  }, [labelInput]);

  // Tạo grid index
  const gridIndex = useMemo(() => {
    return createLevel3Index(gridLabels);
  }, [gridLabels]);

  // Trạng thái panel
  const [isPanelOpen, setIsPanelOpen] = useState(true);

  // Context menu
  const [contextMenu, setContextMenu] = useState<{
    cell: GridCell;
    x: number;
    y: number;
  } | null>(null);

  // Mở context menu khi chuột phải vào grid
  const handleOpenGridContextMenu = (data: {
    cell: GridCell;
    x: number;
    y: number;
  }) => {
    setContextMenu(data);
  };

  // Undo waypoint của máy bay đang chọn
  // Undo waypoint của máy bay đang chọn
  const pendingUndoRef = useRef(new Set<string>());

  const handleUndo = useCallback(async (): Promise<number> => {
    if (!selectedAircraftId || !aircraftSelected) {
      return 0;
    }

    if (aircraftSelected.points.length === 0) {
      return 0;
    }

    if (pendingUndoRef.current.has(selectedAircraftId)) {
      return 0;
    }

    pendingUndoRef.current.add(selectedAircraftId);

    try {
      const remainingPoints = await undoPoint(selectedAircraftId);

      return remainingPoints;
    } catch (error) {
      console.error("[UNDO_POINT ERROR]", error);

      return 0;
    } finally {
      pendingUndoRef.current.delete(selectedAircraftId);
    }
  }, [selectedAircraftId, aircraftSelected, undoPoint]);

  // Lưu labels
  const handleSaveLabels = async (labels: string[]) => {
    // Có thể gọi API lưu tọa độ tại đây
    //
    // const response = await fetch("/api/grid-labels", {
    //   method: "PUT",
    //   headers: {
    //     "Content-Type": "application/json",
    //   },
    //   body: JSON.stringify({ labels }),
    // });
    //
    // if (!response.ok) {
    //   throw new Error("Lưu tọa độ thất bại.");
    // }
  };

  const lastPoint = aircraftSelected?.points.at(-1);
  const handleCenterMap = () => {
    // Click lần thứ hai
    if (focusMode === "center") {
      restoreFocus();
      return;
    }

    // Click lần đầu
    setFocusMode("center");

    setFocusTarget({
      type: "focus",
      lng: baseCoordinates[0],
      lat: baseCoordinates[1],
      nonce: Date.now(),
      toggle: true,
    });
  };

  const handleFocusAircraft = () => {
    // Click lần thứ hai
    if (focusMode === "aircraft") {
      restoreFocus();
      return;
    }

    if (!lastPoint) return;

    // Click lần đầu
    setFocusMode("aircraft");

    setFocusTarget({
      type: "focus",
      lng: lastPoint.lng,
      lat: lastPoint.lat,
      nonce: Date.now(),
      toggle: true,
    });
  };

  // Đóng context menu khi nhấn Escape
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;

      // Không xử lý phím khi đang nhập nội dung
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable
      ) {
        return;
      }

      if (event.key === "Backspace") {
        event.preventDefault();

        // Không gửi request liên tục khi giữ phím
        if (event.repeat) return;

        void handleUndo();
      }

      if (event.key === "Escape") {
        setContextMenu(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleUndo]);

  const pick = usePick();

  // Phe đang chờ nhập thông tin (null = đang ở bước chọn phe)
  const [pendingSide, setPendingSide] = useState<AircraftSide | null>(null);

  // Menu chốt điểm bị đóng từ nơi khác (pick = null) thì quay về bước chọn phe
  useEffect(() => {
    if (!pick) setPendingSide(null);
  }, [pick]);

  const closePick = () => {
    setPick(null);
    setPendingSide(null);
  };
  const handleChangeMode = (nextMode: AppMode) => {
    if (nextMode === appMode) return;
    if (isRecording) {
      window.alert("Hãy lưu bài tập trước khi chuyển chế độ.");
      return;
    }
    closePick();
    setContextMenu(null);
    setFocusMode(null);
    setFocusTarget(null);
    setAppMode(nextMode);
  };
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const handleOpenSetting = () => {
    setContextMenu(null);
    setPendingSide(null);
    setPick(null);
    setIsSettingsOpen(true);
  };

  const handleBackFromSettings = () => {
    setIsSettingsOpen(false);
  };
  const [layers, setLayers] = useState<LayerVisibility>({
    labels: true,
    places: true,
    bearingRings: false,
  });
  // ===== Đặt 2 hằng số này phía trên component (ngoài hàm) =====

  // Bề mặt chung cho mọi khối nổi trên bản đồ: bo góc, viền, đổ bóng đồng nhất
  const SURFACE =
    "pointer-events-auto rounded-md border border-gray-300 bg-white";

  // Chiều rộng panel trái (dùng chung cho vỏ ngoài và nội dung bên trong)
  const PANEL_WIDTH = "w-[300px] max-w-[85vw]";

  // ===== Thay toàn bộ phần return cũ bằng đoạn này =====
  return (
    <div className="map-container flex h-screen w-full flex-col overflow-hidden bg-slate-50">
      {/* ================= THANH TỌA ĐỘ (hàng riêng, không đè lên bản đồ) ================= */}
      <div
        className="
  flex shrink-0 items-center
  border-b border-gray-200 bg-white
"
      >
        {/* Chuyển chế độ */}
        <div className="shrink-0 px-2">
          <ModeTabs mode={appMode} onChange={handleChangeMode} />
        </div>

        {/* Thanh tọa độ */}
        <div className="min-w-0 flex-1">
          <MeasurementBar onOpenSettings={handleOpenSetting} />
        </div>
      </div>

      {/* ================= VÙNG BẢN ĐỒ ================= */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {/* ---------- Lớp 1: bản đồ (nền) ---------- */}
        <div className="absolute inset-0 z-0">
          <MapView
            gridLabels={gridLabels}
            aircrafts={aircrafts}
            // places={places}
            focusTarget={focusTarget}
            onOpenGridContextMenu={handleOpenGridContextMenu}
          />
          <ExerciseWatermark />
        </div>

        {/* ---------- Lớp 2: toàn bộ UI nổi ----------
          Dùng flex thay cho absolute từng khối → các khối tự xếp cạnh nhau,
          không thể chồng lên nhau. Lớp này không bắt chuột, chỉ từng khối con mới bắt. */}
        <div className="pointer-events-none absolute inset-0 z-[1000] flex p-2">
          {/* ===== CỘT TRÁI: panel điều khiển (đẩy phần còn lại sang phải khi mở) ===== */}
          <aside
            aria-hidden={!isPanelOpen}
            className={`
    pointer-events-auto h-full min-h-0 shrink-0 overflow-hidden
    transition-[width,margin,visibility] duration-300 ease-in-out
    ${isPanelOpen ? `mr-2 ${PANEL_WIDTH}` : "invisible mr-0 w-0"}
  `}
          >
            <div
              className={`
      ${SURFACE}
      flex h-full min-h-0 flex-col overflow-hidden
      ${PANEL_WIDTH}
    `}
            >
              {/* Header cố định */}
              <div className="flex shrink-0 items-center justify-between border-b border-gray-200 px-3 py-2">
                <span className="text-sm font-semibold text-gray-800">
                  Bảng điều khiển
                </span>

                <button
                  type="button"
                  onClick={() => setIsPanelOpen(false)}
                  title="Ẩn bảng điều khiển"
                  className="
          flex h-7 w-7 items-center justify-center
          rounded text-gray-500
          hover:bg-gray-100 hover:text-gray-900
        "
                >
                  ✕
                </button>
              </div>

              {/* Toàn bộ nội dung cuộn tại đây */}
              <div className="pointer-events-auto min-h-0 flex-1 overflow-hidden">
                <MapControlPanel key={appMode} gridIndex={gridIndex} />
              </div>
            </div>
          </aside>

          {/* ===== KHU GIỮA: chia 2 hàng (trên / dưới) ===== */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
            {/* ---- Hàng trên: nút mở panel (trái) | chọn tốp (phải) ---- */}
            <div className="flex shrink-0 items-start justify-between gap-3">
              <div className="flex shrink-0 items-start justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-start gap-2">
                  {!isPanelOpen && (
                    <button
                      type="button"
                      onClick={() => setIsPanelOpen(true)}
                      className={`${SURFACE} h-8 px-3 text-xs font-medium text-gray-700 hover:bg-gray-50`}
                    >
                      ☰ Bảng điều khiển
                    </button>
                  )}
                  {/* Menu layer */}
                  <LayerToggleMenu value={layers} onChange={setLayers} />

                  {/* Bài tập */}
                  <div
                    id="exercise-toolbar-slot"
                    className={`pointer-events-auto relative ${appMode === "live" ? "hidden" : ""}`}
                  />
                </div>
              </div>

              <MapTools
                onCenter={handleCenterMap}
                onFocusAircraft={handleFocusAircraft}
                canFocusAircraft={!!lastPoint}
                focusMode={focusMode}
              />
            </div>

            {/* ---- Hàng dưới: menu lớp (trái) | các panel thông tin (phải) ----
              min-h-0 + max-h-full: cột phải không bao giờ cao quá vùng còn lại,
              nên không thể leo lên đè hàng trên. */}
            <div className="flex min-h-0 flex-1 items-end justify-between gap-3">
              <span />
              <div className="pointer-events-none flex max-h-full min-h-0 min-w-0 max-w-full flex-col items-end gap-3 overflow-x-hidden overflow-y-auto custom-scrollbar [&>*]:max-w-full">
                <PlaceInfoPanel place={placeSelected} />
                <SystemOverview />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ================= MENU CHUỘT PHẢI Ở Ô LƯỚI ================= */}
      {contextMenu && !isSettingsOpen && (
        <>
          {/* Lớp nền trong suốt: bấm ra ngoài thì đóng menu */}
          <div
            className="fixed inset-0 z-[999998]"
            onClick={() => setContextMenu(null)}
            onContextMenu={(event) => {
              event.preventDefault();
              setContextMenu(null);
            }}
          />

          <div
            className="
            fixed z-[999999] w-[200px]
            overflow-hidden rounded-xl border border-slate-200
            bg-white p-1.5 shadow-2xl shadow-slate-900/15
            animate-in fade-in zoom-in-95 duration-150
          "
            style={{
              // Kẹp vào trong màn hình để menu không bị cắt mép
              left: Math.max(
                8,
                Math.min(contextMenu.x, window.innerWidth - 208),
              ),
              top: Math.max(
                8,
                Math.min(contextMenu.y, window.innerHeight - 150),
              ),
            }}
            onContextMenu={(event) => event.preventDefault()}
          >
            <div className="border-b border-slate-100 px-3 py-2 text-sm font-semibold">
              <span className="text-slate-400">Tọa độ: </span>
              <span className="text-blue-600">
                {contextMenu.cell.row}
                {contextMenu.cell.col}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                console.log("Selected cell:", contextMenu.cell);
                setContextMenu(null);
              }}
              className="
              mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2
              text-left text-sm font-medium text-slate-700
              transition-colors hover:bg-blue-50 hover:text-blue-600
            "
            >
              <span>▦</span>
              Chọn ô này
            </button>

            <button
              type="button"
              onClick={() => setContextMenu(null)}
              className="
              flex w-full items-center rounded-lg px-3 py-2
              text-left text-sm text-slate-500
              transition-colors hover:bg-slate-100
            "
            >
              Đóng
            </button>
          </div>
        </>
      )}

      {/* ================= MENU CHỐT ĐIỂM ĐO ================= */}
      {pick && !isSettingsOpen && (
        <>
          {/* Lớp nền bắt click bên ngoài để đóng menu */}
          <div
            className="fixed inset-0 z-[999998]"
            onClick={closePick}
            onContextMenu={(event) => {
              event.preventDefault();
              closePick();
            }}
          />

          <div
            className="
            fixed z-[999999] w-[240px] max-w-[calc(100vw-16px)]
            overflow-y-auto rounded-xl border border-slate-200
            bg-white p-2 shadow-2xl shadow-slate-900/15
            animate-in fade-in zoom-in-95 duration-150
          "
            style={{
              left: Math.max(
                8,
                Math.min(pick.clientX, window.innerWidth - 248),
              ),
              top: Math.max(
                8,
                Math.min(
                  pick.clientY,
                  window.innerHeight - (pendingSide ? 450 : 190),
                ),
              ),
              maxHeight: "calc(100dvh - 16px)",
            }}
          >
            {/* Thông tin đo */}
            <div className="space-y-0.5 border-b border-slate-100 px-3 pb-2.5 pt-1 text-xs leading-6 text-slate-500">
              <div className="flex items-center justify-between">
                <span>Phương vị</span>
                <span className="font-bold text-orange-600">
                  {pick.mil} ({pick.bearingDeg.toFixed(1)}°)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Cự ly</span>
                <span className="font-bold text-slate-800">
                  {pick.distanceKm.toFixed(2)} km
                </span>
              </div>
            </div>

            {appMode === "exercise" && !isRecording && (
              <p className="p-2 text-xs text-orange-700">
                Hãy bắt đầu chỉnh sửa bài tập để thêm Tốp.
              </p>
            )}
            {pendingSide ? (
              /* Bước 2: nhập thông tin máy bay */
              <NewAircraftForm
                side={pendingSide}
                // onSubmit={handleCreateAircraft}
                onBack={closePick}
              />
            ) : (
              /* Bước 1: chọn phe */
              <div className="mt-1 flex flex-col gap-1">
                <button
                  type="button"
                  disabled={appMode === "exercise" && !isRecording}
                  onClick={() => setPendingSide("friendly")}
                  className="
                  flex w-full items-center gap-2 rounded-lg px-3 py-2.5
                  text-left text-sm font-medium text-slate-700
                  transition-colors hover:bg-blue-50 disabled:opacity-40 disabled:cursor-not-allowed
                "
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: SIDE_CONFIG.friendly.color }}
                  />
                  Thêm tốp máy bay ta
                </button>

                <button
                  type="button"
                  disabled={appMode === "exercise" && !isRecording}
                  onClick={() => setPendingSide("enemy")}
                  className="
                  flex w-full items-center gap-2 rounded-lg px-3 py-2.5
                  text-left text-sm font-medium text-slate-700
                  transition-colors hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed
                "
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: SIDE_CONFIG.enemy.color }}
                  />
                  Thêm tốp máy bay địch
                </button>

                <button
                  type="button"
                  onClick={closePick}
                  className="
                  w-full rounded-lg px-3 py-2.5 text-left text-sm
                  text-slate-500 transition-colors hover:bg-slate-100
                "
                >
                  Hủy
                </button>
              </div>
            )}
          </div>
        </>
      )}

      {/* ================= TRANG CÀI ĐẶT (phủ toàn màn hình) ================= */}
      {isSettingsOpen && (
        <div className="absolute inset-0 z-[2000]">
          <SettingsPage
            onFocusLocation={handleFocusPlace}
            labelInput={labelInput}
            onLabelInputChange={setLabelInput}
            onSaveLabels={handleSaveLabels}
            onBack={handleBackFromSettings}
          />
        </div>
      )}
    </div>
  );
}
