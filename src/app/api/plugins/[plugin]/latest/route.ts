import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { compareVersions, PLUGIN_PLATFORMS } from "@/lib/plugin-files";
import { getPluginDownloads, isPluginSlug, PLUGINS } from "@/lib/plugins";

/**
 * What the plug-ins ask when their window opens: the newest version for each system,
 * taken from the installers in the plug-in bucket. Uploading DLAY-1.2.0-Windows.zip
 * and DLAY-1.2.0-macOS.zip is all it takes for the plug-ins to offer the update.
 * No sign-in and nothing personal: the answer is the same for everyone.
 *
 *   GET /api/plugins/dlay/latest
 *   { "plugin": "dlay", "name": "DLAY", "version": "1.2.0",
 *     "versions": { "windows": "1.2.0", "macos": "1.2.0" },
 *     "page": "https://…/plugins/dlay" }
 */
export async function GET(_request: Request, ctx: RouteContext<"/api/plugins/[plugin]/latest">) {
  const { plugin } = await ctx.params;
  if (!isPluginSlug(plugin)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const files = await getPluginDownloads(plugin);
  const versions: Record<string, string> = {};
  for (const platform of PLUGIN_PLATFORMS) {
    const file = files[platform];
    if (file) versions[platform] = file.version;
  }
  const newest = Object.values(versions).sort(compareVersions).at(-1) ?? null;

  const res = NextResponse.json({
    plugin,
    name: PLUGINS[plugin].name,
    version: newest,
    versions,
    page: `${env.siteUrl}/plugins/${plugin}`,
  });
  // Many plug-ins ask the same question: answered from the edge for a few minutes.
  res.headers.set("Cache-Control", "public, max-age=300, s-maxage=300, stale-while-revalidate=3600");
  return res;
}
