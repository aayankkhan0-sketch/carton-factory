import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-4">
      <div className="w-full max-w-sm rounded-xl border bg-white p-6">
        <h1 className="text-2xl font-bold">Carton Factory</h1>
        <p className="mb-6 text-gray-500">Log in to continue</p>
        <LoginForm />
      </div>
    </div>
  );
}

