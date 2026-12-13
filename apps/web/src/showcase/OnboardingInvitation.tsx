import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../shared/icon';
import { INVITATION_KEY, readStorage, writeStorage } from '../shared/safe-storage';

export function OnboardingInvitation({ language }: { language: 'de' | 'en' }) {
  const [hidden, setHidden] = useState(() => Boolean(readStorage('local', INVITATION_KEY)));
  if (hidden) return null;
  function dismiss() { writeStorage('local', INVITATION_KEY, 'dismissed'); setHidden(true); }
  const de = language === 'de';
  return <section className="onboarding-invitation" aria-labelledby="invite-title">
    <img src="/club-session.webp" alt="" width="1170" height="780" loading="lazy" decoding="async" />
    <div>
      <h2 id="invite-title">{de ? 'Was willst du bauen?' : 'What do you want to build?'}</h2>
      <p>{de
        ? 'Eine App für die GSO? Einen eigenen Gameserver? Sag uns, worauf du Lust hast. Deine Antworten helfen uns, die nächsten Workshops zu planen.'
        : 'An app for GSO? Your own game server? Tell us what you’re into. Your answers help us plan the next workshops.'}</p>
      <p>{de ? 'Vier Fragen, etwa zwei Minuten. Kontaktdaten sind freiwillig.' : 'Four questions, about two minutes. Contact details are optional.'}</p>
      <div className="onboarding-actions">
        <Link className="onboarding-primary" to="/onboarding" state={{ returnTo: '/' }}>
          {de ? 'Zur Umfrage' : 'Take the survey'} <Icon name="arrow-right" />
        </Link>
        <button type="button" className="onboarding-quiet" onClick={dismiss}>{de ? 'Erst die Website ansehen' : 'Browse the website first'}</button>
      </div>
    </div>
  </section>;
}
