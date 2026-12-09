import type { Metadata } from "next";
import { BoxProvider } from "./box_provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Donazion | Donor",
  description: "Find donation centers, prepare donations, and generate donation receipts.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <BoxProvider>{children}</BoxProvider>
      </body>
    </html>
  );
}
