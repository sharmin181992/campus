import {
  ArrowRight,
  BadgeCheck,
  Bell,
  BookOpen,
  Bookmark,
  BriefcaseBusiness,
  CalendarDays,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock3,
  Compass,
  GraduationCap,
  Handshake,
  House,
  LockKeyhole,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  Search,
  Send,
  Shield,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import ProfilePage from "../profile";

type PostKind = "Study partners" | "Tutoring" | "Marketplace" | "Needs";
type Page =
  | "Home"
  | PostKind
  | "Inbox"
  | "Saved"
  | "Profile"
  | "Campus team"
  | "Admin panel"
  | "Join campus";

type Post = {
  id: number;
  kind: PostKind;
  author: string;
  initials: string;
  avatar: string;
  department: string;
  year: string;
  time: string;
  title: string;
  body: string;
  tags: string[];
  replies: number;
  accent: string;
  price?: string;
  image?: string;
};

const initialPosts: Post[] = [
  {
    id: 1,
    kind: "Study partners",
    author: "Nusrat Jahan",
    initials: "NJ",
    avatar: "rose",
    department: "Computer Science",
    year: "3rd year",
    time: "18 min ago",
    title: "Looking for a small group to prep for algorithms",
    body: "Would love to work through graph problems together before midterms. Thinking two short sessions a week at the library. Beginners welcome — let's learn together.",
    tags: ["Algorithms", "Study group", "Library"],
    replies: 8,
    accent: "lavender",
  },
  {
    id: 2,
    kind: "Marketplace",
    author: "Rafi Ahmed",
    initials: "RA",
    avatar: "blue",
    department: "Electrical Engineering",
    year: "2nd year",
    time: "42 min ago",
    title: "Calculus: Early Transcendentals · 8th edition",
    body: "Great condition, just a few pencil notes. Happy to meet on campus. Open to exchanging for a circuits textbook too.",
    tags: ["Books", "Exchange welcome"],
    replies: 3,
    accent: "mint",
    price: "৳ 650",
    image: "book",
  },
  {
    id: 3,
    kind: "Tutoring",
    author: "Sadia Rahman",
    initials: "SR",
    avatar: "gold",
    department: "Economics",
    year: "4th year",
    time: "1 hr ago",
    title: "Friendly help with intro statistics",
    body: "I can help you get comfortable with probability, distributions and hypothesis testing. We can go through examples together at the student lounge.",
    tags: ["Statistics", "Economics", "In person"],
    replies: 5,
    accent: "peach",
    price: "৳ 300 / hour",
  },
  {
    id: 4,
    kind: "Needs",
    author: "Tanjim Hasan",
    initials: "TH",
    avatar: "green",
    department: "Business Administration",
    year: "1st year",
    time: "2 hrs ago",
    title: "Does anyone have a spare lab coat for tomorrow?",
    body: "I have my first chemistry lab in the morning and forgot to order one. I can pick it up anywhere on campus and return it right after class!",
    tags: ["Borrow", "Tomorrow"],
    replies: 2,
    accent: "sky",
  },
];

const navItems: { label: Page; icon: typeof House; badge?: string }[] = [
  { label: "Home", icon: House },
  { label: "Study partners", icon: Users },
  { label: "Tutoring", icon: BookOpen },
  { label: "Marketplace", icon: ShoppingBag },
  { label: "Needs", icon: Sparkles },
];

const avatarStyles: Record<string, string> = {
  rose: "avatar-rose",
  blue: "avatar-blue",
  gold: "avatar-gold",
  green: "avatar-green",
  violet: "avatar-violet",
  navy: "avatar-navy",
};

const kindMeta: Record<
  PostKind,
  { icon: typeof Users; className: string; caption: string }
> = {
  "Study partners": {
    icon: Users,
    className: "kind-study",
    caption: "Study together",
  },
  Tutoring: {
    icon: BookOpen,
    className: "kind-tutor",
    caption: "Learn from a peer",
  },
  Marketplace: {
    icon: ShoppingBag,
    className: "kind-market",
    caption: "Campus marketplace",
  },
  Needs: {
    icon: Sparkles,
    className: "kind-needs",
    caption: "Ask your campus",
  },
};

function Avatar({
  initials,
  color = "rose",
  size = "md",
}: {
  initials: string;
  color?: string;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span
      className={`avatar ${avatarStyles[color] ?? "avatar-rose"} avatar-${size}`}
    >
      {initials}
    </span>
  );
}

function App() {
  const [page, setPage] = useState<Page>("Home");
  const [posts, setPosts] = useState<Post[]>(() => {
    try {
      const stored = window.localStorage.getItem("campusly.posts");
      return stored ? (JSON.parse(stored) as Post[]) : initialPosts;
    } catch {
      return initialPosts;
    }
  });
  const [search, setSearch] = useState("");
  const [postKind, setPostKind] = useState<"All activity" | PostKind>(
    "All activity",
  );
  const [saved, setSaved] = useState<number[]>(() => {
    try {
      const stored = window.localStorage.getItem("campusly.saved");
      return stored ? (JSON.parse(stored) as number[]) : [];
    } catch {
      return [];
    }
  });
  const [composerOpen, setComposerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem("campusly.posts", JSON.stringify(posts));
    } catch {
      // Storage can be unavailable in private or restricted browser contexts.
    }
  }, [posts]);

  useEffect(() => {
    try {
      window.localStorage.setItem("campusly.saved", JSON.stringify(saved));
    } catch {
      // Storage can be unavailable in private or restricted browser contexts.
    }
  }, [saved]);

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const filteredPosts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return posts.filter((post) => {
      const matchesPage = page === "Saved" ? saved.includes(post.id) : true;
      const matchesKind =
        page === "Home" || page === "Saved"
          ? postKind === "All activity" || post.kind === postKind
          : page === "Study partners" ||
              page === "Tutoring" ||
              page === "Marketplace" ||
              page === "Needs"
            ? post.kind === page
            : true;
      const searchable =
        `${post.title} ${post.body} ${post.author} ${post.kind} ${post.tags.join(" ")}`.toLowerCase();
      return (
        matchesPage && matchesKind && (!query || searchable.includes(query))
      );
    });
  }, [page, postKind, posts, saved, search]);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  };

  const changePage = (nextPage: Page) => {
    setPage(nextPage);
    setPostKind("All activity");
    setSearch("");
  };

  const handlePost = (kind: PostKind, title: string, body: string) => {
    const post: Post = {
      id: Date.now(),
      kind,
      author: "Omar Faruk",
      initials: "OF",
      avatar: "navy",
      department: "Computer Science",
      year: "3rd year",
      time: "Just now",
      title,
      body,
      tags: [kind, "BRAC University"],
      replies: 0,
      accent: "mint",
      price: undefined,
    };
    setPosts((current) => [post, ...current]);
    setComposerOpen(false);
    changePage("Home");
    notify("Your post is live in the BRAC University community.");
  };

  const toggleSaved = (id: number) => {
    setSaved((current) =>
      current.includes(id)
        ? current.filter((savedId) => savedId !== id)
        : [...current, id],
    );
  };

  const pageTitle = page === "Home" ? "Your campus, closer." : page;

  return (
    <div className="app-frame">
      <aside className="sidebar">
        <button
          className="brand-lockup"
          type="button"
          onClick={() => changePage("Home")}
          aria-label="Campusly home"
        >
          <span className="brand-mark">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span className="brand-name">
            campusly<span>.</span>
          </span>
        </button>

        <button
          className="campus-switcher"
          type="button"
          onClick={() =>
            notify(
              "Campus switching is available after your university is verified.",
            )
          }
        >
          <span className="campus-crest">
            <GraduationCap size={19} />
          </span>
          <span className="campus-switcher-copy">
            <strong>BRAC University</strong>
            <small>Dhaka, Bangladesh</small>
          </span>
          <ChevronDown size={16} className="muted-icon" />
        </button>

        <div className="nav-section-label">YOUR CAMPUS</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navItems.map(({ label, icon: Icon }) => (
            <button
              className={`nav-link ${page === label || (page === "Saved" && label === "Home") ? "nav-link-active" : ""}`}
              key={label}
              onClick={() => changePage(label)}
              type="button"
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {label === "Tutoring" && <span className="nav-count">12</span>}
            </button>
          ))}
        </nav>

        <div className="nav-section-label nav-section-spaced">YOUR SPACE</div>
        <nav className="side-nav" aria-label="Your space">
          <button
            className={`nav-link ${page === "Inbox" ? "nav-link-active" : ""}`}
            onClick={() => changePage("Inbox")}
            type="button"
          >
            <MessageCircle size={18} strokeWidth={1.8} />
            <span>Messages</span>
            <span className="unread-dot" />
          </button>
          <button
            className={`nav-link ${page === "Saved" ? "nav-link-active" : ""}`}
            onClick={() => changePage("Saved")}
            type="button"
          >
            <Bookmark size={18} strokeWidth={1.8} />
            <span>Saved posts</span>
          </button>
          <button
            className={`nav-link ${page === "Profile" ? "nav-link-active" : ""}`}
            onClick={() => changePage("Profile")}
            type="button"
          >
            <BadgeCheck size={18} strokeWidth={1.8} />
            <span>My profile</span>
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="ambassador-mini">
            <span className="ambassador-spark">
              <Sparkles size={16} />
            </span>
            <strong>Make campus better</strong>
            <p>Share feedback with your campus ambassador.</p>
            <button type="button" onClick={() => changePage("Campus team")}>
              Meet your campus team <ArrowRight size={14} />
            </button>
          </div>
          <button
            className="profile-shortcut"
            type="button"
            onClick={() => changePage("Profile")}
          >
            <Avatar initials="OF" color="navy" />
            <span className="profile-shortcut-copy">
              <strong>Omar Faruk</strong>
              <small>Verified student</small>
            </span>
            <MoreHorizontal size={19} className="muted-icon" />
          </button>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="mobile-brand">
            <span className="brand-mark">
              <span />
              <span />
              <span />
              <span />
            </span>
            <span className="brand-name">
              campusly<span>.</span>
            </span>
          </div>
          <div className="top-search">
            <Search size={17} />
            <input
              ref={searchRef}
              aria-label="Search your campus"
              placeholder="Search people, posts, subjects..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                if (page !== "Home" && page !== "Saved") setPage("Home");
              }}
            />
            <kbd>⌘ K</kbd>
          </div>
          <div className="topbar-actions">
            <span className="campus-tag">
              <span className="status-dot" /> BRAC University{" "}
              <span className="preview-tag">LOCAL</span>
            </span>
            <div className="notification-wrap">
              <button
                className="icon-button notification-button"
                aria-label="Notifications"
                type="button"
                onClick={() => setNotificationsOpen((open) => !open)}
              >
                <Bell size={19} />
                <span className="notification-dot" />
              </button>
              {notificationsOpen && (
                <NotificationPopover
                  onClose={() => setNotificationsOpen(false)}
                />
              )}
            </div>
            <button
              className="top-avatar-button"
              aria-label="Open profile"
              type="button"
              onClick={() => changePage("Profile")}
            >
              <Avatar initials="OF" color="navy" size="sm" />
            </button>
          </div>
        </header>

        <main className="page-content">
          {page === "Home" ||
          page === "Saved" ||
          page === "Study partners" ||
          page === "Tutoring" ||
          page === "Marketplace" ||
          page === "Needs" ? (
            <CampusPage
              page={page}
              title={pageTitle}
              posts={filteredPosts}
              postKind={postKind}
              setPostKind={setPostKind}
              saved={saved}
              onSave={toggleSaved}
              onCompose={() => setComposerOpen(true)}
              onNotify={notify}
              showFilters={showFilters}
              setShowFilters={setShowFilters}
            />
          ) : page === "Profile" ? (
            <ProfilePage
              onNotify={notify}
              onCampusTeam={() => changePage("Campus team")}
              onJoinCampus={() => changePage("Join campus")}
            />
          ) : page === "Inbox" ? (
            <InboxPage onNotify={notify} />
          ) : page === "Admin panel" ? (
            <AdminPanel
              onNotify={notify}
              onBack={() => changePage("Campus team")}
            />
          ) : page === "Join campus" ? (
            <OnboardingPage
              onComplete={() => {
                changePage("Home");
                notify(
                  "Campus setup complete.",
                );
              }}
            />
          ) : (
            <CampusTeamPage
              onNotify={notify}
              onAdmin={() => changePage("Admin panel")}
            />
          )}
        </main>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {[
          { label: "Home" as Page, icon: House },
          { label: "Tutoring" as Page, icon: BookOpen },
          { label: "Marketplace" as Page, icon: ShoppingBag },
          { label: "Needs" as Page, icon: Sparkles },
          { label: "Profile" as Page, icon: BadgeCheck },
        ].map(({ label, icon: Icon }) => (
          <button
            className={page === label ? "mobile-nav-active" : ""}
            key={label}
            type="button"
            onClick={() => changePage(label)}
          >
            <Icon size={19} strokeWidth={1.8} />
            <span>{label === "Marketplace" ? "Market" : label}</span>
          </button>
        ))}
      </nav>

      {composerOpen && (
        <ComposerModal
          onClose={() => setComposerOpen(false)}
          onSubmit={handlePost}
        />
      )}
      {toast && (
        <div className="toast-message">
          <Check size={16} />
          {toast}
        </div>
      )}
    </div>
  );
}

function CampusPage({
  page,
  title,
  posts,
  postKind,
  setPostKind,
  saved,
  onSave,
  onCompose,
  onNotify,
  showFilters,
  setShowFilters,
}: {
  page: Page;
  title: string;
  posts: Post[];
  postKind: "All activity" | PostKind;
  setPostKind: (kind: "All activity" | PostKind) => void;
  saved: number[];
  onSave: (id: number) => void;
  onCompose: () => void;
  onNotify: (message: string) => void;
  showFilters: boolean;
  setShowFilters: (show: boolean) => void;
}) {
  const isFeed = page === "Home" || page === "Saved";
  const currentKind = page === "Saved" ? "Saved posts" : page;

  return (
    <div className="campus-layout">
      <section className="feed-column">
        {isFeed ? (
          <>
            <CampusHero />
            <div className="welcome-strip">
              <div className="welcome-copy">
                <span className="eyebrow">
                  <span className="status-dot" /> YOUR CAMPUS COMMUNITY
                </span>
                <h1>{page === "Saved" ? "Your saved posts" : title}</h1>
                <p>
                  {page === "Saved"
                    ? "A little collection of things you want to come back to."
                    : "Good things happen when campus comes together."}
                </p>
              </div>
              {page !== "Saved" && (
                <button
                  className="button button-primary hero-post-button"
                  onClick={onCompose}
                  type="button"
                >
                  <Plus size={17} /> Create a post
                </button>
              )}
            </div>
            {page !== "Saved" && <QuickStats />}
          </>
        ) : (
          <div className="section-heading">
            <div>
              <span className="eyebrow">
                <span className="status-dot" /> BRAC UNIVERSITY
              </span>
              <h1>{currentKind}</h1>
              <p>
                {kindMeta[page as PostKind].caption} with students on your
                campus.
              </p>
            </div>
            <button
              className="button button-primary"
              type="button"
              onClick={onCompose}
            >
              <Plus size={17} /> Post a{" "}
              {page === "Needs"
                ? "need"
                : page === "Study partners"
                  ? "request"
                  : page === "Tutoring"
                    ? "tutor offer"
                    : "listing"}
            </button>
          </div>
        )}

        {page !== "Saved" && (
          <FeatureRail
            onSelect={(kind) => setPostKind(kind)}
            onNotify={onNotify}
          />
        )}

        <div className="feed-controls">
          <div className="feed-tabs" role="tablist" aria-label="Feed category">
            {(
              [
                "All activity",
                "Study partners",
                "Tutoring",
                "Marketplace",
                "Needs",
              ] as const
            ).map((kind) => (
              <button
                aria-selected={postKind === kind}
                className={`feed-tab ${postKind === kind ? "feed-tab-active" : ""}`}
                key={kind}
                onClick={() => setPostKind(kind)}
                role="tab"
                type="button"
              >
                {kind === "All activity" ? "For you" : kind}
              </button>
            ))}
          </div>
          <button
            className={`filter-button ${showFilters ? "filter-button-active" : ""}`}
            type="button"
            onClick={() => setShowFilters(!showFilters)}
          >
            <SlidersHorizontal size={15} /> <span>Filters</span>
            <span className="filter-count">2</span>
          </button>
        </div>

        {showFilters && (
          <div className="filter-panel">
            <span className="filter-label">SORT BY</span>
            <button
              type="button"
              className="filter-option filter-option-selected"
              onClick={() => onNotify("Showing the newest posts first.")}
            >
              <Clock3 size={15} /> Most recent <Check size={14} />
            </button>
            <button
              type="button"
              className="filter-option"
              onClick={() => onNotify("Showing posts with the most replies.")}
            >
              <MessageCircle size={15} /> Most replies
            </button>
            <span className="filter-label filter-label-gap">CAMPUS</span>
            <span className="filter-campus">
              <MapPin size={14} /> BRAC University <Check size={14} />
            </span>
          </div>
        )}

        <div className="feed-list">
          {posts.length > 0 ? (
            posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                isSaved={saved.includes(post.id)}
                onSave={() => onSave(post.id)}
                onNotify={onNotify}
              />
            ))
          ) : (
            <div className="empty-feed">
              <span className="empty-icon">
                <Compass size={23} />
              </span>
              <h3>
                {page === "Saved"
                  ? "Nothing saved just yet"
                  : "No posts match this view"}
              </h3>
              <p>
                {page === "Saved"
                  ? "Tap the bookmark on a post to keep it here."
                  : "Try another category or start the conversation yourself."}
              </p>
              {page !== "Saved" && (
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={onCompose}
                >
                  <Plus size={16} /> Create a post
                </button>
              )}
            </div>
          )}
          {posts.length > 0 && (
            <button
              className="load-more"
              type="button"
              onClick={() => onNotify("You're all caught up for now.")}
            >
              You're all caught up <Sparkles size={14} />
            </button>
          )}
        </div>
      </section>
      <aside className="right-rail">
        <CampusPulse onNotify={onNotify} />
        <StudyCircle onNotify={onNotify} />
        <SafetyNote />
        <p className="footer-note">
          Made for students, by students <span>·</span> Dhaka, Bangladesh
        </p>
      </aside>
    </div>
  );
}

function CampusHero() {
  return (
    <div className="campus-hero">
      <div className="hero-texture" />
      <div className="hero-topline">
        <span className="hero-live">
          <span /> YOUR CAMPUS, RIGHT NOW
        </span>
        <span className="hero-date">MONDAY, DECEMBER 28</span>
      </div>
      <div className="hero-bottom">
        <div>
          <span className="hero-campus-name">
            <GraduationCap size={15} /> BRAC UNIVERSITY <span>·</span> DHAKA
          </span>
          <strong>
            Find your people.
            <br />
            Make this semester count.
          </strong>
          <span className="hero-subtitle">
            A better campus starts with a hello.
          </span>
        </div>
        <div className="hero-illustration" aria-hidden="true">
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <div className="hero-book">
            <BookOpen size={45} strokeWidth={1.3} />
          </div>
          <span className="hero-spark hero-spark-one">✳</span>
          <span className="hero-spark hero-spark-two">✦</span>
        </div>
      </div>
      <div className="hero-wave" />
    </div>
  );
}

function QuickStats() {
  return (
    <div className="quick-stats">
      <div className="stat-item">
        <span className="stat-icon stat-green">
          <Users size={16} />
        </span>
        <span>
          <strong>1,284</strong>
          <small>verified students</small>
        </span>
      </div>
      <span className="stat-divider" />
      <div className="stat-item">
        <span className="stat-icon stat-peach">
          <MessageSquareText size={16} />
        </span>
        <span>
          <strong>36</strong>
          <small>new this week</small>
        </span>
      </div>
      <span className="stat-divider" />
      <div className="stat-item">
        <span className="stat-icon stat-lilac">
          <Handshake size={16} />
        </span>
        <span>
          <strong>92%</strong>
          <small>posts get a reply</small>
        </span>
      </div>
      <div className="stat-footnote">
        <span className="status-dot" /> Your campus is active
      </div>
    </div>
  );
}

function FeatureRail({
  onSelect,
  onNotify,
}: {
  onSelect: (kind: "All activity" | PostKind) => void;
  onNotify: (message: string) => void;
}) {
  const features: {
    kind: PostKind;
    title: string;
    subtitle: string;
    icon: typeof Users;
    className: string;
  }[] = [
    {
      kind: "Study partners",
      title: "Study together",
      subtitle: "Find your study circle",
      icon: Users,
      className: "feature-study",
    },
    {
      kind: "Tutoring",
      title: "Peer tutoring",
      subtitle: "Learn from each other",
      icon: BookOpen,
      className: "feature-tutor",
    },
    {
      kind: "Marketplace",
      title: "Campus finds",
      subtitle: "Buy, sell or swap",
      icon: ShoppingBag,
      className: "feature-market",
    },
    {
      kind: "Needs",
      title: "Need something?",
      subtitle: "Ask your community",
      icon: Sparkles,
      className: "feature-needs",
    },
  ];
  return (
    <div className="feature-rail">
      <div className="feature-rail-heading">
        <div>
          <strong>What brings you here?</strong>
          <span>Find a little help, or lend a hand.</span>
        </div>
        <button
          type="button"
          onClick={() => onNotify("All Phase 1 campus spaces are right here.")}
        >
          Explore all <ArrowRight size={14} />
        </button>
      </div>
      <div className="feature-cards">
        {features.map(({ kind, title, subtitle, icon: Icon, className }) => (
          <button
            className={`feature-card ${className}`}
            key={kind}
            type="button"
            onClick={() => onSelect(kind)}
          >
            <span className="feature-icon">
              <Icon size={18} />
            </span>
            <strong>{title}</strong>
            <small>{subtitle}</small>
            <ChevronRight className="feature-arrow" size={15} />
          </button>
        ))}
      </div>
    </div>
  );
}

function PostCard({
  post,
  isSaved,
  onSave,
  onNotify,
}: {
  post: Post;
  isSaved: boolean;
  onSave: () => void;
  onNotify: (message: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [sold, setSold] = useState(false);
  const [solved, setSolved] = useState(false);
  const meta = kindMeta[post.kind];
  const KindIcon = meta.icon;
  return (
    <article className="post-card">
      <div className="post-topline">
        <div className="post-kind-pills">
          <span className={`kind-pill ${meta.className}`}>
            <KindIcon size={13} /> {post.kind}
          </span>
          {sold && <span className="kind-pill kind-sold">Sold</span>}
          {solved && <span className="kind-pill kind-solved">Solved</span>}
        </div>
        <div className="post-menu-wrap">
          <button
            className="icon-button post-menu-button"
            aria-label="More post options"
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <MoreHorizontal size={19} />
          </button>
          {menuOpen && (
            <div className="post-menu">
              <button
                type="button"
                onClick={() => {
                  onSave();
                  setMenuOpen(false);
                  onNotify(
                    isSaved ? "Removed from saved posts." : "Saved for later.",
                  );
                }}
              >
                <Bookmark size={14} />
                {isSaved ? "Unsave post" : "Save post"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onNotify(
                    "Report submitted to the campus moderation queue.",
                  );
                }}
              >
                <ShieldAlert size={14} />
                Report post
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onNotify(
                    "Student block has been added.",
                  );
                }}
              >
                <X size={14} />
                Block student
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="post-author-row">
        <Avatar initials={post.initials} color={post.avatar} />
        <div className="author-details">
          <strong>
            {post.author}
            <BadgeCheck size={14} className="verified-check" />
          </strong>
          <span>
            {post.department} <span>·</span> {post.year}
          </span>
        </div>
        <time>{post.time}</time>
      </div>
      <h2 className="post-title">{post.title}</h2>
      <p className="post-body">{post.body}</p>
      {post.kind === "Marketplace" && (
        <div className={`listing-strip listing-${post.accent}`}>
          <span className="listing-art">
            <BookOpen size={28} />
          </span>
          <span className="listing-copy">
            <small>STUDENT LISTING</small>
            <strong>{post.price ?? "Price negotiable"}</strong>
          </span>
          <span className="listing-condition">Good condition</span>
        </div>
      )}
      {post.kind === "Tutoring" && post.price && (
        <div className="tutor-rate">
          <span className="rate-icon">
            <GraduationCap size={16} />
          </span>
          <span>
            <small>PEER SESSION</small>
            <strong>{post.price}</strong>
          </span>
          <span className="rate-note">First chat is free</span>
        </div>
      )}
      <div className="post-tags">
        {post.tags.map((tag) => (
          <span key={tag}>#{tag.replaceAll(" ", "")}</span>
        ))}
      </div>
      <div className="post-footer">
        <button
          className="post-replies"
          type="button"
          onClick={() =>
            onNotify(`Opening ${post.replies} replies for this post.`)
          }
        >
          <MessageCircle size={16} />
          <strong>{post.replies}</strong> replies <span>·</span> Join the
          conversation
        </button>
        <button
          className={`save-action ${isSaved ? "save-action-active" : ""}`}
          type="button"
          onClick={() => {
            onSave();
            onNotify(
              isSaved ? "Removed from saved posts." : "Saved for later.",
            );
          }}
          aria-label={isSaved ? "Unsave post" : "Save post"}
        >
          <Bookmark size={17} fill={isSaved ? "currentColor" : "none"} />
        </button>
        {post.author === "Omar Faruk" &&
          post.kind === "Marketplace" &&
          !sold && (
            <button
              className="post-status-action"
              type="button"
              onClick={() => {
                setSold(true);
                onNotify("Listing marked as sold.");
              }}
            >
              Mark sold
            </button>
          )}
        {post.author === "Omar Faruk" && post.kind === "Needs" && !solved && (
          <button
            className="post-status-action"
            type="button"
            onClick={() => {
              setSolved(true);
              onNotify("Need marked as solved.");
            }}
          >
            Mark solved
          </button>
        )}
        <button
          className="reply-action"
          type="button"
          onClick={() =>
            onNotify(
              post.kind === "Study partners"
                ? "Join request sent to the study group."
                : post.kind === "Tutoring"
                  ? "Tutoring request sent to the student."
                  : post.kind === "Marketplace"
                    ? "Conversation started with the seller."
                    : "Reply started for this post.",
            )
          }
        >
          <MessageCircle size={15} />
          {post.kind === "Study partners"
            ? "Join group"
            : post.kind === "Tutoring"
              ? "Request session"
              : post.kind === "Marketplace"
                ? "Ask about item"
                : "I can help"}
        </button>
      </div>
    </article>
  );
}

function CampusPulse({ onNotify }: { onNotify: (message: string) => void }) {
  return (
    <section className="rail-card pulse-card">
      <div className="rail-card-heading">
        <span className="rail-heading-icon pulse-heading-icon">
          <Sparkles size={16} />
        </span>
        <strong>Campus pulse</strong>
        <button
          className="text-icon-button"
          type="button"
          onClick={() => onNotify("Campus activity updates are refreshed.")}
        >
          <ArrowRight size={15} />
        </button>
      </div>
      <p className="rail-intro">Little things happening around you.</p>
      <div className="pulse-item">
        <span className="pulse-marker pulse-marker-green" />
        <div>
          <strong>Study circle forming</strong>
          <p>5 students are looking for a calculus group</p>
          <small>15 min ago</small>
        </div>
      </div>
      <div className="pulse-item">
        <span className="pulse-marker pulse-marker-peach" />
        <div>
          <strong>Books finding new homes</strong>
          <p>8 listings added to the marketplace today</p>
          <small>Today</small>
        </div>
      </div>
      <div className="pulse-item">
        <span className="pulse-marker pulse-marker-lilac" />
        <div>
          <strong>Welcome, freshers!</strong>
          <p>Your campus community is growing</p>
          <small>This week</small>
        </div>
      </div>
      <button
        className="rail-link"
        type="button"
        onClick={() => onNotify("Campus notices are coming soon.")}
      >
        See campus updates <ArrowRight size={14} />
      </button>
    </section>
  );
}

function StudyCircle({ onNotify }: { onNotify: (message: string) => void }) {
  return (
    <section className="rail-card circle-card">
      <div className="rail-card-heading">
        <span className="rail-heading-icon circle-heading-icon">
          <Users size={16} />
        </span>
        <strong>Find your study circle</strong>
      </div>
      <p className="rail-intro">
        Students in your department are studying together this week.
      </p>
      <div className="circle-members">
        <Avatar initials="FA" color="blue" size="sm" />
        <Avatar initials="NJ" color="rose" size="sm" />
        <Avatar initials="MS" color="gold" size="sm" />
        <Avatar initials="+4" color="violet" size="sm" />
        <span>7 students</span>
      </div>
      <button
        className="button button-outline circle-join"
        type="button"
        onClick={() =>
          onNotify("Request sent! The study group will see your interest.")
        }
      >
        Explore study groups <ArrowRight size={15} />
      </button>
    </section>
  );
}

function SafetyNote() {
  return (
    <div className="safety-note">
      <span className="safety-icon">
        <Shield size={16} />
      </span>
      <div>
        <strong>A community built on trust</strong>
        <p>
          Every student is verified. See something concerning? Report it and our
          campus team will review it.
        </p>
        <span>
          <LockKeyhole size={12} /> Your safety comes first
        </span>
      </div>
    </div>
  );
}

function NotificationPopover({ onClose }: { onClose: () => void }) {
  return (
    <div className="notification-popover">
      <div className="popover-heading">
        <strong>Notifications</strong>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close notifications"
        >
          <X size={16} />
        </button>
      </div>
      <div className="notification-item">
        <span className="notice-icon notice-green">
          <MessageCircle size={15} />
        </span>
        <p>
          <strong>Nusrat</strong> replied to a study group post.
          <small>12 minutes ago</small>
        </p>
        <span className="notice-unread" />
      </div>
      <div className="notification-item">
        <span className="notice-icon notice-peach">
          <Bookmark size={15} />
        </span>
        <p>
          Your tutoring request got <strong>3 new replies</strong>.
          <small>1 hour ago</small>
        </p>
      </div>
      <button className="notifications-footer" type="button" onClick={onClose}>
        You're all caught up <CheckCheck size={14} />
      </button>
    </div>
  );
}

function ComposerModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (kind: PostKind, title: string, body: string) => void;
}) {
  const [kind, setKind] = useState<PostKind>("Study partners");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [detail, setDetail] = useState("");
  const [date, setDate] = useState("");
  const [price, setPrice] = useState("");
  const [photoName, setPhotoName] = useState("");
  const canPost = title.trim().length > 3 && body.trim().length > 9;
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (canPost) {
      const contextValue = [detail.trim(), date].filter(Boolean).join(" · ");
      const context = contextValue ? `Details: ${contextValue}` : "";
      const listingPrice = price.trim()
        ? `Price or rate: ৳ ${price.trim()}`
        : "";
      const photo = photoName ? `Photo selected: ${photoName}` : "";
      onSubmit(
        kind,
        title.trim(),
        [body.trim(), context, listingPrice, photo]
          .filter(Boolean)
          .join("\n\n"),
      );
    }
  };
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="composer-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="composer-title"
      >
        <div className="modal-top">
          <div>
            <span className="eyebrow">YOUR BRAC COMMUNITY</span>
            <h2 id="composer-title">Start a conversation</h2>
            <p>Good things start with asking.</p>
          </div>
          <button
            className="icon-button"
            type="button"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={19} />
          </button>
        </div>
        <form onSubmit={submit}>
          <label className="form-label">What would you like to post?</label>
          <div className="kind-select-grid">
            {(
              ["Study partners", "Tutoring", "Marketplace", "Needs"] as const
            ).map((option) => {
              const Icon = kindMeta[option].icon;
              return (
                <button
                  className={`kind-select ${kind === option ? "kind-select-active" : ""}`}
                  key={option}
                  type="button"
                  onClick={() => setKind(option)}
                >
                  <Icon size={16} />
                  {option}
                  {kind === option && <Check size={14} />}
                </button>
              );
            })}
          </div>
          {kind === "Study partners" && (
            <div className="composer-extra-grid">
              <label>
                <span>
                  <BookOpen size={13} /> Subject or course
                </span>
                <input
                  className="form-input"
                  placeholder="e.g. Data structures"
                  value={detail}
                  onChange={(event) => setDetail(event.target.value)}
                />
              </label>
              <label>
                <span>
                  <CalendarDays size={13} /> Target date
                </span>
                <input
                  className="form-input"
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </label>
            </div>
          )}
          {kind === "Tutoring" && (
            <div className="composer-extra-grid">
              <label>
                <span>
                  <BookOpen size={13} /> Subject
                </span>
                <input
                  className="form-input"
                  placeholder="e.g. Intro statistics"
                  value={detail}
                  onChange={(event) => setDetail(event.target.value)}
                />
              </label>
              <label>
                <span>
                  <span className="taka-symbol">৳</span> Fee per hour
                </span>
                <input
                  className="form-input"
                  type="number"
                  min="0"
                  placeholder="300"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                />
              </label>
            </div>
          )}
          {kind === "Marketplace" && (
            <div className="composer-extra-grid">
              <label>
                <span>
                  <span className="taka-symbol">৳</span> Asking price
                </span>
                <input
                  className="form-input"
                  type="number"
                  min="0"
                  placeholder="Price or 0 for exchange"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                />
              </label>
              <div className="photo-upload">
                <span>
                  <Camera size={13} /> Add a photo
                </span>
                <label className="photo-upload-button">
                  <Camera size={14} />
                  {photoName || "Choose image"}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) =>
                      setPhotoName(event.target.files?.[0]?.name ?? "")
                    }
                  />
                </label>
              </div>
            </div>
          )}
          {kind === "Needs" && (
            <label className="composer-extra-single">
              <span>
                <Clock3 size={13} /> When do you need it?
              </span>
              <select
                className="form-input"
                value={detail}
                onChange={(event) => setDetail(event.target.value)}
              >
                <option value="">Choose a timeframe</option>
                <option>Today</option>
                <option>This week</option>
                <option>Whenever available</option>
              </select>
            </label>
          )}
          <label className="form-label" htmlFor="post-title">
            A short title
          </label>
          <input
            id="post-title"
            className="form-input"
            placeholder="What are you looking for?"
            maxLength={90}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
          <label className="form-label" htmlFor="post-body">
            Add a little detail
          </label>
          <textarea
            id="post-body"
            className="form-input form-textarea"
            placeholder="Share the details your campus community should know..."
            rows={4}
            maxLength={500}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
          {kind === "Study partners" && (
            <div className="guideline-note">
              <Shield size={15} />
              <span>
                Study together and learn together. Assignment help is
                collaborative — not paid work done for someone else.
              </span>
            </div>
          )}
          <div className="modal-bottom">
            <span>
              <BadgeCheck size={14} /> Posting as verified student
            </span>
            <button
              className="button button-primary"
              disabled={!canPost}
              type="submit"
            >
              <Send size={15} /> Share with campus
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function InboxPage({ onNotify }: { onNotify: (message: string) => void }) {
  const [selectedName, setSelectedName] = useState("Nusrat Jahan");
  const [conversationSearch, setConversationSearch] = useState("");
  const [messageDraft, setMessageDraft] = useState("");
  const [messages, setMessages] = useState([
    { id: 1, mine: false, text: "Hey Omar! Saw you're looking for an algorithms study group. I'm putting together a small one for midterms.", time: "11:42 AM" },
    { id: 2, mine: true, text: "That's exactly what I need. What days were you thinking?", time: "11:46 AM" },
    { id: 3, mine: false, text: "That works! Library at 3? We can start with graph traversal.", time: "11:48 AM" },
  ]);
  const conversations = [
    {
      initials: "NJ",
      color: "rose",
      name: "Nusrat Jahan",
      preview: "That works! Library at 3?",
      time: "2m",
      active: true,
      subject: "Algorithms study group",
    },
    {
      initials: "RA",
      color: "blue",
      name: "Rafi Ahmed",
      preview: "Is the book still available?",
      time: "1h",
      active: false,
      subject: "Calculus textbook",
    },
    {
      initials: "SR",
      color: "gold",
      name: "Sadia Rahman",
      preview: "I can share a few practice sets",
      time: "3h",
      active: false,
      subject: "Statistics tutoring",
    },
  ];
  const selected = conversations.find(
    (conversation) => conversation.name === selectedName,
  ) ?? conversations[0];
  return (
    <div className="subpage">
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            <span className="status-dot" /> YOUR CAMPUS, YOUR PEOPLE
          </span>
          <h1>Messages</h1>
          <p>One conversation can make someone's day.</p>
        </div>
        <button
          className="button button-outline"
          type="button"
          onClick={() =>
            onNotify("New conversations start from a post or student profile.")
          }
        >
          <Plus size={16} /> New message
        </button>
      </div>
      <div className="inbox-layout">
        <aside className="conversation-list">
          <div className="conversation-search">
            <Search size={15} />
            <input
              placeholder="Find a conversation"
              value={conversationSearch}
              onChange={(event) => setConversationSearch(event.target.value)}
            />
          </div>
          {conversations
            .filter((conversation) =>
              `${conversation.name} ${conversation.preview} ${conversation.subject}`
                .toLowerCase()
                .includes(conversationSearch.trim().toLowerCase()),
            )
            .map((conversation) => (
            <button
              className={`conversation-row ${selectedName === conversation.name ? "conversation-active" : ""}`}
              key={conversation.name}
              type="button"
              onClick={() => setSelectedName(conversation.name)}
            >
              <Avatar
                initials={conversation.initials}
                color={conversation.color}
              />
              <span className="conversation-copy">
                <strong>{conversation.name}</strong>
                <small>{conversation.preview}</small>
                <em>{conversation.subject}</em>
              </span>
              <time>{conversation.time}</time>
            </button>
          ))}
        </aside>
        <section className="chat-panel">
          <div className="chat-header">
            <Avatar initials={selected.initials} color={selected.color} />
            <div>
              <strong>
                {selected.name} <BadgeCheck size={14} />
              </strong>
              <span>Computer Science · 3rd year</span>
            </div>
            <span className="chat-safety">
              <LockKeyhole size={13} /> Private conversation
            </span>
            <button
              className="icon-button"
              type="button"
              onClick={() =>
                onNotify(
                  "Conversation safety options: report or block this student.",
                )
              }
              aria-label="Conversation safety options"
            >
              <Shield size={17} />
            </button>
          </div>
          <div className="chat-context">
            <Users size={15} />
            <span>
              Started from <strong>{selected.subject}</strong>
            </span>
            <button
              type="button"
              onClick={() => onNotify("Opening the study group post.")}
            >
              View post
            </button>
          </div>
          <div className="chat-messages">
            <span className="chat-date">TODAY, 11:42 AM</span>
            {messages.map((message) => (
              <div
                className={`chat-bubble ${message.mine ? "bubble-mine" : "bubble-theirs"}`}
                key={message.id}
              >
                {message.text}
                <small>
                  {message.time}
                  {message.mine && <CheckCheck size={12} />}
                </small>
              </div>
            ))}
          </div>
          <form
            className="chat-input"
            onSubmit={(event) => {
              event.preventDefault();
              const text = messageDraft.trim();
              if (!text) return;
              setMessages((current) => [
                ...current,
                {
                  id: Date.now(),
                  mine: true,
                  text,
                  time: new Intl.DateTimeFormat("en-BD", {
                    hour: "numeric",
                    minute: "2-digit",
                  }).format(new Date()),
                },
              ]);
              setMessageDraft("");
              onNotify(`Message sent to ${selected.name}.`);
            }}
          >
            <button
              type="button"
              className="icon-button"
              onClick={() =>
                onNotify(
                  "Attachments can be added when messaging is connected.",
                )
              }
              aria-label="Add attachment"
            >
              <Plus size={18} />
            </button>
            <input
              placeholder="Write a kind message..."
              aria-label="Write a message"
              value={messageDraft}
              onChange={(event) => setMessageDraft(event.target.value)}
            />
            <button
              className="send-button"
              type="submit"
              aria-label="Send message"
            >
              <Send size={16} />
            </button>
          </form>
          <p className="chat-guideline">
            <Shield size={12} /> Keep it kind. You can block or report a
            conversation at any time.
          </p>
        </section>
      </div>
    </div>
  );
}

function OnboardingPage({ onComplete }: { onComplete: () => void }) {
  const [step, setStep] = useState(1);
  const [university, setUniversity] = useState("BRAC University");
  const [method, setMethod] = useState<"email" | "id">("email");
  const [documentName, setDocumentName] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("");
  const [year, setYear] = useState("");
  const [verificationEmail, setVerificationEmail] = useState("");

  const canContinue =
    step === 1
      ? name.trim().length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      : step === 2
        ? department.trim().length > 1 && year !== ""
        : method === "email"
          ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(verificationEmail)
          : documentName !== "";
  return (
    <div className="onboarding-wrap">
      <button
        className="onboarding-back"
        type="button"
        onClick={() => setStep(Math.max(1, step - 1))}
      >
        <ArrowRight size={14} /> Back
      </button>
      <section className="onboarding-card">
        <div className="onboarding-brand">
          <span className="brand-mark">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span className="brand-name">
            campusly<span>.</span>
          </span>
        </div>
        <span className="eyebrow">
          <span className="status-dot" /> STEP {step} OF 3 · CAMPUS SETUP
        </span>
        <h1>
          {step === 1
            ? "First, a little about you."
            : step === 2
              ? "Choose your campus."
              : "Let's verify you're a student."}
        </h1>
        <p className="onboarding-lede">
          {step === 1
            ? "Create your student account to join a community that feels like yours."
            : step === 2
              ? "Your campus is your home here. You can only join one verified university community."
              : "University email is quickest. If you don't have one, a student ID works too."}
        </p>
        <div className="onboarding-progress">
          <span className={step >= 1 ? "progress-done" : ""} />
          <span className={step >= 2 ? "progress-done" : ""} />
          <span className={step >= 3 ? "progress-done" : ""} />
        </div>
        {step === 1 && (
          <div className="onboarding-fields">
            <label>
              Your name
              <input
                className="form-input"
                placeholder="e.g. Omar Faruk"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label>
              University email
              <input
                className="form-input"
                type="email"
                placeholder="you@university.edu.bd"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <p className="onboarding-help">
              <LockKeyhole size={13} /> Your email is only used to verify your
              campus membership.
            </p>
          </div>
        )}
        {step === 2 && (
          <div className="onboarding-fields">
            <label>
              University
              <select
                className="form-input"
                value={university}
                onChange={(event) => setUniversity(event.target.value)}
              >
                <option>BRAC University</option>
                <option>North South University</option>
                <option>Independent University, Bangladesh</option>
              </select>
            </label>
            <div className="onboarding-field-row">
              <label>
                Department
                <input
                  className="form-input"
                  placeholder="e.g. Computer Science"
                  value={department}
                  onChange={(event) => setDepartment(event.target.value)}
                />
              </label>
              <label>
                Year
                <select
                  className="form-input"
                  value={year}
                  onChange={(event) => setYear(event.target.value)}
                >
                  <option value="" disabled>
                    Choose year
                  </option>
                  <option>1st year</option>
                  <option>2nd year</option>
                  <option>3rd year</option>
                  <option>4th year</option>
                  <option>Graduate</option>
                </select>
              </label>
            </div>
            <p className="onboarding-help">
              <MapPin size={13} /> Phase 1 starts with selected private
              university campuses.
            </p>
          </div>
        )}
        {step === 3 && (
          <div className="onboarding-fields">
            <div className="verification-methods">
              <button
                className={
                  method === "email" ? "verification-method-active" : ""
                }
                type="button"
                onClick={() => setMethod("email")}
              >
                <Mail size={16} />
                <span>
                  <strong>University email</strong>
                  <small>Get a verification code</small>
                </span>
                <span className="method-radio" />
              </button>
              <button
                className={method === "id" ? "verification-method-active" : ""}
                type="button"
                onClick={() => setMethod("id")}
              >
                <BadgeCheck size={16} />
                <span>
                  <strong>Student ID</strong>
                  <small>Review by campus team</small>
                </span>
                <span className="method-radio" />
              </button>
            </div>
            {method === "email" ? (
              <label>
                Student email address
                <input
                  className="form-input"
                  type="email"
                  placeholder={`you@${university === "BRAC University" ? "bracu.ac.bd" : "university.edu.bd"}`}
                  value={verificationEmail}
                  onChange={(event) => setVerificationEmail(event.target.value)}
                />
              </label>
            ) : (
              <label>
                Upload student ID or enrollment proof
                <label className="photo-upload-button verification-upload">
                  <Camera size={14} />
                  {documentName || "Choose a file"}
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(event) =>
                      setDocumentName(event.target.files?.[0]?.name ?? "")
                    }
                  />
                </label>
              </label>
            )}
            <p className="onboarding-help">
              <Shield size={13} /> Your profile and posts stay inside your
              verified campus community.
            </p>
          </div>
        )}
        <div className="onboarding-footer">
          <span>
            <LockKeyhole size={13} /> Student details are kept private.
          </span>
          <button
            className="button button-primary"
            type="button"
            disabled={!canContinue}
            onClick={() => (step < 3 ? setStep(step + 1) : onComplete())}
          >
            {step < 3 ? "Continue" : "Complete setup"} <ArrowRight size={15} />
          </button>
        </div>
      </section>
    </div>
  );
}

function CampusTeamPage({
  onNotify,
  onAdmin,
}: {
  onNotify: (message: string) => void;
  onAdmin: () => void;
}) {
  return (
    <div className="subpage">
      <div className="section-heading">
        <div>
          <span className="eyebrow">
            <span className="status-dot" /> HERE FOR YOUR CAMPUS
          </span>
          <h1>Campus team</h1>
          <p>Real students helping make BRAC a better place to connect.</p>
        </div>
        <button
          className="button button-outline"
          type="button"
          onClick={() =>
            onNotify(
              "Feedback form opened.",
            )
          }
        >
          <MessageCircle size={16} /> Share feedback
        </button>
      </div>
      <div className="team-banner">
        <span className="team-banner-icon">
          <Sparkles size={22} />
        </span>
        <div>
          <strong>A community works when we look out for one another.</strong>
          <p>
            Reach out to your campus ambassadors for help getting started,
            sharing feedback or flagging a concern.
          </p>
        </div>
        <div className="team-banner-actions">
          <button
            type="button"
            onClick={() =>
              onNotify(
                "Invite link copied for campus classmates.",
              )
            }
          >
            <Users size={14} /> Invite classmates
          </button>
          <button
            type="button"
            onClick={() =>
              onNotify(
                "Campus notice composer opened.",
              )
            }
          >
            <MessageSquareText size={14} /> Post a notice
          </button>
        </div>
      </div>
      <div className="team-grid">
        <section className="team-card">
          <div className="team-card-top">
            <Avatar initials="FA" color="blue" size="lg" />
            <span className="team-role">
              <BadgeCheck size={13} /> CAMPUS AMBASSADOR
            </span>
          </div>
          <h2>Farhan Ahmed</h2>
          <p>Business Administration · 4th year</p>
          <div className="team-bio">
            “I want every student to find their people here. Message me if you
            have an idea or need a hand.”
          </div>
          <button
            className="button button-outline team-contact"
            type="button"
            onClick={() => onNotify("Opening a message to Farhan Ahmed.")}
          >
            <MessageCircle size={15} /> Say hello
          </button>
        </section>
        <section className="team-card">
          <div className="team-card-top">
            <Avatar initials="MS" color="gold" size="lg" />
            <span className="team-role team-role-moderator">
              <Shield size={13} /> COMMUNITY MODERATOR
            </span>
          </div>
          <h2>Maliha Sultana</h2>
          <p>Computer Science · 3rd year</p>
          <div className="team-bio">
            “Your safety matters. I help review reports and keep this space
            welcoming for everyone.”
          </div>
          <button
            className="button button-outline team-contact"
            type="button"
            onClick={() =>
              onNotify("Opening a message to the community moderator.")
            }
          >
            <ShieldAlert size={15} /> Contact moderator
          </button>
        </section>
      </div>
      <div className="team-admin-preview">
        <div className="admin-icon">
          <BriefcaseBusiness size={18} />
        </div>
        <div>
          <strong>Campus ambassador workspace</strong>
          <p>
            Review reports, support student verification and share campus
            notices.
          </p>
        </div>
        <button
          className="button button-primary"
          type="button"
          onClick={onAdmin}
        >
          Preview tools <ArrowRight size={15} />
        </button>
      </div>
      <div className="community-rules">
        <Shield size={18} />
        <div>
          <strong>Help keep this community thoughtful</strong>
          <p>
            Be kind. Respect privacy. Study together, never sell completed
            assignment work. Report behavior that makes campus feel less safe.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNotify("Community guidelines opened.")}
        >
          Community guidelines <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}

function AdminPanel({
  onNotify,
  onBack,
}: {
  onNotify: (message: string) => void;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<"Reports" | "Verifications" | "Universities">(
    "Reports",
  );
  const [reports, setReports] = useState([
    {
      id: 1,
      title: "Unkind or disrespectful content",
      detail: "Reported on a study group post",
      by: "Anonymous student",
      time: "12 min ago",
      status: "Needs review",
    },
    {
      id: 2,
      title: "Listing may be misleading",
      detail: "Reported on a marketplace listing",
      by: "Anonymous student",
      time: "1 hr ago",
      status: "Needs review",
    },
    {
      id: 3,
      title: "Spam or unrelated content",
      detail: "Reported on a needs-board post",
      by: "Anonymous student",
      time: "3 hrs ago",
      status: "In review",
    },
  ]);
  const [students, setStudents] = useState([
    {
      id: 1,
      name: "Mahin Chowdhury",
      initials: "MC",
      department: "Economics · 2nd year",
      email: "mahin.c@bracu.ac.bd",
    },
    {
      id: 2,
      name: "Nabila Islam",
      initials: "NI",
      department: "Architecture · 1st year",
      email: "nabila.i@bracu.ac.bd",
    },
    {
      id: 3,
      name: "Adnan Karim",
      initials: "AK",
      department: "Business · 3rd year",
      email: "adnan.k@bracu.ac.bd",
    },
  ]);
  const reviewCount = reports.filter(
    (report) => report.status !== "Resolved",
  ).length;
  return (
    <div className="subpage">
      <div className="section-heading admin-heading">
        <div>
          <span className="eyebrow">
            <span className="status-dot" /> CAMPUS TEAM WORKSPACE
          </span>
          <h1>Community dashboard</h1>
          <p>Keep your campus welcoming, helpful and safe.</p>
        </div>
        <button
          className="button button-outline"
          type="button"
          onClick={onBack}
        >
          Back to campus team
        </button>
      </div>
      <div className="admin-demo-notice">
        <ShieldAlert size={16} />
        <span>
          <strong>Local moderation workspace.</strong> Connect Supabase staff
          authentication before publishing actions to real students.
        </span>
      </div>
      <div className="admin-stats">
        <div>
          <span className="admin-stat-icon admin-green">
            <Users size={16} />
          </span>
          <small>VERIFIED STUDENTS</small>
          <strong>1,284</strong>
          <em>Across 2 campuses</em>
        </div>
        <div>
          <span className="admin-stat-icon admin-gold">
            <BadgeCheck size={16} />
          </span>
          <small>AWAITING REVIEW</small>
          <strong>{students.length}</strong>
          <em>Student verification</em>
        </div>
        <div>
          <span className="admin-stat-icon admin-peach">
            <ShieldAlert size={16} />
          </span>
          <small>OPEN REPORTS</small>
          <strong>{reviewCount}</strong>
          <em>Review promptly</em>
        </div>
        <div>
          <span className="admin-stat-icon admin-lilac">
            <MessageSquareText size={16} />
          </span>
          <small>REPLIED POSTS</small>
          <strong>92%</strong>
          <em>This semester</em>
        </div>
      </div>
      <div className="admin-workspace">
        <div
          className="admin-tabs"
          role="tablist"
          aria-label="Moderation workspace"
        >
          {(["Reports", "Verifications", "Universities"] as const).map(
            (value) => (
              <button
                className={tab === value ? "admin-tab-active" : ""}
                role="tab"
                aria-selected={tab === value}
                key={value}
                type="button"
                onClick={() => setTab(value)}
              >
                {value}
                {value === "Reports" && reviewCount > 0 && (
                  <span>{reviewCount}</span>
                )}
              </button>
            ),
          )}
        </div>
        {tab === "Reports" && (
          <div className="admin-list">
            <div className="admin-list-heading">
              <div>
                <strong>Safety reports</strong>
                <span>Review community flags and take action.</span>
              </div>
              <span className="admin-updated">
                <Clock3 size={13} /> Updated just now
              </span>
            </div>
            {reports.map((report) => (
              <div className="admin-row" key={report.id}>
                <span
                  className={`report-status ${report.status === "Resolved" ? "report-done" : ""}`}
                >
                  <ShieldAlert size={15} />
                </span>
                <div className="admin-row-copy">
                  <strong>{report.title}</strong>
                  <span>{report.detail}</span>
                  <small>
                    {report.by} <i>·</i> {report.time}
                  </small>
                </div>
                <span
                  className={`status-label ${report.status === "Resolved" ? "status-resolved" : ""}`}
                >
                  {report.status}
                </span>
                <button
                  className="button button-outline admin-action"
                  type="button"
                  disabled={report.status === "Resolved"}
                  onClick={() => {
                    setReports((items) =>
                      items.map((item) =>
                        item.id === report.id
                          ? { ...item, status: "Resolved" }
                          : item,
                      ),
                    );
                    onNotify("Report marked as resolved in the demo.");
                  }}
                >
                  {report.status === "Resolved" ? (
                    <Check size={14} />
                  ) : (
                    "Resolve"
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
        {tab === "Verifications" && (
          <div className="admin-list">
            <div className="admin-list-heading">
              <div>
                <strong>Student verification queue</strong>
                <span>
                  Confirm campus identity before granting verified access.
                </span>
              </div>
              <span className="admin-updated">
                <LockKeyhole size={13} /> Private information
              </span>
            </div>
            {students.length ? (
              students.map((student) => (
                <div className="admin-row" key={student.id}>
                  <Avatar initials={student.initials} color="green" size="sm" />
                  <div className="admin-row-copy">
                    <strong>{student.name}</strong>
                    <span>{student.department}</span>
                    <small>{student.email}</small>
                  </div>
                  <span className="status-label">Awaiting review</span>
                  <button
                    className="button button-outline admin-action"
                    type="button"
                    onClick={() => {
                      setStudents((items) =>
                        items.filter((item) => item.id !== student.id),
                      );
                      onNotify(
                        `${student.name} verified in the demo workspace.`,
                      );
                    }}
                  >
                    Approve
                  </button>
                </div>
              ))
            ) : (
              <div className="admin-empty">
                <Check size={18} /> All verification requests are reviewed.
              </div>
            )}
          </div>
        )}
        {tab === "Universities" && (
          <div className="admin-list">
            <div className="admin-list-heading">
              <div>
                <strong>Pilot campuses</strong>
                <span>Manage participating universities and campus teams.</span>
              </div>
              <button
                className="button button-outline admin-action"
                type="button"
                onClick={() =>
                  onNotify("University onboarding form opened in the demo.")
                }
              >
                <Plus size={14} /> Add university
              </button>
            </div>
            <div className="campus-admin-row">
              <span className="campus-admin-crest">
                <GraduationCap size={18} />
              </span>
              <div className="admin-row-copy">
                <strong>BRAC University</strong>
                <span>Dhaka · Private university</span>
                <small>1,284 verified students · Ambassador assigned</small>
              </div>
              <span className="campus-live-label">
                <span className="status-dot" /> Active pilot
              </span>
              <button
                className="text-icon-button"
                type="button"
                onClick={() =>
                  onNotify("BRAC University settings opened in the demo.")
                }
              >
                Manage <ArrowRight size={14} />
              </button>
            </div>
            <div className="campus-admin-row">
              <span className="campus-admin-crest campus-crest-lilac">
                <GraduationCap size={18} />
              </span>
              <div className="admin-row-copy">
                <strong>North South University</strong>
                <span>Dhaka · Private university</span>
                <small>Inviting students · Ambassador assigned</small>
              </div>
              <span className="campus-live-label">
                <span className="status-dot" /> Active pilot
              </span>
              <button
                className="text-icon-button"
                type="button"
                onClick={() =>
                  onNotify(
                    "North South University settings opened in the demo.",
                  )
                }
              >
                Manage <ArrowRight size={14} />
              </button>
            </div>
            <p className="phase-note">
              <LockKeyhole size={13} /> Public universities and cross-campus
              discovery are planned for Phase 2.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
