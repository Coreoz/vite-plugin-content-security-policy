import {
  computeCspDirectiveForEnvironment,
  isAuthorisedOriginList,
} from '@lib/csp/ComputeOriginForEnvironment';
import {
  AuthorisedOrigin,
  AuthorisedOriginesByEnvironment,
  AuthorisedOrigins,
  CspPolicies,
} from '@lib/csp/CspDirectives';
import { computeHeaderNameByReportType, ReportType } from '@lib/csp/CspHeaders';
import { NoncesConfiguration } from '@lib/plugins/CspProxyPlugin';
import * as crypto from 'node:crypto';
import * as http from 'node:http';
import { Connect, ViteDevServer } from 'vite';

/**
 * Generates a cryptographically secure random nonce value for CSP.
 *
 * @returns {string} A Base64 encoded random nonce value.
 */
export const generateNonce = (): string => {
  return crypto.randomBytes(16).toString('base64');
};

/**
 * Replaces the nonce placeholder in a string with a generated nonceValue value.
 *
 * @param initialValue base value to search placeholder in
 * @param placeholder placeholder of the nonce value that will be replaced by the real nonce value
 * @param {string} nonceValue - The nonceValue value to replace the placeholder with.
 * @returns {string} The string with placeholder replaced by the nonceValue.
 */
export const replaceNoncePlaceholder = (
  initialValue: string,
  placeholder: string,
  nonceValue: string,
): string => {
  return initialValue.replaceAll(placeholder, nonceValue);
};

/**
 * Replaces the nonce placeholder in an origin declaration, keeping its shape
 * (a string stays a string, an array stays an array).
 *
 * @param origin the origin declaration to update
 * @param noncePlaceholder the raw nonce placeholder
 * @param nonceValue the generated nonce value
 */
const replaceNonceInOrigin = (
  origin: AuthorisedOrigin,
  noncePlaceholder: string,
  nonceValue: string,
): AuthorisedOrigin => {
  if (isAuthorisedOriginList(origin)) {
    return origin.map((value: string) => replaceNoncePlaceholder(value, noncePlaceholder, nonceValue));
  }

  return replaceNoncePlaceholder(origin, noncePlaceholder, nonceValue);
};

/**
 * Replace in base directive the template used for nonce by the generated nonce
 * The value will not
 * @param rules
 * @param nonceValue
 * @param noncePlaceholder
 * @param developmentKey the key of the development environment if it exists
 */
export const computeRulesWithNonce = <Environment extends string = never>(
  rules: CspPolicies<Environment>,
  nonceValue: string,
  noncePlaceholder: string,
  developmentKey?: Environment,
): CspPolicies<Environment> => {
  return Object.fromEntries(
    Object.entries(rules).map(([directive, value]: [string, AuthorisedOrigins<Environment>]) => {
      // Replace nonce template in CSP if it is common for every environment (type equals string or array)
      if (typeof value === 'string' || isAuthorisedOriginList(value)) {
        return [directive, replaceNonceInOrigin(value, noncePlaceholder, nonceValue)];
      }

      const updatedValue: AuthorisedOriginesByEnvironment<Environment> = {
        ...value,
        // Replace nonce template in CSP for the default CSP
        default: replaceNonceInOrigin(value.default, noncePlaceholder, nonceValue),
      };

      // Replace nonce template in CSP if it is configured for development (developmentKey exists in object)
      if (developmentKey && value[developmentKey] !== undefined) {
        return [
          directive,
          {
            ...updatedValue,
            [developmentKey]: replaceNonceInOrigin(value[developmentKey], noncePlaceholder, nonceValue),
          },
        ];
      }

      return [directive, updatedValue];
    }),
  );
};

/**
 * Configures a proxy server to apply Content Security Policies (CSP) headers.
 *
 * This function sets up middleware that generates a random nonce for each request,
 * replaces any placeholders in CSP directives with this nonce,
 * and sets the appropriate CSP headers on the response.
 *
 * @param server The Vite development server instance used to monitor file changes and handle dynamic updates.
 * @param rules The CSP policies or rules to apply for file generation across the specified environments.
 * @param nonce Nonce value to use for the request
 * @param reportType Optional parameter to specify the type of CSP report to generate.
 * @param developmentKey Optional parameter to specify the key of the development environment.
 * @param noncesConfiguration The nonce configuration
 */
export function configureCspProxyServer<Environment extends string = never>(
  server: ViteDevServer,
  rules: CspPolicies,
  nonce: string,
  reportType?: ReportType,
  developmentKey?: Environment,
  noncesConfiguration?: NoncesConfiguration,
) {
  server.middlewares.use((
    _: Connect.IncomingMessage,
    response: http.ServerResponse<Connect.IncomingMessage>,
    next: Connect.NextFunction,
  ) => {
    if (Boolean(noncesConfiguration)) {
      // Store the nonce in the response locals for potential use in HTML templates
      // @ts-expect-error - Adding custom property to response
      response.locals = response.locals || {};
      // @ts-expect-error - Adding custom property to response
      response.locals.cspNonce = nonce;
    }

    // If there is a nonce configuration, replace the placeholder by the generated value
    const computedRules: CspPolicies<Environment> = !!noncesConfiguration
      ? computeRulesWithNonce<Environment>(rules, nonce, noncesConfiguration.nonceTemplate, developmentKey)
      : rules;

    // Process the rules to replace the nonce placeholder  placeholders with the generated nonce if template is provided
    const directives: string = computeCspDirectiveForEnvironment<Environment>(
      computedRules,
      developmentKey,
    );

    const cspHeader: string = computeHeaderNameByReportType(reportType);
    response.setHeader(cspHeader, directives);

    next();
  });
}
