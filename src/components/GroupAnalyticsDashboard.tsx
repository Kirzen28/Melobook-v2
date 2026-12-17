import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { ArrowRight, BarChart3, Layers, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  ANALYTICS_POLE_SERIES,
  AnalyticsPoleKey,
  GroupPoleAnalyticsRow,
  computeLibraryGroupsAnalytics
} from '../utils/groupAnalyticsUtils';

type PieScopeMode = 'grouped' | 'library';

interface CustomBarTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
    payload?: GroupPoleAnalyticsRow;
  }>;
  label?: string;
}

const GroupBarTooltip: React.FC<CustomBarTooltipProps> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;

  return (
    <div className="bg-white dark:bg-[#16161B] border border-slate-200 dark:border-[#2A2A32] rounded-lg px-3 py-2.5 text-xs shadow-lg min-w-[180px]">
      <div className="font-bold text-slate-900 dark:text-white mb-1 truncate max-w-[220px]">
        {label}
      </div>
      {row && (
        <div className="text-[11px] text-slate-500 dark:text-gray-400 mb-2 font-mono tabular-nums">
          {row.uniqueMembers} membre{row.uniqueMembers > 1 ? 's' : ''} unique{row.uniqueMembers > 1 ? 's' : ''}
        </div>
      )}
      <div className="space-y-1">
        {payload.map(entry => (
          <div
            key={String(entry.dataKey)}
            className="flex items-center justify-between gap-4 text-slate-700 dark:text-gray-300"
          >
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
              {entry.value ?? 0}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

interface CustomPieTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    payload?: {
      name: string;
      value: number;
      percentage: number;
      color: string;
    };
  }>;
}

const PolePieTooltip: React.FC<CustomPieTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="bg-white dark:bg-[#16161B] border border-slate-200 dark:border-[#2A2A32] rounded-lg px-3 py-2 text-xs shadow-lg">
      <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
        <span
          className="w-2 h-2 rounded-xs shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <span>{item.name}</span>
      </div>
      <div className="mt-1 font-mono tabular-nums text-slate-600 dark:text-gray-300">
        {item.value} membre{item.value > 1 ? 's' : ''} · {item.percentage}%
      </div>
    </div>
  );
};

export const GroupAnalyticsDashboard: React.FC = () => {
  const {
    currentGroup,
    allUsers,
    planningAssignments,
    planningTeams,
    setActiveTab
  } = useApp();

  const [pieScope, setPieScope] = useState<PieScopeMode>('grouped');
  const [hiddenPoles, setHiddenPoles] = useState<Set<AnalyticsPoleKey>>(new Set());

  const analytics = useMemo(
    () =>
      computeLibraryGroupsAnalytics({
        currentGroup,
        allUsers,
        planningAssignments,
        planningTeams
      }),
    [currentGroup, allUsers, planningAssignments, planningTeams]
  );

  if (!currentGroup) return null;

  const hasTeams = analytics.totalTeams > 0;
  const effectivePieScope: PieScopeMode =
    hasTeams && analytics.teamedUniqueMembers > 0 ? pieScope : 'library';
  const activePieData =
    effectivePieScope === 'grouped' ? analytics.teamedPieData : analytics.libraryPieData;
  const activePoleTotals =
    effectivePieScope === 'grouped' ? analytics.teamedPoleTotals : analytics.libraryPoleTotals;

  const visibleSeries = ANALYTICS_POLE_SERIES.filter(series => {
    if (series.key === 'unassigned') {
      const hasUnassigned = analytics.teamRows.some(r => r.unassigned > 0);
      if (!hasUnassigned) return false;
    }
    return !hiddenPoles.has(series.key);
  });

  const togglePoleVisibility = (key: AnalyticsPoleKey) => {
    setHiddenPoles(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        // Keep at least one series visible
        const remainingCount = ANALYTICS_POLE_SERIES.filter(
          s => !next.has(s.key) && s.key !== key
        ).length;
        if (remainingCount > 0) next.add(key);
      }
      return next;
    });
  };

  const teamCoveragePct =
    analytics.totalLibraryMembers > 0
      ? Math.round((analytics.teamedUniqueMembers / analytics.totalLibraryMembers) * 100)
      : 0;

  return (
    <section
      aria-label="Analytique des équipes par pôle d'activité"
      className="bg-white dark:bg-[#111112] border border-slate-200 dark:border-[#222224] rounded-2xl p-4 sm:p-6 mb-8 space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#222224]">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              Répartition par pôle d&apos;activité
            </h2>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {currentGroup.name} · Équipes × Musique, Vocaliste et Régie
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {hasTeams && analytics.teamedUniqueMembers > 0 && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F4F6F9] dark:bg-[#17171C] border border-slate-200 dark:border-[#2A2A32] text-xs">
              <button
                type="button"
                onClick={() => setPieScope('grouped')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  pieScope === 'grouped'
                    ? 'bg-white dark:bg-[#23232A] text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Dans les équipes
              </button>
              <button
                type="button"
                onClick={() => setPieScope('library')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  pieScope === 'library'
                    ? 'bg-white dark:bg-[#23232A] text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Toute la bibliothèque
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('members')}
            className="px-3 py-1.5 rounded-lg bg-[#EDF1F5] dark:bg-[#1C1C1E] hover:bg-slate-200 dark:hover:bg-[#252529] border border-slate-300 dark:border-[#333] text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Gérer les équipes</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#151518] border border-slate-200 dark:border-[#222226]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-gray-400">
            Équipes actives
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {analytics.totalTeams}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-gray-400 font-mono tabular-nums">
            {analytics.totalLibraryMembers} membre{analytics.totalLibraryMembers > 1 ? 's' : ''} au total
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#151518] border border-slate-200 dark:border-[#222226]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-gray-400">
            Membres en équipe
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {analytics.teamedUniqueMembers}{' '}
            <span className="text-xs font-normal text-slate-500 dark:text-gray-400">
              / {analytics.totalLibraryMembers}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-gray-400 font-mono tabular-nums">
            {teamCoveragePct}% couverts · {analytics.unteamedUniqueMembers} sans équipe
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#151518] border border-slate-200 dark:border-[#222226]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-gray-400">
            Effectif par pôle
          </div>
          <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums text-sm font-bold">
            <span className="text-blue-600 dark:text-blue-400">{activePoleTotals.musique}</span>
            <span className="text-slate-300 dark:text-gray-600">/</span>
            <span className="text-purple-600 dark:text-purple-400">{activePoleTotals.chant}</span>
            <span className="text-slate-300 dark:text-gray-600">/</span>
            <span className="text-cyan-700 dark:text-cyan-400">{activePoleTotals.regie}</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-gray-400">
            Musique · Vocaliste · Régie
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#151518] border border-slate-200 dark:border-[#222226]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-gray-400">
            Pôle dominant
          </div>
          <div className="mt-1 text-base font-bold text-slate-900 dark:text-white truncate">
            {analytics.dominantPoleLabel || 'Non renseigné'}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-gray-400 font-mono tabular-nums">
            {activePoleTotals.unassigned > 0
              ? `${activePoleTotals.unassigned} sans pôle défini`
              : 'Tous les membres qualifiés'}
          </div>
        </div>
      </div>

      {/* Main Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left (~65%): Stacked BarChart per Member Group */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-[#222226] p-4 flex flex-col justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                Répartition par équipe
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-gray-400">
                Cliquez sur un pôle pour afficher ou masquer sa série
              </p>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {ANALYTICS_POLE_SERIES.filter(
                s => s.key !== 'unassigned' || analytics.teamRows.some(r => r.unassigned > 0)
              ).map(series => {
                const isHidden = hiddenPoles.has(series.key);
                return (
                  <button
                    key={series.key}
                    type="button"
                    onClick={() => togglePoleVisibility(series.key)}
                    className={`px-2 py-1 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-opacity cursor-pointer whitespace-nowrap ${
                      isHidden
                        ? 'opacity-45 bg-transparent border-slate-200 dark:border-[#26262C] text-slate-500 dark:text-gray-400'
                        : 'bg-[#F8FAFC] dark:bg-[#17171C] border-slate-200 dark:border-[#2A2A32] text-slate-800 dark:text-gray-200'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{ backgroundColor: series.color }}
                    />
                    <span>{series.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {!hasTeams ? (
            <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center text-center px-4 py-8 rounded-lg bg-[#F8FAFC] dark:bg-[#141418] border border-dashed border-slate-200 dark:border-[#26262E] space-y-2.5">
              <Users className="w-7 h-7 text-slate-400" />
              <div className="text-xs font-semibold text-slate-800 dark:text-gray-200">
                Aucune équipe dans cette bibliothèque
              </div>
              <p className="text-[11px] text-slate-500 dark:text-gray-400 max-w-sm">
                Créez des équipes (ex. Équipe A, Jeunes, Chorale) pour visualiser ici la répartition par pôle d&apos;activité.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('members')}
                className="mt-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Créer une équipe</span>
              </button>
            </div>
          ) : (
            <div className="w-full h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.teamRows}
                  margin={{ top: 8, right: 8, left: -12, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(148, 163, 184, 0.22)"
                  />
                  <XAxis
                    dataKey="groupName"
                    tick={{ fontSize: 11, fill: '#94A3B8' }}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    tickFormatter={(val: string) =>
                      val.length > 14 ? `${val.slice(0, 13)}…` : val
                    }
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#94A3B8' }}
                    axisLine={false}
                    tickLine={false}
                    width={36}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(148, 163, 184, 0.1)' }}
                    content={<GroupBarTooltip />}
                  />
                  {visibleSeries.map((series, idx) => (
                    <Bar
                      key={series.key}
                      dataKey={series.key}
                      name={series.label}
                      stackId="poles"
                      fill={series.color}
                      maxBarSize={44}
                      radius={
                        idx === visibleSeries.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]
                      }
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Right (~35%): Global Pole Distribution Donut + Tabular Breakdown */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-[#222226] p-4 flex flex-col justify-between gap-3">
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              Poids global des pôles
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-gray-400">
              {effectivePieScope === 'grouped'
                ? 'Membres rattachés à au moins une équipe'
                : 'Ensemble des membres de la bibliothèque'}
            </p>
          </div>

          {activePieData.length === 0 ? (
            <div className="flex-1 min-h-[210px] flex items-center justify-center text-xs text-slate-400 dark:text-gray-500 text-center px-3">
              Aucune donnée de pôle disponible pour le moment.
            </div>
          ) : (
            <>
              <div className="w-full h-[180px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={activePieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {activePieData.map(slice => (
                        <Cell key={slice.key} fill={slice.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<PolePieTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-[#202026] border-t border-slate-200 dark:border-[#222226] pt-1 text-xs">
                {activePieData.map(slice => (
                  <div
                    key={slice.key}
                    className="py-1.5 flex items-center justify-between gap-2"
                  >
                    <span className="inline-flex items-center gap-2 text-slate-700 dark:text-gray-300 font-medium">
                      <span
                        className={`w-2.5 h-2.5 rounded-xs shrink-0 ${slice.dotClass}`}
                      />
                      <span>{slice.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white font-semibold">
                      {slice.value}{' '}
                      <span className="text-[11px] font-normal text-slate-500 dark:text-gray-400">
                        ({slice.percentage}%)
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Explanatory footnote (Zero-Pill) */}
      <p className="text-[11px] text-slate-500 dark:text-gray-400">
        Un membre polyvalent (ex. instrumentiste et chantre) est comptabilisé dans chacun de ses pôles d&apos;activité ; l&apos;effectif unique de chaque équipe reste affiché au survol et dans les indicateurs.
      </p>
    </section>
  );
};
