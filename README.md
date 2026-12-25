# Vite Plugin Content Security Policy

A Vite plugin for managing Content Security Policy (CSP) headers during development and generating
Apache/Nginx/Caddy configuration files for production environments.

## Features

This library provides two Vite plugins to help you manage Content Security Policy (CSP) in your web
applications:

1. **CSP Proxy Plugin**: Adds CSP headers to responses during development, allowing you to test your
   application with CSP restrictions in place.
2. **CSP Configuration File Generation Plugin**: Generates CSP configuration files for different
   environments (production, staging, etc.) that can be used with Nginx, Apache or Caddy servers,
   when the development server starts and during `vite build`.

## Installation

### Requirements

This package ships both ESM and CommonJS builds, so it works in ESM and CJS projects.
Node.js 22.12 or later is required.

In you are using a [Plume front project](https://github.com/Coreoz/create-plume-react-project) version <= 3.X.X, update your project to plume >= 4.X.X by following the [migration guide](https://github.com/Coreoz/create-plume-react-project/blob/master/docs/migration-guide-to-swc-plugin.md).

### Adding the package to a project

```bash
# npm
npm install vite-plugin-content-security-policy --save-dev

# yarn
yarn add vite-plugin-content-security-policy --dev

# pnpm
pnpm add vite-plugin-content-security-policy -D
```

## Upgrading to 2.0.0

If you are upgrading from 1.0.3 or earlier, review the following points.

- **Deep imports are no longer supported.** The package now exposes a single entry point. Import
  everything from the package root:

  ```ts
  // ✅ supported
  import {
    cspProxyPlugin,
    cspConfigurationFileGenerationPlugin,
    computeHeaderNameByReportType,
  } from 'vite-plugin-content-security-policy';

  // ❌ no longer works (1.0.3 /build paths, or 1.0.4+ /dist paths)
  import { computeHeaderNameByReportType } from 'vite-plugin-content-security-policy/build/lib/csp/CspHeaders';
  import { cspProxyPlugin } from 'vite-plugin-content-security-policy/dist/index.js';
  ```

  If you relied on an internal helper that was only reachable through a deep import, open an issue
  so it can be exported from the package root.

- **Node.js 22.12 or later is required** (`^22.12.0 || ^24.0.0 || >=26.0.0`).

- **Origin types accept arrays.** `DefaultOrigin`, `AuthorisedOrigins` and
  `AuthorisedOriginesByEnvironment` are now `string | readonly string[]`. Existing string values keep
  working, but code that assumed these types were strictly `string` may need a type update.

## Usage

### CSP Proxy Plugin

The CSP Proxy Plugin adds Content Security Policy headers to responses during development, allowing
you to test your application with CSP restrictions in place.

```typescript
// vite.config.ts
import { defineConfig } from 'vite';
import { cspProxyPlugin } from 'vite-plugin-content-security-policy';

// Define your environments
export const ENVIRONMENTS = <const>['production', 'staging', 'development'];
export type Environment = typeof ENVIRONMENTS[number];

export default defineConfig({
  plugins: [
    cspProxyPlugin<Environment>({
      // Optional: tell which configuration to apply when running vite serve (default is used if undefined) 
      developmentKey: 'development', 
      rules: {
        'default-src': "'self'",
        'script-src': ["'self'", 'https://cdn.example.com'],
        'style-src': "'self'",
        'img-src': ["'self'", 'data:'],
        'connect-src': ["'self'", 'https://api.example.com'],
      },
      // Optional: Use 'report' for report-only mode, 'strict' for enforcement (default)
      reportType: 'strict',
    }),
  ],
});
```

### CSP Configuration File Generation Plugin

The CSP Configuration File Generation Plugin generates CSP configuration files for different
environments that can be used with Nginx, Apache or Caddy servers. Files are generated when the
development server starts and during `vite build`.

```typescript
// vite.config.ts
import { defineConfig } from 'vite';
import { cspConfigurationFileGenerationPlugin } from 'vite-plugin-content-security-policy';

// Define your environments
export const ENVIRONMENTS = <const>['production', 'staging', 'development'];
export type Environment = typeof ENVIRONMENTS[number];

export default defineConfig({
  plugins: [
    cspConfigurationFileGenerationPlugin<Environment>({
      rules: {
        'default-src': "'self'",
        'script-src': {
          default: ["'self'"],
          production: ["'self'", 'https://production.example.com'],
          staging: ["'self'", 'https://staging.example.com'],
        },
        'style-src': "'self'",
        'img-src': ["'self'", 'data:'],
        'connect-src': {
          default: ["'self'"],
          production: ["'self'", 'https://api.production.example.com'],
          staging: ["'self'", 'https://api.staging.example.com'],
        },
      },
      environments: new Set(ENVIRONMENTS),
      // Optional: Use 'report' for report-only mode, 'strict' for enforcement (default)
      reportType: 'strict',
      // Optional: Custom path for the CSP configuration file relatively to the root of the project
      cspConfigurationFilePath: 'custom/path/csp-configuration.ts',
    }),
  ],
});
```

The plugin will generate configuration files in the `/content-security-policy/configurations`
directory with names like `csp-configuration.production.txt`, `csp-configuration.staging.txt`, etc.

For each environment, the plugin generates:

- a `.txt` file containing configuration for both Nginx and Apache servers:

```
# Nginx configuration
add_header Content-Security-Policy "default-src 'self'; script-src 'self' https://production.example.com; style-src 'self'; img-src 'self' data:; connect-src 'self' https://api.production.example.com";

# Apache configuration
Header set Content-Security-Policy "default-src 'self'; script-src 'self' https://production.example.com; style-src 'self'; img-src 'self' data:; connect-src 'self' https://api.production.example.com"
```

- a `.caddy` file containing a Caddyfile snippet that can be imported into a `site` block:

```caddyfile
# Caddy configuration
header {
    Content-Security-Policy "default-src 'self'; script-src 'self' https://production.example.com; style-src 'self'; img-src 'self' data:; connect-src 'self' https://api.production.example.com"
    defer
}
```

Example of importing the generated snippet in a Caddyfile:

```caddyfile
example.com {
    import /etc/caddy/csp/csp-configuration.production.caddy
}
```

> Note: in development, files are generated when `vite.config.ts` or `/<root>/content-security-policy/csp-configuration.ts` changes. During `vite build`, files are generated for every configured environment so they can be deployed without running the development server.

> ⚠️ The generated Caddy snippet is static: unresolved nonce placeholders (`{RANDOM}` and `%{CSP_NONCE}e`) are refused and no `.caddy` file is written. The `{RANDOM}` placeholder is only resolved by the development CSP proxy; do not use it in production CSP rules.

### String or array syntax

For each directive, authorized origins can be declared either as:

- a string, with origins already separated by spaces;
- an array of strings, whose items are joined with a single space when the CSP header is
  computed.

The array form is easier to read and avoids string concatenation, especially when a directive
combines keywords, hashes, nonces and URLs:

```typescript
rules: {
  'script-src': [
    "'self'",
    "'sha256-9ETCSkgKPALncds5uxSOcK3MXx5BAgviQvfr52+3sgQ='", // For outdated browser script
    "'sha256-Z2/iFzh9VMlVkEOar1f/oSHWwQk3ve1qk/C2WdsC4Xk='", // For import source script
  ],
  'style-src': {
    default: ["'self'", "'nonce-{RANDOM}'", 'https://fonts.googleapis.com'],
    development: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  },
},
```

Both syntaxes produce the same header value, for example:
`script-src 'self' 'sha256-9ETCSkgKPALncds5uxSOcK3MXx5BAgviQvfr52+3sgQ=' 'sha256-Z2/iFzh9VMlVkEOar1f/oSHWwQk3ve1qk/C2WdsC4Xk='`.
Empty array items are ignored.

## Advanced Configuration

### Report-Only Mode

You can use report-only mode to monitor CSP violations without blocking content:

```typescript
cspProxyPlugin<Environment>({
  rules: {
    // Your CSP rules
  },
  reportType: 'report',
})
```

This will use the `Content-Security-Policy-Report-Only` header instead of `Content-Security-Policy`.

### Custom Configuration File Path

You can specify a custom path for the generated configuration files:

```typescript
cspConfigurationFileGenerationPlugin({
  // Your CSP rules and environments
  cspConfigurationFilePath: 'custom/path/csp-configuration.ts',
})
```

Configuration files will be generated when this file (or when vite.config.ts) changes.

### Using Nonces with CSP

You can use nonces with CSP to allow specific inline scripts and styles. The plugin supports replacing a `{RANDOM}` placeholder with a generated nonce:

1. Configure `html.cspNonce` in your Vite config:

```typescript
// vite.config.ts
import { defineConfig } from 'vite';
import { cspProxyPlugin } from 'vite-plugin-content-security-policy';

// Define your environments
export const ENVIRONMENTS = <const>['production', 'staging', 'development'];
export type Environment = typeof ENVIRONMENTS[number];

export default defineConfig({
  plugins: [
    cspProxyPlugin<Environment>({ 
      developmentKey: 'development',
      rules: {
        'default-src': "'self'",
        'script-src': "'self' 'unsafe-inline' nonce-{RANDOM}",
        'style-src': "'self' 'unsafe-inline' nonce-{RANDOM}",
      },
      noncesConfiguration: {
        template: '{RANDOM}', 
      }
    }),
  ],
  html: {
    cspNonce: '{RANDOM}',
  },
});
```

2. The plugin will:
   - Generate a cryptographically secure random nonce
   - Replace the `html.cspNonce` from the vite.config.ts with the generated nonce
   - Replace `nonce-{RANDOM}` in CSP rules with `nonce-[generated-nonce]`

> ⚠️ `html.cspNonce` from the vite.config.ts will be overridden by the plugin in development mode

This ensures that the same nonce is used for both the CSP headers and the HTML attributes, allowing specific inline scripts and styles to be executed while maintaining security.

#### Apache

If you are using nonces with an Apache server :
- add `<!--#echo var='CSP_NONCE' -->` in `html.cspNonce` property of `vite.config.ts`
- enable SSI module and [csp nonce module](https://github.com/wyday/mod_cspnonce) in Apache

## Resources

See [MDN documentation](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy#directives) for more information about CSP
