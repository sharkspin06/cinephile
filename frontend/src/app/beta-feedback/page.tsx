'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Plus, X } from 'lucide-react';
import Logo from '@/components/Logo';
import PosterBackdrop from '@/components/PosterBackdrop';
import { FIELD_SOLID, PILL_OFF, PILL_ON } from '@/components/pillStyles';
import { cn } from '@/lib/utils';
import { API_URL } from '@/lib/config';

/* The backend emails each submission to the Cinephile inbox (see submitFeedback in beta.controller.ts) */
const SUBMIT_URL = `${API_URL}/api/beta/feedback`;

type Answers = Record<string, string>;
interface Bug {
  id: number;
  what: string;
  steps: string;
  expected: string;
  severity: string;
}

/* Same filled fields as login / sign-up: a soft gray pill, no outline; it lifts a shade on hover and while typing.
   16px text on phones stops iOS from zooming in when a field is tapped. */
const inputClass = cn(FIELD_SOLID, 'w-full h-12 rounded-full px-5 text-base sm:text-[15px]');
const areaClass = cn(FIELD_SOLID, 'w-full min-h-[104px] rounded-3xl px-5 py-3.5 text-base sm:text-[15px] leading-relaxed resize-y');

/** Section titles, in order; shown as headings and in the desktop side menu */
const SECTIONS = [
  'About you',
  'First impressions and sign-up',
  'Profile and film taste',
  'Matching and discovery',
  'Chat and connecting',
  'Design, speed and stability',
  'Bugs found',
  'Overall',
];

/* ---------- Small building blocks ---------- */

function Section({ n, title, children, note }: { n: number; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section
      id={`section-${n}`}
      className="scroll-mt-24 border-t border-gray-100 px-1 pt-7 pb-2 first:border-t-0 first:pt-0 sm:px-0 sm:pt-9"
    >
      <h2 className="text-lg font-bold text-gray-900">
        <span className="text-gray-400 tabular-nums mr-2">{String(n).padStart(2, '0')}</span>
        {title}
      </h2>
      {note && <p className="mt-1 text-sm text-gray-500">{note}</p>}
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-semibold text-gray-900">
        {label} {hint && <span className="font-normal text-gray-500">{hint}</span>}
      </label>
      {children}
    </div>
  );
}

function Text({ name, value, onChange, placeholder, type = 'text' }: { name: string; value?: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return <input id={name} type={type} value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={inputClass} />;
}

function Area({ name, value, onChange }: { name: string; value?: string; onChange: (v: string) => void }) {
  return <textarea id={name} rows={3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={areaClass} />;
}

/** Pill buttons; one choice at a time (click again to clear) */
function Choices({ options, value, onChange, label }: { options: string[]; value?: string; onChange: (v: string) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const on = value === opt;
        return (
          <button
            key={opt}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(on ? '' : opt)}
            className={
              on
                ? `rounded-full border px-4 py-2.5 text-sm transition-colors duration-200 ${PILL_ON}`
                : `rounded-full border px-4 py-2.5 text-sm font-medium transition-colors duration-200 ${PILL_OFF}`
            }
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

/** A statement with a numbered scale beside it */
function Rate({ label, hint, value, onChange, min = 1, max = 5 }: { label: string; hint?: string; value?: string; onChange: (v: string) => void; min?: number; max?: number }) {
  const nums = Array.from({ length: max - min + 1 }, (_, i) => String(min + i));
  const wide = nums.length > 5;
  return (
    <div
      className={`flex flex-col gap-2.5 border-t border-gray-100 py-3.5 first:border-t-0 first:pt-0 ${
        wide ? 'xl:flex-row xl:items-center xl:justify-between xl:gap-4' : 'sm:flex-row sm:items-center sm:justify-between sm:gap-4'
      }`}
    >
      <p className="flex-1 text-[15px] text-gray-700">
        {label} {hint && <span className="text-sm text-gray-500">{hint}</span>}
      </p>
      {/* Phones: the buttons stretch across the card in a grid (0–10 splits into two rows).
          Wider screens: a compact row of circles beside the statement. */}
      <div
        role="radiogroup"
        aria-label={label}
        className={`grid w-full gap-1.5 ${wide ? 'grid-cols-6 sm:flex sm:w-auto sm:shrink-0' : 'grid-cols-5 sm:flex sm:w-auto sm:shrink-0'}`}
      >
        {nums.map((n) => {
          const on = value === n;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={n}
              onClick={() => onChange(on ? '' : n)}
              className={`grid h-11 w-full place-items-center rounded-full border text-sm font-semibold tabular-nums transition-colors duration-200 ${wide ? 'sm:h-9 sm:w-9' : 'sm:h-10 sm:w-10'} ${
                on ? PILL_ON : PILL_OFF
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Legend() {
  return <p className="-mb-2 text-xs text-gray-400 sm:text-right">1 = poor · 5 = excellent</p>;
}

/* ---------- Page ---------- */

export default function BetaFeedbackPage() {
  const [a, setA] = useState<Answers>({});
  const [bugs, setBugs] = useState<Bug[]>([{ id: 1, what: '', steps: '', expected: '', severity: '' }]);
  const [status, setStatus] = useState<{ msg: string; kind: 'ok' | 'err' | '' }>({ msg: '', kind: '' });
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const nextBug = useRef(2);
  const [active, setActive] = useState(1);

  // Highlight the section being read in the desktop side menu
  useEffect(() => {
    const els = SECTIONS.map((_, i) => document.getElementById(`section-${i + 1}`)).filter((el): el is HTMLElement => !!el);
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((x, y) => x.boundingClientRect.top - y.boundingClientRect.top);
        if (visible[0]) setActive(Number(visible[0].target.id.replace('section-', '')));
      },
      { rootMargin: '-20% 0px -60% 0px' }
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const set = (k: string) => (v: string) => setA((prev) => ({ ...prev, [k]: v }));
  const bind = (k: string) => ({ name: k, value: a[k], onChange: set(k) });

  const updateBug = (id: number, k: keyof Bug, v: string) => setBugs((bs) => bs.map((b) => (b.id === id ? { ...b, [k]: v } : b)));
  const addBug = () => setBugs((bs) => [...bs, { id: nextBug.current++, what: '', steps: '', expected: '', severity: '' }]);
  const removeBug = (id: number) => setBugs((bs) => bs.filter((b) => b.id !== id));

  const collect = () => {
    const trimmed = Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v.trim()]));
    return {
      submitted_at: new Date().toISOString(),
      ...trimmed,
      bugs: bugs
        .map(({ id, ...b }) => ({ what: b.what.trim(), steps: b.steps.trim(), expected: b.expected.trim(), severity: b.severity }))
        .filter((b) => b.what || b.steps || b.expected),
    };
  };

  const asText = (d: ReturnType<typeof collect>) => {
    const lines: string[] = [];
    for (const [k, v] of Object.entries(d)) if (k !== 'bugs') lines.push(`${k.replace(/_/g, ' ')}: ${v}`);
    d.bugs.forEach((b, i) =>
      lines.push(`\nBug ${i + 1}\n  what: ${b.what}\n  steps: ${b.steps}\n  expected: ${b.expected}\n  severity: ${b.severity}`)
    );
    return lines.join('\n');
  };

  const download = (d: ReturnType<typeof collect>) => {
    const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    const who = (a.name?.trim() || 'tester').replace(/[^\w-]+/g, '_');
    link.href = URL.createObjectURL(blob);
    link.download = `cinephile-feedback-${who}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(asText(collect()));
      setStatus({ msg: 'Answers copied. Paste them into a message to the Cinephile team.', kind: 'ok' });
    } catch {
      setStatus({ msg: 'Copy failed. Use "Download my answers" instead.', kind: 'err' });
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || sent) return;
    const d = collect();
    setSending(true);
    setStatus({ msg: 'Sending…', kind: '' });
    try {
      const response = await fetch(SUBMIT_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
      if (!response.ok) {
        const { error } = await response.json().catch(() => ({ error: '' }));
        throw new Error(error || 'Could not send.');
      }
      setStatus({ msg: 'Thank you! Your feedback was sent to the Cinephile team.', kind: 'ok' });
      setSent(true);
    } catch (err) {
      const reason = err instanceof Error && err.message !== 'Failed to fetch' ? `${err.message} ` : 'Could not send. ';
      setStatus({ msg: `${reason}You can also use "Download my answers" and email the file to the Cinephile team.`, kind: 'err' });
    } finally {
      setSending(false);
    }
  };

  return (
    // Always dark, like the landing page: the poster backdrop needs light text whatever the app theme
    <div className="dark">
    <div className="theme-surface relative min-h-screen">
      <PosterBackdrop />
      <header className="sticky top-[var(--safe-top)] z-20 bg-white/90 backdrop-blur-lg border-b border-gray-100">
        <div className="max-w-3xl lg:max-w-6xl mx-auto h-16 px-4 lg:px-8 flex items-center justify-center">
          <Link href="/" aria-label="Cinephile home">
            <Logo variant="logo2" className="h-8" />
          </Link>
        </div>
      </header>

      {/* Phones/tablets: one centred column. Desktop: intro and section menu on the left (stays
          in view while scrolling), the form filling the rest of the width. */}
      <main className="relative max-w-3xl lg:max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 pt-7 sm:pt-10 lg:pt-14 pb-[calc(4rem+var(--safe-bottom))] sm:pb-20 lg:grid lg:grid-cols-[minmax(260px,320px)_1fr] lg:gap-14 xl:gap-20">
        <aside className="px-1 sm:px-0 lg:sticky lg:top-[calc(var(--safe-top)+6rem)] lg:self-start">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-gray-500">Cinephile beta</p>
          <h1 className="mt-2 text-[28px] sm:text-[34px] lg:text-[40px] leading-tight font-extrabold tracking-tight text-gray-900">Tester feedback</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-gray-700">
            Thanks for testing Cinephile! This takes about 10 minutes. Please fill it in after using the app for a few days.
          </p>
          <p className="mt-2 text-sm text-gray-500">
            Rate from 1 (poor) to 5 (excellent). Honest feedback helps most, including what annoyed or confused you.
          </p>

          <nav aria-label="Sections" className="mt-8 hidden border-t border-gray-100 pt-6 lg:block">
            <ol className="space-y-1">
              {SECTIONS.map((title, i) => {
                const on = active === i + 1;
                return (
                  <li key={title}>
                    <a
                      href={`#section-${i + 1}`}
                      aria-current={on ? 'true' : undefined}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                        on ? 'bg-gray-100 font-semibold text-gray-900' : 'text-gray-500 hover:text-gray-900'
                      }`}
                    >
                      <span className={`tabular-nums ${on ? 'text-gray-900' : 'text-gray-400'}`}>{String(i + 1).padStart(2, '0')}</span>
                      {title}
                    </a>
                  </li>
                );
              })}
            </ol>
          </nav>
        </aside>

        <form onSubmit={submit} noValidate className="mt-8 sm:mt-10 lg:mt-0 min-w-0 space-y-6 sm:space-y-8">
          <Section n={1} title="About you">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name or nickname" htmlFor="name"><Text {...bind('name')} /></Field>
              <Field label="Email" hint="(optional, for follow-up)" htmlFor="email"><Text type="email" {...bind('email')} /></Field>
              <Field label="Phone model" htmlFor="phone_model"><Text {...bind('phone_model')} /></Field>
              <Field label="OS and version" htmlFor="os"><Text placeholder="e.g. Android 14, iOS 18" {...bind('os')} /></Field>
              <Field label="App version" hint="(see Settings)" htmlFor="app_version"><Text {...bind('app_version')} /></Field>
              <Field label="Dates you tested" htmlFor="dates_tested"><Text {...bind('dates_tested')} /></Field>
            </div>
            <Field label="Roughly how many times did you open the app?">
              <Choices label="Times opened" options={['1–3', '4–10', '11–20', '20+']} value={a.times_opened} onChange={set('times_opened')} />
            </Field>
            <Field label="What are you using Cinephile for?">
              <Choices label="Using for" options={['Dating', 'Finding friends', 'Both', 'Just exploring']} value={a.using_for} onChange={set('using_for')} />
            </Field>
          </Section>

          <Section n={2} title="First impressions and sign-up">
            <Legend />
            <div>
              <Rate label="How easy was it to sign up?" value={a.signup_ease} onChange={set('signup_ease')} />
              <Rate label="How clear was it what the app does?" value={a.purpose_clear} onChange={set('purpose_clear')} />
              <Rate label="How much did the first screen make you want to keep going?" value={a.first_screen} onChange={set('first_screen')} />
            </div>
            <Field label="Did anything stop you or confuse you during sign-up?" htmlFor="signup_issues"><Area {...bind('signup_issues')} /></Field>
            <Field label="Describe Cinephile in one sentence, as you'd explain it to a friend." htmlFor="one_sentence"><Area {...bind('one_sentence')} /></Field>
          </Section>

          <Section n={3} title="Profile and film taste">
            <Legend />
            <div>
              <Rate label="Setting up my profile was easy" value={a.profile_setup} onChange={set('profile_setup')} />
              <Rate label="Adding favourite films, genres or directors was easy" value={a.adding_films} onChange={set('adding_films')} />
              <Rate label="My profile shows my film taste well" value={a.profile_reflects_taste} onChange={set('profile_reflects_taste')} />
            </div>
            <Field label="Was a film, director or genre you wanted missing or hard to find? Which one?" htmlFor="missing_films"><Area {...bind('missing_films')} /></Field>
            <Field label="What else would you want on a profile?" hint="(e.g. Letterboxd link, watchlist, top 4, recent watches)" htmlFor="profile_wishes"><Area {...bind('profile_wishes')} /></Field>
          </Section>

          <Section n={4} title="Matching and discovery">
            <Legend />
            <div>
              <Rate label="The people I was shown actually shared my film taste" value={a.matches_share_taste} onChange={set('matches_share_taste')} />
              <Rate label="Switching between dating and friend modes was clear" value={a.modes_clear} onChange={set('modes_clear')} />
              <Rate label="I understood why someone was matched with me" value={a.match_reason_clear} onChange={set('match_reason_clear')} />
              <Rate label="There were enough people to browse" value={a.enough_people} onChange={set('enough_people')} />
            </div>
            <Field label="How many matches or connections did you get?">
              <Choices label="Match count" options={['None', '1–2', '3–5', 'More than 5']} value={a.match_count} onChange={set('match_count')} />
            </Field>
            <Field label="Did any match feel off or irrelevant? What made it feel that way?" htmlFor="bad_matches"><Area {...bind('bad_matches')} /></Field>
          </Section>

          <Section n={5} title="Chat and connecting">
            <Legend />
            <div>
              <Rate label="Starting a conversation felt natural" value={a.chat_natural} onChange={set('chat_natural')} />
              <Rate label="Messages sent and arrived reliably" value={a.chat_reliable} onChange={set('chat_reliable')} />
              <Rate label="Film prompts or shared films helped break the ice" value={a.icebreakers} onChange={set('icebreakers')} />
              <Rate label="I felt safe (blocking, reporting, privacy)" value={a.felt_safe} onChange={set('felt_safe')} />
            </div>
            <Field label="Did you actually chat with anyone? If not, what held you back?" htmlFor="chat_blockers"><Area {...bind('chat_blockers')} /></Field>
          </Section>

          <Section n={6} title="Design, speed and stability">
            <Legend />
            <div>
              <Rate label="Look and feel of the app" value={a.look_feel} onChange={set('look_feel')} />
              <Rate label="Ease of finding my way around" value={a.navigation} onChange={set('navigation')} />
              <Rate label="Loading speed" value={a.speed} onChange={set('speed')} />
              <Rate label="Stability (no crashes or freezes)" value={a.stability} onChange={set('stability')} />
            </div>
            <Field label="Did the app crash or freeze?">
              <Choices label="Crashes" options={['Never', 'Once', 'A few times', 'Often']} value={a.crashes} onChange={set('crashes')} />
            </Field>
          </Section>

          <Section n={7} title="Bugs found" note="One card per bug. Screenshots or screen recordings help a lot; please send them separately.">
            {bugs.map((bug, i) => (
              <div key={bug.id} className="relative space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-3.5 sm:p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-gray-900">Bug {i + 1}</h3>
                  <button
                    type="button"
                    onClick={() => removeBug(bug.id)}
                    aria-label={`Remove bug ${i + 1}`}
                    className="rounded-full p-1.5 text-gray-400 hover:bg-gray-200 hover:text-gray-900"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <Field label="What happened?" htmlFor={`bug_what_${bug.id}`}>
                  <Area name={`bug_what_${bug.id}`} value={bug.what} onChange={(v) => updateBug(bug.id, 'what', v)} />
                </Field>
                <Field label="What were you doing?" hint="(steps)" htmlFor={`bug_steps_${bug.id}`}>
                  <Area name={`bug_steps_${bug.id}`} value={bug.steps} onChange={(v) => updateBug(bug.id, 'steps', v)} />
                </Field>
                <Field label="What did you expect?" htmlFor={`bug_expected_${bug.id}`}>
                  <Text name={`bug_expected_${bug.id}`} value={bug.expected} onChange={(v) => updateBug(bug.id, 'expected', v)} />
                </Field>
                <Field label="How bad?">
                  <Choices label="Severity" options={['Minor', 'Annoying', 'Blocking']} value={bug.severity} onChange={(v) => updateBug(bug.id, 'severity', v)} />
                </Field>
              </div>
            ))}
            <button
              type="button"
              onClick={addBug}
              className={`flex h-11 w-full items-center justify-center gap-1.5 rounded-full border px-5 text-sm font-semibold transition-colors duration-200 sm:inline-flex sm:w-auto ${PILL_OFF}`}
            >
              <Plus className="h-4 w-4" /> Add a bug
            </button>
          </Section>

          <Section n={8} title="Overall">
            <div>
              <Rate label="Overall rating" value={a.overall} onChange={set('overall')} />
              <Rate label="How likely are you to recommend Cinephile to a film-loving friend?" hint="(0–10)" min={0} max={10} value={a.nps} onChange={set('nps')} />
            </div>
            <Field label="Would you keep using it after launch?">
              <Choices label="Keep using" options={['Yes', 'Maybe', 'No']} value={a.keep_using} onChange={set('keep_using')} />
            </Field>
            <Field label="What did you like most?" htmlFor="liked_most"><Area {...bind('liked_most')} /></Field>
            <Field label="What frustrated you most?" htmlFor="frustrated_most"><Area {...bind('frustrated_most')} /></Field>
            <Field label="If you could add or change one thing, what would it be?" htmlFor="one_change"><Area {...bind('one_change')} /></Field>
            <Field label="Anything else?" htmlFor="anything_else"><Area {...bind('anything_else')} /></Field>
            <label className="flex cursor-pointer items-center gap-3 text-[15px] text-gray-700">
              <input
                type="checkbox"
                checked={a.followup_ok === 'Yes'}
                onChange={(e) => set('followup_ok')(e.target.checked ? 'Yes' : '')}
                className="h-[18px] w-[18px] rounded accent-[#1f2937]"
              />
              I&apos;m happy to be contacted for a short follow-up chat
            </label>
          </Section>

          {/* Phones: full-width stacked buttons, Submit on top. Wider screens: one row. */}
          <div className="flex flex-col gap-2.5 pt-3 sm:flex-row sm:flex-wrap">
            <button
              type="submit"
              disabled={sent || sending}
              className={`h-12 w-full rounded-full border px-8 text-[15px] transition-colors duration-200 hover:bg-[#111827] disabled:opacity-50 sm:w-auto ${PILL_ON}`}
            >
              {sending ? 'Sending…' : sent ? 'Feedback sent' : 'Submit feedback'}
            </button>
            <button type="button" onClick={copy} className={`h-12 w-full rounded-full border px-6 text-[15px] font-semibold transition-colors duration-200 sm:w-auto ${PILL_OFF}`}>
              Copy my answers
            </button>
            <button
              type="button"
              onClick={() => {
                download(collect());
                setStatus({ msg: 'Answers downloaded. Please send the file to the Cinephile team.', kind: 'ok' });
              }}
              className={`h-12 w-full rounded-full border px-6 text-[15px] font-semibold transition-colors duration-200 sm:w-auto ${PILL_OFF}`}
            >
              Download my answers
            </button>
          </div>
          <p
            role="status"
            className={`text-center text-sm sm:text-left${status.kind === 'ok' ? 'text-emerald-600' : status.kind === 'err' ? 'text-red-600' : 'text-gray-500'}`}
          >
            {status.msg}
          </p>
        </form>
      </main>
    </div>
    </div>
  );
}
