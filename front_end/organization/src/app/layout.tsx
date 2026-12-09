import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Donazion | Organization",
  description: "Manage donation centers, item categories, and donation inventory.",
};

export default function Layout({
  children
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body style={{ paddingTop: "42px" }}>
        {children}
      </body>
    </html>
  );
}