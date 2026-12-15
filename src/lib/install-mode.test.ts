import { describe, expect, it } from "vitest";
import { detectMode } from "./install-mode";

const UA = {
  chromeAndroid:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  samsung:
    "Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36",
  miui: "Mozilla/5.0 (Linux; U; Android 14; en-gb; 24095PCADG Build/UKQ1) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/116.0.0.0 Mobile Safari/537.36 XiaoMi/MiuiBrowser/14.10.1-gn",
  webview:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36",
  instagram:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.2.20.106",
  iphoneSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iphoneChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  desktop:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

describe("detectMode (which install steps to show)", () => {
  it("knows each phone and browser", () => {
    expect(detectMode(UA.chromeAndroid, false, false)).toBe("android-chrome");
    expect(detectMode(UA.samsung, false, false)).toBe("samsung");
    expect(detectMode(UA.miui, false, false)).toBe("android-other");
    expect(detectMode(UA.webview, false, false)).toBe("in-app");
    expect(detectMode(UA.instagram, false, false)).toBe("in-app");
    expect(detectMode(UA.iphoneSafari, false, false)).toBe("ios-safari");
    expect(detectMode(UA.iphoneChrome, false, false)).toBe("ios-other");
    expect(detectMode(UA.desktop, false, false)).toBe("desktop");
  });
  it("says installed when opened from the home screen", () => {
    expect(detectMode(UA.samsung, true, false)).toBe("installed");
    expect(detectMode(UA.chromeAndroid, false, true)).toBe("installed");
  });
});
