// Which phone and browser this is, to show the right install steps.
export type InstallMode =
  | "server"
  | "installed"
  | "in-app" // inside WhatsApp, Facebook, Instagram, Gmail etc.
  | "ios-safari"
  | "ios-other"
  | "samsung"
  | "android-chrome"
  | "android-other"
  | "desktop";

export function detectMode(
  ua: string,
  standalone: boolean,
  installed: boolean,
): InstallMode {
  if (standalone || installed) return "installed";
  if (
    /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Snapchat|GSA\/|; wv\)/i.test(ua)
  )
    return "in-app";
  if (/iphone|ipad|ipod/i.test(ua))
    return /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua) ? "ios-other" : "ios-safari";
  if (/SamsungBrowser/i.test(ua)) return "samsung";
  if (/android/i.test(ua))
    return /Chrome\//.test(ua) &&
      !/EdgA|OPR|Firefox|MiuiBrowser|HeyTap/i.test(ua)
      ? "android-chrome"
      : "android-other";
  return "desktop";
}

/** Runs in <head> before the app loads, so the offer is never missed. */
export const CAPTURE_INSTALL_SCRIPT = `window.addEventListener("beforeinstallprompt",function(e){window.__dsInstall=e;window.dispatchEvent(new Event("ds-install"))});window.addEventListener("appinstalled",function(){window.__dsInstall=null;window.__dsInstalled=true;window.dispatchEvent(new Event("ds-install"))});`;
