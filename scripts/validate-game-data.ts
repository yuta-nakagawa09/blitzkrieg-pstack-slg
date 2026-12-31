import { validateGameData } from "@/lib/game-schema";

const summary = validateGameData();
console.log(JSON.stringify(summary, null, 2));
