import type { MetadataRoute } from "next";

// PWA manifest (SPEC-phase8 B8). Colors match globals.css's default (light)
// palette — --bg/--accent.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Job Search",
    short_name: "Job Search",
    description: "Job Search Builder — track applications, score jobs, and generate cover letters.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f7fb",
    theme_color: "#4338ca",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
