"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();

  useEffect(() => {
    // In Databricks Apps, users are already authenticated via OAuth
    // Redirect to upload page (default landing page)
    router.push("/upload");
  }, [router]);

  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center">
        <p className="text-muted-foreground">
          Redirecting... Users are authenticated via Databricks OAuth
        </p>
      </div>
    </div>
  );
}
