import { cachedRecoverable } from "@maple/infra/cached-recoverable"
import type { StatusOgCard } from "@maple/status-page"
import { Effect, Number as Num, String as Str } from "effect"
import { readFile } from "node:fs/promises"
import { inlineLogo, LOGO_MAX_BYTES, NO_LOGO } from "./og-logo"
import { makeOgRenderer, type OgFonts, type OgLogo } from "./og-render"
import { type StatusEnv, StatusOgImageError } from "./ports"

// The selfhost bundle copies these fonts beside status.js; the Worker uses Data modules instead.
const fonts = (font: string) =>
	Effect.tryPromise({
		try: async () => {
			const read = (subset: string) => readFile(new URL(`./og-fonts/${font}-${subset}.ttf`, import.meta.url))
			const [latin, latinExt, cyrillic] = await Promise.all([read("latin"), read("latin-ext"), read("cyrillic")])
			return { latin, "latin-ext": latinExt, cyrillic }
		},
		catch: (cause) => new StatusOgImageError({ message: "Reading the selfhost preview fonts failed", cause }),
	})

const failed = (message: string) => (cause: unknown) => new StatusOgImageError({ message, cause })

/** One renderer per process; takumi's wasm initialises once, so only a failed start is retried. */
const engine = Effect.runSync(
	cachedRecoverable(
		Effect.gen(function* () {
			const loaded: OgFonts = yield* Effect.all([fonts("sans"), fonts("serif"), fonts("mono")]).pipe(
				Effect.map(([sans, serif, mono]) => ({ sans, serif, mono })),
			)
			return yield* makeOgRenderer(
				Effect.tryPromise({
					// Bun entry point initializes the shared WASM module.
					try: () => import("@takumi-rs/wasm/auto").then(() => undefined),
					catch: failed("Starting the selfhost preview renderer failed"),
				}),
				loaded,
			).pipe(
				Effect.mapError((error) =>
					error._tag === "@maple/status/OgImageError"
						? error
						: failed("Starting the selfhost preview renderer failed")(error),
				),
			)
		}),
	),
)

const render = (card: StatusOgCard, logo: OgLogo) =>
	engine.pipe(
		Effect.flatMap((draw) =>
			draw(card, logo).pipe(Effect.mapError(failed("Rendering the selfhost preview failed"))),
		),
	)

// ponytail: no server-side PNG cache; add a bounded cache keyed by card version if preview traffic warrants it.
export const bunOgImage: StatusEnv["ogImage"] = Effect.fn("status.og_image.bun")(function* (_key, card) {
	// Never fetch remote logo URLs from the selfhost network. Render the page name instead.
	const logo: OgLogo =
		card.logoUrl != null &&
		Str.startsWith("data:")(card.logoUrl) &&
		card.logoUrl.length <= Num.sum(Num.multiply(4, Math.ceil(Num.divideUnsafe(LOGO_MAX_BYTES, 3))), 64)
			? inlineLogo(card.logoUrl)
			: NO_LOGO
	// A logo takumi cannot draw still leaves a card with the name.
	const drawn = yield* render(card, logo).pipe(
		Effect.map((png) => ({ png, complete: true })),
		Effect.catchTag("@maple/status/OgImageError", (error) =>
			logo._tag === "none"
				? Effect.fail(error)
				: render(card, NO_LOGO).pipe(Effect.map((png) => ({ png, complete: false }))),
		),
	)
	return drawn
})
