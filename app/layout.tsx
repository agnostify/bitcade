import "@fontsource/space-grotesk/latin-400.css";
import "@fontsource/space-grotesk/latin-700.css";
import "./style.css";
import "./feed.css";
export const metadata = {
  applicationName: "Slopcade",
  icons: { icon: "/slopcade.svg", apple: "/slopcade-apple.png" },
  title: "Slopcade • Community arcade",
  description: "Build, share and play free browser games.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
