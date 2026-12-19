const logoModules = import.meta.glob<string>('./Assets Formato/empresas/*.{webp,svg,png}', {
  eager: true,
  import: 'default',
});

const logosBySlug: Record<string, string> = {};
for (const [filePath, url] of Object.entries(logoModules)) {
  const match = filePath.match(/\/([^/]+)\.(?:webp|svg|png)$/i);
  if (match) {
    logosBySlug[match[1].toLowerCase()] = url;
  }
}

export function getCompanyLogo(slug: string): string | undefined {
  return logosBySlug[slug.toLowerCase()];
}
