import "@fontsource/space-grotesk/latin-400.css";
import "@fontsource/space-grotesk/latin-700.css";
import "./style.css";
import "./feed.css";
export const metadata = {
  applicationName: "LoopBadger",
  icons: { icon: "/loopbadger.svg", apple: "/loopbadger-apple.png" },
  title: "LoopBadger • Community arcade",
  description: "Play free browser games on LoopBadger. No account required.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
