// Đọc từng chữ số: 401 -> ["4","0","1"]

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

// Đọc từng chữ số, giữ nguyên các số 0 ở đầu
// "0122"   -> ["0", "1", "2", "2"]
// "61 125" -> ["6", "1", "1", "2", "5"]
// Đọc từng chữ số, giữ nguyên số 0 ở đầu
const readDigits = (value?: string | number): string[] => {
  if (value == null) return [];

  return String(value).replace(/\D/g, "").split("");
};
type AnnounceInput = {
  name?: string;
  coordinateGridId?: string; // ví dụ "61 125"
  aircraftCode?: string;
  altitude?: string;
  // Thứ tự point, bắt đầu từ 0
  pointIndex: number;
  // Số phút kể từ lúc chạy bài tập, ví dụ "01"
  elapsedMinutes?: string;
};

// "61 125" -> [["6","1"], ["1","2","5"]]
// Mỗi nhóm cách nhau bằng khoảng lặng
const readGroups = (value?: string | number): string[][] =>
  String(value ?? "")
    .split(/\s+/)
    .map(readDigits)
    .filter((group) => group.length > 0);

export function buildPointAnnouncement({
  name,
  coordinateGridId,
  aircraftCode,
  altitude,
  pointIndex,
  elapsedMinutes,
}: AnnounceInput): string[] {
  const out: string[] = [];

  const append = (digits: string[]) => {
    if (digits.length === 0) return;

    // Ngắt quãng giữa các nhóm
    if (out.length > 0) out.push("silence");

    out.push(...digits);
  };

  // Máy bay xuất hiện lần đầu: đọc đầy đủ
  const isAppear = pointIndex === 0;

  // Point thứ 1, 3, 5... (index 0, 2, 4...) mới đọc thời gian
  const hasTime = pointIndex % 2 === 0;

  // Số tốp
  const code = readDigits(name);

  if (isAppear) {
    out.push("xuat-hien-top", ...code);
  } else {
    out.push(...code);
  }

  // Tọa độ grid id (mọi point đều đọc)
  for (const group of readGroups(coordinateGridId)) append(group);

  // Chỉ đọc khi vừa xuất hiện
  if (isAppear) {
    append(readDigits(aircraftCode));
    append(readDigits(altitude));
  }

  // Thời gian kể từ lúc chạy bài tập
  if (hasTime) append(readDigits(elapsedMinutes));

  return out;
}
