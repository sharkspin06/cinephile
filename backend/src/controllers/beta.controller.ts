import { Request, Response } from 'express';
import { sendEmail } from '../utils/mailer.util';
import { prisma } from '../lib/prisma';


const MAX_NAME_LENGTH = 60;
const MAX_EMAIL_LENGTH = 254;
const DEVICES = ['android', 'ios'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** How many beta testers we take; new sign-ups close once this many have joined */
const BETA_LIMIT = 100;

/** How many people have joined the beta, for the slot counter on the landing page */
export const getBetaCount = async (_req: Request, res: Response) => {
  try {
    const count = await prisma.betaSignup.count();
    res.json({ count, limit: BETA_LIMIT });
  } catch (error) {
    console.error('Beta count error:', error);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Emails BETA_NOTIFY_EMAIL about a new sign-up. Does nothing when that variable isn't set. */
const notifyNewSignup = async (name: string, email: string, device: string) => {
  const to = process.env.BETA_NOTIFY_EMAIL;
  if (!to) return;
  const total = await prisma.betaSignup.count();
  const deviceLabel = device === 'ios' ? 'iOS' : 'Android';
  await sendEmail({
    to,
    subject: `New beta sign-up: ${name}`,
    text: `Someone joined the Cinephile beta.

Name: ${name}
Email: ${email}
Device: ${deviceLabel}

Total sign-ups: ${total}`,
    html: `<p>Someone joined the Cinephile beta.</p>
<p><b>Name:</b> ${escapeHtml(name)}<br><b>Email:</b> ${escapeHtml(email)}<br><b>Device:</b> ${deviceLabel}</p>
<p>Total sign-ups: ${total}</p>`,
  });
};

/** Adds a website visitor to the beta list. Signing up again with the same email just updates the name and device. */
export const joinBeta = async (req: Request, res: Response) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const device = req.body?.device;

  if (!name || name.length > MAX_NAME_LENGTH) {
    return res.status(400).json({ error: 'Please enter your name or nickname.' });
  }
  if (!email || email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (!DEVICES.includes(device)) {
    return res.status(400).json({ error: 'Please choose your mobile device.' });
  }

  try {
    const existing = await prisma.betaSignup.findUnique({ where: { email }, select: { id: true } });
    // Once the beta is full only people already on the list can update their details
    if (!existing && (await prisma.betaSignup.count()) >= BETA_LIMIT) {
      return res.status(409).json({ error: 'Sorry, all beta tester slots are taken.' });
    }
    await prisma.betaSignup.upsert({
      where: { email },
      create: { email, name, device },
      update: { name, device },
    });
    res.json({ joined: true });

    // Only for first-time sign-ups; a failed email shouldn't affect the visitor
    if (!existing) {
      notifyNewSignup(name, email, device).catch((error) => console.error('Beta signup notify error:', error));
    }
  } catch (error) {
    console.error('Beta signup error:', error);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
};

/* ---------- Beta tester feedback form (/beta-feedback) ---------- */

/** Where feedback goes: BETA_FEEDBACK_EMAIL if set, otherwise the Cinephile support inbox */
const feedbackInbox = () => process.env.BETA_FEEDBACK_EMAIL || 'cinephilesupport01@gmail.com';

const MAX_ANSWER_LENGTH = 4000;
const MAX_BUGS = 20;

/** Every question on the form, grouped as on the page. Only these keys are read from the request. */
const FEEDBACK_SECTIONS: { title: string; fields: [key: string, label: string][] }[] = [
  { title: 'About you', fields: [
    ['name', 'Name or nickname'], ['email', 'Email'], ['phone_model', 'Phone model'], ['os', 'OS and version'],
    ['app_version', 'App version'], ['dates_tested', 'Dates tested'], ['times_opened', 'Times opened the app'],
    ['using_for', 'Using Cinephile for'],
  ] },
  { title: 'First impressions and sign-up', fields: [
    ['signup_ease', 'Ease of sign-up (1–5)'], ['purpose_clear', 'Clear what the app does (1–5)'],
    ['first_screen', 'First screen made them keep going (1–5)'], ['signup_issues', 'Sign-up problems or confusion'],
    ['one_sentence', 'Cinephile in one sentence'],
  ] },
  { title: 'Profile and film taste', fields: [
    ['profile_setup', 'Profile setup was easy (1–5)'], ['adding_films', 'Adding films, genres, directors was easy (1–5)'],
    ['profile_reflects_taste', 'Profile shows their taste (1–5)'], ['missing_films', 'Missing or hard-to-find films'],
    ['profile_wishes', 'Wanted on a profile'],
  ] },
  { title: 'Matching and discovery', fields: [
    ['matches_share_taste', 'People shown shared their taste (1–5)'], ['modes_clear', 'Dating / friend modes clear (1–5)'],
    ['match_reason_clear', 'Understood why matched (1–5)'], ['enough_people', 'Enough people to browse (1–5)'],
    ['match_count', 'Matches or connections'], ['bad_matches', 'Matches that felt off'],
  ] },
  { title: 'Chat and connecting', fields: [
    ['chat_natural', 'Starting a conversation felt natural (1–5)'], ['chat_reliable', 'Messages reliable (1–5)'],
    ['icebreakers', 'Film prompts helped break the ice (1–5)'], ['felt_safe', 'Felt safe (1–5)'],
    ['chat_blockers', 'Chatted with anyone / what held them back'],
  ] },
  { title: 'Design, speed and stability', fields: [
    ['look_feel', 'Look and feel (1–5)'], ['navigation', 'Finding their way around (1–5)'], ['speed', 'Loading speed (1–5)'],
    ['stability', 'Stability (1–5)'], ['crashes', 'Crashes or freezes'],
  ] },
  { title: 'Overall', fields: [
    ['overall', 'Overall rating (1–5)'], ['nps', 'Would recommend (0–10)'], ['keep_using', 'Keep using after launch'],
    ['liked_most', 'Liked most'], ['frustrated_most', 'Frustrated most'], ['one_change', 'One thing to add or change'],
    ['anything_else', 'Anything else'], ['followup_ok', 'Happy to do a follow-up chat'],
  ] },
];

const cleanAnswer = (value: unknown) => (typeof value === 'string' ? value.trim().slice(0, MAX_ANSWER_LENGTH) : '');

/** Emails a beta tester's answers to the Cinephile inbox */
export const submitFeedback = async (req: Request, res: Response) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

  const answers: Record<string, string> = {};
  for (const section of FEEDBACK_SECTIONS) for (const [key] of section.fields) answers[key] = cleanAnswer(body[key]);

  const bugs = (Array.isArray(body.bugs) ? body.bugs : [])
    .slice(0, MAX_BUGS)
    .map((bug) => {
      const b = (bug && typeof bug === 'object' ? bug : {}) as Record<string, unknown>;
      return { what: cleanAnswer(b.what), steps: cleanAnswer(b.steps), expected: cleanAnswer(b.expected), severity: cleanAnswer(b.severity) };
    })
    .filter((b) => b.what || b.steps || b.expected);

  if (!Object.values(answers).some(Boolean) && bugs.length === 0) {
    return res.status(400).json({ error: 'Please answer at least one question before submitting.' });
  }

  const who = answers.name || answers.email || 'Anonymous tester';
  const blank = '—';

  const textSections = FEEDBACK_SECTIONS.map(
    ({ title, fields }) => `${title.toUpperCase()}\n${fields.map(([k, label]) => `${label}: ${answers[k] || blank}`).join('\n')}`
  );
  const textBugs = bugs.length
    ? `BUGS\n${bugs
        .map((b, i) => `Bug ${i + 1} (${b.severity || 'severity not given'})\n  What happened: ${b.what || blank}\n  Steps: ${b.steps || blank}\n  Expected: ${b.expected || blank}`)
        .join('\n\n')}`
    : 'BUGS\nNone reported';

  const cell = (value: string) => (value ? escapeHtml(value).replace(/\n/g, '<br>') : `<span style="color:#9ca3af">${blank}</span>`);
  const htmlSections = FEEDBACK_SECTIONS.map(
    ({ title, fields }) => `<h3 style="margin:24px 0 8px;font-size:15px;color:#111827">${escapeHtml(title)}</h3>
<table style="width:100%;border-collapse:collapse;font-size:14px">${fields
      .map(
        ([k, label]) =>
          `<tr><td style="padding:6px 12px 6px 0;border-top:1px solid #e5e7eb;color:#6b7280;vertical-align:top;width:40%">${escapeHtml(label)}</td><td style="padding:6px 0;border-top:1px solid #e5e7eb;color:#111827">${cell(answers[k])}</td></tr>`
      )
      .join('')}</table>`
  );
  const htmlBugs = bugs.length
    ? bugs
        .map(
          (b, i) => `<div style="margin:8px 0;padding:12px;border:1px solid #e5e7eb;border-radius:8px;font-size:14px">
<b>Bug ${i + 1}</b> · ${cell(b.severity)}<br>
<b>What happened:</b> ${cell(b.what)}<br><b>Steps:</b> ${cell(b.steps)}<br><b>Expected:</b> ${cell(b.expected)}</div>`
        )
        .join('')
    : '<p style="font-size:14px;color:#6b7280">None reported</p>';

  const scores = [answers.overall && `overall ${answers.overall}/5`, answers.nps && `recommend ${answers.nps}/10`].filter(Boolean).join(', ');

  try {
    await sendEmail({
      to: feedbackInbox(),
      subject: `Beta feedback from ${who}${scores ? ` (${scores})` : ''}`,
      text: `New Cinephile beta feedback.\n\n${textSections.join('\n\n')}\n\n${textBugs}\n\nSent ${new Date().toISOString()}`,
      html: `<div style="font-family:Arial,sans-serif;max-width:640px;color:#111827">
<h2 style="margin:0 0 4px;font-size:20px">New beta feedback</h2>
<p style="margin:0;color:#6b7280;font-size:14px">From ${escapeHtml(who)}${scores ? ` · ${escapeHtml(scores)}` : ''}</p>
${htmlSections.join('\n')}
<h3 style="margin:24px 0 8px;font-size:15px;color:#111827">Bugs</h3>
${htmlBugs}
</div>`,
    });
    res.json({ sent: true });
  } catch (error) {
    console.error('Beta feedback email error:', error);
    res.status(500).json({ error: 'Your feedback could not be sent right now.' });
  }
};
