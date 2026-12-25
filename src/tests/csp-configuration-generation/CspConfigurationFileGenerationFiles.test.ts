import {
  computeCaddyConfigurationFileContent,
  computeConfigurationFileContent,
  generateCspConfigurationFileForEnvironment,
} from '@lib/csp-configuration-generation/CspConfigurationFileGeneration';
import { computeCspDirectiveForEnvironment } from '@lib/csp/ComputeOriginForEnvironment';
import { CspPolicies } from '@lib/csp/CspDirectives';
import { access, mkdtemp, readFile, rm } from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

type Environment = 'production' | 'staging';

const fileExists = async (filePath: string): Promise<boolean> => {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
};

describe('generateCspConfigurationFileForEnvironment', () => {
  let initialWorkingDirectory: string = '';
  let temporaryDirectory: string = '';

  beforeEach(async () => {
    initialWorkingDirectory = process.cwd();
    temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'csp-configuration-generation-'));
    process.chdir(temporaryDirectory);
  });

  afterEach(async () => {
    process.chdir(initialWorkingDirectory);
    await rm(temporaryDirectory, { recursive: true, force: true });
  });

  it('should write the Caddy snippet alongside the unchanged Nginx/Apache file', async () => {
    const headerName: string = 'Content-Security-Policy';
    const rules: CspPolicies<Environment> = {
      'default-src': '\'self\'',
      'script-src': {
        default: ['\'self\''],
        production: ['\'self\'', 'https://production.example.com'],
      },
    };
    const directive: string = computeCspDirectiveForEnvironment(rules, 'production');

    await generateCspConfigurationFileForEnvironment<Environment>(headerName, rules, 'production');

    const configurationsDirectory: string = path.join(temporaryDirectory, 'content-security-policy', 'configurations');
    const textContent: string = await readFile(
      path.join(configurationsDirectory, 'csp-configuration.production.txt'),
      { encoding: 'utf-8' },
    );
    const caddyContent: string = await readFile(
      path.join(configurationsDirectory, 'csp-configuration.production.caddy'),
      { encoding: 'utf-8' },
    );

    expect(textContent).toBe(computeConfigurationFileContent(headerName, directive));
    expect(caddyContent).toBe(computeCaddyConfigurationFileContent(headerName, directive));
  });

  it('should write the report-only header in the Caddy snippet', async () => {
    const headerName: string = 'Content-Security-Policy-Report-Only';
    const rules: CspPolicies<Environment> = {
      'default-src': '\'self\'',
    };

    await generateCspConfigurationFileForEnvironment<Environment>(headerName, rules, 'staging');

    const caddyContent: string = await readFile(
      path.join(temporaryDirectory, 'content-security-policy', 'configurations', 'csp-configuration.staging.caddy'),
      { encoding: 'utf-8' },
    );

    expect(caddyContent).toContain('Content-Security-Policy-Report-Only "default-src \'self\'"');
  });

  it('should keep the Nginx/Apache file and not write an invalid Caddy snippet when the directive has a nonce placeholder', async () => {
    const headerName: string = 'Content-Security-Policy';
    const rules: CspPolicies<Environment> = {
      'default-src': '\'self\'',
      'script-src': ['\'self\'', '\'nonce-{RANDOM}\''],
    };
    const directive: string = computeCspDirectiveForEnvironment(rules, 'production');

    await generateCspConfigurationFileForEnvironment<Environment>(headerName, rules, 'production');

    const configurationsDirectory: string = path.join(temporaryDirectory, 'content-security-policy', 'configurations');
    const textContent: string = await readFile(
      path.join(configurationsDirectory, 'csp-configuration.production.txt'),
      { encoding: 'utf-8' },
    );

    expect(textContent).toBe(computeConfigurationFileContent(headerName, directive));
    expect(await fileExists(path.join(configurationsDirectory, 'csp-configuration.production.caddy'))).toBe(false);
  });
});
