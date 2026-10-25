import type { Metadata } from "next";
import LoginForm from "./login-form";

export const metadata: Metadata = {
  title: "Login Pemilik | BetPay",
  description: "Masuk ke akun pemilik untuk mengelola data pengeluaran pribadi.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function LoginPage() {
  return (
    <main className="flex-1 flex flex-col justify-center px-6 py-12">
      <LoginForm />
    </main>
  );
}
