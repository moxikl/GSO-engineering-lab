import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../shared/icon';

// Positions correspond to the 3 × 3 artwork sheet. These are prompts, not scheduled events.
const topics = [
  { title: 'Build Night', de: 'Bring ein unfertiges Projekt mit. Was würdest du mit ein paar Leuten an einem Abend zum Laufen bringen?', en: 'Bring an unfinished project. What could you get working with a few friends in one evening?' },
  { title: 'Robotics', de: 'Ein Roboter, der einer Linie folgt oder einen Stift hält? Schlag vor, was wir bauen und programmieren könnten.', en: 'A robot that follows a line or holds a pen? Suggest something we could build and program together.' },
  { title: 'Game Dev', de: 'Ein Level, eine Spielmechanik, ein Nachmittag. Was würdest du gern mit den anderen ausprobieren?', en: 'One level, one game mechanic, one afternoon. What would you like to try with the others?' },
  { title: 'Design Jam', de: 'Welche App würdest du gern neu gestalten? Bring eine Skizze mit und teste den ersten Entwurf mit anderen.', en: 'Which app would you redesign? Bring a sketch and test your first prototype with others.' },
  { title: 'Hello, World!', de: 'Der erste Code ist leichter zu zweit. Was würdest du gern in einem Workshop für Einsteiger programmieren?', en: 'It’s easier to write your first program together. What would you like to make in a beginner workshop?' },
  { title: 'Open Source', de: 'Eine fehlende Anleitung oder ein kleiner Bug? Schlag ein Projekt für unseren ersten gemeinsamen Pull Request vor.', en: 'Missing instructions or a small bug? Pick a project for our first pull request together.' },
  { title: 'Demo Day', de: 'Fünf Minuten für deinen Prototyp. Was würdest du zeigen und wozu hättest du gern Feedback?', en: 'Five minutes to show a prototype. What would you demo and where would you like feedback?' },
  { title: 'AI Lab', de: 'Lässt sich ein Sprachmodell auf dem eigenen Laptop betreiben? Schlag ein Experiment vor, das wir zusammen testen können.', en: 'Can you run a language model on your laptop? Suggest an experiment for us to try together.' },
  { title: 'Hackathon', de: 'Was würde den Alltag an der GSO leichter machen? Schlag eine Aufgabe vor, die wir in kleinen Teams lösen könnten.', en: 'What would make everyday life at GSO easier? Suggest a problem we could tackle in small teams.' },
];

function Poster({ index }: { index: number }) {
  const x = (index % 3) * 50;
  const y = Math.floor(index / 3) * 50;
  return <span aria-hidden="true" className="poster-art" style={{ backgroundPosition: x + '% ' + y + '%' }} />;
}

export function LabPosters({ language }: { language: 'de' | 'en' }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const selected = topics[index]!;
  const de = language === 'de';
  function move(step: number) {
    setIndex(current => (current + step + topics.length) % topics.length);
  }

  return <>
    <div className="poster-wall" role="group" aria-label={de ? 'Ideen für das Lab' : 'Ideas for the Lab'}>
      {topics.map((topic, i) =>
        <button key={topic.title} type="button" className="poster-tile" aria-haspopup="dialog"
          aria-label={(de ? 'Idee ansehen: ' : 'Explore idea: ') + topic.title}
          onClick={() => { setIndex(i); dialog.current?.showModal(); }}>
          <Poster index={i} />
        </button>
      )}
    </div>
    <dialog className="poster-preview" ref={dialog} aria-labelledby="poster-title" aria-describedby="poster-prompt"
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft') move(-1);
        if (event.key === 'ArrowRight') move(1);
      }}>
      <div className="preview-inner">
        <div className="preview-controls">
          <button type="button" aria-label={de ? 'Vorherige Idee' : 'Previous idea'} onClick={() => move(-1)}><Icon name="chevron-left" /></button>
          <button type="button" aria-label={de ? 'Nächste Idee' : 'Next idea'} onClick={() => move(1)}><Icon name="chevron-right" /></button>
          <button type="button" aria-label={de ? 'Schließen' : 'Close'} onClick={() => dialog.current?.close()}><Icon name="close" /></button>
        </div>
        <Poster index={index} />
        <div aria-live="polite">
          <h2 id="poster-title">{selected.title}</h2>
          <p id="poster-prompt">{selected[language]}</p>
        </div>
        <Link className="solid-action" to="/ideas/new" state={{ topic: selected.title }}>
          {de ? 'Idee ausarbeiten' : 'Draft an idea'} <Icon name="arrow-right" />
        </Link>
      </div>
    </dialog>
  </>;
}
