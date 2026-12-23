type SirenState = "idle" | "loading" | "playing";
class SpeechService {
  private sirenSource: AudioBufferSourceNode | null = null;

  private sirenState: SirenState = "idle";

  private sirenRequestId = 0;

  private sirenListeners = new Set<() => void>();
  private audioContext: AudioContext | null = null;

  private buffers = new Map<string, AudioBuffer>();

  private sources = new Set<AudioBufferSourceNode>();

  private loading = new Map<string, Promise<AudioBuffer>>();

  private playbackId = 0;

  // Thời điểm (theo đồng hồ AudioContext) mà hàng đợi đọc xong
  private nextStartTime = 0;
  // Đảm bảo các yêu cầu đọc được xử lý đúng thứ tự FIFO
  private enqueueTail: Promise<void> = Promise.resolve();
  private getContext(): AudioContext {
    if (!this.audioContext) {
      this.audioContext = new AudioContext();
    }

    return this.audioContext;
  }

  // Mở khóa âm thanh sau khi người dùng tương tác
  async unlock(): Promise<void> {
    const context = this.getContext();

    if (context.state === "suspended") {
      await context.resume();
    }
  }

  // Tải và cache file âm thanh
  private async loadBuffer(name: string): Promise<AudioBuffer> {
    const cached = this.buffers.get(name);

    if (cached) return cached;

    const pending = this.loading.get(name);

    if (pending) return pending;

    const task = (async () => {
      const context = this.getContext();

      const baseUrl = (process.env.PUBLIC_URL || ".").replace(/\/+$/, "");

      const url = `${baseUrl}/speech/${encodeURIComponent(name)}.mp3`;

      try {
        const response = await fetch(url);

        const contentType = response.headers.get("content-type") || "";

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: Không tìm thấy file`);
        }

        // Kiểm tra server có trả về HTML thay vì MP3 không
        if (contentType.includes("text/html")) {
          throw new Error("Server trả về HTML thay vì file MP3");
        }

        const arrayBuffer = await response.arrayBuffer();

        if (arrayBuffer.byteLength === 0) {
          throw new Error("File audio rỗng");
        }

        console.debug("[AUDIO LOADING]", {
          name,
          url,
          contentType,
          size: arrayBuffer.byteLength,
        });

        const buffer = await context.decodeAudioData(arrayBuffer);

        this.buffers.set(name, buffer);

        return buffer;
      } catch (error) {
        console.error("[AUDIO LOAD ERROR]", {
          name,
          url,
          error,
        });

        throw new Error(`Không thể tải hoặc giải mã audio: ${name}.mp3`);
      }
    })();

    this.loading.set(name, task);

    try {
      return await task;
    } finally {
      this.loading.delete(name);
    }
  }

  // Tải trước danh sách âm thanh
  async preload(names: string[]): Promise<void> {
    await Promise.all(names.map((name) => this.loadBuffer(name)));
  }

  // Dừng toàn bộ âm thanh đang phát và xóa hàng đợi
  // Dừng toàn bộ âm thanh và xóa hàng đợi
  stop(): void {
    // Vô hiệu hóa các yêu cầu thuộc phiên cũ
    this.playbackId++;

    // Reset hàng đợi
    this.enqueueTail = Promise.resolve();

    // Dừng toàn bộ âm thanh đang phát
    // hoặc đã được lên lịch phát
    this.sources.forEach((source) => {
      try {
        source.stop();
      } catch {
        // Source đã kết thúc
      }

      source.disconnect();
    });

    this.sources.clear();

    this.nextStartTime = 0;
  }
  // Xếp lịch phát các buffer nối tiếp nhau, trả về thời điểm kết thúc
  private schedule(
    buffers: AudioBuffer[],
    startTime: number,
    gap: number,
    speed: number,
  ): number {
    const context = this.getContext();

    for (const buffer of buffers) {
      const source = context.createBufferSource();

      source.buffer = buffer;
      source.playbackRate.value = speed;

      source.connect(context.destination);

      this.sources.add(source);

      source.onended = () => {
        this.sources.delete(source);
        source.disconnect();
      };

      source.start(startTime);

      startTime += buffer.duration / speed + gap;
    }

    return startTime;
  }

  // Phát nối tiếp các file MP3 (cắt câu đang đọc)
  async play(names: string[], gap = 0, speed = 1): Promise<void> {
    if (names.length === 0) return;

    if (!Number.isFinite(speed) || speed <= 0) {
      throw new Error("Tốc độ phát không hợp lệ");
    }

    this.stop();

    const playbackId = this.playbackId;

    const context = this.getContext();

    const buffers = await Promise.all(
      names.map((name) => this.loadBuffer(name)),
    );

    // Đã có yêu cầu phát hoặc dừng mới
    if (playbackId !== this.playbackId) return;

    if (context.state !== "running") {
      console.warn("[AUDIO] AudioContext chưa được mở khóa");
      return;
    }

    this.nextStartTime =
      this.schedule(buffers, context.currentTime + 0.05, gap, speed) + 0.6;
  }

  // Phát nối đuôi, KHÔNG cắt câu đang đọc
  // Phát nối đuôi theo FIFO
  // Không cắt câu, không bỏ qua point
  enqueue(
    names: string[],
    { gap = 0, speed = 1, pause = 0.6 } = {},
  ): Promise<void> {
    if (names.length === 0) {
      return Promise.resolve();
    }

    if (!Number.isFinite(speed) || speed <= 0) {
      return Promise.reject(new Error("Tốc độ phát không hợp lệ"));
    }

    // Ghi nhớ phiên phát hiện tại
    const playbackId = this.playbackId;

    // Sao chép danh sách audio
    const audioNames = [...names];

    // Yêu cầu sau phải chờ yêu cầu trước xếp lịch xong
    const task = this.enqueueTail.then(async () => {
      // Đã Stop hoặc Replay
      if (playbackId !== this.playbackId) return;

      const context = this.getContext();

      // Tải toàn bộ audio của câu hiện tại
      const buffers = await Promise.all(
        audioNames.map((name) => this.loadBuffer(name)),
      );

      // Kiểm tra lại sau khi tải audio
      if (playbackId !== this.playbackId) return;

      if (context.state !== "running") {
        throw new Error("AudioContext chưa được mở khóa");
      }

      // Bắt đầu sau khi câu trước đọc xong
      const startTime = Math.max(
        context.currentTime + 0.05,
        this.nextStartTime,
      );

      // Xếp lịch đọc toàn bộ câu
      const endTime = this.schedule(buffers, startTime, gap, speed);

      // Cập nhật thời điểm đọc câu tiếp theo
      this.nextStartTime = endTime + pause;

      console.debug("[SPEECH QUEUE]", {
        names: audioNames.join(" "),
        startAfter: (startTime - context.currentTime).toFixed(2),
        duration: (endTime - startTime).toFixed(2),
        backlog: (this.nextStartTime - context.currentTime).toFixed(2),
      });
    });

    // Nếu một câu lỗi thì các câu phía sau vẫn được xử lý
    this.enqueueTail = task.catch(() => {});

    return task;
  }

  // Kiểm tra trạng thái âm thanh
  isPlaying(): boolean {
    return this.sources.size > 0;
  }

  // Giải phóng tài nguyên
  async dispose(): Promise<void> {
    this.stopSiren();

    this.stop();

    this.buffers.clear();

    if (this.audioContext) {
      await this.audioContext.close();

      this.audioContext = null;
    }
  }
  // Lấy trạng thái báo động
  getSirenState = (): SirenState => {
    return this.sirenState;
  };

  // Đăng ký theo dõi trạng thái báo động
  subscribeSiren = (listener: () => void): (() => void) => {
    this.sirenListeners.add(listener);

    return () => {
      this.sirenListeners.delete(listener);
    };
  };

  // Cập nhật trạng thái báo động
  private setSirenState(state: SirenState): void {
    if (this.sirenState === state) return;

    this.sirenState = state;

    this.sirenListeners.forEach((listener) => listener());
  }

  // Bắt đầu phát còi báo động
  async startSiren(): Promise<void> {
    if (this.sirenState !== "idle") return;

    const requestId = ++this.sirenRequestId;

    this.setSirenState("loading");

    try {
      // Mở khóa AudioContext
      await this.unlock();

      if (requestId !== this.sirenRequestId) return;

      // Sử dụng lại cơ chế tải và cache MP3 hiện tại
      const buffer = await this.loadBuffer("siren");

      // Người dùng đã bấm dừng trong lúc tải
      if (requestId !== this.sirenRequestId) return;

      const context = this.getContext();

      if (context.state !== "running") {
        throw new Error("AudioContext chưa được mở khóa");
      }

      const source = context.createBufferSource();

      source.buffer = buffer;

      // Phát lặp liên tục
      source.loop = true;

      this.sirenSource = source;

      source.connect(context.destination);

      source.onended = () => {
        source.disconnect();

        if (this.sirenSource === source) {
          this.sirenSource = null;

          this.setSirenState("idle");
        }
      };

      source.start();

      this.setSirenState("playing");

      console.debug("[SIREN] Bắt đầu báo động");
    } catch (error) {
      if (requestId !== this.sirenRequestId) return;

      this.stopSiren();

      throw error;
    }
  }

  // Chỉ dừng còi báo động
  stopSiren(): void {
    // Hủy yêu cầu đang tải nếu có
    this.sirenRequestId++;

    const source = this.sirenSource;

    this.sirenSource = null;

    if (source) {
      source.onended = null;

      try {
        source.stop();
      } catch {
        // Source đã kết thúc hoặc chưa bắt đầu
      }

      source.disconnect();
    }

    this.setSirenState("idle");

    console.debug("[SIREN] Dừng báo động");
  }

  // Bật / tắt báo động
  async toggleSiren(): Promise<void> {
    if (this.sirenState !== "idle") {
      this.stopSiren();

      return;
    }

    await this.startSiren();
  }

  // Kiểm tra có đang phát báo động không
  isSirenPlaying(): boolean {
    return this.sirenState === "playing";
  }
}

export const speechService = new SpeechService();
