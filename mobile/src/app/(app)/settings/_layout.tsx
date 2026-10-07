import { Stack } from "expo-router";
import { colors } from "@/theme/tokens";

/** Scopes settings/* into one Stack under the Settings tab — see inbox/_layout.tsx for why this
 * is required, not optional: without it, any nested settings screen surfaces as its own extra,
 * undeclared tab instead of a screen pushed onto Settings' own back history. */
export default function SettingsLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
