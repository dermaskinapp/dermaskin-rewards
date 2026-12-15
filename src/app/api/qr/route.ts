import QRCode from "qrcode";
import { getCurrentPatient } from "@/lib/auth/patient";
import { createQrToken } from "@/lib/qr";

// A fresh signed QR code for the signed-in patient (valid about 1-2 minutes).
export async function GET() {
  const patient = await getCurrentPatient();
  if (!patient) return Response.json({ error: "signed_out" }, { status: 401 });
  const { token, expiresAt } = createQrToken(patient.memberCode);
  const svg = await QRCode.toString(token, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 1,
    color: { dark: "#003F5E", light: "#FFFFFF" },
  });
  return Response.json(
    { svg, memberCode: patient.memberCode, expiresAt },
    { headers: { "Cache-Control": "no-store" } },
  );
}
