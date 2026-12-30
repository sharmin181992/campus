import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Compass,
  GraduationCap,
  Heart,
  LockKeyhole,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

type PublicActivity = {
  id: string;
  kind: "study_partner" | "tutoring" | "marketplace" | "need";
  title: string;
  body: string;
  subject: string | null;
  created_at: string;
  university_name: string;
  university_short_name: string;
};

const activityLabels: Record<PublicActivity["kind"], string> = {
  study_partner: "Study partner",
  tutoring: "Peer tutoring",
  marketplace: "Marketplace",
  need: "Student request",
};

function timeAgo(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export default function PublicLanding({
  client,
  onJoin,
  onLogin,
  authError,
}: {
  client: SupabaseClient<Database>;
  onJoin: () => void;
  onLogin: () => void;
  authError: string;
}) {
  const [activities, setActivities] = useState<PublicActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError("");
      try {
        // This view exposes only posts whose authors explicitly opted into public visibility.
        const { data, error } = await client
          .from("public_campus_activity")
          .select("id,kind,title,body,subject,created_at,university_name,university_short_name")
          .order("created_at", { ascending: false })
          .limit(24);
        if (error) throw new Error(error.message);
        if (active) setActivities(data ?? []);
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : "Public activity is temporarily unavailable.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [client]);

  return (
    <main className="public-home">
      {authError && (
        <div className="public-auth-notice" role="alert">
          <span>{authError}</span>
          <button onClick={onJoin}>Request a new email</button>
        </div>
      )}

      <header className="public-header">
        <a className="public-brand" href="/" aria-label="GaGa Campus home">
          <img src="/icon.svg" alt="" />
          <span>GaGa <b>Campus</b></span>
        </a>
        <nav className="public-nav" aria-label="Main navigation">
          <a href="#features">Explore</a>
          <a href="#campus-connect">Campus Connect</a>
          <a href="#activities">Campus life</a>
          <a href="#how-it-works">How it works</a>
        </nav>
        <div className="public-header-actions">
          <button className="public-login-link" onClick={onLogin}>Log in</button>
          <button className="public-join-button" onClick={onJoin}>Create free account <ArrowUpRight size={15} /></button>
        </div>
      </header>

      <section className="public-hero">
        <div className="public-hero-copy">
          <p className="public-eyebrow"><span /> A BETTER WAY TO EXPERIENCE UNIVERSITY</p>
          <h1>Your campus life,<br /><em>more connected.</em></h1>
          <p className="public-hero-lead">Meet the people around you. Find your study circle. Share opportunities and make everyday university life easier—all in one student community.</p>
          <div className="public-hero-actions">
            <button className="public-primary-cta" onClick={onJoin}>Join GaGa Campus <ArrowRight size={17} /></button>
            <a className="public-secondary-cta" href="#features">Explore the platform <Compass size={16} /></a>
          </div>
          <div className="public-hero-proof">
            <span><ShieldCheck size={16} /> Student-first privacy</span>
            <i />
            <span><GraduationCap size={16} /> Built for campus life</span>
          </div>
        </div>

        <div className="public-hero-visual" aria-label="Preview of the GaGa Campus student community">
          <div className="public-visual-glow" />
          <div className="public-visual-orbit public-visual-orbit-a" />
          <div className="public-visual-orbit public-visual-orbit-b" />
          <div className="public-preview-window">
            <div className="public-preview-topbar">
              <div className="public-preview-brand"><img src="/icon.svg" alt="" /><span>GaGa Campus</span></div>
              <span className="public-preview-status"><i /> Campus space</span>
            </div>
            <div className="public-preview-welcome">
              <div><small>YOUR UNIVERSITY, ONE SPACE</small><strong>Find your people.</strong><p>Discover what’s happening around campus.</p></div>
              <span><Sparkles size={22} /></span>
            </div>
            <div className="public-preview-search"><Search size={15} /><span>Search people, groups and opportunities</span></div>
            <div className="public-preview-tiles">
              <article className="public-preview-tile tile-connect"><span><Heart size={17} /></span><b>Campus Connect</b><small>Meet by mutual choice</small></article>
              <article className="public-preview-tile tile-study"><span><BookOpen size={17} /></span><b>Study circles</b><small>Learn together</small></article>
              <article className="public-preview-tile tile-opportunity"><span><BriefcaseBusiness size={17} /></span><b>Opportunities</b><small>Find your next step</small></article>
            </div>
            <div className="public-preview-bottom"><span><LockKeyhole size={13} /> Private campus spaces</span><span>Designed for students</span></div>
          </div>
          <div className="public-float-card public-float-top"><span><Users size={17} /></span><div><b>Find your circle</b><small>Connect around shared interests</small></div></div>
          <div className="public-float-card public-float-bottom"><span><BadgeCheck size={17} /></span><div><b>Trust comes first</b><small>Student verification and control</small></div></div>
          <span className="public-visual-spark public-visual-spark-a">✳</span>
          <span className="public-visual-spark public-visual-spark-b">✦</span>
        </div>
      </section>

      <section className="public-value-strip" aria-label="GaGa Campus principles">
        <div><ShieldCheck size={18} /><span><b>Privacy by design</b><small>Your information stays under your control</small></span></div>
        <div><Users size={18} /><span><b>Real campus community</b><small>Built around university life</small></span></div>
        <div><Sparkles size={18} /><span><b>Useful connections</b><small>People, learning and opportunities</small></span></div>
      </section>

      <section className="public-feature-section" id="features">
        <div className="public-section-heading">
          <div><p className="public-eyebrow">MORE THAN A SOCIAL PLATFORM</p><h2>Everything campus life<br /><em>brings together.</em></h2><p>One place to discover people, learn with others and make the most of your university years.</p></div>
          <span className="public-section-side-note">MADE FOR STUDENTS<br />IN BANGLADESH AND BEYOND</span>
        </div>
        <div className="public-feature-grid public-feature-grid-six">
          <article><span><Heart size={20} /></span><h3>Campus Connect</h3><p>Discover verified students and build meaningful connections through mutual choice.</p><a href="#campus-connect">Explore the experience <ArrowUpRight size={14} /></a></article>
          <article><span><BookOpen size={20} /></span><h3>Study groups & peer learning</h3><p>Find study partners, organize group learning, exchange resources and ask for help.</p></article>
          <article><span><CalendarDays size={20} /></span><h3>Events & campus updates</h3><p>Keep up with university activities, announcements, events and student initiatives.</p></article>
          <article><span><BriefcaseBusiness size={20} /></span><h3>Marketplace & services</h3><p>Discover useful student listings, books, devices, accommodation and campus services.</p></article>
          <article><span><GraduationCap size={20} /></span><h3>Career opportunities</h3><p>Explore internships, scholarships, competitions and opportunities to grow.</p></article>
          <article><span><MessageCircle size={20} /></span><h3>Community conversations</h3><p>Share ideas, find support and communicate in spaces built around your campus.</p></article>
        </div>
      </section>

      <section className="public-connect-section" id="campus-connect">
        <div className="public-connect-copy">
          <p className="public-eyebrow">A MORE THOUGHTFUL WAY TO CONNECT</p>
          <h2>Campus Connect.<br /><em>Only when it’s mutual.</em></h2>
          <p>Meet students from your own university in a private, opt-in experience. Interest stays private unless both people choose to connect. Discovery is currently paused while independent adult-eligibility verification and final safety checks are completed.</p>
          <div className="public-connect-status"><span><LockKeyhole size={15} /></span><div><b>Preparing for a safer launch</b><small>Account creation and other campus features remain available.</small></div></div>
          <button className="public-primary-cta" onClick={onJoin}>Create your account <ArrowRight size={16} /></button>
        </div>
        <div className="public-connect-steps">
          <article><span>01</span><div><strong>Choose to participate</strong><p>Opt in only when you are ready and eligible.</p></div></article>
          <article><span>02</span><div><strong>Keep interest private</strong><p>Your like is not publicly displayed or disclosed on its own.</p></div></article>
          <article><span>03</span><div><strong>Connect by mutual choice</strong><p>A private match appears only when both students choose each other.</p></div></article>
          <article><span>04</span><div><strong>Stay in control</strong><p>Match-only messaging, with block, report and unmatch controls.</p></div></article>
        </div>
      </section>

      <section className="public-activity-section" id="activities">
        <div className="public-section-heading">
          <div><p className="public-eyebrow">A WINDOW INTO CAMPUS LIFE</p><h2>See what students are sharing.</h2><p>Only posts explicitly shared for public viewing appear here. Private campus conversations stay private.</p></div>
          <div className="public-live-label"><span /> Public activity</div>
        </div>
        {loading ? (
          <div className="public-feed-state" role="status">Loading public campus activity…</div>
        ) : loadError ? (
          <div className="public-feed-state" role="status">Public activity is temporarily unavailable. You can still explore GaGa Campus and create an account.</div>
        ) : activities.length === 0 ? (
          <div className="public-empty-state">
            <div className="public-empty-icon"><MessageCircle size={22} /></div>
            <h3>Your campus story starts here.</h3>
            <p>Public student posts will appear in this space when students choose to share them. Private posts and personal details are never shown in this preview.</p>
            <button onClick={onJoin}>Be part of the community <ArrowRight size={15} /></button>
          </div>
        ) : (
          <div className="public-activity-grid">
            {activities.map((activity) => (
              <article className="public-activity-card" key={activity.id}>
                <div className="public-activity-meta">
                  <span className={`public-kind public-kind-${activity.kind}`}>{activityLabels[activity.kind]}</span>
                  <time dateTime={activity.created_at}>{timeAgo(activity.created_at)}</time>
                </div>
                <h3>{activity.title}</h3>
                <p>{activity.body.length > 210 ? `${activity.body.slice(0, 207)}…` : activity.body}</p>
                <div className="public-activity-footer">
                  <span><GraduationCap size={14} /> {activity.university_short_name || activity.university_name}</span>
                  {activity.subject && <span>{activity.subject}</span>}
                </div>
                <button className="public-card-action" onClick={onJoin}>Join the conversation <ArrowRight size={14} /></button>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="public-how-section" id="how-it-works">
        <div className="public-how-intro"><p className="public-eyebrow">YOUR JOURNEY STARTS SIMPLY</p><h2>From first hello<br /><em>to your campus circle.</em></h2><p>Create an account when you’re ready. We’ll guide you through the steps to join your university community.</p><button className="public-secondary-cta" onClick={onJoin}>Get started <ArrowRight size={15} /></button></div>
        <ol>
          <li><span>01</span><div><strong>Create your account</strong><p>Use your email to get a secure confirmation link from Supabase Auth.</p></div></li>
          <li><span>02</span><div><strong>Confirm your email</strong><p>Open the verification email and return to GaGa Campus securely.</p></div></li>
          <li><span>03</span><div><strong>Set up your student profile</strong><p>Add your university details and submit student verification.</p></div></li>
          <li><span>04</span><div><strong>Explore your campus</strong><p>Access protected student spaces after your verification is approved.</p></div></li>
        </ol>
      </section>

      <section className="public-bottom-cta">
        <div><p className="public-eyebrow">YOUR NEXT CHAPTER STARTS HERE</p><h2>Make university life<br />more connected.</h2><p>Meet people. Learn together. Find opportunities. Grow with your campus.</p></div>
        <button onClick={onJoin}>Create your free account <ArrowRight size={16} /></button>
      </section>
      <footer className="public-footer"><a className="public-brand" href="/"><img src="/icon.svg" alt="" /><span>GaGa <b>Campus</b></span></a><span>Built around the people and possibilities of university life.</span><span>Learn · Connect · Grow</span></footer>
    </main>
  );
}
