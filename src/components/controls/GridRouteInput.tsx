import { useEffect, useRef, useState } from "react";
import { Plus, Search, X, Lock, ChevronRight, ArrowLeft } from "lucide-react";

import type { GridFeature } from "../../features/grid/grid.types";
import { getGridCenter } from "../../features/grid/grid.geometry";
import { AirCraft, Point } from "../MapTiler/types/map.types";
import { useActiveAircrafts } from "../../hooks/useActiveAircrafts";
import { useExerciseContext } from "../../context/ExerciseContext";
import { useUser } from "../../context/UserContext";
import { aircraftService } from "../../services/aircraft/aircraft.service";

import RouteControls from "./RouteControls";
import { useAppMode } from "../AppModeContext";

type Props = {
  gridIndex: Map<string, GridFeature>;
};

// Dòng hiển thị trong lịch sử (suy ra từ points của Tốp)
const formatPointLine = (aircraft: AirCraft, point: Point, index: number) => {
  const parts: (string | undefined)[] =
    index === 0
      ? [
          aircraft.id,
          point.coordinateGridId,
          aircraft.aircraftCode,
          aircraft.altitude,
          point.appearanceTime,
        ]
      : [aircraft.id, point.coordinateGridId, point.appearanceTime];

  return parts.filter(Boolean).join(" ");
};
// Kiểm tra thời gian theo định dạng HHmm
const isValidAppearanceTime = (value: string): boolean => {
  return /^([01]\d|2[0-3])[0-5]\d$/.test(value);
};
export default function GridRouteInput({ gridIndex }: Props) {
  const [value, setValue] = useState("");
  const [view, setView] = useState<"list" | "detail">("list");
  const [historyError, setHistoryError] = useState("");
  const { user } = useUser();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<"all" | "mine" | "others">("all");

  // Tìm Tốp
  const [searchTop, setSearchTop] = useState("");
  const [creatorUsername, setCreatorUsername] = useState("");
  const {
    aircrafts,
    selectedAircraftId,
    setSelectedAircraftId,
    addAircraft,
    addPoint,
    getLastPoint,
    undoPoint,
    canEditAircraft,
  } = useActiveAircrafts();
  const { appMode } = useAppMode();
  const { isRecording, isPlayback } = useExerciseContext();
  const isLive = appMode === "live";
  const canInput = !!user && (isLive || (isRecording && !isPlayback));

  useEffect(() => {
    setValue("");
    setError("");
    setNotice("");
    setHistoryError("");
    setView("list");
    setFilter("all");
    setSearchTop("");
    setCreatorUsername("");
  }, [appMode]);

  const handleSubmit = async () => {
    if (!isLive && (!isRecording || isPlayback)) {
      setError("Hãy vào chế độ chỉnh sửa bài tập trước khi nhập tọa độ!");
      return;
    }

    setError("");
    setNotice("");

    try {
      if (!user) {
        setError("Vui lòng đăng nhập!");
        return;
      }

      // Lấy dòng cuối và loại bỏ khoảng trắng
      const lastLine = value.trim().split(/\r?\n/).pop()?.replace(/\s+/g, "");

      if (!lastLine || lastLine.length <= 3) {
        setError("Vui lòng nhập đầy đủ tọa độ.");
        return;
      }

      // Chỉ chấp nhận chữ số
      if (!/^\d+$/.test(lastLine)) {
        setError("Tọa độ chỉ được chứa chữ số!");
        return;
      }

      // 8: Tốp + tọa độ
      // 12: Tốp + tọa độ + HHmm
      // 19: Tốp mới đầy đủ thông tin
      if (![8, 12, 19].includes(lastLine.length)) {
        setError(`Giá trị ${lastLine} không phù hợp!`);
        return;
      }

      const idTop = lastLine.slice(0, 3);
      const idGrid = lastLine.slice(3, 8);

      const cell = gridIndex.get(idGrid);

      if (!cell) {
        setError(`Không tìm thấy ô Grid: ${idGrid}`);
        return;
      }

      const existingAircraft = aircrafts.find(
        (aircraft) => aircraft.id === idTop,
      );

      const isNewAircraft = lastLine.length === 19;

      const hasAppearanceTime = lastLine.length === 12 || isNewAircraft;

      // Lấy 4 ký tự cuối theo HHmm
      const appearanceTime = hasAppearanceTime ? lastLine.slice(-4) : undefined;

      // Kiểm tra thời gian hợp lệ
      if (
        appearanceTime !== undefined &&
        !isValidAppearanceTime(appearanceTime)
      ) {
        setError(
          `Thời gian ${appearanceTime} không hợp lệ! ` +
            "Vui lòng nhập theo định dạng HHmm, ví dụ 1920.",
        );
        return;
      }

      if (!isNewAircraft && !existingAircraft) {
        setError(
          `Tốp ${idTop} chưa xuất hiện, hãy nhập đầy đủ thông tin lần đầu!`,
        );
        return;
      }

      if (isLive && !aircraftService.isConnected()) {
        setError("WebSocket chưa kết nối!");
        return;
      }

      const point = getGridCenter(cell);

      point.coordinateGridId = idGrid;

      // ======================================
      // TẠO TỐP MỚI
      // ======================================

      if (isNewAircraft) {
        if (existingAircraft) {
          setError("ID đã tồn tại!");
          return;
        }

        // 401 | 61125 | 0122 | 005 | 1920

        const aircraftCode = lastLine.slice(8, 12);
        const altitude = lastLine.slice(12, 15);

        point.appearanceTime = appearanceTime;

        const aircraft: AirCraft = {
          id: idTop,
          name: idTop,
          points: [point],
          aircraftCode,
          altitude,
          appearanceTime,
          createdBy: user.userId,
          createdByUsername: user.username,
        };

        const result = await addAircraft(aircraft);

        if (!result) {
          setError("Không thể tạo Tốp!");
          return;
        }
      }

      // ======================================
      // THÊM POINT CHO TỐP ĐÃ TỒN TẠI
      // ======================================
      else {
        if (!existingAircraft) return;

        if (!canEditAircraft(idTop)) {
          setError(`Bạn không có quyền thêm tọa độ cho Tốp ${idTop}!`);
          return;
        }

        // Có nhập thời gian thì sử dụng thời gian mới
        // Không nhập thì giữ thời gian của point trước
        point.appearanceTime =
          appearanceTime ?? getLastPoint(idTop)?.appearanceTime;

        const pointCount = await addPoint(idTop, point);

        if (pointCount === 0) {
          setError("Không thể thêm tọa độ!");
          return;
        }
      }

      // ======================================
      // CHỌN TỐP SAU KHI THÀNH CÔNG
      // ======================================

      setSelectedAircraftId(idTop);
      setView("detail");
      setHistoryError("");

      setValue("");
      setFilter("all");
      setSearchTop("");
      setCreatorUsername("");

      setNotice(
        `Đã xử lý tọa độ Tốp ${idTop} trong ${isLive ? "Live" : "bài tập"}.`,
      );

      inputRef.current?.focus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể xử lý tọa độ.");
    }
  };

  // Chỉ Tốp đã có tọa độ, sắp xếp theo số
  const sortedAircrafts = aircrafts
    .filter((aircraft) => aircraft.points.length > 0)
    .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

  const totalPoints = sortedAircrafts.reduce(
    (sum, aircraft) => sum + aircraft.points.length,
    0,
  );

  const creatorUsernames = Array.from(
    new Set(
      sortedAircrafts
        .map((aircraft) => aircraft.createdByUsername)
        .filter((name): name is string => !!name),
    ),
  ).sort((a, b) => a.localeCompare(b));

  const filteredAircrafts = sortedAircrafts.filter((aircraft) => {
    const own = !!user && aircraft.createdBy === user.userId;
    return (
      aircraft.id.toLowerCase().includes(searchTop.trim().toLowerCase()) &&
      (filter === "all" || (filter === "mine" ? own : !own)) &&
      (filter === "mine" ||
        !creatorUsername ||
        aircraft.createdByUsername === creatorUsername)
    );
  });

  const activeAircraft =
    aircrafts.find((aircraft) => aircraft.id === selectedAircraftId) ?? null;

  // Lịch sử của Tốp đang chọn, mới nhất ở trên
  const selectedHistory = activeAircraft
    ? activeAircraft.points
        .map((point, index) => ({
          index,
          value: formatPointLine(activeAircraft, point, index),
        }))
        .reverse()
    : [];

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-y-auto overscroll-contain">
      <section className="shrink-0 border-b border-gray-200 p-3">
        <label
          htmlFor="coordinates-ids"
          className="text-xs font-semibold text-gray-800"
        >
          Nhập tọa độ · {isLive ? "Live" : "Bài tập"}
        </label>
        {!isLive && !canInput && (
          <p className="mt-1 text-xs text-orange-700">
            Hãy bấm Chỉnh sửa bài tập hoặc Bắt đầu ghi để nhập tọa độ.
          </p>
        )}
        <textarea
          disabled={!canInput}
          ref={inputRef}
          id="coordinates-ids"
          aria-invalid={!!error}
          aria-describedby="coordinate-feedback"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError("");
            setNotice("");
          }}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing &&
              !event.repeat
            ) {
              event.preventDefault();
              handleSubmit();
            }
          }}
          placeholder="Ví dụ: 4016112501220051920"
          rows={2}
          className="mt-1.5 block w-full resize-none rounded border border-gray-300 px-2 py-2 font-mono text-xs outline-none focus:border-gray-600"
        />
        <div
          id="coordinate-feedback"
          aria-live="polite"
          className="mt-1 text-xs"
        >
          {error ? (
            <p className="text-red-600">{error}</p>
          ) : notice ? (
            <p className="text-gray-600">{notice}</p>
          ) : null}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-xs text-gray-500">Enter để thêm</span>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!value.trim() || !canInput}
            className="flex h-7 items-center gap-1 rounded bg-gray-800 px-3 text-xs text-white hover:bg-gray-700 disabled:opacity-40"
          >
            <Plus size={14} /> Thêm
          </button>
        </div>
      </section>
      <nav
        className="sticky top-0 z-10 grid shrink-0 grid-cols-2 border-b border-gray-200 bg-white"
        aria-label="Chế độ hiển thị"
      >
        {(
          [
            ["list", "Danh sách Tốp"],
            ["detail", "Chi tiết Tốp"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={view === key}
            onClick={() => {
              setView(key);
              setHistoryError("");
            }}
            className={`border-b-2 px-2 py-2 text-xs ${view === key ? "border-gray-800 font-semibold text-gray-900" : "border-transparent text-gray-500"}`}
          >
            {label}
          </button>
        ))}
      </nav>
      {view === "list" ? (
        <section className="shrink-0 space-y-2 border-b border-gray-200 p-3">
          <div className="flex items-center justify-between text-xs">
            <h3 className="font-semibold text-gray-800">Danh sách Tốp</h3>
            <span className="text-gray-500">
              {filteredAircrafts.length}/{sortedAircrafts.length} Tốp
            </span>
          </div>
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-2 top-2 text-gray-400"
            />
            <input
              type="text"
              value={searchTop}
              onChange={(event) => setSearchTop(event.target.value)}
              placeholder="Tìm theo số hiệu..."
              aria-label="Tìm Tốp"
              className="h-8 w-full rounded border border-gray-300 pl-7 pr-2 text-xs outline-none focus:border-gray-600"
            />
          </div>
          {filter !== "mine" && (
            <div>
              <label
                htmlFor="creator-filter"
                className="mb-1 block text-xs text-gray-600"
              >
                Người tạo
              </label>
              <select
                id="creator-filter"
                value={creatorUsername}
                onChange={(event) => setCreatorUsername(event.target.value)}
                className="h-8 w-full rounded border border-gray-300 bg-white px-2 text-xs text-gray-800 outline-none focus:border-gray-600"
              >
                <option value="">Tất cả người tạo</option>
                {creatorUsername &&
                  !creatorUsernames.includes(creatorUsername) && (
                    <option value={creatorUsername}>{creatorUsername}</option>
                  )}
                {creatorUsernames.map((username) => (
                  <option key={username} value={username}>
                    {username}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-3 gap-1" aria-label="Lọc Tốp">
            {(
              [
                ["all", "Tất cả"],
                ["mine", "Của tôi"],
                ["others", "Người khác"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => {
                  setFilter(key);
                  if (key === "mine") setCreatorUsername("");
                }}
                className={`rounded border px-1 py-1.5 text-xs ${filter === key ? "border-gray-600 bg-gray-100 font-medium" : "border-gray-200 text-gray-500"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="w-full">
            {filteredAircrafts.length === 0 ? (
              <p className="py-2 text-center text-xs text-gray-500">
                {sortedAircrafts.length === 0
                  ? "Chưa có Tốp"
                  : "Không có Tốp phù hợp bộ lọc"}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-1">
                {filteredAircrafts.map((aircraft: AirCraft) => {
                  const isSelected = activeAircraft?.id === aircraft.id;
                  const own = !!user && aircraft.createdBy === user.userId;
                  return (
                    <button
                      key={aircraft.id}
                      type="button"
                      onClick={() => {
                        setSelectedAircraftId(aircraft.id);
                        setHistoryError("");
                        setView("detail");
                      }}
                      aria-pressed={isSelected}
                      className={`flex min-h-[44px] min-w-0 items-center gap-2 rounded border px-2 py-1 text-xs ${isSelected ? "border-gray-600 bg-gray-100 font-semibold" : "border-gray-200 hover:bg-gray-50"}`}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full bg-gray-300"
                        style={{ backgroundColor: aircraft.color }}
                      />
                      <span className="min-w-0 flex-1 text-left">
                        <span className="block truncate font-medium">
                          {aircraft.id}
                        </span>
                        <span
                          className="block truncate text-[10px] text-gray-500"
                          title={aircraft.createdByUsername}
                        >
                          {aircraft.createdByUsername || "Không rõ"}
                          {own ? " · Của tôi" : ""}
                        </span>
                      </span>
                      {!canEditAircraft(aircraft.id) && (
                        <Lock size={11} className="shrink-0 text-gray-400" />
                      )}
                      <span className="shrink-0 tabular-nums text-gray-500">
                        {aircraft.points.length}
                      </span>
                      <ChevronRight
                        size={14}
                        className="shrink-0 text-gray-400"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      ) : (
        <section className="flex w-full flex-col">
          <div className="space-y-2 border-b border-gray-200 p-3">
            <button
              type="button"
              onClick={() => setView("list")}
              className="flex items-center gap-1 text-xs text-gray-600 hover:text-gray-900"
            >
              <ArrowLeft size={14} /> Quay lại danh sách
            </button>
            {activeAircraft && (
              <>
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full bg-gray-300"
                    style={{ backgroundColor: activeAircraft.color }}
                  />
                  <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">
                    Tốp {activeAircraft.id}
                  </h3>
                  <span className="text-xs text-gray-500">
                    {canEditAircraft(activeAircraft.id)
                      ? isLive
                        ? "Của tôi"
                        : "Có thể sửa"
                      : "Chỉ xem"}
                  </span>
                </div>
                <dl className="space-y-1 text-xs">
                  {[
                    ["Người tạo", activeAircraft.createdByUsername],
                    ["SL - KL", activeAircraft.aircraftCode],
                    ["Độ cao (hm)", activeAircraft.altitude],
                    ["Xuất hiện", activeAircraft.appearanceTime],
                    [
                      "Tốc độ (km/h)",
                      typeof activeAircraft.speed === "number" &&
                      Number.isFinite(activeAircraft.speed)
                        ? (activeAircraft.speed * 3.6).toFixed(0)
                        : undefined,
                    ],
                    ["Số tọa độ", String(activeAircraft.points.length)],
                    [
                      "Trạng thái",
                      activeAircraft.status === "LOST"
                        ? "Mất tiêu"
                        : "Đang theo dõi",
                    ],
                  ].map(([label, text]) => (
                    <div
                      key={label}
                      className="flex items-start justify-between gap-3"
                    >
                      <dt className="shrink-0 text-gray-500">{label}</dt>
                      <dd className="min-w-0 break-all text-right font-medium text-gray-900">
                        {text || "—"}
                      </dd>
                    </div>
                  ))}
                </dl>
                <RouteControls key={`${appMode}:${activeAircraft.id}`} />
              </>
            )}
          </div>

          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs">
            <h3 className="font-semibold text-gray-800">
              Lịch sử{activeAircraft ? ` · Tốp ${activeAircraft.id}` : ""}
            </h3>
            <span className="text-gray-500">
              {activeAircraft?.points.length ?? 0} tọa độ
            </span>
          </header>
          {historyError && (
            <p role="alert" className="px-3 py-1 text-xs text-red-600">
              {historyError}
            </p>
          )}
          {!activeAircraft ? (
            <p className="p-4 text-center text-xs text-gray-500">
              Chọn một Tốp để xem lịch sử.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {selectedHistory.map((item) => {
                const canUndo =
                  canInput &&
                  canEditAircraft(activeAircraft.id) &&
                  item.index === activeAircraft.points.length - 1;
                return (
                  <li
                    key={`${activeAircraft.id}-${item.index}`}
                    className="flex items-center gap-2 px-3 py-1 hover:bg-gray-50"
                  >
                    <span className="w-5 shrink-0 text-xs tabular-nums text-gray-400">
                      {item.index + 1}
                    </span>
                    <p
                      title={item.value}
                      className="min-w-0 flex-1 break-all font-mono text-xs text-gray-800"
                    >
                      {item.value}
                    </p>
                    <button
                      type="button"
                      disabled={!canUndo}
                      onClick={async () => {
                        if (!canUndo) return;
                        if (isLive && !aircraftService.isConnected()) {
                          setHistoryError("WebSocket chưa kết nối!");
                          return;
                        }
                        setHistoryError("");
                        try {
                          await undoPoint(activeAircraft.id);
                        } catch (err) {
                          setHistoryError(
                            err instanceof Error
                              ? err.message
                              : "Không thể hoàn tác tọa độ.",
                          );
                        }
                      }}
                      aria-label="Hoàn tác tọa độ"
                      title={
                        canUndo
                          ? "Hoàn tác tọa độ"
                          : "Hãy hoàn tác tọa độ phía sau trước"
                      }
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-gray-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <X size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
      <footer className="flex shrink-0 justify-between border-t border-gray-200 px-3 py-2 text-xs text-gray-500">
        <span>Tổng số Tốp: {sortedAircrafts.length}</span>
        <span>{totalPoints} tọa độ</span>
      </footer>
    </div>
  );
}
