import { descriptionMinimum, titleMinimum } from '../../../api/src/shared/idea-content';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '../shared/icon';
import { suggestPoster, type PosterTemplate } from '../../../api/src/shared/posters';
import { CoverArtwork, PosterChoices } from './CoverArtwork';
import type { Idea } from './data';

type Language = 'de' | 'en';

export function VoteButton({ idea, language }: { idea: Idea; language: Language }) {
  const [voted, setVoted] = useState(idea.voted);
  const [count, setCount] = useState(idea.voteCount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const de = language === 'de';
  async function vote() {
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/ideas/${idea.id}/vote`, { method: voted ? 'DELETE' : 'POST', signal: AbortSignal.timeout(10000) });
      if (response.status === 429) {
        setError(de ? 'Zu viele Abstimmungen. Bitte versuche es später erneut.' : 'Vote limit reached. Please try again later.');
        return;
      }
      if (!response.ok) throw new Error('Vote failed');
      const result = await response.json() as { voted: boolean; voteCount: number };
      if (!voted && !result.voted) setError(de ? 'Für diesen Browser und dieses Netzwerk wurde bereits abgestimmt.' : 'A vote from this browser and network has already been counted.');
      setVoted(result.voted); setCount(result.voteCount);
    } catch { setError(de ? 'Stimme konnte nicht gespeichert werden. Bitte erneut versuchen.' : 'Could not save your vote. Please try again.'); } finally { setBusy(false); }
  }
  return <div className="idea-vote-wrap"><button className="idea-vote" type="button" aria-pressed={voted} disabled={busy} onClick={() => void vote()}><Icon name="spark" size={17} />{voted ? language === 'de' ? 'Stimme entfernen' : 'Remove vote' : language === 'de' ? 'Stimme geben' : 'Vote'} <span>{count}</span></button>{error && <small role="alert">{error}</small>}</div>;
}

function PosterPicker({ language, title, cover, automatic, onSelect, busy }: {
  language: Language;
  title: string;
  cover: PosterTemplate;
  automatic: boolean;
  onSelect: (poster: PosterTemplate | null) => void;
  busy: boolean;
}) {
  const de = language === 'de';
  const dialog = useRef<HTMLDialogElement>(null);
  function choose(poster: PosterTemplate | null) {
    onSelect(poster);
    dialog.current?.close();
  }

  return <aside className="idea-form-preview" aria-label={de ? 'Vorschau deiner Idee' : 'Idea preview'}>
    <button type="button" className="edit-poster" aria-haspopup="dialog" disabled={busy}
      onClick={() => dialog.current?.showModal()}>
      <CoverArtwork cover={cover} title={title.trim() || (de ? 'Deine Idee' : 'Your idea')} />
      <span className="edit-poster-label">
        <Icon name="pencil" size={16} />{de ? 'Cover ändern' : 'Change cover'}
      </span>
    </button>
    <dialog ref={dialog} className="poster-preview cover-dialog" aria-labelledby="cover-choice-title"
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="cover-dialog-body">
        <div className="preview-controls">
          <h2 id="cover-choice-title">{de ? 'Cover auswählen' : 'Choose a cover'}</h2>
          <button type="button" aria-label={de ? 'Schließen' : 'Close'} onClick={() => dialog.current?.close()}>
            <Icon name="close" />
          </button>
        </div>
        <PosterChoices language={language} selected={cover.src} onSelect={choose} />
        <button type="button" className="suggest-poster" aria-pressed={automatic} onClick={() => choose(null)}>
          <Icon name="spark" size={17} />{de ? 'Passend zum Titel wählen' : 'Match cover to title'}
          {automatic && <Icon name="check" size={17} />}
        </button>
      </div>
    </dialog>
  </aside>;
}

export function NewIdea({ language }: { language: Language }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const topic = useLocation().state?.topic;
  const [title, setTitle] = useState<string>(() => typeof topic === 'string' ? topic.slice(0, 120) : '');
  const [description, setDescription] = useState('');
  const [selection, setSelection] = useState<PosterTemplate | null>(null);
  const cover = selection ?? suggestPoster(title);
  const de = language === 'de';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response = await fetch('/api/ideas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: title.trim(), description: description.trim(), coverUrl: cover.src }), signal: AbortSignal.timeout(15000) });
      if (!response.ok) { setError(response.status === 429 ? de ? 'Zu viele Ideen in kurzer Zeit. Bitte später erneut versuchen.' : 'Too many ideas in a short time. Please try again later.' : de ? 'Idee konnte nicht gespeichert werden. Bitte prüfe deine Eingaben.' : 'Could not save the idea. Please check your entries.'); return; }
      const result = await response.json() as { idea: { id: number } };
      navigate(`/ideas/${result.idea.id}`);
    } catch { setError(de ? 'Keine Verbindung. Bitte erneut versuchen.' : 'Connection failed. Please try again.'); }
    finally { setBusy(false); }
  }
  return <div className="story-page public-idea-stage" data-tone="poster">
    <div className="story-ambient" style={{ backgroundImage: 'url(' + cover.src + ')' }} aria-hidden="true" />
    <div className="public-idea-page">
      <Link className="story-back" to="/ideas"><Icon name="arrow-left" size={17} />{de ? 'Alle Ideen' : 'All ideas'}</Link>
      <div className="public-idea-layout">
        <header className="public-idea-heading">
          <h1>{de ? 'Idee teilen' : 'Share an idea'}</h1>
          <p>{de ? 'Schlag ein Projekt oder einen Workshop vor. Die anderen an der GSO können dafür abstimmen.'
            : 'Suggest a project or workshop. Other students at GSO can vote for it.'}</p>
        </header>
        <PosterPicker language={language} title={title} cover={cover} automatic={!selection} onSelect={setSelection} busy={busy} />
        <form className="public-idea-panel" onSubmit={submit} aria-busy={busy}>
          <div className="idea-field">
            <label htmlFor="idea-title">{de ? 'Deine Idee in einem Satz' : 'Your idea in one line'}</label>
            <span className="idea-field-hint">Min. {titleMinimum} · {title.length}/120</span>
            <input id="idea-title" name="title" minLength={titleMinimum} maxLength={120} value={title} onChange={event => setTitle(event.target.value)}
              placeholder={de ? 'z. B. Einen Roboter bauen' : 'e.g. Build a robot'} required disabled={busy} />
          </div>
          <div className="idea-field">
            <label htmlFor="idea-description">{de ? 'Erzähl uns mehr' : 'Tell us more'}</label>
            <span className="idea-field-hint">Min. {descriptionMinimum} · {description.length}/5000</span>
            <textarea id="idea-description" name="description" minLength={descriptionMinimum} maxLength={5000} rows={5} value={description}
              onChange={event => setDescription(event.target.value)} required disabled={busy}
              placeholder={de ? 'Was möchtest du ausprobieren? Was könnten wir zusammen bauen?'
                : 'What would you like to try? What could we build together?'} />
          </div>
          <p className="idea-publish-note"><Icon name="people" size={18} />
            {de ? 'Deine Idee wird öffentlich. Bitte gib keine fremden Kontaktdaten oder Namen an.'
              : 'Your idea will be public. Please leave out other people’s names and contact details.'}
          </p>
          <Link className="legal-inline-link" to="/datenschutz" target="_blank" rel="noopener">
            {de ? 'Datenschutz' : 'Privacy'}
          </Link>
          {error && <p className="admin-error" role="alert">{error}</p>}
          <button className="solid-action" disabled={busy || title.trim().length < titleMinimum || description.trim().length < descriptionMinimum}>
            {busy ? de ? 'Wird veröffentlicht …' : 'Publishing …' : de ? 'Idee veröffentlichen' : 'Publish idea'}
            <Icon name="arrow-right" size={18} />
          </button>
        </form>
      </div>
    </div>
  </div>;
}
