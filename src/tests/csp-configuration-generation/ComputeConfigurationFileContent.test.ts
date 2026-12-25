import {
  computeCaddyConfigurationFileContent,
  computeConfigurationFileContent,
} from '@lib/csp-configuration-generation/CspConfigurationFileGeneration';
import { describe, expect, it } from 'vitest';

describe('computeConfigurationFileContent', () => {
  it('should generate correct configuration for basic inputs', () => {
    const headerName: string = 'Content-Security-Policy';
    const directive: string = 'default-src \'self\'';

    const result: string = computeConfigurationFileContent(headerName, directive);

    const expected: string = `# Nginx configuration
add_header Content-Security-Policy "default-src 'self' always";

# Apache configuration
Header always set Content-Security-Policy "default-src 'self'"
`;
    expect(result).toBe(expected);
  });

  it('should generate correct configuration for complex directives', () => {
    const headerName: string = 'Content-Security-Policy';
    const directive: string = 'default-src \'self\'; script-src \'self\' \'unsafe-inline\' https://example.com; style-src \'self\' \'unsafe-inline\'';

    const result: string = computeConfigurationFileContent(headerName, directive);

    const expected: string = `# Nginx configuration
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' https://example.com; style-src 'self' 'unsafe-inline' always";

# Apache configuration
Header always set Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' https://example.com; style-src 'self' 'unsafe-inline'"
`;
    expect(result).toBe(expected);
  });

  it('should generate correct configuration for report-only header', () => {
    const headerName: string = 'Content-Security-Policy-Report-Only';
    const directive: string = 'default-src \'self\'; report-uri https://example.com/report';

    const result: string = computeConfigurationFileContent(headerName, directive);

    const expected: string = `# Nginx configuration
add_header Content-Security-Policy-Report-Only "default-src 'self'; report-uri https://example.com/report always";

# Apache configuration
Header always set Content-Security-Policy-Report-Only "default-src 'self'; report-uri https://example.com/report"
`;
    expect(result).toBe(expected);
  });
});

describe('computeCaddyConfigurationFileContent', () => {
  it('should generate a valid Caddyfile header block', () => {
    const headerName: string = 'Content-Security-Policy';
    const directive: string = 'default-src \'self\'';

    const result: string = computeCaddyConfigurationFileContent(headerName, directive);

    const expected: string = `# Caddy configuration
header {
    Content-Security-Policy "default-src 'self'"
    defer
}
`;
    expect(result).toBe(expected);
  });

  it('should generate a report-only Caddyfile header block', () => {
    const headerName: string = 'Content-Security-Policy-Report-Only';
    const directive: string = 'default-src \'self\'; report-uri https://example.com/report';

    const result: string = computeCaddyConfigurationFileContent(headerName, directive);

    const expected: string = `# Caddy configuration
header {
    Content-Security-Policy-Report-Only "default-src 'self'; report-uri https://example.com/report"
    defer
}
`;
    expect(result).toBe(expected);
  });

  it('should escape double quotes and backslashes in the directive', () => {
    const headerName: string = 'Content-Security-Policy';
    const directive: string = 'default-src \'self\'; report-to "custom" \\ path';

    const result: string = computeCaddyConfigurationFileContent(headerName, directive);

    const expected: string = `# Caddy configuration
header {
    Content-Security-Policy "default-src 'self'; report-to \\"custom\\" \\\\ path"
    defer
}
`;
    expect(result).toBe(expected);
  });

  it('should refuse a directive containing a line break', () => {
    const headerName: string = 'Content-Security-Policy';
    const directive: string = 'default-src \'self\'\nscript-src \'self\'';

    expect(() => computeCaddyConfigurationFileContent(headerName, directive))
      .toThrow('Caddy CSP directive must not contain line breaks');
  });

  it('should refuse a directive containing a carriage return', () => {
    const headerName: string = 'Content-Security-Policy';
    const directive: string = 'default-src \'self\'\rscript-src \'self\'';

    expect(() => computeCaddyConfigurationFileContent(headerName, directive))
      .toThrow('Caddy CSP directive must not contain line breaks');
  });

  it('should refuse a directive containing the {RANDOM} nonce placeholder', () => {
    const headerName: string = 'Content-Security-Policy';
    const directive: string = 'script-src \'self\' \'nonce-{RANDOM}\'';

    expect(() => computeCaddyConfigurationFileContent(headerName, directive))
      .toThrow('Caddy CSP directive must not contain unresolved nonce placeholders ({RANDOM}, %{CSP_NONCE}e)');
  });

  it('should refuse a directive containing the %{CSP_NONCE}e placeholder', () => {
    const headerName: string = 'Content-Security-Policy';
    const directive: string = 'script-src \'self\' \'nonce-%{CSP_NONCE}e\'';

    expect(() => computeCaddyConfigurationFileContent(headerName, directive))
      .toThrow('Caddy CSP directive must not contain unresolved nonce placeholders ({RANDOM}, %{CSP_NONCE}e)');
  });
});
