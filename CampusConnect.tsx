import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Heart, X, ShieldCheck, MessageCircle, Users, Pause, Play, Ban, Flag, ArrowLeft } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import type { ProfileRow } from "./database.types";
import type { supabase } from "./supabase";

type Client = NonNullable<typeof supabase>;
type Candidate = { student_id: string; display_name: string; department: string | null; study_year: number | null; bio: string | null };
type Match = { id: string; user_one_id: string; user_two_id: string; university_id: string; status: "active" | "unmatched"; matched_at: string };
type Message = { id: string; match_id: string; sender_id: string; body: string; created_at: string };
type MeetingPlan = { id: string; match_id: string; proposed_by: string; venue_name: string; venue_type: "campus_public" | "cafe" | "public_place" | "online"; proposed_at: string; note: string; status: "pending" | "accepted" | "declined" | "cancelled" };

export default function CampusConnect({ client, user, profile, universityName, onProfileChanged, onError }: {
  client: Client; user: User; profile: ProfileRow; universityName: string;
  onProfileChanged: () => Promise<void>; onError: (message: string) => void;
}) {
  const [tab, setTab] = useState<"discover" | "matches" | "safety">("discover");
  const [launchEnabled, setLaunchEnabled] = useState(false);
  const [launchStatusReady, setLaunchStatusReady] = useState(false);
  const [consent, setConsent] = useState(false);
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [people, setPeople] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [intent, setIntent] = useState<"dating" | "friendship" | "meeting_people" | "open_to_connections">(profile.campus_connect_intent ?? "open_to_connections");
  const [meetingPlans, setMeetingPlans] = useState<MeetingPlan[]>([]);
  const [showMeetingForm, setShowMeetingForm] = useState(false);
  const [meetingVenue, setMeetingVenue] = useState("");
  const [meetingKind, setMeetingKind] = useState<MeetingPlan["venue_type"]>("campus_public");
  const [meetingWhen, setMeetingWhen] = useState("");
  const [meetingNote, setMeetingNote] = useState("");
  const [reportingFor, setReportingFor] = useState("");
  const [reportDetails, setReportDetails] = useState("");


  useEffect(() => {
    let active = true;
    void client.rpc("campus_connect_get_launch_status").then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setLaunchEnabled(false);
        onError("Campus Connect availability could not be verified. Discovery is disabled for safety.");
      } else {
        setLaunchEnabled(data === true);
      }
      setLaunchStatusReady(true);
    });
    return () => { active = false; };
  }, [client, onError]);

  useEffect(() => {
    if (launchStatusReady && !launchEnabled) setTab("matches");
  }, [launchStatusReady, launchEnabled]);

  const load = useCallback(async () => {
    if (!profile.campus_connect_enabled || !profile.campus_connect_adult_confirmed_at) {
      setCandidates([]); setMatches([]); return;
    }
    setBusy(true); onError("");
    try {
      const discoveryResult = !launchEnabled || profile.campus_connect_paused
        ? { data: [], error: null }
        : await client.rpc("campus_connect_discover", { result_limit: 24 });
      const { data: matchRows, error: matchError } = await client.from("campus_connect_matches").select("id,user_one_id,user_two_id,university_id,status,matched_at").eq("status", "active").or(`user_one_id.eq.${user.id},user_two_id.eq.${user.id}`).order("matched_at", { ascending: false });
      if (discoveryResult.error) throw discoveryResult.error;
      if (matchError) throw matchError;
      setCandidates((discoveryResult.data ?? []) as Candidate[]);
      const active = (matchRows ?? []) as Match[];
      setMatches(active);
      const ids = [...new Set(active.map((m) => m.user_one_id === user.id ? m.user_two_id : m.user_one_id))];
      if (ids.length) {
        const { data: profiles, error: profilesError } = await client.from("profiles").select("id,display_name").in("id", ids);
        if (profilesError) throw profilesError;
        setPeople(Object.fromEntries((profiles ?? []).map((p) => [p.id, p.display_name])));
      } else setPeople({});
    } catch (e) { onError(e instanceof Error ? e.message : "Campus Connect could not be loaded."); }
    finally { setBusy(false); }
  }, [client, onError, launchEnabled, profile.campus_connect_enabled, profile.campus_connect_paused, profile.campus_connect_adult_confirmed_at, user.id]);

  useEffect(() => { if (launchStatusReady) void load(); }, [load, launchStatusReady]);

  useEffect(() => {
    if (!selected) return;
    const channel = client.channel(`campus-connect-messages-${selected}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "campus_connect_messages", filter: `match_id=eq.${selected}` }, (payload) => {
        const incoming = payload.new as Message;
        setMessages((current) => current.some((item) => item.id === incoming.id) ? current : [...current, incoming]);
      })
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [client, selected]);

  const saveConsent = async (event: FormEvent) => {
    event.preventDefault();
    if (!launchEnabled) { onError("Campus Connect is temporarily unavailable while independent age verification is being implemented."); return; }
    if (!adult || !consent) return;
    setBusy(true); onError("");
    const { error } = await client.rpc("campus_connect_set_preferences", { enabled: true, paused: false, adult_confirmed: true, consent_version: "2026-12-30-v1", intent });
    if (error) onError(error.message);
    else await onProfileChanged();
    setBusy(false);
  };

  const setVisibility = async (enabled: boolean, clearAdult = false) => {
    if (!launchEnabled && !clearAdult) { onError("Campus Connect discovery is temporarily paused."); return; }
    setBusy(true); onError("");
    const { error } = await client.rpc("campus_connect_set_preferences", { enabled: !clearAdult, paused: !clearAdult && !enabled, adult_confirmed: !clearAdult, consent_version: "2026-12-30-v1", intent });
    if (error) onError(error.message);
    else { setSelected(""); await onProfileChanged(); }
    setBusy(false);
  };

  const decide = async (candidate: Candidate, like: boolean) => {
    if (!like) {
      setBusy(true); onError("");
      const { error } = await client.rpc("campus_connect_pass", { target_user_id: candidate.student_id });
      if (error) onError(error.message); else setCandidates((items) => items.filter((p) => p.student_id !== candidate.student_id));
      setBusy(false); return;
    }
    setBusy(true); onError("");
    const { data, error } = await client.rpc("campus_connect_like", { target_user_id: candidate.student_id });
    if (error) onError(error.message);
    else {
      setCandidates((items) => items.filter((p) => p.student_id !== candidate.student_id));
      if (data?.[0]?.is_match) onError("It's a mutual match. Open Matches to start a private conversation.");
      await load();
    }
    setBusy(false);
  };

  const openMatch = async (matchId: string) => {
    setSelected(matchId); setTab("matches");
    const { data, error } = await client.from("campus_connect_messages").select("id,match_id,sender_id,body,created_at").eq("match_id", matchId).order("created_at", { ascending: true }).limit(200);
    if (error) onError(error.message); else setMessages((data ?? []) as Message[]);
    const { data: plans, error: plansError } = await client.from("campus_connect_meeting_plans").select("id,match_id,proposed_by,venue_name,venue_type,proposed_at,note,status").eq("match_id", matchId).order("created_at", { ascending: false });
    if (plansError) onError(plansError.message); else setMeetingPlans((plans ?? []) as MeetingPlan[]);
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || !draft.trim()) return;
    setBusy(true); onError("");
    const { error } = await client.rpc("campus_connect_send_message", { target_match_id: selected, message_body: draft.trim() });
    if (error) onError(error.message);
    else { setDraft(""); await openMatch(selected); }
    setBusy(false);
  };

  const unmatch = async (matchId: string) => {
    if (!window.confirm("Unmatch and end this private conversation?")) return;
    setBusy(true);
    const { error } = await client.rpc("campus_connect_unmatch", { target_match_id: matchId });
    if (error) onError(error.message);
    else { setSelected(""); await load(); }
    setBusy(false);
  };

  const block = async (otherId: string) => {
    if (!window.confirm("Block this student? They will no longer appear in discovery or be able to message you.")) return;
    setBusy(true);
    const { error } = await client.rpc("campus_connect_block", { target_user_id: otherId });
    if (error) onError(error.message);
    else {
      setSelected(""); await load();
    }
    setBusy(false);
  };

  const report = async (event: FormEvent, otherId: string) => {
    event.preventDefault();
    const details = reportDetails.trim();
    if (!profile.university_id || details.length < 10) {
      onError("Provide at least 10 characters describing the safety concern.");
      return;
    }
    setBusy(true); onError("");
    const { error } = await client.from("reports").insert({
      university_id: profile.university_id, reporter_id: user.id, target_user_id: otherId,
      reason: "unsafe", details: details.slice(0, 2000),
    });
    if (error) onError(error.message);
    else {
      setReportingFor("");
      setReportDetails("");
      onError("Report submitted to campus moderation.");
    }
    setBusy(false);
  };

  const proposeMeeting = async (event: FormEvent, matchId: string) => {
    event.preventDefault();
    const venue = meetingVenue.trim();
    const meetingDate = new Date(meetingWhen);
    if (venue.length < 2 || !meetingWhen || Number.isNaN(meetingDate.getTime()) || meetingDate.getTime() <= Date.now()) {
      onError("Enter a venue and a valid future date and time.");
      return;
    }
    setBusy(true); onError("");
    const { error } = await client.rpc("campus_connect_propose_meeting", {
      target_match_id: matchId, venue, venue_kind: meetingKind,
      meeting_time: meetingDate.toISOString(), message: meetingNote.trim().slice(0, 500),
    });
    if (error) onError(error.message);
    else {
      setShowMeetingForm(false); setMeetingVenue(""); setMeetingWhen(""); setMeetingNote("");
      await openMatch(matchId);
    }
    setBusy(false);
  };
  const respondMeeting = async (planId: string, decision: "accepted" | "declined" | "cancelled") => {
    setBusy(true); const { error } = await client.rpc("campus_connect_respond_meeting", { target_plan_id: planId, decision });
    if (error) onError(error.message); else if (selected) await openMatch(selected); setBusy(false);
  };
  const saveIntent = async (event: FormEvent) => {
    event.preventDefault();
    if (!launchEnabled) { onError("Campus Connect preferences cannot be changed while discovery is paused."); return; }
    setBusy(true); onError("");
    const { error } = await client.rpc("campus_connect_set_preferences", {
      enabled: true,
      paused: profile.campus_connect_paused,
      adult_confirmed: true,
      consent_version: profile.campus_connect_consent_version ?? "2026-12-30-v1",
      intent,
    });
    if (error) onError(error.message);
    else await onProfileChanged();
    setBusy(false);
  };

  const selectedMatch = matches.find((m) => m.id === selected);
  const selectedOther = selectedMatch ? (selectedMatch.user_one_id === user.id ? selectedMatch.user_two_id : selectedMatch.user_one_id) : "";

  return <section className="cc-page">
    <header className="cc-heading">
      <div><p className="cc-eyebrow">VERIFIED STUDENT COMMUNITY</p><h1>Campus Connect</h1><p>Meet students from {universityName}. A match happens only when both students choose each other.</p></div>
      <span className="cc-secure"><ShieldCheck size={16}/> Private by default</span>
    </header>
    {!launchStatusReady ? <div className="cc-empty" role="status">Checking Campus Connect availability…</div> : <>
    {!launchEnabled && <div className="cc-consent-card" role="status">
      <div className="cc-icon"><ShieldCheck size={24}/></div>
      <h2>Campus Connect discovery is temporarily paused</h2>
      <p>New opt-ins, discovery, likes and passes are disabled while independent adult-eligibility verification is being implemented. Existing mutual matches and private conversations remain available. Blocking, reporting and unmatching are still available.</p>
    </div>}
    {launchEnabled && (!profile.campus_connect_enabled || !profile.campus_connect_adult_confirmed_at) ? <div className="cc-consent-card">
      <div className="cc-icon"><Users size={24}/></div><h2>Choose whether to join Campus Connect</h2>
      <p>Your profile is not discoverable until you opt in. Only verified students at your university who also opt in can discover you. Likes stay private; messaging starts only after a mutual match.</p>
      <form onSubmit={(e) => void saveConsent(e)} className="cc-consent-form">
        <label>What are you looking for? <select value={intent} onChange={(e) => setIntent(e.target.value as typeof intent)}><option value="dating">Dating</option><option value="friendship">Friendship</option><option value="meeting_people">Meeting new people</option><option value="open_to_connections">Open to connections</option></select></label>
        <small>Discovery respects compatible intentions. Students with the same intention can discover each other; “Open to connections” is compatible with every intention.</small>
        <label><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)}/> I confirm that I am 18 years of age or older.</label>
        <label><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)}/> I understand and consent to my limited student profile being shown to eligible Campus Connect students at my university.</label>
        <button className="cc-primary" disabled={!adult || !consent || busy}>{busy ? "Saving…" : "Enable Campus Connect"}</button>
      </form>
      <small>Adult eligibility currently uses self-confirmation, not independent age verification. Do not use Campus Connect if you cannot make this confirmation truthfully.</small>
    </div> : <>
      <nav className="cc-tabs" aria-label="Campus Connect sections">
        {launchEnabled && <button className={tab === "discover" ? "active" : ""} onClick={() => { setTab("discover"); setSelected(""); }}>Discover</button>}
        <button className={tab === "matches" ? "active" : ""} onClick={() => { setTab("matches"); setSelected(""); }}>Matches <span>{matches.length}</span></button>
        <button className={tab === "safety" ? "active" : ""} onClick={() => { setTab("safety"); setSelected(""); }}>Safety & visibility</button>
      </nav>
      {launchEnabled && tab === "discover" && <div className="cc-discovery">
        {busy && <p role="status">Loading students…</p>}
        {!busy && candidates.length === 0 && <div className="cc-empty"><Users size={28}/><h2>No more students to show</h2><p>New verified students may appear when they choose to join Campus Connect.</p><button onClick={() => void load()}>Refresh discovery</button></div>}
        {candidates.map((person) => <article className="cc-person-card" key={person.student_id}>
          <div className="cc-avatar">{person.display_name.trim().charAt(0).toUpperCase()}</div>
          <span className="cc-verified"><ShieldCheck size={13}/> Verified student · {universityName}</span>
          <h2>{person.display_name}</h2><p className="cc-meta">{[person.department, person.study_year ? `Year ${person.study_year}` : null].filter(Boolean).join(" · ")}</p>
          <p className="cc-bio">{person.bio || "A student in your university community."}</p>
          <div className="cc-actions"><button className="cc-pass" disabled={busy} onClick={() => void decide(person, false)}><X size={17}/> Pass</button><button className="cc-like" disabled={busy} onClick={() => void decide(person, true)}><Heart size={17}/> Like privately</button></div>
        </article>)}
      </div>}
      {tab === "matches" && <div className="cc-match-layout">
        <aside className="cc-match-list"><h2>Your mutual matches</h2>{matches.length === 0 && <p>No matches yet. When two students like each other, the match appears here.</p>}
          {matches.map((match) => { const other = match.user_one_id === user.id ? match.user_two_id : match.user_one_id; return <button key={match.id} className={selected === match.id ? "selected" : ""} onClick={() => void openMatch(match.id)}><span className="cc-avatar small">{(people[other] ?? "S").charAt(0)}</span><span><strong>{people[other] ?? "Campus student"}</strong><small>Mutual match · {new Date(match.matched_at).toLocaleDateString()}</small></span></button>; })}
        </aside>
        <div className="cc-thread">{selectedMatch ? <>
          <header><button className="cc-back" onClick={() => setSelected("")}><ArrowLeft size={15}/> Matches</button><strong>{people[selectedOther] ?? "Campus student"}</strong><div className="cc-thread-tools"><button type="button" title="Report student" aria-label="Report student" onClick={() => { setReportingFor(selectedOther); setReportDetails(""); }}><Flag size={15}/></button><button type="button" title="Block student" aria-label="Block student" onClick={() => void block(selectedOther)}><Ban size={15}/></button><button type="button" title="Unmatch" aria-label="Unmatch" onClick={() => void unmatch(selectedMatch.id)}><X size={15}/></button></div></header>
          {reportingFor === selectedOther && <form className="cc-meeting-form" onSubmit={(event) => void report(event, selectedOther)}>
            <label>Describe the safety concern<textarea required minLength={10} maxLength={2000} value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} placeholder="Explain what happened. Do not include passwords or unnecessary personal information." /></label>
            <div><button type="submit" disabled={busy}>Submit report</button><button type="button" disabled={busy} onClick={() => { setReportingFor(""); setReportDetails(""); }}>Cancel</button></div>
          </form>}
          <div className="cc-meeting-panel"><strong>Meeting plans</strong>{meetingPlans.map(plan => <div key={plan.id}><span>{plan.venue_name} · {new Date(plan.proposed_at).toLocaleString()} · {plan.status}</span>{plan.status === "pending" && plan.proposed_by !== user.id && <><button disabled={busy} onClick={() => void respondMeeting(plan.id,"accepted")}>Accept</button><button disabled={busy} onClick={() => void respondMeeting(plan.id,"declined")}>Decline</button></>}{plan.status === "pending" && plan.proposed_by === user.id && <button disabled={busy} onClick={() => void respondMeeting(plan.id,"cancelled")}>Cancel proposal</button>}</div>)}<button disabled={busy} onClick={() => setShowMeetingForm((open) => !open)}>Suggest a public meeting</button>
            {showMeetingForm && <form className="cc-meeting-form" onSubmit={(event) => void proposeMeeting(event, selectedMatch.id)}>
              <label>Venue name<input required minLength={2} maxLength={160} value={meetingVenue} onChange={(event) => setMeetingVenue(event.target.value)} placeholder="e.g. Main campus cafeteria" /></label>
              <label>Venue type<select value={meetingKind} onChange={(event) => setMeetingKind(event.target.value as MeetingPlan["venue_type"])}><option value="campus_public">Public campus venue</option><option value="cafe">Café</option><option value="public_place">Other public place</option><option value="online">Online</option></select></label>
              <label>Date and time<input required type="datetime-local" value={meetingWhen} onChange={(event) => setMeetingWhen(event.target.value)} /></label>
              <label>Note (optional)<textarea maxLength={500} value={meetingNote} onChange={(event) => setMeetingNote(event.target.value)} placeholder="Optional details" /></label>
              <div><button type="submit" disabled={busy}>Send proposal</button><button type="button" disabled={busy} onClick={() => setShowMeetingForm(false)}>Cancel</button></div>
            </form>}
          </div>
          <div className="cc-message-list" aria-label="Messages" aria-live="polite" aria-relevant="additions">{messages.map((message) => <p key={message.id} className={message.sender_id === user.id ? "mine" : ""}>{message.body}<small>{new Date(message.created_at).toLocaleString()}</small></p>)}</div>
          <form className="cc-send" onSubmit={(e) => void send(e)}><input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} placeholder="Write a message to your match…" aria-label="Message" /><button disabled={busy || !draft.trim()}>Send</button></form>
        </> : <div className="cc-empty"><MessageCircle size={28}/><h2>Your private conversations</h2><p>Select a mutual match to open its message thread. Only the two matched students can read or send messages.</p></div>}</div>
      </div>}
      {tab === "safety" && <div className="cc-safety-card"><div><ShieldCheck size={23}/><h2>Control your visibility</h2><p>Pause discovery to temporarily hide your profile. Existing matches and conversations remain available. Disable Campus Connect to leave and clear your adult self-confirmation.</p></div>
      {launchEnabled && <form className="cc-meeting-form" onSubmit={(event) => void saveIntent(event)}>
        <label>Connection intention<select value={intent} onChange={(event) => setIntent(event.target.value as typeof intent)}><option value="dating">Dating</option><option value="friendship">Friendship</option><option value="meeting_people">Meeting new people</option><option value="open_to_connections">Open to connections</option></select></label>
        <small>Changing your intention updates which students can discover you and who appears in your discovery list.</small>
        <button type="submit" disabled={busy || intent === profile.campus_connect_intent}>Save intention</button>
      </form>}
      <div className="cc-safety-actions">{launchEnabled && <><button className="cc-secondary" disabled={busy} onClick={() => void setVisibility(false)}><Pause size={16}/> Pause discovery</button>
      <button className="cc-secondary" disabled={busy} onClick={() => void setVisibility(true)}><Play size={16}/> Resume discovery</button></>}<button className="cc-danger" disabled={busy || !profile.campus_connect_enabled} onClick={() => void setVisibility(false, true)}><Ban size={16}/> Disable Campus Connect</button><button className="cc-secondary" disabled={busy} onClick={() => void load()}><Play size={16}/> Refresh</button></div></div>}
    </>}
    </>}
  </section>;
}
