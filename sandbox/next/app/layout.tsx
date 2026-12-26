import "./globals.css";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script src="/console.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}
