import { generateKeyPairSync } from "node:crypto"

/** Maple's signing key in tests: the private half goes in the env, the fake verifies with the public. */
const generateKey = () =>
	generateKeyPairSync("rsa", {
		modulusLength: 2048,
		privateKeyEncoding: { type: "pkcs8", format: "pem" },
		publicKeyEncoding: { type: "spki", format: "pem" },
	})
export const MAPLE_TEST_OIDC_KEY = generateKey()
/** A key that is not Maple's: tokens signed with it must never verify. */
export const OTHER_TEST_OIDC_KEY = generateKey()
