import "./loadEnv.js"

export const completionEmailsEnabled =
    process.env.ENABLE_COMPLETION_EMAILS?.trim().toLowerCase() === "true"
