import { useLayoutEffect, useRef } from 'react';
import { posterTemplates, type PosterTemplate } from '../../../api/src/shared/posters';
import { Icon } from '../shared/icon';
import '@fontsource/barlow-condensed/latin-800.css';

export function PosterChoices({ language, selected, onSelect }: {
  language: 'de' | 'en';
  selected: string;
  onSelect: (poster: PosterTemplate) => void;
}) {
  return <div className="poster-choices">
    {posterTemplates.map(poster =>
      <button type="button" key={poster.id} aria-label={poster[language]}
        aria-pressed={poster.src === selected} onClick={() => onSelect(poster)}>
        <CoverArtwork cover={poster} title={poster[language]} loading="lazy" />
        {poster.src === selected && <Icon name="check" size={20} />}
      </button>
    )}
  </div>;
}

type Props = {
  cover: { src: string; id?: PosterTemplate['id'] };
  title: string;
  className?: string;
  onLoad?: (image: HTMLImageElement) => void;
  loading?: 'lazy' | 'eager';
};

// Each illustration leaves room for a title at the top. Measure the actual typeface
// so that two short words and a 120-character project name can share one template.
function fitTitle(box: HTMLElement, text: HTMLElement) {
  if (!box.clientWidth) return;
  let low = Math.floor(box.clientWidth * .04);
  let high = box.clientHeight;
  text.style.overflowWrap = 'normal';
  while (low < high) {
    const size = Math.ceil((low + high) / 2);
    text.style.fontSize = size + 'px';
    if (text.scrollWidth > box.clientWidth || text.scrollHeight > box.clientHeight) high = size - 1;
    else low = size;
  }
  text.style.fontSize = low + 'px';
  if (text.scrollWidth > box.clientWidth) text.style.overflowWrap = 'anywhere';
}

export function CoverArtwork({ cover, title, className, loading, onLoad }: Props) {
  const box = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const area = box.current;
    const label = text.current;
    if (!area || !label) return;
    const fit = () => fitTitle(area, label);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(area);
    document.fonts.addEventListener('loadingdone', fit);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', fit);
    };
  }, [title, cover.id]);

  const image = <img className={className} src={cover.src} width="414" height="414" alt="" loading={loading}
    decoding="async" onLoad={onLoad && (event => onLoad(event.currentTarget))} />;
  if (!cover.id) return image;
  return <span className="cover-art" data-motif={cover.id} aria-hidden="true">
    {image}
    <span ref={box} className="cover-art-title" dir="auto"><b ref={text}>{title}</b></span>
  </span>;
}
