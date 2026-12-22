/**
 * Maple's OIDC identity, minted for a third party that trusts this issuer: customer AWS roles (no
 * AWS credential is held) and model gateways (no provider key is held). One RSA key signs both; its
 * public half is the JWKS the API serves, under one issuer path per audience.
 *
 * The signer itself is `backend-platform`'s (`oidc-signer`): the AWS wrapper here and the model
 * provider in `backend-core` both build it, and `backend-core` may import only the layers below it.
 */
import { AWS_OIDC_AUDIENCE } from "@maple/domain/aws"
import { Redacted } from "effect"
import {
	MODEL_TOKEN_SECONDS,
	makeOidcSigner,
	oidcDiscovery,
	type OidcJwk,
	type OidcSigner,
} from "@maple/backend-platform/oidc-signer"

export { MODEL_TOKEN_SECONDS, makeOidcSigner, oidcDiscovery, type OidcJwk, type OidcSigner }

/** The signer for AWS: customer roles trust `sts.amazonaws.com` as the audience. */
export const makeAwsOidcSigner = (issuer: string, privateKeyPem: Redacted.Redacted) =>
	makeOidcSigner(issuer, AWS_OIDC_AUDIENCE, privateKeyPem)

/** Both names the callers already use; the signer and key are shared. */
export type AwsOidcSigner = OidcSigner
export type AwsOidcJwk = OidcJwk
export const awsOidcDiscovery = oidcDiscovery
