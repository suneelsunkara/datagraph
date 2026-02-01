"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { User, LogOut, Building2, Shield, Loader2 } from "lucide-react";
import { fetchCurrentUser, logout, type User as UserType } from "@/lib/auth";
import { useRouter } from "next/navigation";

export function UserBadge() {
  const router = useRouter();
  const [user, setUser] = useState<UserType | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Fetch current user from Databricks OAuth
    const loadUser = async () => {
      setLoading(true);
      try {
        const currentUser = await fetchCurrentUser();
        setUser(currentUser);
      } catch (error) {
        console.error("[UserBadge] Error loading user:", error);
      } finally {
        setLoading(false);
      }
    };

    loadUser();
  }, []);

  const handleLogout = () => {
    logout();
    // Note: In Databricks Apps, logout is handled by Databricks
    // This just clears the local cache
  };

  // Show loading state
  if (loading) {
    return (
      <div className="p-4 border-t bg-gradient-to-br from-primary/10 to-primary/5">
        <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Loading user...</span>
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="p-4 border-t bg-gradient-to-br from-primary/10 to-primary/5">
      {/* Organization/Customer Header */}
      <div className="flex items-center gap-2 mb-3 pb-2 border-b">
        <Building2 className="h-4 w-4 text-primary" />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-primary truncate">
            {user.org_name || user.org.toUpperCase()}
          </p>
        </div>
        {user.role === "admin" && (
          <Badge variant="secondary" className="text-xs px-2 py-0">
            <Shield className="h-3 w-3 mr-1" />
            Admin
          </Badge>
        )}
      </div>

      {/* User Info */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="rounded-full bg-primary p-2.5">
            <User className="h-5 w-5 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold truncate">{user.name}</p>
            <p className="text-xs text-muted-foreground truncate">{user.email}</p>
          </div>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={handleLogout}
          className="shrink-0"
          title="Logout"
        >
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

