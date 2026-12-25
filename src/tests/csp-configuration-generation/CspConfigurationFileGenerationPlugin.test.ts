import { cspConfigurationFileGenerationPlugin } from '@lib/plugins/CspConfigurationFileGenerationPlugin';
import { CspPolicies } from '@lib/csp/CspDirectives';
import { access, mkdtemp, readFile, rm, unlink, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { build, Plugin, ViteDevServer } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

type Environment = 'production' | 'staging';

type ChangeHandler = (changedPath: string) => Promise<void> | void;

const fileExists = async (filePath: string): Promise<boolean> => {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
};

const rules: CspPolicies<Environment> = {
  'default-src': '\'self\'',
  'script-src': {
    default: ['\'self\''],
    production: ['\'self\'', 'https://production.example.com'],
  },
};

describe('cspConfigurationFileGenerationPlugin', () => {
  let initialWorkingDirectory: string = '';
  let temporaryDirectory: string = '';

  beforeEach(async () => {
    initialWorkingDirectory = process.cwd();
    temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'csp-configuration-plugin-'));
    process.chdir(temporaryDirectory);
  });

  afterEach(async () => {
    process.chdir(initialWorkingDirectory);
    await rm(temporaryDirectory, { recursive: true, force: true });
  });

  it('should be active for both serve and build', () => {
    const plugin: Plugin = cspConfigurationFileGenerationPlugin<Environment>({
      rules,
      environments: new Set<Environment>(['production']),
    });

    expect(plugin.apply).toBeUndefined();
    expect(plugin.buildStart).toBeTypeOf('function');
    expect(plugin.configureServer).toBeTypeOf('function');
  });

  it('should generate files for all environments from the buildStart hook', async () => {
    const plugin: Plugin = cspConfigurationFileGenerationPlugin<Environment>({
      rules,
      environments: new Set<Environment>(['production', 'staging']),
    });

    await (plugin.buildStart as unknown as () => Promise<void>)();

    const configurationsDirectory: string = path.join(temporaryDirectory, 'content-security-policy', 'configurations');
    expect(await fileExists(path.join(configurationsDirectory, 'csp-configuration.production.txt'))).toBe(true);
    expect(await fileExists(path.join(configurationsDirectory, 'csp-configuration.production.caddy'))).toBe(true);
    expect(await fileExists(path.join(configurationsDirectory, 'csp-configuration.staging.txt'))).toBe(true);
    expect(await fileExists(path.join(configurationsDirectory, 'csp-configuration.staging.caddy'))).toBe(true);
  });

  it('should generate files on serve startup and regenerate them when the CSP configuration changes', async () => {
    const plugin: Plugin = cspConfigurationFileGenerationPlugin<Environment>({
      rules,
      environments: new Set<Environment>(['production']),
    });
    let changeHandler: ChangeHandler | undefined;
    const server: ViteDevServer = {
      watcher: {
        on: (event: string, handler: ChangeHandler): void => {
          if (event === 'change') {
            changeHandler = handler;
          }
        },
      },
    } as unknown as ViteDevServer;

    await (plugin.configureServer as unknown as (server: ViteDevServer) => Promise<void>)(server);

    const caddyPath: string = path.join(
      temporaryDirectory,
      'content-security-policy',
      'configurations',
      'csp-configuration.production.caddy',
    );
    expect(await fileExists(caddyPath)).toBe(true);

    await unlink(caddyPath);
    await changeHandler?.('content-security-policy/csp-configuration.ts');

    expect(await fileExists(caddyPath)).toBe(true);
  });

  it('should support the existing reportType and cspConfigurationFilePath options', async () => {
    const plugin: Plugin = cspConfigurationFileGenerationPlugin<Environment>({
      rules,
      environments: new Set<Environment>(['production']),
      reportType: 'report',
      cspConfigurationFilePath: 'custom/path/csp-configuration.ts',
    });
    let changeHandler: ChangeHandler | undefined;
    const server: ViteDevServer = {
      watcher: {
        on: (event: string, handler: ChangeHandler): void => {
          if (event === 'change') {
            changeHandler = handler;
          }
        },
      },
    } as unknown as ViteDevServer;

    await (plugin.configureServer as unknown as (server: ViteDevServer) => Promise<void>)(server);

    const caddyPath: string = path.join(
      temporaryDirectory,
      'content-security-policy',
      'configurations',
      'csp-configuration.production.caddy',
    );
    const caddyContent: string = await readFile(caddyPath, { encoding: 'utf-8' });
    expect(caddyContent).toContain('Content-Security-Policy-Report-Only "default-src \'self\'; script-src \'self\' https://production.example.com"');

    await unlink(caddyPath);
    await changeHandler?.('custom/path/csp-configuration.ts');

    expect(await fileExists(caddyPath)).toBe(true);
  });

  it('should generate files during a Vite build', async () => {
    await writeFile(path.join(temporaryDirectory, 'index.html'), '<!doctype html><html><body></body></html>');

    await build({
      root: temporaryDirectory,
      configFile: false,
      logLevel: 'silent',
      plugins: [
        cspConfigurationFileGenerationPlugin<Environment>({
          rules,
          environments: new Set<Environment>(['production', 'staging']),
        }),
      ],
      build: {
        write: false,
      },
    });

    const configurationsDirectory: string = path.join(temporaryDirectory, 'content-security-policy', 'configurations');
    const caddyContent: string = await readFile(
      path.join(configurationsDirectory, 'csp-configuration.production.caddy'),
      { encoding: 'utf-8' },
    );

    expect(await fileExists(path.join(configurationsDirectory, 'csp-configuration.production.txt'))).toBe(true);
    expect(await fileExists(path.join(configurationsDirectory, 'csp-configuration.staging.txt'))).toBe(true);
    expect(await fileExists(path.join(configurationsDirectory, 'csp-configuration.staging.caddy'))).toBe(true);
    expect(caddyContent).toContain('Content-Security-Policy "default-src \'self\'; script-src \'self\' https://production.example.com"');
  }, 30_000);
});
