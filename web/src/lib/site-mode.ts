/** Anything other than an explicit "production" is treated as a demo. */
export const isDemo = process.env.NEXT_PUBLIC_SITE_MODE !== "production";
