import {
  BadgeCheck,
  Bell,
  Bookmark,
  BookOpen,
  LogOut,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import type { User } from "@supabase/supabase-js";
import type {
  CampusPostRow,
  ProfileRow,
  UniversityRow,
} from "./database.types";
import { supabase, supabaseConfigurationError } from "./supabase";
import PublicLanding from "./PublicLanding";
import CampusConnect from "./CampusConnect";
import AcademicCollaboration from "./AcademicCollaboration";

type View = "feed" | "saved" | "campus-connect" | "academic" | "messages" | "tutoring" | "profile" | "moderation";
type PostKind = CampusPostRow["kind"];
type PostStatus = CampusPostRow["status"];
type StaffRole = "ambassador" | "moderator" | "admin";
type PostWithAuthor = CampusPostRow & {
  author: Pick<ProfileRow, "id" | "display_name" | "department" | "study_year">;
};
type VerificationRequest = {
  id: string;
  user_id: string;
  method: "university_email" | "student_id";
  student_email: string | null;
  document_path: string | null;
  submitted_at: string;
};
type Report = {
  id: string;
  reporter_id: string;
  target_post_id: string | null;
  target_user_id: string | null;
  reason: string;
  details: string;
  created_at: string;
};
type ConversationSummary = {
  id: string;
  post_id: string | null;
  kind: "direct" | "study_group";
  otherId: string;
  otherName: string;
};
type ChatMessage = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
};
type TutoringRequest = {
  id: string;
  post_id: string;
  requester_id: string;
  tutor_id: string;
  message: string;
  proposed_at: string | null;
  status: "pending" | "accepted" | "declined" | "cancelled";
  created_at: string;
};
type BlockedStudent = {
  blockedId: string;
  name: string;
  createdAt: string;
};
type CampusNotification = {
  id: string;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
};

const kindLabels: Record<PostKind, string> = {
  study_partner: "Study partners",
  tutoring: "Tutoring",
  marketplace: "Marketplace",
  need: "Needs",
};

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}

export default function LiveCampusApp() {
  if (!supabase) {
    return <SetupRequired message={supabaseConfigurationError ?? "Supabase is unavailable."} />;
  }
  return <AuthenticatedApp client={supabase} />;
}

function SetupRequired({ message }: { message: string }) {
  return (
    <main className="live-auth-page">
      <section className="live-auth-card">
        <h1>GaGa Campus</h1>
        <h2>Backend configuration required</h2>
        <p>{message}</p>
        <p>Set the VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY build variables, then rebuild.</p>
      </section>
    </main>
  );
}

function AuthenticatedApp({
  client,
}: {
  client: NonNullable<typeof supabase>;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [universities, setUniversities] = useState<UniversityRow[]>([]);
  const [verification, setVerification] = useState<VerificationRequest | null>(null);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [posts, setPosts] = useState<PostWithAuthor[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<CampusNotification[]>([]);
  const [view, setView] = useState<View>("feed");
  const [selectedConversation, setSelectedConversation] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [showSignIn, setShowSignIn] = useState(false);
  const [authIntent, setAuthIntent] = useState<"signup" | "login">("signup");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const [profileResult, preferencesResult, universityResult] = await Promise.all([
        client.from("profiles")
          .select("id,university_id,display_name,department,study_year,bio,avatar_path,is_discoverable,verification_status,verified_at,created_at,updated_at")
          .eq("id", user.id).maybeSingle(),
        client.rpc("campus_connect_get_preferences"),
        client.from("universities").select("*").eq("active", true).order("name"),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (preferencesResult.error) throw preferencesResult.error;
      if (universityResult.error) throw universityResult.error;
      if (!profileResult.data) {
        throw new Error("Your student profile could not be found. Contact campus support.");
      }
      const connectPreferences = preferencesResult.data?.[0];
      if (!connectPreferences) {
        throw new Error("Campus Connect privacy settings could not be loaded. Contact campus support.");
      }

      const nextProfile: ProfileRow = { ...profileResult.data, ...connectPreferences };
      setProfile(nextProfile);
      setUniversities(universityResult.data);

      if (!nextProfile.university_id) {
        setPosts([]);
        setSavedIds([]);
        setNotifications([]);
        setVerification(null);
        setStaffRole(null);
        return;
      }

      const [requestResult, staffResult] = await Promise.all([
        client
          .from("verification_requests")
          .select("id,user_id,method,student_email,document_path,submitted_at")
          .eq("user_id", user.id)
          .eq("status", "pending")
          .maybeSingle(),
        client
          .from("campus_staff")
          .select("role")
          .eq("user_id", user.id)
          .eq("university_id", nextProfile.university_id)
          .eq("active", true)
          .limit(1)
          .maybeSingle(),
      ]);
      if (requestResult.error) throw requestResult.error;
      if (staffResult.error) throw staffResult.error;
      setVerification(requestResult.data);
      setStaffRole(staffResult.data?.role ?? null);

      if (nextProfile.verification_status !== "verified") {
        setPosts([]);
        setSavedIds([]);
        setNotifications([]);
        return;
      }

      const [postResult, savedResult, notificationsResult] = await Promise.all([
        client
          .from("campus_posts")
          .select("*")
          .eq("university_id", nextProfile.university_id)
          .order("created_at", { ascending: false })
          .limit(100),
        client.from("post_saves").select("post_id").eq("user_id", user.id),
        client
          .from("notifications")
          .select("id,title,body,read_at,created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(10),
      ]);
      if (postResult.error) throw postResult.error;
      if (savedResult.error) throw savedResult.error;
      if (notificationsResult.error) throw notificationsResult.error;

      const authorIds = [...new Set(postResult.data.map((post) => post.author_id))];
      const authorsResult = authorIds.length
        ? await client
            .from("profiles")
            .select("id,display_name,department,study_year")
            .in("id", authorIds)
        : { data: [], error: null };
      if (authorsResult.error) throw authorsResult.error;
      const authors = new Map(
        (authorsResult.data ?? []).map((author) => [author.id, author]),
      );
      setPosts(
        postResult.data.flatMap((post) => {
          const author = authors.get(post.author_id);
          return author ? [{ ...post, author }] : [];
        }),
      );
      setSavedIds(savedResult.data.map((item) => item.post_id));
      setNotifications(notificationsResult.data);
    } catch (loadError) {
      setError(messageOf(loadError));
    } finally {
      setLoading(false);
    }
  }, [client, user]);

  useEffect(() => {
    let active = true;
    const callbackParams = new URLSearchParams(window.location.search);
    const callbackError = callbackParams.get("error_code") ?? callbackParams.get("error");
    if (callbackError) {
      setError("That email link has already been used or expired. Request a new email and enter the six-digit code.");
      callbackParams.delete("error");
      callbackParams.delete("error_code");
      callbackParams.delete("error_description");
      const remainingQuery = callbackParams.toString();
      window.history.replaceState(
        {},
        document.title,
        window.location.pathname + (remainingQuery ? "?" + remainingQuery : "") + window.location.hash,
      );
    }
    void client.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) setError(sessionError.message);
        setUser(data.session?.user ?? null);
        setAuthReady(true);
      })
      .catch((sessionError: unknown) => {
        if (active) {
          setError(messageOf(sessionError));
          setAuthReady(true);
        }
      });
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setProfile(null);
      setVerification(null);
      setAuthReady(true);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [client]);

  useEffect(() => {
    if (user) void refresh();
    else {
      setProfile(null);
      setPosts([]);
      setSavedIds([]);
      setStaffRole(null);
      setLoading(false);
    }
  }, [refresh, user]);

  const filteredPosts = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const source =
      view === "saved"
        ? posts.filter((post) => savedIds.includes(post.id))
        : posts;
    const matching = source.filter((post) =>
      `${post.title} ${post.body} ${post.subject ?? ""} ${post.author.display_name} ${kindLabels[post.kind]}`
        .toLocaleLowerCase()
        .includes(needle),
    );
    if (view === "saved") {
      return matching.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    }

    // Transparent campus recommendations: freshness + relevance to the student's
    // department. No hidden popularity, paid ranking, or fabricated engagement.
    const department = profile?.department?.trim().toLocaleLowerCase() ?? "";
    const score = (post: PostWithAuthor) => {
      const ageHours = Math.max(0, (Date.now() - Date.parse(post.created_at)) / 3_600_000);
      const freshness = 24 * Math.exp(-ageHours / 72);
      const subject = (post.subject ?? "").toLocaleLowerCase();
      const authorDepartment = (post.author.department ?? "").toLocaleLowerCase();
      const departmentMatch = Boolean(department && subject && (
        subject === department ||
        subject.includes(department) ||
        department.includes(subject) ||
        authorDepartment === department
      )) ? 10 : 0;
      const searchMatch = needle && post.title.toLocaleLowerCase().startsWith(needle) ? 4 : 0;
      return freshness + departmentMatch + searchMatch;
    };
    return matching.sort((a, b) => score(b) - score(a));
  }, [posts, profile, query, savedIds, view]);

  const announce = (text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice(""), 3500);
  };

  const handleSignOut = async () => {
    const { error: signOutError } = await client.auth.signOut();
    if (signOutError) setError(signOutError.message);
  };

  if (!authReady) {
    return <main className="live-loading" role="status">Loading GaGa Campus…</main>;
  }

  if (!user) {
    return showSignIn ? (
      <SignInPage
        client={client}
        intent={authIntent}
        error={error}
        onError={setError}
        onSent={announce}
        onBack={() => setShowSignIn(false)}
      />
    ) : (
      <PublicLanding
        client={client}
        authError={error}
        onJoin={() => { setAuthIntent("signup"); setError(""); setShowSignIn(true); }}
        onLogin={() => { setAuthIntent("login"); setError(""); setShowSignIn(true); }}
      />
    );
  }

  if (loading && !profile) {
    return <main className="live-loading">Loading your campus account…</main>;
  }

  if (error && !profile) {
    return (
      <main className="live-loading">
        <p role="alert">{error}</p>
        <button className="live-button" onClick={() => void refresh()}>Try again</button>
      </main>
    );
  }

  if (!profile) return null;

  const university = universities.find((item) => item.id === profile.university_id);
  const verified = profile.verification_status === "verified";
  const canModerate = staffRole === "moderator" || staffRole === "admin";

  if (!profile.university_id || (!verified && !verification)) {
    return (
      <SetupProfile
        client={client}
        user={user}
        profile={profile}
        universities={universities}
        error={error}
        onError={setError}
        onSubmitted={() => void refresh()}
      />
    );
  }

  if (!verified) {
    return (
      <main className="live-auth-page">
        <section className="live-auth-card">
          <img className="live-auth-logo" src="/icon.svg" alt="GaGa Campus" />
          <h1>Verification in progress</h1>
          <p>
            Your campus team is reviewing your student verification. You’ll get
            access to {university?.name ?? "your campus"} once it is approved.
          </p>
          <p className="live-muted">
            {verification?.method === "student_id"
              ? "Student ID review is handled by campus staff."
              : `Verification email: ${verification?.student_email ?? user.email}`}
          </p>
          <button className="live-button live-button-secondary" onClick={() => void refresh()}>
            <RefreshCw size={16} /> Check status
          </button>
          {error && <p className="live-error" role="alert">{error}</p>}
          <button className="live-link-button" onClick={() => void handleSignOut()}>
            Sign out
          </button>
        </section>
      </main>
    );
  }

  return (
    <div className="live-shell">
      <header className="live-header">
        <button className="live-brand" onClick={() => setView("feed")}>
          <img className="live-brand-logo" src="/icon.svg" alt="" />
          <span>GaGa Campus</span>
        </button>
        <div className="live-campus-name">
          <BadgeCheck size={16} /> {university?.short_name ?? university?.name}
          <span>VERIFIED</span>
        </div>
        <div className="live-header-actions">
          <button
            className="live-icon-button"
            title="Refresh campus data"
            aria-label="Refresh campus data"
            onClick={() => void refresh()}
          >
            <RefreshCw size={17} />
          </button>
          <div className="live-notification-wrap">
            <button
              className="live-icon-button"
              title="Notifications"
              aria-label="Notifications"
              aria-expanded={notificationsOpen}
              onClick={() => setNotificationsOpen((open) => !open)}
            >
              <Bell size={17} />
              {notifications.some((item) => !item.read_at) && <span className="live-unread-dot" />}
            </button>
            {notificationsOpen && (
              <div className="live-notification-panel">
                <strong>Notifications</strong>
                {notifications.map((item) => (
                  <button
                    className={item.read_at ? "" : "live-notification-unread"}
                    key={item.id}
                    onClick={async () => {
                      if (item.read_at) return;
                      const { error: readError } = await client
                        .from("notifications")
                        .update({ read_at: new Date().toISOString() })
                        .eq("user_id", user.id)
                        .eq("id", item.id);
                      if (readError) setError(readError.message);
                      else await refresh();
                    }}
                  >
                    <b>{item.title}</b><span>{item.body}</span>
                    <small>{new Date(item.created_at).toLocaleString()}</small>
                  </button>
                ))}
                {notifications.length === 0 && <p>No notifications yet.</p>}
              </div>
            )}
          </div>
          <button className="live-icon-button" title="Sign out" aria-label="Sign out" onClick={() => void handleSignOut()}>
            <LogOut size={17} />
          </button>
        </div>
      </header>

      <div className="live-body">
        <nav className="live-nav" aria-label="Campus navigation">
          <button className={view === "feed" ? "live-nav-active" : ""} onClick={() => setView("feed")}>
            <Users size={17} /> Campus feed
          </button>
          <button className={view === "saved" ? "live-nav-active" : ""} onClick={() => setView("saved")}>
            <Bookmark size={17} /> Saved posts
          </button>
          <button className={view === "campus-connect" ? "live-nav-active" : ""} onClick={() => setView("campus-connect")}>
            <Users size={17} /> Campus Connect
          </button>
          <button className={view === "academic" ? "live-nav-active" : ""} onClick={() => setView("academic")}>
            <BookOpen size={17} /> Study groups
          </button>
          <button className={view === "messages" ? "live-nav-active" : ""} onClick={() => setView("messages")}>
            <MessageCircle size={17} /> Messages
          </button>
          <button className={view === "tutoring" ? "live-nav-active" : ""} onClick={() => setView("tutoring")}>
            <BookOpen size={17} /> Tutoring
          </button>
          <button className={view === "profile" ? "live-nav-active" : ""} onClick={() => setView("profile")}>
            <BadgeCheck size={17} /> My profile
          </button>
          {canModerate && (
            <button className={view === "moderation" ? "live-nav-active" : ""} onClick={() => setView("moderation")}>
              <ShieldAlert size={17} /> Moderation
            </button>
          )}
          <div className="live-account">
            <strong>{profile.display_name}</strong>
            <small>{user.email}</small>
          </div>
        </nav>

        <main className="live-content">
          {error && <div className="live-alert" role="alert">{error}</div>}
          {view === "academic" ? (
            <AcademicCollaboration client={client} user={user} profile={profile} onError={setError} onNotice={announce} />
          ) : view === "campus-connect" ? (
            <CampusConnect client={client} user={user} profile={profile} universityName={university?.name ?? "your university"} onProfileChanged={refresh} onError={setError} />
          ) : view === "feed" || view === "saved" ? (
            <FeedView
              view={view}
              viewerId={user.id}
              posts={filteredPosts}
              savedIds={savedIds}
              query={query}
              onQuery={setQuery}
              onSave={async (postId) => {
                const isSaved = savedIds.includes(postId);
                const result = isSaved
                  ? await client.from("post_saves").delete().eq("user_id", user.id).eq("post_id", postId)
                  : await client.from("post_saves").insert({ user_id: user.id, post_id: postId });
                if (result.error) setError(result.error.message);
                else {
                  setSavedIds((current) =>
                    isSaved ? current.filter((id) => id !== postId) : [...current, postId],
                  );
                }
              }}
              onStatus={async (post, status) => {
                const { error: updateError } = await client
                  .from("campus_posts")
                  .update({ status })
                  .eq("id", post.id);
                if (updateError) setError(updateError.message);
                else {
                  announce(`Post updated: ${status}.`);
                  await refresh();
                }
              }}
              onCreate={async (values) => {
                try {
                  const { error: insertError } = await client.from("campus_posts").insert({
                    university_id: profile.university_id!,
                    author_id: user.id,
                    kind: values.kind,
                    title: values.title,
                    body: values.body,
                    subject: values.subject || null,
                    amount: values.amount === "" ? null : Number(values.amount),
                    currency: "BDT",
                    item_condition: values.kind === "marketplace" ? "good" : null,
                    public_visible: values.publicVisible,
                  });
                  if (insertError) {
                    setError(insertError.message);
                    return false;
                  }
                  announce("Your post was published to your campus.");
                  await refresh();
                  return true;
                } catch (insertError) {
                  setError(messageOf(insertError));
                  return false;
                }
              }}
              onAction={async (post) => {
                try {
                  if (post.kind === "study_partner") {
                    const { data: group, error: groupError } = await client
                      .from("study_groups")
                      .select("id")
                      .eq("post_id", post.id)
                      .eq("status", "open")
                      .maybeSingle();
                    if (groupError) throw groupError;
                    if (!group) throw new Error("This study group is no longer open.");
                    const { error: joinError } = await client
                      .from("study_group_members")
                      .upsert(
                        { group_id: group.id, user_id: user.id },
                        { onConflict: "group_id,user_id", ignoreDuplicates: true },
                      );
                    if (joinError) throw joinError;
                    announce("You joined the study group.");
                  } else if (post.kind === "tutoring") {
                    const { error: requestError } = await client
                      .from("tutoring_requests")
                      .insert({
                        post_id: post.id,
                        requester_id: user.id,
                        tutor_id: post.author_id,
                      });
                    if (requestError) throw requestError;
                    announce("Tutoring request sent.");
                  } else {
                    const conversationId = await startDirectConversation({
                      client,
                      userId: user.id,
                      universityId: profile.university_id!,
                      recipientId: post.author_id,
                      postId: post.id,
                    });
                    setSelectedConversation(conversationId);
                    setView("messages");
                  }
                } catch (conversationError) {
                  setError(messageOf(conversationError));
                }
              }}
              onReport={async (post) => {
                const { error: reportError } = await client.from("reports").insert({
                  university_id: profile.university_id!,
                  reporter_id: user.id,
                  target_post_id: post.id,
                  reason: "other",
                  details: "Reported from the campus feed.",
                });
                if (reportError) setError(reportError.message);
                else announce("Report submitted to campus moderators.");
              }}
              onBlock={async (post) => {
                const { error: blockError } = await client.from("student_blocks").insert({
                  blocker_id: user.id,
                  blocked_id: post.author_id,
                });
                if (blockError) setError(blockError.message);
                else {
                  announce("Student blocked. Their campus content is hidden.");
                  await refresh();
                }
              }}
            />
          ) : view === "profile" ? (
            <ProfileView
              profile={profile}
              onError={setError}
              onSaved={async () => {
                await refresh();
                announce("Profile changes saved.");
              }}
              client={client}
            />
          ) : view === "tutoring" ? (
            <TutoringView client={client} user={user} onError={setError} onNotice={announce} />
          ) : view === "messages" ? (
            <MessagesView
              client={client}
              user={user}
              universityId={profile.university_id!}
              selectedId={selectedConversation}
              onSelect={setSelectedConversation}
              onError={setError}
            />
          ) : view === "moderation" && canModerate ? (
            <ModerationView
              client={client}
              user={user}
              universityId={profile.university_id!}
              onError={setError}
            />
          ) : (
            <div className="live-alert" role="alert">This workspace is not available for your account.</div>
          )}
          {loading && <div className="live-loading-inline">Refreshing campus data…</div>}
        </main>
      </div>
      {notice && <div className="live-toast" role="status">{notice}</div>}
    </div>
  );
}

function SignInPage({
  client,
  intent,
  error, 
  onBack,
  onError,
  onSent,
}: {
  client: NonNullable<typeof supabase>;
  intent: "signup" | "login";
  error: string;
  onBack: () => void;
  onError: (message: string) => void;
  onSent: (message: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sent, setSent] = useState(false);
  const [success, setSuccess] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) return;
    setSending(true);
    onError("");
    setSuccess("");
    try {
      const { error: authError } = await client.auth.signInWithOtp({
        email: normalizedEmail,
        options: {
          emailRedirectTo: window.location.origin,
          shouldCreateUser: intent === "signup",
        },
      });
      if (authError) throw authError;
      setEmail(normalizedEmail);
      setSent(true);
      const confirmationMessage = intent === "signup"
        ? "Your account email has been sent. Open the link or enter the 6-digit code to continue."
        : "Your sign-in email has been sent. Open the link or enter the 6-digit code to continue.";
      setSuccess(confirmationMessage);
      onSent(confirmationMessage);
    } catch (authError) {
      onError(messageOf(authError));
    } finally {
      setSending(false);
    }
  };

  const verifyCode = async (event: FormEvent) => {
    event.preventDefault();
    const token = code.replace(/\s/g, "");
    if (!/^\d{6}$/.test(token)) {
      onError("Enter the 6-digit code from your email.");
      return;
    }
    setVerifying(true);
    onError("");
    setSuccess("");
    try {
      const { error: verifyError } = await client.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token,
        type: "email",
      });
      if (verifyError) throw verifyError;
      setSuccess("Email verified. Signing you in…");
      onSent("Email verified. Signing you in…");
    } catch (verifyError) {
      onError(messageOf(verifyError));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <main className="live-auth-page">
      <div className="live-auth-shell">
        <section className="live-auth-story">
          <a className="live-auth-brand" href="/" aria-label="GaGa Campus home">
            <img className="live-auth-logo" src="/icon.svg" alt="" />
            <span>GaGa Campus</span>
          </a>
          <div className="live-auth-copy">
            <p className="live-eyebrow">YOUR CAMPUS. YOUR COMMUNITY.</p>
            <h1>University life works better <em>together.</em></h1>
            <p className="live-auth-lead">A trusted space for students in Bangladesh to find study partners, share opportunities, ask for help and build meaningful campus connections.</p>
            <div className="live-benefit-grid">
              <article><span>01</span><strong>Find your people</strong><small>Meet verified students from your own university.</small></article>
              <article><span>02</span><strong>Make progress</strong><small>Study groups, peer tutoring and academic support.</small></article>
              <article><span>03</span><strong>Discover opportunities</strong><small>Campus marketplace, useful resources and student needs.</small></article>
            </div>
            <p className="live-auth-trust"><ShieldAlert size={15} /> Private student verification. Campus-only access. You control what you share.</p>
          </div>
          <div className="live-auth-foot"><span>Built for Bangladesh’s university community</span><span>Learn · Connect · Grow</span></div>
        </section>
        <section className="live-auth-panel">
          <div className="live-auth-panel-inner">
            <p className="live-eyebrow">GET STARTED</p>
            <h2>{intent === "signup" ? "Create your GaGa Campus account." : "Welcome back to your campus."}</h2>
            <p className="live-auth-panel-sub">{intent === "signup" ? "Use your email to create an account. Then add your university details and complete student verification." : "Enter the email linked to your account to receive a secure sign-in link or one-time code."}</p>
            <form className="live-form" onSubmit={(event) => void submit(event)}>
              <label htmlFor="campus-email">Email address</label>
              <input id="campus-email" type="email" autoComplete="email" required maxLength={254} value={email}
                onChange={(event) => { setEmail(event.target.value); setSent(false); setCode(""); setSuccess(""); }}
                placeholder="name@example.com" />
              <button className="live-button" disabled={sending || !email.trim()}>
                {sending ? "Sending secure email…" : sent ? "Resend email" : intent === "signup" ? "Create account with email" : "Continue with email"}
              </button>
            </form>
            {sent && (
              <form className="live-form live-code-form" onSubmit={(event) => void verifyCode(event)}>
                <label htmlFor="campus-email-code">Enter your 6-digit email code</label>
                <input id="campus-email-code" type="text" inputMode="numeric" autoComplete="one-time-code"
                  pattern="[0-9]{6}" minLength={6} maxLength={6} required value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000" />
                <button className="live-button" disabled={verifying || code.length !== 6}>
                  {verifying ? "Verifying…" : "Verify and enter campus"}
                </button>
                <small className="live-muted">You can also use the secure sign-in link in the same email.</small>
              </form>
            )}
            {error && <p className="live-error" role="alert">{error}</p>}
            {success && <p className="live-success" role="status">{success}</p>}
            <div className="live-auth-assurance"><BadgeCheck size={17} /><span>Only verified students can access private campus spaces. Your email code is for sign-in—not proof of student status.</span></div>
            <p className="live-auth-terms">By continuing, you agree to use GaGa Campus respectfully and follow campus community guidelines.</p>
            <button type="button" className="live-link-button" onClick={onBack}>Back to homepage</button>
          </div>
        </section>
      </div>
    </main>
  );}

function SetupProfile({
  client,
  user,
  profile,
  universities,
  error,
  onError,
  onSubmitted,
}: {
  client: NonNullable<typeof supabase>;
  user: User;
  profile: ProfileRow;
  universities: UniversityRow[];
  error: string;
  onError: (message: string) => void;
  onSubmitted: () => void;
}) {
  const [name, setName] = useState(profile.display_name);
  const [universityId, setUniversityId] = useState(profile.university_id ?? "");
  const [department, setDepartment] = useState(profile.department ?? "");
  const [year, setYear] = useState(profile.study_year?.toString() ?? "");
  const [method, setMethod] = useState<"university_email" | "student_id">("student_id");
  const selectedUniversity = universities.find((university) => university.id === universityId);
  const emailDomain = user.email?.split("@")[1]?.toLowerCase() ?? "";
  const emailDomainAllowed = Boolean(emailDomain && selectedUniversity?.allowed_email_domains.some(
    (domain) => emailDomain === domain.toLowerCase(),
  ));
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user.email) {
      onError("Your signed-in account does not have an email address.");
      return;
    }
    if (!universityId || !selectedUniversity) {
      onError("Select your university from the directory.");
      return;
    }
    if (method === "university_email" && !emailDomainAllowed) {
      onError("This email domain is not approved for automatic university verification. Choose student ID review instead.");
      return;
    }
    if (method === "student_id" && !file) {
      onError("Select your student ID or enrollment proof.");
      return;
    }
    if (file && (file.size > 10 * 1024 * 1024 || !["image/jpeg", "image/png", "application/pdf"].includes(file.type))) {
      onError("Verification files must be JPEG, PNG, or PDF and no larger than 10 MB.");
      return;
    }

    if (!name.trim() || !department.trim() || !Number.isInteger(Number(year)) || Number(year) < 1) {
      onError("Enter your name, department, and a valid study year.");
      return;
    }

    setSaving(true);
    onError("");
    let uploadedDocumentPath: string | null = null;
    try {
      const { error: profileError } = await client
        .from("profiles")
        .update({
          display_name: name.trim(),
          university_id: universityId,
          department: department.trim(),
          study_year: Number(year),
        })
        .eq("id", user.id);
      if (profileError) throw profileError;

      let documentPath: string | null = null;
      if (method === "student_id" && file) {
        documentPath = user.id + "/" + crypto.randomUUID() + "-" + file.name.replace(/[^\w.-]/g, "_");
        const { error: uploadError } = await client.storage
          .from("student-verification")
          .upload(documentPath, file, { contentType: file.type, upsert: false });
        if (uploadError) throw uploadError;
        uploadedDocumentPath = documentPath;
      }

      const { error: requestError } = await client.from("verification_requests").insert({
        user_id: user.id,
        university_id: universityId,
        method,
        student_email: method === "university_email" ? user.email : null,
        document_path: documentPath,
      });
      if (requestError) throw requestError;
      uploadedDocumentPath = null;
      onSubmitted();
    } catch (submitError) {
      let errorMessage = messageOf(submitError);
      if (uploadedDocumentPath) {
        const { error: cleanupError } = await client.storage
          .from("student-verification")
          .remove([uploadedDocumentPath]);
        if (cleanupError) {
          errorMessage += " The uploaded ID file could not be removed automatically; please retry or contact campus support.";
        }
      }
      onError(errorMessage);
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="live-auth-page">
      <section className="live-auth-card live-setup-card">
        <img className="live-auth-logo" src="/icon.svg" alt="GaGa Campus" />
        <p className="live-eyebrow">STUDENT SETUP</p>
        <h1>Join your campus</h1>
        <p>Choose your university, add your study details, and complete a private student check. Your ID is visible only to authorized campus reviewers.</p>
        {universities.length === 0 ? (
          <div className="live-alert">
            No active universities are configured yet. An administrator must activate a campus and its email domains in Supabase before students can join.
          </div>
        ) : (
          <form className="live-form" onSubmit={(event) => void submit(event)}>
            <label htmlFor="display-name">Name</label>
            <input id="display-name" required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
            <label htmlFor="university">University</label>
            <select id="university" required value={universityId} onChange={(event) => setUniversityId(event.target.value)}>
              <option value="">Select your university</option>
              {universities.map((university) => (
                <option key={university.id} value={university.id}>{university.name}</option>
              ))}
            </select>
            <div className="live-form-row">
              <label>
                Department
                <input required value={department} onChange={(event) => setDepartment(event.target.value)} maxLength={100} />
              </label>
              <label>
                Study year
                <select required value={year} onChange={(event) => setYear(event.target.value)}>
                  <option value="">Year</option>
                  {Array.from({ length: 10 }, (_, index) => (
                    <option key={index + 1} value={index + 1}>{index + 1}</option>
                  ))}
                </select>
              </label>
            </div>
            <label htmlFor="verify-method">Verification method</label>
            <select id="verify-method" value={method} onChange={(event) => setMethod(event.target.value as typeof method)}>
              <option value="university_email">Confirm university email ({user.email})</option>
              <option value="student_id">Upload student ID for staff review</option>
            </select>
            {method === "student_id" && (
              <input
                aria-label="Student ID or enrollment proof"
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                required
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
            )}
            <button className="live-button" disabled={saving}>
              {saving ? "Submitting…" : "Save profile and submit verification"}
            </button>
          </form>
        )}
        {error && <p className="live-error" role="alert">{error}</p>}
        <small className="live-muted">Student documents are private and visible only to you and authorized campus reviewers.</small>
      </section>
    </main>
  );
}

function FeedView({
  view,
  viewerId,
  posts,
  savedIds,
  query,
  onQuery,
  onSave,
  onStatus,
  onCreate,
  onAction,
  onReport,
  onBlock,
}: {
  view: "feed" | "saved";
  viewerId: string;
  posts: PostWithAuthor[];
  savedIds: string[];
  query: string;
  onQuery: (value: string) => void;
  onSave: (id: string) => Promise<void>;
  onStatus: (post: PostWithAuthor, status: PostStatus) => Promise<void>;
  onCreate: (values: { kind: PostKind; title: string; body: string; subject: string; amount: string; publicVisible: boolean }) => Promise<boolean>;
  onAction: (post: PostWithAuthor) => Promise<void>;
  onReport: (post: PostWithAuthor) => Promise<void>;
  onBlock: (post: PostWithAuthor) => Promise<void>;
}) {
  const [composer, setComposer] = useState(false);
  const [kind, setKind] = useState<PostKind>("study_partner");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [subject, setSubject] = useState("");
  const [amount, setAmount] = useState("");
  const [publicVisible, setPublicVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const created = await onCreate({
        kind,
        title: title.trim(),
        body: body.trim(),
        subject: subject.trim(),
        amount,
        publicVisible,
      });
      if (!created) return;
      setComposer(false);
      setTitle("");
      setBody("");
      setSubject("");
      setAmount("");
      setPublicVisible(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="live-feed">
      <div className="live-page-heading">
        <div>
          <p className="live-eyebrow">YOUR VERIFIED CAMPUS</p>
          <h1>{view === "saved" ? "Saved posts" : "Campus feed"}</h1>
          <p>{view === "saved" ? "Your bookmarked campus resources." : "Recommended by recency and study relevance. No paid or popularity-based ranking."}</p>
        </div>
        {view === "feed" && (
          <button
            className="live-button live-compose-button"
            aria-expanded={composer}
            aria-controls="live-post-composer"
            aria-label={composer ? "Close post composer" : "Create a post"}
            onClick={() => setComposer((open) => !open)}
          >
            {composer ? <X size={16} /> : <Plus size={16} />}
            {composer ? "Close" : "Create post"}
          </button>
        )}
      </div>
      <label className="live-search">
        <Search size={17} />
        <input
          type="search"
          aria-label="Search campus posts"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Search posts, subjects, students…"
        />
      </label>
      {composer && (
        <form id="live-post-composer" className="live-card live-composer" onSubmit={(event) => void submit(event)}>
          <h2>Share with your campus</h2>
          <label>Post type
            <select value={kind} onChange={(event) => setKind(event.target.value as PostKind)}>
              {Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Title
            <input required minLength={4} maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label>Details
            <textarea required minLength={10} maxLength={3000} rows={4} value={body} onChange={(event) => setBody(event.target.value)} />
          </label>
          {(kind === "study_partner" || kind === "tutoring") && (
            <label>Subject or course
              <input maxLength={120} value={subject} onChange={(event) => setSubject(event.target.value)} />
            </label>
          )}
          {(kind === "marketplace" || kind === "tutoring") && (
            <label>Amount in BDT (optional)
              <input type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} />
            </label>
          )}
          <label className="public-post-optin">
            <input type="checkbox" checked={publicVisible} onChange={(event) => setPublicVisible(event.target.checked)} />
            <span><strong>Show this post in the public campus preview</strong><small>Optional. Your post text and university name will be visible to visitors. Your profile, contact details and exact location will not be shown.</small></span>
          </label>
          <div className="live-form-actions">
            <button className="live-button" type="submit" disabled={submitting}>
              {submitting ? "Publishing…" : "Publish post"}
            </button>
            <button
              className="live-button live-button-secondary"
              type="button"
              disabled={submitting}
              onClick={() => setComposer(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className="live-post-list">
        {posts.map((post) => (
          <article className="live-card live-post" key={post.id}>
            <div className="live-post-top">
              <span className="live-kind">{kindLabels[post.kind]}</span>
              <span className={`live-status live-status-${post.status}`}>{post.status}</span>
            </div>
            <div className="live-author">
              <div className="live-avatar">{post.author.display_name.slice(0, 1).toUpperCase() || "S"}</div>
              <div>
                <strong>{post.author.display_name} <BadgeCheck size={14} /></strong>
                <small>{[post.author.department, post.author.study_year ? `Year ${post.author.study_year}` : null].filter(Boolean).join(" · ")}</small>
              </div>
              <time>{new Date(post.created_at).toLocaleString()}</time>
            </div>
            <h2>{post.title}</h2>
            <p className="live-post-body">{post.body}</p>
            {post.subject && <span className="live-subject">{post.subject}</span>}
            {post.amount !== null && <span className="live-price">৳ {Number(post.amount).toLocaleString()}</span>}
            <div className="live-post-actions">
              <button onClick={() => void onSave(post.id)}><Bookmark size={15} /> {savedIds.includes(post.id) ? "Saved" : "Save"}</button>
              {post.author_id !== viewerId ? (
                <>
                  <button onClick={() => void onAction(post)}>
                    {post.kind === "study_partner" ? <Users size={15} /> : post.kind === "tutoring" ? <BookOpen size={15} /> : <MessageCircle size={15} />}
                    {post.kind === "study_partner" ? "Join group" : post.kind === "tutoring" ? "Request tutoring" : "Message"}
                  </button>
                  <details className="live-more">
                    <summary aria-label="More post actions">More</summary>
                    <button onClick={() => void onReport(post)}>Report post</button>
                    <button onClick={() => void onBlock(post)}>Block student</button>
                  </details>
                </>
              ) : (
                <>
                  {post.kind === "marketplace" && post.status === "open" && (
                    <button onClick={() => void onStatus(post, "sold")}>Mark sold</button>
                  )}
                  {post.kind === "need" && post.status === "open" && (
                    <button onClick={() => void onStatus(post, "solved")}>Mark solved</button>
                  )}
                  {post.status === "open" && (
                    <button onClick={() => void onStatus(post, "closed")}>Close</button>
                  )}
                </>
              )}
            </div>
          </article>
        ))}
        {posts.length === 0 && (
          <div className="live-empty">
            <h2>{view === "saved" ? "No saved posts yet" : "No posts to show"}</h2>
            <p>{view === "saved" ? "Save a campus post to find it here." : "Create the first post or try a different search."}</p>
          </div>
        )}
      </div>
    </section>
  );
}

async function startDirectConversation({
  client,
  userId,
  universityId,
  recipientId,
  postId,
}: {
  client: NonNullable<typeof supabase>;
  userId: string;
  universityId: string;
  recipientId: string;
  postId: string;
}) {
  if (userId === recipientId) throw new Error("You can’t message yourself.");
  const { data: conversation, error: conversationError } = await client
    .from("conversations")
    .insert({
      university_id: universityId,
      kind: "direct",
      created_by: userId,
      post_id: postId,
    })
    .select("id")
    .single();
  if (conversationError) throw conversationError;
  const { error: membersError } = await client.from("conversation_members").insert([
    { conversation_id: conversation.id, user_id: userId },
    { conversation_id: conversation.id, user_id: recipientId },
  ]);
  if (membersError) throw membersError;
  return conversation.id;
}

function ProfileView({
  profile,
  client,
  onError,
  onSaved,
}: {
  profile: ProfileRow;
  client: NonNullable<typeof supabase>;
  onError: (message: string) => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState(profile.display_name);
  const [department, setDepartment] = useState(profile.department ?? "");
  const [year, setYear] = useState(profile.study_year?.toString() ?? "");
  const [bio, setBio] = useState(profile.bio);
  const [discoverable, setDiscoverable] = useState(profile.is_discoverable);
  const [saving, setSaving] = useState(false);
  const [blockedStudents, setBlockedStudents] = useState<BlockedStudent[]>([]);
  const [blockedLoading, setBlockedLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadBlockedStudents = async () => {
      try {
        const { data: blocks, error: blocksError } = await client
          .from("student_blocks")
          .select("blocked_id,created_at")
          .eq("blocker_id", profile.id)
          .order("created_at", { ascending: false });
        if (blocksError) throw blocksError;
        const blockedIds = blocks.map((block) => block.blocked_id);
        const { data: profiles, error: profilesError } = blockedIds.length
          ? await client.from("profiles").select("id,display_name").in("id", blockedIds)
          : { data: [], error: null };
        if (profilesError) throw profilesError;
        const names = new Map((profiles ?? []).map((item) => [item.id, item.display_name]));
        if (active) {
          setBlockedStudents(blocks.map((block) => ({
            blockedId: block.blocked_id,
            name: names.get(block.blocked_id) ?? `Student ${block.blocked_id.slice(0, 8)}`,
            createdAt: block.created_at,
          })));
        }
      } catch (loadError) {
        if (active) onError(messageOf(loadError));
      } finally {
        if (active) setBlockedLoading(false);
      }
    };
    void loadBlockedStudents();
    return () => {
      active = false;
    };
  }, [client, onError, profile.id]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    onError("");
    const { error: updateError } = await client.from("profiles").update({
      display_name: name.trim(),
      department: department.trim() || null,
      study_year: year ? Number(year) : null,
      bio: bio.trim(),
      is_discoverable: discoverable,
    }).eq("id", profile.id);
    setSaving(false);
    if (updateError) onError(updateError.message);
    else await onSaved();
  };
  return (
    <section className="live-page">
      <div className="live-page-heading">
        <div><p className="live-eyebrow">CAMPUS ID</p><h1>My profile</h1><p>Manage your campus profile and privacy.</p></div>
      </div>
      <form className="live-card live-profile-form" onSubmit={(event) => void submit(event)}>
        <label>Display name<input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>Department<input maxLength={100} value={department} onChange={(event) => setDepartment(event.target.value)} /></label>
        <label>Study year<input type="number" min="1" max="10" value={year} onChange={(event) => setYear(event.target.value)} /></label>
        <label>About<textarea rows={5} maxLength={500} value={bio} onChange={(event) => setBio(event.target.value)} /></label>
        <label className="live-check"><input type="checkbox" checked={discoverable} onChange={(event) => setDiscoverable(event.target.checked)} /> Visible to verified students at my campus</label>
        <button className="live-button" disabled={saving}>{saving ? "Saving…" : "Save profile"}</button>
      </form>
      <section className="live-card live-blocked-list" aria-labelledby="blocked-students-heading">
        <h2 id="blocked-students-heading">Blocked students</h2>
        <p>Students you unblock may appear in your campus feed and contact you again.</p>
        {blockedLoading ? (
          <p className="live-muted">Loading blocked students…</p>
        ) : blockedStudents.length === 0 ? (
          <p className="live-muted">You have not blocked any students.</p>
        ) : (
          <ul>
            {blockedStudents.map((student) => (
              <li key={student.blockedId}>
                <span>
                  <strong>{student.name}</strong>
                  <small>Blocked {new Date(student.createdAt).toLocaleDateString()}</small>
                </span>
                <button
                  className="live-button live-button-secondary"
                  type="button"
                  onClick={async () => {
                    const { error: unblockError } = await client
                      .from("student_blocks")
                      .delete()
                      .eq("blocker_id", profile.id)
                      .eq("blocked_id", student.blockedId);
                    if (unblockError) onError(unblockError.message);
                    else setBlockedStudents((current) =>
                      current.filter((item) => item.blockedId !== student.blockedId),
                    );
                  }}
                >
                  Unblock
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}

function MessagesView({
  client,
  user,
  universityId,
  selectedId,
  onSelect,
  onError,
}: {
  client: NonNullable<typeof supabase>;
  user: User;
  universityId: string;
  selectedId: string;
  onSelect: (id: string) => void;
  onError: (message: string) => void;
}) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [conversationQuery, setConversationQuery] = useState("");

  const loadConversations = useCallback(async () => {
    setLoading(true);
    try {
      const { data: memberships, error: membershipError } = await client
        .from("conversation_members")
        .select("conversation_id")
        .eq("user_id", user.id);
      if (membershipError) throw membershipError;
      const conversationIds = [...new Set(memberships.map((item) => item.conversation_id))];
      if (conversationIds.length === 0) {
        setConversations([]);
        return;
      }
      const { data: rows, error: conversationsError } = await client
        .from("conversations")
        .select("id,post_id,kind")
        .in("id", conversationIds)
        .eq("university_id", universityId)
        .order("created_at", { ascending: false });
      if (conversationsError) throw conversationsError;
      const { data: memberRows, error: membersError } = await client
        .from("conversation_members")
        .select("conversation_id,user_id")
        .in("conversation_id", conversationIds);
      if (membersError) throw membersError;
      const otherIds = [...new Set(memberRows.filter((item) => item.user_id !== user.id).map((item) => item.user_id))];
      const { data: people, error: peopleError } = otherIds.length
        ? await client.from("profiles").select("id,display_name").in("id", otherIds)
        : { data: [], error: null };
      if (peopleError) throw peopleError;
      const names = new Map((people ?? []).map((person) => [person.id, person.display_name]));
      setConversations(
        rows.flatMap((row) => {
          const otherId = memberRows.find((member) => member.conversation_id === row.id && member.user_id !== user.id)?.user_id;
          return otherId ? [{ ...row, otherId, otherName: names.get(otherId) ?? "Campus student" }] : [];
        }),
      );
    } catch (loadError) {
      onError(messageOf(loadError));
    } finally {
      setLoading(false);
    }
  }, [client, onError, universityId, user.id]);

  useEffect(() => { void loadConversations(); }, [loadConversations]);
  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    let active = true;
    const loadMessages = async () => {
      const { data, error: messagesError } = await client
        .from("messages")
        .select("*")
        .eq("conversation_id", selectedId)
        .order("created_at", { ascending: true })
        .limit(200);
      if (messagesError) {
        if (active) onError(messagesError.message);
        return;
      }
      if (active) setMessages(data);
      const { error: readError } = await client
        .from("conversation_members")
        .update({ last_read_at: new Date().toISOString() })
        .eq("conversation_id", selectedId)
        .eq("user_id", user.id);
      if (readError && active) onError(readError.message);
    };
    void loadMessages();
    const channel = client
      .channel(`campus-chat-${selectedId}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "messages",
        filter: `conversation_id=eq.${selectedId}`,
      }, (payload) => {
        const added = payload.new as ChatMessage;
        setMessages((current) => current.some((message) => message.id === added.id) ? current : [...current, added]);
      })
      .subscribe((status, subscriptionError) => {
        if (status === "CHANNEL_ERROR" && subscriptionError && active) {
          onError(subscriptionError.message);
        }
      });
    return () => {
      active = false;
      void client.removeChannel(channel);
    };
  }, [client, onError, selectedId, user.id]);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!selectedId || !body) return;
    const { data, error: sendError } = await client.from("messages").insert({
      conversation_id: selectedId,
      sender_id: user.id,
      body,
    }).select("*").single();
    if (sendError) onError(sendError.message);
    else {
      setMessages((current) => current.some((item) => item.id === data.id) ? current : [...current, data]);
      setDraft("");
    }
  };
  const active = conversations.find((item) => item.id === selectedId);
  const filteredConversations = conversations.filter((conversation) =>
    `${conversation.otherName} ${conversation.kind}`
      .toLocaleLowerCase()
      .includes(conversationQuery.trim().toLocaleLowerCase()),
  );

  return (
    <section className="live-page">
      <div className="live-page-heading"><div><p className="live-eyebrow">PRIVATE CAMPUS CONVERSATIONS</p><h1>Messages</h1></div></div>
      <div className="live-messages-layout live-card">
        <aside className="live-conversation-list">
          <button className="live-refresh-link" onClick={() => void loadConversations()}><RefreshCw size={14} /> Refresh conversations</button>
          <label className="live-search live-conversation-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search conversations"
              placeholder="Search conversations"
              value={conversationQuery}
              onChange={(event) => setConversationQuery(event.target.value)}
            />
          </label>
          {filteredConversations.map((conversation) => (
            <button
              key={conversation.id}
              className={`live-conversation ${selectedId === conversation.id ? "live-conversation-active" : ""}`}
              onClick={() => onSelect(conversation.id)}
            >
              <strong>{conversation.otherName}</strong>
              <small>{conversation.kind === "study_group" ? "Study group" : "Direct message"}</small>
            </button>
          ))}
          {!loading && conversations.length === 0 && <p className="live-muted">Start a conversation from a campus post.</p>}
          {!loading && conversations.length > 0 && filteredConversations.length === 0 && (
            <p className="live-muted">No conversations match your search.</p>
          )}
        </aside>
        <div className="live-chat">
          {active ? (
            <>
              <div className="live-chat-heading"><strong>{active.otherName}</strong><small>Messages are visible to conversation members only.</small></div>
              <div className="live-chat-messages">
                {messages.map((message) => (
                  <div key={message.id} className={`live-message ${message.sender_id === user.id ? "live-message-mine" : ""}`}>
                    <p>{message.body}</p><time>{new Date(message.created_at).toLocaleString()}</time>
                  </div>
                ))}
                {messages.length === 0 && <p className="live-muted">Say hello to start the conversation.</p>}
              </div>
              <form className="live-send-form" onSubmit={(event) => void send(event)}>
                <input value={draft} maxLength={4000} onChange={(event) => setDraft(event.target.value)} placeholder="Write a message…" aria-label="Message" />
                <button className="live-button" disabled={!draft.trim()}><Send size={15} /> Send</button>
              </form>
            </>
          ) : (
            <div className="live-empty"><MessageCircle size={24} /><p>Select a conversation to view messages.</p></div>
          )}
        </div>
      </div>
    </section>
  );
}

function TutoringView({
  client,
  user,
  onError,
  onNotice,
}: {
  client: NonNullable<typeof supabase>;
  user: User;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
}) {
  const [requests, setRequests] = useState<Array<
    TutoringRequest & { requesterName: string; tutorName: string; postTitle: string }
  >>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const { data: requestRows, error: requestsError } = await client
        .from("tutoring_requests")
        .select("id,post_id,requester_id,tutor_id,message,proposed_at,status,created_at")
        .or(`requester_id.eq.${user.id},tutor_id.eq.${user.id}`)
        .order("created_at", { ascending: false });
      if (requestsError) throw requestsError;

      const profileIds = [...new Set(requestRows.flatMap((request) => [
        request.requester_id,
        request.tutor_id,
      ]))];
      const postIds = [...new Set(requestRows.map((request) => request.post_id))];
      const [profilesResult, postsResult] = await Promise.all([
        profileIds.length
          ? client.from("profiles").select("id,display_name").in("id", profileIds)
          : Promise.resolve({ data: [], error: null }),
        postIds.length
          ? client.from("campus_posts").select("id,title").in("id", postIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (profilesResult.error) throw profilesResult.error;
      if (postsResult.error) throw postsResult.error;
      const profileNames = new Map(
        (profilesResult.data ?? []).map((profile) => [profile.id, profile.display_name]),
      );
      const postTitles = new Map(
        (postsResult.data ?? []).map((post) => [post.id, post.title]),
      );
      setRequests(requestRows.map((request) => ({
        ...request,
        requesterName: profileNames.get(request.requester_id) ?? "Campus student",
        tutorName: profileNames.get(request.tutor_id) ?? "Campus student",
        postTitle: postTitles.get(request.post_id) ?? "Tutoring post",
      })));
    } catch (loadError) {
      onError(messageOf(loadError));
    } finally {
      setLoading(false);
    }
  }, [client, onError, user.id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const updateStatus = async (request: TutoringRequest, status: TutoringRequest["status"]) => {
    const { error: updateError } = await client
      .from("tutoring_requests")
      .update({ status })
      .eq("id", request.id);
    if (updateError) {
      onError(updateError.message);
      return;
    }
    onNotice(`Tutoring request ${status}.`);
    await refresh();
  };

  return (
    <section className="live-page">
      <div className="live-page-heading">
        <div>
          <p className="live-eyebrow">TUTORING</p>
          <h1>Tutoring requests</h1>
          <p>Review requests for your tutoring posts and track requests you have sent.</p>
        </div>
        <button className="live-button live-button-secondary" onClick={() => void refresh()}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      {loading && <p className="live-muted">Loading tutoring requests…</p>}
      {!loading && requests.length === 0 && (
        <div className="live-empty"><BookOpen size={24} /><p>No tutoring requests yet.</p></div>
      )}
      <div className="live-post-list">
        {requests.map((request) => {
          const isTutor = request.tutor_id === user.id;
          const otherName = isTutor ? request.requesterName : request.tutorName;
          return (
            <article className="live-card live-tutoring-request" key={request.id}>
              <div className="live-post-top">
                <span className="live-kind">{isTutor ? "Incoming request" : "Sent request"}</span>
                <span className={`live-status live-status-${request.status}`}>{request.status}</span>
              </div>
              <h2>{request.postTitle}</h2>
              <p className="live-tutoring-participant">{isTutor ? "From" : "Tutor"}: {otherName}</p>
              {request.message && <p className="live-post-body">{request.message}</p>}
              {request.proposed_at && (
                <p className="live-muted">Proposed time: {new Date(request.proposed_at).toLocaleString()}</p>
              )}
              <small className="live-tutoring-created">
                Requested {new Date(request.created_at).toLocaleString()}
              </small>
              {request.status === "pending" && (
                <div className="live-form-actions">
                  {isTutor ? (
                    <>
                      <button className="live-button" onClick={() => void updateStatus(request, "accepted")}>Accept</button>
                      <button
                        className="live-button live-button-danger"
                        onClick={() => void updateStatus(request, "declined")}
                      >
                        Decline
                      </button>
                    </>
                  ) : (
                    <button
                      className="live-button live-button-secondary"
                      onClick={() => void updateStatus(request, "cancelled")}
                    >
                      Cancel request
                    </button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function ModerationView({
  client,
  user,
  universityId,
  onError,
}: {
  client: NonNullable<typeof supabase>;
  user: User;
  universityId: string;
  onError: (message: string) => void;
}) {
  const [reports, setReports] = useState<Report[]>([]);
  const [requests, setRequests] = useState<VerificationRequest[]>([]);
  const [tab, setTab] = useState<"reports" | "verification">("reports");
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    setLoading(true);
    const [reportResult, requestResult] = await Promise.all([
      client.from("reports").select("id,reporter_id,target_post_id,target_user_id,reason,details,created_at").eq("university_id", universityId).in("status", ["pending", "in_review"]).order("created_at"),
      client.from("verification_requests").select("id,user_id,method,student_email,document_path,submitted_at").eq("university_id", universityId).eq("status", "pending").order("submitted_at"),
    ]);
    setLoading(false);
    if (reportResult.error) onError(reportResult.error.message);
    else setReports(reportResult.data);
    if (requestResult.error) onError(requestResult.error.message);
    else setRequests(requestResult.data);
  }, [client, onError, universityId]);
  useEffect(() => { void refresh(); }, [refresh]);

  const review = async (request: VerificationRequest, status: "approved" | "rejected") => {
    const { error: reviewError } = await client.from("verification_requests").update({
      status,
      reviewed_by: user.id,
    }).eq("id", request.id);
    if (reviewError) onError(reviewError.message);
    else await refresh();
  };
  const resolve = async (report: Report) => {
    const { error: resolveError } = await client.from("reports").update({
      status: "resolved",
      assigned_to: user.id,
      resolution_note: "Reviewed by campus moderation.",
    }).eq("id", report.id);
    if (resolveError) onError(resolveError.message);
    else await refresh();
  };

  return (
    <section className="live-page">
      <div className="live-page-heading"><div><p className="live-eyebrow">AUTHORIZED CAMPUS STAFF</p><h1>Moderation</h1><p>Verification and reports are private and protected by database access policies.</p></div></div>
      <div className="live-tabs">
        <button className={tab === "reports" ? "live-tab-active" : ""} onClick={() => setTab("reports")}>Reports ({reports.length})</button>
        <button className={tab === "verification" ? "live-tab-active" : ""} onClick={() => setTab("verification")}>Verification ({requests.length})</button>
        <button className="live-refresh-link" onClick={() => void refresh()}><RefreshCw size={14} /> Refresh</button>
      </div>
      {loading ? <p className="live-muted">Loading review queue…</p> : tab === "reports" ? (
        <div className="live-review-list">
          {reports.map((report) => (
            <article className="live-card live-review-row" key={report.id}>
              <div><strong>{report.reason.replaceAll("_", " ")}</strong><p>{report.details || "No additional details."}</p><small>{new Date(report.created_at).toLocaleString()}</small></div>
              <button className="live-button" onClick={() => void resolve(report)}>Resolve</button>
            </article>
          ))}
          {reports.length === 0 && <div className="live-empty">No open reports.</div>}
        </div>
      ) : (
        <div className="live-review-list">
          {requests.map((request) => (
            <VerificationReviewRow
              client={client}
              request={request}
              onReview={(status) => void review(request, status)}
              key={request.id}
              onError={onError}
            />
          ))}
          {requests.length === 0 && <div className="live-empty">No pending verification requests.</div>}
        </div>
      )}
    </section>
  );
}

function VerificationReviewRow({
  client,
  request,
  onReview,
  onError,
}: {
  client: NonNullable<typeof supabase>;
  request: VerificationRequest;
  onReview: (status: "approved" | "rejected") => void;
  onError: (message: string) => void;
}) {
  const [documentUrl, setDocumentUrl] = useState("");
  const openDocument = async () => {
    if (!request.document_path) return;
    const { data, error: urlError } = await client.storage
      .from("student-verification")
      .createSignedUrl(request.document_path, 60);
    if (urlError) onError(urlError.message);
    else setDocumentUrl(data.signedUrl);
  };
  return (
    <article className="live-card live-review-row">
      <div>
        <strong>{request.student_email ?? "Student ID submission"}</strong>
        <p>Method: {request.method === "student_id" ? "Student ID" : "University email"}</p>
        <small>Submitted {new Date(request.submitted_at).toLocaleString()}</small>
        {request.document_path && <button className="live-link-button" onClick={() => void openDocument()}>Open private ID document</button>}
        {documentUrl && <a className="live-document-link" href={documentUrl} target="_blank" rel="noreferrer">View document (expires in 60 sec)</a>}
      </div>
      <div className="live-review-actions">
        <button className="live-button" onClick={() => onReview("approved")}>Approve</button>
        <button className="live-button live-button-danger" onClick={() => onReview("rejected")}>Reject</button>
      </div>
    </article>
  );
}
