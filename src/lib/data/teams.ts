import "server-only";
import { readAPI, readOptionalAPI } from "@/lib/web-api";
import { teamCompetitionOptionsSchema, teamDetailSchema, teamListSchema } from "@/lib/contracts/teams";

export async function getTeamDetail(id: string) {
  const payload = await readOptionalAPI("/api/teams/" + encodeURIComponent(id));
  return payload ? teamDetailSchema.parse(payload) : null;
}

export async function getTeamDirectory(query: URLSearchParams) {
  const [list, choices] = await Promise.all([
    readAPI("/api/teams?" + query), readAPI("/api/teams/competition-options"),
  ]);
  return { result: teamListSchema.parse(list), options: teamCompetitionOptionsSchema.parse(choices) };
}
