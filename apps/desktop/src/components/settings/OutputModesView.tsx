import { useMemo, useState } from "react";
import {
  AppContextCategory,
  OutputStyle,
  runOutputPipeline,
} from "@voiceflow/contracts";
import { Plus, ShieldCheck, Trash2, X } from "lucide-react";
import { useSettingsStore } from "../../stores/settingsStore";

const QUICK_QUIET_APPS: Array<{ label: string; token: string }> = [
  { label: "Excel", token: "excel" },
  { label: "PowerPoint", token: "powerpnt" },
  { label: "Word", token: "winword" },
  { label: "Zoom", token: "zoom" },
];

const STYLE_OPTIONS: Array<{ id: OutputStyle; label: string; desc: string }> = [
  { id: "polished", label: "Polished", desc: "Sentence casing and clean punctuation" },
  { id: "casual", label: "Casual", desc: "Natural phrasing without stiff punctuation" },
  { id: "code", label: "Code", desc: "Preserves casing and technical symbols" },
  { id: "verbatim", label: "Verbatim", desc: "Exact spoken words with zero cleanup" },
];

const TEST_CATEGORY_OPTIONS: Array<{ id: AppContextCategory; label: string }> = [
  { id: "default", label: "Global (Default)" },
  { id: "developer", label: "Code & Terminal" },
  { id: "chat", label: "Chat & Messaging" },
  { id: "notes", label: "Notes & Docs" },
  { id: "browser", label: "Web Browser" },
];

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF5722] ${
        checked ? "bg-[#FF5722]" : "bg-[#2A2A30]"
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform duration-100 ${
          checked ? "translate-x-4.5" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export default function OutputModesView() {
  const {
    outputConfig,
    appModeRules,
    quietAppsConfig,
    autoPauseStatus,
    setOutputConfig,
    addReplacement,
    toggleReplacement,
    removeReplacement,
    updateAppModeRule,
    setQuietAppsConfig,
    addExcludedApp,
    removeExcludedApp,
  } = useSettingsStore();

  const [newFrom, setNewFrom] = useState("");
  const [newTo, setNewTo] = useState("");
  const [newQuietApp, setNewQuietApp] = useState("");
  const [sampleInput, setSampleInput] = useState(
    "um I I think we should open vs code new line bullet point check the github api question mark"
  );
  const [sampleCategory, setSampleCategory] = useState<AppContextCategory>("default");

  const previewResult = useMemo(
    () =>
      runOutputPipeline(
        sampleInput,
        outputConfig,
        { appName: "Preview", windowTitle: "", category: sampleCategory },
        appModeRules
      ),
    [sampleInput, outputConfig, sampleCategory, appModeRules]
  );

  function handleAddReplacement(e: React.FormEvent) {
    e.preventDefault();
    if (!newFrom.trim() || !newTo.trim()) return;
    addReplacement(newFrom, newTo);
    setNewFrom("");
    setNewTo("");
  }

  function handleAddQuietApp(e: React.FormEvent) {
    e.preventDefault();
    if (!newQuietApp.trim()) return;
    addExcludedApp(newQuietApp);
    setNewQuietApp("");
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-8 select-none">
      <div className="border-b border-[#2A2A30] pb-4">
        <h1 className="text-lg font-semibold tracking-tight text-[#F4F4F6]">Output & App Modes</h1>
        <p className="mt-1 text-xs text-[#A1A1AA]">
          Instant rule-based cleanup that runs locally in under a millisecond with zero AI memory overhead.
        </p>
      </div>

      {/* Deterministic Cleanup Toggles */}
      <section className="flex flex-col gap-2.5">
        <h2 className="text-xs font-medium text-[#A1A1AA]">Default cleanup rules</h2>
        <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] divide-y divide-[#2A2A30]">
          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <div className="text-sm font-medium text-[#F4F4F6]">Remove filler words & stutters</div>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                Strips hesitations like &ldquo;um&rdquo;, &ldquo;uh&rdquo;, and accidental repeated words.
              </p>
            </div>
            <Switch
              checked={outputConfig.removeFillers}
              onChange={() => setOutputConfig({ removeFillers: !outputConfig.removeFillers })}
              label="Toggle filler word removal"
            />
          </div>

          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <div className="text-sm font-medium text-[#F4F4F6]">Spoken formatting</div>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                Converts &ldquo;new line&rdquo;, &ldquo;new paragraph&rdquo;, and &ldquo;bullet point&rdquo; into formatting.
              </p>
            </div>
            <Switch
              checked={outputConfig.spokenFormatting}
              onChange={() => setOutputConfig({ spokenFormatting: !outputConfig.spokenFormatting })}
              label="Toggle spoken formatting"
            />
          </div>

          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <div className="text-sm font-medium text-[#F4F4F6]">Spoken punctuation & symbols</div>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                Converts spoken words like &ldquo;comma&rdquo;, &ldquo;question mark&rdquo;, and &ldquo;hashtag&rdquo; into symbols.
              </p>
            </div>
            <Switch
              checked={outputConfig.spokenSymbols}
              onChange={() => setOutputConfig({ spokenSymbols: !outputConfig.spokenSymbols })}
              label="Toggle spoken punctuation and symbols"
            />
          </div>

          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <div className="text-sm font-medium text-[#F4F4F6]">Technical term casing</div>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                Normalizes developer and product names such as GitHub, VS Code, API, TypeScript, and JSON.
              </p>
            </div>
            <Switch
              checked={outputConfig.techTerms}
              onChange={() => setOutputConfig({ techTerms: !outputConfig.techTerms })}
              label="Toggle technical term casing"
            />
          </div>

          <div className="flex flex-col gap-2.5 p-4">
            <div className="text-sm font-medium text-[#F4F4F6]">Global output style</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {STYLE_OPTIONS.map((opt) => {
                const active = outputConfig.style === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setOutputConfig({ style: opt.id })}
                    className={`vf-instant rounded-[6px] border p-2.5 text-left cursor-pointer ${
                      active
                        ? "border-[#FF5722] bg-[#FF5722]/12 text-[#F4F4F6]"
                        : "border-[#2A2A30] bg-[#111113] text-[#A1A1AA] hover:border-[#3B3B44]"
                    }`}
                  >
                    <div className="text-xs font-semibold text-[#F4F4F6]">{opt.label}</div>
                    <div className="mt-0.5 text-[11px] text-[#6E6E78] leading-snug">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Per-App Modes */}
      <section className="flex flex-col gap-2.5">
        <div>
          <h2 className="text-xs font-medium text-[#A1A1AA]">Per-app output modes</h2>
          <p className="mt-0.5 text-[11px] text-[#6E6E78]">
            Automatically adjusts style based on the foreground application when you trigger dictation.
          </p>
        </div>

        <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] divide-y divide-[#2A2A30]">
          {appModeRules.map((rule) => (
            <div
              key={rule.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3.5"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Switch
                  checked={rule.enabled}
                  onChange={() => updateAppModeRule(rule.id, { enabled: !rule.enabled })}
                  label={`Toggle ${rule.label} mode`}
                />
                <div>
                  <div className="text-xs font-semibold text-[#F4F4F6]">{rule.label}</div>
                  <div className="text-[11px] text-[#6E6E78]">
                    {rule.category === "developer"
                      ? "VS Code, Cursor, JetBrains, Terminal"
                      : rule.category === "chat"
                      ? "Slack, Discord, WhatsApp, Telegram"
                      : rule.category === "notes"
                      ? "Notion, Obsidian"
                      : "Chrome, Edge, Firefox, Brave"}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={rule.style}
                  onChange={(e) =>
                    updateAppModeRule(rule.id, { style: e.target.value as OutputStyle })
                  }
                  disabled={!rule.enabled}
                  className="rounded-[6px] border border-[#2A2A30] bg-[#111113] px-2.5 py-1 text-xs text-[#F4F4F6] outline-none focus:border-[#FF5722] disabled:opacity-45 cursor-pointer"
                  aria-label={`${rule.label} style`}
                >
                  {STYLE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  disabled={!rule.enabled}
                  onClick={() =>
                    updateAppModeRule(rule.id, {
                      stripTrailingPeriod: !rule.stripTrailingPeriod,
                    })
                  }
                  className={`rounded-[6px] border px-2.5 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-45 ${
                    rule.stripTrailingPeriod
                      ? "border-[#FF5722]/60 bg-[#FF5722]/12 text-[#F4F4F6]"
                      : "border-[#2A2A30] bg-[#111113] text-[#A1A1AA]"
                  }`}
                  title="Skip trailing period on single-sentence dictations"
                >
                  No trailing period
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Auto-Pause in Quiet & Exam Apps */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-medium text-[#A1A1AA]">Automatic Quiet Apps (Zero-Touch)</h2>
            <p className="mt-0.5 text-[11px] text-[#6E6E78]">
              Automatically suspends VoiceFlow shortcuts, overlay, and wake word whenever these apps are in focus, then resumes when you switch away.
            </p>
          </div>
          {autoPauseStatus.paused && (
            <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#F59E0B]/40 bg-[#F59E0B]/12 px-2.5 py-1 text-[11px] font-medium text-[#F59E0B] shrink-0">
              Paused in {autoPauseStatus.reason || "quiet app"}
            </span>
          )}
        </div>

        <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] divide-y divide-[#2A2A30]">
          <div className="flex items-center justify-between gap-4 p-4">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-[#10B981] mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-medium text-[#F4F4F6]">
                  Auto-pause in exam &amp; proctoring apps
                </div>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  Automatically pauses in CodeTantra, Safe Exam Browser, Respondus, Mercer Mettl, Examplify, and similar lockdown software without manual toggling.
                </p>
              </div>
            </div>
            <Switch
              checked={quietAppsConfig.autoPauseProctored}
              onChange={() =>
                setQuietAppsConfig({
                  autoPauseProctored: !quietAppsConfig.autoPauseProctored,
                })
              }
              label="Toggle auto-pause in exam and proctoring apps"
            />
          </div>

          <div className="flex items-center justify-between gap-4 p-4">
            <div>
              <div className="text-sm font-medium text-[#F4F4F6]">
                Auto-pause in fullscreen apps
              </div>
              <p className="mt-0.5 text-xs text-[#A1A1AA]">
                Keeps VoiceFlow silent during fullscreen slideshows, videos, or games.
              </p>
            </div>
            <Switch
              checked={quietAppsConfig.autoPauseFullscreen}
              onChange={() =>
                setQuietAppsConfig({
                  autoPauseFullscreen: !quietAppsConfig.autoPauseFullscreen,
                })
              }
              label="Toggle auto-pause in fullscreen apps"
            />
          </div>

          <div className="flex flex-col gap-3 p-4">
            <div>
              <div className="text-xs font-semibold text-[#F4F4F6]">Custom quiet apps</div>
              <p className="mt-0.5 text-[11px] text-[#6E6E78]">
                Add any app name or window title keyword (e.g. excel, powerpnt, codetantra).
              </p>
            </div>

            <form onSubmit={handleAddQuietApp} className="flex gap-2">
              <input
                type="text"
                value={newQuietApp}
                onChange={(e) => setNewQuietApp(e.target.value)}
                placeholder="App name or keyword (e.g. excel)"
                className="flex-1 rounded-[6px] border border-[#2A2A30] bg-[#111113] px-3 py-1.5 text-xs text-[#F4F4F6] placeholder-[#6E6E78] outline-none focus:border-[#FF5722]"
              />
              <button
                type="submit"
                disabled={!newQuietApp.trim()}
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#FF5722] hover:bg-[#E64A19] disabled:opacity-40 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Exclude app</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#6E6E78] mr-1">Quick add:</span>
              {QUICK_QUIET_APPS.map((preset) => {
                const alreadyAdded = quietAppsConfig.excludedApps.some(
                  (a) => a.toLowerCase() === preset.token
                );
                return (
                  <button
                    key={preset.token}
                    type="button"
                    disabled={alreadyAdded}
                    onClick={() => addExcludedApp(preset.token)}
                    className="rounded-[6px] border border-[#2A2A30] bg-[#111113] hover:border-[#3B3B44] disabled:opacity-40 px-2 py-0.5 text-[11px] text-[#A1A1AA] cursor-pointer"
                  >
                    + {preset.label}
                  </button>
                );
              })}
            </div>

            {quietAppsConfig.excludedApps.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {quietAppsConfig.excludedApps.map((appToken) => (
                  <span
                    key={appToken}
                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#2A2A30] bg-[#111113] px-2.5 py-1 font-mono text-[11px] text-[#F4F4F6]"
                  >
                    <span>{appToken}</span>
                    <button
                      type="button"
                      onClick={() => removeExcludedApp(appToken)}
                      className="text-[#6E6E78] hover:text-red-400 cursor-pointer"
                      aria-label={`Remove ${appToken}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Word Replacements ("Misheard as") */}
      <section className="flex flex-col gap-2.5">
        <div>
          <h2 className="text-xs font-medium text-[#A1A1AA]">Custom word replacements</h2>
          <p className="mt-0.5 text-[11px] text-[#6E6E78]">
            Fix recurring misheard names, acronyms, or project jargon automatically.
          </p>
        </div>

        <form onSubmit={handleAddReplacement} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newFrom}
            onChange={(e) => setNewFrom(e.target.value)}
            placeholder="Misheard as (e.g. boyce flow)"
            className="flex-1 rounded-[6px] border border-[#2A2A30] bg-[#111113] px-3 py-2 text-xs text-[#F4F4F6] placeholder-[#6E6E78] outline-none focus:border-[#FF5722]"
          />
          <input
            type="text"
            value={newTo}
            onChange={(e) => setNewTo(e.target.value)}
            placeholder="Replace with (e.g. VoiceFlow)"
            className="flex-1 rounded-[6px] border border-[#2A2A30] bg-[#111113] px-3 py-2 text-xs text-[#F4F4F6] placeholder-[#6E6E78] outline-none focus:border-[#FF5722]"
          />
          <button
            type="submit"
            disabled={!newFrom.trim() || !newTo.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-[#FF5722] hover:bg-[#E64A19] disabled:opacity-40 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add rule</span>
          </button>
        </form>

        {outputConfig.replacements.length > 0 && (
          <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] divide-y divide-[#2A2A30]">
            {outputConfig.replacements.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={() => toggleReplacement(item.id)}
                    className="accent-[#FF5722] cursor-pointer"
                  />
                  <span className="font-mono text-[#A1A1AA] truncate">{item.from}</span>
                  <span className="text-[#6E6E78]">to</span>
                  <span className="font-mono text-[#F4F4F6] font-medium truncate">{item.to}</span>
                </div>
                <button
                  type="button"
                  onClick={() => removeReplacement(item.id)}
                  className="rounded-[6px] p-1 text-[#6E6E78] hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                  title="Remove rule"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Live Deterministic Tester */}
      <section className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xs font-medium text-[#A1A1AA]">Live preview</h2>
          <select
            value={sampleCategory}
            onChange={(e) => setSampleCategory(e.target.value as AppContextCategory)}
            className="rounded-[6px] border border-[#2A2A30] bg-[#111113] px-2.5 py-1 text-xs text-[#F4F4F6] outline-none focus:border-[#FF5722] cursor-pointer"
            aria-label="Simulate app mode"
          >
            {TEST_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                Simulate: {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-[8px] border border-[#2A2A30] bg-[#1E1E22] p-3.5 flex flex-col gap-3">
          <input
            type="text"
            value={sampleInput}
            onChange={(e) => setSampleInput(e.target.value)}
            className="w-full rounded-[6px] border border-[#2A2A30] bg-[#111113] px-3 py-2 text-xs text-[#A1A1AA] outline-none focus:border-[#FF5722]"
            aria-label="Sample spoken text"
          />
          <div className="rounded-[6px] border border-[#2A2A30] bg-[#111113] p-3 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px] text-[#6E6E78]">
              <span>Resulting output</span>
              <span className="font-mono text-[#10B981]">Mode: {previewResult.appliedMode}</span>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-xs text-[#F4F4F6] leading-relaxed m-0">
              {previewResult.text || "(empty)"}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}
