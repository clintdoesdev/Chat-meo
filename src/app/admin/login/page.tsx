import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin/login-form";
import { Logo } from "@/components/meo-mark";
import { getAdminConfig, hasAdminSession } from "@/lib/admin/session";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  if (await hasAdminSession()) redirect("/");
  const config = getAdminConfig();

  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-12">
      <div className="w-full max-w-[380px]">
        <div className="mb-8 flex items-center justify-between">
          <Logo size={26} />
          <span className="text-[12.5px] font-medium text-faint">Admin</span>
        </div>
        <div className="rounded-card border border-line bg-surface p-6 shadow-card">
          <h1 className="text-[18px] font-semibold tracking-tight">Sign in</h1>
          {config.enabled ? (
            <>
              <p className="mt-1 text-[13px] text-muted">Founder access to Chatmeo usage.</p>
              <AdminLoginForm />
            </>
          ) : (
            <p className="mt-3 text-[13px] leading-relaxed text-muted">
              The admin dashboard is turned off. {config.reason} Then redeploy.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
