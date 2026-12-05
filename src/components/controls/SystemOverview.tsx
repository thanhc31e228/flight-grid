import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useUser } from "../../context/UserContext";
import { aircraftService } from "../../services/aircraft/aircraft.service";
import { useActiveAircrafts } from "../../hooks/useActiveAircrafts";

export default function SystemOverview() {
  const { aircrafts } = useActiveAircrafts();
  const { user } = useUser();
  const [open, setOpen] = useState(true);
  const [connected, setConnected] = useState(() =>
    aircraftService.isConnected(),
  );
  useEffect(() => {
    const sync = () => setConnected(aircraftService.isConnected());
    sync();
    const timer = window.setInterval(sync, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const mine = aircrafts.filter(
    (a) => !!user && a.createdBy === user.userId,
  ).length;
  const totalPoints = aircrafts.reduce((sum, a) => sum + a.points.length, 0);
  const rows = [
    ["Tổng số Tốp", aircrafts.length],
    ["Tốp của tôi", mine],
    ["Tốp người khác", aircrafts.length - mine],
    ["Tổng tọa độ", totalPoints],
  ] as const;
  return (
    <section className="pointer-events-auto w-[220px] max-w-full shrink-0 overflow-hidden rounded-md border border-gray-300 bg-white">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 w-full items-center gap-2 px-3 text-left hover:bg-gray-50"
      >
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${connected ? "bg-green-600" : "bg-gray-400"}`}
        />
        <span className="flex-1 text-xs font-semibold text-gray-800">
          Tổng quan
        </span>
        <ChevronDown
          size={14}
          className={`text-gray-500 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="space-y-2 border-t border-gray-200 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-gray-500">WebSocket</span>
            <span className="text-gray-800">
              {connected ? "Đã kết nối" : "Mất kết nối"}
            </span>
          </div>
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-2"
            >
              <span className="text-gray-500">{label}</span>
              <span className="font-medium tabular-nums text-gray-900">
                {value}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
