const playerOrigin =
  process.env.NEXT_PUBLIC_PLAYER_ORIGIN ||
  (process.env.VERCEL_ENV === "production"
    ? "https://bitcade-cartridge.vercel.app"
    : "");
export default {
  devIndicators: false,
  serverExternalPackages: ["node:sqlite", "postgres"],
  env: { NEXT_PUBLIC_PLAYER_ORIGIN: playerOrigin },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; " +
              (playerOrigin ? "frame-src " + playerOrigin : ""),
          },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};
