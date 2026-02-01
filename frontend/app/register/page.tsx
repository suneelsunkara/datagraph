"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function RegisterPage() {
  const router = useRouter();

  useEffect(() => {
    // In Databricks Apps, user management is handled by Databricks
    // Redirect to upload page (default landing page)
    router.push("/upload");
  }, [router]);

  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center">
        <p className="text-muted-foreground">
          User registration is handled by Databricks workspace management
        </p>
      </div>
    </div>
  );
}
