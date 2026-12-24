import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PeriodTable, YearRange } from '@/components/insightCards';
import { Reveal } from '@/components/motion';
import { Card, SectionTitle } from '@/components/ui';
import { HoldingFacts } from '@/engine/insights';
import { Holding } from '@/lib/holdings';
import { aboveBelow } from '@/lib/standouts';
import { StockFacts } from '@/lib/stockFacts';
import { colors, plColor, spacing, tabular } from '@/theme';
import { fmtDay, fmtMoney, fmtPct } from '@/utils/format';

interface Line {
  label: string;
  value: string;
  /** What it means, shown when the row is tapped. */
  about: string;
}

/** Figures with a plain-words explanation folded under each. */
function Lines({ rows }: { rows: Line[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <View>
      {rows.map((r, i) => {
        const on = open === r.label;
        return (
          <Pressable
            key={r.label}
            onPress={() => setOpen(on ? null : r.label)}
            accessibilityRole="button"
            accessibilityState={{ expanded: on }}
            style={[styles.line, i > 0 && styles.ruled]}>
            <View style={styles.lineTop}>
              <Text style={styles.label}>
                {r.label} <Text style={{ color: colors.faint, fontSize: 13 }}>ⓘ</Text>
              </Text>
              <Text style={styles.value}>{r.value}</Text>
            </View>
            {on ? <Text style={styles.about}>{r.about}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** How one holding has been trading, and what is known about the company. */
export function HoldingInsights({
  holding,
  facts,
  company,
}: {
  holding: Holding;
  facts: HoldingFacts | null;
  company: StockFacts | null;
}) {
  return (
    <>
      {facts ? <Trading holding={holding} facts={facts} /> : null}
      {company ? <Company holding={holding} company={company} /> : null}
    </>
  );
}

function Trading({ holding, facts }: { holding: Holding; facts: HoldingFacts }) {
  const { symbol, price, value } = holding;
  const money = (pct: number) => fmtMoney((Math.abs(pct) / 100) * value, 0);
  const rows: Line[] = [
    {
      label: 'A usual day',
      value: `±${facts.typicalMove.toFixed(1)}%`,
      about: `The average size of its daily move, up or down, over the past three months. For what you hold, that is about ${money(facts.typicalMove)} a day.`,
    },
    {
      label: 'Volatility',
      value: fmtPct(facts.volatility, false),
      about: 'How much it bounces around, as a yearly figure. The S&P 500 is usually somewhere between 12% and 20%.',
    },
  ];
  if (facts.beta !== null) {
    rows.push({
      label: 'Beta',
      value: facts.beta.toFixed(2),
      about: `For each 1% the S&P 500 moved over the past year, ${symbol} moved about ${Math.abs(facts.beta).toFixed(2)}% ${
        facts.beta < 0 ? 'the other way' : 'the same way'
      }, on average.`,
    });
  }
  rows.push(
    {
      label: 'Best day',
      value: fmtPct(facts.bestDay.pct),
      about: `On ${fmtDay(facts.bestDay.date)}, its best of the past year.`,
    },
    {
      label: 'Worst day',
      value: fmtPct(facts.worstDay.pct),
      about: `On ${fmtDay(facts.worstDay.date)}. The same day again would cost you about ${money(facts.worstDay.pct)}.`,
    },
    {
      label: 'Worst drop',
      value: fmtPct(facts.worstDrop),
      about: 'Its deepest fall from a high to a later low within the past year.',
    },
  );
  const trend: Line[] = [];
  if (facts.average50 !== null) {
    trend.push({
      label: '50-day average',
      value: aboveBelow(price, facts.average50),
      about: `Its average close over the last 50 trading days is ${fmtMoney(facts.average50)}. Above it, the last couple of months have been rising.`,
    });
  }
  if (facts.average200 !== null) {
    trend.push({
      label: '200-day average',
      value: aboveBelow(price, facts.average200),
      about: `Its average close over the last 200 trading days is ${fmtMoney(facts.average200)}. Many people read this as the line between a rising and a falling year.`,
    });
  }
  if (facts.momentum !== null) {
    const m = facts.momentum;
    trend.push({
      label: 'Momentum',
      value: `${m.toFixed(0)} · ${m >= 70 ? 'running hot' : m <= 30 ? 'beaten down' : 'in the middle'}`,
      about:
        'The 14-day RSI, from 0 to 100: how much of its recent movement was upwards. Over 70 it has climbed fast, under 30 it has fallen fast. Neither says what comes next.',
    });
  }
  if (facts.volumeRatio !== null) {
    trend.push({
      label: 'Trading volume',
      value: `${facts.volumeRatio.toFixed(1)}× usual`,
      about: `Shares traded on ${fmtDay(facts.asOf)} against its daily average over the past three months. A price move on heavy trading has more people behind it.`,
    });
  }
  return (
    <>
      <SectionTitle>The past year</SectionTitle>
      <Reveal>
        <Card>
          <Text style={styles.lead}>
            {price >= facts.high
              ? 'At or above its highest close of the past year'
              : `${((1 - price / facts.high) * 100).toFixed(1)}% below its high of the past year`}
          </Text>
          <YearRange facts={facts} price={price} cost={holding.avgCost} />
        </Card>
      </Reveal>

      <SectionTitle>Against the market</SectionTitle>
      <Reveal>
        <Card>
          <PeriodTable rows={facts.periods} name={symbol} />
          <Text style={styles.note}>
            By daily close, up to {fmtDay(facts.asOf)}, without dividends.
            {facts.periods.some((p) => p.market !== null) ? ' Difference is in percentage points.' : ''}
          </Text>
        </Card>
      </Reveal>

      <SectionTitle>How it moves</SectionTitle>
      <Reveal>
        <Card style={{ paddingVertical: 6 }}>
          <Lines rows={rows} />
        </Card>
      </Reveal>

      {trend.length ? (
        <>
          <SectionTitle>Where it stands</SectionTitle>
          <Reveal>
            <Card style={{ paddingVertical: 6 }}>
              <Lines rows={trend} />
            </Card>
          </Reveal>
        </>
      ) : null}
    </>
  );
}

const HOUR: Record<string, string> = { bmo: 'before the market opens', amc: 'after the market closes', dmh: 'during the day' };

function Company({ holding, company }: { holding: Holding; company: StockFacts }) {
  const m = company.metrics;
  const rows: Line[] = [];
  const pct = (label: string, v: number | undefined, about: string) => {
    if (v !== undefined) rows.push({ label, value: fmtPct(v), about });
  };
  if (m.peTTM !== undefined && m.peTTM > 0) {
    rows.push({
      label: 'P/E',
      value: m.peTTM.toFixed(1),
      about: `The price is ${m.peTTM.toFixed(0)} times what the company earned per share over the past year. Higher means more growth is already expected.`,
    });
  }
  pct('Sales growth', m.revenueGrowthTTMYoy, 'Sales over the past twelve months against the twelve before.');
  pct('Earnings growth', m.epsGrowthTTMYoy, 'Earnings per share over the past twelve months against the twelve before.');
  if (m.grossMarginTTM !== undefined) {
    rows.push({ label: 'Gross margin', value: fmtPct(m.grossMarginTTM, false), about: 'What is left of each dollar of sales after making the product.' });
  }
  if (m.netMarginTTM !== undefined) {
    rows.push({ label: 'Net margin', value: fmtPct(m.netMarginTTM, false), about: 'What is left of each dollar of sales after every cost, tax included.' });
  }
  if (m.returnOnEquityTTM !== undefined) {
    rows.push({ label: 'Return on equity', value: fmtPct(m.returnOnEquityTTM, false), about: 'Yearly profit for each dollar the owners have in the company.' });
  }
  if (m.dividendYield !== undefined && m.dividendYield > 0) {
    rows.push({
      label: 'Dividend',
      value: `${m.dividendYield.toFixed(2)}% a year`,
      about: `At today’s value your shares would pay about ${fmtMoney((m.dividendYield / 100) * holding.value, 0)} a year, before tax, if the dividend stays the same.`,
    });
  }

  const latest = company.analysts[0];
  const groups = latest
    ? [
        { label: 'Buy', n: latest.strongBuy + latest.buy, color: colors.green },
        { label: 'Hold', n: latest.hold, color: colors.faint },
        { label: 'Sell', n: latest.sell + latest.strongSell, color: colors.red },
      ]
    : [];
  const count = groups.reduce((s, g) => s + g.n, 0);
  const reported = company.earnings.filter((e) => e.actual !== null && e.estimate !== null);
  const next = company.next;

  return (
    <>
      {rows.length ? (
        <>
          <SectionTitle>The business</SectionTitle>
          <Reveal>
            <Card style={{ paddingVertical: 6 }}>
              <Lines rows={rows} />
            </Card>
          </Reveal>
        </>
      ) : null}

      {count > 0 ? (
        <>
          <SectionTitle>What analysts say</SectionTitle>
          <Reveal>
            <Card>
              <View style={styles.stack}>
                {groups
                  .filter((g) => g.n > 0)
                  .map((g) => (
                    <View key={g.label} style={{ flex: g.n, backgroundColor: g.color }} />
                  ))}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm }}>
                {groups.map((g) => (
                  <View key={g.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: g.color }} />
                    <Text style={styles.small}>
                      {g.label} <Text style={{ color: colors.text, fontWeight: '700' }}>{g.n}</Text>
                    </Text>
                  </View>
                ))}
              </View>
              <Text style={styles.note}>
                {count} analysts, as of {fmtDay(latest.period)}. Buy ratings are far more common than sell ratings for almost every company.
              </Text>
            </Card>
          </Reveal>
        </>
      ) : null}

      {reported.length || next ? (
        <>
          <SectionTitle>Earnings</SectionTitle>
          <Reveal>
            <Card>
              {next ? (
                <Text style={styles.lead}>
                  Reports next on {fmtDay(next.date)}
                  {next.hour && HOUR[next.hour] ? `, ${HOUR[next.hour]}` : ''}
                </Text>
              ) : null}
              {reported.length ? (
                <View>
                  <View style={styles.quarter}>
                    <Text style={[styles.th, { textAlign: 'left' }]}>Quarter to</Text>
                    <Text style={styles.th}>Expected</Text>
                    <Text style={styles.th}>Earned</Text>
                    <Text style={styles.th}>Surprise</Text>
                  </View>
                  {reported.map((e) => {
                    const gap = e.surprisePercent ?? 0;
                    return (
                      <View key={e.period} style={[styles.quarter, styles.ruled]}>
                        <Text style={[styles.td, { textAlign: 'left', color: colors.muted }]}>{fmtDay(e.period)}</Text>
                        <Text style={styles.td}>{fmtMoney(e.estimate as number)}</Text>
                        <Text style={styles.td}>{fmtMoney(e.actual as number)}</Text>
                        <Text style={[styles.td, { color: plColor(gap) }]}>{e.surprisePercent === null ? '–' : fmtPct(gap)}</Text>
                      </View>
                    );
                  })}
                  <Text style={styles.note}>Per share, against what analysts expected.</Text>
                </View>
              ) : null}
            </Card>
          </Reveal>
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  ruled: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  line: { paddingVertical: 11 },
  lineTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  label: { color: colors.text, fontSize: 14 },
  value: { color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'right', flexShrink: 1, ...tabular },
  about: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  lead: { color: colors.text, fontSize: 15, fontWeight: '700', marginBottom: spacing.sm },
  note: { color: colors.faint, fontSize: 12, lineHeight: 18, marginTop: spacing.sm },
  small: { color: colors.muted, fontSize: 13, ...tabular },
  stack: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', gap: 2 },
  quarter: { flexDirection: 'row', paddingVertical: 9 },
  th: { flex: 1, textAlign: 'right', color: colors.faint, fontSize: 12, fontWeight: '600' },
  td: { flex: 1, textAlign: 'right', color: colors.text, fontSize: 13, fontWeight: '600', ...tabular },
});
