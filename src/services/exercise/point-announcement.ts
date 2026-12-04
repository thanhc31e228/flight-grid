import { getBaseCoordinates } from "../../utils/map.storage";
import {
  bearingToMil,
  formatMil,
  getBearing,
  getDistanceMeters,
} from "../../components/MapTiler/utils/measurement";

// Đọc từng chữ số: 401 -> ["4","0","1"]
const readDigits = (value: string | number, pad = 0): string[] =>
  String(value).padStart(pad, "0").split("");

// Đọc số 0..999 theo cách đọc tiếng Việt
// full = true khi đứng sau "nghìn" (có "không trăm", "linh")
// Đọc số 0..999 theo kiểu rút gọn, bỏ chữ "mươi"
function readBelowThousand(n: number, full: boolean): string[] {
  const h = Math.floor(n / 100);
  const t = Math.floor((n % 100) / 10);
  const u = n % 10;

  const out: string[] = [];

  // Hàng trăm
  if (h > 0 || (full && n > 0)) {
    out.push(String(h), "tram");
  }

  // Không có hàng chục
  if (t === 0) {
    if (u > 0) {
      if (h > 0 || full) {
        out.push("linh");
      }

      out.push(String(u));
    }
  }

  // Hàng chục từ 10 đến 19
  else if (t === 1) {
    out.push("muoi");

    if (u > 0) {
      out.push(String(u));
    }
  }

  // Hàng chục từ 20 đến 99
  else {
    out.push(String(t));

    if (u === 0) {
      // Số tròn chục: giữ chữ "mươi"
      out.push("muoi-hang-chuc");
    } else if (u === 1) {
      // Ví dụ: 21 -> hai mốt
      out.push("mot");
    } else {
      // Ví dụ: 75 -> bảy năm
      // Ví dụ: 56 -> năm sáu
      out.push(String(u));
    }
  }

  return out;
}

// Đọc số 0..999999
export function readNumber(value: number): string[] {
  // Giá trị không hợp lệ (NaN, Infinity) thì không đọc gì
  if (!Number.isFinite(value)) return [];

  const n = Math.max(0, Math.round(value));
  if (n === 0) return ["0"];

  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  const out: string[] = [];

  if (thousands > 0) {
    out.push(...readBelowThousand(thousands, false), "nghin");
  }
  if (rest > 0) {
    out.push(...readBelowThousand(rest, thousands > 0));
  }

  return out;
}

type AnnounceInput = {
  name?: string; // tên tốp, lấy các chữ số trong tên
  lat: number;
  lng: number;
  altitude?: number; // không còn đọc, giữ lại để không vỡ chỗ gọi
};

export function buildPointAnnouncement({
  name,
  lat,
  lng,
}: AnnounceInput): string[] {
  // Toạ độ lỗi thì không đọc, tránh đọc "NaN"
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];

  // Cùng tọa độ gốc và cùng hàm tính với popup hover
  const base = getBaseCoordinates();
  const coordinates: [number, number] = [lng, lat];

  const names: string[] = [];

  // Tốp 4 0 1
  const code = name?.match(/\d+/)?.[0];
  if (code) names.push("top", ...readDigits(code));

  // Phương vị: popup hiển thị "32-78" -> đọc "3 2 7 8"
  const mil = formatMil(bearingToMil(getBearing(base, coordinates)));
  const milDigits = mil.replace(/\D/g, "").padStart(4, "0");
  names.push("phuong-vi", ...readDigits(milDigits));

  // Cự ly: làm tròn mét giống popup (11638 m)
  const meters = Math.round(getDistanceMeters(base, coordinates));
  names.push("cu-ly", ...readNumber(meters));

  return names;
}
