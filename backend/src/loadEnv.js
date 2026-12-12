import { existsSync } from "node:fs"
import path from "node:path"
import dotenv from "dotenv"

const backendDirectory = path.resolve(import.meta.dirname, "..")
const envPath = [
    path.resolve(backendDirectory, "..", ".env"),
    path.join(backendDirectory, ".env")
].find(existsSync)

if (envPath) {
    const result = dotenv.config({ path: envPath })
    if (result.error) {
        throw result.error
    }
}
