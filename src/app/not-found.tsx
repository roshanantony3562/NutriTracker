import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";

export default function NotFound() {
  return (
    <AuthShell title="Page not found" sub="It may have been removed, or you don't have access to it." back="/dashboard">
      <Link href="/dashboard" className="btn-primary w-full">
        Go to Home
      </Link>
    </AuthShell>
  );
}
