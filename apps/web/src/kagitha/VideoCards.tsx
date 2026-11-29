import "./kagitha.css";
import { CHANNEL, VIDEOS, thumbnail, watchLink } from "./links";

/** The lab's videos as cards. Each opens on YouTube in a new tab, so the learner's place in the lab is kept. */
export function VideoCards({ title, hint }: { title: string; hint: string }) {
  return (
    <section className="k-videos" aria-labelledby="k-videos-title">
      <div className="k-videos-head">
        <h2 id="k-videos-title" className="k-videos-title">
          {title}
        </h2>
        <p className="k-videos-hint">{hint}</p>
      </div>
      <ul className="k-videos-list">
        {VIDEOS.map((video) => (
          <li key={video.id}>
            <a className="k-video" href={watchLink(video)} target="_blank" rel="noopener">
              <span className="k-video-thumb">
                <img src={thumbnail(video)} alt="" width={320} height={180} loading="lazy" referrerPolicy="no-referrer" onError={(event) => (event.currentTarget.hidden = true)} />
                <svg className="k-video-play" width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">
                  <circle cx="24" cy="24" r="24" fill="#1B1D3A" />
                  <path d="M19 15l15 9-15 9V15Z" fill="#fff" />
                </svg>
              </span>
              <span className="k-video-text">
                <strong>{video.title}</strong>
                <span>{video.about}</span>
                <em>
                  Watch on YouTube<span className="sr-only"> (opens in a new tab)</span>
                </em>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <a className="k-link k-videos-more" href={CHANNEL} target="_blank" rel="noopener">
        All videos on the kagitha YouTube channel
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </section>
  );
}
