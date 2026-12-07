type LoadingProps = {
  message?: string;
};

export default function Loading({
  message = "Đang tải dữ liệu...",
}: LoadingProps) {
  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-white/80 backdrop-blur-sm">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-blue-600" />

      <span className="text-sm font-medium text-gray-500">{message}</span>
    </div>
  );
}
