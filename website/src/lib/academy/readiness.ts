// Presentation model for staff review; this is not a publish decision.
type ReadinessReport = {
  overview_ready: boolean;
  module_count: number;
  lesson_count: number;
  empty_modules: number;
  incomplete_text: number;
  incomplete_video: number;
  incomplete_resource: number;
  unapproved_resources: number;
  missing_durations: number;
  active_prices: number;
};

function countLabel(n:number, singular:string, plural=singular+"s") { return `${n} ${n===1?singular:plural}`; }

export function readinessChecks(report: unknown) {
  if (typeof report !== "object" || report === null) return null;
  const row = report as Record<string, unknown>;
  const names = ["module_count","lesson_count","empty_modules","incomplete_text","incomplete_video","incomplete_resource","unapproved_resources","missing_durations","active_prices"] as const;
  if (typeof row.overview_ready !== "boolean" || names.some(name => !Number.isSafeInteger(row[name]) || (row[name] as number)<0)) return null;
  const r = row as ReadinessReport;
  return [
    {label:"Course overview",ready:r.overview_ready,detail:r.overview_ready?"Summary, description and level supplied.":"Add a summary, description and level."},
    {label:"Curriculum",ready:r.module_count>0&&r.lesson_count>0&&r.empty_modules===0,detail:`${countLabel(r.module_count,"module")} · ${countLabel(r.lesson_count,"lesson")} · ${countLabel(r.empty_modules,"empty module")}`},
    {label:"Text lessons",ready:r.incomplete_text===0,detail:`${r.incomplete_text} missing lesson text`},
    {label:"Video readiness",ready:r.incomplete_video===0,detail:`${r.incomplete_video} missing ready media, rights or captions`},
    {label:"Resources",ready:r.incomplete_resource===0&&r.unapproved_resources===0,detail:`${r.incomplete_resource} missing resource · ${r.unapproved_resources} unapproved attachments`},
    {label:"Lesson durations",ready:r.missing_durations===0,detail:`${r.missing_durations} missing durations`},
    {label:"Price configuration",ready:r.active_prices>0,detail:r.active_prices>0?`${r.active_prices} active price records`:"No active price; merchant and pricing decisions remain open."}
  ];
}
