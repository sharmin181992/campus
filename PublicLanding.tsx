import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  GraduationCap,
  MessageCircle,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { supabase } from "./supabase";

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
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function PublicLanding({
  client,
  onJoin,
}: {
  client: NonNullable<typeof supabase>;
  onJoin: () => void;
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
        // It intentionally omits student IDs, profile IDs, contact details and precise locations.
        const publicClient = client as unknown as {
          from: (table: string) => {
            select: (columns: string) => {
              order: (column: string, options: { ascending: boolean }) => {
                limit: (count: number) => Promise<{ data: PublicActivity[] | null; error: { message: string } | null }>;
              };
            };
          };
        };
        const { data, error } = await publicClient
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
      <header className="public-header">
        <a className="public-brand" href="/" aria-label="Amar Campus home">
          <img src="/icon.svg" alt="" />
          <span>Amar Campus</span>
        </a>
        <nav className="public-nav" aria-label="Main navigation">
          <a href="#activities">Campus activity</a>
          <a href="#features">What you can do</a>
          <a href="#how-it-works">How it works</a>
        </nav>
        <div className="public-header-actions">
          <button className="public-login-link" onClick={onJoin}>Log in</button>
          <button className="public-join-button" onClick={onJoin}>Join Amar Campus <ArrowRight size={15} /></button>
        </div>
      </header>

      <section className="public-hero">
        <div className="public-hero-copy">
          <p className="public-eyebrow"><span /> BANGLADESH'S PRIVATE-UNIVERSITY COMMUNITY</p>
          <h1>Your campus life,<br /><em>all in one place.</em></h1>
          <p className="public-hero-lead">Discover what students are learning, sharing, building and looking for across Bangladesh. Explore first. Join when you are ready.</p>
          <div className="public-hero-actions">
            <a className="public-primary-cta" href="#activities">Explore campus activity <ArrowRight size={17} /></a>
            <button className="public-secondary-cta" onClick={onJoin}>Create your account</button>
          </div>
          <div className="public-trust-note"><ShieldCheck size={16} /> Browsing is open. Student-only actions stay protected.</div>
        </div>
        <div className="public-hero-art" aria-label="Campus community illustration">
          <div className="public-art-orbit public-art-orbit-one" />
          <div className="public-art-orbit public-art-orbit-two" />
          <div className="public-art-center"><GraduationCap size={54} strokeWidth={1.35} /></div>
          <div className="public-art-card public-art-card-top"><BookOpen size={17} /><span><strong>Study together</strong><small>Find your study circle</small></span></div>
          <div className="public-art-card public-art-card-bottom"><Users size={17} /><span><strong>Campus community</strong><small>Ideas, people, opportunities</small></span></div>
          <span className="public-art-spark public-art-spark-one">✳</span>
          <span className="public-art-spark public-art-spark-two">✦</span>
        </div>
      </section>

      <section className="public-activity-section" id="activities">
        <div className="public-section-heading">
          <div>
            <p className="public-eyebrow">OPEN CAMPUS WINDOW</p>
            <h2>See what's happening</h2>
            <p>Recent posts shared publicly by students. Private campus posts remain private.</p>
          </div>
          <div className="public-live-label"><span /> Live public activity</div>
        </div>
        {loading ? (
          <div className="public-feed-state" role="status">Loading public campus activity…</div>
        ) : loadError ? (
          <div className="public-feed-state" role="status">Public activity is being prepared. You can still explore the platform and join when ready.</div>
        ) : activities.length === 0 ? (
          <div className="public-empty-state">
            <div className="public-empty-icon"><MessageCircle size={22} /></div>
            <h3>The public campus feed is getting started</h3>
            <p>When students choose to share a post publicly, it will appear here. Private posts and student details are never shown in this preview.</p>
            <button onClick={onJoin}>Be among the first to join <ArrowRight size={15} /></button>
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

      <section className="public-feature-section" id="features">
        <div className="public-section-heading">
          <div><p className="public-eyebrow">BUILT AROUND STUDENT LIFE</p><h2>One campus space. Many ways to use it.</h2></div>
        </div>
        <div className="public-feature-grid">
          <article><span><Users size={20} /></span><h3>People & communities</h3><p>Discover students, campus groups, clubs and people with shared interests.</p></article>
          <article><span><BookOpen size={20} /></span><h3>Study & academic help</h3><p>Find study partners, join subject groups, ask questions and access peer tutoring.</p></article>
          <article><span><BriefcaseBusiness size={20} /></span><h3>Marketplace & opportunities</h3><p>Explore student listings, internships, scholarships and campus opportunities.</p></article>
          <article><span><CalendarDays size={20} /></span><h3>Events & campus updates</h3><p>Keep up with university events, announcements, clubs and activities.</p></article>
        </div>
      </section>

      <section className="public-how-section" id="how-it-works">
        <div><p className="public-eyebrow">NO SIGN-IN WALL</p><h2>Look around first.<br /><em>Join when it makes sense.</em></h2></div>
        <ol>
          <li><span>01</span><div><strong>Explore publicly</strong><p>Browse the public feed and learn what Amar Campus offers.</p></div></li>
          <li><span>02</span><div><strong>Create your account</strong><p>Sign up only when you want to participate or personalize your experience.</p></div></li>
          <li><span>03</span><div><strong>Verify your campus</strong><p>Complete student verification for campus-only spaces and trusted connections.</p></div></li>
        </ol>
      </section>

      <section className="public-bottom-cta">
        <div><p className="public-eyebrow">YOUR CAMPUS IS BETTER TOGETHER</p><h2>Make more of university life.</h2><p>Join the student community when you're ready.</p></div>
        <button onClick={onJoin}>Get started <ArrowRight size={16} /></button>
      </section>
      <footer className="public-footer"><a className="public-brand" href="/"><img src="/icon.svg" alt="" /><span>Amar Campus</span></a><span>Built for Bangladesh's university community.</span><span>Learn · Connect · Grow</span></footer>
    </main>
  );
}
