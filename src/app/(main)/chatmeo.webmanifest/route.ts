import { NextResponse } from "next/server";

/** Makes the seller dashboard installable ("Install app" / "Add to Home Screen") — on iOS that's
 * also what unlocks push notifications for handoffs and new customer messages at all. */
export function GET() {
  return NextResponse.json(
    {
      id: "/app",
      name: "Chatmeo",
      short_name: "Chatmeo",
      description: "Your bots, inbox, and customer conversations.",
      start_url: "/app/inbox?source=pwa",
      scope: "/",
      display: "standalone",
      background_color: "#09090b",
      theme_color: "#09090b",
      icons: [
        { src: "/icons/app/192", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icons/app/512", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icons/app/192", sizes: "192x192", type: "image/png", purpose: "maskable" },
        { src: "/icons/app/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } },
  );
}
