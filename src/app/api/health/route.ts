import { SCENARIOS } from "@/data/scenarios";
import { TERRAINS } from "@/data/terrains";
import { UNITS } from "@/data/units";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({
    status: "ok",
    app: "blitzkrieg-pstack-slg",
    scenariosCount: SCENARIOS.length,
    unitSpecsCount: Object.keys(UNITS).length,
    terrainsCount: Object.keys(TERRAINS).length,
  });
}
