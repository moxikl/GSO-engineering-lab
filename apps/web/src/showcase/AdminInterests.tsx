import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { CURRENT_VERSION, steps, storedAnswersSchema, type Language, type StoredAnswers } from '../../../api/src/modules/onboarding/contract';
import { copy, labels, optionLabel } from './onboarding-copy';

interface Summary { total: number; distributions: { question: 'topics' | 'motivation' | 'experience' | 'format'; answered: number; skipped: number; textOnly: number; options: { value: string; count: number }[] }[]; details: { detail: string; statuses: { status: string; count: number }[] }[] }
interface ResponseRow { id: string; revision: number; updatedAt: string; answers: StoredAnswers; hasContact: boolean }
interface Page { responses: ResponseRow[]; nextCursor: string | null }
interface Contact { name: string | null; channel: string | null; value: string | null; permissionAt: number | null; permissionVersion: string | null }
interface Activity { kind: 'idea' | 'event'; id: number; title: string; count: number }
interface Funnel { events: { type: string; step: string; count: number }[] }
const countSchema = z.number().int().min(0);
const adminSchemas = {
  summary: z.object({ total: countSchema, distributions: z.array(z.object({ question: z.enum(['topics', 'motivation', 'experience', 'format']), answered: countSchema, skipped: countSchema, textOnly: countSchema, options: z.array(z.object({ value: z.string(), count: countSchema }).strict()) }).strict()), details: z.array(z.object({ detail: z.enum(['wish', 'example', 'url']), statuses: z.array(z.object({ status: z.enum(['answered', 'skipped', 'not_applicable']), count: countSchema }).strict()) }).strict()) }).strict(),
  responses: z.object({ responses: z.array(z.object({ id: z.uuid(), revision: z.number().int().min(1), createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(), answers: storedAnswersSchema, hasContact: z.boolean() }).strict()), nextCursor: z.string().nullable() }).strict(),
  contact: z.object({ contact: z.object({ name: z.string().nullable(), channel: z.enum(['email', 'discord']).nullable(), value: z.string().nullable(), permissionAt: z.number().int().nullable(), permissionVersion: z.string().nullable() }).strict() }).strict(),
  activities: z.object({ activities: z.array(z.object({ kind: z.enum(['idea', 'event']), id: z.number().int(), title: z.string(), count: countSchema }).strict()), nextOffset: countSchema.nullable() }).strict(),
  funnel: z.object({ events: z.array(z.object({ type: z.enum(['start', 'finish', 'abandoned', 'show', 'continue', 'skip']), step: z.enum(['all', ...steps]), count: countSchema }).strict()), unit: z.literal('attempts'), limitation: z.string() }).strict(),
  deleted: z.object({ deleted: z.literal(true) }).strict(),
};

export default function AdminInterests({ language, onUnauthorized }: { language: Language; onUnauthorized: () => void }) {
  const de = language === 'de', t = copy[language];
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const [previous, setPrevious] = useState<(string | null)[]>([]);
  const [offset, setOffset] = useState(0);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [activities, setActivities] = useState<{ activities: Activity[]; nextOffset: number | null } | null>(null);
  const [funnel, setFunnel] = useState<Funnel | null>(null);
  const [contacts, setContacts] = useState<Record<string, Contact>>({});
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const generation = useRef(0);
  const flight = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const lastDelete = useRef<HTMLButtonElement | null>(null);
  const lastConfirm = useRef<string | null>(null);
  const params = new URLSearchParams({ version: CURRENT_VERSION, ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString();
  function clear() { generation.current++; setSummary(null); setPage(null); setActivities(null); setFunnel(null); setContacts({}); setConfirm(null); }
  async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const response = await fetch(`/api/admin/interests/${path}`, { method, headers: body !== undefined ? { 'Content-Type': 'application/json' } : {}, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000), cache: 'no-store' });
    if (response.status === 401) { clear(); onUnauthorized(); throw new Error('ADMIN_REQUIRED'); }
    if (!response.ok) throw new Error(response.status === 409 ? 'CONFLICT' : 'FAILED');
    const data = await response.json();
    const name = method === 'DELETE' ? 'deleted' : path.includes('/contact') ? 'contact' : path.split('?')[0] as keyof typeof adminSchemas;
    return adminSchemas[name].parse(data) as T;
  }
  useEffect(() => {
    clear(); const current = generation.current; setBusy(true); setError('');
    Promise.all([
      request<Summary>(`summary?${params}`), request<Page>(`responses?${params}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`),
      request<{ activities: Activity[]; nextOffset: number | null }>(`activities?limit=25&offset=${offset}`), request<Funnel>(`funnel?${params}`),
    ]).then(([s, p, a, f]) => { if (current === generation.current) { setSummary(s); setPage(p); setActivities(a); setFunnel(f); } }).catch(() => { if (current === generation.current) setError(t.error); }).finally(() => { if (current === generation.current) setBusy(false); });
    return () => { generation.current++; };
  }, [params, cursor, offset, refresh]);
  useEffect(() => { if (confirm) cancel.current?.focus(); else if (lastConfirm.current) lastDelete.current?.focus(); lastConfirm.current = confirm; }, [confirm]);
  async function reveal(row: ResponseRow) {
    const current = generation.current; setError('');
    try { const result = await request<{ contact: Contact }>(`responses/${row.id}/contact`); if (current === generation.current) setContacts(c => ({ ...c, [row.id]: result.contact })); }
    catch { if (current === generation.current) setError(t.error); }
  }
  async function remove(row: ResponseRow) {
    if (flight.current) return;
    flight.current = true; setBusy(true); setError('');
    const current = generation.current;
    try { await request(`responses/${row.id}`, 'DELETE', { expectedRevision: row.revision }); if (current === generation.current) { setConfirm(null); setCursor(null); setPrevious([]); setRefresh(v => v + 1); } }
    catch (e) { if (current === generation.current) setError(e instanceof Error && e.message === 'CONFLICT' ? t.conflict : t.deleteUnknown); }
    finally { flight.current = false; if (current === generation.current) setBusy(false); }
  }
  function filterChange(value: string, kind: 'from' | 'to') { if (kind === 'from') setFrom(value); else setTo(value); setCursor(null); setPrevious([]); }
  return <div className="admin-interests"><Link className="onboarding-quiet" to="/admin">← {de ? 'Übersicht' : 'Overview'}</Link><div className="admin-heading"><div><h1>{de ? 'Wünsche fürs Lab' : 'Wishes for the Lab'}</h1><p>{de ? 'Private Antworten für die Planung. Interesse ist keine Anmeldung.' : 'Private answers to help plan. Interest is not registration.'}</p></div></div>
    <div className="interests-filters"><label>{de ? 'Version' : 'Version'}<select value={CURRENT_VERSION} disabled><option value="v1">v1</option></select></label><label>{de ? 'Aktualisiert ab' : 'Updated from'}<input type="date" value={from} onChange={e => filterChange(e.target.value, 'from')} /></label><label>{de ? 'Bis einschließlich' : 'Through'}<input type="date" value={to} onChange={e => filterChange(e.target.value, 'to')} /></label><button type="button" className="onboarding-secondary" disabled={busy} onClick={() => setRefresh(v => v + 1)}>{de ? 'Aktualisieren' : 'Refresh'}</button></div><p>{de ? 'Ohne Filter: letzte 180 Tage. Maximal 366 Tage. Der Zeitraum bezieht sich auf die letzte Änderung einer Antwort.' : 'Without filters: last 180 days. Maximum 366 days. The period refers to the last change to each reply.'}</p>
    {error && <p role="alert" className="onboarding-error">{error}</p>}{busy && <p role="status">{t.loading}</p>}
    {summary && <><p className="interests-total"><strong>{summary.total}</strong> {de ? 'aktuelle Antworten' : 'current replies'}</p><p>{de ? 'Anteil = Auswahl / Antwortende dieser Frage. Bei Mehrfachauswahl kann die Summe über 100 % liegen. Übersprungen bedeutet keine Angabe.' : 'Share = selections / replies that answered this question. Multiple selections can total more than 100%. Skipped means no answer given.'}</p><div className="interests-distributions">{summary.distributions.map(d => <section key={d.question}><h2>{labels[language][d.question]}</h2><p>{d.answered} {de ? 'beantwortet' : 'answered'} · {d.skipped} {t.skipped.toLowerCase()}</p>{d.answered ? <ul>{d.options.map(o => <li key={o.value}><span>{optionLabel(language, o.value, d.question)}</span><span>{o.count} · {Math.round(o.count / d.answered * 100)}%</span><span className="interests-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, o.count / d.answered * 100)}%` }} /></span></li>)}{d.textOnly > 0 && <li><span>{de ? 'Nur eigene Worte' : 'Own words only'}</span><span>{d.textOnly} · {Math.round(d.textOnly / d.answered * 100)}%</span></li>}</ul> : <p>{de ? 'Noch keine Angaben.' : 'No answers yet.'}</p>}</section>)}</div><div className="interests-details">{summary.details.map(d => <p key={d.detail}>{d.detail === 'wish' ? t.wish : d.detail === 'example' ? t.example : t.url}: {d.statuses.map(s => `${s.count} ${s.status === 'not_applicable' ? de ? 'nicht anwendbar' : 'not applicable' : s.status === 'answered' ? de ? 'beantwortet' : 'answered' : t.skipped.toLowerCase()}`).join(' · ') || '0'}</p>)}</div></>}
    {page && <section className="interests-responses"><h2>{de ? 'Antworten' : 'Replies'}</h2>{!page.responses.length && <p>{de ? 'Keine Antworten in diesem Zeitraum.' : 'No replies in this period.'}</p>}{page.responses.map(row => <article key={row.id}><div className="interests-reply-head"><h3>{de ? 'Antwort' : 'Reply'} · {new Date(row.updatedAt).toLocaleDateString(language)}</h3><span className="onboarding-eyebrow">r{row.revision} · {row.answers.language.toUpperCase()}</span></div><dl>{(['topics', 'motivation', 'experience', 'format'] as const).map(q => <div key={q}><dt>{labels[language][q]}</dt><dd>{row.answers[q].skip ? t.skipped : q === 'experience' ? optionLabel(language, row.answers.experience.level ?? '') : row.answers[q].choices.map(v => optionLabel(language, v, q)).join(' · ') || (de ? 'Nur eigene Worte' : 'Own words only')}{q === 'topics' && row.answers.topics.other && <p>{row.answers.topics.other}</p>}{q === 'motivation' && row.answers.motivation.text && <p>{row.answers.motivation.text}</p>}{q === 'experience' && <>{row.answers.experience.wish && <p>{row.answers.experience.wish}</p>}{row.answers.experience.example && <p>{row.answers.experience.example}</p>}{row.answers.experience.url && <a href={row.answers.experience.url} target="_blank" rel="noopener noreferrer">{row.answers.experience.url}</a>}</>}</dd></div>)}</dl><div className="onboarding-actions"><button type="button" className="onboarding-secondary" disabled={busy} onClick={() => void reveal(row)}>{de ? 'Name / Kontakt anzeigen' : 'Reveal name / contact'}</button><button type="button" className="onboarding-quiet onboarding-danger-text" disabled={busy} onClick={e => { lastDelete.current = e.currentTarget; setConfirm(row.id); }}>{t.delete}</button></div>{contacts[row.id] && <div className="interests-contact"><p>{contacts[row.id]!.name ?? '—'}</p><p>{contacts[row.id]!.value ? `${contacts[row.id]!.channel}: ${contacts[row.id]!.value}` : t.noContact}</p>{contacts[row.id]!.permissionAt && <p>{de ? 'Erlaubnis bestätigt' : 'Permission confirmed'}: {new Date(contacts[row.id]!.permissionAt!).toLocaleDateString(language)} · {contacts[row.id]!.permissionVersion}</p>}</div>}{confirm === row.id && <div className="onboarding-delete" role="group" aria-label={t.delete}><p>{t.deleteHint}</p><div className="onboarding-actions"><button ref={cancel} type="button" className="onboarding-secondary" disabled={busy} onClick={() => setConfirm(null)}>{t.cancel}</button><button type="button" className="onboarding-danger" disabled={busy} onClick={() => void remove(row)}>{t.deleteFinal}</button></div></div>}</article>)}<div className="onboarding-actions"><button type="button" className="onboarding-secondary" disabled={busy || !previous.length} onClick={() => { setCursor(previous.at(-1) ?? null); setPrevious(p => p.slice(0, -1)); }}>{de ? 'Vorherige Seite' : 'Previous page'}</button><button type="button" className="onboarding-secondary" disabled={busy || !page.nextCursor} onClick={() => { setPrevious(p => [...p, cursor]); setCursor(page.nextCursor); }}>{de ? 'Nächste Seite' : 'Next page'}</button></div></section>}
    {activities && <section><h2>{de ? 'Aktuelle Stimmen & Going' : 'Current votes & Going'}</h2><p>{de ? 'Aktuell sichtbare Ideen und Events. Diese Werte gelten unabhängig vom gewählten Umfragezeitraum. Die Aktionen lassen sich keiner Antwort zuordnen.' : 'Currently visible ideas and events. These values are independent of the selected survey period. Actions are not linked to a reply.'}</p><ul className="interests-activities">{activities.activities.map(a => <li key={`${a.kind}:${a.id}`}><Link to={`/${a.kind === 'idea' ? 'ideas' : 'events'}/${a.id}`}>{a.title}</Link><span>{a.count} {a.kind === 'idea' ? de ? 'Stimmen' : 'votes' : 'Going'}</span></li>)}</ul><div className="onboarding-actions"><button type="button" className="onboarding-secondary" disabled={busy || offset === 0} onClick={() => setOffset(v => Math.max(0, v - 25))}>{de ? 'Zurück' : 'Previous'}</button><button type="button" className="onboarding-secondary" disabled={busy || activities.nextOffset === null} onClick={() => setOffset(activities.nextOffset!)}>{de ? 'Weiter' : 'Next'}</button></div></section>}
    {funnel && <section><h2>{de ? 'Durchlauf des Fragebogens' : 'Questionnaire progress'}</h2><p>{de ? 'Versuche, keine Personen. Fehlende Ereignisse sind möglich. Gruppierung nach UTC-Startdatum; Abbruch nach 24 Stunden ohne bestätigte Sendung. Ein später Abschluss korrigiert das innerhalb von 7 Tagen. Rohdaten werden danach zu Tageswerten zusammengefasst.' : 'Attempts, not people. Events may be missing. Grouped by UTC start date; abandoned after 24 hours without a confirmed submission. A later finish corrects this within 7 days. Raw events then become daily totals.'}</p><ul className="interests-funnel">{['start', 'finish', 'abandoned'].map(type => <li key={type}><span>{type === 'start' ? de ? 'Gestartet' : 'Started' : type === 'finish' ? de ? 'Bestätigt gesendet' : 'Confirmed submission' : de ? 'Nach 24 Stunden verlassen' : 'Abandoned after 24 hours'}</span><strong>{funnel.events.find(e => e.type === type && e.step === 'all')?.count ?? 0}</strong></li>)}{Object.keys(labels[language]).filter(s => ['topics', 'motivation', 'experience', 'format', 'contact', 'review'].includes(s)).map(step => <li key={step}><span>{optionLabel(language, step)}</span><span>{funnel.events.find(e => e.type === 'show' && e.step === step)?.count ?? 0} {de ? 'gesehen' : 'shown'}{!['contact', 'review'].includes(step) && <> · {funnel.events.find(e => e.type === 'continue' && e.step === step)?.count ?? 0} {de ? 'weiter' : 'continued'} · {funnel.events.find(e => e.type === 'skip' && e.step === step)?.count ?? 0} {t.skipped.toLowerCase()}</>}</span></li>)}</ul></section>}
  </div>;
}
