import { domainsMatch, extractDomain } from "./urlUtils";

export interface WebsiteSource {
  websiteUrl?: string;
  domain?: string;
}

export function isSameHost(urlA: string, urlB: string): boolean {
  const host = extractDomain(urlA);
  return host !== null && host === extractDomain(urlB);
}

export function resolveWebsiteDomain(websiteUrl: string, source: WebsiteSource): string {
  const host = extractDomain(websiteUrl);
  if (!host) return "";
  const keepsSource =
    !!source.domain &&
    isSameHost(websiteUrl, source.websiteUrl ?? "") &&
    domainsMatch(host, source.domain);
  return keepsSource && source.domain ? source.domain : host;
}
