import type { Metadata } from "next";
import { QrCode } from "./QrCode";

export const metadata: Metadata = { title: "My QR code | Dermaskin Rewards" };

export default function QrPage() {
  return <QrCode />;
}
