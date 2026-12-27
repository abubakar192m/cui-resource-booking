// Only same-site paths are accepted after login ("/dashboard", not "//evil.example" or
// "https://evil.example").
export function safeCallbackUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null;
  if (value.startsWith('/login') || value.startsWith('/api/')) return null;
  return value;
}
