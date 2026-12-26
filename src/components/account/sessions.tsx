"use client";

import { Laptop, Smartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api, messageOf } from "@/lib/api-client";

export type SessionInfo = {
  id: string;
  device: string;
  mobile: boolean;
  ipAddress: string | null;
  lastUsed: string;
  signedIn: string;
  current: boolean;
};

export function Sessions({ sessions }: { sessions: SessionInfo[] }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function end(path: string) {
    setPending(true);
    try {
      await api("DELETE", path);
      toast.success("Signed out.");
    } catch (error) {
      toast.error(messageOf(error));
    }
    setPending(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col items-start gap-4">
      <ul className="w-full divide-y">
        {sessions.map(({ id, device, mobile, ipAddress, lastUsed, signedIn, current }) => {
          const Icon = mobile ? Smartphone : Laptop;
          return (
            <li key={id} className="flex items-center gap-4 py-3 first:pt-0">
              <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {device}
                  {current && (
                    <Badge variant="outline" className="text-primary">
                      This device
                    </Badge>
                  )}
                </p>
                <p className="text-muted-foreground">
                  {current ? "Active now" : `Last used ${lastUsed}`}, signed in {signedIn}
                  {ipAddress && `, from ${ipAddress}`}
                </p>
              </div>
              {!current && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  aria-label={`Sign out ${device}`}
                  onClick={() => end(`/api/account/sessions/${id}`)}
                >
                  Sign out
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {sessions.length > 1 && (
        <Button variant="outline" disabled={pending} onClick={() => end("/api/account/sessions")}>
          Sign out all other devices
        </Button>
      )}
    </div>
  );
}
