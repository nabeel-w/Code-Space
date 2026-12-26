export const SITE = {
  name: "Code-Space",
  title: "Run code online in a sealed sandbox",
  description:
    "Write code in your browser and run it in its own microVM. 11 languages, live React and Next.js previews, and a real Linux terminal. Free with an account.",
  repository: "https://github.com/nabeel-w/Code-Space",
};

/** Pages that set their own Open Graph data have to repeat this, because Next.js replaces it. */
export const OPEN_GRAPH = { type: "website", siteName: SITE.name, locale: "en" } as const;
