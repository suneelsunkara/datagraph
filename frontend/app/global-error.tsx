"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global error boundary caught:", error);
  }, [error]);

  return (
    <html>
      <body>
        <div style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "100vh",
          padding: "24px",
          fontFamily: "system-ui, sans-serif"
        }}>
          <div style={{
            maxWidth: "500px",
            width: "100%",
            padding: "32px",
            border: "1px solid #ef4444",
            borderRadius: "8px",
            backgroundColor: "#fff"
          }}>
            <h1 style={{ fontSize: "24px", fontWeight: "bold", color: "#ef4444", marginBottom: "16px" }}>
              ⚠️ Critical Error
            </h1>
            <p style={{ color: "#666", marginBottom: "16px" }}>
              A critical error occurred. Please try refreshing the page.
            </p>
            <div style={{
              padding: "12px",
              backgroundColor: "#f3f4f6",
              borderRadius: "4px",
              fontFamily: "monospace",
              fontSize: "14px",
              marginBottom: "16px",
              overflowX: "auto"
            }}>
              {error.message || "Unknown error"}
            </div>
            {error.digest && (
              <p style={{ fontSize: "12px", color: "#999", marginBottom: "16px" }}>
                Error ID: {error.digest}
              </p>
            )}
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                onClick={reset}
                style={{
                  padding: "8px 16px",
                  backgroundColor: "#3b82f6",
                  color: "white",
                  border: "none",
                  borderRadius: "4px",
                  cursor: "pointer",
                  fontWeight: "500"
                }}
              >
                Try Again
              </button>
              <button
                onClick={() => (window.location.href = "/")}
                style={{
                  padding: "8px 16px",
                  backgroundColor: "#e5e7eb",
                  color: "#374151",
                  border: "none",
                  borderRadius: "4px",
                  cursor: "pointer",
                  fontWeight: "500"
                }}
              >
                Go Home
              </button>
            </div>
          </div>
        </div>
      </body>
    </html>
  );
}

