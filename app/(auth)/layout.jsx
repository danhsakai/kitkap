import Link from "next/link";

export const metadata = {
  title: "Chào mừng đến Kitkap",
  description: "Đăng nhập để truy cập dự án của bạn",
};

export default function AuthLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col items-center justify-center px-4 py-16">
      <Link href="/" className="mb-10 text-3xl font-semibold tracking-tight text-violet-600">
        Kitkap
      </Link>
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-xl p-8">
        {children}
      </div>
      <p className="mt-8 text-xs text-slate-500">
        © {new Date().getFullYear()} Kitkap. Mọi quyền được bảo lưu.
      </p>
    </div>
  );
}
