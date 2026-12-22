import axios from "axios";
import type { ScrapedLinkMetadata } from "@/types/analysisLinks";

/**
 * Clean and decode HTML entities from titles & descriptions
 */
function cleanHtmlText(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Scrapes title, OpenGraph description, domain, and favicon for any valid URL
 */
export async function scrapeLinkMetadata(
  inputUrl: string
): Promise<ScrapedLinkMetadata> {
  let targetUrl = inputUrl.trim();
  if (!targetUrl.startsWith("http://") && !targetUrl.startsWith("https://")) {
    targetUrl = `https://${targetUrl}`;
  }

  let domain = "";
  try {
    const parsed = new URL(targetUrl);
    domain = parsed.hostname.replace(/^www\./, "");
  } catch {
    domain = targetUrl;
  }

  const defaultFavicon = `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;

  try {
    const response = await axios.get(targetUrl, {
      timeout: 6000,
      maxRedirects: 5,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    const html = typeof response.data === "string" ? response.data : "";

    // 1. Extract OpenGraph or Twitter title first, fall back to <title>
    let title = "";
    const ogTitleMatch = html.match(
      /<meta\s+(?:property|name)=["']og:title["']\s+content=["'](.*?)["']/i
    );
    const twitterTitleMatch = html.match(
      /<meta\s+(?:property|name)=["']twitter:title["']\s+content=["'](.*?)["']/i
    );
    const titleTagMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);

    if (ogTitleMatch && ogTitleMatch[1]) {
      title = cleanHtmlText(ogTitleMatch[1]);
    } else if (twitterTitleMatch && twitterTitleMatch[1]) {
      title = cleanHtmlText(twitterTitleMatch[1]);
    } else if (titleTagMatch && titleTagMatch[1]) {
      title = cleanHtmlText(titleTagMatch[1]);
    }

    // 2. Extract description
    let description = "";
    const ogDescMatch = html.match(
      /<meta\s+(?:property|name)=["']og:description["']\s+content=["'](.*?)["']/i
    );
    const metaDescMatch = html.match(
      /<meta\s+(?:property|name)=["']description["']\s+content=["'](.*?)["']/i
    );

    if (ogDescMatch && ogDescMatch[1]) {
      description = cleanHtmlText(ogDescMatch[1]);
    } else if (metaDescMatch && metaDescMatch[1]) {
      description = cleanHtmlText(metaDescMatch[1]);
    }

    // Default fallback title if none found
    if (!title) {
      title = domain.charAt(0).toUpperCase() + domain.slice(1);
    }

    return {
      url: targetUrl,
      title,
      description,
      domain,
      faviconUrl: defaultFavicon,
    };
  } catch {
    // If request fails (e.g. timeout, 403, network error), generate clean fallback title
    const fallbackTitle = domain
      ? domain.charAt(0).toUpperCase() + domain.slice(1)
      : targetUrl;
    return {
      url: targetUrl,
      title: fallbackTitle,
      description: "",
      domain,
      faviconUrl: defaultFavicon,
    };
  }
}
