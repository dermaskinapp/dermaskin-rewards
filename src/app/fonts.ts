import { Inter, Nunito } from "next/font/google";

// Heading font. Nunito stands in until the Bree web licence is bought:
// to switch, replace this one definition (e.g. with next/font/local and the
// Bree files) and keep the variable name.
export const headingFont = Nunito({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-heading-face",
});

export const bodyFont = Inter({
  subsets: ["latin"],
  variable: "--font-body-face",
});
