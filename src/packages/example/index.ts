/**
 * Example deep module entry point.
 * Copy this package layout when adding new deep modules under `src/packages/`.
 */
import { formatGreeting } from "./lib/impl";

export function greet(name: string): string {
  return formatGreeting(name);
}
