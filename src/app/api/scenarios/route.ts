import { getScenarioById, SCENARIOS } from "@/data/scenarios";
import { UNITS } from "@/data/units";
import { scenarioQuerySchema } from "@/lib/game-schema";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawId = searchParams.get("id") ?? undefined;
  const parsed = scenarioQuerySchema.safeParse({ id: rawId });

  if (!parsed.success) {
    return Response.json(
      {
        error: "Invalid scenario id query parameter",
        issues: parsed.error.issues.map((i) => i.message),
      },
      { status: 400 }
    );
  }

  if (parsed.data.id) {
    const scenario = getScenarioById(parsed.data.id);
    if (!scenario) {
      return Response.json({ error: "Scenario not found" }, { status: 404 });
    }
    return Response.json({
      scenario,
      unitSpecsCount: Object.keys(UNITS).length,
    });
  }

  return Response.json({
    count: SCENARIOS.length,
    scenarios: SCENARIOS.map((s) => ({
      id: s.id,
      name: s.name,
      subtitle: s.subtitle,
      description: s.description,
      width: s.width,
      height: s.height,
      maxTurns: s.maxTurns,
      majorVictoryTurn: s.majorVictoryTurn,
      unitCount: s.units.length,
    })),
  });
}
