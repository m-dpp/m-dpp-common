import { Button } from "../../design/Button";
import { LabelledInput, LabelledSelect } from "../../design/Field";
import { testsText } from "../../i18n/bundles/tests";
import { useT } from "../../i18n/translate";
import type { AnalysisType, Gs1Level, TestStatus } from "../../mdpp/types";
import s from "./mdpp.module.css";

const LEVELS: Gs1Level[] = ["model", "variant", "batch", "item"];
const STATUSES: TestStatus[] = ["requested", "in_progress", "completed", "error"];

type TestSort = "requested_at" | "-requested_at" | "analysed_at" | "-analysed_at";

/** What the list of tests is narrowed and ordered by. An empty string is "any". */
export interface TestFilters {
  prefix: string;
  level: Gs1Level | "";
  status: TestStatus | "";
  lab: string;
  requestedBy: string;
  analysisType: AnalysisType | "";
  sort: TestSort;
  includeWithdrawn: boolean;
}

export const NO_FILTERS: TestFilters = {
  prefix: "",
  level: "",
  status: "",
  lab: "",
  requestedBy: "",
  analysisType: "",
  sort: "-requested_at",
  includeWithdrawn: false,
};

function filtersActive(f: TestFilters): boolean {
  return Boolean(f.prefix || f.level || f.status || f.lab || f.requestedBy || f.analysisType || f.includeWithdrawn || f.sort !== NO_FILTERS.sort);
}

interface Named {
  id: string;
  name: string;
}

/** The filters of the unscoped list (a screen pinned to one identifier has none of these). */
export function TestFiltersBar({ filters, onChange, labs, requesters }: { filters: TestFilters; onChange: (patch: Partial<TestFilters>) => void; labs: Named[]; requesters: Named[] }) {
  const tx = useT(testsText);
  return (
    <div className={s.toolbar}>
      <div className={s.grow}>
        <LabelledInput
          label={tx("gs1PathStartsWith")}
          placeholder="01/08718036001015"
          value={filters.prefix}
          onChange={(e) => onChange({ prefix: e.target.value })}
        />
      </div>
      <LabelledSelect label={tx("level")} value={filters.level} onChange={(e) => onChange({ level: e.target.value as Gs1Level | "" })}>
        <option value="">{tx("anyLevel")}</option>
        {LEVELS.map((l) => <option key={l} value={l}>{tx(`level_${l}`)}</option>)}
      </LabelledSelect>
      <LabelledSelect label={tx("status")} value={filters.status} onChange={(e) => onChange({ status: e.target.value as TestStatus | "" })}>
        <option value="">{tx("anyStatus")}</option>
        {STATUSES.map((x) => <option key={x} value={x}>{tx(`status_${x}`)}</option>)}
      </LabelledSelect>
      <LabelledSelect label={tx("requestedBy")} value={filters.requestedBy} onChange={(e) => onChange({ requestedBy: e.target.value })}>
        <option value="">{tx("anyOrganisation")}</option>
        {requesters.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </LabelledSelect>
      <LabelledSelect label={tx("laboratory")} value={filters.lab} onChange={(e) => onChange({ lab: e.target.value })}>
        <option value="">{tx("anyLaboratory")}</option>
        {labs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </LabelledSelect>
      <LabelledSelect
        label={tx("testType")}
        value={filters.analysisType}
        onChange={(e) => onChange({ analysisType: e.target.value as AnalysisType | "" })}
      >
        <option value="">{tx("anyType")}</option>
        <option value="in_loco">{tx("typeFilter_in_loco")}</option>
        <option value="submitted_data">{tx("typeFilter_submitted_data")}</option>
      </LabelledSelect>
      <LabelledSelect
        label={tx("withdrawnFilter")}
        value={filters.includeWithdrawn ? "show" : "hide"}
        onChange={(e) => onChange({ includeWithdrawn: e.target.value === "show" })}
      >
        <option value="hide">{tx("hideWithdrawn")}</option>
        <option value="show">{tx("showWithdrawn")}</option>
      </LabelledSelect>
      <LabelledSelect label={tx("sortBy")} value={filters.sort} onChange={(e) => onChange({ sort: e.target.value as TestSort })}>
        <option value="-requested_at">{tx("sortRequestedNewest")}</option>
        <option value="requested_at">{tx("sortRequestedOldest")}</option>
        <option value="-analysed_at">{tx("sortResultNewest")}</option>
        <option value="analysed_at">{tx("sortResultOldest")}</option>
      </LabelledSelect>
      {filtersActive(filters) && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onChange(NO_FILTERS)}
        >
          {tx("clearFilters")}
        </Button>
      )}
    </div>
  );
}
