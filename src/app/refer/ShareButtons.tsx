"use client";

import { useState } from "react";
import { whatsappUrl } from "@/lib/referral-text";

export function ShareButtons({
  link,
  message,
}: {
  link: string;
  message: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Older browsers: fall back to a hidden text box.
      const box = document.createElement("textarea");
      box.value = link;
      document.body.appendChild(box);
      box.select();
      document.execCommand("copy");
      box.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="mt-4 space-y-3">
      <a
        href={whatsappUrl(message)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-14 w-full items-center justify-center rounded-xl bg-[#1B7F4B] px-5 text-lg font-bold text-white"
      >
        Share on WhatsApp
      </a>
      <button
        type="button"
        onClick={copy}
        className="flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-navy px-5 font-bold"
      >
        {copied ? "Link copied" : "Copy my link"}
      </button>
      <p className="sr-only" role="status">
        {copied ? "Your invite link is copied." : ""}
      </p>
    </div>
  );
}
