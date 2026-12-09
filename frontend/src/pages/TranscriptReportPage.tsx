import { useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Download,
  FileText,
  Gauge,
  Languages,
  Layers,
  MessageSquareQuote,
  PauseCircle,
  Pencil,
  Radar as RadarIcon,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch } from "../api/client";
import {
  useDeleteTranscription,
  useUpdateTranscription,
} from "../api/transcriptions";
import { TranscriptionEditDialog } from "../components/TranscriptionEditDialog";
import { PaceGauge } from "../components/report/PaceGauge";
import { ReportCard } from "../components/report/ReportCard";
import { Badge } from "../components/ui/Badge";
import { Button } from "../components/ui/Button";
import {
  THRESHOLDS,
  computePauses,
  computeWordCount,
  getRecordWpm,
  languageShare,
  pauseRatio,
  radarScores,
  strengthsAndFocus,
  timelineSeries,
  topWords,
  vocabVariety,
} from "../lib/metrics";
import type { Transcription } from "../types/api";

const DONUT_COLORS = ["#A855F7", "#06B6D4", "#EC4899", "#F59E0B", "#10B981"];

function formatDurationShort(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0s";
  const secs = Math.round(ms / 1000);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

type RangeStatus = "Good" | "Fair" | "Poor";

function statusPillClasses(status: RangeStatus): string {
  if (status === "Good") {
    return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
  }
  if (status === "Fair") {
    return "bg-amber-500/15 text-amber-300 border-amber-500/30";
  }
  return "bg-rose-500/15 text-rose-300 border-rose-500/30";
}

interface IdealRangeRowProps {
  label: string;
  valueLabel: string;
  markerPct: number;
  goodStartPct: number;
  goodEndPct: number;
  fairLeftPct: number;
  fairRightPct: number;
  status: RangeStatus;
}

function IdealRangeRow({
  label,
  valueLabel,
  markerPct,
  goodStartPct,
  goodEndPct,
  fairLeftPct,
  fairRightPct,
  status,
}: IdealRangeRowProps) {
  const clampedMarker = Math.max(2, Math.min(98, markerPct));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-300">{label}</span>
        <div className="flex items-center gap-2">
          <span className="font-semibold text-white">{valueLabel}</span>
          <span
            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusPillClasses(status)}`}
          >
            {status}
          </span>
        </div>
      </div>
      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-rose-500/40">
        <div
          className="absolute top-0 bottom-0 bg-amber-400/50"
          style={{
            left: `${fairLeftPct}%`,
            width: `${Math.max(0, fairRightPct - fairLeftPct)}%`,
          }}
        />
        <div
          className="absolute top-0 bottom-0 bg-emerald-500/70"
          style={{
            left: `${goodStartPct}%`,
            width: `${Math.max(0, goodEndPct - goodStartPct)}%`,
          }}
        />
        <div
          className="absolute top-0 bottom-0 w-1 -translate-x-1/2 rounded-full bg-white shadow"
          style={{ left: `${clampedMarker}%` }}
        />
      </div>
    </div>
  );
}

export function TranscriptReportPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const stateItem = (location.state as { item?: Transcription } | null)?.item;

  const [editingItem, setEditingItem] = useState<Transcription | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const {
    data: fetchedItem,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["transcription", id],
    queryFn: () => apiFetch<Transcription>(`/api/transcriptions/${id ?? ""}`),
    enabled: Boolean(id),
    initialData: stateItem,
  });

  const updateMutation = useUpdateTranscription();
  const deleteMutation = useDeleteTranscription();

  const record = fetchedItem ?? stateItem;

  const analytics = useMemo(() => {
    if (!record) return null;
    const segments = record.segments ?? [];
    const wordCount = computeWordCount(record);
    const wpm = getRecordWpm(record);
    const pRatio = pauseRatio(segments, record.duration_ms);
    const pauses = computePauses(segments, record.duration_ms);
    const timeline = timelineSeries(segments);
    const langShares = languageShare(segments);
    const top = topWords(record.full_text ?? "", 8);
    const variety = vocabVariety(record.full_text ?? "");
    const radar = radarScores(record);
    const feedback = strengthsAndFocus(record);
    const avgSegWords =
      segments.length > 0 ? Math.round(wordCount / segments.length) : wordCount;

    return {
      wordCount,
      wpm,
      pRatio,
      pauses,
      timeline,
      langShares,
      top,
      variety,
      radar,
      feedback,
      avgSegWords,
    };
  }, [record]);

  const handleExportJson = () => {
    if (!record) return;
    const blob = new Blob([JSON.stringify(record, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${record.title || "transcript"}-report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveEdit = (recId: string, title: string, fullText: string) => {
    void updateMutation
      .mutateAsync({ id: recId, data: { title, full_text: fullText } })
      .then((updated) => {
        queryClient.setQueryData(["transcription", recId], updated);
        setEditingItem(null);
      });
  };

  const handleDelete = (recId: string) => {
    void deleteMutation.mutateAsync(recId).then(() => {
      navigate("/history");
    });
  };

  if (isLoading && !record) {
    return (
      <div className="space-y-6">
        <div className="h-12 w-64 animate-pulse rounded-xl bg-[#121828]" />
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-64 animate-pulse rounded-2xl border border-[#1F2937] bg-[#121828]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !record || !analytics) {
    return (
      <div className="space-y-4">
        <Button variant="secondary" onClick={() => navigate("/history")}>
          <ArrowLeft className="h-4 w-4" />
          Back to History
        </Button>
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
          {error instanceof Error
            ? error.message
            : "Transcript record could not be loaded."}
        </div>
      </div>
    );
  }

  const segments = record.segments ?? [];
  const speakingPct = Math.round((1 - analytics.pRatio) * 100);
  const pausePct = Math.round(analytics.pRatio * 100);
  const varietyPct = Math.round(analytics.variety * 100);

  const wpmStatus: RangeStatus =
    analytics.wpm === null
      ? "Fair"
      : analytics.wpm >= THRESHOLDS.pace.idealMin &&
          analytics.wpm <= THRESHOLDS.pace.idealMax
        ? "Good"
        : analytics.wpm >= THRESHOLDS.pace.cautionLow &&
            analytics.wpm <= THRESHOLDS.pace.cautionHigh
          ? "Fair"
          : "Poor";

  const pauseStatus: RangeStatus =
    analytics.pRatio >= THRESHOLDS.pause.targetMin &&
    analytics.pRatio <= THRESHOLDS.pause.targetMax
      ? "Good"
      : analytics.pRatio <= THRESHOLDS.pause.cautionMax
        ? "Fair"
        : "Poor";

  const vocabStatus: RangeStatus =
    analytics.variety >= THRESHOLDS.vocab.idealMin
      ? "Good"
      : analytics.variety >= THRESHOLDS.vocab.cautionMin
        ? "Fair"
        : "Poor";

  const segStatus: RangeStatus =
    analytics.avgSegWords >= THRESHOLDS.segmentWords.idealMin &&
    analytics.avgSegWords <= THRESHOLDS.segmentWords.idealMax
      ? "Good"
      : analytics.avgSegWords >= THRESHOLDS.segmentWords.cautionMin &&
          analytics.avgSegWords <= THRESHOLDS.segmentWords.cautionMax
        ? "Fair"
        : "Poor";

  const radarData = Object.entries(analytics.radar).map(([axis, score]) => ({
    axis,
    score,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            type="button"
            onClick={() => navigate("/history")}
            className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Progress over time
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Transcript report
          </h1>
          <p className="mt-0.5 text-sm text-slate-400">
            {record.title || "Untitled"} •{" "}
            {new Date(record.created_at).toLocaleString()}
          </p>
        </div>

        <Button variant="secondary" onClick={handleExportJson}>
          <Download className="h-4 w-4" />
          Export JSON
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* 1. Overall gauge card */}
        <ReportCard
          icon={<Gauge className="h-4 w-4 text-amber-400" />}
          title="Speaking pace"
          subtitle="Overall words per minute across the full recording (0–250)"
        >
          <div className="flex justify-center py-2">
            <PaceGauge wpm={analytics.wpm} />
          </div>
        </ReportCard>

        {/* 2. How this transcript was built */}
        <ReportCard
          icon={<Layers className="h-4 w-4 text-cyan-400" />}
          title="How this transcript was built"
          subtitle="Core volume, timing, and language breakdown"
        >
          <div className="space-y-3.5">
            {[
              {
                label: "Words",
                value: String(analytics.wordCount),
                pct: Math.min(100, (analytics.wordCount / 300) * 100),
                color: "bg-cyan-400",
              },
              {
                label: "Segments",
                value: String(segments.length),
                pct: Math.min(100, (segments.length / 30) * 100),
                color: "bg-purple-400",
              },
              {
                label: "Duration",
                value: formatDurationShort(record.duration_ms),
                pct: Math.min(100, (record.duration_ms / 180_000) * 100),
                color: "bg-amber-400",
              },
              {
                label: "Languages detected",
                value:
                  record.languages && record.languages.length > 0
                    ? record.languages.map((l) => l.toUpperCase()).join(", ")
                    : "AUTO",
                pct: Math.min(100, (record.languages?.length || 1) * 50),
                color: "bg-pink-400",
              },
              {
                label: "Speaking time vs pauses",
                value: `${speakingPct}% / ${pausePct}%`,
                pct: speakingPct,
                color: "bg-emerald-400",
              },
            ].map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">{row.label}</span>
                  <span className="font-semibold text-white">{row.value}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1F2937]">
                  <div
                    className={`h-full rounded-full ${row.color}`}
                    style={{ width: `${Math.max(4, row.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </ReportCard>

        {/* 3. Your delivery at a glance (Radar) */}
        <ReportCard
          icon={<RadarIcon className="h-4 w-4 text-purple-400" />}
          title="Your delivery at a glance"
          subtitle="Six-axis practice profile (0–100 per dimension)"
        >
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="#1F2937" />
                <PolarAngleAxis
                  dataKey="axis"
                  tick={{ fill: "#94A3B8", fontSize: 11 }}
                />
                <PolarRadiusAxis
                  domain={[0, 100]}
                  tick={false}
                  axisLine={false}
                />
                <Radar
                  dataKey="score"
                  stroke="#A855F7"
                  fill="#A855F7"
                  fillOpacity={0.3}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0B0F1A",
                    borderColor: "#1F2937",
                    borderRadius: 12,
                    color: "#F8FAFC",
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </ReportCard>

        {/* 4. You vs. the ideal range */}
        <ReportCard
          icon={<SlidersHorizontal className="h-4 w-4 text-emerald-400" />}
          title="You vs. the ideal range"
          subtitle="Measured delivery against conversational target zones"
        >
          <div className="space-y-4">
            <IdealRangeRow
              label="Speaking pace (WPM)"
              valueLabel={analytics.wpm !== null ? `${analytics.wpm} WPM` : "—"}
              markerPct={
                analytics.wpm !== null
                  ? (analytics.wpm / THRESHOLDS.pace.scaleMax) * 100
                  : 0
              }
              fairLeftPct={(THRESHOLDS.pace.cautionLow / 250) * 100}
              fairRightPct={(THRESHOLDS.pace.cautionHigh / 250) * 100}
              goodStartPct={(THRESHOLDS.pace.idealMin / 250) * 100}
              goodEndPct={(THRESHOLDS.pace.idealMax / 250) * 100}
              status={wpmStatus}
            />
            <IdealRangeRow
              label="Time spent pausing (%)"
              valueLabel={`${pausePct}%`}
              markerPct={pausePct}
              fairLeftPct={0}
              fairRightPct={THRESHOLDS.pause.cautionMax * 100}
              goodStartPct={THRESHOLDS.pause.targetMin * 100}
              goodEndPct={THRESHOLDS.pause.targetMax * 100}
              status={pauseStatus}
            />
            <IdealRangeRow
              label="Vocabulary variety (%)"
              valueLabel={`${varietyPct}%`}
              markerPct={varietyPct}
              fairLeftPct={THRESHOLDS.vocab.cautionMin * 100}
              fairRightPct={100}
              goodStartPct={THRESHOLDS.vocab.idealMin * 100}
              goodEndPct={100}
              status={vocabStatus}
            />
            <IdealRangeRow
              label="Avg words per segment"
              valueLabel={`${analytics.avgSegWords}`}
              markerPct={Math.min(100, (analytics.avgSegWords / 30) * 100)}
              fairLeftPct={(THRESHOLDS.segmentWords.cautionMin / 30) * 100}
              fairRightPct={(THRESHOLDS.segmentWords.cautionMax / 30) * 100}
              goodStartPct={(THRESHOLDS.segmentWords.idealMin / 30) * 100}
              goodEndPct={(THRESHOLDS.segmentWords.idealMax / 30) * 100}
              status={segStatus}
            />
          </div>
        </ReportCard>

        {/* 5. Strengths and Focus next */}
        <section className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-5">
          <header className="mb-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <h2>Strengths</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              What worked well in this session
            </p>
          </header>
          {analytics.feedback.strengths.length > 0 ? (
            <ul className="space-y-2 text-sm text-slate-200">
              {analytics.feedback.strengths.map((msg) => (
                <li key={msg} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  <span>{msg}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400">
              Record a longer clip to surface delivery strengths.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5">
          <header className="mb-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
              <Target className="h-4 w-4" />
              <h2>Focus next</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Actionable adjustments for your next recording
            </p>
          </header>
          {analytics.feedback.focus.length > 0 ? (
            <ul className="space-y-2 text-sm text-slate-200">
              {analytics.feedback.focus.map((msg) => (
                <li key={msg} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  <span>{msg}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400">
              No major delivery issues flagged in this session.
            </p>
          )}
        </section>

        {/* 6. How it changed over time */}
        <ReportCard
          icon={<TrendingUp className="h-4 w-4 text-cyan-400" />}
          title="How it changed over time"
          subtitle="Pace (WPM) and vocabulary variety (%) across time windows"
        >
          <div className="h-56 w-full min-w-0">
            {analytics.timeline.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics.timeline}>
                  <CartesianGrid stroke="#1F2937" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="t"
                    tickFormatter={(v: number) => `${v}s`}
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                  />
                  <YAxis tick={{ fill: "#94A3B8", fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B0F1A",
                      borderColor: "#1F2937",
                      borderRadius: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line
                    type="monotone"
                    dataKey="wpm"
                    name="Pace (WPM)"
                    stroke="#06B6D4"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="vocab"
                    name="Vocab variety (%)"
                    stroke="#A855F7"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Not enough timed segments to plot timeline.
              </div>
            )}
          </div>
        </ReportCard>

        {/* 7. Speaking pace over time */}
        <ReportCard
          icon={<Gauge className="h-4 w-4 text-emerald-400" />}
          title="Speaking pace over time"
          subtitle="Green band highlights the 120–160 WPM target zone"
        >
          <div className="h-56 w-full min-w-0">
            {analytics.timeline.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics.timeline}>
                  <CartesianGrid stroke="#1F2937" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="t"
                    tickFormatter={(v: number) => `${v}s`}
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                  />
                  <YAxis
                    domain={[0, 240]}
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                  />
                  <ReferenceArea
                    y1={120}
                    y2={160}
                    fill="#10B981"
                    fillOpacity={0.14}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B0F1A",
                      borderColor: "#1F2937",
                      borderRadius: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="wpm"
                    name="WPM"
                    stroke="#F59E0B"
                    fill="#F59E0B"
                    fillOpacity={0.2}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Not enough timed segments to plot pace.
              </div>
            )}
          </div>
        </ReportCard>

        {/* 8. Voice activity */}
        <ReportCard
          icon={<Activity className="h-4 w-4 text-pink-400" />}
          title="Voice activity"
          subtitle="Relative word density per window (0–1)"
        >
          <div className="h-56 w-full min-w-0">
            {analytics.timeline.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics.timeline}>
                  <CartesianGrid stroke="#1F2937" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="t"
                    tickFormatter={(v: number) => `${v}s`}
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                  />
                  <YAxis
                    domain={[0, 1]}
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B0F1A",
                      borderColor: "#1F2937",
                      borderRadius: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="activity"
                    name="Activity"
                    stroke="#EC4899"
                    fill="#EC4899"
                    fillOpacity={0.25}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Not enough timed segments to plot voice activity.
              </div>
            )}
          </div>
        </ReportCard>

        {/* 9. Language mix donut */}
        <ReportCard
          icon={<Languages className="h-4 w-4 text-purple-400" />}
          title="Language mix"
          subtitle="Share of finalized segments per detected language"
        >
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <div className="h-52 w-full min-w-0 sm:w-1/2">
              {analytics.langShares.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.langShares}
                      dataKey="pct"
                      nameKey="lang"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={3}
                    >
                      {analytics.langShares.map((entry, idx) => (
                        <Cell
                          key={entry.lang}
                          fill={DONUT_COLORS[idx % DONUT_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0B0F1A",
                        borderColor: "#1F2937",
                        borderRadius: 12,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-500">
                  No segment language data.
                </div>
              )}
            </div>
            <div className="w-full space-y-2 sm:w-1/2">
              {analytics.langShares.map((entry, idx) => (
                <div
                  key={entry.lang}
                  className="flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{
                        backgroundColor:
                          DONUT_COLORS[idx % DONUT_COLORS.length],
                      }}
                    />
                    <span className="text-slate-200">{entry.lang}</span>
                  </div>
                  <span className="font-semibold text-white">{entry.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        </ReportCard>

        {/* 10. Top words bar chart */}
        <ReportCard
          icon={<BarChart3 className="h-4 w-4 text-cyan-400" />}
          title="Top words"
          subtitle="Most frequent meaningful words (English & Hindi stopwords hidden)"
        >
          <div className="h-56 w-full min-w-0">
            {analytics.top.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.top} layout="vertical">
                  <CartesianGrid stroke="#1F2937" strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: "#94A3B8", fontSize: 11 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="word"
                    width={90}
                    tick={{ fill: "#E2E8F0", fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0B0F1A",
                      borderColor: "#1F2937",
                      borderRadius: 12,
                    }}
                  />
                  <Bar dataKey="count" fill="#06B6D4" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Not enough non-stopword tokens yet.
              </div>
            )}
          </div>
        </ReportCard>

        {/* 11. Small stat card: pauses */}
        <ReportCard
          icon={<PauseCircle className="h-4 w-4 text-amber-400" />}
          title="Pauses"
          subtitle="Detected silences between spoken segments"
        >
          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="rounded-xl border border-[#1F2937] bg-[#0B0F1A] p-4">
              <div className="text-xs text-slate-400">Pause count</div>
              <div className="mt-1 text-3xl font-bold text-white">
                {analytics.pauses.count}
              </div>
            </div>
            <div className="rounded-xl border border-[#1F2937] bg-[#0B0F1A] p-4">
              <div className="text-xs text-slate-400">Longest pause</div>
              <div className="mt-1 text-3xl font-bold text-white">
                {formatDurationShort(analytics.pauses.longestMs)}
              </div>
            </div>
          </div>
        </ReportCard>

        {/* 12. What you said card */}
        <ReportCard
          icon={<Sparkles className="h-4 w-4 text-purple-400" />}
          title="What you said"
          subtitle="Detected languages and recurring key phrases"
          className="md:col-span-2"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400">Languages:</span>
              {record.languages && record.languages.length > 0 ? (
                record.languages.map((lang) => (
                  <Badge
                    key={lang}
                    tone={
                      lang === "hi"
                        ? "indigo"
                        : lang === "en"
                          ? "emerald"
                          : "default"
                    }
                  >
                    {lang.toUpperCase()}
                  </Badge>
                ))
              ) : (
                <Badge>AUTO</Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400">Key phrases:</span>
              {analytics.top.length > 0 ? (
                analytics.top.map((item) => (
                  <span
                    key={item.word}
                    className="rounded-full border border-purple-500/30 bg-purple-500/15 px-3 py-1 text-xs font-medium text-purple-200"
                  >
                    {item.word} ({item.count})
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-500">
                  No repeated keywords detected.
                </span>
              )}
            </div>
          </div>
        </ReportCard>

        {/* 13. Transcript card */}
        <ReportCard
          icon={<FileText className="h-4 w-4 text-cyan-400" />}
          title="Transcript"
          subtitle="Full text with segment language markers and edit controls"
          className="md:col-span-2"
        >
          <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEditingItem(record)}
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
            {confirmDelete ? (
              <>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={deleteMutation.isPending}
                  onClick={() => handleDelete(record.id)}
                >
                  Confirm Delete
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                Delete
              </Button>
            )}
          </div>

          <div className="max-h-96 space-y-3 overflow-y-auto rounded-xl border border-[#1F2937] bg-[#0B0F1A] p-4 font-sans">
            {segments.length > 0 ? (
              segments.map((seg) => (
                <div
                  key={seg.id}
                  className="flex items-start justify-between gap-3 border-b border-[#1F2937]/60 pb-2.5 last:border-b-0 last:pb-0"
                >
                  <p className="text-sm leading-relaxed text-slate-100">
                    {seg.text}
                  </p>
                  {seg.language && (
                    <Badge
                      tone={
                        seg.language === "hi"
                          ? "indigo"
                          : seg.language === "en"
                            ? "emerald"
                            : "default"
                      }
                    >
                      {seg.language.toUpperCase()}
                    </Badge>
                  )}
                </div>
              ))
            ) : (
              <p className="text-sm leading-relaxed text-slate-100">
                {record.full_text}
              </p>
            )}
          </div>
        </ReportCard>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <MessageSquareQuote className="h-3.5 w-3.5" />
        Rule-based indicators, not a calibrated score.
      </p>

      <TranscriptionEditDialog
        item={editingItem}
        isSaving={updateMutation.isPending}
        onClose={() => setEditingItem(null)}
        onSave={handleSaveEdit}
      />
    </div>
  );
}
