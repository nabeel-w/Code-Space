import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-mono text-4xl font-bold text-primary">code-space</h1>
      <p className="max-w-prose text-muted-foreground">
        Version 2 is being built. Write code in the browser and run it in an isolated microVM.
      </p>
      <Button asChild size="lg">
        <Link href="/register">Create an account</Link>
      </Button>
    </main>
  );
}
