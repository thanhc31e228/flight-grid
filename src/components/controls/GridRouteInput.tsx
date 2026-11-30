import { useState } from "react";
import { Plus, Search, X } from "lucide-react";

import type { GridFeature } from "../../features/grid/grid.types";
import { getGridCenter } from "../../features/grid/grid.geometry";
import { AirCraft, Point } from "../MapTiler/types/map.types";
import { useAirCraftContext } from "../../context/MakerContext";
import { useUser } from "../../context/UserContext";
import { aircraftService } from "../../services/aircraft/aircraft.service";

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

export default function GridRouteInput({ gridIndex }: Props) {
  const [value, setValue] = useState("");
  const { user } = useUser();

  // Tìm Tốp
  const [searchTop, setSearchTop] = useState("");
  const {
    aircrafts,
    selectedAircraftId,
    setSelectedAircraftId,
    addAircraft,
    addPoint,
    getLastPoint,
    undoPoint,
  } = useAirCraftContext();
  const handleSubmit = () => {
    if (!user) {
      alert("Vui lòng đăng nhập!");
      return;
    }

    const lastLine = value.trim().split(/\r?\n/).pop()?.trim();

    if (!lastLine || lastLine.length <= 3) return;

    if (![8, 10, 17].includes(lastLine.length)) {
      alert(`Giá trị ${lastLine} không phù hợp!`);
      return;
    }

    const idTop = lastLine.slice(0, 3);
    const idGrid = lastLine.slice(3, 8).trim();

    const cell = gridIndex.get(idGrid);

    if (!cell) {
      alert(`Không tìm thấy ô Grid: ${idGrid}`);
      return;
    }

    // Lấy Tốp hiện tại
    const existingAircraft = aircrafts.find(
      (aircraft) => aircraft.id === idTop,
    );

    // Chưa có Tốp thì phải nhập đầy đủ thông tin
    if (lastLine.length !== 17 && !existingAircraft) {
      alert(`Tốp ${idTop} chưa xuất hiện, hãy nhập đầy đủ thông tin lần đầu!`);
      return;
    }

    // Kiểm tra kết nối WebSocket
    if (!aircraftService.isConnected()) {
      alert("WebSocket chưa kết nối!");
      return;
    }

    const point = getGridCenter(cell);

    point.coordinateGridId = idGrid;

    // ======================================
    // TẠO TỐP MỚI
    // ======================================

    if (lastLine.length === 17) {
      if (existingAircraft) {
        alert("ID đã tồn tại!");
        return;
      }

      const aircraftCode = lastLine.slice(-9, -5);
      const altitude = lastLine.slice(-5, -2);
      const appearanceTime = lastLine.slice(-2);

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

      // Thêm máy bay vào context
      const result = addAircraft(aircraft);

      if (!result) {
        alert("Không thể tạo Tốp!");
        return;
      }
    }

    // ======================================
    // THÊM POINT CHO TỐP ĐÃ TỒN TẠI
    // ======================================
    else {
      if (!existingAircraft) return;

      // Kiểm tra quyền sở hữu
      if (existingAircraft.createdBy !== user.userId) {
        alert(`Bạn không có quyền thêm tọa độ cho Tốp ${idTop}!`);
        return;
      }

      if (lastLine.length === 10) {
        // Có thời gian
        point.appearanceTime = lastLine.slice(-2);
      } else {
        // Không có thời gian -> lấy thời gian điểm trước
        point.appearanceTime = getLastPoint(idTop)?.appearanceTime;
      }

      // Cập nhật point local
      addPoint(idTop, point);
    }

    // Tự động chọn Tốp vừa nhập
    setSelectedAircraftId(idTop);

    // Xóa input khi thành công
    setValue("");
  };

  // Chỉ Tốp đã có tọa độ, sắp xếp theo số
  const sortedAircrafts = aircrafts
    .filter((aircraft) => aircraft.points.length > 0)
    .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

  const totalPoints = sortedAircrafts.reduce(
    (sum, aircraft) => sum + aircraft.points.length,
    0,
  );

  // Lọc Tốp theo ô tìm kiếm
  const filteredAircrafts = sortedAircrafts.filter((aircraft) =>
    aircraft.id.toLowerCase().includes(searchTop.trim().toLowerCase()),
  );

  // Tốp đang được hiển thị (mặc định là Tốp cuối cùng nếu chưa chọn)
  const activeAircraft =
    sortedAircrafts.find((aircraft) => aircraft.id === selectedAircraftId) ??
    sortedAircrafts[sortedAircrafts.length - 1] ??
    null;

  // Lịch sử của Tốp đang chọn, mới nhất ở trên
  const selectedHistory = activeAircraft
    ? activeAircraft.points
        .map((point, index) => ({
          index,
          value: formatPointLine(activeAircraft, point, index),
        }))
        .reverse()
    : [];

  // Hoàn tác: chỉ cho phép điểm cuối cùng của Tốp
  // const handleUndo = (aircraft: AirCraft) => {
  //   // Điểm cuối cùng -> xóa luôn Tốp khỏi bản đồ
  //   if (aircraft.points.length <= 1) {
  //     return;
  //   }

  //   undoPoint(aircraft.id);
  // };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <section className="shrink-0 border-b border-gray-200 p-3">
        <label
          htmlFor="coordinates-ids"
          className="text-xs font-semibold text-gray-800"
        >
          Nhập tọa độ
        </label>
        <textarea
          id="coordinates-ids"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              handleSubmit();
            }
          }}
          placeholder="Ví dụ: 401 80 441 0122 005 04"
          rows={2}
          className="mt-1.5 block w-full resize-none rounded border border-gray-300 px-2 py-2 font-mono text-xs outline-none focus:border-gray-600"
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-xs text-gray-500">Enter để thêm</span>
          <button
            type="button"
            onClick={handleSubmit}
            className="flex h-7 items-center gap-1 rounded bg-gray-800 px-3 text-xs text-white hover:bg-gray-700"
          >
            <Plus size={14} /> Thêm
          </button>
        </div>
      </section>
      <section className="shrink-0 space-y-2 border-b border-gray-200 p-3">
        <div className="flex items-center justify-between text-xs">
          <h3 className="font-semibold text-gray-800">Danh sách Tốp</h3>
          <span className="text-gray-500">{sortedAircrafts.length} Tốp</span>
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
        <div className="max-h-[120px] overflow-y-auto overscroll-contain">
          {filteredAircrafts.length === 0 ? (
            <p className="py-2 text-center text-xs text-gray-500">
              {sortedAircrafts.length === 0
                ? "Chưa có Tốp"
                : `Không tìm thấy Tốp ${searchTop}`}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-1">
              {filteredAircrafts.map((aircraft) => {
                const isSelected = activeAircraft?.id === aircraft.id;
                return (
                  <button
                    key={aircraft.id}
                    type="button"
                    onClick={() => setSelectedAircraftId(aircraft.id)}
                    aria-pressed={isSelected}
                    className={`flex h-8 min-w-0 items-center gap-2 rounded border px-2 text-xs ${isSelected ? "border-gray-600 bg-gray-100 font-semibold" : "border-gray-200 hover:bg-gray-50"}`}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full bg-gray-300"
                      style={{ backgroundColor: aircraft.color }}
                    />
                    <span className="min-w-0 flex-1 truncate text-left">
                      {aircraft.id}
                    </span>
                    <span className="shrink-0 tabular-nums text-gray-500">
                      {aircraft.points.length}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>
      <section className="flex min-h-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs">
          <h3 className="font-semibold text-gray-800">
            Lịch sử{activeAircraft ? ` · Tốp ${activeAircraft.id}` : ""}
          </h3>
          <span className="text-gray-500">
            {activeAircraft?.points.length ?? 0} tọa độ
          </span>
        </header>
        {!activeAircraft ? (
          <p className="p-4 text-center text-xs text-gray-500">
            Chưa có tọa độ nào được nhập
          </p>
        ) : (
          <ul className="min-h-0 flex-1 divide-y divide-gray-100 overflow-y-auto overscroll-contain">
            {selectedHistory.map((item) => {
              const isOwner = user?.userId === activeAircraft.createdBy;
              const canUndo =
                isOwner && item.index === activeAircraft.points.length - 1;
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
                    onClick={() => undoPoint(activeAircraft.id)}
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
      <footer className="flex shrink-0 justify-between border-t border-gray-200 px-3 py-2 text-xs text-gray-500">
        <span>Tổng số Tốp: {sortedAircrafts.length}</span>
        <span>{totalPoints} tọa độ</span>
      </footer>
    </div>
  );
}
