import { AuthorisedOrigin, AuthorisedOrigins, CspPolicies } from '@lib/csp/CspDirectives';

/**
 * Checks whether an origin declaration is a list of origins.
 *
 * @param {unknown} origin - The origin declaration to check.
 * @returns {boolean} `true` when the declaration is an array of origins, `false` when it is a string.
 */
export const isAuthorisedOriginList = (origin: unknown): origin is readonly string[] => (
  Array.isArray(origin)
);

/**
 * Formats an origin declaration as the space separated string expected in a CSP header.
 * Array items are joined with a single space, empty items are ignored.
 *
 * @param {AuthorisedOrigin} origin - The origin declaration to format.
 * @returns {string} The space separated origins.
 */
export const formatAuthorisedOrigin = (origin: AuthorisedOrigin): string => (
  isAuthorisedOriginList(origin)
    ? origin.filter((value: string) => value.length > 0).join(' ')
    : origin
);

/**
 * Computes and returns the origin for a specific environment based on the provided configuration.
 *
 * @template Environment - A generic type representing the environment type. Defaults to `never` if unspecified.
 * @param {AuthorisedOrigins<Environment>} origine - The authorized origins configuration, which can either be a string, an array of strings, or an object mapping environments to specific origins.
 * @param {Environment} environment - The current environment for which the origin should be determined.
 * @returns {string} - The resolved origin for the specified environment. If no specific origin is found for the environment, the default origine is returned.
 */
export const computeOriginForEnvironment = <Environment extends string = never>(
  origine: AuthorisedOrigins<Environment>,
  environment?: Environment,
): string => {
  if (typeof origine === 'string' || isAuthorisedOriginList(origine)) {
    return formatAuthorisedOrigin(origine);
  }

  return formatAuthorisedOrigin(origine[environment] ?? origine.default);
};

/**
 * Generates a Content Security Policy (CSP) directive string based on provided
 * policies and the specified environment. If no environment is provided, the default directive is used.
 *
 * @template Environment - The type representing the environment. Defaults to `never`.
 * @param {CspPolicies<Environment>} policies - An object defining CSP policies, mapping
 *                                               directives to their respective authorized origins.
 * @param {Environment} environment - The current environment for which the CSP directives should
 *                                     be computed.
 * @returns {string} The resulting CSP directive.
 */
export const computeCspDirectiveForEnvironment = <Environment extends string = never>(
  policies: CspPolicies<Environment>,
  environment?: Environment,
): string => {
  return Object
    .entries(policies)
    .map(([directive, value]: [string, AuthorisedOrigins<Environment>]) => {
      const allowedOrigin: string = computeOriginForEnvironment<Environment>(value, environment);
      return `${directive} ${allowedOrigin}`;
    })
    .join('; ');
};
