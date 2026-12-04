export function extractDomain(url: string): string | null {
  if (!url || typeof url !== 'string') {
    return null;
  }

  try {
    const urlWithProtocol = url.startsWith('http://') || url.startsWith('https://')
      ? url
      : `https://${url}`;

    const parsedUrl = new URL(urlWithProtocol);
    let hostname = parsedUrl.hostname;

    if (hostname.includes(':')) {
      hostname = hostname.split(':')[0];
    }

    hostname = hostname.toLowerCase();

    if (hostname.startsWith('www.')) {
      hostname = hostname.substring(4);
    }

    if (!hostname || hostname === 'localhost' || isValidDomain(hostname)) {
      return hostname;
    }

    return null;
  } catch {
    return null;
  }
}

function isValidDomain(domain: string): boolean {
  const domainRegex = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i;
  return domainRegex.test(domain);
}

export function processWebsiteUrl(url: string): { websiteUrl: string; domain: string | null } {
  const trimmedUrl = url.trim();
  const domain = extractDomain(trimmedUrl);
  return {
    websiteUrl: trimmedUrl,
    domain
  };
}

export function isValidUrl(url: string): boolean {
  try {
    const urlWithProtocol = url.startsWith('http://') || url.startsWith('https://')
      ? url
      : `https://${url}`;
    new URL(urlWithProtocol);
    return true;
  } catch {
    return false;
  }
}

export function normalizeDomain(domain: string): string {
  if (!domain) return '';
  return domain.toLowerCase().replace(/^www\./, '');
}

export function domainsMatch(domain1: string, domain2: string): boolean {
  const normalized1 = normalizeDomain(domain1);
  const normalized2 = normalizeDomain(domain2);
  
  if (normalized1 === normalized2) return true;
  
  return normalized1.endsWith(`.${normalized2}`) || normalized2.endsWith(`.${normalized1}`);
}