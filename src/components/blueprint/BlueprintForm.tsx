import { useState, type FormEvent } from 'react';
import {
  BLUEPRINT_CATEGORIES,
  CATEGORY_LABELS,
  COMPLIANCE_REGIMES,
  PREFERRED_LANGUAGES,
  type BlueprintCategory,
  type BlueprintInput,
  type ComplianceRegime,
  type PreferredLanguage,
} from '../../types/blueprint';
import Icon from '../icons/Icon';

interface BlueprintFormProps {
  onSubmit: (input: BlueprintInput) => void;
  isGenerating: boolean;
  disabled?: boolean;
}

const FIELD =
  'min-h-12 w-full border border-ink/25 bg-transparent px-4 py-3 text-base text-ink placeholder:text-muted transition-colors focus:border-ink disabled:opacity-60';

const MIN_GOAL_LENGTH = 20;
const MAX_GOAL_LENGTH = 500;

type CompactSet<T> = Set<T>;

function toggleIn<T>(set: CompactSet<T>, value: T): CompactSet<T> {
  const next = new Set(set);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
}

export function BlueprintForm({ onSubmit, isGenerating, disabled }: BlueprintFormProps) {
  const [goal, setGoal] = useState('');
  const [category, setCategory] = useState<BlueprintCategory>('web-api');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [traffic, setTraffic] = useState('');
  const [dataVolume, setDataVolume] = useState('');
  const [latencyBudget, setLatencyBudget] = useState('');
  const [monthlyBudget, setMonthlyBudget] = useState<string>('');
  const [compliance, setCompliance] = useState<CompactSet<ComplianceRegime>>(new Set());
  const [languages, setLanguages] = useState<CompactSet<PreferredLanguage>>(new Set());
  const [integrations, setIntegrations] = useState('');

  const trimmedGoal = goal.trim();
  const goalTooShort = trimmedGoal.length > 0 && trimmedGoal.length < MIN_GOAL_LENGTH;
  const goalTooLong = trimmedGoal.length > MAX_GOAL_LENGTH;
  const canSubmit =
    !disabled && !isGenerating && trimmedGoal.length >= MIN_GOAL_LENGTH && trimmedGoal.length <= MAX_GOAL_LENGTH;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;

    const budget = monthlyBudget.trim() ? Number.parseInt(monthlyBudget, 10) : undefined;
    const integrationsList = integrations
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);

    const input: BlueprintInput = {
      goal: trimmedGoal,
      category,
    };

    const scale: NonNullable<BlueprintInput['scale']> = {};
    if (traffic.trim()) scale.traffic = traffic.trim();
    if (dataVolume.trim()) scale.data_volume = dataVolume.trim();
    if (latencyBudget.trim()) scale.latency_budget = latencyBudget.trim();
    if (Object.keys(scale).length > 0) input.scale = scale;

    const constraints: NonNullable<BlueprintInput['constraints']> = {};
    if (typeof budget === 'number' && Number.isFinite(budget) && budget > 0) {
      constraints.monthly_budget_usd = budget;
    }
    if (compliance.size > 0) constraints.compliance = Array.from(compliance);
    if (Object.keys(constraints).length > 0) input.constraints = constraints;

    if (languages.size > 0) input.preferred_languages = Array.from(languages);
    if (integrationsList.length > 0) input.integrations = integrationsList;

    onSubmit(input);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" aria-label="Blueprint spec form">
      <div>
        <label htmlFor="blueprint-goal" className="label-mono mb-2 block text-muted">
          What are you building?
        </label>
        <textarea
          id="blueprint-goal"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="A serverless RAG chat for my personal docs under $30/month"
          rows={4}
          minLength={MIN_GOAL_LENGTH}
          maxLength={MAX_GOAL_LENGTH}
          required
          disabled={isGenerating || disabled}
          className={FIELD}
          aria-describedby="goal-help"
        />
        <div id="goal-help" className="label-mono mt-2 flex justify-between gap-4 text-muted">
          <span>
            {goalTooShort && `At least ${MIN_GOAL_LENGTH} characters`}
            {goalTooLong && `No more than ${MAX_GOAL_LENGTH} characters`}
            {!goalTooShort && !goalTooLong && 'Describe the workload in your own words.'}
          </span>
          <span>
            {trimmedGoal.length}/{MAX_GOAL_LENGTH}
          </span>
        </div>
      </div>

      <div>
        <label htmlFor="blueprint-category" className="label-mono mb-2 block text-muted">
          Workload type
        </label>
        <select
          id="blueprint-category"
          value={category}
          onChange={(e) => setCategory(e.target.value as BlueprintCategory)}
          disabled={isGenerating || disabled}
          className={`${FIELD} bg-canvas`}
        >
          {BLUEPRINT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {CATEGORY_LABELS[cat]}
            </option>
          ))}
        </select>
      </div>

      <div>
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="label-mono inline-flex min-h-11 items-center gap-1 border-b border-ink/30 text-ink transition-colors hover:border-accent hover:text-accent touch-manipulation"
          aria-expanded={showAdvanced}
          aria-controls="advanced-fields"
        >
          <Icon name={showAdvanced ? 'expand_less' : 'expand_more'} className="text-sm mr-1" aria-hidden="true" />
          {showAdvanced ? 'Hide' : 'Show'} optional details
        </button>
      </div>

      {showAdvanced && (
        <div id="advanced-fields" className="space-y-6 border border-ink/20 p-5 md:p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="traffic" className="label-mono mb-2 block text-muted">
                Traffic
              </label>
              <input
                id="traffic"
                type="text"
                value={traffic}
                onChange={(e) => setTraffic(e.target.value)}
                placeholder="1k req/day"
                maxLength={200}
                disabled={isGenerating || disabled}
                className={FIELD}
              />
            </div>
            <div>
              <label htmlFor="data-volume" className="label-mono mb-2 block text-muted">
                Data volume
              </label>
              <input
                id="data-volume"
                type="text"
                value={dataVolume}
                onChange={(e) => setDataVolume(e.target.value)}
                placeholder="500MB of markdown"
                maxLength={200}
                disabled={isGenerating || disabled}
                className={FIELD}
              />
            </div>
            <div>
              <label htmlFor="latency" className="label-mono mb-2 block text-muted">
                Latency budget
              </label>
              <input
                id="latency"
                type="text"
                value={latencyBudget}
                onChange={(e) => setLatencyBudget(e.target.value)}
                placeholder="first token < 2s"
                maxLength={200}
                disabled={isGenerating || disabled}
                className={FIELD}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="budget" className="label-mono mb-2 block text-muted">
                Monthly budget (USD)
              </label>
              <input
                id="budget"
                type="number"
                min="1"
                max="100000"
                value={monthlyBudget}
                onChange={(e) => setMonthlyBudget(e.target.value)}
                placeholder="30"
                disabled={isGenerating || disabled}
                className={FIELD}
              />
            </div>
            <div>
              <label htmlFor="integrations" className="label-mono mb-2 block text-muted">
                Integrations (comma-separated)
              </label>
              <input
                id="integrations"
                type="text"
                value={integrations}
                onChange={(e) => setIntegrations(e.target.value)}
                placeholder="Stripe, Salesforce"
                disabled={isGenerating || disabled}
                className={FIELD}
              />
            </div>
          </div>

          <fieldset>
            <legend className="label-mono mb-3 text-muted">Compliance</legend>
            <div className="flex flex-wrap gap-2">
              {COMPLIANCE_REGIMES.map((regime) => {
                const checked = compliance.has(regime);
                return (
                  <button
                    key={regime}
                    type="button"
                    onClick={() => setCompliance((prev) => toggleIn(prev, regime))}
                    disabled={isGenerating || disabled}
                    aria-pressed={checked}
                    className={`label-mono min-h-11 border px-4 transition-colors touch-manipulation ${
                      checked
                        ? 'border-accent bg-accent text-on-accent'
                        : 'border-ink/25 text-muted hover:border-ink hover:text-ink'
                    }`}
                  >
                    {regime.toUpperCase()}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="label-mono mb-3 text-muted">Preferred languages</legend>
            <div className="flex flex-wrap gap-2">
              {PREFERRED_LANGUAGES.map((lang) => {
                const checked = languages.has(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguages((prev) => toggleIn(prev, lang))}
                    disabled={isGenerating || disabled}
                    aria-pressed={checked}
                    className={`label-mono min-h-11 border px-4 transition-colors touch-manipulation ${
                      checked
                        ? 'border-accent bg-accent text-on-accent'
                        : 'border-ink/25 text-muted hover:border-ink hover:text-ink'
                    }`}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>
      )}

      <div>
        <button
          type="submit"
          disabled={!canSubmit}
          className="label-mono inline-flex min-h-14 items-center gap-3 border border-accent bg-accent px-7 text-on-accent transition-colors hover:border-ink hover:bg-ink hover:text-canvas active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-accent disabled:hover:bg-accent disabled:hover:text-on-accent touch-manipulation"
        >
          <Icon name={isGenerating ? 'autorenew' : 'auto_awesome'} aria-hidden="true" />
          {isGenerating ? 'Generating…' : 'Generate blueprint'}
        </button>
      </div>
    </form>
  );
}

export default BlueprintForm;
