"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export function LoginForm({ callbackUrl }) {
  const router = useRouter();
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const email = formData.get("email");
    const password = formData.get("password");

    const result = await signIn("credentials", {
      redirect: false,
      email,
      password,
      callbackUrl: callbackUrl ?? "/",
    });

    if (result?.error) {
        const message = result.error === "CredentialsSignin"
          ? "Email hoặc mật khẩu không chính xác"
          : result.error;
      setError(message);
      setIsSubmitting(false);
      return;
    }

    router.push(callbackUrl ?? "/");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Đăng nhập</h1>
        <p className="mt-2 text-sm text-slate-500">
          Nhập thông tin tài khoản để truy cập không gian làm việc.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="email" className="text-sm font-medium text-slate-700">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-300"
            placeholder="you@example.com"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="password" className="text-sm font-medium text-slate-700">
            Mật khẩu
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-300"
            placeholder="••••••••"
          />
        </div>

        {error ? (
          <p className="text-sm text-rose-500">{error}</p>
        ) : null}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-lg bg-violet-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Đang đăng nhập…" : "Đăng nhập"}
        </button>
      </form>

      <div className="space-y-4">
        <button
          type="button"
          disabled
          className="w-full rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-400 opacity-60"
        >
          Đăng nhập với Google (sắp ra mắt)
        </button>
        <p className="text-sm text-slate-500">
          Chưa có tài khoản?{" "}
          <Link href="/register" className="text-violet-500 hover:text-violet-400">
            Đăng ký ngay
          </Link>
        </p>
      </div>
    </div>
  );
}
