"use client";
import { useState, useRef, useSyncExternalStore } from "react";
import {
  Play,
  Pause,
  ClosedCaptioning,
  ArrowRight,
  ArrowLeft,
  CheckCircle,
} from "@phosphor-icons/react";
import Link from "next/link";
import { courses } from "./content";

const tips = [
  "Start inside motion: enter the terrace rather than standing stiffly at the door.",
  "Name one concrete buyer observation immediately (morning light angle or street noise).",
  "End with one honest trade-off to build long-term viewer credibility.",
];
const labels = ["Transcript", "Shot Checklist", "Resource Links"];
function subscribeToCompletion(update: () => void) {
  window.addEventListener("sample-progress", update);
  return () => window.removeEventListener("sample-progress", update);
}
export function Lesson({ player = false }: { player?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const [playing, setPlaying] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [time, setTime] = useState(0);
  const [tab, setTab] = useState(0);
  const done = useSyncExternalStore(
    subscribeToCompletion,
    () => sessionStorage.getItem("sample-complete") === "1",
    () => false,
  );
  const [chapter, setChapter] = useState(0);
  const [error, setError] = useState("");
  const seek = (second: number) => {
    if (video.current) video.current.currentTime = second;
  };
  const play = async () => {
    if (!video.current) return;
    if (playing) {
      video.current.pause();
      return;
    }
    try {
      await video.current.play();
      setError("");
    } catch {
      setError("Playback unavailable. Try again or read the transcript.");
    }
  };
  const toggleCaption = () => {
    const track = video.current?.textTracks[0];
    if (track) track.mode = captions ? "disabled" : "showing";
    setCaptions(!captions);
  };
  return (
    <>
      <section className="theatre">
        <div className="wrap">
          <span className="tag">
            {player
              ? "Learner Workspace / Sample Course / Lesson 1"
              : "Free Sample Lesson • Staging Preview"}
          </span>
          <h1>
            {player
              ? "Sample Lesson 1: Framing Natural Light & Scale"
              : "Sample Lesson: The 10-Second Balcony Hook"}
          </h1>
          {player && (
            <button
              className="pill white"
              onClick={() => drawer.current?.showModal()}
            >
              Chapter List
            </button>
          )}
          <dialog ref={drawer} aria-label="Chapter list">
            <button
              className="pill blue"
              onClick={() => drawer.current?.close()}
            >
              Close
            </button>
            {courses[0].modules.map((title, i) => (
              <button
                className="module"
                key={title}
                aria-current={i === chapter ? "step" : undefined}
                onClick={() => {
                  setChapter(i);
                  drawer.current?.close();
                }}
              >
                {title}
              </button>
            ))}
          </dialog>
          {chapter === 0 ? (
            <>
              <div className="player">
                <video
                  ref={video}
                  playsInline
                  muted
                  preload="metadata"
                  poster="/transit/walkthrough.webp"
                  src="/transit/balcony.mp4"
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
                  onError={() => setError("Video could not be loaded.")}
                >
                  <track
                    src="/transit/balcony.vtt"
                    kind="captions"
                    label="English"
                    srcLang="en"
                    default
                  />
                </video>
                {!playing && (
                  <button className="pill volt play" onClick={play}>
                    <Play weight="fill" />
                    Play Sample Clip
                  </button>
                )}
              </div>
              <div className="controls">
                <button aria-label={playing ? "Pause" : "Play"} onClick={play}>
                  {playing ? <Pause /> : <Play />}
                </button>
                <span>
                  0:{String(Math.floor(time)).padStart(2, "0")} / 0:10
                </span>
                <input
                  type="range"
                  aria-label="Seek"
                  min={0}
                  max={10}
                  step=".1"
                  value={time}
                  onChange={(e) => seek(Number(e.target.value))}
                />
                <button aria-pressed={captions} onClick={toggleCaption}>
                  <ClosedCaptioning />
                  {captions ? "Captions On" : "Captions Off"}
                </button>
              </div>
              {error && <p role="alert">{error}</p>}
            </>
          ) : (
            <div className="blocked">
              <h2>{courses[0].modules[chapter]}</h2>
              <p>
                Server Access Check Required — Your account must hold an
                approved staging grant to stream full modules.
              </p>
              <button className="pill volt" onClick={() => setChapter(0)}>
                Return to sample
              </button>
            </div>
          )}
        </div>
      </section>
      <section className="wrap section prose">
        <h2>What to Watch For</h2>
        <ul>
          {tips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        {player && (
          <>
            <div className="flow">
              {labels.map((label, i) => (
                <button
                  key={label}
                  className="pill outline"
                  aria-pressed={i === tab}
                  onClick={() => setTab(i)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="notes">
              {tab === 0
                ? tips.map((t, i) => (
                    <button key={t} onClick={() => seek([0, 3, 6][i])}>
                      0:0{[0, 3, 6][i]} · {t}
                    </button>
                  ))
                : tab === 1
                  ? "Check window glare • Test mic wind guard • Capture 5-second street establishing clip."
                  : "No downloadable resources in this sample."}
            </div>
            <div className="actions">
              <button
                onClick={() => setChapter(chapter - 1)}
                disabled={!chapter}
                className="pill outline"
              >
                <ArrowLeft />
                Previous
              </button>
              <button
                disabled={chapter !== 0}
                className="pill blue"
                aria-pressed={done}
                onClick={() => {
                  sessionStorage.setItem("sample-complete", done ? "0" : "1");
                  window.dispatchEvent(new Event("sample-progress"));
                }}
              >
                {done ? (
                  <>
                    <CheckCircle />
                    Sample Complete
                  </>
                ) : (
                  "Mark Sample Complete"
                )}
              </button>
              <button
                disabled={chapter >= 3}
                className="pill outline"
                onClick={() => setChapter(chapter + 1)}
              >
                Next Lesson
                <ArrowRight />
              </button>
            </div>
          </>
        )}
        <p className="note">Approval Pending for Full Access</p>
        <div className="actions">
          <Link className="pill blue" href="/courses/property-reels">
            Inspect Course Detail
          </Link>
          <Link className="pill outline" href="/login">
            Sign In With Invite
          </Link>
        </div>
      </section>
    </>
  );
}
