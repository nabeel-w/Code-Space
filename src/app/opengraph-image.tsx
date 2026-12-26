import { card, CARD_SIZE } from "@/lib/card";

export const alt = "Code-Space: every run gets its own tiny computer";
export const size = CARD_SIZE;
export const contentType = "image/png";

export default function Image() {
  return card("Every run gets its own tiny computer", "11 languages, live previews, a terminal");
}
