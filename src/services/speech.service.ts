class SpeechService {
  private audioContext: AudioContext | null = null;

  private buffers = new Map<string, AudioBuffer>();

  private sources = new Set<AudioBufferSourceNode>();

  private loading = new Map<string, Promise<AudioBuffer>>();

  private playbackId = 0;

  // Thời điểm (theo đồng hồ AudioContext) mà hàng đợi đọc xong
  private nextStartTime = 0;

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
  stop(): void {
    // Hủy mọi yêu cầu đang tải dở (play / enqueue)
    this.playbackId++;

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
  async enqueue(
    names: string[],
    { gap = 0, speed = 1, pause = 0.6, maxBacklog = 15 } = {},
  ): Promise<void> {
    if (names.length === 0) return;

    if (!Number.isFinite(speed) || speed <= 0) {
      throw new Error("Tốc độ phát không hợp lệ");
    }

    // Ghi nhớ đời phát hiện tại, stop() sẽ tăng số này
    const playbackId = this.playbackId;

    const context = this.getContext();

    const buffers = await Promise.all(
      names.map((name) => this.loadBuffer(name)),
    );

    // stop() đã được gọi trong lúc đang tải file
    if (playbackId !== this.playbackId) return;

    if (context.state !== "running") {
      console.warn("[AUDIO] AudioContext chưa được mở khóa");
      return;
    }

    // Hàng đợi quá dài thì bỏ, tránh đọc thông tin đã cũ
    if (this.nextStartTime - context.currentTime > maxBacklog) return;

    const start = Math.max(context.currentTime + 0.05, this.nextStartTime);

    this.nextStartTime = this.schedule(buffers, start, gap, speed) + pause;
  }

  // Kiểm tra trạng thái âm thanh
  isPlaying(): boolean {
    return this.sources.size > 0;
  }

  // Giải phóng tài nguyên
  async dispose(): Promise<void> {
    this.stop();

    this.buffers.clear();

    if (this.audioContext) {
      await this.audioContext.close();
      this.audioContext = null;
    }
  }
}

export const speechService = new SpeechService();
