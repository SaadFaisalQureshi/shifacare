import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ShifaCare",
    short_name: "ShifaCare",
    description: "Book and manage family clinic appointments with ShifaCare.",
    start_url: "/",
    display: "standalone",
    background_color: "#fff4dc",
    theme_color: "#173681",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
