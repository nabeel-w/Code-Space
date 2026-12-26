export type Template = {
  id: string;
  label: string;
  description: string;
  /** Folder under sandbox/, and under /srv in the snapshot. */
  project: "web" | "next";
  /** The dev server. It always listens on port 3000. */
  command: readonly [string, ...string[]];
  /** Files the user starts with and can edit. The first one is opened. */
  files: Readonly<Record<string, string>>;
};

// The native loader does not write a temporary file next to the config, which is read-only here.
const VITE = ["node_modules/.bin/vite", "--configLoader", "native"] as const;

const STYLES = `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #050805;
  color: #c9f5d3;
  font-family: ui-monospace, monospace;
}

button {
  padding: 0.5rem 1rem;
  border: 1px solid #00ff66;
  border-radius: 4px;
  background: transparent;
  color: #00ff66;
  font: inherit;
  cursor: pointer;
}

a {
  color: #00ff66;
  margin-right: 1rem;
}
`;

export const TEMPLATES = [
  {
    id: "react",
    label: "React",
    description: "Components with Vite",
    project: "web",
    command: VITE,
    files: {
      "src/App.tsx": `import { useState } from "react";

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <main>
      <h1>Hello, React!</h1>
      <button onClick={() => setCount(count + 1)}>Clicked {count} times</button>
    </main>
  );
}
`,
      "src/styles.css": STYLES,
    },
  },
  {
    id: "tanstack",
    label: "React + TanStack",
    description: "TanStack Router and Query, with Vite",
    project: "web",
    command: VITE,
    files: {
      "src/App.tsx": `import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { Home } from "./Home";

const rootRoute = createRootRoute({
  component: () => (
    <main>
      <nav>
        <Link to="/">Home</Link>
        <Link to="/about">About</Link>
      </nav>
      <Outlet />
    </main>
  ),
});

const routes = [
  createRoute({ getParentRoute: () => rootRoute, path: "/", component: Home }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/about",
    component: () => <h1>About</h1>,
  }),
];

const router = createRouter({ routeTree: rootRoute.addChildren(routes) });
const queryClient = new QueryClient();

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
`,
      "src/Home.tsx": `import { useQuery } from "@tanstack/react-query";

// The sandbox has no network access, so this stands in for an API call.
async function fetchMessage() {
  await new Promise((resolve) => setTimeout(resolve, 600));
  return "Hello, TanStack!";
}

export function Home() {
  const { data, isPending, refetch, isFetching } = useQuery({
    queryKey: ["message"],
    queryFn: fetchMessage,
  });

  return (
    <>
      <h1>{isPending ? "Loading…" : data}</h1>
      <button onClick={() => refetch()} disabled={isFetching}>
        {isFetching ? "Fetching…" : "Fetch again"}
      </button>
    </>
  );
}
`,
      "src/styles.css": STYLES,
    },
  },
  {
    id: "nextjs",
    label: "Next.js",
    description: "App Router with server components and route handlers",
    project: "next",
    command: ["node_modules/.bin/next", "dev", "-p", "3000"],
    files: {
      "app/page.tsx": `import { Counter } from "./counter";

export default function Page() {
  // This runs on the server, inside the sandbox.
  const renderedAt = new Date().toLocaleTimeString("en");

  return (
    <main>
      <h1>Hello, Next.js!</h1>
      <p>Rendered on the server at {renderedAt}</p>
      <Counter />
    </main>
  );
}
`,
      "app/counter.tsx": `"use client";

import { useState } from "react";

export function Counter() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>Clicked {count} times</button>;
}
`,
      "app/api/hello/route.ts": `export function GET() {
  return Response.json({ message: "Hello from a route handler" });
}
`,
      "app/globals.css": STYLES,
    },
  },
] as const satisfies readonly Template[];

export type TemplateId = (typeof TEMPLATES)[number]["id"];

export const TEMPLATE_IDS = TEMPLATES.map((template) => template.id) as [
  TemplateId,
  ...TemplateId[],
];

export function getTemplate(id: TemplateId): Template {
  return TEMPLATES.find((template) => template.id === id)!;
}

const EXTENSION = /\.(?:tsx?|jsx?|css|json|svg)$/;
// Letters, digits and the characters Next.js uses in route folders. No leading dots, so never "..".
const SEGMENT = /^[A-Za-z0-9_@([][A-Za-z0-9_\-.()[\]]{0,63}$/;

/** Source files only: configuration and node_modules stay as they are in the image. */
export function isEditablePath(template: TemplateId, path: string): boolean {
  const root = getTemplate(template).project === "web" ? "src" : "app";
  const [first, ...rest] = path.split("/");
  return (
    first === root &&
    rest.length > 0 &&
    rest.length <= 8 &&
    rest.every((segment) => SEGMENT.test(segment)) &&
    EXTENSION.test(path)
  );
}
