"use client";

import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";

export function RegisterForm() {
  const router = useRouter();
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const payload = {
      name: formData.get("name"),
      email: formData.get("email"),
      password: formData.get("password"),
    };

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        let data;
        try {
          data = await response.json();
        } catch (parseError) {
          // ignore JSON parse errors and fall back to generic message
        }
        throw new Error(data?.error ?? "Không thể tạo tài khoản");
      }

      await signIn("credentials", {
        redirect: false,
        email: payload.email,
        password: payload.password,
        callbackUrl: "/",
      });

      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err.message ?? "Không thể đăng ký");
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Tạo tài khoản mới</h1>
        <p className="mt-2 text-sm text-slate-500">
          Tham gia Kitkap để cộng tác cùng đội nhóm của bạn.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label htmlFor="name" className="text-sm font-medium text-slate-700">
            Họ và tên
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            autoComplete="name"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-300"
            placeholder="Nguyễn Văn A"
          />
        </div>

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
            placeholder="ban@example.com"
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
          <p className="text-xs text-slate-500">Tối thiểu 8 ký tự.</p>
        </div>

        {error ? (
          <p className="text-sm text-rose-500">{error}</p>
        ) : null}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-lg bg-violet-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Đang tạo tài khoản…" : "Tạo tài khoản"}
        </button>
      </form>

      <p className="text-sm text-slate-500">
        Đã có tài khoản?{" "}
        <Link href="/login" className="text-violet-500 hover:text-violet-400">
          Đăng nhập
        </Link>
      </p>
    </div>
  );
}
