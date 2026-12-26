import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE } from "./site";

export const CARD_SIZE = { width: 1200, height: 630 };

/** The picture shown when a page is shared. Drawn at build time. */
export async function card(title: string, note: string) {
  const dome = await readFile(join(process.cwd(), "src/assets/dome-card.jpg"), "base64");
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        background: "#000200",
        color: "#c9f5d3",
      }}
    >
      <div
        style={{
          width: 620,
          paddingLeft: 72,
          display: "flex",
          flexDirection: "column",
          gap: 28,
        }}
      >
        <div style={{ display: "flex", fontSize: 34, color: "#00ff66" }}>{`>_ ${SITE.name}`}</div>
        <div style={{ display: "flex", fontSize: 68, fontWeight: 700, lineHeight: 1.08 }}>
          {title}
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#7fae8b" }}>{note}</div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a PNG */}
      <img src={`data:image/jpeg;base64,${dome}`} width={570} height={587} />
    </div>,
    CARD_SIZE,
  );
}
