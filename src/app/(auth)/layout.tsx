import { redirect } from "next/navigation";
import { currentUser } from "@/server/auth";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await currentUser()) redirect("/workspace");
  return <main className="flex flex-1 items-center justify-center p-6">{children}</main>;
}
