import type { Metadata } from "next";
import { Check } from "lucide-react";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { DeleteAccount } from "@/components/account/delete-account";
import { NameForm, PasswordForm } from "@/components/account/forms";
import { Sessions } from "@/components/account/sessions";
import { GoogleButton } from "@/components/auth/google-button";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/db";
import { env } from "@/env";
import { describeDevice } from "@/lib/device";
import { googleError } from "@/lib/google-error";
import { listSessions, signInMethods } from "@/server/account";
import { currentSession } from "@/server/auth";

export const metadata: Metadata = { title: "Settings" };

const HOUR = 60 * 60 * 1000;
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

/** Exact to the hour, because that is how often a session records its use. */
function ago(time: Date): string {
  const hours = Math.floor((Date.now() - time.getTime()) / HOUR);
  if (hours < 1) return "in the last hour";
  return hours < 24
    ? relative.format(-hours, "hour")
    : relative.format(-Math.floor(hours / 24), "day");
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-5">
        <h2 className="text-base font-medium">{title}</h2>
        {children}
      </CardContent>
    </Card>
  );
}

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const current = await currentSession();
  if (!current) redirect("/login?next=/settings");
  const { user, session } = current;
  const [sessions, methods, { error }] = await Promise.all([
    listSessions(db(), user.id),
    signInMethods(db(), user.id),
    searchParams,
  ]);
  const hasPassword = methods.includes("credential");
  const hasGoogle = methods.includes("google");
  const problem = googleError(error);

  return (
    <>
      <h1 className="font-mono text-2xl font-bold">Settings</h1>

      <Section title="You">
        <NameForm name={user.name} />
        <div>
          <p className="font-medium">Email</p>
          <p className="mt-1 text-muted-foreground">{user.email}</p>
        </div>
      </Section>

      <Section title="Signing in">
        {(hasGoogle || env().GOOGLE_CLIENT_ID) && (
          <div className="flex flex-col items-start gap-3">
            {problem && (
              <p role="alert" className="text-destructive">
                {problem}
              </p>
            )}
            {hasGoogle ? (
              <p className="flex items-center gap-2">
                <Check className="size-4 text-primary" aria-hidden /> Google is connected
              </p>
            ) : (
              <>
                <p className="text-muted-foreground">
                  Connect the Google account that uses {user.email} to sign in without a password.
                </p>
                <GoogleButton connect next="/settings" />
              </>
            )}
          </div>
        )}
        {hasPassword ? (
          <PasswordForm />
        ) : (
          <p className="text-muted-foreground">You sign in with Google, so you have no password.</p>
        )}
      </Section>

      <Section title="Devices">
        <Sessions
          sessions={sessions.map(({ id, userAgent, ipAddress, createdAt, updatedAt }) => {
            const { name, mobile } = describeDevice(userAgent);
            return {
              ...{ id, ipAddress, mobile, device: name, current: id === session.id },
              lastUsed: ago(updatedAt),
              signedIn: createdAt.toLocaleDateString("en", {
                ...{ day: "numeric", month: "short", year: "numeric", timeZone: "UTC" },
              }),
            };
          })}
        />
      </Section>

      <Section title="Delete account">
        <p className="max-w-2xl text-muted-foreground">
          Deletes your saved code, environment variables, sessions and activity. What your runs cost
          is kept without your name, because all users share one allowance.
        </p>
        <div>
          <DeleteAccount hasPassword={hasPassword} />
        </div>
      </Section>
    </>
  );
}
