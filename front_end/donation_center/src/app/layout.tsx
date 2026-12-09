import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
    title: "Donazion | Donation Center",
    description: "Manage donation center registration and inventory."
};

export default function RootLayout({
    children
}: LayoutProps<"/">) {

    return (
        <html lang="en">
            <body>{children}</body>
        </html>
    );
}