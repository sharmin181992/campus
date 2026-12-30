import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BookOpen, Users, CalendarDays, Plus, UserPlus, UserMinus } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import type { CampusPostRow, ProfileRow } from "./database.types";
import type { supabase } from "./supabase";

type Client = NonNullable<typeof supabase>;
type GroupRow = { id: string; post_id: string; university_id: string; created_by: string; title: string; subject: string | null; deadline_at: string | null; status: "open" | "closed"; created_at: string };
type GroupCard = { group: GroupRow; post: CampusPostRow; host: string; members: number; joined: boolean };

export default function AcademicCollaboration({ client, user, profile, onError, onNotice }: {
  client: Client; user: User; profile: ProfileRow; onError: (message: string) => void; onNotice: (message: string) => void;
}) {
  const [cards, setCards] = useState<GroupCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [composer, setComposer] = useState(false);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [deadline, setDeadline] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!profile.university_id) return;
    setLoading(true); onError("");
    try {
      const { data: groups, error: groupError } = await client.from("study_groups").select("id,post_id,university_id,created_by,title,subject,deadline_at,status,created_at").eq("university_id", profile.university_id).eq("status", "open").order("created_at", { ascending: false }).limit(100);
      if (groupError) throw groupError;
      const ids = (groups ?? []).map(g => g.post_id);
      if (!ids.length) { setCards([]); return; }
      const [{ data: posts, error: postsError }, { data: members, error: membersError }] = await Promise.all([
        client.from("campus_posts").select("*").in("id", ids).eq("status", "open"),
        client.from("study_group_members").select("group_id,user_id").in("group_id", (groups ?? []).map(g => g.id)),
      ]);
      if (postsError) throw postsError;
      if (membersError) throw membersError;
      const authorIds = [...new Set((posts ?? []).map(p => p.author_id))];
      const { data: authors, error: authorsError } = authorIds.length ? await client.from("profiles").select("id,display_name").in("id", authorIds) : { data: [], error: null };
      if (authorsError) throw authorsError;
      const names = new Map((authors ?? []).map(a => [a.id, a.display_name]));
      const postMap = new Map((posts ?? []).map(p => [p.id, p]));
      const memberRows = members ?? [];
      setCards((groups ?? []).flatMap(group => {
        const post = postMap.get(group.post_id);
        if (!post) return [];
        const groupMembers = memberRows.filter(m => m.group_id === group.id);
        return [{ group, post, host: names.get(group.created_by) ?? "Campus student", members: groupMembers.length, joined: groupMembers.some(m => m.user_id === user.id) }];
      }));
    } catch (e) { onError(e instanceof Error ? e.message : "Study groups could not be loaded."); }
    finally { setLoading(false); }
  }, [client, profile.university_id, user.id, onError]);

  useEffect(() => { void refresh(); }, [refresh]);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (!profile.university_id || !title.trim() || !details.trim()) return;
    setBusy(true); onError("");
    try {
      const { data: post, error: postError } = await client.from("campus_posts").insert({
        university_id: profile.university_id, author_id: user.id, kind: "study_partner",
        title: title.trim(), body: details.trim(), subject: subject.trim() || null,
        currency: "BDT", public_visible: false,
      }).select("id").single();
      if (postError) throw postError;
      const { error: groupError } = await client.from("study_groups").insert({
        post_id: post.id, university_id: profile.university_id, created_by: user.id,
        title: title.trim(), subject: subject.trim() || null,
        deadline_at: deadline ? new Date(deadline).toISOString() : null, status: "open",
      });
      if (groupError) {
        await client.from("campus_posts").delete().eq("id", post.id).eq("author_id", user.id);
        throw groupError;
      }
      const { data: createdGroup, error: createdGroupError } = await client
        .from("study_groups").select("id").eq("post_id", post.id).single();
      if (createdGroupError) throw createdGroupError;
      const { error: membershipError } = await client.from("study_group_members").upsert(
        { group_id: createdGroup.id, user_id: user.id },
        { onConflict: "group_id,user_id", ignoreDuplicates: true },
      );
      if (membershipError) throw membershipError;
      setTitle(""); setSubject(""); setDetails(""); setDeadline(""); setComposer(false);
      onNotice("Your study group is now open to verified students at your university.");
      await refresh();
    } catch (e) { onError(e instanceof Error ? e.message : "The study group could not be created."); }
    finally { setBusy(false); }
  };

  const join = async (card: GroupCard) => {
    setBusy(true); onError("");
    const { error } = await client.from("study_group_members").upsert({ group_id: card.group.id, user_id: user.id }, { onConflict: "group_id,user_id", ignoreDuplicates: true });
    if (error) onError(error.message); else { onNotice("You joined this study group."); await refresh(); }
    setBusy(false);
  };
  const leave = async (card: GroupCard) => {
    setBusy(true);
    const { error } = await client.from("study_group_members").delete().eq("group_id", card.group.id).eq("user_id", user.id);
    if (error) onError(error.message); else { onNotice("You left the study group."); await refresh(); }
    setBusy(false);
  };
  const close = async (card: GroupCard) => {
    if (!window.confirm("Close this study group? Students will no longer be able to join.")) return;
    setBusy(true);
    const { error } = await client.from("study_groups").update({ status: "closed" }).eq("id", card.group.id).eq("created_by", user.id);
    if (error) onError(error.message);
    else {
      const { error: postError } = await client.from("campus_posts").update({ status: "closed" }).eq("id", card.group.post_id).eq("author_id", user.id);
      if (postError) onError(postError.message);
      await refresh();
    }
    setBusy(false);
  };

  return <section className="ac-page">
    <header className="ac-header"><div><span>LEARN TOGETHER</span><h1>Academic collaboration</h1><p>Find study partners and build focused study groups inside your university.</p></div><button onClick={() => setComposer(v => !v)}><Plus size={16}/> Create a study group</button></header>
    {composer && <form className="ac-composer" onSubmit={e => void create(e)}>
      <h2>Start a study group</h2>
      <label>Group title<input required maxLength={100} value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Corporate Finance — exam preparation"/></label>
      <label>Course or subject<input maxLength={100} value={subject} onChange={e => setSubject(e.target.value)} placeholder="Course / subject"/></label>
      <label>What will the group work on?<textarea required maxLength={1200} value={details} onChange={e => setDetails(e.target.value)} placeholder="Describe the topics, goals and preferred collaboration format."/></label>
      <label>Target date (optional)<input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} min={new Date().toISOString().slice(0,10)}/></label>
      <div><button type="button" className="ac-cancel" onClick={() => setComposer(false)}>Cancel</button><button disabled={busy}>{busy ? "Creating…" : "Publish study group"}</button></div>
    </form>}
    <div className="ac-summary"><BookOpen size={17}/><span>University-exclusive groups</span><span>·</span><Users size={16}/><span>{cards.length} open groups</span></div>
    {loading ? <p className="ac-empty">Loading study groups…</p> : cards.length === 0 ? <div className="ac-empty"><BookOpen size={30}/><h2>No open study groups yet</h2><p>Create the first group for a course, exam or collaborative project at your university.</p></div> :
      <div className="ac-grid">{cards.map(card => <article className="ac-card" key={card.group.id}>
        <div className="ac-card-top"><span><BookOpen size={15}/> STUDY GROUP</span><small>{card.members} members</small></div>
        <h2>{card.group.title}</h2><p className="ac-subject">{card.group.subject || card.post.subject || "General academic collaboration"}</p>
        <p className="ac-body">{card.post.body}</p>
        <div className="ac-meta"><span>Hosted by {card.host}</span>{card.group.deadline_at && <span><CalendarDays size={13}/> {new Date(card.group.deadline_at).toLocaleDateString()}</span>}</div>
        <div className="ac-card-actions">{card.joined ? <button className="ac-leave" disabled={busy} onClick={() => void leave(card)}><UserMinus size={15}/> Leave group</button> : <button disabled={busy || card.group.created_by === user.id} onClick={() => void join(card)}><UserPlus size={15}/> Join group</button>}
          {card.group.created_by === user.id && <button className="ac-close" disabled={busy} onClick={() => void close(card)}>Close group</button>}
        </div>
      </article>)}</div>}
  </section>;
}
