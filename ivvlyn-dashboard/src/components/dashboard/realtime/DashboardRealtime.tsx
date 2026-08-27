"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Props = {
  clientId: string;
};

/**
 * Live updates for dashboard pages (SSP, Airen, or any tenant via clientId).
 * Inbox + leads table manage their own postgres_changes — skip full RSC refresh there.
 */
export default function DashboardRealtime({ clientId }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const timeoutRef = useRef<number | null>(null);
  const pathnameRef = useRef(pathname);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!clientId) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    let mounted = true;

    const scheduleRefresh = () => {
      if (!mounted) return;
      const path = pathnameRef.current ?? "";
      // Conversations + leads have local Realtime merge; avoid expensive full refresh.
      if (
        path.includes("/conversations") ||
        /\/leads(\/|$|\?)/.test(path)
      ) {
        return;
      }
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      timeoutRef.current = window.setTimeout(() => {
        router.refresh();
      }, 1500);
    };

    const channel = supabase
      .channel("ivvlyn-client-rt")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "leads",
          filter: `client_id=eq.${clientId}`,
        },
        () => {
          scheduleRefresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "leads",
          filter: `client_id=eq.${clientId}`,
        },
        () => {
          scheduleRefresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "conversations",
          filter: `client_id=eq.${clientId}`,
        },
        () => {
          scheduleRefresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "conversations",
          filter: `client_id=eq.${clientId}`,
        },
        () => {
          scheduleRefresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "activities",
          filter: `client_id=eq.${clientId}`,
        },
        () => {
          scheduleRefresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "site_visits",
          filter: `client_id=eq.${clientId}`,
        },
        () => {
          scheduleRefresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "site_visits",
          filter: `client_id=eq.${clientId}`,
        },
        () => {
          scheduleRefresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        () => {
          // Messages are high-volume; inbox/leads handle their own subscriptions.
          // Avoid full RSC refresh storms on every WhatsApp row.
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
        },
        () => {
          // no-op — see INSERT handler
        }
      );

    channel.subscribe();

    return () => {
      mounted = false;
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      void supabase.removeChannel(channel);
    };
  }, [clientId, router]);

  return null;
}

